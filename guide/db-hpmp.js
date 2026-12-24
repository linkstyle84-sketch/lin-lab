/* 리니지 클래식 공식 확률정보 (2026-12-22)
   HP https://probability.plaync.com/lineageclassic/view?probCategoryId=6a98feb6e00849180c97fe70
   MP https://probability.plaync.com/lineageclassic/view?probCategoryId=6a98febc94508937f3143e2c
   도적 항목은 이 두 페이지에 없다. 없는 값은 null. */
var DBHPMP = {
  src: {
    hp: 'https://probability.plaync.com/lineageclassic/view?probCategoryId=6a98feb6e00849180c97fe70',
    mp: 'https://probability.plaync.com/lineageclassic/view?probCategoryId=6a98febc94508937f3143e2c'
  },
  conBonus: [
    { con: '15 이하', expr: '0' },
    { con: '16~18', expr: 'Level * (CON - 15)' },
    { con: '19 이상', expr: 'Level * (CON - 13) * 3 / 5' }
  ],
  hpRoll: {
    '군주': [{ v: 5, p: 3.125 }, { v: 6, p: 15.625 }, { v: 7, p: 31.25 }, { v: 8, p: 31.25 }, { v: 9, p: 15.625 }, { v: 10, p: 3.125 }],
    '기사': [{ v: 6, p: 1.5625 }, { v: 7, p: 9.375 }, { v: 8, p: 23.4375 }, { v: 9, p: 31.25 }, { v: 10, p: 23.4375 }, { v: 11, p: 9.375 }, { v: 12, p: 1.5625 }],
    '요정': [{ v: 5, p: 3.125 }, { v: 6, p: 15.625 }, { v: 7, p: 31.25 }, { v: 8, p: 31.25 }, { v: 9, p: 15.625 }, { v: 10, p: 3.125 }],
    '마법사': [{ v: 3, p: 12.5 }, { v: 4, p: 37.5 }, { v: 5, p: 37.5 }, { v: 6, p: 12.5 }],
    '도적': null
  },
  mpFactor: { '군주': 250, '기사': 185, '요정': 400, '마법사': 500, '도적': null },
  mpRoll: {
    '군주': [{ v: 1, p: 33.3333 }, { v: 2, p: 33.3333 }, { v: 3, p: 33.3333 }],
    '기사': [{ v: 0, p: 33.3333 }, { v: 1, p: 33.3333 }, { v: 2, p: 33.3333 }],
    '요정': [{ v: 1, p: 25 }, { v: 2, p: 25 }, { v: 3, p: 25 }, { v: 4, p: 25 }],
    '마법사': [{ v: 2, p: 20 }, { v: 3, p: 20 }, { v: 4, p: 20 }, { v: 5, p: 20 }, { v: 6, p: 20 }],
    '도적': null
  }
};

DBHPMP.rollSummary = function (rolls) {
  if (!rolls || !rolls.length) return null;
  var min = rolls[0].v;
  var max = rolls[0].v;
  var weighted = 0;
  var i;
  for (i = 0; i < rolls.length; i++) {
    if (rolls[i].v < min) min = rolls[i].v;
    if (rolls[i].v > max) max = rolls[i].v;
    weighted += rolls[i].v * rolls[i].p;
  }
  return { min: min, max: max, avg: Math.round((weighted / 100) * 10000) / 10000 };
};

/* 소수점 버림. CON 15 이하는 0. */
DBHPMP.conBonusHp = function (level, con) {
  var lv = Math.trunc(Number(level));
  var c = Math.trunc(Number(con));
  if (!isFinite(lv) || lv < 1 || !isFinite(c)) return 0;
  if (c <= 15) return 0;
  if (c <= 18) return Math.floor(lv * (c - 15));
  return Math.floor(lv * (c - 13) * 3 / 5);
};

/* WIS 10 미만은 0. 소수점 버림. 도적은 null. */
DBHPMP.wisBonusMp = function (cls, level, wis) {
  var factor = DBHPMP.mpFactor[cls];
  if (factor == null) return null;
  var lv = Math.trunc(Number(level));
  var w = Math.trunc(Number(wis));
  if (!isFinite(lv) || lv < 1 || !isFinite(w) || w < 10) return 0;
  return Math.floor((w - 7) * (lv - 1) * factor / 1000);
};
