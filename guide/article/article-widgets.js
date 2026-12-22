/* 연구일지 정적 글 공용 위젯 로더.
   본문에 아이템·몬스터 칩([data-stack-item], [data-stack-mon])이나 게시판 위젯 자리([data-dg-widget])가
   있을 때만 게시판 공용 로더(board-widgets.js)를 불러와 mount한다.
   board-widgets.js 가 그 안에서 공용 팝업 db-stack.js 를 불러온다. */
(function () {
  function loadWidgets() {
    var root = document.querySelector('.art-body');
    if (!root || !root.querySelector) return;
    if (!root.querySelector('[data-stack-item],[data-stack-mon],[data-dg-widget]')) return;
    if (window.DgBoardWidgets) { window.DgBoardWidgets.mount(root); return; }
    var s = document.createElement('script');
    s.src = '/guide/board-widgets.js?v=11';
    s.onload = function () {
      if (window.DgBoardWidgets) window.DgBoardWidgets.mount(root);
    };
    document.body.appendChild(s);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', loadWidgets);
  else loadWidgets();
})();
