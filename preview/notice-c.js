/* 새 글 알림 C안 시안 — /preview/notice-c.html 전용 스크립트.
 * 데이터: 실서비스 홈·게시판과 같은 Supabase posts 테이블(공개 anon 키, member-config.js)을 읽고,
 *        실패하면 정적 캐시 /guide/board-data/{board}.json 으로 내려온다.
 * 읽음 기준: localStorage 'dglab_board_last_seen_{board}' 에 저장한 ISO 시각 이후에 쓴 글.
 *            기록이 없으면(첫 방문) 최근 7일 이내에 쓴 글을 새 글로 센다.
 * 시안에서는 게시판 메뉴·띠·모아 보기 목록을 눌러도 실제 게시판으로 이동하지 않고 읽음 처리만 한다. */
(function () {
  'use strict';

  var BOARDS = [
    { key: 'notice',    label: '공지사항',            short: '공지사항' },
    { key: 'lab',       label: '도건 연구일지',        short: '연구일지' },
    { key: 'experiment',label: '리니지 실험요청',      short: '실험요청' },
    { key: 'tips',      label: '팁 & 노하우 게시판',   short: '팁&노하우' },
    { key: 'free',      label: '자유게시판',          short: '자유게시판' },
    { key: 'ask',       label: '도건형 질문있어요!',   short: '질문' },
    { key: 'lab-video', label: '도건 실험영상',        short: '실험영상' },
    { key: 'feedback',  label: '불편사항 접수',        short: '불편접수' }
  ];
  var SEEN_PREFIX = 'dglab_board_last_seen_';
  var FIRST_VISIT_MS = 7 * 24 * 60 * 60 * 1000; /* 첫 방문(기록 없음) 기준: 최근 7일 */
  var loadedAt = Date.now();

  var allPosts = [];
  var dataSource = '';
  var panelOpen = false;
  var toastTimer = null;

  var stripEl = document.getElementById('new-strip');
  var listEl = document.getElementById('new-strip-list');
  var goEl = document.getElementById('new-strip-go');
  var panelEl = document.getElementById('new-strip-panel');
  var statusEl = document.getElementById('pv-status');
  var toastEl = document.getElementById('pv-toast');
  var resetEl = document.getElementById('pv-reset');

  function boardByKey(key) {
    for (var i = 0; i < BOARDS.length; i++) {
      if (BOARDS[i].key === key) return BOARDS[i];
    }
    return null;
  }

  function isHiddenPost(post) {
    /* 실서비스 board.js 와 같은 기준: 제목이 [비공개]로 시작하면 목록에서 숨김 */
    return /^\s*\[비공개\]/.test(String((post && post.title) || ''));
  }

  function fetchWithTimeout(url, opts, ms) {
    if (typeof AbortController === 'undefined') return fetch(url, opts);
    var ctrl = new AbortController();
    var timer = window.setTimeout(function () { ctrl.abort(); }, ms);
    var merged = Object.assign({}, opts || {}, { signal: ctrl.signal });
    return fetch(url, merged).then(function (res) {
      window.clearTimeout(timer);
      return res;
    }, function (err) {
      window.clearTimeout(timer);
      throw err;
    });
  }

  function loadFromSupabase() {
    var cfg = window.MEMBER_CONFIG || {};
    if (!cfg.supabaseUrl || !cfg.supabaseAnonKey) {
      return Promise.reject(new Error('member-config 없음'));
    }
    var boards = BOARDS.map(function (b) { return b.key; }).join(',');
    var url = String(cfg.supabaseUrl).replace(/\/$/, '') +
      '/rest/v1/posts?select=id,board,title,created_at' +
      '&board=in.(' + boards + ')&order=created_at.desc&limit=300';
    return fetchWithTimeout(url, {
      cache: 'no-store',
      headers: {
        apikey: cfg.supabaseAnonKey,
        Authorization: 'Bearer ' + cfg.supabaseAnonKey,
        Accept: 'application/json'
      }
    }, 8000).then(function (res) {
      if (!res.ok) throw new Error('supabase HTTP ' + res.status);
      return res.json();
    }).then(function (rows) {
      if (!Array.isArray(rows)) throw new Error('supabase 응답 형식');
      return rows;
    });
  }

  function loadFromStaticCache() {
    return Promise.all(BOARDS.map(function (b) {
      return fetchWithTimeout('/guide/board-data/' + encodeURIComponent(b.key) + '.json', { cache: 'no-store' }, 8000)
        .then(function (res) { return res.ok ? res.json() : { posts: [] }; })
        .then(function (data) {
          var posts = (data && data.posts) || [];
          return posts.map(function (p) {
            return {
              id: p.id,
              board: p.board || b.key,
              title: p.title,
              created_at: p.created_at
            };
          });
        })
        .catch(function () { return []; });
    })).then(function (chunks) {
      var out = [];
      chunks.forEach(function (list) { out = out.concat(list); });
      return out;
    });
  }

  function dedupe(rows) {
    var seen = {};
    var out = [];
    rows.forEach(function (p) {
      if (!p || !p.id || seen[p.id]) return;
      seen[p.id] = true;
      out.push(p);
    });
    return out;
  }

  function lastSeenAt(key) {
    var raw = null;
    try { raw = localStorage.getItem(SEEN_PREFIX + key); } catch (e) {}
    if (!raw) return null;
    var t = Date.parse(raw);
    return isNaN(t) ? null : t;
  }

  function unreadPostsFor(key) {
    var seen = lastSeenAt(key);
    var since = seen == null ? loadedAt - FIRST_VISIT_MS : seen;
    return allPosts.filter(function (p) {
      if (p.board !== key) return false;
      if (isHiddenPost(p)) return false;
      var t = Date.parse(p.created_at);
      return !isNaN(t) && t > since;
    }).sort(function (a, b) {
      return Date.parse(b.created_at) - Date.parse(a.created_at);
    });
  }

  function formatWhen(iso) {
    var t = Date.parse(iso);
    if (isNaN(t)) return '';
    var diff = Date.now() - t;
    if (diff < 60000) return '방금';
    if (diff < 3600000) return Math.floor(diff / 60000) + '분 전';
    if (diff < 86400000) return Math.floor(diff / 3600000) + '시간 전';
    if (diff < 2 * 86400000) return '어제';
    var d = new Date(t);
    return (d.getMonth() + 1) + '.' + d.getDate();
  }

  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
    return node;
  }

  function render() {
    var unread = {};
    var total = 0;
    BOARDS.forEach(function (b) {
      unread[b.key] = unreadPostsFor(b.key);
      total += unread[b.key].length;
    });

    /* 1) 왼쪽 메뉴 배지 */
    BOARDS.forEach(function (b) {
      var badge = document.querySelector('.board-badge[data-badge="' + b.key + '"]');
      if (!badge) return;
      var n = unread[b.key].length;
      if (n > 0) {
        badge.textContent = n > 99 ? '99+' : String(n);
        badge.hidden = false;
      } else {
        badge.textContent = '';
        badge.hidden = true;
      }
    });

    /* 2) 상단 한 줄 띠 */
    listEl.innerHTML = '';
    if (total > 0) {
      stripEl.hidden = false;
      stripEl.classList.remove('is-empty');
      BOARDS.forEach(function (b) {
        var n = unread[b.key].length;
        if (!n) return;
        var sep = el('span', 'nstrip-sep', '·');
        listEl.appendChild(sep);
        var chip = el('a', 'nstrip-chip');
        chip.href = '/guide/board.html?b=' + encodeURIComponent(b.key);
        chip.setAttribute('data-board', b.key);
        chip.appendChild(document.createTextNode(b.short));
        chip.appendChild(el('b', null, String(n)));
        listEl.appendChild(chip);
      });
      goEl.hidden = false;
    } else {
      stripEl.hidden = false;
      stripEl.classList.add('is-empty');
      listEl.appendChild(el('span', 'nstrip-empty', '새 글이 없습니다'));
      goEl.hidden = true;
      panelOpen = false;
    }

    /* 3) 모아 보기 펼침 목록 */
    if (panelOpen && total > 0) {
      var rows = [];
      BOARDS.forEach(function (b) {
        unread[b.key].forEach(function (p) {
          rows.push({ post: p, board: b });
        });
      });
      rows.sort(function (a, b) {
        return Date.parse(b.post.created_at) - Date.parse(a.post.created_at);
      });
      panelEl.innerHTML = '';
      var ul = el('ul', null);
      rows.forEach(function (row) {
        var li = el('li', null);
        var a = el('a', null);
        a.href = '/guide/board.html?b=' + encodeURIComponent(row.board.key);
        a.setAttribute('data-board', row.board.key);
        a.setAttribute('data-post', row.post.id || '');
        a.appendChild(el('span', 'np-tag', row.board.short));
        a.appendChild(el('span', 'np-title', String(row.post.title || '').replace(/^\s*\[[^\]]+\]\s*/, '')));
        a.appendChild(el('span', 'np-when', formatWhen(row.post.created_at)));
        li.appendChild(a);
        ul.appendChild(li);
      });
      panelEl.appendChild(ul);
      panelEl.hidden = false;
    } else {
      panelEl.hidden = true;
      panelEl.innerHTML = '';
    }
    goEl.setAttribute('aria-expanded', panelOpen ? 'true' : 'false');

    /* 4) 미리보기 상태 줄 */
    if (statusEl) {
      statusEl.textContent = '데이터: ' + dataSource + ' · 첫 방문 기준: 기록 없으면 최근 7일 · 지금 안 읽은 글 ' + total + '건';
    }
  }

  function toast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.hidden = false;
    if (toastTimer) window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () {
      toastEl.hidden = true;
    }, 3200);
  }

  function markRead(key, kind) {
    var b = boardByKey(key);
    if (!b) return;
    try { localStorage.setItem(SEEN_PREFIX + key, new Date().toISOString()); } catch (e) {}
    render();
    if (kind === 'post') {
      toast('시안: ‘' + b.short + '’ 글을 눌렀습니다 — 실제로는 그 글로 이동하고, 이 게시판이 읽음 처리됩니다.');
    } else {
      toast('시안: ‘' + b.short + '’ 게시판을 읽음 처리했습니다 — 실제로는 게시판으로 이동합니다.');
    }
  }

  /* 이벤트: 왼쪽 메뉴 링크 */
  document.querySelectorAll('.board-link[data-board]').forEach(function (a) {
    a.addEventListener('click', function (e) {
      e.preventDefault();
      markRead(a.getAttribute('data-board'), 'menu');
    });
  });

  /* 이벤트: 띠의 게시판 칩 */
  listEl.addEventListener('click', function (e) {
    var chip = e.target.closest ? e.target.closest('a.nstrip-chip[data-board]') : null;
    if (!chip) return;
    e.preventDefault();
    markRead(chip.getAttribute('data-board'), 'chip');
  });

  /* 이벤트: 모아 보기 열기/닫기 + 목록의 글 클릭 */
  goEl.addEventListener('click', function () {
    if (goEl.hidden) return;
    panelOpen = !panelOpen;
    render();
  });
  panelEl.addEventListener('click', function (e) {
    var a = e.target.closest ? e.target.closest('a[data-board]') : null;
    if (!a) return;
    e.preventDefault();
    markRead(a.getAttribute('data-board'), 'post');
  });

  /* 이벤트: 읽음 기록 초기화(첫 방문 상태로) */
  if (resetEl) {
    resetEl.addEventListener('click', function () {
      BOARDS.forEach(function (b) {
        try { localStorage.removeItem(SEEN_PREFIX + b.key); } catch (e) {}
      });
      panelOpen = false;
      loadedAt = Date.now();
      render();
      toast('읽음 기록을 지우고 첫 방문 기준(최근 7일)으로 다시 계산했습니다.');
    });
  }

  /* 시작 */
  loadFromSupabase().then(function (rows) {
    allPosts = dedupe(rows);
    dataSource = 'Supabase posts (실서비스 게시판과 같은 테이블)';
    render();
  }).catch(function () {
    return loadFromStaticCache().then(function (rows) {
      allPosts = dedupe(rows);
      dataSource = '정적 캐시 /guide/board-data/*.json';
      render();
    });
  }).catch(function () {
    allPosts = [];
    dataSource = '불러오기 실패';
    render();
  });
})();
