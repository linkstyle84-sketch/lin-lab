/* 게시글 본문의 <div data-dg-widget="이름"> 자리에 인터랙티브 위젯을 붙인다.
   본문은 sanitizeHtml에서 script가 제거되므로 위젯 로직은 이 파일에만 둔다. */
(function () {
  var widgets = {};
  var savedState = {};

  function mount(container) {
    if (!container || !container.querySelectorAll) return;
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
    main: { lo: 1, hi: 4, plus: 9, vlo: 1, vhi: 19 },
    sub: { lo: 1, hi: 4, plus: 7, vlo: 1, vhi: 17 },
    hit: 0.95,
    dagger: 0.18,
    fixKingbug: 26,
    fixSuccubus: 24,
    moveRatio: 4.58 / 5.24,
    cellsPerSec: 15 / 5.24,
    defaults: { move: 5.0, hp: 330, aps: 2.88, reduction: 0 },
    presets: [
      { label: '제자리 말뚝딜', move: 0 },
      { label: '손익분기점', move: 1.01 },
      { label: '밀집 사냥터', move: 2.0 },
      { label: '버땅 일반', move: 5.0 },
      { label: '광활한 필드', move: 8.0 }
    ]
  };

  function weaponDist(w, fix, reduction) {
    var dist = [];
    var n = (w.hi - w.lo + 1) * (w.vhi - w.vlo + 1);
    for (var a = w.lo; a <= w.hi; a++) {
      for (var b = w.vlo; b <= w.vhi; b++) {
        var v = Math.max(1, a + w.plus + b + fix - reduction);
        dist[v] = (dist[v] || 0) + 1 / n;
      }
    }
    return dist;
  }

  /* 한 번 휘두를 때: 주무기는 명중 시 대미지, 듀얼대거는 주무기 명중과 무관하게 18% 발동 후 다시 명중 판정 */
  function swingDist(main, sub, hit, dagger) {
    var pMain = hit;
    var pSub = dagger * hit;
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

  function scenario(fix, move, spec, flicker) {
    var dist = swingDist(
      weaponDist(DK.main, fix, spec.reduction),
      weaponDist(DK.sub, fix, spec.reduction),
      DK.hit,
      DK.dagger
    );
    var expDmg = meanOf(dist);
    var swings = expectedSwings(dist, spec.hp);
    var combat = swings / spec.aps;
    var recast = flicker ? (combat + move) * (recastFactor(spec.aps) - 1) : 0;
    var cycle = combat + move + recast;
    return {
      fix: fix,
      expDmg: expDmg,
      dps: expDmg * spec.aps,
      swings: swings,
      combat: combat,
      move: move,
      recast: recast,
      cycle: cycle,
      perHour: cycle > 0 ? 3600 / cycle : 0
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
    '</div>' +
    '<details class="dg-sim-adv">' +
      '<summary>세부 전투 스펙 조정</summary>' +
      '<div class="dg-sim-adv-grid">' +
        '<label>몬스터 HP<input type="number" class="js-hp" min="1" max="10000" step="1" inputmode="numeric"></label>' +
        '<label>초당 타수<input type="number" class="js-aps" min="0.1" max="10" step="0.01" inputmode="decimal"></label>' +
        '<label>몬스터 리덕션<input type="number" class="js-red" min="0" max="100" step="1" inputmode="numeric"></label>' +
      '</div>' +
      '<button type="button" class="dg-sim-reset js-reset">기본값으로</button>' +
    '</details>' +
    '<div class="dg-sim-cards">' +
      '<section class="dg-sim-card js-card-a">' +
        '<div class="dg-sim-card-head"><span class="dg-sim-no">1</span><div><b>촐+용 + 킹버그베어</b><small>추타 +2 · 플리커 없음</small></div><span class="dg-sim-badge js-badge-a"></span></div>' +
        '<dl class="js-stats-a"></dl>' +
      '</section>' +
      '<section class="dg-sim-card js-card-b">' +
        '<div class="dg-sim-card-head"><span class="dg-sim-no">2</span><div><b>촐+용+플 + 서큐버스</b><small>이속 +14.4% · 플리커 상시</small></div><span class="dg-sim-badge js-badge-b"></span></div>' +
        '<dl class="js-stats-b"></dl>' +
      '</section>' +
    '</div>' +
    '<p class="dg-sim-verdict js-verdict"></p>' +
    '<p class="dg-sim-foot js-foot"></p>';

  widgets['dk-flicker-sim'] = function (root, state) {
    if (state.move == null) {
      state.move = DK.defaults.move;
      state.hp = DK.defaults.hp;
      state.aps = DK.defaults.aps;
      state.reduction = DK.defaults.reduction;
    }

    var box = document.createElement('div');
    box.className = 'dg-sim';
    box.innerHTML = SIM_HTML;
    root.appendChild(box);

    function $(cls) { return box.querySelector('.' + cls); }
    var moveInput = $('js-move');
    var hpInput = $('js-hp');
    var apsInput = $('js-aps');
    var redInput = $('js-red');
    var presetBox = $('js-presets');
    var presetButtons = [];

    DK.presets.forEach(function (preset) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'dg-sim-preset';
      btn.innerHTML = '<b></b><small></small>';
      btn.querySelector('b').textContent = preset.label;
      btn.querySelector('small').textContent =
        fmt(preset.move, Math.round(preset.move * 10) === preset.move * 10 ? 1 : 2) + '초 · ' +
        fmt(preset.move * DK.cellsPerSec, 1) + '칸';
      btn.addEventListener('click', function () {
        state.move = preset.move;
        moveInput.value = String(preset.move);
        render();
      });
      presetBox.appendChild(btn);
      presetButtons.push({ el: btn, move: preset.move });
    });

    moveInput.value = String(state.move);
    hpInput.value = String(state.hp);
    apsInput.value = String(state.aps);
    redInput.value = String(state.reduction);

    moveInput.addEventListener('input', function () {
      state.move = clampNum(moveInput.value, 0, 15, DK.defaults.move);
      render();
    });
    function bindSpec(input, key, min, max, integer) {
      input.addEventListener('input', function () {
        if (input.value === '') return;
        var v = clampNum(input.value, min, max, DK.defaults[key]);
        state[key] = integer ? Math.round(v) : v;
        render();
      });
      input.addEventListener('change', function () {
        input.value = String(state[key]);
      });
    }
    bindSpec(hpInput, 'hp', 1, 10000, true);
    bindSpec(apsInput, 'aps', 0.1, 10, false);
    bindSpec(redInput, 'reduction', 0, 100, true);

    $('js-reset').addEventListener('click', function () {
      state.hp = DK.defaults.hp;
      state.aps = DK.defaults.aps;
      state.reduction = DK.defaults.reduction;
      hpInput.value = String(state.hp);
      apsInput.value = String(state.aps);
      redInput.value = String(state.reduction);
      render();
    });

    function paintStats(dl, r) {
      var rows = [
        ['고정 추타', '+' + r.fix],
        ['타당 기대 대미지', fmt(r.expDmg, 2)],
        ['DPS', fmt(r.dps, 2)],
        ['평균 처치 타수', fmt(r.swings, 2) + '타'],
        ['전투 시간', fmt(r.combat, 2) + '초'],
        ['이동 시간', fmt(r.move, 2) + '초']
      ];
      if (r.recast > 0) rows.push(['플리커 재시전', fmt(r.recast, 2) + '초']);
      rows.push(['1마리 사이클', fmt(r.cycle, 2) + '초']);
      var html = rows.map(function (row) {
        return '<div><dt>' + row[0] + '</dt><dd>' + row[1] + '</dd></div>';
      }).join('');
      html += '<div class="dg-sim-kph"><dt>시간당 처치</dt><dd><b>' + fmt(r.perHour, 1) + '</b>마리</dd></div>';
      dl.innerHTML = html;
    }

    function paintBadge(badge, card, mine, other) {
      var diff = mine.perHour - other.perHour;
      card.classList.remove('is-win', 'is-lose');
      badge.classList.remove('is-win', 'is-lose', 'is-tie');
      if (Math.abs(diff) < 0.05) {
        badge.textContent = '동률';
        badge.classList.add('is-tie');
        return;
      }
      var pct = other.perHour > 0 ? (diff / other.perHour) * 100 : 0;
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

    function render() {
      var spec = { hp: state.hp, aps: state.aps, reduction: state.reduction };
      var a = scenario(DK.fixKingbug, state.move, spec);
      var b = scenario(DK.fixSuccubus, state.move * DK.moveRatio, spec, true);

      var onTenth = Math.abs(state.move * 10 - Math.round(state.move * 10)) < 1e-6;
      $('js-move-val').textContent = fmt(state.move, onTenth ? 1 : 2);
      $('js-move-cells').textContent = '약 ' + fmt(state.move * DK.cellsPerSec, 1) + '칸';
      moveInput.style.setProperty('--fill', (state.move / 15 * 100) + '%');
      presetButtons.forEach(function (p) {
        p.el.classList.toggle('is-on', Math.abs(p.move - state.move) < 0.051);
      });

      paintStats($('js-stats-a'), a);
      paintStats($('js-stats-b'), b);
      paintBadge($('js-badge-a'), $('js-card-a'), a, b);
      paintBadge($('js-badge-b'), $('js-card-b'), b, a);

      var diff = b.perHour - a.perHour;
      var verdict = $('js-verdict');
      if (Math.abs(diff) < 0.05) {
        verdict.innerHTML = '지금 조건에서는 두 세팅의 사냥 속도가 <b>같습니다</b>.';
      } else {
        var winner = diff > 0 ? '[2] 촐+용+플 + 서큐버스' : '[1] 촐+용 + 킹버그베어';
        var base = diff > 0 ? a.perHour : b.perHour;
        verdict.innerHTML = '지금 조건에서는 <b>' + winner + '</b>가 시간당 <b>' +
          fmt(Math.abs(diff), 1) + '마리</b> 더 잡습니다 (+' + fmt(Math.abs(diff) / base * 100, 1) + '%).';
      }

      /* 손익분기: a.combat + m = k(b.combat + m·비율), k = 재시전 배율 */
      var k = recastFactor(spec.aps);
      var gap = k * b.combat - a.combat;
      var foot = $('js-foot');
      if (gap > 0 && 1 - k * DK.moveRatio > 0) {
        var be = gap / (1 - k * DK.moveRatio);
        foot.textContent = '이 스펙의 손익분기점: 이동 시간 ' + fmt(be, 2) + '초 (약 ' +
          fmt(be * DK.cellsPerSec, 1) + '칸). 이보다 멀면 서큐버스, 가까우면 킹버그베어가 유리합니다.';
      } else {
        foot.textContent = '이 스펙에서는 전투 시간 차이가 없어 이동 거리와 상관없이 서큐버스 세팅이 유리합니다.';
      }
    }

    render();
  };

  window.DgBoardWidgets = {
    mount: mount,
    register: function (name, factory) { widgets[name] = factory; }
  };
})();
