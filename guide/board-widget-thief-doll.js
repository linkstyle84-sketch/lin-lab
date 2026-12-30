/* 도적 마법인형 비교 시뮬 — board-widgets.js 의 DgBoardWidgets.register 사용 */
(function () {
  if (!window.DgBoardWidgets || !DgBoardWidgets.register) return;

  var MOVE = {
    moveRatio: 4.58 / 5.24,
    cellsPerSec: 15 / 5.24,
    defaultMove: 3.0
  };

  var MONSTERS = [
    { id: 'normal', label: '버땅 일반', hp: 330, ac: -55 },
    { id: 'abyss', label: '버땅 심연', hp: 400, ac: -70 }
  ];

  var DOLLS = [
    { id: 'werewolf', stage: 1, name: '늑대인간', icon: '/guide/dolls/werewolf.png', fx: '근/원 대미지 +1', dmg: 1, acc: 0, flicker: false, note: '' },
    { id: 'crustacean', stage: 1, name: '크러스트시안', icon: '/guide/dolls/crustacean.png', fx: '근/원 명중 +1', dmg: 0, acc: 1, flicker: false, note: '' },
    { id: 'snowman', stage: 2, name: '눈사람', icon: '/guide/dolls/snowman.png', fx: '근거리 대미지 +1, 명중 +1', dmg: 1, acc: 1, flicker: false, note: '' },
    { id: 'succubus', stage: 2, name: '서큐버스', icon: '/guide/dolls/succubus.png', fx: '64초 MP+15', dmg: 0, acc: 0, flicker: true, note: '플리커 유지' },
    { id: 'kingbugbear', stage: 3, name: '킹 버그베어', icon: '/guide/dolls/kingbugbear.png', fx: '근거리 대미지 +2, 명중 +2', dmg: 2, acc: 2, flicker: false, note: '' },
    { id: 'elderblack', stage: 3, name: '흑장로', icon: '/guide/dolls/elderblack.png', fx: '64초 MP+15 · 콜라이트닝 추타환산 +0.7', dmg: 0.7, acc: 0, flicker: true, note: '플리커 유지' }
  ];

  var POUCHES = [
    { name: '파우치', ac: 1, max: 10, opt: '' },
    { name: '가죽 파우치', ac: 2, max: 10, opt: '' },
    { name: '은장 파우치', ac: 3, max: 10, opt: 'MR +3' }
  ];

  var CHAR_PAGE = '/guide/character.html';
  var JOIN_PAGE = '/guide/join.html';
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

  function fmt(n, d) { return Number(n).toFixed(d); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }
  function clamp(v, lo, hi, fb) {
    var n = Number(v);
    if (!isFinite(n)) return fb;
    return Math.min(hi, Math.max(lo, n));
  }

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
  function recastFactor(aps) { return 1 + (1 / aps) / 60; }

  function scenario(build, extra, move, flicker, hp) {
    var dist = swingDist(build, extra);
    var expDmg = meanOf(dist);
    var swings = expectedSwings(dist, hp);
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
  function isPouchName(name) {
    return /파우치/.test(name || '');
  }

  /* 클래식 미등장 — 데이터(DB)는 유지, 선택 목록에서만 제외 */
  var HIDDEN_WEAPONS = { '오리하루콘 단검': 1 };
  var WEAPON_ICON_FALLBACK = {
    '강철 단검': '20820.png',
    '요정족 단검': '33.png'
  };

  function uniqueWeapons(db) {
    var map = {};
    Object.keys(db.weapons || {}).forEach(function (key) {
      var w = db.weapons[key];
      if (!w || w.type === '활' || w.type === '화살') return;
      if (HIDDEN_WEAPONS[w.name]) return;
      if (!map[w.name]) map[w.name] = w;
    });
    return Object.keys(map).sort().map(function (n) { return map[n]; });
  }

  function SimError(code) { this.code = code; }

  function pickSheet(store) {
    var chars = (store && store.characters) || {};
    var meleeOk = { '도적': 1, '기사': 1, '군주': 1 };
    function cloneSheet(p, cls) {
      return { cls: cls, sheet: JSON.parse(JSON.stringify(p.sheet)) };
    }
    var main = window.DgMember && DgMember.getMainCls
      ? DgMember.getMainCls(store)
      : (store && store.mainCls);
    if (!main) return null;
    if (meleeOk[main] && chars[main] && chars[main].sheet) {
      return cloneSheet(chars[main], main);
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
    /* 인형 비교 시뮬: 장착 인형은 빼고 불러와 무인형 기준으로 비교 */
    if (picked.sheet && picked.sheet.gear) picked.sheet.gear.doll = '';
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
    }, function () { throw new SimError('none'); });
  }

  function buildCombat(db, cls, sheet, victimAc, doll) {
    var gear = sheet.gear || {};
    var buffsOn = sheet.buffs || {};
    var mainName = gearName(gear.weapon);
    var mainEnc = Number(sheet.weaponEnchant) || 0;
    if (!mainEnc && gear.weapon && typeof gear.weapon === 'object') mainEnc = Number(gear.weapon.enchant) || 0;
    var mainW = findWeapon(db, mainName, mainEnc);
    if (!mainW || mainW.type === '활') throw new SimError('weapon');

    var offName = gearName(gear.shield);
    var offEnc = gear.shield && typeof gear.shield === 'object' ? Number(gear.shield.enchant) || 0 : 0;
    var offIsPouch = isPouchName(offName);
    var offW = null;
    if (cls === '도적' && !offIsPouch && offName && buffsOn['듀얼대거']) {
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
    allBuffs(db).forEach(function (b) {
      if (!buffsOn[b.id]) return;
      if (!buffAllowedForCls(b, cls)) return;
      var add = Number(b.str);
      if (isFinite(add) && add > 0) str += add;
      if (b.rankStat) {
        if (cls === '요정') { /* melee sim ignores DEX */ }
        else if (cls !== '마법사') str += Number(b.rankStat) || 1;
      }
      if (b.direct === 'dmg' || b.direct === 'dr' || b.pickOne === 'elf_ranged' || b.scope === 'victim') return;
      buffDmg += Number(b.dmg) || 0;
      buffAcc += Number(b.acc) || 0;
      buffUndead += Number(b.undead) || 0;
      if (b.maxDice) maxDice = true;
    });

    var dollDmg = doll ? Number(doll.dmg) || 0 : 0;
    var dollAcc = doll ? Number(doll.acc) || 0 : 0;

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
      var acc = (w.acc || 0) + encStep + buffAcc + dollAcc + lv.acc + st.acc;
      var hit = lookupHit(db, victimAc, acc);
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
        aps: aps > 0 ? aps : 2.88
      },
      info: {
        cls: cls,
        level: level,
        str: str,
        transform: transform,
        mainLabel: '+' + mainEnc + ' ' + mainName,
        offLabel: offName ? ('+' + offEnc + ' ' + offName + (offIsPouch ? ' (파우치)' : '')) : '없음',
        offIsPouch: offIsPouch
      },
      dollDmg: dollDmg
    };
  }

  var BUFF_SORT_ORDER = [
    '랭킹스탯상승', '랭킹방어력강화1', '랭킹방어력강화2',
    '랭킹생명력강화1', '랭킹생명력강화2', '랭킹생명력강화3', '랭킹생명력강화4', '랭킹생명력강화5', '랭킹생명력강화6',
    '듀얼대거', '플리커스텝', '디셉션', '베일', '위브', '스틸', '스내치',
    '보안서비스', '구독', '청명한기운', '신성한오만의유산', '신성한아덴의유산', '빛나는여정의증표', '전강',
    '실드', '블레스드아머', '인챈트마이티', '인챈트덱스터리티',
    '홀리웨폰', '인챈트웨폰', '블레스웨폰',
    '바운스어택', '기사리덕션아머', '기사솔리드캐리지', '브레스오브파이어', '브레스오브어스', '아이언스킨', '버서커스',
    '글로잉오라', '브레이브오라',
    '페스티벌든든한간식', '감사의전야제', '따뜻한붕어빵', '따뜻한쑥호떡', '따뜻한군고구마', '청명한팬케이크', '청명한밤파이', '청명한무화과찹쌀떡',
    '맛있는왕뚜껑', '든든한왕뚜껑', '화끈한왕뚜껑', '개운한왕뚜껑'
  ];
  var BUFF_SORT_INDEX = (function () {
    var map = {};
    BUFF_SORT_ORDER.forEach(function (id, i) { map[id] = i; });
    return map;
  })();

  function normalizeBuff(b) {
    if (!b || !b.id) return null;
    var icon = b.icon || b.i || (b.id + '.png');
    return {
      id: b.id,
      label: b.label || b.n || b.id,
      n: b.n || b.label || b.id,
      icon: icon,
      i: b.i || b.icon || icon,
      scope: b.scope || 'common',
      dmg: Number(b.dmg) || 0,
      acc: Number(b.acc) || 0,
      dr: Number(b.dr) || 0,
      er: Number(b.er) || 0,
      sp: Number(b.sp) || 0,
      str: Number(b.str) || 0,
      dex: Number(b.dex) || 0,
      ac: Number(b.ac) || 0,
      foeAc: b.foeAc != null ? Number(b.foeAc) : 0,
      foeDmg: b.foeDmg != null ? Number(b.foeDmg) : 0,
      hp: Number(b.hp) || 0,
      mp: Number(b.mp) || 0,
      weight: Number(b.weight) || 0,
      undead: Number(b.undead) || 0,
      note: b.note || '',
      row: b.row || '',
      group: b.group || b.pickOne || null,
      pickOne: b.pickOne || b.group || null,
      rankStat: b.rankStat,
      dual: !!b.dual,
      maxDice: !!b.maxDice,
      melee: !!b.melee,
      direct: b.direct || null
    };
  }

  /* 내 캐릭터(DBBUFFS) + DPS DB 병합. 아이콘·랭킹·도적버프는 DBBUFFS 우선 */
  function allBuffs(db) {
    var map = {};
    function put(raw) {
      var n = normalizeBuff(raw);
      if (!n) return;
      var prev = map[n.id];
      if (!prev) {
        map[n.id] = n;
        return;
      }
      map[n.id] = Object.assign({}, prev, n, {
        dmg: n.dmg || prev.dmg,
        acc: n.acc || prev.acc,
        str: n.str || prev.str,
        dex: n.dex || prev.dex,
        icon: (n.i || n.icon) ? n.icon : prev.icon,
        i: (n.i || n.icon) ? (n.i || n.icon) : prev.i,
        note: n.note || prev.note,
        row: n.row || prev.row,
        rankStat: n.rankStat != null ? n.rankStat : prev.rankStat
      });
    }
    (db && db.buffs || []).forEach(put);
    (window.DBBUFFS || []).forEach(put);
    return Object.keys(map).map(function (k) { return map[k]; });
  }

  function buffAllowedForCls(b, cls) {
    if (!b || b.id === '헤이스트') return false;
    if (window.DBBUFF_BLIND && DBBUFF_BLIND[b.id]) return false;
    if (b.id === '아이언스킨' && cls !== '요정') return false;
    if (!buffIconFile(b)) return false;
    if (b.scope === 'victim' || b.direct === 'dmg' || b.direct === 'dr' || b.pickOne === 'elf_ranged') return false;
    if (b.scope === 'thief') return cls === '도적';
    if (b.scope === 'elf') return cls === '요정';
    if (b.scope === 'knight') return cls === '기사';
    return b.scope === 'common' || !b.scope;
  }

  function usableBuffs(db, cls) {
    var list = allBuffs(db).filter(function (b) { return buffAllowedForCls(b, cls); });
    list.sort(function (a, b) {
      var ia = BUFF_SORT_INDEX[a.id];
      var ib = BUFF_SORT_INDEX[b.id];
      if (ia == null) ia = 5000;
      if (ib == null) ib = 5000;
      if (ia !== ib) return ia - ib;
      return String(a.label || a.id).localeCompare(String(b.label || b.id), 'ko');
    });
    return list;
  }

  function buffGroupOf(b) {
    return b.pickOne || b.group || null;
  }

  function buffIconFile(b) {
    if (!b) return '';
    return b.icon || b.i || (b.id ? b.id + '.png' : '');
  }

  function buffIconHtml(b) {
    var file = buffIconFile(b);
    if (file) return '<img alt="" src="/guide/buff-icons/' + esc(file) + '">';
    return '<span class="dg-doll-ico-fallback">' + esc(String(b.label || b.n || b.id || '?').slice(0, 1)) + '</span>';
  }

  function rankStatLabel(cls) {
    if (cls === '요정') return 'DEX';
    if (cls === '마법사') return 'INT';
    return 'STR';
  }

  function buffTipLines(b, cls) {
    if (!b) return [];
    var note = String(b.note || '').trim();
    var skip = { '타격자': 1, '피격자': 1, '기사': 1, '근거리': 1, '요정 원거리 택1': 1 };
    var lines = [];
    if (note && !skip[note]) lines.push(note);
    if (b.rankStat) lines.unshift('현재 클래스: ' + rankStatLabel(cls) + '+' + (Number(b.rankStat) || 1));
    if (!note || skip[note]) {
      if (b.ac) lines.push('AC -' + b.ac);
      if (b.str) lines.push('STR +' + b.str);
      if (b.dex) lines.push('DEX +' + b.dex);
      if (b.dmg) lines.push('추타 +' + b.dmg);
      if (b.acc) lines.push('명중 +' + b.acc);
      if (b.dr) lines.push('대미지 감소 +' + b.dr);
      if (b.er) lines.push('ER +' + b.er);
      if (b.sp) lines.push('SP +' + b.sp);
      if (b.hp) lines.push('HP +' + b.hp);
      if (b.mp) lines.push('MP +' + b.mp);
      if (b.weight) lines.push('무게 +' + b.weight);
    }
    var g = buffGroupOf(b);
    if (g === '랭킹방어') lines.push('택1 · 랭킹 방어력 강화');
    else if (g === '랭킹생명') lines.push('택1 · 랭킹 생명력 강화');
    return lines;
  }

  function buffTipHtml(b, cls) {
    if (!b) return '';
    var file = buffIconFile(b);
    var lines = buffTipLines(b, cls);
    return '<div class="dg-doll-buff-tip-row">' +
      (file ? '<img alt="" src="/guide/buff-icons/' + esc(file) + '">' : '') +
      '<div class="dg-doll-buff-tip-body">' +
        '<div class="dg-doll-buff-tip-name">' + esc(b.label || b.n || b.id) + '</div>' +
        (lines.length ? '<div class="dg-doll-buff-tip-sub">' + esc(lines.join('\n')) + '</div>' : '') +
      '</div></div>';
  }

  var buffTipEl = null;
  var buffTipAnchor = null;
  function ensureBuffTip() {
    if (buffTipEl) return buffTipEl;
    buffTipEl = document.createElement('div');
    buffTipEl.className = 'dg-doll-buff-tip';
    buffTipEl.hidden = true;
    buffTipEl.setAttribute('role', 'tooltip');
    document.body.appendChild(buffTipEl);
    return buffTipEl;
  }
  function hideBuffTip() {
    buffTipAnchor = null;
    if (buffTipEl) {
      buffTipEl.hidden = true;
      buffTipEl.innerHTML = '';
    }
  }
  function showBuffTip(b, anchor, cls) {
    if (!b || !anchor) return;
    var tip = ensureBuffTip();
    tip.innerHTML = buffTipHtml(b, cls);
    tip.hidden = false;
    buffTipAnchor = anchor;
    tip.style.left = '0px';
    tip.style.top = '0px';
    var r = anchor.getBoundingClientRect();
    var tw = tip.offsetWidth || 220;
    var th = tip.offsetHeight || 48;
    var left = r.right + 8;
    var top = r.top;
    if (left + tw > window.innerWidth - 8) left = Math.max(8, r.left - tw - 8);
    if (top + th > window.innerHeight - 8) top = Math.max(8, window.innerHeight - th - 8);
    if (top < 8) top = 8;
    tip.style.left = Math.round(left) + 'px';
    tip.style.top = Math.round(top) + 'px';
  }

  var itemDbPromise = null;
  function ensureItemDb() {
    if (window.DBGEAR) return Promise.resolve();
    if (itemDbPromise) return itemDbPromise;
    itemDbPromise = new Promise(function (resolve) {
      var s = document.createElement('script');
      s.src = '/guide/db-gear.js?v=20261218a';
      s.onload = function () { resolve(); };
      s.onerror = function () { resolve(); };
      document.head.appendChild(s);
    });
    return itemDbPromise;
  }

  function itemIconByName(name) {
    if (!name) return '';
    if (window.DBGEAR) {
      var gkeys = Object.keys(window.DBGEAR);
      for (var j = 0; j < gkeys.length; j++) {
        var g = window.DBGEAR[gkeys[j]];
        if (g && g.n === name && g.i) return '/guide/item-icons/' + g.i;
      }
    }
    if (window.DBITEMS) {
      var keys = Object.keys(window.DBITEMS);
      for (var i = 0; i < keys.length; i++) {
        var it = window.DBITEMS[keys[i]];
        if (it && it.n === name && it.i) return '/guide/item-icons/' + it.i;
      }
    }
    if (WEAPON_ICON_FALLBACK[name]) return '/guide/item-icons/' + WEAPON_ICON_FALLBACK[name];
    return '';
  }

  function gearArtHtml(name) {
    var src = itemIconByName(name);
    if (src) return '<img class="dg-doll-art" alt="" src="' + esc(src) + '">';
    return '<span class="dg-doll-art"></span>';
  }

  var CHAR_SLOTS = [
    { key: 'necklace', label: '목걸이', l: 53.51, t: 15.10, w: 15.20, h: 11.52 },
    { key: 'helmet', label: '투구', l: 69.01, t: 9.91, w: 15.20, h: 11.52 },
    { key: 'cloak', label: '망토', l: 73.11, t: 26.50, w: 15.20, h: 11.52 },
    { key: 'shirt', label: '티', l: 41.96, t: 26.62, w: 15.20, h: 11.52 },
    { key: 'armor', label: '갑옷', l: 57.76, t: 26.50, w: 15.20, h: 11.52 },
    { key: 'ring1', label: '반지(좌)', l: 28.89, t: 38.25, w: 15.20, h: 11.52 },
    { key: 'weapon', label: '무기', l: 29.65, t: 50.58, w: 15.20, h: 11.52 },
    { key: 'belt', label: '벨트', l: 59.58, t: 38.25, w: 15.20, h: 11.52 },
    { key: 'ring2', label: '반지(우)', l: 71.44, t: 52.66, w: 15.20, h: 11.52 },
    { key: 'gloves', label: '장갑', l: 44.08, t: 44.36, w: 15.20, h: 11.52 },
    { key: 'shield', label: '보조선택', l: 74.93, t: 41.37, w: 15.20, h: 11.52 },
    { key: 'boots', label: '신발', l: 74.78, t: 76.27, w: 15.20, h: 11.52 }
  ];
  var CHAR_STAT_OVL = [
    { id: 'level', l: 31.55, t: 5.46, w: 14.14, h: 3.66, ctrl: true },
    { id: 'hp', l: 29.1, t: 12.20, w: 23.8, h: 3.7, pair: true, tone: 'hp' },
    { id: 'mp', l: 29.1, t: 16.60, w: 23.8, h: 3.7, pair: true, tone: 'mp' },
    { id: 'ac', l: 29.1, t: 20.85, w: 23.8, h: 3.7 },
    { id: 'foodLbl', text: '분배스탯', l: 4.2, t: 32.02, w: 11.2, h: 2.8, lbl: true },
    { id: 'food', l: 24.8, t: 32.02, w: 9.4, h: 2.8, cover: true },
    { id: 'str', l: 14.70, t: 37.85, w: 13.2, h: 3.4, ctrl: true },
    { id: 'dex', l: 14.70, t: 42.15, w: 13.2, h: 3.4, ctrl: true },
    { id: 'con', l: 14.70, t: 46.55, w: 13.2, h: 3.4, ctrl: true },
    { id: 'int', l: 14.70, t: 50.85, w: 13.2, h: 3.4, ctrl: true },
    { id: 'wis', l: 14.70, t: 55.25, w: 13.2, h: 3.4, ctrl: true },
    { id: 'cha', l: 14.70, t: 59.55, w: 13.2, h: 3.4, ctrl: true },
    { id: 'mrLbl', text: '마방(MR)', l: 3.9, t: 65.55, w: 25.0, h: 3.6, lbl: true, box: true },
    { id: 'mr', l: 31.3, t: 65.45, w: 15.2, h: 3.9, cover: true },
    { id: 'er', l: 59.7, t: 88.45, w: 19.7, h: 4.0, cover: true }
  ];
  var ELIXIR_ROWS = [
    { id: 'str', label: 'STR엘릭서', icon: '/guide/ui/elixir/elixir-str.png' },
    { id: 'dex', label: 'DEX엘릭서', icon: '/guide/ui/elixir/elixir-dex.png' },
    { id: 'int', label: 'INT엘릭서', icon: '/guide/ui/elixir/elixir-int.png' },
    { id: 'con', label: 'CON엘릭서', icon: '/guide/ui/elixir/elixir-con.png' },
    { id: 'wis', label: 'WIS엘릭서', icon: '/guide/ui/elixir/elixir-wis.png' },
    { id: 'cha', label: 'CHA엘릭서', icon: '/guide/ui/elixir/elixir-cha.png' }
  ];
  var CLASS_ICON = {
    '군주': '/guide/class-icons/lord.png',
    '기사': '/guide/class-icons/knight.png',
    '요정': '/guide/class-icons/elf.png',
    '마법사': '/guide/class-icons/mage.png',
    '도적': '/guide/class-icons/thief.png'
  };

  function sheetNum(sheet, key, fb) {
    var n = Number(sheet && sheet[key]);
    return isFinite(n) ? n : (fb == null ? 0 : fb);
  }
  function pieceLabel(g) {
    if (!g) return '';
    return typeof g === 'string' ? g : (g.name || g.n || '');
  }
  function pieceEnchant(g) {
    if (!g || typeof g !== 'object') return 0;
    var n = Number(g.enchant);
    return isFinite(n) && n > 0 ? Math.floor(n) : 0;
  }
  function pieceIconSrc(g, asDoll) {
    if (!g) return '';
    if (typeof g === 'object') {
      var icon = g.icon || g.i || '';
      if (icon) {
        if (String(icon).indexOf('/') >= 0) {
          return icon.charAt(0) === '/' ? icon : ('/guide/' + icon);
        }
        if (asDoll || /인형/.test(pieceLabel(g))) return '/guide/dolls/' + icon;
        return '/guide/item-icons/' + icon;
      }
    }
    return itemIconByName(pieceLabel(g));
  }
  function pieceCaption(g) {
    var name = pieceLabel(g);
    if (!name) return '';
    var enc = pieceEnchant(g);
    return (enc ? ('+' + enc + ' ') : '') + name;
  }

  function enchantOptionsHtml(name, cur, slot) {
    var max = isPouchName(name) ? 10 : 11;
    if (!name) return '<span class="dg-doll-enc">—</span>';
    var opts = [];
    for (var e = 0; e <= max; e++) {
      opts.push('<option value="' + e + '"' + (e === cur ? ' selected' : '') + '>+' + e + '</option>');
    }
    return '<select class="dg-doll-enc js-enc" data-slot="' + esc(slot) + '" aria-label="강화">' + opts.join('') + '</select>';
  }

  DgBoardWidgets.register('thief-doll-sim', function (root, state) {
    if (!state.monster) state.monster = 'normal';
    if (state.move == null) state.move = MOVE.defaultMove;
    if (!state.buffs) state.buffs = null;
    if (!state.localGear) state.localGear = null;
    if (!state.dollPick || typeof state.dollPick !== 'object') {
      state.dollPick = {};
      DOLLS.forEach(function (d) { state.dollPick[d.id] = true; });
    } else {
      DOLLS.forEach(function (d) {
        if (state.dollPick[d.id] == null) state.dollPick[d.id] = true;
      });
    }

    var box = document.createElement('div');
    box.className = 'dg-sim dg-doll-sim';
    box.innerHTML =
      '<div class="dg-sim-head">' +
        '<span class="dg-sim-tag">INTERACTIVE</span>' +
        '<h3>도적 마법인형 비교 시뮬레이터</h3>' +
        '<p>내 캐릭터 기준으로 버땅 일반·심연에서 쓸만한 마법인형 효율을 비교합니다. 이 화면에서 바꾼 무기·버프는 <b>저장되지 않습니다</b>.</p>' +
      '</div>' +
      '<div class="dg-sim-me">' +
        '<div class="dg-sim-me-row">' +
          '<div class="dg-sim-me-info js-info">' +
            '<div class="dg-sim-me-top">' +
              '<b class="dg-sim-me-title js-me-title">내 캐릭터 필요</b>' +
              '<div class="dg-sim-me-btns">' +
                '<button type="button" class="dg-sim-me-load js-load">내 캐릭터 불러오기</button>' +
                '<button type="button" class="dg-doll-info-btn js-char-info">내 캐릭터 정보보기</button>' +
              '</div>' +
            '</div>' +
            '<div class="dg-sim-me-sub js-me-sub">내 캐릭터를 불러오면 그 스펙으로 마법인형 효율을 비교할 수 있습니다.</div>' +
          '</div>' +
        '</div>' +
        '<div class="dg-sim-me-msg js-msg" hidden></div>' +
      '</div>' +
      '<div class="dg-doll-controls">' +
        '<div class="dg-sim-label-row">' +
          '<label class="dg-sim-label">다음 몬스터까지 이동 시간 <small>(촐+용 기준)</small></label>' +
          '<span class="dg-sim-value"><b class="js-move-val"></b>초</span>' +
        '</div>' +
        '<input type="range" class="dg-sim-range js-move" min="0" max="15" step="0.1">' +
        '<div class="dg-doll-equip">' +
          '<div class="dg-doll-buff-row">' +
            '<button type="button" class="dg-sim-me-load js-buffs">버프 선택</button>' +
            '<div class="dg-doll-buff-icons js-buff-icons" aria-label="선택된 버프"></div>' +
          '</div>' +
          '<div class="dg-doll-weapon-row">' +
            '<div class="dg-doll-slot js-slot-main" data-slot="weapon"></div>' +
            '<div class="dg-doll-slot js-slot-off" data-slot="shield"></div>' +
            '<button type="button" class="dg-sim-reset js-reset-local" hidden>불러온 장비로 되돌리기</button>' +
          '</div>' +
          '<div class="dg-doll-pick-row">' +
            '<span class="dg-sim-label">마법인형 선택</span>' +
            '<div class="dg-doll-pick-list js-doll-picks" role="group" aria-label="비교할 마법인형"></div>' +
            '<div class="dg-doll-pick-actions">' +
              '<button type="button" class="dg-doll-pick-all js-doll-all">전체</button>' +
              '<button type="button" class="dg-doll-pick-none js-doll-none">해제</button>' +
            '</div>' +
          '</div>' +
          '<div class="dg-doll-row dg-doll-hunt-row">' +
            '<span class="dg-sim-label">사냥터 선택</span>' +
            '<div class="dg-doll-seg js-mon"></div>' +
          '</div>' +
        '</div>' +
      '</div>' +
      '<div class="dg-doll-cards js-cards"></div>' +
      '<p class="dg-sim-verdict js-verdict"></p>' +
      '<p class="dg-sim-foot js-foot"></p>' +
      '<div class="dg-sim-modal js-modal" hidden><div class="dg-sim-modal-card js-modal-card"></div></div>';
    root.appendChild(box);

    function $(c) { return box.querySelector('.' + c); }
    var msgBox = $('js-msg');
    var modal = $('js-modal');
    var modalCard = $('js-modal-card');
    var dbCache = null;

    function showMsg(html) {
      if (!html) { msgBox.hidden = true; msgBox.innerHTML = ''; return; }
      msgBox.hidden = false;
      msgBox.innerHTML = html;
    }

    function activeSheet() {
      if (!state.mine) return null;
      var sheet = JSON.parse(JSON.stringify(state.mine.sheet));
      if (state.buffs) sheet.buffs = state.buffs;
      if (state.localGear) {
        sheet.gear = sheet.gear || {};
        if (state.localGear.weapon) {
          sheet.gear.weapon = state.localGear.weapon;
          sheet.weaponEnchant = Number(state.localGear.weapon.enchant) || 0;
        }
        if (state.localGear.shield !== undefined) sheet.gear.shield = state.localGear.shield;
      }
      return sheet;
    }

    function monster() {
      return MONSTERS.filter(function (m) { return m.id === state.monster; })[0] || MONSTERS[0];
    }

    MONSTERS.forEach(function (m) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'dg-doll-seg-btn';
      btn.textContent = m.label + ' (HP ' + m.hp + ', AC ' + m.ac + ')';
      btn.addEventListener('click', function () {
        state.monster = m.id;
        render();
      });
      $('js-mon').appendChild(btn);
      btn._id = m.id;
    });

    $('js-move').value = String(state.move);
    $('js-move').addEventListener('input', function () {
      state.move = clamp($('js-move').value, 0, 15, MOVE.defaultMove);
      render();
    });

    function closeModal() {
      hideBuffTip();
      modal.hidden = true;
      modalCard.className = 'dg-sim-modal-card js-modal-card';
      modalCard.innerHTML = '';
    }
    modal.addEventListener('click', function (e) { if (e.target === modal) closeModal(); });

    function currentBuffMap() {
      var sheet = activeSheet();
      return Object.assign({}, (sheet && sheet.buffs) || {});
    }

    function paintBuffIcons() {
      var box = $('js-buff-icons');
      if (!box) return;
      if (!state.mine || !dbCache) {
        box.innerHTML = '<span class="dg-doll-buff-empty">캐릭터를 불러오면 버프가 표시됩니다</span>';
        return;
      }
      var onMap = currentBuffMap();
      var list = usableBuffs(dbCache, state.mine.cls).filter(function (b) { return !!onMap[b.id]; });
      if (!list.length) {
        box.innerHTML = '<span class="dg-doll-buff-empty">선택된 버프 없음</span>';
        return;
      }
      box.innerHTML = list.map(function (b) {
        return '<span class="dg-doll-buff-ico" title="' + esc(b.label || b.id) + '">' + buffIconHtml(b) + '</span>';
      }).join('');
    }

    function setLocalWeapon(slot, name, enc) {
      if (!state.localGear) state.localGear = {};
      if (slot === 'weapon') {
        if (!name) return;
        state.localGear.weapon = { name: name, enchant: enc };
      } else {
        state.localGear.shield = name
          ? { name: name, enchant: enc, opt: (POUCHES.filter(function (p) { return p.name === name; })[0] || {}).opt || '' }
          : '';
      }
      $('js-reset-local').hidden = false;
    }

    function selectedDolls() {
      return DOLLS.filter(function (d) { return !!state.dollPick[d.id]; });
    }

    function paintDollPicks() {
      var box = $('js-doll-picks');
      if (!box) return;
      box.innerHTML = DOLLS.map(function (d) {
        var on = !!state.dollPick[d.id];
        return '<button type="button" class="dg-doll-pick-chip' + (on ? ' on' : '') + '" data-doll="' + esc(d.id) +
          '" aria-pressed="' + (on ? 'true' : 'false') + '" title="' + esc(d.name + ' · ' + d.fx) + '">' +
          '<img alt="" src="' + esc(d.icon) + '">' +
          '<span>' + esc(d.name) + '</span>' +
          '</button>';
      }).join('');
      box.querySelectorAll('[data-doll]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var id = btn.getAttribute('data-doll');
          state.dollPick[id] = !state.dollPick[id];
          render();
        });
      });
    }

    function paintWeaponSlots() {
      ensureItemDb().then(function () {
        paintWeaponSlot('weapon', $('js-slot-main'));
        paintWeaponSlot('shield', $('js-slot-off'));
      });
    }

    function paintWeaponSlot(slot, el) {
      if (!el) return;
      var title = slot === 'weapon' ? '주무기' : '보조칸';
      if (!state.mine) {
        el.innerHTML = '<span class="dg-doll-slot-label">' + title + '</span><span class="dg-doll-slot-empty">—</span>';
        return;
      }
      var sheet = activeSheet();
      var cur = slot === 'weapon' ? (sheet.gear && sheet.gear.weapon) : (sheet.gear && sheet.gear.shield);
      var name = gearName(cur);
      var enc = cur && typeof cur === 'object' ? Number(cur.enchant) || 0 : 0;
      el.innerHTML =
        '<span class="dg-doll-slot-label">' + title + '</span>' +
        enchantOptionsHtml(name, enc, slot) +
        gearArtHtml(name) +
        '<span class="dg-doll-slot-name">' + esc(name || '(없음)') + '</span>' +
        '<button type="button" class="dg-sim-me-load js-change" data-slot="' + esc(slot) + '">변경</button>';
      var encSel = el.querySelector('.js-enc');
      if (encSel) {
        encSel.addEventListener('change', function () {
          var nextEnc = clamp(encSel.value, 0, isPouchName(name) ? 10 : 11, enc);
          setLocalWeapon(slot, name, nextEnc);
          render();
        });
      }
      var changeBtn = el.querySelector('.js-change');
      if (changeBtn) {
        changeBtn.addEventListener('click', function () { openWeaponModal(slot); });
      }
    }

    function openBuffModal() {
      if (!dbCache || !state.mine) return;
      var buffs = currentBuffMap();
      var list = usableBuffs(dbCache, state.mine.cls);
      var sections = typeof buffPickSections === 'function' ? buffPickSections(list, state.mine.cls) : [{ items: list }];
      function buffBtn(b) {
        var locked = window.DBBUFF_LOCK && DBBUFF_LOCK[b.id];
        var on = !locked && !!buffs[b.id];
        var label = esc(locked || b.label || b.n || b.id);
        return '<button type="button" class="dg-doll-pick-icon' + (on ? ' on' : '') + (locked ? ' is-lock' : '') + '" data-buff="' + esc(b.id) +
          '" aria-label="' + label + '" aria-pressed="' + (on ? 'true' : 'false') + '">' +
          buffIconHtml(b) + '</button>';
      }
      var html = sections.map(function (sec) {
        var blocks = sec.blocks || [{ items: sec.items }];
        return (sec.title ? '<div class="dg-doll-pick-section">' + esc(sec.title) + '</div>' : '') + blocks.map(function (block) {
          return (block.label ? '<div class="dg-doll-pick-section"><span>' + esc(block.label) + '</span></div>' : '') + block.items.map(buffBtn).join('');
        }).join('');
      }).join('');
      modalCard.className = 'dg-sim-modal-card dg-doll-buff-modal';
      modalCard.innerHTML =
        '<h4>버프 선택</h4>' +
        '<div class="dg-doll-pick-grid">' + html + '</div>' +
        '<div class="dg-doll-buff-actions"><button type="button" class="dg-doll-buff-ok js-ok">확인</button></div>';
      modal.hidden = false;
      var draft = Object.assign({}, buffs);
      function syncButtons() {
        modalCard.querySelectorAll('[data-buff]').forEach(function (btn) {
          var id = btn.getAttribute('data-buff');
          var on = !!draft[id];
          btn.classList.toggle('on', on);
          btn.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
      }
      modalCard.querySelectorAll('[data-buff]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var id = btn.getAttribute('data-buff');
          if (window.DBBUFF_LOCK && DBBUFF_LOCK[id]) {
            draft[id] = false;
            alert(DBBUFF_LOCK[id]);
            syncButtons();
            return;
          }
          var meta = list.filter(function (b) { return b.id === id; })[0];
          var next = !draft[id];
          draft[id] = next;
          if (next && meta) {
            var g = buffGroupOf(meta);
            if (g) {
              list.forEach(function (o) {
                if (o.id !== id && buffGroupOf(o) === g) draft[o.id] = false;
              });
            }
          }
          syncButtons();
        });
        btn.addEventListener('mouseenter', function () {
          var id = btn.getAttribute('data-buff');
          var meta = list.filter(function (b) { return b.id === id; })[0];
          if (meta) showBuffTip(meta, btn, state.mine.cls);
        });
        btn.addEventListener('mouseleave', hideBuffTip);
      });
      modalCard.querySelector('.dg-doll-pick-grid').addEventListener('scroll', hideBuffTip);
      modalCard.querySelector('.js-ok').addEventListener('click', function () {
        var next = {};
        Object.keys(draft).forEach(function (k) { if (draft[k]) next[k] = true; });
        state.buffs = next;
        $('js-reset-local').hidden = false;
        closeModal();
        render();
      });
    }

    function openWeaponModal(slot) {
      if (!dbCache || !state.mine) return;
      ensureItemDb().then(function () {
        var sheet = activeSheet();
        var cur = slot === 'weapon' ? sheet.gear.weapon : sheet.gear.shield;
        var curName = gearName(cur);
        var curEnc = cur && typeof cur === 'object' ? Number(cur.enchant) || 0 : 0;
        var picked = curName;
        var groups = {};
        if (slot === 'weapon') {
          uniqueWeapons(dbCache).forEach(function (w) {
            if (w.type === '활') return;
            if (!groups[w.type]) groups[w.type] = [];
            groups[w.type].push(w);
          });
        } else {
          groups['파우치'] = POUCHES.map(function (p) { return { name: p.name, type: '파우치' }; });
          groups['단검'] = uniqueWeapons(dbCache).filter(function (w) { return w.type === '단검'; });
        }
        var catNames = Object.keys(groups);
        var activeCat = catNames[0] || '';
        catNames.forEach(function (t) {
          if (groups[t].some(function (w) { return w.name === curName; })) activeCat = t;
        });
        function renderPick() {
          var cats = catNames.map(function (t) {
            return '<button type="button" class="dg-doll-wcat' + (t === activeCat ? ' on' : '') + '" data-cat="' + esc(t) + '">' + esc(t) + '</button>';
          }).join('');
          var emptyBtn = slot === 'shield'
            ? '<button type="button" class="dg-doll-wopt' + (!picked ? ' on' : '') + '" data-weapon=""><span>(비움)</span></button>'
            : '';
          var items = (groups[activeCat] || []).map(function (w) {
            return '<button type="button" class="dg-doll-wopt' + (w.name === picked ? ' on' : '') + '" data-weapon="' + esc(w.name) + '">' +
              gearArtHtml(w.name) + '<span>' + esc(w.name) + '</span></button>';
          }).join('');
          var maxEnc = isPouchName(picked) ? 10 : (picked ? 11 : 0);
          if (curEnc > maxEnc) curEnc = maxEnc;
          var encOpts = '';
          for (var e = 0; e <= maxEnc; e++) {
            encOpts += '<option value="' + e + '"' + (e === curEnc ? ' selected' : '') + '>+' + e + '</option>';
          }
          modalCard.innerHTML =
            '<div class="dg-doll-modal-head"><h4>' + (slot === 'weapon' ? '주무기' : '보조칸') + ' 변경</h4>' +
            '<button type="button" class="dg-doll-modal-x js-x" aria-label="닫기">×</button></div>' +
            '<p class="dg-sim-modal-note">무기 DPS 측정기와 같이 왼쪽에서 종류를 고른 뒤 무기를 선택합니다. 시뮬 전용이며 내 캐릭터에는 저장되지 않습니다.' +
            (slot === 'shield' ? ' 보조칸은 단검·파우치(최대 +10)만 가능합니다.' : '') + '</p>' +
            '<div class="dg-doll-wpick">' +
              '<div class="dg-doll-wcats">' + cats + '</div>' +
              '<div class="dg-doll-wlist">' + emptyBtn + items + '</div>' +
            '</div>' +
            '<label class="dg-doll-field">강화<select class="js-wenc"' + (picked ? '' : ' disabled') + '>' +
              (picked ? encOpts : '<option value="0">—</option>') + '</select></label>' +
            '<button type="button" class="dg-sim-modal-ok js-ok">적용</button>';
          modalCard.querySelectorAll('[data-cat]').forEach(function (btn) {
            btn.addEventListener('click', function () {
              activeCat = btn.getAttribute('data-cat');
              renderPick();
            });
          });
          modalCard.querySelectorAll('[data-weapon]').forEach(function (btn) {
            btn.addEventListener('click', function () {
              picked = btn.getAttribute('data-weapon') || '';
              if (isPouchName(picked) && curEnc > 10) curEnc = 10;
              renderPick();
            });
          });
          var encSel = modalCard.querySelector('.js-wenc');
          if (encSel) {
            encSel.addEventListener('change', function () {
              curEnc = clamp(encSel.value, 0, isPouchName(picked) ? 10 : 11, 0);
            });
          }
          modalCard.querySelector('.js-x').addEventListener('click', closeModal);
          modalCard.querySelector('.js-ok').addEventListener('click', function () {
            if (slot === 'weapon' && !picked) { closeModal(); return; }
            curEnc = clamp((modalCard.querySelector('.js-wenc') || {}).value, 0, isPouchName(picked) ? 10 : 11, curEnc);
            setLocalWeapon(slot, picked, curEnc);
            closeModal();
            render();
          });
        }
        modal.hidden = false;
        renderPick();
      });
    }

    function openCharInfoModal() {
      if (!state.mine) {
        showMsg('먼저 <b>내 캐릭터 불러오기</b>를 눌러 주세요.');
        return;
      }
      ensureItemDb().then(function () {
        var sheet = activeSheet();
        var cls = state.mine.cls;
        var gear = (sheet && sheet.gear) || {};
        var elixir = (sheet && sheet.elixir) || {};
        var onMap = currentBuffMap();
        var buffList = dbCache ? usableBuffs(dbCache, cls).filter(function (b) { return !!onMap[b.id]; }) : [];
        var xf = sheet && sheet.transform;
        var xfName = '';
        var xfIcon = '';
        if (xf && typeof xf === 'object') {
          xfName = xf.name || xf.n || xf.id || '';
          xfIcon = xf.icon || xf.i || '';
        } else if (typeof xf === 'string') {
          xfName = xf;
        }
        function slotHtml(slot) {
          var g = gear[slot.key];
          var name = pieceLabel(g);
          var src = pieceIconSrc(g, false);
          var tip = pieceCaption(g);
          return '<div class="dg-doll-char-slot' + (name ? '' : ' empty') + '" style="left:' + slot.l + '%;top:' + slot.t +
            '%;width:' + slot.w + '%;height:' + slot.h + '%" title="' + esc(tip || slot.label) + '" aria-label="' +
            esc(slot.label + (tip ? (': ' + tip) : '')) + '">' +
            (src ? '<img alt="" src="' + esc(src) + '">' : '') +
            (!name ? '<span class="guide">' + esc(slot.label) + '</span>' : '') +
            '</div>';
        }

        function ovlVal(id) {
          if (id === 'hp') {
            var hp = sheet.hpObserved != null && sheet.hpObserved !== '' ? Number(sheet.hpObserved)
              : (sheet._hpAvg != null ? Number(sheet._hpAvg) : sheetNum(sheet, 'hpMax', sheetNum(sheet, 'hp')));
            if (!isFinite(hp)) hp = 0;
            return Math.floor(hp) + '/' + Math.floor(hp);
          }
          if (id === 'mp') {
            var mp = sheet.mpObserved != null && sheet.mpObserved !== '' ? Number(sheet.mpObserved)
              : (sheet._mpAvg != null ? Number(sheet._mpAvg) : sheetNum(sheet, 'mpMax', sheetNum(sheet, 'mp')));
            if (!isFinite(mp)) mp = 0;
            return Math.floor(mp) + '/' + Math.floor(mp);
          }
          if (id === 'mr') return String(sheetNum(sheet, 'mr', 0));
          return String(sheetNum(sheet, id, 0));
        }

        function ovlHtml(row) {
          var style = 'left:' + row.l + '%;top:' + row.t + '%;width:' + row.w + '%;height:' + row.h + '%';
          if (row.lbl) {
            return '<span class="dg-doll-char-ovl lbl' + (row.box ? ' box' : '') + '" style="' + style + '">' + esc(row.text || '') + '</span>';
          }
          if (row.ctrl) {
            return '<div class="dg-doll-char-ctrl" style="' + style + '"><span class="num">' + esc(ovlVal(row.id)) + '</span></div>';
          }
          return '<span class="dg-doll-char-ovl' +
            (row.cover ? ' cover' : '') +
            (row.tone === 'hp' ? ' hp' : '') +
            (row.tone === 'mp' ? ' mp' : '') +
            '" style="' + style + '">' + esc(ovlVal(row.id)) + '</span>';
        }

        var rail = ELIXIR_ROWS.map(function (row) {
          var n = Number(elixir[row.id]) || 0;
          return '<div class="dg-doll-char-rail-row">' +
            '<img class="dg-doll-char-rail-ico" alt="" src="' + esc(row.icon) + '">' +
            '<span class="' + (n > 0 ? 'has' : '') + '">' + esc(n > 0 ? (row.label + ' +' + n) : row.label) + '</span>' +
            '</div>';
        }).join('');
        rail += '<div class="dg-doll-char-rail-row">' +
          '<img class="dg-doll-char-rail-ico" alt="" src="/guide/ui/elixir/btn-buff.png">' +
          '<span class="' + (buffList.length ? 'has' : '') + '">버프 ' + buffList.length + '개</span></div>';
        rail += '<div class="dg-doll-char-rail-row">' +
          '<img class="dg-doll-char-rail-ico" alt="" src="' +
            esc(xfIcon ? ('/guide/transforms/' + xfIcon) : '/guide/ui/elixir/btn-transform.png?v=2') + '">' +
          '<span class="' + (xfName ? 'has' : '') + '">' + esc(xfName || '변신 없음') + '</span></div>';
        rail += '<div class="dg-doll-char-rail-row">' +
          '<img class="dg-doll-char-rail-ico" alt="" src="/guide/ui/elixir/btn-doll-pick.png">' +
          '<span>인형 없음</span></div>';

        function block(title, lines) {
          return '<section class="dg-doll-char-block"><h5>' + esc(title) + '</h5>' + lines + '</section>';
        }
        function line(k, v) {
          return '<div class="dg-doll-char-line"><span class="k">' + k + '</span><span class="v">' + v + '</span></div>';
        }
        var gearLines = CHAR_SLOTS.map(function (s) {
          var cap = pieceCaption(gear[s.key]);
          return cap ? line(esc(s.label), esc(cap)) : '';
        }).join('');
        var buffLines = buffList.length
          ? buffList.map(function (b) {
            return line(esc(b.label || b.n || b.id), esc(String(b.note || '').trim() || '—'));
          }).join('')
          : line('—', '없음');
        var wpn = pieceCaption(gear.weapon) || '미장착';
        var off = pieceCaption(gear.shield) || '미장착';
        var statsHtml =
          block('내 캐릭터 요약',
            line('클래스', esc(cls)) +
            line('레벨', String(sheetNum(sheet, 'level'))) +
            line('AC', String(sheetNum(sheet, 'ac'))) +
            line('ER', String(sheetNum(sheet, 'er'))) +
            line('무게', String(sheetNum(sheet, 'weight'))) +
            line('분배스탯', String(sheetNum(sheet, 'food')))
          ) +
          block('능력치',
            line('STR', String(sheetNum(sheet, 'str'))) +
            line('DEX', String(sheetNum(sheet, 'dex'))) +
            line('CON', String(sheetNum(sheet, 'con'))) +
            line('INT', String(sheetNum(sheet, 'int'))) +
            line('WIS', String(sheetNum(sheet, 'wis'))) +
            line('CHA', String(sheetNum(sheet, 'cha')))
          ) +
          block('HP / MP',
            line('HP', esc(ovlVal('hp'))) +
            line('MP', esc(ovlVal('mp')))
          ) +
          block('무기',
            line('주무기', esc(wpn)) +
            line('보조', esc(off))
          ) +
          block('장착 장비', gearLines || line('—', '없음')) +
          block('버프', buffLines) +
          block('사이드',
            line('변신', esc(xfName || '없음')) +
            line('인형', '없음 <span class="muted">(비교용 · 불러올 때 제외)</span>')
          );

        var clsIcon = CLASS_ICON[cls] || '';
        modalCard.className = 'dg-sim-modal-card dg-doll-char-modal';
        modalCard.innerHTML =
          '<div class="dg-doll-char-head">' +
            '<div class="dg-doll-char-head-main">' +
              '<h4>내 캐릭터 정보 <small>(읽기 전용 · 시뮬 적용 스펙)</small></h4>' +
              '<div class="dg-doll-char-cls" aria-label="클래스">' +
                (clsIcon ? '<img alt="" src="' + esc(clsIcon) + '">' : '') +
                '<b>' + esc(cls || '—') + '</b>' +
                '<span>Lv.' + esc(String(sheetNum(sheet, 'level'))) + '</span>' +
              '</div>' +
            '</div>' +
            '<button type="button" class="dg-doll-modal-x js-x" aria-label="닫기">×</button>' +
          '</div>' +
          '<div class="dg-doll-char-body">' +
            '<div class="dg-doll-char-paper">' +
              '<aside class="dg-doll-char-rail" aria-label="엘릭서·버프·인형">' + rail + '</aside>' +
              '<div class="dg-doll-char-doll">' +
                '<img class="dg-doll-char-bg" src="/guide/ui/character-status.png" alt="캐릭터 장비창" width="658" height="868" decoding="async">' +
                '<div class="dg-doll-char-ovls">' + CHAR_STAT_OVL.map(ovlHtml).join('') + '</div>' +
                '<div class="dg-doll-char-gear">' + CHAR_SLOTS.map(slotHtml).join('') + '</div>' +
              '</div>' +
            '</div>' +
            '<div class="dg-doll-char-stats" aria-label="상세 스탯">' + statsHtml + '</div>' +
          '</div>' +
          '<div class="dg-doll-buff-actions"><button type="button" class="dg-doll-buff-ok js-ok">닫기</button></div>';
        modal.hidden = false;
        modalCard.querySelector('.js-x').addEventListener('click', closeModal);
        modalCard.querySelector('.js-ok').addEventListener('click', closeModal);
      });
    }

    $('js-buffs').addEventListener('click', openBuffModal);
    $('js-char-info').addEventListener('click', openCharInfoModal);
    $('js-doll-all').addEventListener('click', function () {
      DOLLS.forEach(function (d) { state.dollPick[d.id] = true; });
      render();
    });
    $('js-doll-none').addEventListener('click', function () {
      DOLLS.forEach(function (d) { state.dollPick[d.id] = false; });
      render();
    });
    $('js-reset-local').addEventListener('click', function () {
      state.buffs = null;
      state.localGear = null;
      $('js-reset-local').hidden = true;
      render();
    });

    $('js-load').addEventListener('click', function () {
      var btn = $('js-load');
      btn.disabled = true;
      btn.textContent = '불러오는 중…';
      showMsg('');
      readMyStore()
        .then(function (store) {
          var picked = requireMainSheet(store);
          return loadEngine().then(function (db) {
            dbCache = db;
            state.mine = picked;
            state.buffs = null;
            state.localGear = null;
            $('js-reset-local').hidden = true;
            render();
          }, function () { throw new SimError('engine'); });
        })
        .catch(function (err) {
          var code = err && err.code;
          if (code === 'login') {
            showMsg('비회원은 내 캐릭터를 불러올 수 없습니다. <a class="dg-sim-me-link" href="' + JOIN_PAGE + '">회원가입</a> 후 이용해 주세요.');
          } else if (code === 'nomain') {
            showMsg('대표 캐릭터가 <b>설정없음</b>입니다. <a class="dg-sim-me-link" href="' + CHAR_PAGE + '">내 캐릭터</a>에서 클래스를 저장한 뒤 <b>「이 클래스를 대표 캐릭터로」</b>를 설정해 주세요.');
          } else if (code === 'none' || code === 'cls') {
            showMsg('불러올 대표 캐릭터가 없습니다. <a class="dg-sim-me-link" href="' + CHAR_PAGE + '">내 캐릭터</a>에서 근거리 클래스를 저장하고 <b>대표 캐릭터</b>로 지정해 주세요.');
          } else {
            showMsg('계산 데이터를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.');
          }
        })
        .then(function () {
          btn.disabled = false;
          btn.textContent = '내 캐릭터 불러오기';
        });
    });

    function render() {
      Array.prototype.forEach.call($('js-mon').children, function (btn) {
        btn.classList.toggle('on', btn._id === state.monster);
      });
      $('js-move-val').textContent = fmt(state.move, 1);
      $('js-move').style.setProperty('--fill', (state.move / 15 * 100) + '%');

      var mon = monster();
      var titleEl = $('js-me-title');
      var subEl = $('js-me-sub');
      var cards = $('js-cards');
      paintBuffIcons();
      paintWeaponSlots();
      paintDollPicks();

      if (!state.mine || !dbCache) {
        titleEl.textContent = '내 캐릭터 필요';
        subEl.innerHTML = '내 캐릭터를 불러오면 그 스펙으로 마법인형 효율을 비교할 수 있습니다.';
        cards.innerHTML = '<p class="dg-sim-foot">먼저 <b>내 캐릭터 불러오기</b>를 눌러 주세요.</p>';
        $('js-verdict').textContent = '';
        $('js-foot').textContent = '플리커 유지 인형(서큐버스·흑장로)은 이동 시간에 촐+용+플 이속(+14.4%)과 재시전 모션을 반영합니다. 흑장로 콜라이트닝은 추타 +0.7로 환산합니다.';
        return;
      }

      var sheet = activeSheet();
      var baseBuilt = null;
      try {
        baseBuilt = buildCombat(dbCache, state.mine.cls, sheet, mon.ac, null);
      } catch (err) {
        showMsg('무기 정보가 부족합니다. 내 캐릭터에 근거리 무기를 장착하거나 주무기 변경으로 지정해 주세요.');
        return;
      }

      var hitPct = (baseBuilt.build.main.hit || 0) * 100;
      titleEl.textContent = '내 캐릭터 (시뮬 적용)';
      subEl.innerHTML =
        '<span>' + esc(baseBuilt.info.cls) + ' ' + baseBuilt.info.level + '레벨 · 힘 ' + baseBuilt.info.str +
        (baseBuilt.info.transform ? ' · ' + esc(baseBuilt.info.transform) : '') +
        ' · <b class="js-me-hit">' + esc(mon.label) + ' 명중률 ' + fmt(hitPct, 1) + '%</b></span>' +
        '<span>주무기 ' + esc(baseBuilt.info.mainLabel) + ' · 보조 ' + esc(baseBuilt.info.offLabel) + '</span>';

      var picks = selectedDolls();
      if (!picks.length) {
        cards.innerHTML = '<p class="dg-sim-foot">비교할 마법인형이 없습니다. 위에서 인형을 켜 주세요.</p>';
        $('js-verdict').textContent = '';
        $('js-foot').textContent =
          mon.label + ' HP ' + mon.hp + ' / AC ' + mon.ac +
          '. 선택한 마법인형만 하단에 비교됩니다.';
        return;
      }

      var rows = [];
      try {
        picks.forEach(function (doll) {
          var built = buildCombat(dbCache, state.mine.cls, sheet, mon.ac, doll);
          var move = doll.flicker ? state.move * MOVE.moveRatio : state.move;
          var r = scenario(built.build, built.dollDmg, move, doll.flicker, mon.hp);
          rows.push({ doll: doll, r: r, built: built });
        });
      } catch (err) {
        showMsg('무기 정보가 부족합니다. 내 캐릭터에 근거리 무기를 장착하거나 주무기 변경으로 지정해 주세요.');
        return;
      }

      rows.sort(function (a, b) { return b.r.perHour - a.r.perHour; });
      var best = rows[0].r.perHour;

      cards.innerHTML = rows.map(function (row, idx) {
        var d = row.doll;
        var r = row.r;
        var win = Math.abs(r.perHour - best) < 0.05;
        var pct = best > 0 ? ((r.perHour - best) / best) * 100 : 0;
        return '<section class="dg-sim-card' + (win ? ' is-win' : ' is-lose') + '">' +
          '<div class="dg-sim-card-head">' +
            '<span class="dg-sim-no">' + (idx + 1) + '</span>' +
            '<div><b>' + esc(d.name) + '</b><small>' + esc(d.fx) + (d.note ? ' · ' + esc(d.note) : '') + '</small></div>' +
            '<span class="dg-sim-badge ' + (win ? 'is-win' : 'is-lose') + '">' +
              (win ? '1위' : fmt(pct, 1) + '%') +
            '</span>' +
          '</div>' +
          '<div class="dg-doll-ico"><img src="' + esc(d.icon) + '" alt=""></div>' +
          '<dl>' +
            '<div><dt>명중</dt><dd>' + fmt(r.hitPct, 1) + '%</dd></div>' +
            '<div><dt>고정 추타</dt><dd>+' + r.fix + '</dd></div>' +
            '<div><dt>DPS</dt><dd>' + fmt(r.dps, 1) + '</dd></div>' +
            '<div><dt>전투</dt><dd>' + fmt(r.combat, 2) + '초</dd></div>' +
            '<div><dt>이동</dt><dd>' + fmt(r.move, 2) + '초</dd></div>' +
            (r.recast > 0 ? '<div><dt>플리커 재시전</dt><dd>' + fmt(r.recast, 2) + '초</dd></div>' : '') +
            '<div class="dg-sim-kph"><dt>시간당 처치</dt><dd><b>' + fmt(r.perHour, 1) + '</b></dd></div>' +
          '</dl></section>';
      }).join('');

      $('js-verdict').innerHTML = '선택한 ' + rows.length + '종 중 1위는 <b>' + esc(rows[0].doll.name) + '</b> (' +
        fmt(rows[0].r.perHour, 1) + '마리/시) 입니다.';
      $('js-foot').textContent =
        mon.label + ' HP ' + mon.hp + ' / AC ' + mon.ac +
        '. 서큐·흑장로는 플리커 상시(이속 +14.4%, 재시전 모션 포함). 흑장로 콜라이트닝은 추타 +0.7 환산. 선택한 인형만 비교됩니다.';
    }

    loadEngine().then(function (db) { dbCache = db; }).catch(function () {});
    render();
  });
})();
