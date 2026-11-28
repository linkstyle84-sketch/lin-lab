(function () {
  var NS = 'linkstyle84-lin-dps';
  function live() {
    var host = location.hostname;
    return host === 'linkstyle84-sketch.github.io' || host === 'dggamelab.com' || host === 'www.dggamelab.com';
  }
  function url(kind, key) {
    return 'https://abacus.jasoncameron.dev/' + kind + '/' + NS + '/' + key;
  }
  function seoulYmd() {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul' }).format(new Date());
  }
  function seoulWeekStart() {
    var ymd = seoulYmd();
    var parts = ymd.split('-').map(Number);
    var probe = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
    var wd = probe.getUTCDay();
    var monOffset = (wd + 6) % 7;
    probe.setUTCDate(probe.getUTCDate() - monOffset);
    var y = probe.getUTCFullYear();
    var m = probe.getUTCMonth() + 1;
    var d = probe.getUTCDate();
    return y + '-' + (m < 10 ? '0' : '') + m + '-' + (d < 10 ? '0' : '') + d;
  }
  function seoulMonth() {
    return seoulYmd().slice(0, 7);
  }
  function periodKeySet(base) {
    return {
      total: base,
      day: base + '-d-' + seoulYmd(),
      week: base + '-w-' + seoulWeekStart(),
      month: base + '-m-' + seoulMonth()
    };
  }
  function hit(key, once) {
    if (!live()) return Promise.resolve(null);
    var mark = 'lin-dps-user-' + key;
    try {
      if (once && localStorage.getItem(mark)) return read(key);
    } catch (e) {}
    return fetch(url('hit', key), { cache: 'no-store', keepalive: true }).then(function (res) {
      if (!res.ok) return null;
      if (once) {
        try { localStorage.setItem(mark, '1'); } catch (e) {}
      }
      return res.json().then(function (data) {
        return typeof data.value === 'number' ? data.value : null;
      });
    }).catch(function () { return null; });
  }
  function read(key) {
    return fetch(url('get', key), { cache: 'no-store' }).then(function (res) {
      if (res.status === 404) return 0;
      if (!res.ok) return null;
      return res.json().then(function (data) {
        return typeof data.value === 'number' ? data.value : null;
      });
    }).catch(function () { return null; });
  }
  /* 총·일·주·월 카운터를 함께 증가 (홈/도구 방문용) */
  function hitSite(base, once) {
    var keys = periodKeySet(base);
    return Promise.all([
      hit(keys.total, once),
      hit(keys.day, false),
      hit(keys.week, false),
      hit(keys.month, false)
    ]).then(function (vals) {
      return vals[0];
    });
  }
  function readPeriods(base) {
    var keys = periodKeySet(base);
    return Promise.all([
      read(keys.total),
      read(keys.day),
      read(keys.week),
      read(keys.month)
    ]).then(function (vals) {
      return {
        total: vals[0] == null ? 0 : vals[0],
        day: vals[1] == null ? 0 : vals[1],
        week: vals[2] == null ? 0 : vals[2],
        month: vals[3] == null ? 0 : vals[3],
        keys: keys
      };
    });
  }
  function readManyPeriods(bases) {
    var list = Array.isArray(bases) ? bases : [];
    return Promise.all(list.map(function (base) {
      return readPeriods(base).then(function (p) {
        return {
          key: base,
          total: p.total || 0,
          day: p.day || 0,
          week: p.week || 0,
          month: p.month || 0
        };
      });
    }));
  }
  window.LinCount = {
    hit: hit,
    read: read,
    hitSite: hitSite,
    readPeriods: readPeriods,
    readManyPeriods: readManyPeriods
  };
})();
