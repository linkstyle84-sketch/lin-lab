(function () {
  var SESSION_KEY = 'dg-member-session';
  var CHARACTER_KEY = 'dg-character';
  var DPS_KEY = 'lin-dps-html-v2';
  var KEEP_LOGIN_KEY = 'dg-keep-login';
  var AUTH_INTENT_KEY = 'dg-auth-intent';
  var client = null;

  /*
   * 회원 등급(직급). 레벨/EXP는 추후 — 지금은 등급만 수동 부여.
   * researcher 연구원(사원) 예정lv0~1 | junior 주임연구원 lv2~5 |
   * associate 선임연구원 lv5~10 | principal 책임연구원 lv11~15 |
   * chief 수석연구원 lv16~20 | master 연구소장(지정계정만)
   */
  var MEMBER_RANKS = {
    researcher: {
      id: 'researcher', label: '연구원', title: '사원급',
      levelHint: 'lv0~lv1',
      blurb: '입사 초기 단계로 기본 연구와 실험·개발 실무를 수행합니다.'
    },
    junior: {
      id: 'junior', label: '주임연구원', title: '주임·대리급',
      levelHint: 'lv2~lv5',
      blurb: '실무 경험이 쌓인 단계로, 기관에 따라 생략되기도 합니다.'
    },
    associate: {
      id: 'associate', label: '선임연구원', title: '과장급',
      levelHint: 'lv5~lv10',
      blurb: '독립적인 연구 수행과 실무 리딩을 담당합니다.'
    },
    principal: {
      id: 'principal', label: '책임연구원', title: '차장·부장급',
      levelHint: 'lv11~lv15',
      blurb: '과제나 팀 단위의 연구를 총괄하고 관리합니다.'
    },
    chief: {
      id: 'chief', label: '수석연구원', title: '부장·임원급',
      levelHint: 'lv16~lv20',
      blurb: '핵심 기술 기획이나 연구 분야 최고 전문가 역할을 합니다.'
    },
    master: {
      id: 'master', label: '연구소장', title: '마스터',
      levelHint: '',
      blurb: '연구소 운영·회원관리. 지정 계정만 부여됩니다.'
    }
  };
  var ASSIGNABLE_GRADES = ['researcher', 'junior', 'associate', 'principal', 'chief'];
  var MASTER_EMAILS = ['linkstyle84@gmail.com'];
  /* 연구소장 계정의 Supabase auth uid. 게시판 응답에서 회원 이메일을 받지 않으므로
   * 뱃지의 '연구소장'을 uid로도 알아볼 수 있게 둔다(MASTER_EMAILS와 같은 역할). */
  var MASTER_UIDS = ['5abf08f3-c02d-414a-9543-b488de1af7b7'];

  function normalizeEmail(email) {
    return String(email || '').trim().toLowerCase();
  }

  function normalizeGrade(grade) {
    var g = String(grade || '').trim().toLowerCase();
    if (g === 'master' || g === '연구소장' || g === '마스터') return 'master';
    if (g === 'chief' || g === '수석연구원' || g === '우수회원') return 'chief';
    /* 구버전 senior = 옛 수석연구원 → chief */
    if (g === 'senior') return 'chief';
    if (g === 'principal' || g === '책임연구원') return 'principal';
    if (g === 'associate' || g === '선임연구원') return 'associate';
    if (g === 'junior' || g === '주임연구원') return 'junior';
    if (g === 'researcher' || g === '연구원' || g === '일반회원') return 'researcher';
    return 'researcher';
  }

  function getMemberRank(sessionOrEmail) {
    var email = '';
    var grade = '';
    if (sessionOrEmail && typeof sessionOrEmail === 'object') {
      email = sessionOrEmail.email;
      grade = sessionOrEmail.grade;
    } else {
      email = sessionOrEmail;
    }
    email = normalizeEmail(email);
    /* 연구소장은 지정 계정만 — DB 등급으로 승격 불가 */
    if (email && MASTER_EMAILS.indexOf(email) >= 0) return MEMBER_RANKS.master;
    var g = normalizeGrade(grade);
    return MEMBER_RANKS[g] || MEMBER_RANKS.researcher;
  }

  function isLabDirector(sessionOrEmail) {
    var email = '';
    if (sessionOrEmail && typeof sessionOrEmail === 'object') email = sessionOrEmail.email;
    else email = sessionOrEmail;
    return MASTER_EMAILS.indexOf(normalizeEmail(email)) >= 0;
  }

  var BADGE_ASSET_VER = '2';
  var GRADE_CACHE = {};
  var GRADE_BY_ID = {};
  var gradeFetchPromise = null;
  var badgeStylesReady = false;

  function ensureRankBadgeStyles() {
    if (badgeStylesReady) return;
    badgeStylesReady = true;
    if (document.querySelector('link[data-dg-rank-badges], style[data-dg-rank-badges]')) return;
    var link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = '/guide/rank-badges.css?v=' + BADGE_ASSET_VER;
    link.setAttribute('data-dg-rank-badges', '1');
    document.head.appendChild(link);
  }

  function isPrismGrade(grade) {
    var g = normalizeGrade(grade);
    return g === 'principal' || g === 'chief' || g === 'master';
  }

  function badgeUrl(grade) {
    return '/guide/rank-badges/' + normalizeGrade(grade) + '.jpg?v=' + BADGE_ASSET_VER;
  }

  function rememberGrade(email, grade) {
    email = normalizeEmail(email);
    if (!email) return;
    if (MASTER_EMAILS.indexOf(email) >= 0) {
      GRADE_CACHE[email] = 'master';
      return;
    }
    GRADE_CACHE[email] = normalizeGrade(grade);
  }

  function gradeOfEmail(email, hint) {
    email = normalizeEmail(email);
    if (email && MASTER_EMAILS.indexOf(email) >= 0) return 'master';
    if (email && GRADE_CACHE[email]) return GRADE_CACHE[email];
    var s = getSession();
    if (email && s && normalizeEmail(s.email) === email && s.grade) {
      return normalizeGrade(s.grade);
    }
    return normalizeGrade(hint);
  }

  function rememberGradeForId(uid, grade) {
    var id = String(uid || '').trim();
    if (!id) return;
    if (MASTER_UIDS.indexOf(id) >= 0) {
      GRADE_BY_ID[id] = 'master';
      return;
    }
    GRADE_BY_ID[id] = normalizeGrade(grade);
  }

  /* uid로 확실히 아는 등급만 돌려준다. 모르면 '' — 힌트/기본값으로 덮지 않기 위해 */
  function knownGradeOfUid(uid) {
    var id = String(uid || '').trim();
    if (!id) return '';
    if (MASTER_UIDS.indexOf(id) >= 0) return 'master';
    if (GRADE_BY_ID[id]) return GRADE_BY_ID[id];
    var s = getSession();
    if (s && s.id && String(s.id) === id && s.grade) return normalizeGrade(s.grade);
    return '';
  }

  /* 뱃지 등급: uid로 아는 등급 → (본인·관리자 화면처럼) 이메일로 안 등급 → 응답의 등급 힌트 → 기본값 */
  function gradeForBadge(uid, hint, email) {
    var byUid = knownGradeOfUid(uid);
    if (byUid) return byUid;
    if (email) return gradeOfEmail(email, hint);
    return normalizeGrade(hint);
  }

  function createRankBadgeEl(sessionOrGrade) {
    ensureRankBadgeStyles();
    var uid = '';
    var email = '';
    var hint = '';
    if (typeof sessionOrGrade === 'string') {
      hint = sessionOrGrade;
    } else if (sessionOrEmailObject(sessionOrGrade)) {
      uid = sessionOrGrade.uid || sessionOrGrade.id || '';
      email = sessionOrGrade.email || '';
      hint = sessionOrGrade.grade || '';
    }
    var g = gradeForBadge(uid, hint, email);
    var rank = MEMBER_RANKS[g] || MEMBER_RANKS.researcher;
    var el = document.createElement('span');
    el.className = 'dg-rank-badge' + (isPrismGrade(g) ? ' prism' : '');
    el.title = rank.label + (rank.title ? ' · ' + rank.title : '');
    el.setAttribute('data-grade', g);
    if (uid) el.setAttribute('data-uid', String(uid));
    var img = document.createElement('img');
    img.src = badgeUrl(g);
    img.alt = rank.label;
    img.width = 18;
    img.height = 18;
    img.decoding = 'async';
    el.appendChild(img);
    return el;
  }

  function sessionOrEmailObject(v) {
    return !!(v && typeof v === 'object');
  }

  function renderNickLabel(name, sessionOrGrade) {
    ensureRankBadgeStyles();
    var wrap = document.createElement('span');
    wrap.className = 'dg-nick';
    wrap.appendChild(createRankBadgeEl(sessionOrGrade));
    var text = document.createElement('span');
    text.className = 'dg-nick-text';
    text.textContent = name || '회원';
    wrap.appendChild(text);
    return wrap;
  }

  function updateRankBadges(root) {
    var scope = root && root.querySelectorAll ? root : document;
    var nodes = scope.querySelectorAll('.dg-rank-badge[data-uid]');
    Array.prototype.forEach.call(nodes, function (el) {
      var uid = el.getAttribute('data-uid') || '';
      var g = knownGradeOfUid(uid);
      if (!g || el.getAttribute('data-grade') === g) return;
      var next = createRankBadgeEl({ uid: uid, grade: g });
      if (el.parentNode) el.parentNode.replaceChild(next, el);
    });
  }

  function refreshGrades(emails) {
    var list = [];
    var seen = {};
    (emails || []).forEach(function (raw) {
      var email = normalizeEmail(raw);
      if (!email || seen[email]) return;
      seen[email] = true;
      if (MASTER_EMAILS.indexOf(email) >= 0) {
        GRADE_CACHE[email] = 'master';
        return;
      }
      list.push(email);
    });
    if (!list.length) return Promise.resolve(GRADE_CACHE);
    if (!connected()) return Promise.resolve(GRADE_CACHE);

    var pending = list.filter(function (email) { return !GRADE_CACHE[email]; });
    if (!pending.length) return Promise.resolve(GRADE_CACHE);

    function applyRows(rows) {
      (rows || []).forEach(function (row) {
        if (!row || !row.email) return;
        rememberGrade(row.email, row.grade);
      });
      return GRADE_CACHE;
    }

    var req = sb().rpc('member_grades_for', { emails: pending }).then(function (res) {
      if (res.error) throw res.error;
      return applyRows(res.data || []);
    }).catch(function () {
      return sb().from('members').select('email,grade').in('email', pending).then(function (res) {
        if (res.error) throw res.error;
        return applyRows(res.data || []);
      });
    }).catch(function () {
      return GRADE_CACHE;
    });

    gradeFetchPromise = req;
    return req;
  }

  function config() {
    return window.MEMBER_CONFIG || {};
  }

  function connected() {
    var cfg = config();
    var key = String(cfg.supabaseAnonKey || '');
    return !!(cfg.supabaseUrl && key && key.indexOf('PASTE_') !== 0 && window.supabase);
  }

  function sb() {
    if (!connected()) throw new Error('Supabase 설정(URL/anon 키)을 확인해 주세요.');
    if (!client) {
      var cfg = config();
      client = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true
        }
      });
    }
    return client;
  }

  function getKeepLogin() {
    try {
      var v = localStorage.getItem(KEEP_LOGIN_KEY);
      if (v === null || v === undefined || v === '') return true;
      return v !== '0';
    } catch (e) {
      return true;
    }
  }

  function setKeepLogin(on) {
    try {
      localStorage.setItem(KEEP_LOGIN_KEY, on ? '1' : '0');
    } catch (e) {}
  }

  function authStore() {
    return getKeepLogin() ? localStorage : sessionStorage;
  }

  function readJsonStore(store, key) {
    try {
      var raw = store.getItem(key);
      if (!raw) return null;
      return JSON.parse(raw);
    } catch (e) {
      return null;
    }
  }

  function getSession() {
    var data = readJsonStore(authStore(), SESSION_KEY);
    if ((!data || !data.email) && authStore() !== localStorage) {
      data = readJsonStore(localStorage, SESSION_KEY);
    }
    if ((!data || !data.email) && authStore() !== sessionStorage) {
      data = readJsonStore(sessionStorage, SESSION_KEY);
    }
    if (!data || !data.email) return null;
    return data;
  }

  function setSession(member) {
    var email = String((member && member.email) || '').trim().toLowerCase();
    if (!email) return;
    var grade = MASTER_EMAILS.indexOf(email) >= 0
      ? 'master'
      : normalizeGrade(member && member.grade);
    if (grade === 'master' && MASTER_EMAILS.indexOf(email) < 0) grade = 'researcher';
    if (ASSIGNABLE_GRADES.indexOf(grade) < 0 && grade !== 'master') grade = 'researcher';
    rememberGrade(email, grade);
    rememberGradeForId(member && member.id, grade);
    var nick = String((member && (member.nickname || member.name)) || '').trim().slice(0, 20);
    var payload = JSON.stringify({
      email: email,
      name: nick || String((member && member.name) || '').slice(0, 80),
      nickname: nick,
      id: member && member.id ? member.id : '',
      grade: grade,
      at: Date.now()
    });
    try { localStorage.removeItem(SESSION_KEY); } catch (e) {}
    try { sessionStorage.removeItem(SESSION_KEY); } catch (e2) {}
    try { authStore().setItem(SESSION_KEY, payload); } catch (e3) {}
  }

  function clearSession() {
    try { localStorage.removeItem(SESSION_KEY); } catch (e) {}
    try { sessionStorage.removeItem(SESSION_KEY); } catch (e2) {}
    try { localStorage.removeItem(AUTH_INTENT_KEY); } catch (e3) {}
    try { sessionStorage.removeItem(AUTH_INTENT_KEY); } catch (e4) {}
    var pending = null;
    if (connected()) {
      try { pending = sb().auth.signOut(); } catch (e5) { pending = null; }
    }
    return pending && typeof pending.then === 'function'
      ? pending.catch(function () {})
      : Promise.resolve();
  }

  function getIdToken() {
    return '';
  }
  function setIdToken() {}
  function clearIdToken() {}

  function getCharacterCache() {
    try {
      var raw = localStorage.getItem(CHARACTER_KEY);
      if (!raw) return null;
      var data = JSON.parse(raw);
      if (!data || !data.data) return null;
      return data;
    } catch (e) {
      return null;
    }
  }

  function setCharacterCache(memberEmail, character, updatedAt) {
    if (!character || typeof character !== 'object') return;
    localStorage.setItem(CHARACTER_KEY, JSON.stringify({
      email: String(memberEmail || '').trim().toLowerCase(),
      updatedAt: updatedAt || new Date().toISOString(),
      data: character
    }));
  }

  function clearCharacterCache() {
    localStorage.removeItem(CHARACTER_KEY);
  }

  function readDpsLocal() {
    try {
      var raw = localStorage.getItem(DPS_KEY);
      if (!raw) return null;
      var data = JSON.parse(raw);
      if (!data || !Array.isArray(data.rows)) return null;
      return data;
    } catch (e) {
      return null;
    }
  }

  function writeDpsLocal(character) {
    if (!character || !Array.isArray(character.rows)) return false;
    localStorage.setItem(DPS_KEY, JSON.stringify(character));
    return true;
  }

  /* 측정기 탭: 요정 / 기사 / 군주 / 도적 (마법사 등은 요정 탭) */
  function mapClsForDps(cls) {
    if (cls === '기사' || cls === '군주' || cls === '도적') return cls;
    return '요정';
  }

  function dpsKnightLike(cls) {
    return cls === '기사' || cls === '군주' || cls === '도적';
  }

  var DPS_ROWS_KEY = { '요정': 'rowsElf', '기사': 'rowsKnight', '군주': 'rowsLord', '도적': 'rowsThief' };
  var DPS_SELECTED_KEY = { '요정': 'selectedElf', '기사': 'selectedKnight', '군주': 'selectedLord', '도적': 'selectedThief' };

  function gearName(raw) {
    if (!raw) return '';
    return typeof raw === 'string' ? raw : (raw.name || raw.n || '');
  }

  function defaultSheet() {
    return {
      name: '', cls: '요정', level: 1, exp: 0, hp: 14, hpMax: 14, mp: 2, mpMax: 2,
      ac: 10, weight: 4, food: 7, str: 11, dex: 12, con: 12, int: 12, wis: 12, cha: 9,
      magicLevel: 0, magicBonus: 0, resistEarth: 0, resistWater: 0, resistFire: 0, resistWind: 0,
      alignment: '뉴트럴', er: 0, weaponEnchant: 0,
      elixir: { str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 },
      buffs: {},
      transform: '',
      hpObserved: '',
      mpObserved: '',
      gear: {
        helmet: '', necklace: '', shirt: '', armor: '', cloak: '',
        ring1: '', gloves: '', belt: '', shield: '', weapon: '',
        ring2: '', doll: '', boots: ''
      }
    };
  }

  function dpsFromSheet(sheet, base) {
    var s = sheet || defaultSheet();
    var out = characterSnapshot(base || readDpsLocal() || {}) || {
      arrow: 'mithril', elfRanged: null, elfStatMode: 'dex', extraDmg: 0, extraDr: 0,
      buffs: {}, buffsElf: null, buffsKnight: null, buffsElfMelee: null,
      rows: [], rowsElf: null, rowsKnight: null, selectedElf: null, selectedKnight: null,
      seq: 1, sortKey: null, sortDir: null, selectedId: null, materials: {}
    };
    var baseCls = out.cls;
    var cls = mapClsForDps(s.cls);
    var knight = dpsKnightLike(cls);
    var weaponRaw = s.gear && s.gear.weapon;
    var weaponName = gearName(weaponRaw);
    var enchant = Number(s.weaponEnchant) || 0;
    if (!enchant && weaponRaw && typeof weaponRaw === 'object') enchant = Number(weaponRaw.enchant) || 0;
    /* 도적 쌍단검: 내 캐릭터의 보조선택 칸에 단검이 있으면 보조무기 */
    var offRaw = cls === '도적' && s.gear ? s.gear.shield : null;
    var gearDb = (typeof window !== 'undefined' && window.DBGEAR) || {};
    var offIsDagger = !!(offRaw && typeof offRaw === 'object' && (offRaw.cat === '단검' ||
      (offRaw.id != null && gearDb[offRaw.id] && gearDb[offRaw.id].kind === 'weapon')));
    var offName = offIsDagger ? gearName(offRaw) : '';
    var offEnchant = offName ? (Number(offRaw.enchant) || 0) : 0;
    out.sheet = s;
    out.cls = cls;
    out.level = Number(s.level) || 1;
    out.ac = Number(s.ac);
    if (!Number.isFinite(out.ac)) out.ac = 10;
    out.er = Number(s.er) || 0;
    out.str = Number(s.str) || 10;
    out.dex = Number(s.dex) || 10;
    (function () {
      var gear = s.gear || {};
      Object.keys(gear).forEach(function (key) {
        if (key === 'doll') return;
        var g = gear[key];
        if (!g) return;
        var opt = typeof g === 'object' ? (g.opt || g.o || '') : '';
        if (Array.isArray(opt)) opt = opt.join(', ');
        if (!opt) {
          var name = gearName(g);
          var def = typeof g === 'object' && g.id != null ? gearDb[g.id] : null;
          if (!def) {
            for (var id in gearDb) { if (gearDb[id] && gearDb[id].n === name) { def = gearDb[id]; break; } }
          }
          opt = def ? String(def.o || '') : '';
        }
        var m = String(opt).match(/(?:^|,)\s*STR\s*([+-]\d+)/);
        if (m) out.str += Number(m[1]) || 0;
        m = String(opt).match(/(?:^|,)\s*DEX\s*([+-]\d+)/);
        if (m) out.dex += Number(m[1]) || 0;
      });
    })();
    out.knightStat = out.str;
    out.stat = knight ? out.str : out.dex;
    out.elfStatMode = 'dex';
    if (s.buffs && typeof s.buffs === 'object') {
      out.buffs = Object.assign({}, s.buffs);
      if (knight) out.buffsKnight = Object.assign({}, s.buffs);
      else out.buffsElf = Object.assign({}, s.buffs);
      var list = (typeof window !== 'undefined' && window.DBBUFFS) ? window.DBBUFFS : [];
      for (var i = 0; i < list.length; i++) {
        var b = list[i];
        if (!out.buffs[b.id]) continue;
        var addStr = Number(b.str);
        var addDex = Number(b.dex);
        if (Number.isFinite(addStr) && addStr > 0) {
          out.str += addStr;
          out.knightStat += addStr;
          if (knight) out.stat += addStr;
        }
        if (Number.isFinite(addDex) && addDex > 0) {
          out.dex += addDex;
          if (!knight) out.stat += addDex;
        }
      }
    }
    out.dollId = (function () {
      var raw = s.gear && s.gear.doll;
      if (!raw) return null;
      return typeof raw === 'string' ? raw : (raw.id || null);
    })();
    out.dollBonus = (function () {
      var raw = s.gear && s.gear.doll;
      if (!raw) return null;
      var id = typeof raw === 'string' ? raw : raw.id;
      if (!id) return null;
      var dolls = (typeof window !== 'undefined' && window.DBDOLLS) ? window.DBDOLLS : [];
      for (var di = 0; di < dolls.length; di++) {
        if (dolls[di].id === id) {
          var d = dolls[di];
          return {
            ac: Number(d.ac) || 0,
            dmg: Number(d.dmg) || 0,
            acc: Number(d.acc) || 0,
            meleeDmg: Number(d.meleeDmg) || 0,
            meleeAcc: Number(d.meleeAcc) || 0,
            rangedDmg: Number(d.rangedDmg) || 0,
            rangedAcc: Number(d.rangedAcc) || 0,
            sp: Number(d.sp) || 0,
            hp: Number(d.hp) || 0,
            mp: Number(d.mp) || 0,
            dr: Number(d.dr) || 0,
            weight: Number(d.weight) || 0
          };
        }
      }
      return null;
    })();
    var transformName = '';
    if (s.transform) {
      if (typeof s.transform === 'string') transformName = s.transform;
      else transformName = s.transform.id || s.transform.name || s.transform.n || '';
      if (transformName === '노변신') transformName = '';
    }
    /* 다른 클래스 무기 목록이 섞이지 않게 해당 클래스 목록에서 시작 */
    var rowsKey = DPS_ROWS_KEY[cls];
    var selectedKey = DPS_SELECTED_KEY[cls];
    var rows = Array.isArray(out[rowsKey]) ? out[rowsKey].slice()
      : (baseCls === cls && Array.isArray(out.rows) ? out.rows.slice() : []);
    if (weaponName) {
      var found = rows.find(function (row) {
        return row && row.name === weaponName && (cls !== '도적' || (row.offName || '') === offName);
      });
      if (found) {
        found.enchant = enchant;
        if (offName) found.offEnchant = offEnchant;
        if (transformName) found.transform = transformName;
        out.selectedId = found.id;
      } else {
        var id = (out.seq || 1) + 1;
        out.seq = id;
        var row = { id: id, name: weaponName, enchant: enchant, transform: transformName || '' };
        if (cls === '도적') {
          row.offName = offName;
          row.offEnchant = offName ? offEnchant : enchant;
        }
        rows.unshift(row);
        out.selectedId = id;
      }
      if (cls === '도적') out.thiefDual = !!offName;
    } else if (!rows.some(function (row) { return row && row.id === out.selectedId; })) {
      out.selectedId = null;
    }
    out.rows = rows;
    out[rowsKey] = rows;
    out[selectedKey] = out.selectedId;
    return out;
  }

  function characterSnapshot(source) {
    if (!source || typeof source !== 'object') return null;
    return {
      sheet: source.sheet || null, cls: source.cls, level: source.level, stat: source.stat,
      ac: source.ac, er: source.er, arrow: source.arrow, elfRanged: source.elfRanged,
      elfStatMode: source.elfStatMode, dex: source.dex, str: source.str, knightStat: source.knightStat,
      extraDmg: source.extraDmg, extraDr: source.extraDr, buffs: source.buffs,
      buffsElf: source.buffsElf, buffsKnight: source.buffsKnight, buffsElfMelee: source.buffsElfMelee,
      rows: source.rows, rowsElf: source.rowsElf, rowsKnight: source.rowsKnight,
      rowsLord: source.rowsLord, rowsThief: source.rowsThief,
      selectedElf: source.selectedElf, selectedKnight: source.selectedKnight,
      selectedLord: source.selectedLord, selectedThief: source.selectedThief,
      thiefDual: source.thiefDual, combatMode: source.combatMode,
      seq: source.seq, sortKey: source.sortKey, sortDir: source.sortDir,
      selectedId: source.selectedId, materials: source.materials || {},
      dollBonus: source.dollBonus || null, dollId: source.dollId || null
    };
  }

  function userMeta(user) {
    var meta = (user && user.user_metadata) || {};
    var googleName = String(meta.full_name || meta.name || '').trim().slice(0, 80);
    var email = normalizeEmail(user && user.email);
    return {
      id: user.id,
      email: email,
      /* name = 구글 표시이름만. 사이트 닉네임은 nickname/세션에서 따로 다룸 */
      name: googleName || email,
      googleName: googleName,
      sub: String(meta.sub || meta.provider_id || user.id || '')
    };
  }

  function displayNameOf(memberRow, fallback) {
    if (memberRow && memberRow.nickname) return String(memberRow.nickname).trim().slice(0, 20);
    if (memberRow && memberRow.name) return String(memberRow.name).trim().slice(0, 80);
    return String(fallback || '').trim().slice(0, 80);
  }

  /* 게시글/댓글 작성자 표시명: DB 닉네임 세션 → 없으면 구글명 */
  function authorNameFor(user) {
    var sess = getSession();
    if (sess && sess.name) return String(sess.name).slice(0, 80);
    var info = userMeta(user);
    return info.googleName || info.email;
  }

  function memberPayloadFromRow(info, saved, existing) {
    var row = Object.assign({}, existing || {}, saved || {});
    var grade = MASTER_EMAILS.indexOf(info.email) >= 0
      ? 'master'
      : normalizeGrade(row.grade || (existing && existing.grade));
    var label = displayNameOf(row, info.googleName || info.email);
    return {
      email: info.email,
      name: label,
      nickname: String(row.nickname || '').trim(),
      id: info.id,
      joined_at: row.joined_at,
      grade: grade
    };
  }

  function fetchMemberRow(email) {
    return sb().from('members').select('email,name,nickname,joined_at,grade').eq('email', email).maybeSingle()
      .then(function (res) {
        if (res.error && /grade|column/i.test(res.error.message || '')) {
          return sb().from('members').select('email,name,nickname,joined_at').eq('email', email).maybeSingle();
        }
        return res;
      });
  }

  function upsertMember(user, opts) {
    var info = userMeta(user);
    opts = opts || {};
    return fetchMemberRow(info.email).then(function (cur) {
      if (cur.error) throw new Error(cur.error.message);
      var existing = cur.data;
      var row = {
        email: info.email,
        google_sub: info.sub,
        last_seen: new Date().toISOString()
      };
      if (opts.age14) row.age14 = true;
      /* 가입 시에만 nickname 설정. 일반 로그인 upsert는 nickname을 건드리지 않음 */
      if (opts.nickname) row.nickname = opts.nickname;
      /* name 컬럼은 구글 표시명 보관용. 화면 표시는 nickname 우선 */
      if (info.googleName) row.name = info.googleName;

      function ensureNicknameSaved() {
        if (!opts.nickname) {
          return fetchMemberRow(info.email).then(function (finalRes) {
            if (finalRes.error) throw new Error(finalRes.error.message);
            var saved = finalRes.data || existing || {};
            if (existing && existing.nickname && !saved.nickname) saved.nickname = existing.nickname;
            return memberPayloadFromRow(info, saved, existing);
          });
        }
        /* upsert 후에도 nickname이 비면 update로 강제 저장 후 검증 */
        return fetchMemberRow(info.email).then(function (finalRes) {
          if (finalRes.error) throw new Error(finalRes.error.message);
          var saved = finalRes.data || {};
          if (String(saved.nickname || '') === opts.nickname) {
            return memberPayloadFromRow(info, saved, existing);
          }
          return sb().from('members').update({
            nickname: opts.nickname,
            last_seen: row.last_seen
          }).eq('email', info.email).select('email,name,nickname,joined_at,grade').maybeSingle()
            .then(function (up) {
              if (up.error) throw new Error(up.error.message);
              if (up.data && String(up.data.nickname || '') === opts.nickname) {
                return memberPayloadFromRow(info, up.data, existing);
              }
              return sb().from('members').upsert({
                email: info.email,
                google_sub: info.sub,
                nickname: opts.nickname,
                age14: !!opts.age14,
                name: info.googleName || info.email,
                last_seen: row.last_seen
              }, { onConflict: 'email' }).select('email,name,nickname,joined_at,grade').maybeSingle()
                .then(function (up2) {
                  if (up2.error) throw new Error(up2.error.message);
                  if (!up2.data || String(up2.data.nickname || '') !== opts.nickname) {
                    throw new Error('닉네임을 저장하지 못했습니다. Supabase members.nickname 컬럼/권한을 확인해 주세요.');
                  }
                  return memberPayloadFromRow(info, up2.data, existing);
                });
            });
        });
      }

      return sb().from('members').upsert(row, { onConflict: 'email' }).select('email,name,nickname,joined_at,grade').maybeSingle()
        .then(function (res) {
          if (res.error) throw new Error(res.error.message);
          return ensureNicknameSaved();
        });
    });
  }

  function validateNickname(raw) {
    var nick = String(raw == null ? '' : raw).trim().replace(/\s+/g, '');
    if (!nick) return { ok: false, error: '닉네임을 입력해 주세요.' };
    if (nick.length < 2) return { ok: false, error: '닉네임은 2글자 이상이어야 합니다.' };
    if (nick.length > 12) return { ok: false, error: '닉네임은 12글자까지입니다.' };
    if (!/^[가-힣a-zA-Z0-9_]+$/.test(nick)) {
      return { ok: false, error: '한글, 영문, 숫자, _ 만 사용할 수 있습니다.' };
    }
    return { ok: true, nick: nick };
  }

  function updateNickname(payload) {
    return requireUser().then(function (user) {
      var info = userMeta(user);
      var checked = validateNickname(payload && payload.nickname);
      if (!checked.ok) throw new Error(checked.error);
      var nick = checked.nick;
      var patch = {
        nickname: nick,
        last_seen: new Date().toISOString()
      };

      function applyNameFallback() {
        return sb().from('members').update({
          name: nick,
          last_seen: patch.last_seen
        }).eq('email', info.email).select('email,name,nickname').maybeSingle().then(function (res2) {
          if (res2.error) throw new Error(res2.error.message);
          if (!res2.data) throw new Error('닉네임을 저장하지 못했습니다. 다시 로그인한 뒤 시도해 주세요.');
          return { ok: true, nickname: nick, name: nick };
        });
      }

      return sb().from('members').update(patch).eq('email', info.email).select('email,name,nickname').maybeSingle()
        .then(function (res) {
          if (res.error) {
            if (/nickname|column/i.test(res.error.message || '')) return applyNameFallback();
            throw new Error(res.error.message);
          }
          if (!res.data) {
            /* RLS 등으로 0행 갱신 — upsert로 재시도 */
            return sb().from('members').upsert({
              email: info.email,
              google_sub: info.sub,
              nickname: nick,
              name: info.googleName || info.email,
              last_seen: patch.last_seen
            }, { onConflict: 'email' }).select('email,name,nickname').maybeSingle().then(function (res3) {
              if (res3.error) {
                if (/nickname|column/i.test(res3.error.message || '')) return applyNameFallback();
                throw new Error(res3.error.message);
              }
              if (!res3.data || String(res3.data.nickname || '') !== nick) {
                throw new Error('닉네임이 서버에 저장되지 않았습니다. Supabase members.nickname 컬럼/권한을 확인해 주세요.');
              }
              return {
                ok: true,
                nickname: nick,
                name: displayNameOf(res3.data, nick)
              };
            });
          }
          if (String(res.data.nickname || '') !== nick) {
            throw new Error('닉네임이 서버에 저장되지 않았습니다. Supabase members.nickname 컬럼/권한을 확인해 주세요.');
          }
          return {
            ok: true,
            nickname: nick,
            name: displayNameOf(res.data, nick)
          };
        });
    });
  }

  function requireUser() {
    return sb().auth.getSession().then(function (res) {
      if (res.error) throw new Error(res.error.message);
      var session = res.data && res.data.session;
      if (session && session.user) return session.user;
      return sb().auth.getUser().then(function (res2) {
        if (res2.error) throw new Error(res2.error.message);
        if (!res2.data || !res2.data.user) throw new Error('로그인이 필요합니다.');
        return res2.data.user;
      });
    });
  }

  function hasAuthSession() {
    if (!connected()) return Promise.resolve(false);
    return sb().auth.getSession().then(function (res) {
      return !!(res.data && res.data.session && res.data.session.user);
    }).catch(function () { return false; });
  }

  function safeReturnTo(path) {
    var rt = String(path || '').trim();
    if (!rt || rt.charAt(0) !== '/') return '';
    if (rt.indexOf('//') >= 0 || rt.indexOf('\\') >= 0) return '';
    if (!/^\/[A-Za-z0-9_./?#&=%-]*$/.test(rt)) return '';
    return rt;
  }

  function writeAuthIntent(intent) {
    var raw = JSON.stringify(intent || {});
    try { localStorage.setItem(AUTH_INTENT_KEY, raw); } catch (e) {}
    try { sessionStorage.setItem(AUTH_INTENT_KEY, raw); } catch (e2) {}
  }

  function readAuthIntent() {
    var intent = null;
    try { intent = JSON.parse(localStorage.getItem(AUTH_INTENT_KEY) || 'null'); } catch (e) {}
    if (!intent) {
      try { intent = JSON.parse(sessionStorage.getItem(AUTH_INTENT_KEY) || 'null'); } catch (e2) {}
    }
    return intent;
  }

  function clearAuthIntent() {
    try { localStorage.removeItem(AUTH_INTENT_KEY); } catch (e) {}
    try { sessionStorage.removeItem(AUTH_INTENT_KEY); } catch (e2) {}
  }

  function startGoogleAuth(mode, extra) {
    if (!connected()) return Promise.reject(new Error('Supabase 키 설정을 먼저 완료해 주세요.'));
    var intent = { mode: mode || 'login', at: Date.now() };
    if (extra && extra.age14) intent.age14 = true;
    if (intent.mode === 'join') {
      var nickCheck = validateNickname(extra && extra.nickname);
      if (!nickCheck.ok) return Promise.reject(new Error(nickCheck.error));
      intent.nickname = nickCheck.nick;
    }
    var returnTo = safeReturnTo(extra && extra.returnTo);
    if (returnTo) intent.returnTo = returnTo;
    writeAuthIntent(intent);
    /* Redirect URL은 쿼리 없이 고정 — Supabase Allow List 매칭 실패 방지. returnTo는 localStorage intent로만 전달 */
    var redirectTo = location.origin + '/guide/join.html';
    return sb().auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: redirectTo,
        queryParams: { prompt: 'select_account' }
      }
    }).then(function (res) {
      if (res.error) throw new Error(res.error.message);
      if (res.data && res.data.url) {
        location.assign(res.data.url);
      }
      return res;
    });
  }

  function waitForAuthSession(maxAttempts) {
    maxAttempts = maxAttempts == null ? 12 : maxAttempts;
    function attempt(n) {
      return hasAuthSession().then(function (ok) {
        if (ok) return true;
        if (n >= maxAttempts) return false;
        return new Promise(function (resolve) {
          setTimeout(function () {
            resolve(attempt(n + 1));
          }, 120);
        });
      });
    }
    return attempt(0);
  }

  /* 로컬 dg-member-session만 있고 Auth JWT가 없으면 로그인 무효 처리 */
  function ensureLinkedSession(opts) {
    opts = opts || {};
    if (!connected()) return Promise.resolve(getSession());
    var waiter = opts.wait ? waitForAuthSession(opts.wait) : hasAuthSession();
    return waiter.then(function (ok) {
      if (ok) {
        return syncSessionFromAuth().then(function (member) {
          return member || getSession();
        });
      }
      /* 관리 페이지 등에서는 레이스로 세션을 지우지 않음 */
      if (!opts.keepLocal && getSession()) {
        try { localStorage.removeItem(SESSION_KEY); } catch (e) {}
        try { sessionStorage.removeItem(SESSION_KEY); } catch (e2) {}
      }
      return null;
    });
  }

  /* 홈 로그인 상태가 관리 페이지에서 안 잡힐 때 Auth 세션으로 동기화 */
  function syncSessionFromAuth() {
    if (!connected()) return Promise.resolve(getSession());
    return sb().auth.getSession().then(function (res) {
      if (res.error) throw new Error(res.error.message);
      var session = res.data && res.data.session;
      var user = session && session.user;
      if (!user) return getSession();
      var info = userMeta(user);
      /* Auth만 있고 members 미가입이면 사이트 로그인으로 취급하지 않음 */
      return sb().from('members').select('email,nickname,name,grade,joined_at').eq('email', info.email).maybeSingle()
        .then(function (cur) {
          if (cur.error) throw new Error(cur.error.message);
          if (!cur.data) {
            return sb().auth.signOut().catch(function () {}).then(function () {
              clearSession();
              return null;
            });
          }
          return upsertMember(user, {}).then(function (member) {
            setSession(member);
            return member;
          });
        });
    }).catch(function () {
      return getSession();
    });
  }

  function memberFromUser(user) {
    var info = userMeta(user);
    var grade = MASTER_EMAILS.indexOf(info.email) >= 0 ? 'master' : 'researcher';
    return { email: info.email, name: info.name, id: info.id, grade: grade };
  }

  function finishAuthFromRedirect() {
    if (!connected()) return Promise.resolve(null);
    var client = sb();
    var chain = Promise.resolve();
    try {
      var url = new URL(location.href);
      var code = url.searchParams.get('code');
      if (code) {
        /* admin 등 join 이외 페이지로 바로 돌아올 때 코드 교환이 필수 */
        chain = client.auth.exchangeCodeForSession(code).then(function (ex) {
          if (ex.error) throw new Error(ex.error.message);
          try {
            url.searchParams.delete('code');
            url.searchParams.delete('state');
            history.replaceState({}, '', url.pathname + (url.search || '') + (url.hash || ''));
          } catch (eClean) {}
          return ex;
        });
      }
    } catch (eUrl) {}

    return chain.then(function () {
      return client.auth.getSession();
    }).then(function (res) {
      if (res.error) throw new Error(res.error.message);
      var session = res.data && res.data.session;
      if (!session || !session.user) return null;
      var intent = readAuthIntent();
      var hadIntent = !!intent;
      clearAuthIntent();
      var age14 = !!(intent && intent.age14);
      if ((!intent || !intent.returnTo) && typeof location !== 'undefined') {
        try {
          var qRet = safeReturnTo(new URLSearchParams(location.search).get('returnTo') || '');
          if (qRet) {
            intent = intent || { mode: 'login', at: Date.now() };
            intent.returnTo = qRet;
            hadIntent = true;
          }
        } catch (eRet) {}
      }
      var info = userMeta(session.user);
      var mode = (intent && intent.mode) === 'join' ? 'join' : 'login';

      function rejectNotJoined() {
        try {
          sessionStorage.setItem('dg-auth-need-join', '가입된 계정이 없습니다. 회원가입을 먼저 해 주세요.');
        } catch (eStore) {}
        return sb().auth.signOut().catch(function () {}).then(function () {
          clearSession();
          var err = new Error('가입된 계정이 없습니다. 회원가입을 먼저 해 주세요.');
          err.code = 'NOT_JOINED';
          throw err;
        });
      }

      function finishOk(member) {
        setSession(member);
        return { member: member, intent: hadIntent ? intent : null };
      }

      /* 로그인: members 행이 있어야만 통과. (구글 OAuth는 Auth 계정을 만들 수 있으나 사이트 회원은 별도) */
      if (mode === 'login') {
        return sb().from('members').select('email,nickname,name,grade,joined_at').eq('email', info.email).maybeSingle()
          .then(function (cur) {
            if (cur.error) throw new Error(cur.error.message);
            if (!cur.data) return rejectNotJoined();
            return upsertMember(session.user, {}).then(finishOk);
          });
      }

      /* 회원가입: 동의(age14) + 닉네임 후 members upsert */
      if (!age14) {
        return sb().auth.signOut().catch(function () {}).then(function () {
          clearSession();
          throw new Error('회원가입 동의가 필요합니다. 가입 탭에서 다시 시도해 주세요.');
        });
      }
      var joinNick = validateNickname(intent && intent.nickname);
      if (!joinNick.ok) {
        return sb().auth.signOut().catch(function () {}).then(function () {
          clearSession();
          throw new Error(joinNick.error + ' 가입 탭에서 닉네임을 입력한 뒤 다시 가입해 주세요.');
        });
      }
      return upsertMember(session.user, { age14: true, nickname: joinNick.nick }).then(function (member) {
        /* 화면/세션에는 반드시 가입 시 입력한 사이트 닉네임 사용 (구글 표시명으로 덮지 않음) */
        member = Object.assign({}, member || {}, {
          name: joinNick.nick,
          nickname: joinNick.nick
        });
        return finishOk(member);
      }).catch(function (err) {
        return sb().auth.signOut().catch(function () {}).then(function () {
          clearSession();
          throw new Error((err && err.message) || '회원가입에 실패했습니다. 다시 시도해 주세요.');
        });
      });
    });
  }

  function mapBoardListRow(row) {
    var images = row.images;
    if (typeof images === 'string') {
      try { images = JSON.parse(images); } catch (e) { images = []; }
    }
    if (!Array.isArray(images)) images = [];
    var commentCount = 0;
    if (Array.isArray(row.comments) && row.comments[0] && row.comments[0].count != null) {
      commentCount = Number(row.comments[0].count) || 0;
    } else if (row.comment_count != null) {
      commentCount = Number(row.comment_count) || 0;
    }
    return {
      id: row.id,
      board: row.board,
      title: row.title,
      author_name: row.author_name || '회원',
      author_id: row.author_id || '',
      author_grade: row.author_grade || '',
      created_at: row.created_at,
      updated_at: row.updated_at,
      has_image: images.length > 0,
      views: Math.max(0, Number(row.views) || 0),
      comment_count: commentCount,
      is_hidden: !!(row.is_hidden || /^\s*\[비공개\]/.test(row.title || ''))
    };
  }

  function isHiddenBoardRow(row) {
    if (row && row.is_hidden) return true;
    return /^\s*\[비공개\]/.test((row && row.title) || '');
  }
  function filterBoardListForViewer(rows) {
    var session = getSession && getSession();
    var uid = session && session.id ? String(session.id) : '';
    return (rows || []).filter(function (row) {
      if (!isHiddenBoardRow(row)) return true;
      return !!(uid && row.author_id && String(row.author_id) === uid);
    });
  }

  function boardList(board) {
    /* is_hidden 컬럼은 아직 없을 수 있음 → 제목 [비공개]로 판별. comments(count)는 목록 표시에 필요 */
    function finish(rows) {
      return {
        ok: true,
        board: board,
        posts: filterBoardListForViewer((rows || []).map(mapBoardListRow))
      };
    }
    var LIST_FULL = 'id,board,title,author_id,author_name,created_at,updated_at,images,views, comments(count)';
    var LIST_NO_COMMENTS = 'id,board,title,author_id,author_name,created_at,updated_at,images,views';
    var LIST_BASE = 'id,board,title,author_id,author_name,created_at,updated_at,images';
    function listWith(columns) {
      return sb().from('posts')
        .select(columns)
        .eq('board', board)
        .order('created_at', { ascending: false });
    }
    /* views 컬럼/조회수 함수를 아직 만들지 않았어도 목록은 떠야 한다 → 단계적으로 컬럼을 줄여 재시도 */
    return listWith(LIST_FULL).then(function (res) {
      if (!res.error) return finish(res.data);
      return listWith(LIST_NO_COMMENTS).then(function (res2) {
        if (!res2.error) return finish(res2.data);
        return listWith(LIST_BASE).then(function (res3) {
          if (res3.error) throw new Error(res3.error.message);
          return finish(res3.data);
        });
      });
    });
  }

  /* 조회수 +1 — anon이 직접 UPDATE하지 못하도록 SECURITY DEFINER 함수만 부른다.
     함수가 없거나 권한이 없으면 조용히 넘어가고 화면은 지금 값을 그대로 보여 준다. */
  function postView(id) {
    if (!id) return Promise.resolve({ ok: true, views: null });
    return sb().rpc('increment_post_views', { p_post_id: String(id) })
      .then(function (res) {
        if (res.error || res.data == null) return { ok: true, views: null };
        var v = Array.isArray(res.data) ? res.data[0] : res.data;
        return { ok: true, views: Math.max(0, Number(v) || 0) };
      }, function () {
        return { ok: true, views: null };
      });
  }

  function boardGet(id) {
    return sb().from('posts')
      .select('id,board,title,body,images,author_id,author_name,author_sub,created_at,updated_at,views')
      .eq('id', id).maybeSingle().then(function (res) {
      if (res.error) throw new Error(res.error.message);
      if (!res.data) throw new Error('글을 찾을 수 없습니다.');
      var row = res.data;
      var images = row.images;
      if (typeof images === 'string') {
        try { images = JSON.parse(images); } catch (e) { images = []; }
      }
      if (!Array.isArray(images)) images = [];
      return {
        ok: true,
        post: {
          id: row.id,
          board: row.board,
          title: row.title,
          body: row.body,
          images: images,
          author_name: row.author_name || '회원',
          author_id: row.author_id || '',
          author_grade: row.author_grade || '',
          author_sub: row.author_sub || '',
          created_at: row.created_at,
          updated_at: row.updated_at,
          views: Math.max(0, Number(row.views) || 0),
          has_image: images.length > 0
        }
      };
    });
  }

  /* 본문에 data-url을 넣지 않음(용량·잘림 방지). 이미지는 images[]로만 저장 */
  function scrubPostBody(body) {
    var wrap = document.createElement('div');
    wrap.innerHTML = String(body || '');
    Array.prototype.forEach.call(wrap.querySelectorAll('img'), function (img) {
      var src = img.getAttribute('src') || '';
      if (src.indexOf('data:image') === 0) {
        img.removeAttribute('src');
        if (!img.hasAttribute('data-img-i')) img.setAttribute('data-img-i', '0');
      }
    });
    return String(wrap.innerHTML || '').trim().slice(0, 400000);
  }

  function normalizePostImages(list) {
    if (!Array.isArray(list)) return [];
    return list.filter(function (src) {
      return typeof src === 'string' && src.indexOf('data:image') === 0 && src.length < 200000;
    }).slice(0, 5);
  }

  function boardCreate(payload) {
    return requireUser().then(function (user) {
      var info = userMeta(user);
      var title = String(payload.title || '').trim().slice(0, 80);
      var body = scrubPostBody(payload.body);
      var images = normalizePostImages(payload.images);
      if (!title) throw new Error('제목을 입력해 주세요.');
      if (!body) throw new Error('내용을 입력해 주세요.');
      if (String(payload.board || '') === 'notice' && !isLabDirector(info.email)) {
        throw new Error('공지사항은 연구소장만 작성할 수 있습니다.');
      }
      return sb().from('posts').insert({
        board: payload.board,
        title: title,
        body: body,
        images: images,
        author_id: info.id,
        /* 본인(로그인 세션) 이메일만 기록 — 남의 이메일은 읽지도 쓰지도 않는다 */
        author_email: info.email,
        author_name: authorNameFor(user),
        author_sub: info.sub
      }).select('id,board,title,body,images,author_id,author_name,author_sub,created_at,updated_at').single().then(function (res) {
        if (res.error) throw new Error(res.error.message);
        var row = res.data;
        return {
          ok: true,
          post: {
            id: row.id,
            board: row.board,
            title: row.title,
            body: row.body,
            images: images,
            author_name: row.author_name,
            author_id: row.author_id || '',
            author_grade: '',
            author_sub: row.author_sub,
            created_at: row.created_at,
            updated_at: row.updated_at,
            has_image: images.length > 0
          }
        };
      });
    });
  }

  function boardUpdate(payload) {
    return requireUser().then(function (user) {
      var info = userMeta(user);
      var title = String(payload.title || '').trim().slice(0, 80);
      var body = scrubPostBody(payload.body);
      var images = normalizePostImages(payload.images);
      if (!title) throw new Error('제목을 입력해 주세요.');
      if (!body) throw new Error('내용을 입력해 주세요.');
      var q = sb().from('posts').update({
        title: title,
        body: body,
        images: images,
        updated_at: new Date().toISOString()
      }).eq('id', payload.id);
      /* 연구소장은 본인 글이 아니어도 본문 복구·수정 가능 */
      if (!isLabDirector(info.email)) q = q.eq('author_id', user.id);
      return q.select('id,board,title,body,images,author_id,author_name,author_sub,created_at,updated_at').maybeSingle()
        .then(function (res) {
          if (res.error) throw new Error(res.error.message);
          if (!res.data) throw new Error('본인 글만 수정할 수 있습니다.');
          var row = res.data;
          return {
            ok: true,
            post: {
              id: row.id,
              board: row.board,
              title: row.title,
              body: row.body,
              images: images,
              author_name: row.author_name,
              author_id: row.author_id || '',
              author_grade: '',
              author_sub: row.author_sub,
              created_at: row.created_at,
              updated_at: row.updated_at,
              has_image: images.length > 0
            }
          };
        });
    });
  }

  /* 작성자 또는 연구소장: 제목만 변경 (말머리 정리용) */
  function boardRetitle(payload) {
    return requireUser().then(function (user) {
      var info = userMeta(user);
      var title = String(payload.title || '').trim().slice(0, 80);
      if (!title) throw new Error('제목을 입력해 주세요.');
      var q = sb().from('posts').update({
        title: title,
        updated_at: new Date().toISOString()
      }).eq('id', payload.id);
      if (!isLabDirector(info.email)) q = q.eq('author_id', user.id);
      return q.select('id,board,title').maybeSingle().then(function (res) {
        if (res.error) throw new Error(res.error.message);
        if (!res.data) throw new Error('본인 글만 수정할 수 있습니다.');
        return { ok: true, post: { id: res.data.id, title: res.data.title, board: res.data.board } };
      });
    });
  }

  function boardDelete(payload) {
    return requireUser().then(function (user) {
      return sb().from('posts').delete().eq('id', payload.id).eq('author_id', user.id)
        .then(function (res) {
          if (res.error) throw new Error(res.error.message);
          return { ok: true };
        });
    });
  }

  function commentList(postId) {
    return sb().from('comments')
      .select('id,post_id,board,body,author_id,author_name,author_sub,created_at')
      .eq('post_id', postId)
      .order('created_at', { ascending: true })
      .then(function (res) {
        if (res.error) throw new Error(res.error.message);
        return {
          ok: true,
          post_id: postId,
          comments: (res.data || []).map(mapCommentRow)
        };
      });
  }

  function commentCreate(payload) {
    return requireUser().then(function (user) {
      var info = userMeta(user);
      var body = String(payload.body || '').trim().slice(0, 1000);
      if (!body) throw new Error('댓글 내용을 입력해 주세요.');
      return sb().from('posts').select('id,board').eq('id', payload.post_id).maybeSingle()
        .then(function (postRes) {
          if (postRes.error) throw new Error(postRes.error.message);
          if (!postRes.data) throw new Error('글을 찾을 수 없습니다.');
          return sb().from('comments').insert({
            post_id: payload.post_id,
            board: postRes.data.board,
            body: body,
            author_id: info.id,
            /* 본인(로그인 세션) 이메일만 기록 */
            author_email: info.email,
            author_name: authorNameFor(user),
            author_sub: info.sub
          }).select('id,post_id,board,body,author_id,author_name,author_sub,created_at').single();
        }).then(function (res) {
          if (res.error) throw new Error(res.error.message);
          var row = res.data;
          return {
            ok: true,
            comment: {
              id: row.id,
              post_id: row.post_id,
              board: row.board,
              body: row.body,
              author_name: row.author_name,
              author_id: row.author_id || '',
              author_grade: '',
              author_sub: row.author_sub,
              created_at: row.created_at
            }
          };
        });
    });
  }

  function ownsCommentRow(row, user) {
    if (!row || !user) return false;
    if (isLabDirector(user)) return true;
    return !!(row.author_id && String(row.author_id) === String(user.id));
  }

  function mapCommentRow(row) {
    return {
      id: row.id,
      post_id: row.post_id,
      board: row.board,
      body: row.body,
      author_name: row.author_name || '회원',
      author_id: row.author_id || '',
      author_grade: row.author_grade || '',
      author_sub: row.author_sub || '',
      created_at: row.created_at
    };
  }

  function commentUpdate(payload) {
    return requireUser().then(function (user) {
      var body = String(payload.body || '').trim().slice(0, 1000);
      if (!body) throw new Error('댓글 내용을 입력해 주세요.');
      if (!payload.id) throw new Error('댓글을 찾을 수 없습니다.');

      return sb().from('comments').select('id,author_id').eq('id', payload.id).maybeSingle()
        .then(function (cur) {
          if (cur.error) throw new Error(cur.error.message);
          if (!cur.data) throw new Error('댓글을 찾을 수 없습니다.');
          if (!ownsCommentRow(cur.data, user)) {
            throw new Error('본인 댓글만 수정할 수 있습니다.');
          }

          /* 소유권은 위에서 확인 */
          return sb().from('comments').update({ body: body })
            .eq('id', payload.id)
            .select('id,post_id,board,body,author_id,author_name,author_sub,created_at')
            .maybeSingle()
            .then(function (res) {
              if (res.error) throw new Error(res.error.message);
              if (res.data) return { ok: true, comment: mapCommentRow(res.data) };
              /* update가 0행이면 반영되지 않은 것(Row Level Security 로 조용히 막힌 경우) */
              throw new Error('댓글 수정이 반영되지 않았습니다. 댓글 수정 권한(comments_author_update 정책)을 확인해 주세요.');
            });
        });
    });
  }

  function commentDelete(payload) {
    return requireUser().then(function (user) {
      if (!payload.id) throw new Error('댓글을 찾을 수 없습니다.');
      return sb().from('comments').select('id,author_id').eq('id', payload.id).maybeSingle()
        .then(function (cur) {
          if (cur.error) throw new Error(cur.error.message);
          if (!cur.data) throw new Error('댓글을 찾을 수 없습니다.');
          if (!ownsCommentRow(cur.data, user)) {
            throw new Error('본인 댓글만 삭제할 수 있습니다.');
          }
          return sb().from('comments').delete().eq('id', payload.id)
            .then(function (res) {
              if (res.error) throw new Error(res.error.message);
              return { ok: true };
            });
        });
    });
  }

  function emptyCharacterStore() {
    return { version: 2, characters: {}, activeCls: '요정', mainCls: '', mainSet: false };
  }

  function normalizeCharacterStore(raw) {
    if (!raw || typeof raw !== 'object') return emptyCharacterStore();
    if (raw.characters && typeof raw.characters === 'object') {
      var active = raw.activeCls || (raw.sheet && raw.sheet.cls) || '요정';
      /* mainSet=true 일 때만 대표 인정 (자동 지정분은 설정없음) */
      var main = '';
      if (raw.mainSet && raw.mainCls && raw.characters[raw.mainCls] && raw.characters[raw.mainCls].sheet) {
        main = raw.mainCls;
      }
      return {
        version: 2,
        characters: Object.assign({}, raw.characters),
        activeCls: active,
        mainCls: main,
        mainSet: !!main
      };
    }
    /* v1 단일 캐릭터 → 클래스 키로 이전 (대표는 미설정) */
    var store = emptyCharacterStore();
    var cls = (raw.sheet && raw.sheet.cls) || raw.cls || '요정';
    if (cls === '기사' || cls === '군주') {
      /* keep as-is */
    } else if (cls !== '요정' && cls !== '마법사' && cls !== '도적') {
      cls = mapClsForDps(cls) === '기사' ? '기사' : '요정';
    }
    store.characters[cls] = raw;
    store.activeCls = cls;
    return store;
  }

  function getClassPayload(store, cls) {
    var s = normalizeCharacterStore(store);
    return s.characters[cls] || null;
  }

  function putClassPayload(store, cls, payload) {
    var s = normalizeCharacterStore(store);
    if (!payload || typeof payload !== 'object') return s;
    s.characters[cls] = payload;
    s.activeCls = cls;
    return s;
  }

  function setMainCls(store, cls) {
    var s = normalizeCharacterStore(store);
    var next = String(cls || '');
    if (!next || !s.characters[next] || !s.characters[next].sheet) {
      throw new Error('저장돼 있는 클래스를 대표로 지정해 주세요. 먼저 해당 클래스를 저장하세요.');
    }
    s.mainCls = next;
    s.mainSet = true;
    return s;
  }

  function getMainCls(store) {
    var s = normalizeCharacterStore(store);
    return s.mainCls || '';
  }

  function activePayload(store) {
    var s = normalizeCharacterStore(store);
    return s.characters[s.activeCls] || null;
  }

  function mainPayload(store) {
    var s = normalizeCharacterStore(store);
    if (s.mainCls && s.characters[s.mainCls] && s.characters[s.mainCls].sheet) {
      return s.characters[s.mainCls];
    }
    return null;
  }

  function hasMainCls(store) {
    return !!getMainCls(store);
  }

  function characterSave(payload) {
    return requireUser().then(function (user) {
      var info = userMeta(user);
      var incoming = payload.character;
      if (!incoming || typeof incoming !== 'object') throw new Error('캐릭터 데이터가 없습니다.');
      var now = new Date().toISOString();
      return sb().from('characters').select('data').eq('email', info.email).maybeSingle()
        .then(function (cur) {
          if (cur.error) throw new Error(cur.error.message);
          var store = normalizeCharacterStore(cur.data && cur.data.data);
          var cls = (incoming.sheet && incoming.sheet.cls) || incoming.cls || store.activeCls || '요정';
          store = putClassPayload(store, cls, incoming);
          if (payload.mainCls) {
            try { store = setMainCls(store, payload.mainCls); } catch (eMain) {}
          }
          return sb().from('characters').upsert({
            user_id: info.id,
            email: info.email,
            data: store,
            updated_at: now
          }, { onConflict: 'email' }).select().maybeSingle().then(function (res) {
            if (res.error) throw new Error(res.error.message);
            return { ok: true, updated_at: now, character: store, classPayload: incoming };
          });
        });
    });
  }

  function characterLoad() {
    return requireUser().then(function (user) {
      return sb().from('characters').select('data,updated_at').eq('email', user.email).maybeSingle()
        .then(function (res) {
          if (res.error) throw new Error(res.error.message);
          if (!res.data) return { ok: true, character: null, updated_at: '', store: null };
          var store = normalizeCharacterStore(res.data.data);
          return {
            ok: true,
            character: mainPayload(store),
            store: store,
            updated_at: res.data.updated_at
          };
        });
    });
  }

  function characterClear() {
    return requireUser().then(function (user) {
      return sb().from('characters').delete().eq('email', user.email).then(function (res) {
        if (res.error) throw new Error(res.error.message);
        return { ok: true };
      });
    });
  }

  function normalizeRpcMemberRows(data) {
    if (!data) return [];
    if (typeof data === 'string') {
      try { data = JSON.parse(data); } catch (e) { return []; }
    }
    if (Array.isArray(data)) return data;
    if (data && typeof data === 'object') {
      if (Array.isArray(data.members)) return data.members;
      if (Array.isArray(data.data)) return data.data;
    }
    return [];
  }

  function listMembers() {
    return requireUser().then(function (user) {
      if (!isLabDirector(user)) {
        throw new Error('연구소장만 볼 수 있습니다.');
      }
      /* Supabase는 한 요청에 1000행까지만 준다. 다음 구간을 이어서 전체 회원을 모은다. */
      var pageSize = 1000;
      function collect(fetchPage) {
        var all = [];
        var seen = {};
        function step(from) {
          return fetchPage(from).then(function (res) {
            if (res.error) throw new Error(res.error.message || '회원 목록 오류');
            var rows = normalizeRpcMemberRows(res.data);
            var fresh = [];
            rows.forEach(function (row) {
              var key = String((row && (row.email || row.google_sub)) || '').toLowerCase();
              if (!key || seen[key]) return;
              seen[key] = true;
              fresh.push(row);
            });
            all = all.concat(fresh);
            if (rows.length < pageSize || !fresh.length || from >= 50000) return all;
            return step(from + pageSize);
          });
        }
        return step(0);
      }
      function fromTable(withGrade) {
        var cols = withGrade
          ? 'google_sub,email,name,nickname,age14,joined_at,last_seen,grade'
          : 'google_sub,email,name,nickname,age14,joined_at,last_seen';
        return collect(function (from) {
          return sb().from('members').select(cols).order('joined_at', { ascending: false }).range(from, from + pageSize - 1);
        }).then(function (rows) {
          return { ok: true, gradeSupported: withGrade, members: mapMemberRows(rows), source: 'table' };
        });
      }
      function fromTableEither() {
        return fromTable(true).catch(function (err) {
          if (err && /grade|column/i.test(err.message || '')) return fromTable(false);
          throw err;
        });
      }
      return collect(function (from) {
        return sb().rpc('admin_list_members').range(from, from + pageSize - 1);
      }).then(function (rows) {
        return { ok: true, gradeSupported: true, members: mapMemberRows(rows), source: 'rpc' };
      }).catch(function (err) {
        return fromTableEither().then(function (fallback) {
          if (fallback.members && fallback.members.length) return fallback;
          throw new Error(
            ((err && err.message) ? err.message + ' · ' : '') +
            '회원 목록을 불러오지 못했습니다. Supabase SQL Editor에서 guide/supabase-admin.sql 을 실행한 뒤 새로고침해 주세요.'
          );
        });
      });
    });
  }

  function mapMemberRows(rows) {
    return (rows || []).map(function (r) {
      var email = normalizeEmail(r.email);
      var grade = MASTER_EMAILS.indexOf(email) >= 0 ? 'master' : normalizeGrade(r.grade);
      return {
        sub: r.google_sub || r.email,
        email: r.email,
        name: r.name || '',
        nickname: r.nickname || '',
        age14: r.age14 ? '예' : '',
        joined_at: r.joined_at,
        last_seen: r.last_seen,
        grade: grade,
        grade_label: getMemberRank({ email: email, grade: grade }).label
      };
    });
  }

  function setMemberGrade(payload) {
    return requireUser().then(function (user) {
      if (!isLabDirector(user)) {
        throw new Error('연구소장만 등급을 변경할 수 있습니다.');
      }
      var email = normalizeEmail(payload && payload.email);
      if (!email) throw new Error('회원 이메일이 없습니다.');
      if (MASTER_EMAILS.indexOf(email) >= 0) {
        throw new Error('연구소장 계정 등급은 변경할 수 없습니다.');
      }
      var grade = normalizeGrade(payload && payload.grade);
      if (grade === 'master' || ASSIGNABLE_GRADES.indexOf(grade) < 0) {
        throw new Error('부여 가능한 등급: 연구원, 주임연구원, 선임연구원, 책임연구원, 수석연구원');
      }
      return sb().rpc('admin_set_member_grade', { target_email: email, next_grade: grade })
        .then(function (res) {
          if (!res.error && res.data) {
            var row = res.data;
            if (typeof row === 'string') {
              try { row = JSON.parse(row); } catch (e) { row = {}; }
            }
            var g = normalizeGrade(row.grade || grade);
            return {
              ok: true,
              email: row.email || email,
              grade: g,
              grade_label: getMemberRank({ email: email, grade: g }).label
            };
          }
          return sb().from('members').update({ grade: grade }).eq('email', email).select('email,grade').maybeSingle()
            .then(function (res2) {
              if (res2.error) {
                if (/grade|column/i.test(res2.error.message || '')) {
                  throw new Error('Supabase members 테이블에 grade 컬럼이 필요합니다. SQL: alter table members add column if not exists grade text default \'researcher\';');
                }
                throw new Error((res && res.error && res.error.message) || res2.error.message);
              }
              if (!res2.data) throw new Error('회원을 찾지 못했습니다.');
              return {
                ok: true,
                email: res2.data.email,
                grade: normalizeGrade(res2.data.grade),
                grade_label: getMemberRank({ email: email, grade: res2.data.grade }).label
              };
            });
        });
    });
  }

  function removeMember(payload) {
    return requireUser().then(function (user) {
      if (!isLabDirector(user)) {
        throw new Error('연구소장만 볼 수 있습니다.');
      }
      var key = String(payload.sub || payload.email || '');
      return sb().rpc('admin_remove_member', { target_key: key }).then(function (res) {
        if (!res.error) return { ok: true };
        return sb().from('members').delete().or('google_sub.eq.' + key + ',email.eq.' + key)
          .then(function (res2) {
            if (res2.error) throw new Error(res.error.message || res2.error.message);
            return { ok: true };
          });
      });
    });
  }

  function leave() {
    /* 이용약관 §5 · 개인정보처리방침: 탈퇴 시 회원 정보·내 캐릭터 삭제.
       방침상 탈퇴 요청 처리에 맞춰 본인 글·댓글도 가능한 범위에서 삭제. */
    return requireUser().then(function (user) {
      var info = userMeta(user);
      var email = info.email;
      function ignoreRls(res) {
        if (!res || !res.error) return res;
        if (/policy|permission|RLS|row-level/i.test(res.error.message || '')) return { data: null, error: null };
        throw new Error(res.error.message);
      }
      return Promise.resolve()
        .then(function () {
          return sb().from('comments').delete().eq('author_id', user.id).then(ignoreRls);
        })
        .then(function () {
          if (!email) return null;
          /* 예전에 이메일만으로 저장된 본인 댓글 정리용 (본인 이메일) */
          return sb().from('comments').delete().eq('author_email', email).then(ignoreRls);
        })
        .then(function () {
          return sb().from('posts').delete().eq('author_id', user.id).then(ignoreRls);
        })
        .then(function () {
          if (!email) return null;
          /* 예전에 이메일만으로 저장된 본인 글 정리용 (본인 이메일) */
          return sb().from('posts').delete().eq('author_email', email).then(ignoreRls);
        })
        .then(function () {
          return sb().from('characters').delete().eq('user_id', user.id).then(ignoreRls);
        })
        .then(function () {
          return sb().from('members').delete().eq('email', email).then(function (res) {
            if (res.error && !/policy|permission|RLS|row-level/i.test(res.error.message || '')) {
              throw new Error(res.error.message);
            }
            return res;
          });
        })
        .then(function () {
          clearSession();
          clearCharacterCache();
          try { localStorage.removeItem(DPS_KEY); } catch (eDps) {}
          return { ok: true };
        });
    });
  }

  function profileLoad() {
    return requireUser().then(function (user) {
      var info = userMeta(user);
      return sb().from('members')
        .select('email,name,nickname,grade,joined_at,last_seen,age14')
        .eq('email', info.email)
        .maybeSingle()
        .then(function (res) {
          if (res.error && /grade|column/i.test(res.error.message || '')) {
            return sb().from('members')
              .select('email,name,nickname,joined_at,last_seen,age14')
              .eq('email', info.email)
              .maybeSingle();
          }
          return res;
        })
        .then(function (res) {
          if (res.error) throw new Error(res.error.message);
          var row = res.data || {};
          var email = normalizeEmail(row.email || info.email);
          var grade = MASTER_EMAILS.indexOf(email) >= 0
            ? 'master'
            : normalizeGrade(row.grade);
          rememberGrade(email, grade);
          var rank = getMemberRank({ email: email, grade: grade });
          var nickname = displayNameOf(row, info.name);
          setSession({
            email: email,
            name: nickname,
            id: info.id,
            grade: grade
          });
          return {
            ok: true,
            profile: {
              email: email,
              google_name: row.name || info.name || '',
              nickname: nickname,
              grade: grade,
              grade_label: rank.label,
              grade_title: rank.title || '',
              grade_blurb: rank.blurb || '',
              level_hint: rank.levelHint || '',
              joined_at: row.joined_at || '',
              last_seen: row.last_seen || '',
              age14: !!row.age14
            }
          };
        });
    });
  }

  function call(payload) {
    var action = payload && payload.action;
    if (action === 'join' || action === 'login') {
      return startGoogleAuth(action === 'join' ? 'join' : 'login', {
        age14: !!payload.age14,
        nickname: payload.nickname,
        returnTo: payload.returnTo
      }).then(function () { return { ok: true, redirect: true }; });
    }
    if (action === 'leave') return leave();
    if (action === 'list') return listMembers();
    if (action === 'profile') return profileLoad();
    if (action === 'set_grade') return setMemberGrade(payload);
    if (action === 'remove') return removeMember(payload);
    if (action === 'character_save') return characterSave(payload);
    if (action === 'character_load') return characterLoad();
    if (action === 'character_clear') return characterClear();
    if (action === 'nickname_update') return updateNickname(payload);
    if (action === 'board_list') return boardList(payload.board);
    if (action === 'board_get') return boardGet(payload.id);
    if (action === 'post_view') return postView(payload.id);
    if (action === 'board_create') return boardCreate(payload);
    if (action === 'board_update') return boardUpdate(payload);
    if (action === 'board_retitle') return boardRetitle(payload);
    if (action === 'board_delete') return boardDelete(payload);
    if (action === 'comment_list') return commentList(payload.post_id || payload.id);
    if (action === 'comment_create') return commentCreate(payload);
    if (action === 'comment_update') return commentUpdate(payload);
    if (action === 'comment_delete') return commentDelete(payload);
    return Promise.reject(new Error('알 수 없는 요청입니다.'));
  }

  function callJsonp(params) {
    var action = params && params.action;
    if (action === 'board_list') return boardList(params.board);
    if (action === 'board_get') return boardGet(params.id);
    if (action === 'comment_list') return commentList(params.post_id || params.id);
    return Promise.reject(new Error('지원하지 않는 공개 요청입니다.'));
  }

  function prefetchBoardList(board) {
    return boardList(board).then(function (data) {
      try {
        localStorage.setItem('dg-board-list:' + board, JSON.stringify({
          at: Date.now(),
          posts: data.posts || []
        }));
      } catch (e) {}
      return data;
    });
  }

  function renderGoogle(el, callback, options) {
    var textKey = (options && options.text) || 'signin_with';
    var label = textKey === 'signup_with' ? 'Google 계정으로 가입하기' : 'Google 계정으로 로그인';
    var width = (options && options.width) || 320;
    var returnTo = safeReturnTo(options && options.returnTo);
    el.innerHTML = '';
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = label;
    btn.style.cssText = 'width:' + width + 'px;max-width:100%;height:44px;border:1px solid #dadce0;border-radius:4px;background:#fff;color:#3c4043;font:700 14px/1 "Noto Sans KR",sans-serif;cursor:pointer;';
    btn.addEventListener('click', function () {
      var mode = textKey === 'signup_with' ? 'join' : 'login';
      var extra = { age14: mode === 'join' };
      if (returnTo) extra.returnTo = returnTo;
      if (mode === 'join') {
        var nickRaw = options && typeof options.getNickname === 'function'
          ? options.getNickname()
          : (options && options.nickname);
        var nickOk = validateNickname(nickRaw);
        if (!nickOk.ok) {
          if (callback) callback(null, new Error(nickOk.error));
          else alert(nickOk.error);
          return;
        }
        extra.nickname = nickOk.nick;
      }
      startGoogleAuth(mode, extra).catch(function (err) {
        if (callback) callback(null, err);
        else alert(err.message);
      });
    });
    el.appendChild(btn);
  }

  function isDpsHref(href) {
    if (!href) return false;
    try {
      var u = new URL(href, location.href);
      return /\/dps\/?$/.test(u.pathname);
    } catch (e) {
      return href === '/dps/' || href === '/dps';
    }
  }

  function ensureLoginPrompt() {
    var el = document.getElementById('dg-login-need');
    if (el) return el;
    el = document.createElement('div');
    el.id = 'dg-login-need';
    el.hidden = true;
    el.setAttribute('style', 'position:fixed;inset:0;z-index:99999;display:flex;align-items:center;justify-content:center;padding:24px;background:rgba(0,0,0,.72);');
    el.innerHTML =
      '<div role="dialog" aria-modal="true" style="width:min(420px,100%);padding:26px 22px 22px;border:1px solid rgba(228,195,106,.35);border-radius:14px;background:#16120c;color:#e4c36a;text-align:center;">' +
      '<h2 style="margin:0 0 10px;font:900 22px/1.25 \'Noto Sans KR\',sans-serif;letter-spacing:-.03em;">회원 전용 기능입니다</h2>' +
      '<p style="margin:0 0 18px;color:#cbb994;font:700 14px/1.65 \'Noto Sans KR\',sans-serif;">무기 DPS 측정기는 가입 회원만 이용할 수 있습니다.<br>지금 가입하시면 바로 사용할 수 있어요.</p>' +
      '<div style="display:flex;flex-wrap:wrap;gap:10px;justify-content:center;">' +
      '<a href="/guide/join.html#join" style="display:inline-block;border:2px solid #e4c36a;border-radius:12px;padding:10px 16px;background:rgba(228,195,106,.14);color:#e4c36a;font:900 14px/1 \'Noto Sans KR\',sans-serif;text-decoration:none;">회원가입</a>' +
      '<a href="/guide/join.html#login" style="display:inline-block;border:2px solid #8a7340;border-radius:12px;padding:10px 16px;background:transparent;color:#e8d9a8;font:900 14px/1 \'Noto Sans KR\',sans-serif;text-decoration:none;">로그인</a>' +
      '<a href="#" data-close="1" style="display:inline-block;border:2px solid #8a7340;border-radius:12px;padding:10px 16px;background:transparent;color:#e8d9a8;font:900 14px/1 \'Noto Sans KR\',sans-serif;text-decoration:none;">닫기</a>' +
      '</div></div>';
    el.addEventListener('click', function (e) {
      if (e.target === el || (e.target && e.target.getAttribute('data-close') === '1')) {
        e.preventDefault();
        el.hidden = true;
        el.style.display = 'none';
      }
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        el.hidden = true;
        el.style.display = 'none';
      }
    });
    document.body.appendChild(el);
    return el;
  }

  function showLoginPrompt() {
    var el = ensureLoginPrompt();
    el.hidden = false;
    el.style.display = 'flex';
  }

  function installDpsClickGate() {
    document.addEventListener('click', function (e) {
      var a = e.target && e.target.closest ? e.target.closest('a') : null;
      if (!a) return;
      if (!isDpsHref(a.getAttribute('href') || a.href)) return;
      if (a.id === 'dps-tool-link') return; /* 홈은 전용 팝업 사용 */
      var s = getSession();
      if (s && s.email) return;
      e.preventDefault();
      e.stopPropagation();
      showLoginPrompt();
    }, true);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', installDpsClickGate);
  } else {
    installDpsClickGate();
  }

  function consumeNeedJoinNotice() {
    var msg = '';
    try {
      msg = sessionStorage.getItem('dg-auth-need-join') || '';
      if (msg) sessionStorage.removeItem('dg-auth-need-join');
    } catch (e) {}
    return msg;
  }

  function redirectToJoinSignup(message) {
    try {
      sessionStorage.setItem(
        'dg-auth-need-join',
        message || '가입된 계정이 없습니다. 회원가입을 먼저 해 주세요.'
      );
    } catch (e) {}
    var target = '/guide/join.html#join';
    try {
      if (/\/guide\/join\.html/i.test(location.pathname || '')) {
        location.hash = 'join';
        return;
      }
    } catch (e2) {}
    location.replace(target);
  }

  window.DgMember = {
    connected: connected,
    call: call,
    callJsonp: callJsonp,
    prefetchBoardList: prefetchBoardList,
    renderGoogle: renderGoogle,
    startGoogleAuth: startGoogleAuth,
    finishAuthFromRedirect: finishAuthFromRedirect,
    validateNickname: validateNickname,
    consumeNeedJoinNotice: consumeNeedJoinNotice,
    redirectToJoinSignup: redirectToJoinSignup,
    getSession: getSession,
    setSession: setSession,
    clearSession: clearSession,
    MEMBER_RANKS: MEMBER_RANKS,
    ASSIGNABLE_GRADES: ASSIGNABLE_GRADES,
    getMemberRank: getMemberRank,
    normalizeGrade: normalizeGrade,
    isLabDirector: isLabDirector,
    ensureLinkedSession: ensureLinkedSession,
    waitForAuthSession: waitForAuthSession,
    safeReturnTo: safeReturnTo,
    isPrismGrade: isPrismGrade,
    badgeUrl: badgeUrl,
    createRankBadgeEl: createRankBadgeEl,
    renderNickLabel: renderNickLabel,
    updateRankBadges: updateRankBadges,
    refreshGrades: refreshGrades,
    gradeOfEmail: gradeOfEmail,
    rememberGrade: rememberGrade,
    ensureRankBadgeStyles: ensureRankBadgeStyles,
    syncSessionFromAuth: syncSessionFromAuth,
    hasAuthSession: hasAuthSession,
    startGoogleAuth: startGoogleAuth,
    getKeepLogin: getKeepLogin,
    setKeepLogin: setKeepLogin,
    getIdToken: getIdToken,
    setIdToken: setIdToken,
    clearIdToken: clearIdToken,
    getCharacterCache: getCharacterCache,
    setCharacterCache: setCharacterCache,
    clearCharacterCache: clearCharacterCache,
    readDpsLocal: readDpsLocal,
    writeDpsLocal: writeDpsLocal,
    characterSnapshot: characterSnapshot,
    defaultSheet: defaultSheet,
    dpsFromSheet: dpsFromSheet,
    mapClsForDps: mapClsForDps,
    normalizeCharacterStore: normalizeCharacterStore,
    getClassPayload: getClassPayload,
    putClassPayload: putClassPayload,
    setMainCls: setMainCls,
    getMainCls: getMainCls,
    hasMainCls: hasMainCls,
    activePayload: activePayload,
    mainPayload: mainPayload,
    emptyCharacterStore: emptyCharacterStore,
    sb: function () { return connected() ? sb() : null; }
  };
})();
