/* Cycle planner: builds a 7-day plan from the quiz answers.
   Uses the real studio classes in classes.js (SH_PLANS energi + ro weeks, SH_LIBRARY rituals).
   SH_BUILD(goal, phase, time, level) -> {week:['P'|'Y'|'R' x7], days:[item|null x7], url}
   goal:  0 stronger, 1 calm, 2 hormone balance, 3 getting back
   phase: 'men' | 'fol' | 'ovu' | 'lut'
   time:  0 = 10-15 min, 1 = 20-30 min, 2 = 45+ min
   level: 0 beginner, 1 some experience, 2 trains regularly
   A day item is a class or ritual; null means a rest day (shown as 'R'). */
(function () {
  var P = window.SH_PLANS, L = window.SH_LIBRARY || {};
  if (!P || !P.energi || !P.ro) return;

  var isP = function (d) { return /pilates|sculpt|burn|core|armer|booty|kjerne|matte|vekter/i.test(d.name); };
  var isCalm = function (d) { return /yin|release|fascia|nidra|restor|sirkulasjon/i.test(d.name); };
  var seen = {}, classes = [];
  [P.energi.days, P.ro.days].forEach(function (w) {
    (w || []).forEach(function (d) { if (d && !seen[d.id]) { seen[d.id] = 1; classes.push(d); } });
  });
  var pool = {
    P: classes.filter(isP),
    Y: classes.filter(function (d) { return !isP(d) && !isCalm(d); }),
    C: classes.filter(function (d) { return !isP(d) && isCalm(d); }),  /* calm yoga: yin, release */
    R: (L.rituals || []).slice()                                       /* short rituals */
  };
  if (!pool.Y.length) pool.Y = pool.C.slice();
  if (!pool.C.length) pool.C = pool.Y.slice();

  /* base weeks per goal: P pilates, Y yoga/flow, C calm yoga, R ritual, - rest */
  var BASE = [
    'PPYPPY-',   /* stronger */
    'YCRYCR-',   /* calm */
    'PYCPYR-',   /* hormone balance (phase reshapes it most) */
    'YRP-YC-'    /* getting back */
  ];
  var down = { P: 'Y', Y: 'C', C: 'R', R: 'R', '-': '-' };
  var up = { R: 'C', C: 'Y', Y: 'P', P: 'P', '-': '-' };
  var map = function (w, fn, idx) { return w.split('').map(function (c, i) { return !idx || idx.indexOf(i) > -1 ? fn[c] : c; }).join(''); };

  function pattern(g, ph, lv) {
    var w = BASE[g] || BASE[2];
    /* phase: menstruation calmer, follicular/ovulation more energy, luteal winds down late in the week */
    if (ph === 'men') w = map(w, down);
    else if (ph === 'fol') w = map(w, up, g === 1 ? [3] : [2, 5]);
    else if (ph === 'ovu') w = map(w, up, g === 1 ? [0, 3] : [1, 2, 5]);
    else if (ph === 'lut') w = map(w, down, [3, 4, 5]);
    if (g === 2 && ph === 'men') w = 'CR-YC-R'; /* hormone balance on bleeding days: rest first */
    /* level: beginners get one more easy day, regular trainers one more strong day */
    if (lv === 0) { var i = w.lastIndexOf('P'); if (i > 0) w = w.slice(0, i) + 'R' + w.slice(i + 1); else w = w.replace(/Y(?!.*Y)/, 'C'); }
    if (lv === 2) { var j = w.search(/[CR]/); if (j > -1 && ph !== 'men') w = w.slice(0, j) + 'Y' + w.slice(j + 1); }
    /* keep the week balanced: at most 4 strong days, at most 2 ritual-only days, one rest day */
    var cap = function (w, ch, max, to) { var a = w.split(''), n = 0;
      for (var k = 0; k < 7; k++) if (a[k] === ch && ++n > max) a[k] = to;
      return a.join(''); };
    w = cap(w, 'P', 4, 'Y'); w = cap(w, 'R', 2, 'C');
    if (w.indexOf('-') < 0) w = w.slice(0, 6) + '-';
    return w;
  }

  /* duration targets per time answer; rituals stay short */
  var TARGET = [14, 25, 40];
  function pick(type, t, used, k) {
    /* yoga and calm yoga may borrow from each other (small cost) so a class is not repeated in the same week */
    var other = type === 'Y' ? 'C' : type === 'C' ? 'Y' : null;
    var list = (pool[type] || []).map(function (d) { return { d: d, x: 0 }; })
      .concat(other ? (pool[other] || []).map(function (d) { return { d: d, x: 10 }; }) : []);
    if (!list.length) return null;
    var score = function (o) { return Math.abs(o.d.min - t) + o.x + (used[o.d.id] || 0) * 30; };
    list.sort(function (a, b) { return score(a) - score(b) || (a.d.id < b.d.id ? -1 : 1); });
    /* vary a little between near-equal choices so similar answers do not look identical */
    var best = list[0], alt = list[1];
    var d = (alt && Math.abs(score(alt) - score(best)) <= 6 && k % 2 ? alt : best).d;
    used[d.id] = (used[d.id] || 0) + 1;
    return d;
  }

  window.SH_BUILD = function (g, ph, ti, lv) {
    g = g < 0 ? 2 : g; ti = ti < 0 ? 1 : ti; lv = lv < 0 ? 1 : lv;
    var w = pattern(g, ph, lv), t = TARGET[ti] || 25, used = {}, week = [], days = [];
    for (var i = 0; i < 7; i++) {
      var c = w[i];
      if (c === '-') { week.push('R'); days.push(null); continue; }
      var item = c === 'R' ? pick('R', 8, used, i + g + lv) : pick(c, t, used, i + g + lv + ti);
      week.push(c === 'P' ? 'P' : c === 'R' ? 'R' : 'Y');
      days.push(item);
    }
    var strong = week.filter(function (x) { return x === 'P'; }).length;
    return { week: week, days: days, url: (strong >= 3 ? P.energi : P.ro).url, pattern: w };
  };
})();
