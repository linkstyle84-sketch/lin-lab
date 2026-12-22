/* 게시글 본문의 <div data-dg-widget="이름"> 자리에 인터랙티브 위젯을 붙인다.
   본문은 sanitizeHtml에서 script가 제거되므로 위젯 로직은 이 파일에만 둔다. */
(function () {
  var widgets = {};
  var savedState = {};

  /* 게시글 본문에 아이템·몬스터 이름 버튼([data-stack-item], [data-stack-mon])이 있으면
     측정판과 같은 공용 팝업(db-stack.js)을 그 글에서만 불러온다.
     팝업의 '출처(공식 사전)' 줄은 측정판과 같은 규칙(srcHtmlNoSource)으로 숨긴다. */
  var stackPopLoading = false;
  function ensureStackPop(container) {
    if (!container || !container.querySelector) return;
    if (!container.querySelector('[data-stack-item],[data-stack-mon]')) return;
    if (window.DgStackPopReady || stackPopLoading) return;
    stackPopLoading = true;
    var s = document.createElement('script');
    s.src = '/guide/db-stack.js?v=20261222e';
    s.onload = function () {
      stackPopLoading = false;
      window.DgStackPopReady = true;
      if (typeof srcHtmlNoSource === 'function') window.srcHtml = srcHtmlNoSource;
    };
    s.onerror = function () { stackPopLoading = false; };
    document.head.appendChild(s);
  }

  function mount(container) {
    if (!container || !container.querySelectorAll) return;
    ensureStackPop(container);
    Array.prototype.forEach.call(container.querySelectorAll('[data-dg-widget]'), function (node) {
      var name = node.getAttribute('data-dg-widget');
      var factory = widgets[name];
      if (!factory || node.getAttribute('data-dg-mounted') === '1') return;
      node.setAttribute('data-dg-mounted', '1');
      node.setAttribute('contenteditable', 'false');
      node.innerHTML = '';
      try {
        factory(node, savedState[name] || (savedState[name] = {}));
      } catch (err) {
        node.textContent = '시뮬레이터를 불러오지 못했습니다. 새로고침해 주세요.';
      }
    });
  }

  /* ---------- 다크나이트: 촐+용+킹버그 vs 촐+용+플+서큐 ---------- */

  var DK = {
    base: {
      /* acc 79: 버땅 일반(AC -55)에서 명중 상한 95%에 막 도달하는 글 기준 스펙 */
      main: { lo: 1, hi: 4, plus: 9, vlo: 1, vhi: 19, fix: 24, hit: 0.95, acc: 79 },
      sub: { lo: 1, hi: 4, plus: 7, vlo: 1, vhi: 17, fix: 24, hit: 0.95, acc: 79 },
      dagger: 0.18,
      aps: 2.88
    },
    kingbugDmg: 2,
    kingbugAcc: 2,
    /* 흑장로: 서큐와 동일하게 플리커 유지(64초 MP+15), 콜라이트닝 추타 환산 +0.7 */
    elderDmg: 0.7,
    hp: 330,
    victimAc: -55,
    /* 명중 필요 사냥터(버땅 심연·그신 1층급) 대표 AC. 킹버그 명중+2 차이를 반영 */
    needAccVictimAc: -70,
    moveRatio: 4.58 / 5.24,
    cellsPerSec: 15 / 5.24,
    defaultMove: 5.0,
    presets: [
      { label: '제자리 말뚝딜', move: 0 },
      { label: '손익분기점', move: 1.01, dynamicBe: true },
      { label: '밀집 사냥터', move: 2.0 },
      { label: '버땅 일반', move: 5.0 },
      { label: '광활한 필드', move: 8.0 }
    ]
  };

  function weaponDist(w, extra) {
    var dist = [];
    var n = (w.hi - w.lo + 1) * (w.vhi - w.vlo + 1);
    for (var a = w.lo; a <= w.hi; a++) {
      for (var b = w.vlo; b <= w.vhi; b++) {
        var v = Math.max(1, a + w.plus + b + w.fix + extra);
        dist[v] = (dist[v] || 0) + 1 / n;
      }
    }
    return dist;
  }

  function hitAvg(w, extra) {
    return (w.lo + w.hi) / 2 + w.plus + (w.vlo + w.vhi) / 2 + w.fix + extra;
  }

  /* 한 번 휘두를 때: 주무기는 명중 시 대미지, 듀얼대거는 주무기 명중과 무관하게 발동 후 보조무기 명중 판정 */
  function swingDist(build, extra) {
    var main = weaponDist(build.main, extra);
    var sub = build.sub ? weaponDist(build.sub, extra) : [];
    var pMain = build.main.hit;
    var pSub = build.sub ? build.dagger * build.sub.hit : 0;
    var out = [];
    function add(i, p) { out[i] = (out[i] || 0) + p; }
    add(0, (1 - pMain) * (1 - pSub));
    main.forEach(function (p, i) { if (p) add(i, p * pMain * (1 - pSub)); });
    sub.forEach(function (p, i) { if (p) add(i, p * pSub * (1 - pMain)); });
    main.forEach(function (p, i) {
      if (!p) return;
      sub.forEach(function (q, j) { if (q) add(i + j, p * q * pMain * pSub); });
    });
    return out;
  }

  function expectedSwings(dist, hp) {
    var p0 = dist[0] || 0;
    var f = new Float64Array(hp + 1);
    for (var h = 1; h <= hp; h++) {
      var s = 1;
      for (var x = 1; x < dist.length; x++) {
        var p = dist[x];
        if (p) s += p * f[h > x ? h - x : 0];
      }
      f[h] = s / (1 - p0);
    }
    return f[hp];
  }

  function meanOf(dist) {
    var m = 0;
    dist.forEach(function (p, i) { if (p) m += p * i; });
    return m;
  }

  /* 플리커 60초 지속 후 재시전 마법 모션 1번 = 타격 1번 시간 */
  function recastFactor(aps) {
    return 1 + (1 / aps) / 60;
  }

  function scenario(build, extra, move, flicker) {
    var dist = swingDist(build, extra);
    var expDmg = meanOf(dist);
    var swings = expectedSwings(dist, DK.hp);
    var combat = swings / build.aps;
    var recast = flicker ? (combat + move) * (recastFactor(build.aps) - 1) : 0;
    var cycle = combat + move + recast;
    return {
      fix: build.main.fix + extra,
      perHit: hitAvg(build.main, extra),
      hitPct: (build.main.hit || 0) * 100,
      expDmg: expDmg,
      dps: expDmg * build.aps,
      swings: swings,
      combat: combat,
      move: move,
      recast: recast,
      cycle: cycle,
      perHour: cycle > 0 ? 3600 / cycle : 0
    };
  }

  function cloneSideHit(side, hit) {
    return {
      lo: side.lo,
      hi: side.hi,
      plus: side.plus,
      vlo: side.vlo,
      vhi: side.vhi,
      fix: side.fix,
      hit: hit,
      acc: side.acc
    };
  }

  function resolveHit(hitDb, victimAc, acc, fallback) {
    if (hitDb) {
      var v = lookupHit({ hit: hitDb }, victimAc, acc);
      if (v != null) return v;
    }
    return fallback == null ? 0.95 : fallback;
  }

  /* needAcc면 심연급 AC로 양쪽 명중을 다시 잡고, 킹버그 쪽에만 명중+2 */
  function buildsForCompare(baseBuild, needAcc, hitDb) {
    if (!needAcc) {
      return { king: baseBuild, succu: baseBuild, victimAc: DK.victimAc };
    }
    var ac = DK.needAccVictimAc;
    function sideAt(side, bonus) {
      var acc = (side.acc != null ? side.acc : 79) + bonus;
      var hit = resolveHit(hitDb, ac, acc, side.hit);
      return cloneSideHit(side, hit);
    }
    function withBonus(bonus) {
      return {
        main: sideAt(baseBuild.main, bonus),
        sub: baseBuild.sub ? sideAt(baseBuild.sub, bonus) : null,
        dagger: baseBuild.dagger,
        aps: baseBuild.aps
      };
    }
    return {
      king: withBonus(DK.kingbugAcc),
      succu: withBonus(0),
      victimAc: ac
    };
  }

  function clampNum(value, min, max, fallback) {
    var n = Number(value);
    if (!isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, n));
  }

  function fmt(n, digits) {
    return Number(n).toFixed(digits);
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }

  /* ---------- 내 캐릭터 → 시뮬 스펙 (DPS 측정기 calcRow와 같은 공식) ---------- */

  var enginePromise = null;

  function loadEngine() {
    if (enginePromise) return enginePromise;
    enginePromise = fetch('/dps/index.html', { cache: 'no-cache' })
      .then(function (res) {
        if (!res.ok) throw new Error('engine');
        return res.text();
      })
      .then(function (html) {
        var start = html.indexOf('\nconst DB = ');
        if (start < 0) throw new Error('engine');
        var end = html.indexOf('\n', start + 1);
        var line = html.slice(start + '\nconst DB = '.length, end).trim().replace(/;$/, '');
        return JSON.parse(line);
      })
      .catch(function (err) {
        enginePromise = null;
        throw err;
      });
    return enginePromise;
  }

  function SimError(code) { this.code = code; }

  function pickSheet(store) {
    var chars = (store && store.characters) || {};
    var meleeOk = { '도적': 1, '기사': 1, '군주': 1 };
    var main = window.DgMember && DgMember.getMainCls
      ? DgMember.getMainCls(store)
      : (store && store.mainCls);
    if (!main) return null;
    if (meleeOk[main] && chars[main] && chars[main].sheet) {
      return { cls: main, sheet: chars[main].sheet };
    }
    return null;
  }

  function requireMainSheet(store) {
    var main = window.DgMember && DgMember.getMainCls
      ? DgMember.getMainCls(store)
      : (store && store.mainCls);
    if (!main) throw new SimError('nomain');
    var picked = pickSheet(store);
    if (!picked) throw new SimError('cls');
    return picked;
  }

  function hasAnyCharacter(store) {
    var chars = (store && store.characters) || {};
    return Object.keys(chars).some(function (k) { return chars[k] && chars[k].sheet; });
  }

  function readMyStore() {
    var M = window.DgMember;
    if (!M || !M.getSession) return Promise.reject(new SimError('login'));
    var session = M.getSession();
    if (!session || !session.email) return Promise.reject(new SimError('login'));
    var cache = M.getCharacterCache && M.getCharacterCache();
    if (cache && cache.data && (!cache.email || cache.email === session.email)) {
      var cached = M.normalizeCharacterStore(cache.data);
      if (hasAnyCharacter(cached)) return Promise.resolve(cached);
    }
    if (!M.connected || !M.connected()) return Promise.reject(new SimError('none'));
    return M.call({ action: 'character_load' }).then(function (data) {
      if (!data || (!data.store && !data.character)) throw new SimError('none');
      var store = M.normalizeCharacterStore(data.store || data.character);
      if (!hasAnyCharacter(store)) throw new SimError('none');
      if (M.setCharacterCache) M.setCharacterCache(session.email, store, data.updated_at);
      return store;
    }, function () {
      throw new SimError('none');
    });
  }

  function gearName(g) {
    if (!g) return '';
    return typeof g === 'string' ? g : (g.name || g.n || '');
  }

  function findWeapon(db, name, enchant) {
    if (!name) return null;
    var w = db.weapons[enchant + ' ' + name];
    if (w) return w;
    var plain = db.weapons['0 ' + name];
    return plain && plain.noEnchant ? plain : null;
  }

  function pairOf(table, value, key) {
    var row = table[String(Number(value))];
    return row ? { dmg: row[key + 'Dmg'] || 0, acc: row[key + 'Acc'] || 0 } : { dmg: 0, acc: 0 };
  }

  function lookupHit(db, ac, acc) {
    var row = db.hit[String(ac)];
    if (!row) return null;
    var keys = Object.keys(row).map(Number);
    var lo = Math.min.apply(null, keys);
    var hi = Math.max.apply(null, keys);
    var v = row[String(Math.min(hi, Math.max(lo, Math.round(acc))))];
    return v == null ? null : v / 100;
  }

  function dualProcRate(level) {
    var lv = Number(level) || 0;
    if (lv < 15) return 0.15;
    return Math.min(0.23, 0.15 + Math.floor((lv - 15) / 5) * 0.01);
  }

  function materialUndead(w) {
    var mat = w.material || '';
    if (mat === '은' || mat === '미스릴' || mat === '오리하루콘') return w.undead > 0 ? w.undead : 10;
    if (mat) return 0;
    return w.undead || 0;
  }

  function buildFromSheet(db, cls, sheet) {
    var gear = sheet.gear || {};
    var buffsOn = sheet.buffs || {};

    var mainName = gearName(gear.weapon);
    var mainEnc = Number(sheet.weaponEnchant) || 0;
    if (!mainEnc && gear.weapon && typeof gear.weapon === 'object') mainEnc = Number(gear.weapon.enchant) || 0;
    var mainW = findWeapon(db, mainName, mainEnc);
    if (!mainW || mainW.type === '활') throw new SimError('weapon');

    var offW = null;
    var offName = '';
    var offEnc = 0;
    if (cls === '도적' && gear.shield && typeof gear.shield === 'object' && buffsOn['듀얼대거'] !== false) {
      offName = gearName(gear.shield);
      offEnc = Number(gear.shield.enchant) || 0;
      offW = findWeapon(db, offName, offEnc);
      if (!offW || offW.type !== '단검' || mainW.type !== '단검') offW = null;
    }

    var str = Number(sheet.str) || 10;
    Object.keys(gear).forEach(function (key) {
      if (key === 'doll') return;
      var g = gear[key];
      var opt = g && typeof g === 'object' ? (g.opt || g.o || '') : '';
      if (Array.isArray(opt)) opt = opt.join(', ');
      var m = String(opt).match(/(?:^|,)\s*STR\s*([+-]\d+)/);
      if (m) str += Number(m[1]) || 0;
    });

    var buffDmg = 0;
    var buffAcc = 0;
    var buffUndead = 0;
    var maxDice = false;
    db.buffs.forEach(function (b) {
      if (!buffsOn[b.id]) return;
      var add = Number(b.str);
      if (isFinite(add) && add > 0) str += add;
      if (b.direct === 'dmg' || b.direct === 'dr' || b.pickOne === 'elf_ranged' || b.scope === 'victim') return;
      var scopeOk = b.scope === 'common' || b.scope === 'knight' || (b.scope === 'thief' && cls === '도적');
      if (!scopeOk) return;
      buffDmg += Number(b.dmg) || 0;
      buffAcc += Number(b.acc) || 0;
      buffUndead += Number(b.undead) || 0;
      if (b.maxDice) maxDice = true;
    });

    var level = Number(sheet.level) || 1;
    var lv = pairOf(db.levels, level, 'knight');
    var st = pairOf(db.stats, str, 'knight');
    var levelDmg = cls === '군주' ? 0 : lv.dmg;

    function side(w, enc) {
      var blocked = !!w.noEnchant;
      var encStep = blocked ? 0 : Math.max(0, enc);
      var encTier = blocked ? 0 : enc >= 11 ? 5 : enc >= 10 ? 2 : 0;
      var undeadBase = materialUndead(w) + buffUndead;
      var undeadMax = undeadBase > 0 ? undeadBase + (blocked ? 0 : enc) : 0;
      var acc = (w.acc || 0) + encStep + buffAcc + lv.acc + st.acc;
      var hit = lookupHit(db, DK.victimAc, acc);
      return {
        lo: maxDice ? w.small : 1,
        hi: w.small,
        plus: encStep,
        vlo: undeadMax > 0 ? 1 : 0,
        vhi: undeadMax,
        fix: (w.flat || 0) + encTier + (w.spell || 0) + buffDmg + levelDmg + st.dmg,
        hit: hit == null ? 0.95 : hit,
        acc: acc
      };
    }

    var transform = '';
    if (sheet.transform) {
      transform = typeof sheet.transform === 'string'
        ? sheet.transform
        : (sheet.transform.id || sheet.transform.name || sheet.transform.n || '');
      if (transform === '노변신') transform = '';
    }
    var apsRow = transform ? db.aps[transform] : null;
    var aps = apsRow ? Number(apsRow['기사_' + mainW.type]) || 0 : 0;

    return {
      build: {
        main: side(mainW, mainEnc),
        sub: offW ? side(offW, offEnc) : null,
        dagger: offW ? dualProcRate(level) : 0,
        aps: aps > 0 ? aps : DK.base.aps
      },
      info: {
        cls: cls,
        level: level,
        str: str,
        transform: transform,
        apsFromTransform: aps > 0,
        mainLabel: '+' + mainEnc + ' ' + mainName,
        subLabel: offW ? '+' + offEnc + ' ' + offName : ''
      }
    };
  }

  var CHAR_PAGE = '/guide/character.html';
  var LOAD_MSG = {
    login: '내 캐릭터는 로그인한 회원만 불러올 수 있습니다. 로그인한 뒤 <b>내 캐릭터</b> 페이지에서 캐릭터를 설정하고 <b>저장</b>해 주세요.',
    none: '저장된 내 캐릭터가 없습니다. <b>내 캐릭터</b> 페이지에서 클래스·레벨·스탯·장비·버프를 설정하고 <b>저장</b>을 누른 뒤, 다시 이 버튼을 눌러 주세요.',
    cls: '이 시뮬레이터는 근거리 캐릭터(도적·기사·군주) 기준입니다. <b>내 캐릭터</b>에서 해당 클래스를 저장하고 <b>대표 캐릭터</b>로 지정한 뒤 다시 불러와 주세요.',
    nomain: '대표 캐릭터가 <b>설정없음</b>입니다. <b>내 캐릭터</b>에서 클래스를 저장한 뒤 <b>「이 클래스를 대표 캐릭터로」</b>를 눌러 주세요.',
    weapon: '내 캐릭터에 계산할 수 있는 근거리 무기가 없습니다. <b>내 캐릭터</b> 페이지에서 무기를 장착하고 <b>저장</b>해 주세요.',
    engine: '계산 데이터를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.'
  };

  var SIM_HTML =
    '<div class="dg-sim-head">' +
      '<span class="dg-sim-tag">INTERACTIVE</span>' +
      '<h3>사냥 효율 시뮬레이터</h3>' +
      '<p>다음 몬스터까지 이동 시간을 바꿔 보면서 어느 세팅이 더 빠른지 확인해 보세요.</p>' +
    '</div>' +
    '<div class="dg-sim-control">' +
      '<div class="dg-sim-label-row">' +
        '<label class="dg-sim-label">다음 몬스터까지 이동 시간 <small>([1] 촐+용 기준)</small></label>' +
        '<span class="dg-sim-value"><b class="js-move-val"></b>초 <span class="dg-sim-cells js-move-cells"></span></span>' +
      '</div>' +
      '<input type="range" class="dg-sim-range js-move" min="0" max="15" step="0.1" aria-label="다음 몬스터까지 이동 시간(초)">' +
      '<div class="dg-sim-scale"><span>0초</span><span>5초</span><span>10초</span><span>15초</span></div>' +
      '<div class="dg-sim-presets js-presets"></div>' +
      '<label class="dg-sim-check">' +
        '<input type="checkbox" class="js-need-acc">' +
        '<span>명중 필요한 사냥터 일경우 체크해주세요</span>' +
      '</label>' +
    '</div>' +
    '<div class="dg-sim-me">' +
      '<div class="dg-sim-me-row">' +
        '<div class="dg-sim-me-info js-me-info"></div>' +
        '<div class="dg-sim-me-btns">' +
          '<button type="button" class="dg-sim-me-load js-me-load">대표 캐릭터 불러오기</button>' +
          '<button type="button" class="dg-sim-reset js-me-reset" hidden>글 기준 스펙으로</button>' +
        '</div>' +
      '</div>' +
      '<div class="dg-sim-me-msg js-me-msg" hidden></div>' +
    '</div>' +
    '<div class="dg-sim-cards dg-sim-cards-3">' +
      '<section class="dg-sim-card js-card-a">' +
        '<div class="dg-sim-card-head"><span class="dg-sim-no">1</span><div><b>촐+용 + 킹버그베어</b><small class="js-sub-a">추타 +2 · 플리커 없음</small></div><span class="dg-sim-badge js-badge-a"></span></div>' +
        '<dl class="js-stats-a"></dl>' +
      '</section>' +
      '<section class="dg-sim-card js-card-b">' +
        '<div class="dg-sim-card-head"><span class="dg-sim-no">2</span><div><b>촐+용+플 + 서큐버스</b><small>이속 +14.4% · 플리커 상시</small></div><span class="dg-sim-badge js-badge-b"></span></div>' +
        '<dl class="js-stats-b"></dl>' +
      '</section>' +
      '<section class="dg-sim-card js-card-c">' +
        '<div class="dg-sim-card-head"><span class="dg-sim-no">3</span><div><b>촐+용+플 + 흑장로</b><small>MP+15/64초 · 콜라이트닝 추타환산 +0.7 · 플리커 상시</small></div><span class="dg-sim-badge js-badge-c"></span></div>' +
        '<dl class="js-stats-c"></dl>' +
      '</section>' +
    '</div>' +
    '<p class="dg-sim-verdict js-verdict"></p>' +
    '<p class="dg-sim-foot js-foot"></p>' +
    '<div class="dg-sim-modal js-acc-modal" hidden>' +
      '<div class="dg-sim-modal-card" role="dialog" aria-modal="true" aria-labelledby="dg-sim-acc-title">' +
        '<h4 id="dg-sim-acc-title">명중 필요 사냥터 안내</h4>' +
        '<ol class="dg-sim-modal-list">' +
          '<li>버땅일반 이하: 명중 필요 없음. 체크 해제하세요</li>' +
          '<li>버땅심연 및 그신1층 이상 명중 필요함. 체크 해주세요</li>' +
          '<li>단 52렙 힘 27~29 되면 버땅심연 및 그신1층에서도 명중 필요없음. 체크 해제하세요</li>' +
        '</ol>' +
        '<p class="dg-sim-modal-note">※ 체크시 킹버그의 명중+2가 적용되어 계산됩니다.</p>' +
        '<button type="button" class="dg-sim-modal-ok js-acc-modal-ok">확인</button>' +
      '</div>' +
    '</div>';

  widgets['dk-flicker-sim'] = function (root, state) {
    if (state.move == null) state.move = DK.defaultMove;
    if (state.needAcc == null) state.needAcc = false;

    var box = document.createElement('div');
    box.className = 'dg-sim';
    box.innerHTML = SIM_HTML;
    root.appendChild(box);

    function $(cls) { return box.querySelector('.' + cls); }
    var moveInput = $('js-move');
    var presetBox = $('js-presets');
    var loadBtn = $('js-me-load');
    var resetBtn = $('js-me-reset');
    var msgBox = $('js-me-msg');
    var needAccInput = $('js-need-acc');
    var accModal = $('js-acc-modal');
    var presetButtons = [];
    var hitDb = state.hitDb || null;

    function paintPresetBtn(p) {
      p.el.querySelector('b').textContent = p.label;
      p.el.querySelector('small').textContent =
        fmt(p.move, Math.abs(p.move * 10 - Math.round(p.move * 10)) < 1e-6 ? 1 : 2) + '초 · ' +
        fmt(p.move * DK.cellsPerSec, 1) + '칸';
    }

    DK.presets.forEach(function (preset) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'dg-sim-preset';
      btn.innerHTML = '<b></b><small></small>';
      var entry = { el: btn, label: preset.label, move: preset.move, dynamicBe: !!preset.dynamicBe };
      paintPresetBtn(entry);
      btn.addEventListener('click', function () {
        state.move = entry.move;
        moveInput.value = String(entry.move);
        render();
      });
      presetBox.appendChild(btn);
      presetButtons.push(entry);
    });

    moveInput.value = String(state.move);
    moveInput.addEventListener('input', function () {
      state.move = clampNum(moveInput.value, 0, 15, DK.defaultMove);
      render();
    });

    function closeAccModal() {
      accModal.hidden = true;
    }
    function openAccModal() {
      accModal.hidden = false;
    }
    needAccInput.checked = !!state.needAcc;
    needAccInput.addEventListener('change', function () {
      state.needAcc = !!needAccInput.checked;
      openAccModal();
      ensureHitDb().then(render);
    });
    $('js-acc-modal-ok').addEventListener('click', closeAccModal);
    accModal.addEventListener('click', function (ev) {
      if (ev.target === accModal) closeAccModal();
    });

    function ensureHitDb() {
      if (hitDb) return Promise.resolve(hitDb);
      return loadEngine().then(function (db) {
        hitDb = db.hit || null;
        state.hitDb = hitDb;
        return hitDb;
      }, function () { return null; });
    }
    ensureHitDb();

    function showMsg(code) {
      if (!code) {
        msgBox.hidden = true;
        msgBox.innerHTML = '';
        return;
      }
      var link = code === 'engine' ? '' : ' <a class="dg-sim-me-link" href="' + CHAR_PAGE + '">내 캐릭터 페이지로 →</a>';
      msgBox.innerHTML = LOAD_MSG[code] + link;
      msgBox.hidden = false;
    }

    loadBtn.addEventListener('click', function () {
      loadBtn.disabled = true;
      loadBtn.textContent = '불러오는 중…';
      showMsg('');
      readMyStore()
        .then(function (store) {
          var picked = requireMainSheet(store);
          return loadEngine().then(function (db) {
            return buildFromSheet(db, picked.cls, picked.sheet);
          }, function () {
            throw new SimError('engine');
          });
        })
        .then(function (mine) {
          state.mine = mine;
          render();
        })
        .catch(function (err) {
          showMsg(err && err.code ? err.code : 'engine');
        })
        .then(function () {
          loadBtn.disabled = false;
          loadBtn.textContent = '대표 캐릭터 불러오기';
        });
    });

    resetBtn.addEventListener('click', function () {
      state.mine = null;
      showMsg('');
      render();
    });

    function paintInfo(a, b) {
      var mine = state.mine;
      var html;
      if (mine) {
        var i = mine.info;
        var bd = mine.build;
        html = '<b class="dg-sim-me-title">내 캐릭터</b>' +
          '<span>' + esc(i.cls) + ' ' + i.level + '레벨 · 힘 ' + i.str + ' (버프 포함)' +
          (i.transform ? ' · ' + esc(i.transform) : '') + '</span>' +
          '<span>주무기 ' + esc(i.mainLabel) +
          (i.subLabel ? ' · 보조무기 ' + esc(i.subLabel) + ' (듀얼대거 ' + fmt(bd.dagger * 100, 0) + '%)' : '') + '</span>' +
          '<span>초당 ' + fmt(bd.aps, 2) + '타' + (i.apsFromTransform ? '' : ' (변신 정보 없음, 기본값)') +
          ' · 명중 ' + fmt(bd.main.hit * 100, 1) + '% · 기본 고정 추타 +' + bd.main.fix +
          ' · 1타 평균 ' + fmt(b.perHit, 1) + '</span>';
      } else {
        html = '<b class="dg-sim-me-title">글 기준 스펙</b>' +
          '<span>도적 34레벨 · 힘 20 · 유산·군업 포함 풀버프</span>' +
          '<span>주무기 4(+9) · 보조무기 4(+7) (듀얼대거 18%)</span>' +
          '<span>초당 2.88타 · 명중 95% · 기본 고정 추타 +24 · 1타 평균 ' + fmt(b.perHit, 1) + '</span>';
      }
      $('js-me-info').innerHTML = html;
      resetBtn.hidden = !mine;
    }

    function paintStats(dl, r, opts) {
      var rows = [
        ['고정 추타', '+' + r.fix],
        ['명중', fmt(r.hitPct, 1) + '%'],
        ['1타 평균 대미지', fmt(r.perHit, 1)],
        ['타당 기대 대미지', fmt(r.expDmg, 2)],
        ['DPS', fmt(r.dps, 2)],
        ['평균 처치 타수', fmt(r.swings, 2) + '타'],
        ['전투 시간', fmt(r.combat, 2) + '초'],
        ['이동 시간', fmt(r.move, 2) + '초']
      ];
      if (r.recast > 0) rows.push(['플리커 재시전 모션', fmt(r.recast, 2) + '초']);
      rows.push(['1마리 사이클', fmt(r.cycle, 2) + '초']);
      var html = rows.map(function (row) {
        return '<div><dt>' + row[0] + '</dt><dd>' + row[1] + '</dd></div>';
      }).join('');
      html += '<div class="dg-sim-kph"><dt>시간당 처치</dt><dd><b>' + fmt(r.perHour, 1) + '</b>마리</dd></div>';
      dl.innerHTML = html;
      if (opts && opts.subEl) {
        opts.subEl.textContent = opts.needAcc
          ? '추타 +2 · 명중 +2 · 플리커 없음'
          : '추타 +2 · 플리커 없음';
      }
    }

    function paintBadge(badge, card, mine, rivals) {
      var bestOther = 0;
      rivals.forEach(function (r) {
        if (r.perHour > bestOther) bestOther = r.perHour;
      });
      var diff = mine.perHour - bestOther;
      card.classList.remove('is-win', 'is-lose');
      badge.classList.remove('is-win', 'is-lose', 'is-tie');
      if (Math.abs(diff) < 0.05) {
        badge.textContent = '동률';
        badge.classList.add('is-tie');
        return;
      }
      var pct = bestOther > 0 ? (diff / bestOther) * 100 : 0;
      if (diff > 0) {
        badge.textContent = '+' + fmt(pct, 1) + '% 우세';
        badge.classList.add('is-win');
        card.classList.add('is-win');
      } else {
        badge.textContent = fmt(pct, 1) + '%';
        badge.classList.add('is-lose');
        card.classList.add('is-lose');
      }
    }

    function breakEvenMove(combatNoFlicker, combatFlicker, aps) {
      var k = recastFactor(aps);
      var gap = k * combatFlicker - combatNoFlicker;
      if (gap > 0 && 1 - k * DK.moveRatio > 0) return gap / (1 - k * DK.moveRatio);
      return null;
    }

    function render() {
      var build = state.mine ? state.mine.build : DK.base;
      var pair = buildsForCompare(build, !!state.needAcc, hitDb);
      var moveFast = state.move * DK.moveRatio;
      var a = scenario(pair.king, DK.kingbugDmg, state.move, false);
      var b = scenario(pair.succu, 0, moveFast, true);
      var c = scenario(pair.succu, DK.elderDmg, moveFast, true);

      var onTenth = Math.abs(state.move * 10 - Math.round(state.move * 10)) < 1e-6;
      $('js-move-val').textContent = fmt(state.move, onTenth ? 1 : 2);
      $('js-move-cells').textContent = '약 ' + fmt(state.move * DK.cellsPerSec, 1) + '칸';
      moveInput.style.setProperty('--fill', (state.move / 15 * 100) + '%');

      paintInfo(a, b);
      paintStats($('js-stats-a'), a, { subEl: $('js-sub-a'), needAcc: !!state.needAcc });
      paintStats($('js-stats-b'), b);
      paintStats($('js-stats-c'), c);
      paintBadge($('js-badge-a'), $('js-card-a'), a, [b, c]);
      paintBadge($('js-badge-b'), $('js-card-b'), b, [a, c]);
      paintBadge($('js-badge-c'), $('js-card-c'), c, [a, b]);

      var rows = [
        { key: 'a', label: '[1] 촐+용 + 킹버그베어', r: a },
        { key: 'b', label: '[2] 촐+용+플 + 서큐버스', r: b },
        { key: 'c', label: '[3] 촐+용+플 + 흑장로', r: c }
      ];
      rows.sort(function (x, y) { return y.r.perHour - x.r.perHour; });
      var top = rows[0];
      var second = rows[1];
      var verdict = $('js-verdict');
      var lead = top.r.perHour - second.r.perHour;
      if (Math.abs(lead) < 0.05) {
        verdict.innerHTML = '지금 조건에서는 상위 세팅의 사냥 속도가 <b>비슷합니다</b>.';
      } else {
        verdict.innerHTML = '지금 조건에서는 <b>' + top.label + '</b>가 2위보다 시간당 <b>' +
          fmt(lead, 1) + '마리</b> 더 잡습니다 (+' +
          fmt(lead / second.r.perHour * 100, 1) + '%).';
      }

      var beSuccu = breakEvenMove(a.combat, b.combat, build.aps);
      var beElder = breakEvenMove(a.combat, c.combat, build.aps);
      var be = beElder != null ? beElder : beSuccu;
      var text = '';
      if (beSuccu != null) {
        text += '킹버그↔서큐 손익분기: 이동 ' + fmt(beSuccu, 2) + '초 (약 ' +
          fmt(beSuccu * DK.cellsPerSec, 1) + '칸). ';
      } else {
        text += '킹버그↔서큐: 이동과 무관하게 서큐가 유리. ';
      }
      if (beElder != null) {
        text += '킹버그↔흑장로 손익분기: 이동 ' + fmt(beElder, 2) + '초 (약 ' +
          fmt(beElder * DK.cellsPerSec, 1) + '칸). 이보다 멀면 흑장로, 가까우면 킹버그가 유리합니다.';
      } else {
        text += '킹버그↔흑장로: 이동과 무관하게 흑장로가 유리합니다.';
      }
      text += ' 흑장로는 서큐와 같이 플리커를 유지하면서 콜라이트닝을 추타 +' + DK.elderDmg + '로 환산해 넣었습니다.';
      if (state.needAcc) {
        text += ' 명중 필요 사냥터 모드: 피격자 AC ' + pair.victimAc +
          ' 기준으로 명중을 다시 계산했고, 킹버그베어 세팅에 명중 +' + DK.kingbugAcc + '를 반영했습니다.';
      } else {
        text += ' 몬스터는 버땅 일반(HP ' + DK.hp + ', AC ' + DK.victimAc + ') 기준입니다.';
      }
      text += ' 체력은 HP ' + DK.hp + ', 플리커 재시전 모션(60초마다 타격 1번 시간)을 포함합니다.';
      if (state.mine) text += ' 인형은 각 세팅의 킹버그베어·서큐버스·흑장로로 계산하고 내 캐릭터의 인형은 제외합니다.';
      $('js-foot').textContent = text;

      presetButtons.forEach(function (p) {
        if (p.dynamicBe && be != null && isFinite(be) && be >= 0) {
          p.move = Math.round(be * 100) / 100;
          paintPresetBtn(p);
        }
        p.el.classList.toggle('is-on', Math.abs(p.move - state.move) < 0.051);
      });
    }

    render();
  };

  window.DgBoardWidgets = {
    mount: mount,
    register: function (name, factory) { widgets[name] = factory; }
  };
})();
