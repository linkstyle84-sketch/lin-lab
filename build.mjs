import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { loadDb } from './data.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/*
 * 게시판 정적 캐시 가드
 * guide/board-data 아래 JSON은 그대로 공개 페이지에 배포되므로 회원 이메일이 남아 있으면 빌드를 실패시킨다.
 * 정리 방법: node scripts/sanitize-board-cache.mjs (이메일 → author_id/author_grade 변환)
 */
function assertBoardCacheHasNoEmail() {
  const dir = path.join(__dirname, 'guide', 'board-data');
  const problems = [];
  if (fs.existsSync(dir)) {
    const stack = [dir];
    while (stack.length) {
      const cur = stack.pop();
      for (const entry of fs.readdirSync(cur, { withFileTypes: true })) {
        const full = path.join(cur, entry.name);
        if (entry.isDirectory()) {
          stack.push(full);
          continue;
        }
        if (!entry.name.endsWith('.json')) continue;
        const text = fs.readFileSync(full, 'utf8');
        const rel = path.relative(__dirname, full);
        if (/"author_email"\s*:/.test(text)) problems.push(rel + ' → author_email 필드');
        else if (/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/.test(text)) problems.push(rel + ' → 이메일 형태 값');
      }
    }
  }
  if (problems.length) {
    console.error('[build] 게시판 캐시에 회원 이메일이 남아 있어 빌드를 중단합니다.');
    for (const p of problems) console.error('  - ' + p);
    console.error('  정리: node scripts/sanitize-board-cache.mjs 를 실행한 뒤 다시 빌드하세요.');
    process.exit(1);
  }
}

assertBoardCacheHasNoEmail();

function stripExport(source) {
  return source.replace(/^export /gm, '');
}

function loadSkillFiles(ext, folder = 'skills') {
  const dir = path.join(__dirname, 'images', folder);
  const out = {};
  if (!fs.existsSync(dir)) return out;
  for (const file of fs.readdirSync(dir)) {
    if (!file.endsWith(ext)) continue;
    const id = file.slice(0, -ext.length);
    const full = path.join(dir, file);
    if (ext === '.svg') out[id] = fs.readFileSync(full, 'utf8').replace(/\s+/g, ' ').trim();
    else out[id] = `data:image/png;base64,${fs.readFileSync(full).toString('base64')}`;
  }
  return out;
}

function dataUri(file) {
  const ext = path.extname(file).slice(1).replace('jpg', 'jpeg');
  return `data:image/${ext};base64,${fs.readFileSync(file).toString('base64')}`;
}

const db = loadDb();
const skillSvg = JSON.stringify(loadSkillFiles('.svg'));
const skillImg = JSON.stringify(loadSkillFiles('.png'));
const arrowImg = JSON.stringify(loadSkillFiles('.png', 'arrows'));
const weaponImg = JSON.stringify(loadSkillFiles('.png', 'weapons'));
const transformImg = JSON.stringify(loadSkillFiles('.png', 'transforms'));
const DPS_VERSION = '4.44';
const DPS_UPDATED = '2026년 11월 29일 01:40';
const knightCrest = dataUri(path.join(__dirname, 'images', 'class', 'knight.png'));
const elfCrest = dataUri(path.join(__dirname, 'images', 'class', 'elf.png'));
const frameDir = path.join(__dirname, 'images', 'frame');
const frameTl = dataUri(path.join(frameDir, 'tl.png'));
const frameTr = dataUri(path.join(frameDir, 'tr.png'));
const frameBl = dataUri(path.join(frameDir, 'bl.png'));
const frameBr = dataUri(path.join(frameDir, 'br.png'));
const edgeTop = dataUri(path.join(frameDir, 'edge-top.png'));
const edgeBottom = dataUri(path.join(frameDir, 'edge-bottom.png'));
const edgeLeft = dataUri(path.join(frameDir, 'edge-left.png'));
const edgeRight = dataUri(path.join(frameDir, 'edge-right.png'));
const data = JSON.stringify(db).replace(/</g, '\\u003c');
const engine = stripExport(fs.readFileSync(path.join(__dirname, 'engine.mjs'), 'utf8'));
const app = fs.readFileSync(path.join(__dirname, 'app.js'), 'utf8');
const css = fs.readFileSync(path.join(__dirname, 'app.css'), 'utf8')
  .replaceAll('__EDGE_TOP__', edgeTop)
  .replaceAll('__EDGE_BOTTOM__', edgeBottom)
  .replaceAll('__EDGE_LEFT__', edgeLeft)
  .replaceAll('__EDGE_RIGHT__', edgeRight);

const html = `<!DOCTYPE html>
<html lang="ko">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex, nofollow">
  <link rel="canonical" href="https://dggamelab.com/">
  <title>무기 DPS 측정기 · 도건 린클 연구소</title>
  <style>
${css}
  </style>
  <script async src="https://www.googletagmanager.com/gtag/js?id=G-C2YBLE85KC"></script>
  <script>
    window.dataLayer = window.dataLayer || [];
    function gtag(){dataLayer.push(arguments);}
    gtag('js', new Date());
    gtag('config', 'G-C2YBLE85KC');
  </script>
</head>
<body class="dps-locked">
  <div class="stage">
  <div class="window">
  <div class="frame-edge top"></div>
  <div class="frame-edge bottom"></div>
  <div class="frame-edge left"></div>
  <div class="frame-edge right"></div>
  <img class="frame-corner tl" alt="" src="${frameTl}">
  <img class="frame-corner tr" alt="" src="${frameTr}">
  <img class="frame-corner bl" alt="" src="${frameBl}">
  <img class="frame-corner br" alt="" src="${frameBr}">
  <nav class="site-topnav" aria-label="바로가기">
    <a href="/">홈</a><span class="sep">·</span>
    <a href="/guide/items-weapon.html">아이템DB</a><span class="sep">·</span>
    <a href="/guide/monsters.html">몬스터DB</a><span class="sep">·</span>
    <a href="/guide/craft.html">제작DB</a><span class="sep">·</span>
    <a href="/guide/spells.html">마법DB</a><span class="sep">·</span>
    <a href="/guide/dolls.html">마법인형</a><span class="sep">·</span>
    <a href="/dps/">무기DPS측정기</a>
  </nav>
  <header class="top">
    <a class="home-btn" href="/" aria-label="홈"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 3.1 2.8 11h2.1v8.4c0 .8.7 1.5 1.5 1.5h4.1v-5.2h3v5.2h4.1c.8 0 1.5-.7 1.5-1.5V11h2.1L12 3.1Z"/></svg></a>
    <div class="brand">
      <h1>리니지 클래식 DPS 측정기</h1>
      <div class="credit-row">
        <p>제작: <a class="channel" href="https://www.youtube.com/user/linkstyle84" target="_blank" rel="noopener">도건유튜브</a></p>
        <p class="site-legal"><a href="/guide/privacy.html">개인정보처리방침</a> · <a href="/guide/terms.html">이용약관</a></p>
      </div>
    </div>
    <div class="top-right">
      <p class="ver-stamp" title="배포 버전">v${DPS_VERSION} · ${DPS_UPDATED}</p>
      <div class="top-actions">
        <button type="button" class="ghost" id="openSetup">처음 설정 하기</button>
        <button type="button" class="ghost" id="openCompare">무기비교</button>
        <button type="button" class="ghost" id="saveCharacter">내 캐릭터 저장</button>
        <button type="button" class="ghost" id="openCharacter">내 캐릭터</button>
        <button type="button" class="ghost" id="resetList">목록 초기화</button>
      </div>
    </div>
  </header>
  <div class="layout">
    <aside class="panel left">
      <div class="load-char-row">
        <button type="button" class="ghost" id="loadMyCharacter">내 캐릭터 불러오기</button>
      </div>
      <div class="tabs">
        <button type="button" id="btnKnight"><img class="crest" alt="" src="${knightCrest}">기사</button>
        <button type="button" id="btnElf"><img class="crest" alt="" src="${elfCrest}">요정</button>
      </div>
      <section class="block">
        <div class="block-head">
          <h2>타격자</h2>
          <div class="summary" id="baseSummary"></div>
        </div>
        <div class="atk-grid">
          <label class="field-name" for="level"><span class="emo" aria-hidden="true">⭐</span>레벨</label>
          <input id="level" type="number" min="1" max="99" step="1">
          <p class="atk-bonus" id="levelBonus">렙추타 +0 렙명중 +0</p>
          <label class="field-name" for="stat"><span class="emo" id="statEmoji" aria-hidden="true">💪</span><span id="statLabel">STR</span></label>
          <input id="stat" type="number" min="1" max="50" step="1">
          <div class="stat-side">
            <p class="atk-bonus" id="statBonus">힘추타 +0 힘명중 +0</p>
            <button type="button" id="statToggle" class="stat-toggle" hidden aria-label="힘과 덱스 전환">🔄</button>
          </div>
          <label class="field-name atk-extra" for="extraDmg">추가 추타</label>
          <input class="atk-extra" id="extraDmg" type="number" step="1" placeholder="추타">
          <span class="atk-extra"></span>
        </div>
      </section>
      <section class="block">
        <div class="block-head">
          <h2>버프</h2>
          <div class="summary" id="atkSummary"></div>
        </div>
        <button type="button" class="ghost buff-pick-btn" id="openBuffPick">버프 선택</button>
        <div id="buffSelectedIcons" class="buff-selected-icons" aria-label="선택된 버프"></div>
        <div id="buffs" hidden></div>
        <div class="elf-only" id="arrows"></div>
      </section>
      <section class="block">
        <h2>피격자</h2>
        <div class="vic-row">
          <label class="field inline"><span class="field-name"><span class="emo" aria-hidden="true">🛡️</span>AC</span><input id="ac" type="number" step="1"></label>
          <label class="field inline"><span class="field-name"><span class="emo" aria-hidden="true">💨</span>ER</span><input id="er" type="number" step="1"></label>
          <label class="field inline"><span class="field-name"><span class="emo" aria-hidden="true">🧱</span>리덕션</span><input id="extraDr" type="number" step="1"></label>
        </div>
      </section>
    </aside>
    <main>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>순위</th>
              <th class="left">강화</th>
              <th class="left grow">무기</th>
              <th class="left grow">변신</th>
              <th class="stat-band" colspan="6"><div class="stat-grid"><span>공속</span><span>명중률</span><button type="button" data-sort="dpsSmall" data-label="작몹">작몹</button><button type="button" data-sort="dpsLarge" data-label="큰몹">큰몹</button><button type="button" data-sort="dpsUndeadSmall" data-label="언데드S">언데드S</button><button type="button" data-sort="dpsUndeadLarge" data-label="언데드L">언데드L</button></div></th>
              <th id="sortClearHead"></th>
              <th></th>
            </tr>
          </thead>
          <tbody id="weaponBody"></tbody>
        </table>
      </div>
    </main>
  </div>
  </div>
  </div>
  <div class="modal" id="modal" hidden>
    <div class="modal-back" data-close="1"></div>
    <div class="modal-card" role="dialog" aria-modal="true" aria-labelledby="modalTitle">
      <div class="modal-tools">
        <h2 id="modalTitle"></h2>
        <button type="button" class="modal-x" data-close="1" aria-label="닫기">×</button>
      </div>
      <div id="modalBody"></div>
    </div>
  </div>
  <div class="member-gate" id="memberGate">
    <div class="member-gate-card" role="dialog" aria-modal="true" aria-labelledby="memberGateTitle">
      <h2 id="memberGateTitle">회원 전용 기능입니다</h2>
      <p>무기 DPS 측정기는 가입 회원만 이용할 수 있습니다.<br>지금 가입하시면 바로 사용할 수 있어요.</p>
      <div class="member-gate-actions">
        <a href="/guide/join.html#join">회원가입</a>
        <a class="secondary" href="/guide/join.html#login">로그인</a>
        <a class="secondary" href="/">홈으로</a>
      </div>
    </div>
  </div>
  <div class="modal" id="setup" hidden>
    <div class="modal-back" data-setup-close="1"></div>
    <div class="modal-card setup-card" role="dialog" aria-modal="true" aria-labelledby="setupLead">
      <div class="modal-tools">
        <div class="setup-heading">
          <h2 id="setupLead">처음 설정</h2>
          <p id="setupCount">1 / 8</p>
        </div>
        <button type="button" class="modal-x" data-setup-close="1" aria-label="닫기">×</button>
      </div>
      <div class="setup-progress" id="setupDots"></div>
      <div id="setupBody"></div>
      <div class="setup-nav">
        <button type="button" class="ghost" id="setupPrev">이전</button>
        <button type="button" class="ghost" id="setupNext">다음</button>
      </div>
    </div>
  </div>
  <div class="modal" id="buffModal" hidden>
    <div class="modal-back" data-buff-close="1"></div>
    <div class="modal-card buff-pick-card" role="dialog" aria-modal="true" aria-labelledby="buffModalTitle">
      <div class="modal-tools">
        <h2 id="buffModalTitle">버프 선택</h2>
        <button type="button" class="modal-x" data-buff-close="1" aria-label="닫기">×</button>
      </div>
      <div id="buffPickList" class="buff-pick-grid"></div>
      <div class="setup-nav">
        <button type="button" class="ghost" id="buffModalOk">확인</button>
      </div>
    </div>
  </div>
  <script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"></script>
  <script src="/guide/member-config.js"></script>
  <script src="/guide/member.js"></script>
  <script>
const DB = ${data};
const SKILL_SVG = ${skillSvg};
const SKILL_IMG = ${skillImg};
const ARROW_IMG = ${arrowImg};
const WEAPON_IMG = ${weaponImg};
const TRANSFORM_IMG = ${transformImg};
const GUIDE_WEAPON = ${JSON.stringify(dataUri(path.join(__dirname, 'images', 'guide', 'weapon.png')))};
const GUIDE_DIRECT = ${JSON.stringify(dataUri(path.join(__dirname, 'images', 'guide', 'direct.png')))};
${engine}
${app}
  </script>
  <script src="/count.js"></script>
  <script>LinCount.hit('tool', false);</script>
</body>
</html>
`;

const dpsDir = path.join(__dirname, 'dps');
fs.mkdirSync(dpsDir, { recursive: true });
const out = path.join(dpsDir, 'index.html');
fs.writeFileSync(out, html, 'utf8');
const kb = Math.round(fs.statSync(out).size / 1024);
console.log(`wrote ${out} (${kb} KB)`);
