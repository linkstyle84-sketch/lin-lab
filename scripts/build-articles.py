#!/usr/bin/env python3
"""연구일지 13편을 정적 페이지로 만든다.
--preview : /preview/article/ 에 미리보기로 (noindex, 상단 미리보기 띠)
(기본)    : /guide/article/ 에 정식 페이지로
"""
import json, re, sys, html, os, shutil

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(os.path.dirname(ROOT), 'lab-posts.json')  # /workspace/tmp/lab-posts.json
IMGDIR = os.path.join(os.path.dirname(ROOT), 'lab-imgs')
PREVIEW = '--preview' in sys.argv

POSTS = [
    ("7b729460-3fc5-4d86-914a-614c4f5ae748", "targon-swamp-monsters", "타르곤 습지 몬스터 3종 실측 — 경험치·유효타격·추정 AC와 사냥 후기",
     "타르곤 습지의 리자드맨 검사·궁수·마법사 3종을 47레벨 도적으로 잡아 경험치, 처치 유효타격수·Miss, 추정 AC와 밀집도를 실측한 기록입니다."),
    ("abd5c8c2-7ca7-4d54-857e-dcf6b6ca2f31", "dark-elder-sp-lightning", "흑장로 인형 발동 콜라이트닝 — SP에 따른 데미지 상승량 테스트",
     "흑장로 인형이 발동하는 콜라이트닝 데미지가 SP에 따라 달라지는지 SP 0~3 각 300회, 총 1,200회로 실측한 기록입니다."),
    ("a7266403-771c-46b1-b35d-4c23b8b5536e", "ats-monster-exp", "ATS 사냥터 몬스터별 경험치",
     "버려진 땅 일반·심연, 그림자 신전 1층 몬스터를 40레벨에서 잡아 마리당 경험치 획득률과 1업 마릿수를 실측한 표입니다."),
    ("82e8a5d2-9df0-46c5-9347-4a349e63c02f", "level-exp-table", "리니지 클래식 레벨별 경험치 테이블",
     "레벨마다 다음 레벨까지 필요한 경험치와 누적 경험치를 정리한 표입니다. 사냥터 효율 계산의 기준값으로 씁니다."),
    ("0960be46-4376-4911-a047-3744fd016021", "thief-40-hunting-exp", "도적 40레벨 사냥터별 경험치 비교",
     "도적 40레벨로 버땅 일반·심연·그신 1층을 돌며 시간당 경험치를 비교한 실측 기록입니다."),
    ("327e0d03-3145-4832-b619-834e55093484", "thief-doll-simulator", "도적 마법인형 선택 시뮬레이터",
     "빠른 레벨업 목표로 마법인형 조합의 효율을 비교하는 시뮬레이터 사용법과 기준값을 정리했습니다."),
    ("55c51f05-5ba1-48d6-a014-7432a7fa37f8", "thief-level-bonus-stats", "도적 클래스 레벨당 보너스 스탯 및 스탯 유형",
     "도적이 레벨마다 받는 AC·ER·추타·명중·MR 보너스와 스탯 유형별 특징을 표로 정리했습니다."),
    ("bc0aa768-2f5e-49a4-a8ec-12a9a8c46926", "flicker-step-vs-kingbugbear", "플리커 스탭과 킹버그인형, 사냥이 빨라질까",
     "서큐버스 인형과 킹버그베어 인형을 각각 끼고 플리커 스탭을 켠 경우를 비교한 사냥 속도 실측입니다."),
    ("ab84b14d-5f53-4924-a69e-74eaa705a64a", "deception-mp-tick", "도적 이뮨 디셉션 상시 유지에 필요한 엠틱",
     "디셉션을 32초마다 다시 걸어 끊김 없이 유지하려면 엠틱이 얼마나 필요한지 계산한 기록입니다."),
    ("38473b6c-4b4f-4c49-9d39-30ba8ce4d368", "dagger-ranking", "도적 단검 무기순위 7~9강 비교",
     "수정단검·미스릴단검·요정족단검·강철단검을 7~9강으로 비교한 DPS 순위입니다. 40레벨 힘20 기준."),
    ("f0e0d7dc-d36b-4e2d-a935-3aef73aa5f20", "tria-thief-leveling-guide", "시즌2 트리아 신규클래스 도적 육성가이드 (ATS기반)",
     "시즌2 트리아 신규 클래스 도적을 1레벨부터 ATS 사냥으로 육성하는 레벨 구간별 사냥터 루트를 정리한 가이드입니다."),
    ("d843df1f-8998-4ba9-acc8-0403abe79837", "tria-thief-gear-setup", "시즌2 트리아 신규클래스 도적 장비셋팅",
     "시즌2 트리아 신규 클래스 도적의 ATS 사냥 기준 장비 셋팅(무기·방어구·장신구)을 정리한 기록입니다."),
    ("09683242-ccf7-4855-8e8b-6c8a15e66780", "tria-thief-stat-guide", "시즌2 트리아 신규클래스 도적 스탯찍는법 1차",
     "시즌2 트리아 신규 클래스 도적의 출시 전 1차 스탯 배분(힘·위즈)을 정리한 기록입니다."),
]

def slugify_img(body, pid8):
    return body

def load_posts():
    d = json.load(open(SRC, encoding='utf-8'))
    return {p['id']: p for p in d}

# 게시판 renderBody 와 같은 규칙: 본문 텍스트의 유튜브 URL 을 링크 + 임베드로 바꾼다
YT_RE = re.compile(r"https?://(?:www\.)?(?:youtube\.com/(?:watch\?[^\s\"'<>]+|embed/[^\s\"'<>]+|shorts/[^\s\"'<>]+)|youtu\.be/[^\s\"'<>]+)", re.I)
YT_ID_RE = re.compile(r"(?:youtube\.com/(?:watch\?v=|embed/|shorts/)|youtu\.be/)([A-Za-z0-9_-]{6,})")

def yt_block(url):
    safe = html.escape(url, quote=True)
    m = YT_ID_RE.search(url)
    link = '<p class="yt-link"><a href="%s" target="_blank" rel="noopener">%s</a></p>' % (safe, safe)
    if not m:
        return link
    return link + ('<div class="yt-embed"><iframe src="https://www.youtube-nocookie.com/embed/%s'
                   '?rel=0" title="YouTube" allow="accelerometer; autoplay; clipboard-write; '
                   'encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen loading="lazy"></iframe></div>'
                   % m.group(1))

def linkify_youtube(body):
    def repl(m):
        tag, text = m.group(1), m.group(2)
        if tag:
            return tag
        return YT_RE.sub(lambda mm: yt_block(mm.group(0)), text)
    return re.sub(r'(<[^>]+>)|([^<]+)', repl, body, flags=re.S)

def fix_body(body, pid8, base):
    # 게시판 편집기 흔적 정리
    body = body.replace('<p class="editor-gap"></p>', '')
    body = body.replace('<p class="editor-gap"><br></p>', '')
    if pid8 == '38473b6c':
        imgs = sorted(os.listdir(IMGDIR))
        imgs = [f for f in imgs if f.startswith('38473b6c-')]
        it = iter(imgs)
        def repl(m):
            try:
                f = next(it)
            except StopIteration:
                return ''
            return ('<figure class="art-fig"><img src="%simg/%s" alt="%s" loading="lazy"></figure>'
                    % (base, f, '단검 DPS 비교 화면'))
        body = re.sub(r'<figure class="editor-img"[^>]*>\s*<img[^>]*>\s*</figure>', repl, body)
        body = re.sub(r'<p class="editor-gap">\s*<br>\s*</p>', '', body)
    if pid8 == '7b729460':
        # 큰 그림(data-img-i 3·4)은 art-fig로, 표 안의 작은 몬스터 아이콘(0~2)은 인라인 img에 src만 붙인다
        def fig_repl(m):
            return ('<figure class="art-fig"><img src="%simg/7b729460-%s.jpg" alt="%s" loading="lazy"></figure>'
                    % (base, m.group(1), m.group(2)))
        body = re.sub(r'<figure class="editor-img"[^>]*data-img-i="(\d+)"[^>]*>\s*<img[^>]*alt="([^"]*)"[^>]*>\s*</figure>', fig_repl, body)
        def inline_repl(m):
            tag = m.group(0)
            if ' src=' in tag:
                return tag
            return tag[:-1] + ' src="%simg/7b729460-%s.png">' % (base, m.group(1))
        body = re.sub(r'<img[^>]*data-img-i="(\d+)"[^>]*>', inline_repl, body)
    body = re.sub(r'src="(?:/guide/)?dolls/', 'src="/guide/dolls/', body)
    if pid8 in ('f0e0d7dc', 'd843df1f', '09683242'):
        # 에디터에서 복사한 어두운 배경색은 게시판 배경과 같은 색이라 안 보이지만 정적 페이지에서는 검은 띄가 된다
        body = body.replace(' background-color: rgb(12, 10, 8);', '')
        body = body.replace('background-color: rgb(12, 10, 8);', '')
        body = body.replace(' style=""', '')
    body = linkify_youtube(body)
    if 'dg-report' not in body:
        body = '<div class="dg-report">' + body + '</div>'
    return body

HEAD = """<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{title} | 도건 린클 연구소</title>
<meta name="description" content="{desc}">
{robots}<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Noto+Sans+KR:wght@400;700;800;900&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/guide/speed.css">
<link rel="stylesheet" href="/guide/topnav.css?v=1">
<link rel="stylesheet" href="/guide/board-widgets.css?v=1">
<link rel="stylesheet" href="{base}article.css?v=1">
</head>
<body class="lab-article">{preview_bar}
<div class="wrap">
<nav class="site-topnav" aria-label="바로가기">
<a href="/">홈</a><span class="sep">·</span>
<a href="/guide/items-weapon.html">아이템DB</a><span class="sep">·</span>
<a href="/guide/monsters.html">몬스터DB</a><span class="sep">·</span>
<a href="/guide/craft.html">제작DB</a><span class="sep">·</span>
<a href="/guide/spells.html">마법DB</a><span class="sep">·</span>
<a href="/guide/dolls.html">마법인형</a><span class="sep">·</span>
<a href="/dps/">무기DPS측정기</a><span class="sep">·</span>
<a href="{list}">연구일지 목록</a>
</nav>
<article class="art-frame">
<p class="art-kicker"><a href="{list}">도건 연구일지</a></p>
<h1>{title_plain}</h1>
<p class="art-meta"><span>작성: 도건 소장 · 도건 린클 연구소</span><span>{date}</span></p>
<div class="art-body">
{body}
</div>
</article>
<nav class="art-pager">
{prev}
{next}
</nav>
<p class="legal"><a href="/guide/privacy.html">개인정보처리방침</a> · <a href="/guide/terms.html">이용약관</a> · <a href="/">도건 린클 연구소 홈</a></p>
</div>
<script src="/guide/article/article-widgets.js?v=1" defer></script>
</body>
</html>
"""

PREVIEW_BAR = """
<div class="pv-bar">미리보기 — 아직 사이트에 반영하지 않았습니다. 확인 뒤에 홈·목록에 연결합니다.</div>"""

ARTICLE_CSS = """/* 연구일지 정적 페이지 전용 */
body.lab-article {
  background: radial-gradient(900px 380px at 50% -60px,#3a2410 0%,transparent 62%), #0c0a08;
  color: #f6edd6;
  font-family: "Noto Sans KR", sans-serif;
}
.lab-article .wrap { width: min(920px, calc(100% - 28px)); margin: 0 auto; padding: 26px 0 70px; }
.pv-bar {
  margin: 0 0 14px; padding: 10px 14px;
  border: 1px solid rgba(228,195,106,.5); border-radius: 10px;
  background: rgba(228,195,106,.14); color: #e4c36a;
  font-size: 13px; font-weight: 900; text-align: center;
}
.art-frame {
  position: relative;
  padding: 26px 26px 30px;
  border: 26px solid transparent;
  border-image-source: url("/guide/board-ui/frame-e.png");
  border-image-slice: 68 fill;
  border-image-width: 26px;
  border-image-repeat: stretch;
  background-color: #1a1410;
  box-shadow: 0 16px 40px rgba(0,0,0,.55);
}
.art-kicker { margin: 0 0 8px; }
.art-kicker a { color: #cbb994; font-size: 12.5px; font-weight: 900; letter-spacing: .02em; text-decoration: none; }
.art-kicker a:hover { color: #e4c36a; }
.art-frame h1 {
  margin: 0 0 12px; color: #e4c36a; font-size: 26px; font-weight: 900;
  line-height: 1.38; letter-spacing: -.02em; text-shadow: 0 2px 0 rgba(0,0,0,.55);
  word-break: keep-all;
}
.art-meta {
  display: flex; flex-wrap: wrap; gap: 6px 14px;
  margin: 0 0 18px; padding: 0 0 16px;
  border-bottom: 1px solid rgba(228,195,106,.25);
  color: #cbb994; font-size: 12.5px; font-weight: 700;
}
.art-body { color: #f0e8d4; font-size: 15.5px; line-height: 1.85; word-break: keep-all; }
.art-body p { margin: 0 0 14px; }
.art-body > p:first-child, .art-body .dg-report > p:first-child { margin-top: 0; }
.art-body h3 {
  margin: 26px 0 10px; padding: 0 0 8px;
  border-bottom: 1px solid rgba(228,195,106,.22);
  color: #e4c36a; font-size: 18px; font-weight: 900; letter-spacing: -.01em;
}
.art-body h4 { margin: 20px 0 8px; color: #f0d2a8; font-size: 16px; font-weight: 900; }
.art-body ul, .art-body ol { margin: 6px 0 14px; padding-left: 20px; }
.art-body li { margin: 5px 0; }
.art-body b, .art-body strong { color: #fff3d0; font-weight: 900; }
.art-body a { color: #e4c36a; font-weight: 800; text-decoration: underline; }
.art-body table { width: 100%; border-collapse: collapse; margin: 10px 0 18px; font-size: 14.5px; }
.art-body th, .art-body td { border: 1px solid rgba(228,195,106,.28); padding: 7px 10px; text-align: left; }
.art-body th { background: rgba(228,195,106,.14); color: #e4c36a; font-weight: 900; }
.art-body tr:nth-child(even) td { background: rgba(255,255,255,.03); }
.art-body blockquote { margin: 14px 0; padding: 10px 14px; border-left: 3px solid rgba(228,195,106,.5); background: rgba(0,0,0,.25); color: #e8ddc6; }
.art-fig { margin: 16px 0 20px; }
.art-fig img { display: block; width: 100%; height: auto; border: 1px solid rgba(228,195,106,.28); border-radius: 8px; background: #000; }
.art-body ul.art-list { list-style: none; margin: 18px 0 0; padding: 0; display: grid; gap: 9px; }
.art-body ul.art-list li { margin: 0; }
.art-body ul.art-list a {
  display: block; padding: 12px 14px;
  border: 1px solid rgba(228,195,106,.18); border-left: 3px solid rgba(228,195,106,.5);
  border-radius: 8px; background: rgba(0,0,0,.3); text-decoration: none;
}
.art-body ul.art-list a:hover { border-color: rgba(228,195,106,.55); background: rgba(228,195,106,.08); }
.art-body ul.art-list .t { display: block; color: #f6edd6; font-size: 15px; font-weight: 900; line-height: 1.5; }
.art-body ul.art-list .m { display: block; margin: 3px 0 4px; color: #e4c36a; font-size: 12px; font-weight: 800; }
.art-body ul.art-list .d { display: block; color: #cbb994; font-size: 12.5px; font-weight: 600; line-height: 1.6; }
.art-pager { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin: 18px 0 0; }
.art-pager a {
  display: block; padding: 12px 14px; border: 1px solid rgba(228,195,106,.22);
  border-radius: 10px; background: rgba(228,195,106,.06);
  color: #f0d2a8; font-size: 13.5px; font-weight: 800; text-decoration: none; line-height: 1.5;
}
.art-pager a:hover { border-color: rgba(228,195,106,.6); background: rgba(228,195,106,.12); }
.art-pager .lbl { display: block; color: #cbb994; font-size: 11.5px; font-weight: 900; margin-bottom: 4px; }
.art-pager .next { text-align: right; }
.legal { margin: 22px 0 0; color: #cbb994; font-size: 12.5px; font-weight: 700; text-align: center; }
.legal a { color: #e4c36a; text-decoration: none; }
.art-body .yt-link { margin: 8px 0 6px; word-break: break-all; }
.art-body .yt-link a { color: #e4c36a; font-weight: 800; text-decoration: underline; }
.art-body .yt-embed {
  margin: 0 0 14px; border-radius: 12px; overflow: hidden;
  border: 1px solid rgba(228, 195, 106, 0.28); background: #000; aspect-ratio: 16 / 9;
}
.art-body .yt-embed iframe { display: block; width: 100%; height: 100%; border: 0; }
@media (max-width: 620px) {
  .art-frame { padding: 18px 16px 22px; border-width: 16px; border-image-width: 16px; }
  .art-frame h1 { font-size: 21px; }
  .art-body { font-size: 15px; }
  .art-body table { font-size: 13px; }
  .art-pager { grid-template-columns: 1fr; }
}
"""

INDEX_HEAD = """<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>도건 연구일지 목록 | 도건 린클 연구소</title>
<meta name="description" content="도건 린클 연구소가 직접 재고 돌려 본 기록을 모았습니다. 경험치 표, 사냥터별 효율, 마법인형과 이뮨 조합.">
{robots}<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Noto+Sans+KR:wght@400;700;800;900&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/guide/speed.css">
<link rel="stylesheet" href="/guide/topnav.css?v=1">
<link rel="stylesheet" href="{base}article.css?v=1">
</head>
<body class="lab-article">{preview_bar}
<div class="wrap">
<nav class="site-topnav" aria-label="바로가기">
<a href="/">홈</a><span class="sep">·</span>
<a href="/guide/items-weapon.html">아이템DB</a><span class="sep">·</span>
<a href="/guide/monsters.html">몬스터DB</a><span class="sep">·</span>
<a href="/guide/craft.html">제작DB</a><span class="sep">·</span>
<a href="/guide/spells.html">마법DB</a><span class="sep">·</span>
<a href="/guide/dolls.html">마법인형</a><span class="sep">·</span>
<a href="/dps/">무기DPS측정기</a>
</nav>
<article class="art-frame">
<p class="art-kicker">도건 린클 연구소</p>
<h1>도건 연구일지</h1>
<p class="art-meta"><span>직접 재고 직접 돌려 본 기록</span><span>{count}편</span></p>
<div class="art-body">
<p>리니지 클래식에서 숫자로 확인해야 하는 것들을 실측으로 정리합니다. 경험치 표, 사냥터별 효율, 마법인형과 이뮨 조합처럼 표와 계산이 필요한 주제이고, 실험 요청은 게시판으로 받아 결과를 다시 글로 올립니다.</p>
<ul class="art-list">
{items}
</ul>
</div>
</article>
<p class="legal"><a href="/guide/privacy.html">개인정보처리방침</a> · <a href="/guide/terms.html">이용약관</a> · <a href="/">도건 린클 연구소 홈</a></p>
</div>
</body>
</html>
"""

def main():
    posts = load_posts()
    base = '/preview/article/' if PREVIEW else '/guide/article/'
    list_url = ('/preview/articles.html' if PREVIEW else '/guide/article/')
    outdir = os.path.join(ROOT, 'preview', 'article') if PREVIEW else os.path.join(ROOT, 'guide', 'article')
    os.makedirs(outdir, exist_ok=True)
    robots = '<meta name="robots" content="noindex,nofollow">\n' if PREVIEW else ''
    pbar = PREVIEW_BAR if PREVIEW else ''

    # CSS
    open(os.path.join(outdir, 'article.css'), 'w', encoding='utf-8').write(ARTICLE_CSS)
    # 이미지
    imgout = os.path.join(outdir, 'img'); os.makedirs(imgout, exist_ok=True)
    for f in os.listdir(IMGDIR):
        shutil.copy(os.path.join(IMGDIR, f), os.path.join(imgout, f))

    index_items = []
    for i, (pid, slug, plain, desc) in enumerate(POSTS):
        p = posts[pid]
        body = fix_body(p['body'], pid[:8], base)
        date = p['created_at'][:10].replace('-', '.')
        prev_l = next_l = ''
        if i > 0:
            _, pslug, pplain, _ = POSTS[i-1]
            prev_l = '<a class="prev" href="%s%s.html"><span class="lbl">이전 글</span>%s</a>' % (base, pslug, html.escape(pplain))
        if i < len(POSTS)-1:
            _, nslug, nplain, _ = POSTS[i+1]
            next_l = '<a class="next" href="%s%s.html"><span class="lbl">다음 글</span>%s</a>' % (base, nslug, html.escape(nplain))
        out = HEAD.format(
            title=html.escape(plain), title_plain=html.escape(plain), desc=html.escape(desc),
            robots=robots, preview_bar=pbar, base=base, list=list_url,
            date=date, body=body, prev=prev_l, next=next_l)
        open(os.path.join(outdir, slug + '.html'), 'w', encoding='utf-8').write(out)
        index_items.append('<li><a href="%s%s.html"><span class="t">%s</span><span class="m">%s</span><span class="d">%s</span></a></li>'
                           % (base, slug, html.escape(plain), date, html.escape(desc)))

    index_html = INDEX_HEAD.format(robots=robots, preview_bar=pbar, base=base, count=len(POSTS),
                                   items='\n'.join(index_items))
    if PREVIEW:
        open(os.path.join(ROOT, 'preview', 'articles.html'), 'w', encoding='utf-8').write(index_html)
    else:
        open(os.path.join(outdir, 'index.html'), 'w', encoding='utf-8').write(index_html)
    print('built', len(POSTS), 'articles ->', outdir)

if __name__ == '__main__':
    main()
