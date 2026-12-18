(function () {
  var ADMIN_EMAIL = 'linkstyle84@gmail.com';
  var BOARDS = {
    notice: { title: '공지사항', note: '연구소 공지입니다. 글은 연구소장만 작성합니다.' },
    tips: { title: '팁 & 노하우 게시판', note: '사냥·제작·운영 팁을 공유하는 게시판입니다.' },
    lab: { title: '도건 연구일지', note: '도건의 실험·연구 기록과 연구일지를 올리는 게시판입니다.' },
    experiment: { title: '리니지 실험요청', note: '리니지 클래식 실험·검증 요청을 올리는 게시판입니다.' },
    'lab-video': { title: '도건 실험영상', note: '도건의 실험·검증 영상을 올리는 게시판입니다.' },
    free: { title: '자유게시판', note: '자유롭게 이야기하는 게시판입니다.' },
    ask: { title: '도건형 질문있어요!', note: '도건에게 궁금한 점을 질문하는 게시판입니다.' },
    feedback: { title: '불편사항 접수', note: '건의·버그·오류 제보를 올리는 게시판입니다.' }
  };

  function qs(name) {
    try {
      return new URLSearchParams(location.search).get(name) || '';
    } catch (e) {
      return '';
    }
  }

  function escapeHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function youtubeId(url) {
    var m = String(url).match(
      /(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([A-Za-z0-9_-]{6,})/
    );
    return m ? m[1] : '';
  }

  function looksLikeHtml(text) {
    return /<\/?[a-z][\s\S]*>/i.test(String(text || ''));
  }

  function sanitizeHtml(html) {
    var wrap = document.createElement('div');
    wrap.innerHTML = String(html || '');
    wrap.querySelectorAll('script,iframe,object,embed,link,meta,style').forEach(function (n) {
      if (n.tagName === 'IFRAME' && /youtube(-nocookie)?\.com\/embed\//i.test(n.src || '')) return;
      n.remove();
    });
    wrap.querySelectorAll('*').forEach(function (el) {
      Array.prototype.slice.call(el.attributes || []).forEach(function (attr) {
        var name = attr.name.toLowerCase();
        if (name.indexOf('on') === 0 || name === 'srcdoc') el.removeAttribute(attr.name);
        if ((name === 'href' || name === 'src') && /^\s*javascript:/i.test(attr.value || '')) {
          el.removeAttribute(attr.name);
        }
      });
    });
    return wrap.innerHTML;
  }

  function ytBlockHtml(url) {
    var safe = escapeHtml(url);
    var id = youtubeId(url);
    var link = '<p class="yt-link"><a href="' + safe + '" target="_blank" rel="noopener">' + safe + '</a></p>';
    if (!id) return '<p><a href="' + safe + '" target="_blank" rel="noopener">' + safe + '</a></p>';
    return link
      + '<div class="yt-embed"><iframe src="https://www.youtube-nocookie.com/embed/' + id
      + '?rel=0" title="YouTube" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen loading="lazy"></iframe></div>';
  }

  function renderBody(text) {
    var raw = String(text || '');
    var ytRe = /(https?:\/\/(?:www\.)?(?:youtube\.com\/(?:watch\?[^\s"'<>]+|embed\/[^\s"'<>]+|shorts\/[^\s"'<>]+)|youtu\.be\/[^\s"'<>]+))/gi;
    if (looksLikeHtml(raw)) {
      var html = sanitizeHtml(raw);
      /* <a href="유튜브">…</a> 는 링크 유지 + 임베드 */
      html = html.replace(/<a\b[^>]*href=["']([^"']+)["'][^>]*>[\s\S]*?<\/a>/gi, function (full, href) {
        if (!youtubeId(href)) return full;
        if (/\byt-embed\b/.test(full)) return full;
        return full + '<div class="yt-embed"><iframe src="https://www.youtube-nocookie.com/embed/' + youtubeId(href)
          + '?rel=0" title="YouTube" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen loading="lazy"></iframe></div>';
      });
      /* 태그 밖 맨 URL만 링크+임베드 (href 속성은 건드리지 않음) */
      html = html.replace(/(<[^>]+>)|([^<]+)/g, function (_m, tag, text) {
        if (tag) return tag;
        return String(text || '').replace(ytRe, function (url) { return ytBlockHtml(url); });
      });
      return html;
    }
    var parts = [];
    var re = /(https?:\/\/(?:www\.)?(?:youtube\.com\/(?:watch\?[^\s]+|embed\/[^\s]+|shorts\/[^\s]+)|youtu\.be\/[^\s]+))/gi;
    var last = 0;
    var m;
    while ((m = re.exec(raw))) {
      parts.push({ type: 'text', value: raw.slice(last, m.index) });
      parts.push({ type: 'url', value: m[1] });
      last = m.index + m[1].length;
    }
    parts.push({ type: 'text', value: raw.slice(last) });
    return parts.map(function (p) {
      if (p.type === 'text') return escapeHtml(p.value).replace(/\n/g, '<br>');
      var id = youtubeId(p.value);
      if (!id) {
        return '<a href="' + escapeHtml(p.value) + '" target="_blank" rel="noopener">' + escapeHtml(p.value) + '</a>';
      }
      return ytBlockHtml(p.value);
    }).join('');
  }

  function fmtDate(iso) {
    if (!iso) return '';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return String(iso).slice(0, 16);
    var y = d.getFullYear();
    var mo = String(d.getMonth() + 1).padStart(2, '0');
    var da = String(d.getDate()).padStart(2, '0');
    var h = String(d.getHours()).padStart(2, '0');
    var mi = String(d.getMinutes()).padStart(2, '0');
    return y + '-' + mo + '-' + da + ' ' + h + ':' + mi;
  }

  function fmtDateShort(iso) {
    if (!iso) return '';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return String(iso).slice(0, 10);
    var now = new Date();
    var mo = String(d.getMonth() + 1).padStart(2, '0');
    var da = String(d.getDate()).padStart(2, '0');
    if (d.getFullYear() === now.getFullYear()) return mo + '-' + da;
    return String(d.getFullYear()).slice(2) + '-' + mo + '-' + da;
  }

  /* 조회수는 서버(posts.views) 값이다. 예전에는 기기 localStorage에만 쌓아서
     사람마다 숫자가 달랐다 — 이제 모두 같은 값을 본다. */
  function viewsOf(post) {
    return Math.max(0, Number(post && post.views) || 0);
  }

  /* 한 브라우저 세션에서 같은 글을 여러 번 열어도 한 번만 증가시킨다 */
  function markViewedOnce(id) {
    var key = 'dg-viewed:' + id;
    try {
      if (sessionStorage.getItem(key)) return false;
      sessionStorage.setItem(key, '1');
      return true;
    } catch (e) {
      return true;
    }
  }

  function countView(id, current, done) {
    if (!id || !window.DgMember || !DgMember.call) return;
    DgMember.call({ action: 'post_view', id: id }).then(function (res) {
      var n = res && typeof res.views === 'number' ? res.views : null;
      if (n != null) done(n);
    }, function () {});
  }

  function session() {
    return window.DgMember && DgMember.getSession ? DgMember.getSession() : null;
  }

  function isOwner(post) {
    var s = session();
    if (!s || !post) return false;
    if (s.email && s.email.toLowerCase() === ADMIN_EMAIL) return true;
    return isSameAuthor(post, s);
  }

  function isCommentOwner(comment) {
    var s = session();
    if (!s || !comment) return false;
    if (s.email && s.email.toLowerCase() === ADMIN_EMAIL) return true;
    return isSameAuthor(comment, s);
  }

  /* 작성자 판별: author_id(uid) 기준. 게시판 응답에 회원 이메일이 오지 않는다 */
  function isSameAuthor(row, s) {
    if (!row || !s) return false;
    return !!(row.author_id && s.id && String(row.author_id) === String(s.id));
  }

  function readFileAsDataUrl(file) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onload = function () { resolve(String(reader.result || '')); };
      reader.onerror = function () { reject(new Error('이미지를 읽지 못했습니다.')); };
      reader.readAsDataURL(file);
    });
  }

  function compressImage(file) {
    return readFileAsDataUrl(file).then(function (dataUrl) {
      return new Promise(function (resolve, reject) {
        var img = new Image();
        img.onload = function () {
          var max = 960;
          var w = img.width;
          var h = img.height;
          if (w > max || h > max) {
            var scale = Math.min(max / w, max / h);
            w = Math.round(w * scale);
            h = Math.round(h * scale);
          }
          var canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          var ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, w, h);
          var out = canvas.toDataURL('image/jpeg', 0.82);
          if (out.length > 120000) {
            out = canvas.toDataURL('image/jpeg', 0.65);
          }
          if (out.length > 120000) {
            reject(new Error('이미지가 너무 큽니다. 더 작은 사진으로 넣어 주세요.'));
            return;
          }
          resolve(out);
        };
        img.onerror = function () { reject(new Error('이미지 형식을 읽지 못했습니다.')); };
        img.src = dataUrl;
      });
    });
  }

  function boot() {
    var board = qs('b');
    var meta = BOARDS[board];
    if (!meta) {
      location.replace('/');
      return;
    }
    try {
      if (window.LinCount && LinCount.hitSite) {
        LinCount.hitSite('board', false);
        LinCount.hitSite('board-' + board, false);
      }
    } catch (eCount) {}

    var titleEl = document.getElementById('board-title');
    var noteEl = document.getElementById('board-note');
    var statusEl = document.getElementById('board-status');
    var listView = document.getElementById('view-list');
    var composeView = document.getElementById('view-compose');
    var detailView = document.getElementById('view-detail');
    var listEl = document.getElementById('post-list');
    var countEl = document.getElementById('post-count');
    var googleBox = document.getElementById('google-box');
    var titleInput = document.getElementById('post-title');
    var bodyInput = document.getElementById('post-body');
    var imageList = document.getElementById('image-list');
    var fileInput = document.getElementById('image-file');
    var composeHead = document.getElementById('compose-head');
    var btnWrite = document.getElementById('btn-write');
    var btnAddImage = document.getElementById('btn-add-image');
    var btnPublish = document.getElementById('btn-publish');
    var btnDelete = document.getElementById('btn-delete');
    var btnCancel = document.getElementById('btn-cancel');
    var hiddenInput = document.getElementById('post-hidden');
    var detailTitle = document.getElementById('detail-title');
    var detailMeta = document.getElementById('detail-meta');
    var detailBody = document.getElementById('detail-body');
    var detailImages = document.getElementById('detail-images');
    var detailActions = document.getElementById('detail-actions');
    var commentListEl = document.getElementById('comment-list');
    var commentEmptyEl = document.getElementById('comment-empty');
    var commentCountEl = document.querySelector('#comments-box .c-count');
    var commentBodyInput = document.getElementById('comment-body');
    var commentHintEl = document.getElementById('comment-hint');
    var btnComment = document.getElementById('btn-comment');
    var commentsCache = {};

    titleEl.textContent = meta.title;
    noteEl.textContent = meta.note;
    document.title = meta.title + ' · 도건 린클 연구소';
    if (board === 'notice' && btnWrite) {
      var noticeSession = session();
      var noticeOk = noticeSession && noticeSession.email && noticeSession.email.toLowerCase() === ADMIN_EMAIL;
      btnWrite.hidden = !noticeOk;
    }

    var token = (DgMember.getIdToken && DgMember.getIdToken()) || '';
    var images = [];
    var editingId = '';
    var currentPost = null;
    var listCacheKey = 'dg-board-list:' + board;
    var postCacheKey = 'dg-board-post:';
    scrubLegacyCaches();
    var prefixInput = document.getElementById('post-prefix');
    var btnShare = document.getElementById('btn-share');
    var editorToolbar = document.getElementById('editor-toolbar');

    function postPermalink(id) {
      var u = new URL(location.href);
      u.searchParams.set('b', board);
      u.searchParams.set('id', id);
      return u.toString();
    }

    function listPath() {
      var u = new URL(location.href);
      u.searchParams.set('b', board);
      u.searchParams.delete('id');
      return u.pathname + '?' + u.searchParams.toString();
    }

    function postPath(id) {
      return postPermalink(id).replace(location.origin, '');
    }

    function setListUrl(mode) {
      try {
        var path = listPath();
        var state = { view: 'list', board: board };
        if (mode === 'push') history.pushState(state, '', path);
        else history.replaceState(state, '', path);
      } catch (e) {}
    }

    function setPostUrl(id, mode) {
      try {
        var path = postPath(id);
        var state = { view: 'detail', board: board, id: id };
        if (mode === 'push') history.pushState(state, '', path);
        else history.replaceState(state, '', path);
      } catch (e) {}
    }

    function setComposeUrl(mode) {
      try {
        var path = listPath();
        var state = { view: 'compose', board: board };
        if (mode === 'push') history.pushState(state, '', path);
        else history.replaceState(state, '', path);
      } catch (e) {}
    }

    var composing = false;
    var leaveModalBusy = false;
    var leaveModalEl = document.getElementById('compose-leave-modal');
    var leaveModalOk = document.getElementById('compose-leave-ok');
    var leaveModalCancel = document.getElementById('compose-leave-cancel');
    var leaveModalCb = null;

    function closeLeaveModal(ok) {
      if (!leaveModalEl) return;
      leaveModalEl.hidden = true;
      leaveModalBusy = false;
      var cb = leaveModalCb;
      leaveModalCb = null;
      if (cb) cb(!!ok);
    }

    function askLeaveCompose(cb) {
      if (!leaveModalEl) {
        cb(window.confirm('글쓰기를 종료하고 게시판 목록으로 돌아가시겠습니까?'));
        return;
      }
      if (leaveModalBusy) return;
      leaveModalBusy = true;
      leaveModalCb = cb;
      leaveModalEl.hidden = false;
      if (leaveModalCancel) leaveModalCancel.focus();
    }

    function exitComposeToList() {
      composing = false;
      editingId = '';
      currentPost = null;
      setListUrl('replace');
      loadList({ keepUrl: true });
    }

    function stayInCompose() {
      composing = true;
      setComposeUrl('push');
      show('compose');
    }

    if (leaveModalOk) {
      leaveModalOk.addEventListener('click', function () { closeLeaveModal(true); });
    }
    if (leaveModalCancel) {
      leaveModalCancel.addEventListener('click', function () { closeLeaveModal(false); });
    }
    if (leaveModalEl) {
      leaveModalEl.addEventListener('click', function (e) {
        if (e.target && e.target.getAttribute('data-leave-cancel') != null) closeLeaveModal(false);
      });
    }

    function readBodyValue() {
      if (!bodyInput) return '';
      if (bodyInput.isContentEditable) {
        var html = bodyInput.innerHTML || '';
        var text = (bodyInput.textContent || '').trim();
        if (!text && !/<img\b/i.test(html)) return '';
        return html;
      }
      return String(bodyInput.value || '');
    }

    function writeBodyValue(value) {
      if (!bodyInput) return;
      var v = value || '';
      if (bodyInput.isContentEditable) {
        if (looksLikeHtml(v)) bodyInput.innerHTML = v;
        else bodyInput.innerHTML = escapeHtml(v).replace(/\n/g, '<br>');
        return;
      }
      bodyInput.value = v;
    }

    function isHiddenPost(p) {
      if (p && p.is_hidden) return true;
      return /^\s*\[비공개\]/.test((p && p.title) || '');
    }
    function canSeeHidden(p) {
      var s = session();
      if (!s || !s.id) return false;
      return !!(p && p.author_id && String(p.author_id) === String(s.id));
    }
    function visiblePosts(posts) {
      return (posts || []).filter(function (p) {
        return !isHiddenPost(p) || canSeeHidden(p);
      });
    }

    function composedTitle() {
      var title = String(titleInput.value || '').trim();
      var hiddenWanted = !!(hiddenInput && hiddenInput.checked);
      title = title.replace(/^\s*\[비공개\]\s*/, '');
      var prefix = prefixInput ? String(prefixInput.value || '').trim() : '';
      if (prefix && prefix !== '비공개' && title.indexOf('[' + prefix + ']') !== 0) {
        title = '[' + prefix + '] ' + title.replace(/^\[[^\]]+\]\s*/, '');
      }
      if (hiddenWanted) title = '[비공개] ' + title.replace(/^\s*\[비공개\]\s*/, '');
      return title;
    }

    function parsePrefixFromTitle(title) {
      var raw = String(title || '');
      var hidden = false;
      if (/^\s*\[비공개\]\s*/.test(raw)) {
        hidden = true;
        raw = raw.replace(/^\s*\[비공개\]\s*/, '');
      }
      var m = raw.match(/^\[([^\]]+)\]\s*(.*)$/);
      if (!m) return { prefix: '', title: raw, hidden: hidden };
      return { prefix: m[1], title: m[2], hidden: hidden };
    }

    function say(msg) {
      statusEl.textContent = msg || '';
    }

    function show(view) {
      listView.hidden = view !== 'list';
      composeView.hidden = view !== 'compose';
      detailView.hidden = view !== 'detail';
    }

    function readListCache() {
      try {
        var raw = localStorage.getItem(listCacheKey);
        if (!raw) return null;
        var data = JSON.parse(raw);
        return data && Array.isArray(data.posts) ? data.posts : null;
      } catch (e) {
        return null;
      }
    }

    /* 이전 버전이 브라우저에 캐시해 둔 응답에는 회원 이메일이 남아 있을 수 있다.
     * 지금은 응답에 오지 않지만, 남은 사본은 한 번 걷어낸다(브라우저 안에서만 도는 처리). */
    function dropAuthorEmail(node) {
      if (!node || typeof node !== 'object') return;
      if (Array.isArray(node)) {
        node.forEach(dropAuthorEmail);
        return;
      }
      if ('author_email' in node) delete node.author_email;
      Object.keys(node).forEach(function (k) {
        if (node[k] && typeof node[k] === 'object') dropAuthorEmail(node[k]);
      });
    }

    function scrubLegacyCaches() {
      try {
        var keys = [];
        for (var i = 0; i < localStorage.length; i++) {
          var k = localStorage.key(i);
          if (k && (k.indexOf('dg-board-list:') === 0 || k.indexOf('dg-board-post:') === 0)) keys.push(k);
        }
        keys.forEach(function (key) {
          var raw = localStorage.getItem(key);
          if (!raw || raw.indexOf('author_email') < 0) return;
          try {
            var data = JSON.parse(raw);
            dropAuthorEmail(data);
            localStorage.setItem(key, JSON.stringify(data));
          } catch (e) {
            try { localStorage.removeItem(key); } catch (e2) {}
          }
        });
      } catch (e) {}
    }

    function writeListCache(posts) {
      try {
        localStorage.setItem(listCacheKey, JSON.stringify({ at: Date.now(), posts: posts || [] }));
      } catch (e) {}
    }

    function readPostCache(id) {
      try {
        var raw = localStorage.getItem(postCacheKey + id);
        if (!raw) return null;
        return JSON.parse(raw);
      } catch (e) {
        return null;
      }
    }

    function writePostCache(post) {
      if (!post || !post.id) return;
      try {
        localStorage.setItem(postCacheKey + post.id, JSON.stringify(post));
      } catch (e) {}
    }

    function paintImages() {
      imageList.innerHTML = '';
      images.forEach(function (src, idx) {
        var fig = document.createElement('figure');
        fig.innerHTML = '<img alt=""><button type="button">제거</button>';
        fig.querySelector('img').src = src;
        fig.querySelector('button').addEventListener('click', function () {
          images.splice(idx, 1);
          paintImages();
        });
        imageList.appendChild(fig);
      });
    }

    function ensureGoogle() {
      if (!window.DgMember || !DgMember.connected()) {
        googleBox.innerHTML = '<p class="hint">글쓰기는 회원 로그인이 필요합니다. <a href="join.html#login">로그인</a></p>';
        return;
      }
      var s = session();
      if (!s) {
        googleBox.innerHTML = '<p class="hint">글을 올리려면 <a href="join.html#login">로그인</a>이 필요합니다.</p>';
        return;
      }
      token = 'session';
      googleBox.innerHTML = '<p class="hint">작성자: <b></b> · 로그인된 계정으로 바로 게시할 수 있습니다.</p>';
      googleBox.querySelector('b').textContent = s.name || s.email;
    }

    function openCompose(post) {
      editingId = post && post.id ? post.id : '';
      var parsed = parsePrefixFromTitle(post ? post.title : '');
      if (prefixInput && parsed.prefix) {
        var hasPrefix = Array.prototype.some.call(prefixInput.options, function (o) {
          return o.value === parsed.prefix;
        });
        if (!hasPrefix) {
          var opt = document.createElement('option');
          opt.value = parsed.prefix;
          opt.textContent = parsed.prefix;
          prefixInput.appendChild(opt);
        }
      }
      if (prefixInput) prefixInput.value = parsed.prefix || '';
      titleInput.value = parsed.title || '';
      if (hiddenInput) hiddenInput.checked = !!(parsed.hidden || (post && post.is_hidden));
      images = [];
      var attached = post && Array.isArray(post.images) ? post.images : [];
      var rawBody = post ? (post.body || '') : '';
      writeBodyValue(post ? hydrateBodyImages(rawBody, attached) : '');
      if (bodyInput && bodyInput.isContentEditable) ensureImageTextGaps(bodyInput);
      if (imageList) imageList.innerHTML = '';
      btnPublish.hidden = false;
      btnPublish.textContent = editingId ? '수정 완료' : '등록';
      btnDelete.hidden = !editingId;
      if (composeHead) composeHead.textContent = editingId ? '글 수정' : '글쓰기';
      ensureGoogle();
      composing = true;
      setComposeUrl('push');
      show('compose');
      say(editingId ? '글을 수정합니다.' : '새 글을 작성합니다.');
      if (bodyInput && bodyInput.isContentEditable) bodyInput.focus();
      else titleInput.focus();
    }

    function syncCommentHint() {
      var s = session();
      if (!s) {
        commentHintEl.innerHTML = '댓글을 쓰려면 <a href="join.html#login">로그인</a>이 필요합니다.';
        commentBodyInput.disabled = true;
        btnComment.disabled = true;
        return;
      }
      commentBodyInput.disabled = false;
      btnComment.disabled = false;
      commentHintEl.textContent = (s.name || s.email) + ' 님으로 댓글이 등록됩니다.';
    }

    function paintComments(list) {
      var rows = list || [];
      if (commentCountEl) commentCountEl.textContent = rows.length + '개';
      commentListEl.innerHTML = '';
      if (!rows.length) {
        commentEmptyEl.hidden = false;
        return;
      }
      commentEmptyEl.hidden = true;
      rows.forEach(function (c) {
        var item = document.createElement('article');
        item.className = 'comment-item';
        item.dataset.commentId = c.id || '';
        item.innerHTML =
          '<div class="c-meta"><span class="c-author"></span><span class="c-date"></span></div>' +
          '<p class="c-body"></p>';
        var authorSlot = item.querySelector('.c-author');
        if (window.DgMember && DgMember.renderNickLabel) {
          authorSlot.appendChild(DgMember.renderNickLabel(c.author_name || '회원', {
            uid: c.author_id || '',
            grade: c.author_grade || ''
          }));
        } else {
          authorSlot.textContent = c.author_name || '회원';
        }
        item.querySelector('.c-date').textContent = fmtDate(c.created_at);
        item.querySelector('.c-body').textContent = c.body || '';
        if (isCommentOwner(c)) {
          var actions = document.createElement('span');
          actions.className = 'c-actions';
          var edit = document.createElement('button');
          edit.type = 'button';
          edit.className = 'c-edit';
          edit.textContent = '수정';
          edit.addEventListener('click', function () {
            beginCommentEdit(item, c);
          });
          var del = document.createElement('button');
          del.type = 'button';
          del.className = 'c-del';
          del.textContent = '삭제';
          del.addEventListener('click', function () {
            if (!confirm('이 댓글을 삭제할까요?')) return;
            doCommentDelete(c.id);
          });
          actions.appendChild(edit);
          actions.appendChild(del);
          item.querySelector('.c-meta').appendChild(actions);
        }
        commentListEl.appendChild(item);
      });
    }

    function beginCommentEdit(item, comment) {
      if (!item || !comment || item.querySelector('.c-edit-box')) return;
      var bodyEl = item.querySelector('.c-body');
      if (!bodyEl) return;
      var actions = item.querySelector('.c-actions');
      if (actions) actions.hidden = true;
      bodyEl.hidden = true;
      var box = document.createElement('div');
      box.className = 'c-edit-box';
      var ta = document.createElement('textarea');
      ta.maxLength = 1000;
      ta.value = comment.body || '';
      var row = document.createElement('div');
      row.className = 'c-edit-row';
      var saveBtn = document.createElement('button');
      saveBtn.type = 'button';
      saveBtn.className = 'btn';
      saveBtn.textContent = '저장';
      var cancelBtn = document.createElement('button');
      cancelBtn.type = 'button';
      cancelBtn.className = 'btn';
      cancelBtn.textContent = '취소';
      cancelBtn.addEventListener('click', function () {
        box.remove();
        bodyEl.hidden = false;
        if (actions) actions.hidden = false;
      });
      saveBtn.addEventListener('click', function () {
        var next = String(ta.value || '').trim();
        if (!next) {
          say('댓글 내용을 입력해 주세요.');
          ta.focus();
          return;
        }
        doCommentUpdate(comment.id, next);
      });
      row.appendChild(saveBtn);
      row.appendChild(cancelBtn);
      box.appendChild(ta);
      box.appendChild(row);
      item.appendChild(box);
      ta.focus();
    }

    function fetchComments(postId) {
      if (DgMember.callJsonp) {
        return DgMember.callJsonp({ action: 'comment_list', post_id: postId });
      }
      return DgMember.call({ action: 'comment_list', post_id: postId });
    }

    function loadComments(postId, opts) {
      var silent = opts && opts.silent;
      if (!postId) return;
      if (commentsCache[postId]) paintComments(commentsCache[postId]);
      else if (!silent) paintComments([]);
      fetchComments(postId).then(function (data) {
        var list = data.comments || [];
        commentsCache[postId] = list;
        if (currentPost && currentPost.id === postId) paintComments(list);
        setListCommentCount(postId, list.length);
      }).catch(function (err) {
        if (!silent && currentPost && currentPost.id === postId) {
          say(err.message || '댓글을 불러오지 못했습니다.');
        }
      });
    }

    function doCommentCreate() {
      if (!currentPost || !currentPost.id) return;
      if (!session()) {
        location.href = 'join.html#login';
        return;
      }
      if (!requireToken()) return;
      var body = String(commentBodyInput.value || '').trim();
      if (!body) {
        say('댓글 내용을 입력해 주세요.');
        commentBodyInput.focus();
        return;
      }
      btnComment.disabled = true;
      say('댓글을 등록하는 중입니다.');
      DgMember.call({
        action: 'comment_create',
        idToken: token,
        post_id: currentPost.id,
        body: body
      }).then(function (res) {
        commentBodyInput.value = '';
        var list = (commentsCache[currentPost.id] || []).slice();
        if (res.comment) list.push(res.comment);
        commentsCache[currentPost.id] = list;
        paintComments(list);
        bumpListCommentCount(currentPost.id, 1);
        say('');
      }).catch(authFailed).then(function () {
        btnComment.disabled = false;
        syncCommentHint();
      });
    }

    function doCommentUpdate(commentId, body) {
      if (!currentPost || !currentPost.id || !commentId) return;
      if (!requireToken()) return;
      say('댓글을 수정하는 중입니다.');
      DgMember.call({
        action: 'comment_update',
        idToken: token,
        id: commentId,
        body: body
      }).then(function (res) {
        var list = (commentsCache[currentPost.id] || []).map(function (c) {
          if (c.id !== commentId) return c;
          if (res && res.comment) return res.comment;
          return Object.assign({}, c, { body: body });
        });
        commentsCache[currentPost.id] = list;
        paintComments(list);
        say('댓글을 수정했습니다.');
      }).catch(authFailed);
    }

    function doCommentDelete(commentId) {
      if (!currentPost || !currentPost.id || !commentId) return;
      if (!requireToken()) return;
      say('댓글을 삭제하는 중입니다.');
      DgMember.call({
        action: 'comment_delete',
        idToken: token,
        id: commentId
      }).then(function () {
        var list = (commentsCache[currentPost.id] || []).filter(function (c) {
          return c.id !== commentId;
        });
        commentsCache[currentPost.id] = list;
        paintComments(list);
        bumpListCommentCount(currentPost.id, -1);
        say('');
      }).catch(authFailed);
    }

    function openDetail(post, opts) {
      opts = opts || {};
      currentPost = post;
      writePostCache(post);
      if (post && post.id && opts.history !== 'none') {
        var curId = qs('id');
        /* 목록에서 글 진입은 push → 뒤로가기 시 목록 유지. 이미 같은 id면 중복 push 안 함 */
        if (curId === post.id) setPostUrl(post.id, 'replace');
        else setPostUrl(post.id, opts.history === 'replace' ? 'replace' : 'push');
      }
      var viewsShown = viewsOf(post);
      var willCount = post && post.id ? markViewedOnce(post.id) : false;
      detailTitle.textContent = post.title;
      detailMeta.textContent = '';
      detailMeta.appendChild(document.createTextNode('글쓴이 '));
      if (window.DgMember && DgMember.renderNickLabel) {
        detailMeta.appendChild(DgMember.renderNickLabel(post.author_name || '회원', {
          uid: post.author_id || '',
          grade: post.author_grade || ''
        }));
      } else {
        detailMeta.appendChild(document.createTextNode(post.author_name || '회원'));
      }
      var viewsEl = document.createElement('span');
      viewsEl.className = 'view-count';
      viewsEl.textContent = ' · 조회 ' + (viewsShown + (willCount ? 1 : 0));
      detailMeta.appendChild(viewsEl);
      if (willCount) {
        countView(post.id, viewsShown, function (n) {
          viewsEl.textContent = ' · 조회 ' + n;
          setListViews(post.id, n);
        });
      }
      var viewBody = hydrateBodyImages(post.body || '', post.images || []);
      detailBody.innerHTML = renderBody(viewBody);
      if (window.DgBoardWidgets) DgBoardWidgets.mount(detailBody);
      detailImages.innerHTML = '';
      /* hydrate 후에도 본문에 이미지가 없으면 하단 갤러리로 표시 */
      var bodyHasImg = /<img\b/i.test(viewBody);
      if (!bodyHasImg) {
        (post.images || []).forEach(function (src) {
          var img = document.createElement('img');
          img.src = src;
          img.alt = '';
          detailImages.appendChild(img);
        });
      }
      /* 공유·목록은 HTML에 고정. 수정·삭제만 소유자에게 추가 */
      Array.prototype.slice.call(detailActions.querySelectorAll('[data-owner-action]')).forEach(function (el) {
        el.remove();
      });
      if (isOwner(post)) {
        var edit = document.createElement('button');
        edit.type = 'button';
        edit.className = 'btn';
        edit.setAttribute('data-owner-action', '1');
        edit.textContent = '수정';
        edit.addEventListener('click', function () {
          var needFull = !!(post.has_image || (post.body == null)) && !(post.images && post.images.length);
          if (needFull) {
            say('글 내용을 불러오는 중입니다.');
            fetchPostRemote(post.id).then(function (res) {
              openCompose(res.post || post);
            }).catch(function () {
              openCompose(post);
            });
            return;
          }
          openCompose(post);
        });
        var del = document.createElement('button');
        del.type = 'button';
        del.className = 'btn danger';
        del.setAttribute('data-owner-action', '1');
        del.textContent = '삭제';
        del.addEventListener('click', function () {
          if (!confirm('이 글을 삭제할까요?')) return;
          editingId = post.id;
          doDelete();
        });
        detailActions.appendChild(edit);
        detailActions.appendChild(del);
      }
      syncCommentHint();
      loadComments(post.id);
      show('detail');
    }

    /* 도적 인형 시뮬: DB가 옛 ‘작성 중’ 리드로 남은 경우 초안(목표·목록)으로 맞춤 */
    function needsThiefDollLeadRestore(post) {
      if (!post) return false;
      var title = String(post.title || '');
      var body = String(post.body || '');
      return /도적\s*마법인형/.test(title) && /작성\s*중\s*:/.test(body) && body.indexOf('<b>목표:</b>') === -1;
    }

    function restoreThiefDollLead(post) {
      return fetch('drafts/thief-doll-sim.json', { cache: 'no-store' })
        .then(function (res) {
          if (!res.ok) throw new Error('draft');
          return res.json();
        })
        .then(function (draft) {
          if (!draft || !draft.body || String(draft.body).indexOf('<b>목표:</b>') === -1) return post;
          var next = Object.assign({}, post, {
            title: draft.title || post.title,
            body: draft.body
          });
          writePostCache(next);
          if (session() && (isOwner(post) || (window.DgMember && DgMember.isLabDirector && DgMember.isLabDirector(session())))) {
            DgMember.call({
              action: 'board_update',
              id: post.id,
              title: next.title,
              body: next.body,
              images: Array.isArray(post.images) ? post.images : []
            }).then(function (res) {
              if (res && res.post) {
                writePostCache(Object.assign({}, next, res.post, { body: next.body, title: next.title }));
              }
            }).catch(function () {});
          }
          return next;
        })
        .catch(function () { return post; });
    }

    function presentPost(post, hist) {
      var show = function (p) {
        say('');
        openDetail(p, { history: hist });
      };
      if (!needsThiefDollLeadRestore(post)) {
        show(post);
        return Promise.resolve(post);
      }
      return restoreThiefDollLead(post).then(show);
    }

    function openPost(id, opts) {
      opts = opts || {};
      var hist = opts.history || 'push';
      var remoteApplied = false;
      var cached = readPostCache(id);
      if (cached) {
        presentPost(cached, hist);
        hist = 'none'; /* 이후 응답은 URL만 유지 */
      }
      /* 로컬 스냅샷은 원격 응답 전에만 사용 (늦게 도착하면 최신 글을 덮지 않음) */
      fetchPostLocal(id).then(function (res) {
        if (remoteApplied || !res.post) return;
        if (cached && cached.images && cached.images.length && !(res.post.images && res.post.images.length)) {
          res.post.images = cached.images;
        }
        writePostCache(res.post);
        presentPost(res.post, hist);
        hist = 'none';
      }).catch(function () {});
      fetchPostRemote(id).then(function (res) {
        remoteApplied = true;
        presentPost(res.post, hist);
      }).catch(function (err) {
        if (!cached && !remoteApplied) say(err.message || '글을 불러오지 못했습니다.');
      });
    }

    function paintPosts(posts) {
      var rows = posts || [];
      countEl.textContent = String(rows.length);
      listEl.innerHTML = '';
      if (!rows.length) {
        listEl.innerHTML = '<tr class="empty"><td colspan="5">아직 글이 없습니다. 첫 글을 남겨 보세요.</td></tr>';
        return;
      }
      rows.forEach(function (p, i) {
        var tr = document.createElement('tr');
        var num = rows.length - i;
        var cCount = Number(p.comment_count) || 0;
        var title = (p.has_image ? '<span class="pic">[사진]</span>' : '') + escapeHtml(p.title || '');
        if (cCount > 0) title += ' <span class="reply-n">[' + cCount + ']</span>';
        tr.innerHTML =
          '<td class="num">' + num + '</td>' +
          '<td class="title">' + title + '</td>' +
          '<td class="author"></td>' +
          '<td class="date"></td>' +
          '<td class="views"></td>';
        var authorTd = tr.querySelector('.author');
        if (window.DgMember && DgMember.renderNickLabel) {
          authorTd.appendChild(DgMember.renderNickLabel(p.author_name || '회원', {
            uid: p.author_id || '',
            grade: p.author_grade || ''
          }));
        } else {
          authorTd.textContent = p.author_name || '회원';
        }
        tr.querySelector('.date').textContent = fmtDateShort(p.created_at);
        tr.querySelector('.views').textContent = String(viewsOf(p));
        tr.setAttribute('data-post-id', String(p.id));
        tr.addEventListener('click', function () {
          openPost(p.id);
        });
        listEl.appendChild(tr);
      });
    }

    function setListViews(postId, n) {
      if (!postId) return;
      try {
        var tr = listEl.querySelector('tr[data-post-id="' + String(postId) + '"] .views');
        if (tr) tr.textContent = String(n);
      } catch (e) {}
    }

    function setListCommentCount(postId, count) {
      if (!postId) return;
      var next = Math.max(0, Number(count) || 0);
      var list = readListCache() || [];
      var changed = false;
      list = list.map(function (p) {
        if (p.id !== postId) return p;
        if ((Number(p.comment_count) || 0) === next) return p;
        changed = true;
        return Object.assign({}, p, { comment_count: next });
      });
      if (changed) applyList(list);
    }

    function bumpListCommentCount(postId, delta) {
      if (!postId || !delta) return;
      var list = readListCache() || [];
      var changed = false;
      list = list.map(function (p) {
        if (p.id !== postId) return p;
        changed = true;
        return Object.assign({}, p, {
          comment_count: Math.max(0, (Number(p.comment_count) || 0) + delta)
        });
      });
      if (changed) applyList(list);
    }

    function fetchListRemote() {
      if (DgMember.callJsonp) {
        return DgMember.callJsonp({ action: 'board_list', board: board });
      }
      return DgMember.call({ action: 'board_list', board: board });
    }

    /* 인벤처럼 같은 사이트 파일에서 즉시 읽기 (Apps Script 대기 없음) */
    function fetchListLocal() {
      return fetch('board-data/' + encodeURIComponent(board) + '.json', { cache: 'no-store' })
        .then(function (res) {
          if (!res.ok) throw new Error('local');
          return res.json();
        });
    }

    function fetchPostLocal(id) {
      return fetch('board-data/posts/' + encodeURIComponent(id) + '.json', { cache: 'no-store' })
        .then(function (res) {
          if (!res.ok) throw new Error('local');
          return res.json();
        });
    }

    function fetchPostRemote(id) {
      if (DgMember.callJsonp) {
        return DgMember.callJsonp({ action: 'board_get', id: id });
      }
      return DgMember.call({ action: 'board_get', id: id });
    }

    function applyList(posts) {
      var rows = visiblePosts(posts || []);
      writeListCache(posts || []);
      paintPosts(rows);
    }

    function loadList(opts) {
      var silent = opts && opts.silent;
      var remoteApplied = false;
      show('list');
      if (!(opts && opts.keepUrl)) setListUrl();
      var cached = readListCache();
      paintPosts(cached || []);
      if (!silent) say('');

      /* 로컬 JSON은 즉시 표시용. 원격(Supabase)이 도착하면 덮어쓰지 않음 */
      fetchListLocal().then(function (data) {
        if (remoteApplied) return;
        applyList(data.posts || []);
        if (!silent) say('');
      }).catch(function () {
        /* 로컬 스냅샷 없으면 캐시/빈 화면 유지 */
      });

      /* Supabase가 최종 목록 */
      fetchListRemote().then(function (data) {
        remoteApplied = true;
        applyList(data.posts || []);
        if (!silent) say('');
      }).catch(function (err) {
        if (!silent && !(cached && cached.length)) {
          say((err && err.message) || '목록을 불러오지 못했습니다.');
        }
      });
    }

    function summaryFromPost(post) {
      return {
        id: post.id,
        board: post.board || board,
        title: post.title,
        author_name: post.author_name,
        author_id: post.author_id || '',
        author_grade: post.author_grade || (isOwner(post) ? ((session() && session().grade) || '') : ''),
        created_at: post.created_at,
        updated_at: post.updated_at,
        has_image: !!(post.has_image || (post.images && post.images.length)),
        comment_count: Number(post.comment_count) || 0
      };
    }

    function prependList(post) {
      var list = readListCache() || [];
      var sum = summaryFromPost(post);
      list = [sum].concat(list.filter(function (p) { return p.id !== sum.id; }));
      applyList(list);
    }

    function requireToken() {
      if (!session()) {
        say('로그인이 필요합니다.');
        ensureGoogle();
        return false;
      }
      token = 'session';
      return true;
    }

    function authFailed(err) {
      var msg = (err && err.message) || '';
      if (/로그인|구글|토큰|만료|확인하지/.test(msg)) {
        token = '';
        ensureGoogle();
      }
      say(msg);
    }

    function doDelete() {
      if (!requireToken() || !editingId) return;
      btnDelete.disabled = true;
      say('삭제하는 중입니다.');
      DgMember.call({
        action: 'board_delete',
        idToken: token,
        id: editingId
      }).then(function () {
        try { localStorage.removeItem(postCacheKey + editingId); } catch (e) {}
        var list = (readListCache() || []).filter(function (p) { return p.id !== editingId; });
        editingId = '';
        composing = false;
        applyList(list);
        setListUrl('replace');
        show('list');
        say('');
        loadList({ keepUrl: true, silent: true });
      }).catch(authFailed).then(function () {
        btnDelete.disabled = false;
      });
    }

    btnWrite.addEventListener('click', function () {
      if (!session()) {
        location.href = 'join.html#login';
        return;
      }
      if (board === 'notice' && !(session().email && session().email.toLowerCase() === ADMIN_EMAIL)) {
        say('공지사항은 연구소장만 작성할 수 있습니다.');
        return;
      }
      openCompose(null);
    });

    btnCancel.addEventListener('click', function () {
      askLeaveCompose(function (ok) {
        if (ok) exitComposeToList();
      });
    });

    document.getElementById('btn-back-list').addEventListener('click', function () {
      /* 목록 URL로 맞추고 목록 표시 (딥링크 진입이어도 홈이 아니라 게시판 목록) */
      setListUrl('replace');
      loadList({ keepUrl: true });
    });

    window.addEventListener('popstate', function () {
      if (composing || !composeView.hidden) {
        if (leaveModalBusy) {
          stayInCompose();
          return;
        }
        askLeaveCompose(function (ok) {
          if (ok) exitComposeToList();
          else stayInCompose();
        });
        return;
      }
      var id = qs('id');
      if (id) openPost(id, { history: 'none' });
      else loadList({ keepUrl: true, silent: true });
    });

    function editorImageCount() {
      if (!bodyInput || !bodyInput.querySelectorAll) return 0;
      return bodyInput.querySelectorAll('img').length;
    }

    function collectBodyImages(html) {
      var wrap = document.createElement('div');
      wrap.innerHTML = String(html || '');
      var out = [];
      Array.prototype.forEach.call(wrap.querySelectorAll('img'), function (img) {
        var src = img.getAttribute('src') || '';
        if (src.indexOf('data:image') === 0) out.push(src);
      });
      return out;
    }

    /* 저장용: 본문에서 base64를 빼고 data-img-i 자리표시만 남김 (8000자  Truncate 사고 방지) */
    function prepareBodyForSave(html) {
      var wrap = document.createElement('div');
      wrap.innerHTML = String(html || '');
      var outImages = [];
      Array.prototype.forEach.call(wrap.querySelectorAll('img'), function (img) {
        var src = img.getAttribute('src') || '';
        if (src.indexOf('data:image') !== 0) {
          if (!img.hasAttribute('data-img-i')) {
            var fig0 = img.closest('figure');
            (fig0 || img).remove();
          } else {
            img.removeAttribute('src');
          }
          return;
        }
        if (outImages.length >= 5) {
          var figDrop = img.closest('figure');
          (figDrop || img).remove();
          return;
        }
        var idx = outImages.length;
        outImages.push(src);
        img.setAttribute('data-img-i', String(idx));
        img.removeAttribute('src');
        img.classList.add('inline-img');
        var fig = img.closest('figure');
        if (fig) {
          fig.classList.add('editor-img');
          fig.setAttribute('data-img-i', String(idx));
          fig.contentEditable = 'false';
        }
      });
      return { body: wrap.innerHTML, images: outImages };
    }

    function isLikelyTruncatedDataUrl(src) {
      if (!src || src.indexOf('data:image') !== 0) return false;
      if (src.length < 20000) return true;
      return !/;base64,[A-Za-z0-9+/=\s]+$/.test(src.slice(0, 40) + src.slice(-80));
    }

    /* 표시/수정용: data-img-i ← images[] 채움. 예전 잘린 base64 본문도 복구 */
    function hydrateBodyImages(html, imageList) {
      var images = Array.isArray(imageList) ? imageList : [];
      var wrap = document.createElement('div');
      wrap.innerHTML = String(html || '');
      var used = {};

      Array.prototype.forEach.call(wrap.querySelectorAll('img'), function (img) {
        var src = img.getAttribute('src') || '';
        var indexed = img.hasAttribute('data-img-i');
        var i = indexed ? Number(img.getAttribute('data-img-i')) : NaN;

        if (Number.isFinite(i) && images[i]) {
          img.setAttribute('src', images[i]);
          img.classList.add('inline-img');
          used[i] = true;
          return;
        }

        /* 일반 URL·상대경로(dolls/… 등)는 그대로 유지 */
        if (src && src.indexOf('data:') !== 0) return;

        if (src.indexOf('data:image') === 0 && !isLikelyTruncatedDataUrl(src)) {
          return;
        }

        /* 잘린 data-url 또는 빈 src → images 배열에서 순서대로 채움 */
        var next = -1;
        for (var k = 0; k < images.length; k++) {
          if (!used[k]) { next = k; break; }
        }
        if (next >= 0) {
          img.setAttribute('src', images[next]);
          img.setAttribute('data-img-i', String(next));
          img.classList.add('inline-img');
          used[next] = true;
          var fig = img.closest('figure');
          if (fig) {
            fig.classList.add('editor-img');
            fig.setAttribute('data-img-i', String(next));
            fig.contentEditable = 'false';
          }
        } else {
          var figRm = img.closest('figure');
          (figRm || img).remove();
        }
      });

      for (var j = 0; j < images.length; j++) {
        if (used[j]) continue;
        var figAdd = document.createElement('figure');
        figAdd.className = 'editor-img';
        figAdd.contentEditable = 'false';
        figAdd.setAttribute('data-img-i', String(j));
        var im = document.createElement('img');
        im.className = 'inline-img';
        im.alt = '';
        im.setAttribute('data-img-i', String(j));
        im.src = images[j];
        figAdd.appendChild(im);
        wrap.appendChild(makeEditorGap());
        wrap.appendChild(figAdd);
        wrap.appendChild(makeEditorGap());
        used[j] = true;
      }

      return wrap.innerHTML;
    }

    function isEmptyBlock(el) {
      if (!el || el.nodeType !== 1) return false;
      var t = (el.textContent || '').replace(/\u00a0/g, ' ').trim();
      if (t) return false;
      if (el.querySelector && el.querySelector('img,figure,video,iframe')) return false;
      return true;
    }

    function makeEditorGap() {
      var p = document.createElement('p');
      p.className = 'editor-gap';
      p.innerHTML = '<br>';
      return p;
    }

    function makeEditorImage(dataUrl) {
      var fig = document.createElement('figure');
      fig.className = 'editor-img';
      fig.contentEditable = 'false';
      var img = document.createElement('img');
      img.src = dataUrl;
      img.alt = '';
      img.className = 'inline-img';
      fig.appendChild(img);
      return fig;
    }

    function placeCaretIn(el) {
      if (!el || !bodyInput) return;
      bodyInput.focus();
      var range = document.createRange();
      var sel = window.getSelection();
      range.selectNodeContents(el);
      range.collapse(true);
      if (sel) {
        sel.removeAllRanges();
        sel.addRange(range);
      }
    }

    /* 이미지끼리 붙지 않게: 이미지 앞뒤에 항상 글 입력용 빈 단락을 둠 */
    function ensureImageTextGaps(root) {
      if (!root) return;
      var imgs = Array.prototype.slice.call(root.querySelectorAll('img'));
      imgs.forEach(function (img) {
        var block = img.closest('figure.editor-img');
        if (!block) {
          /* <p><img></p> 등 예전 구조를 figure로 감쌈 */
          block = document.createElement('figure');
          block.className = 'editor-img';
          block.contentEditable = 'false';
          var parent = img.parentNode;
          if (parent && parent !== root && parent.childNodes.length === 1 && /^P|DIV|SPAN$/i.test(parent.tagName)) {
            parent.parentNode.insertBefore(block, parent);
            block.appendChild(img);
            parent.parentNode.removeChild(parent);
          } else {
            img.parentNode.insertBefore(block, img);
            block.appendChild(img);
          }
        } else {
          block.contentEditable = 'false';
        }

        var prev = block.previousSibling;
        while (prev && prev.nodeType === 3 && !String(prev.textContent || '').trim()) {
          var drop = prev;
          prev = prev.previousSibling;
          drop.parentNode.removeChild(drop);
        }
        if (!prev) {
          block.parentNode.insertBefore(makeEditorGap(), block);
        } else if (prev.nodeType === 1 && (prev.matches && prev.matches('figure.editor-img'))) {
          block.parentNode.insertBefore(makeEditorGap(), block);
        } else if (prev.nodeType === 1 && isEmptyBlock(prev) && !prev.classList.contains('editor-gap')) {
          prev.classList.add('editor-gap');
          if (!prev.querySelector('br')) prev.innerHTML = '<br>';
        } else if (prev.nodeType !== 1 || (prev.matches && prev.matches('figure.editor-img'))) {
          block.parentNode.insertBefore(makeEditorGap(), block);
        }

        var next = block.nextSibling;
        while (next && next.nodeType === 3 && !String(next.textContent || '').trim()) {
          var dropN = next;
          next = next.nextSibling;
          dropN.parentNode.removeChild(dropN);
        }
        if (!next) {
          block.parentNode.appendChild(makeEditorGap());
        } else if (next.nodeType === 1 && (next.matches && next.matches('figure.editor-img'))) {
          block.parentNode.insertBefore(makeEditorGap(), next);
        } else if (next.nodeType === 1 && isEmptyBlock(next)) {
          next.classList.add('editor-gap');
          if (!next.querySelector('br')) next.innerHTML = '<br>';
        } else if (next.nodeType !== 1) {
          block.parentNode.insertBefore(makeEditorGap(), next);
        }
      });
    }

    function insertInlineImage(dataUrl) {
      if (!bodyInput || !bodyInput.isContentEditable) return false;
      bodyInput.focus();
      var fig = makeEditorImage(dataUrl);
      var afterGap = makeEditorGap();
      var sel = window.getSelection();
      var range = (sel && sel.rangeCount) ? sel.getRangeAt(0) : null;
      var inserted = false;

      if (range && bodyInput.contains(range.commonAncestorContainer)) {
        var node = range.startContainer;
        var block = node.nodeType === 1 ? node : node.parentNode;
        while (block && block !== bodyInput && block.parentNode !== bodyInput) {
          block = block.parentNode;
        }
        if (block && block !== bodyInput && block.parentNode === bodyInput) {
          /* 커서가 있는 블록 뒤에 이미지 + 다음 입력칸 */
          if (block.nextSibling) bodyInput.insertBefore(fig, block.nextSibling);
          else bodyInput.appendChild(fig);
          if (fig.nextSibling) bodyInput.insertBefore(afterGap, fig.nextSibling);
          else bodyInput.appendChild(afterGap);
          /* 현재 블록이 비어 있고 바로 앞도 이미지면 그대로 사이 입력칸 역할 */
          inserted = true;
        }
      }

      if (!inserted) {
        bodyInput.appendChild(fig);
        bodyInput.appendChild(afterGap);
      }

      ensureImageTextGaps(bodyInput);
      /* 방금 넣은 이미지 다음 단락에 커서 → 이어서 글/다음 이미지 */
      var caretTarget = fig.nextSibling;
      if (!caretTarget || caretTarget.nodeType !== 1) caretTarget = afterGap;
      placeCaretIn(caretTarget);
      return true;
    }

    function addImageFile(file) {
      if (!file) return Promise.resolve(false);
      if (!/^image\//.test(file.type || '')) {
        say('이미지 파일만 올릴 수 있습니다.');
        return Promise.resolve(false);
      }
      if (editorImageCount() >= 5) {
        say('이미지는 최대 5장까지입니다.');
        return Promise.resolve(false);
      }
      say('이미지를 준비하는 중입니다.');
      return compressImage(file).then(function (dataUrl) {
        if (bodyInput && bodyInput.isContentEditable) {
          insertInlineImage(dataUrl);
          say('이미지를 본문에 넣었습니다. 이미지 사이에 글을 이어서 쓸 수 있습니다.');
        } else {
          images.push(dataUrl);
          paintImages();
          say('이미지를 추가했습니다.');
        }
        return true;
      }).catch(function (err) {
        say(err.message);
        return false;
      });
    }

    btnAddImage.addEventListener('click', function () {
      if (editorImageCount() >= 5) {
        say('이미지는 최대 5장까지입니다.');
        return;
      }
      fileInput.click();
    });

    fileInput.addEventListener('change', function () {
      var file = fileInput.files && fileInput.files[0];
      fileInput.value = '';
      addImageFile(file);
    });

    /* 글쓰기 화면에서 클립보드 이미지 Ctrl+V / 우클릭 붙여넣기 (composeView 한 곳에서만 처리 — 버블링 중복 방지) */
    function onComposePaste(e) {
      if (composeView.hidden) return;
      var items = e.clipboardData && e.clipboardData.items;
      if (!items || !items.length) return;
      var file = null;
      for (var i = 0; i < items.length; i++) {
        var item = items[i];
        if (item.kind === 'file' && /^image\//.test(item.type || '')) {
          file = item.getAsFile();
          if (file) break;
        }
      }
      if (!file) return;
      e.preventDefault();
      e.stopPropagation();
      addImageFile(file);
    }
    composeView.addEventListener('paste', onComposePaste);

    btnPublish.addEventListener('click', function () {
      if (!requireToken()) return;
      btnPublish.disabled = true;
      var isEdit = !!editingId;
      var editId = editingId;
      var prepared = prepareBodyForSave(readBodyValue());
      var bodyHtml = prepared.body;
      var localImages = prepared.images.length ? prepared.images : images.slice(0, 5);
      say(isEdit ? '수정하는 중입니다.' : '게시하는 중입니다.');
      var payload = isEdit
        ? {
            action: 'board_update',
            idToken: token,
            id: editId,
            title: composedTitle(),
            body: bodyHtml,
            images: localImages
          }
        : {
            action: 'board_create',
            idToken: token,
            board: board,
            title: composedTitle(),
            body: bodyHtml,
            images: localImages
          };
      DgMember.call(payload).then(function (res) {
        var post = res && res.post ? res.post : null;
        if (!post) {
          say('저장 응답을 확인하지 못했습니다. 잠시 뒤 목록에서 확인해 주세요.');
          loadList({ silent: true });
          return;
        }
        /* 서버에는 placeholder 본문 + images. 화면/캐시는 동일 구조로 맞춤 */
        post.body = bodyHtml;
        post.images = localImages;
        post.has_image = localImages.length > 0;
        writePostCache(post);
        prependList(post);
        editingId = '';
        composing = false;
        say('');
        if (isEdit) {
          openDetail(post);
        } else {
          setListUrl('replace');
          show('list');
          loadList({ keepUrl: true, silent: true });
        }
      }).catch(authFailed).then(function () {
        btnPublish.disabled = false;
      });
    });

    btnDelete.addEventListener('click', function () {
      if (!editingId) return;
      if (!confirm('이 글을 삭제할까요?')) return;
      doDelete();
    });

    btnComment.addEventListener('click', doCommentCreate);
    commentBodyInput.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        doCommentCreate();
      }
    });

    function focusEditor() {
      if (!bodyInput || !bodyInput.isContentEditable) return false;
      bodyInput.focus();
      return true;
    }

    function insertHtmlAtCaret(html) {
      if (!focusEditor()) return;
      try {
        if (document.queryCommandSupported && document.queryCommandSupported('insertHTML')) {
          document.execCommand('insertHTML', false, html);
          return;
        }
      } catch (err) {}
      bodyInput.innerHTML = (bodyInput.innerHTML || '') + html;
    }

    if (editorToolbar) {
      editorToolbar.addEventListener('click', function (e) {
        var btn = e.target.closest('button[data-cmd]');
        if (!btn || !bodyInput || !bodyInput.isContentEditable) return;
        e.preventDefault();
        focusEditor();
        var cmd = btn.dataset.cmd;
        var val = btn.dataset.value || null;
        try { document.execCommand(cmd, false, val); } catch (err) {}
      });
    }
    var fontSizeSel = document.getElementById('editor-font-size');
    if (fontSizeSel) {
      fontSizeSel.addEventListener('change', function () {
        if (!fontSizeSel.value || !focusEditor()) return;
        try { document.execCommand('fontSize', false, fontSizeSel.value); } catch (err) {}
        fontSizeSel.value = '';
      });
    }
    var btnAddLink = document.getElementById('btn-add-link');
    if (btnAddLink) {
      btnAddLink.addEventListener('click', function () {
        if (!focusEditor()) return;
        var url = prompt('링크 URL을 입력하세요');
        if (!url) return;
        try { document.execCommand('createLink', false, url); } catch (err) {}
      });
    }
    var btnAddQuote = document.getElementById('btn-add-quote');
    if (btnAddQuote) {
      btnAddQuote.addEventListener('click', function () {
        if (!focusEditor()) return;
        var q = prompt('인용할 내용을 입력하세요');
        if (!q) return;
        insertHtmlAtCaret('<blockquote>' + escapeHtml(q).replace(/\n/g, '<br>') + '</blockquote><p><br></p>');
      });
    }
    var btnAddVideo = document.getElementById('btn-add-video');
    if (btnAddVideo) {
      btnAddVideo.addEventListener('click', function () {
        if (!focusEditor()) return;
        var url = prompt('유튜브/쇼츠 URL을 입력하세요\n(예: https://youtu.be/... 또는 shorts 링크)');
        if (!url) return;
        url = String(url).trim();
        if (!youtubeId(url) && !/^https?:\/\//i.test(url)) {
          say('올바른 영상 URL을 입력해 주세요.');
          return;
        }
        /* 본문에는 URL 텍스트를 남김 → 상세에서 링크+영상 함께 표시 */
        insertHtmlAtCaret('<div>' + escapeHtml(url) + '</div><p><br></p>');
        say('영상 링크를 본문에 넣었습니다. 등록 후 링크와 영상이 함께 보입니다.');
      });
    }
    if (btnShare) {
      btnShare.addEventListener('click', function () {
        if (!currentPost || !currentPost.id) {
          say('공유할 글이 없습니다.');
          return;
        }
        var url = postPermalink(currentPost.id);
        var done = function () {
          var prev = btnShare.textContent;
          btnShare.textContent = '링크가 복사되었습니다.';
          say('링크가 복사되었습니다.');
          setTimeout(function () { btnShare.textContent = prev; }, 1600);
        };
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(url).then(done).catch(function () {
            prompt('아래 링크를 복사하세요', url);
          });
        } else {
          prompt('아래 링크를 복사하세요', url);
        }
      });
    }

    if (!window.DgMember || !DgMember.connected()) {
      say('회원 저장 서버 연결 후 글을 불러올 수 있습니다.');
    }
    var deepId = qs('id');
    var draftName = qs('draft');
    show('list');
    var editDraft = !!deepId && /^[a-z0-9-]+$/.test(draftName);
    if (editDraft) {
      /* ?id=글&draft=초안: 작성자 본인이면 기존 글 수정 창에 초안 본문을 채움 (수정 완료는 직접) */
      loadList({ keepUrl: true, silent: true });
      Promise.all([
        fetch('drafts/' + draftName + '.json', { cache: 'no-store' }).then(function (res) {
          if (!res.ok) throw new Error('draft');
          return res.json();
        }),
        fetchPostRemote(deepId)
      ]).then(function (out) {
        var draft = out[0];
        var post = out[1] && (out[1].post || out[1]);
        if (!draft || !draft.title || !post || !post.id) throw new Error('draft');
        if (!isOwner(post)) {
          openPost(deepId, { history: 'replace' });
          say(session() ? '이 글의 작성자만 초안으로 수정할 수 있습니다.' : '로그인 후 다시 열면 수정 창에 초안이 채워집니다.');
          return;
        }
        var merged = {};
        for (var k in post) merged[k] = post[k];
        merged.title = draft.title;
        merged.body = draft.body || '';
        openCompose(merged);
        if (hiddenInput) hiddenInput.checked = !!(parsePrefixFromTitle(draft.title).hidden);
        if (qs('autopublish') === '1' && session() && requireToken()) {
          if (hiddenInput) hiddenInput.checked = false;
          say('제목·본문을 반영해 수정 저장하는 중입니다…');
          setTimeout(function () {
            if (btnPublish && !btnPublish.disabled) btnPublish.click();
          }, 120);
          return;
        }
        say('수정 초안을 불러왔습니다. 확인 후 수정 완료를 눌러 주세요.');
      }).catch(function () {
        openPost(deepId, { history: 'replace' });
        say('수정 초안을 불러오지 못했습니다.');
      });
    } else if (deepId && qs('restore_draft') && /^[a-z0-9-]+$/.test(qs('restore_draft'))) {
      /* 초안 JSON으로 제목·본문 복구 (로그인 작성자/연구소장) */
      loadList({ keepUrl: true, silent: true });
      var restoreName = qs('restore_draft');
      Promise.all([
        fetch('drafts/' + restoreName + '.json', { cache: 'no-store' }).then(function (res) {
          if (!res.ok) throw new Error('draft');
          return res.json();
        }),
        fetchPostRemote(deepId)
      ]).then(function (out) {
        var draft = out[0];
        var post = out[1] && (out[1].post || out[1]);
        if (!draft || !draft.title || !post || !post.id) throw new Error('draft');
        if (!session() || !requireToken()) {
          openPost(deepId, { history: 'replace' });
          say('로그인 후 본문을 복구할 수 있습니다.');
          return;
        }
        if (!isOwner(post) && !(window.DgMember && DgMember.isLabDirector && DgMember.isLabDirector(session()))) {
          openPost(deepId, { history: 'replace' });
          say('작성자만 초안으로 복구할 수 있습니다.');
          return;
        }
        say('수정했던 안내문(목표·목록)으로 복구하는 중입니다…');
        return DgMember.call({
          action: 'board_update',
          id: post.id,
          title: draft.title,
          body: draft.body || '',
          images: Array.isArray(post.images) ? post.images : []
        }).then(function (res) {
          var saved = res && res.post ? res.post : null;
          if (saved) {
            saved.body = draft.body || '';
            saved.title = draft.title;
            writePostCache(saved);
          }
          openPost(deepId, { history: 'replace' });
          say('본문을 복구했습니다.');
          loadList({ silent: true });
        });
      }).catch(function () {
        openPost(deepId, { history: 'replace' });
        say('본문 복구에 실패했습니다. 로그인 후 다시 시도해 주세요.');
      });
    } else if (deepId && qs('set_prefix') === '팁') {
      loadList({ keepUrl: true, silent: true });
      fetchPostRemote(deepId).then(function (res) {
        var post = res && (res.post || res);
        if (!post || !post.id) throw new Error('post');
        if (!session() || !requireToken()) {
          openPost(deepId, { history: 'replace' });
          say('로그인 후 말머리를 바꿀 수 있습니다.');
          return;
        }
        var base = String(post.title || '').replace(/^\s*\[비공개\]\s*/, '').replace(/^\[[^\]]+\]\s*/, '').trim();
        var nextTitle = '[팁] ' + base;
        say('말머리를 [팁]으로 바꾸는 중입니다…');
        return DgMember.call({
          action: 'board_retitle',
          id: post.id,
          title: nextTitle
        }).then(function () {
          writePostCache({ id: post.id, title: nextTitle, board: post.board || board });
          openPost(deepId, { history: 'replace' });
          say('말머리를 [팁]으로 바꿨습니다.');
          loadList({ silent: true });
        });
      }).catch(function () {
        openPost(deepId, { history: 'replace' });
        say('말머리 변경에 실패했습니다. 로그인 후 다시 시도해 주세요.');
      });
    } else if (deepId) {
      loadList({ keepUrl: true, silent: true });
      openPost(deepId, { history: 'replace' });
    } else {
      setListUrl('replace');
      loadList({ keepUrl: true });
    }
    /* drafts/{name}.json 초안을 글쓰기 창에 채움 (등록은 로그인 계정으로 직접) */
    if (!deepId && /^[a-z0-9-]+$/.test(draftName)) {
      var wantAutoPublish = qs('autopublish') === '1';
      fetch('drafts/' + draftName + '.json', { cache: 'no-store' }).then(function (res) {
        if (!res.ok) throw new Error('draft');
        return res.json();
      }).then(function (draft) {
        if (!draft || !draft.title) return;
        openCompose({ title: draft.title, body: draft.body || '' });
        if (hiddenInput) hiddenInput.checked = !!(parsePrefixFromTitle(draft.title).hidden);
        if (wantAutoPublish && session() && requireToken()) {
          if (hiddenInput) hiddenInput.checked = false;
          say('초안을 공개글로 등록하는 중입니다…');
          setTimeout(function () {
            if (btnPublish && !btnPublish.disabled) btnPublish.click();
          }, 120);
          return;
        }
        say(session()
          ? (wantAutoPublish
            ? '초안을 불러왔습니다. 등록을 눌러 공개할 수 있습니다.'
            : '초안을 불러왔습니다. 확인 후 등록을 눌러 주세요.')
          : '초안을 불러왔습니다. 로그인 후 등록할 수 있습니다.');
      }).catch(function () {
        say('초안을 불러오지 못했습니다.');
      });
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
