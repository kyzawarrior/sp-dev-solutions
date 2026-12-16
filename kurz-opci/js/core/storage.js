/*
 * Kurz opcí — postup studenta (SPEC §7).
 * K.store: model postupu, merge(), localStorage (s pamětí jako zálohou), export/import/reset.
 * K.prog:  odvozené stavy (odemčení, dostupnost testu, „Pokračovat“, statistiky).
 */
(function () {
  'use strict';
  var K = window.Kurz;

  var KEY = 'kurzOpci.v1';
  var HIST_MAX = 10;
  var DAYS_MAX = 90;
  var RE_ID = /^[a-z0-9-]{1,40}$/;
  var RE_BLOCK = /^\d{1,3}-\d{1,3}$/;
  var RE_DAY = /^\d{4}-\d{2}-\d{2}$/;
  var RE_WRONG = /^[a-z0-9-]{1,40}:[a-z0-9-]{1,40}$/;
  var RE_ROUTE = /^[a-z0-9-]{1,60}$/;

  /* ---------------- Normalizace (kanonický tvar = stálé pořadí klíčů) ---------------- */
  function isObj(x) { return x != null && typeof x === 'object' && !Array.isArray(x); }
  function fin(x) { return typeof x === 'number' && isFinite(x); }
  function nonNeg(x) { return fin(x) && x > 0 ? x : 0; }
  function nonNegInt(x) { return fin(x) && x > 0 ? Math.floor(x) : 0; }
  function posOrNull(x) { return fin(x) && x > 0 ? x : null; }
  function numOrNull(x) { return fin(x) ? x : null; }

  function uniqSortedInts(a) {
    if (!Array.isArray(a)) return [];
    var out = [];
    a.forEach(function (x) { if (fin(x) && x >= 1 && x <= 999 && Math.floor(x) === x && out.indexOf(x) < 0) out.push(x); });
    return out.sort(function (x, y) { return x - y; });
  }
  function blockKeyCmp(a, b) {
    var pa = a.split('-'), pb = b.split('-');
    return (+pa[0] - +pb[0]) || (+pa[1] - +pb[1]);
  }
  function uniqSortedKeys(a) {
    if (!Array.isArray(a)) return [];
    var out = [];
    a.forEach(function (x) { if (typeof x === 'string' && RE_BLOCK.test(x) && out.indexOf(x) < 0) out.push(x); });
    return out.sort(blockKeyCmp);
  }
  function normChecks(c) {
    var out = {};
    if (!isObj(c)) return out;
    Object.keys(c).filter(function (k) { return RE_BLOCK.test(k); }).sort(blockKeyCmp).forEach(function (k) {
      out[k] = c[k] === 1 || c[k] === true ? 1 : 0;
    });
    return out;
  }
  function normHist(h) {
    if (!Array.isArray(h)) return [];
    var byT = {};
    h.forEach(function (e) {
      if (isObj(e) && fin(e.t) && e.t > 0 && !byT[e.t]) byT[e.t] = { t: e.t, s: nonNeg(e.s), of: nonNeg(e.of) };
    });
    var arr = Object.keys(byT).map(function (k) { return byT[k]; }).sort(function (a, b) { return a.t - b.t; });
    return arr.slice(-HIST_MAX);
  }
  function emptyQuiz() { return { n: 0, best: 0, last: null, passedAt: null, hist: [] }; }
  function normQuiz(q) {
    if (!isObj(q)) return null;
    return { n: nonNegInt(q.n), best: nonNeg(q.best), last: numOrNull(q.last), passedAt: posOrNull(q.passedAt), hist: normHist(q.hist) };
  }
  function normMod(m) {
    if (!isObj(m)) m = {};
    var out = {
      seen: uniqSortedInts(m.seen),
      tried: uniqSortedKeys(m.tried),
      checks: normChecks(m.checks),
      started: posOrNull(m.started),
      lastStep: nonNegInt(m.lastStep)
    };
    var q = normQuiz(m.quiz);
    if (q) out.quiz = q;
    return out;
  }
  function normDays(d) {
    if (!Array.isArray(d)) return [];
    var out = [];
    d.forEach(function (x) { if (typeof x === 'string' && RE_DAY.test(x) && out.indexOf(x) < 0) out.push(x); });
    return out.sort().slice(-DAYS_MAX);
  }

  /** Vrátí nový, validní a kanonický objekt postupu (vstup se nemění). */
  function normalize(p) {
    if (!isObj(p)) p = {};
    var prefs = isObj(p.prefs) ? p.prefs : {};
    var out = {
      v: 1,
      epoch: nonNegInt(p.epoch),
      updated: nonNeg(p.updated),
      mods: {},
      final: normQuiz(p.final) || emptyQuiz(),
      wrong: {},
      days: normDays(p.days),
      prefs: { unlockAll: prefs.unlockAll === true, size: (prefs.size === 's' || prefs.size === 'l') ? prefs.size : 'm' },
      last: typeof p.last === 'string' && RE_ROUTE.test(p.last) ? p.last : ''
    };
    if (isObj(p.mods)) {
      Object.keys(p.mods).sort().forEach(function (id) {
        if (RE_ID.test(id) && isObj(p.mods[id])) out.mods[id] = normMod(p.mods[id]);
      });
    }
    if (isObj(p.wrong)) {
      Object.keys(p.wrong).sort().forEach(function (k) {
        var w = p.wrong[k];
        if (!RE_WRONG.test(k) || !isObj(w)) return;
        var t = nonNeg(w.t), ok = nonNeg(w.ok);
        if (t || ok) out.wrong[k] = { t: t, ok: ok };
      });
    }
    return out;
  }
  function canon(p) { return JSON.stringify(normalize(p)); }

  /* ---------------- merge (deterministické, komutativní) ---------------- */
  function unionInts(a, b) { return uniqSortedInts(a.concat(b)); }
  function minNonNull(a, b) { return a == null ? b : (b == null ? a : Math.min(a, b)); }
  function mergeQuiz(x, y, xNewer) {
    if (!x && !y) return null;
    if (!x) return normQuiz(y);
    if (!y) return normQuiz(x);
    var nw = xNewer ? x : y, ol = xNewer ? y : x;
    return {
      n: Math.max(x.n, y.n),
      best: Math.max(x.best, y.best),
      last: nw.last != null ? nw.last : ol.last,
      passedAt: minNonNull(x.passedAt, y.passedAt),
      hist: normHist(x.hist.concat(y.hist))
    };
  }
  function mergeMod(x, y, xNewer) {
    var checks = {};
    Object.keys(x.checks).concat(Object.keys(y.checks)).forEach(function (k) {
      checks[k] = Math.max(x.checks[k] || 0, y.checks[k] || 0);
    });
    var nw = xNewer ? x : y, ol = xNewer ? y : x;
    var out = {
      seen: unionInts(x.seen, y.seen),
      tried: uniqSortedKeys(x.tried.concat(y.tried)),
      checks: normChecks(checks),
      started: minNonNull(x.started, y.started),
      lastStep: nw.lastStep || ol.lastStep
    };
    var q = mergeQuiz(x.quiz, y.quiz, xNewer);
    if (q) out.quiz = q;
    return out;
  }
  /**
   * merge(a, b): různá epocha → vyhrává vyšší celá; jinak sjednocení seen/tried/days,
   * checks max, quiz n/best max, passedAt min, hist sjednocení podle t (posledních 10),
   * last/lastStep/prefs z novějšího `updated`, wrong[k] = {t: max, ok: max}.
   */
  function merge(a, b) {
    a = normalize(a); b = normalize(b);
    if (a.epoch !== b.epoch) return a.epoch > b.epoch ? a : b;
    var aNewer;
    if (a.updated !== b.updated) aNewer = a.updated > b.updated;
    else aNewer = JSON.stringify(a) >= JSON.stringify(b); // shoda času: stabilní volba nezávislá na pořadí
    var nw = aNewer ? a : b;
    var out = {
      v: 1,
      epoch: a.epoch,
      updated: Math.max(a.updated, b.updated),
      mods: {},
      final: mergeQuiz(a.final, b.final, aNewer) || emptyQuiz(),
      wrong: {},
      days: normDays(a.days.concat(b.days)),
      prefs: { unlockAll: nw.prefs.unlockAll, size: nw.prefs.size },
      last: nw.last
    };
    Object.keys(a.mods).concat(Object.keys(b.mods)).forEach(function (id) {
      if (out.mods[id]) return;
      var x = a.mods[id], y = b.mods[id];
      out.mods[id] = x && y ? mergeMod(x, y, aNewer) : normMod(x || y);
    });
    Object.keys(a.wrong).concat(Object.keys(b.wrong)).forEach(function (k) {
      var x = a.wrong[k] || { t: 0, ok: 0 }, y = b.wrong[k] || { t: 0, ok: 0 };
      out.wrong[k] = { t: Math.max(x.t, y.t), ok: Math.max(x.ok, y.ok) };
    });
    return normalize(out);
  }

  /* ---------------- Úložiště ---------------- */
  var persistent = false;
  function storageOk() {
    try {
      var ls = window.localStorage;
      if (!ls) return false;
      ls.setItem(KEY + ':t', '1');
      ls.removeItem(KEY + ':t');
      return true;
    } catch (e) { return false; }
  }
  function loadState() {
    persistent = storageOk();
    if (!persistent) return normalize({});
    try {
      var raw = window.localStorage.getItem(KEY);
      if (raw) return normalize(JSON.parse(raw));
    } catch (e) { /* poškozená data → začni znovu */ }
    return normalize({});
  }
  var state = loadState();

  function save() {
    if (!persistent) return;
    try { window.localStorage.setItem(KEY, JSON.stringify(state)); }
    catch (e) { persistent = false; }
  }
  function emit(source) { K.emit('progress', { source: source, progress: state }); }

  function cloneJSON(x) { return JSON.parse(JSON.stringify(x)); }

  /** Je to prázdný startovní postup? (nic neuděláno a nikdy neresetováno) */
  function isEmpty(p) {
    p = p || state;
    if (p.epoch > 0) return false;
    if (p.last) return false;
    if (p.final && (p.final.n > 0 || p.final.passedAt)) return false;
    if (Object.keys(p.wrong || {}).length) return false;
    if (p.prefs && p.prefs.unlockAll) return false;
    var ids = Object.keys(p.mods || {});
    for (var i = 0; i < ids.length; i++) {
      var m = p.mods[ids[i]];
      if (m.seen.length || m.tried.length || Object.keys(m.checks).length || (m.quiz && m.quiz.n)) return false;
    }
    return true;
  }

  /**
   * Změna postupu: fn(draft) upraví kopii; když se nic nezměnilo, nic se neuloží.
   * Při skutečné změně: zapíše dnešní den do days[], zvýší updated, uloží a vyšle K.emit('progress').
   */
  function update(fn) {
    var draft = cloneJSON(state);
    try { fn(draft); } catch (e) { console.error('[Kurz] store.update', e); return state; }
    var next = normalize(draft);
    next.updated = state.updated;
    next.days = state.days.slice();
    if (JSON.stringify(next) === JSON.stringify(state)) return state;
    var today = K.today();
    if (next.days.indexOf(today) < 0) next.days.push(today);
    next.updated = Math.max(Date.now(), state.updated + 1);
    state = normalize(next);
    save();
    emit('local');
    return state;
  }

  /** Sloučí cizí postup (import, sync, jiná karta) do místního. Vrací true, pokud se něco změnilo. */
  function mergeIn(other, source) {
    var merged = merge(state, other);
    if (canon(merged) === canon(state)) return false;
    state = merged;
    save();
    emit(source || 'remote');
    return true;
  }

  function exportJSON() { return JSON.stringify(state); }

  /** Import zálohy = sloučení (i po resetu: záloha se přičte k aktuální epoše). */
  function importJSON(text) {
    var data;
    try { data = JSON.parse(String(text == null ? '' : text).trim()); }
    catch (e) { return { ok: false, error: 'Tohle není platná záloha – text se nedá přečíst.' }; }
    if (!isObj(data) || data.v !== 1 || !isObj(data.mods)) {
      return { ok: false, error: 'Tohle nevypadá jako záloha tohoto kurzu.' };
    }
    var incoming = normalize(data);
    incoming.epoch = state.epoch;
    var changed = mergeIn(incoming, 'import');
    return { ok: true, changed: changed };
  }

  function reset() {
    state = normalize({ epoch: state.epoch + 1, updated: Math.max(Date.now(), state.updated + 1), prefs: { size: state.prefs.size } });
    save();
    emit('reset');
  }

  /* Jiná karta stejného prohlížeče změnila postup → slouč. */
  try {
    window.addEventListener('storage', function (e) {
      if (e.key !== KEY || !e.newValue) return;
      try { mergeIn(JSON.parse(e.newValue), 'tab'); } catch (err) { /* ignoruj */ }
    });
  } catch (e) { /* ignoruj */ }

  K.store = {
    KEY: KEY,
    get: function () { return state; },
    update: update,
    merge: merge,
    normalize: normalize,
    canon: canon,
    mergeIn: mergeIn,
    isEmpty: isEmpty,
    exportJSON: exportJSON,
    importJSON: importJSON,
    reset: reset,
    on: function (fn) { return K.on('progress', fn); },
    isPersistent: function () { return persistent; },
    emptyQuiz: emptyQuiz
  };

  /* ================= Odvozené stavy (pravidla odemykání, SPEC §6) ================= */
  var EMPTY_MOD = normMod({});

  function mods() { return K.modules || []; }
  function modIndex(id) {
    var list = mods();
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return i;
    return -1;
  }
  function rec(id) { return state.mods[id] || EMPTY_MOD; }
  function pool(m) { return (m && m.quiz && Array.isArray(m.quiz.pool)) ? m.quiz.pool.filter(function (q) { return q && q.id; }) : []; }
  function totalSteps(m) { return ((m && m.steps) || []).length + 1; }
  function seenCount(m) {
    var N = totalSteps(m);
    return rec(m.id).seen.filter(function (n) { return n <= N; }).length;
  }
  function allSeen(m) { return seenCount(m) >= totalSteps(m); }
  function nextUnseen(m) {
    var seen = rec(m.id).seen, N = totalSteps(m);
    for (var n = 1; n <= N; n++) if (seen.indexOf(n) < 0) return n;
    return 0;
  }
  function quizRec(m) { return rec(m.id).quiz || null; }
  function passed(m) {
    if (!m) return false;
    var q = quizRec(m);
    if (q && q.passedAt) return true;
    // modul bez otázek nesmí zablokovat cestu: stačí projít všechny kroky
    return pool(m).length === 0 && allSeen(m);
  }
  function unlocked(m) {
    var i = modIndex(m.id);
    if (i <= 0) return true;
    if (state.prefs.unlockAll) return true;
    return passed(mods()[i - 1]);
  }
  function testAvailable(m) {
    if (!pool(m).length) return false;
    return passed(m) || state.prefs.unlockAll || (unlocked(m) && allSeen(m));
  }
  function allPassed() {
    var list = mods();
    return list.length > 0 && list.every(passed);
  }
  function finalAvailable() { return mods().length > 0 && (allPassed() || state.prefs.unlockAll); }
  function finalPassed() { return !!(state.final && state.final.passedAt); }

  /** Seznam chybných otázek (existujících v obsahu), nejnovější první. */
  function wrongList() {
    var out = [];
    Object.keys(state.wrong).forEach(function (k) {
      var w = state.wrong[k];
      if (!(w.t > (w.ok || 0))) return;
      var p = k.split(':'), m = K.getModule(p[0]);
      if (!m) return;
      if (!pool(m).some(function (q) { return q.id === p[1]; })) return;
      out.push({ key: k, mid: p[0], qid: p[1], t: w.t });
    });
    return out.sort(function (a, b) { return b.t - a.t; });
  }

  /** Série dní s aktivitou (končí dnes nebo včera). */
  function streak() {
    var days = state.days;
    if (!days.length) return 0;
    var today = K.today();
    var last = days[days.length - 1];
    var gap = K.daysBetween(last, today);
    if (gap > 1 || gap < 0) return 0;
    var n = 1;
    for (var i = days.length - 1; i > 0; i--) {
      if (K.daysBetween(days[i - 1], days[i]) === 1) n++; else break;
    }
    return n;
  }

  function stats() {
    var list = mods(), done = 0, sum = 0, cnt = 0, allOf5 = true;
    list.forEach(function (m) {
      if (passed(m)) done++;
      var q = quizRec(m);
      if (q && q.n > 0) {
        var of = q.hist.length ? q.hist[q.hist.length - 1].of : Math.min(5, pool(m).length) || 5;
        if (of !== 5) allOf5 = false;
        sum += of ? q.best / of : 0;
        cnt++;
      }
    });
    return {
      done: done,
      total: list.length,
      avg: cnt ? sum / cnt : null,       // podíl 0..1
      avgOf5: cnt && allOf5 ? (sum / cnt) * 5 : null,
      streak: streak(),
      wrong: wrongList().length
    };
  }

  function parseRoute(name) {
    name = String(name || '').replace(/^#/, '');
    var m;
    if ((m = /^lekce-([a-z]+)-(\d{1,3})$/.exec(name))) return { view: 'step', id: m[1], n: +m[2] };
    if ((m = /^lekce-([a-z]+)$/.exec(name))) return { view: 'module', id: m[1] };
    if ((m = /^test-([a-z]+)$/.exec(name))) return { view: 'test', id: m[1] };
    if (name === 'zaverecny-test') return { view: 'final' };
    if (name === 'procvicovani') return { view: 'practice' };
    if (name === 'laborator') return { view: 'lab' };
    if (name === 'slovnik') return { view: 'glossary' };
    if (name === 'nastaveni') return { view: 'settings' };
    if (name === '' || name === 'prehled') return { view: 'home' };
    return { view: 'home', unknown: name };
  }

  /**
   * Kam vede „Pokračovat“: poslední pozice (pokud je modul nedokončený),
   * jinak první nesplněná odemčená lekce (další neviděný krok / mini-test), pak závěrečný test.
   * Vrací {route, kind:'module'|'step'|'test'|'final'|'lab', mid, n}.
   */
  function continueTarget() {
    var list = mods();
    if (!list.length) return null;
    var r = parseRoute(state.last);
    var m = (r.view === 'step' || r.view === 'test') ? K.getModule(r.id) : null;
    if (m && unlocked(m) && !passed(m)) {
      if (r.view === 'step' && r.n >= 1 && r.n <= totalSteps(m)) {
        if (r.n === totalSteps(m) && testAvailable(m)) return { route: 'test-' + m.id, kind: 'test', mid: m.id };
        return { route: 'lekce-' + m.id + '-' + r.n, kind: 'step', mid: m.id, n: r.n };
      }
      if (r.view === 'test' && testAvailable(m)) return { route: 'test-' + m.id, kind: 'test', mid: m.id };
    }
    for (var i = 0; i < list.length; i++) {
      var mm = list[i];
      if (!unlocked(mm) || passed(mm)) continue;
      var n = nextUnseen(mm);
      if (n === 1) return { route: 'lekce-' + mm.id, kind: 'module', mid: mm.id };
      if (n > 0) return { route: 'lekce-' + mm.id + '-' + n, kind: 'step', mid: mm.id, n: n };
      if (testAvailable(mm)) return { route: 'test-' + mm.id, kind: 'test', mid: mm.id };
      return { route: 'lekce-' + mm.id, kind: 'module', mid: mm.id };
    }
    if (finalAvailable() && !finalPassed()) return { route: 'zaverecny-test', kind: 'final' };
    return { route: 'laborator', kind: 'lab' };
  }

  K.prog = {
    rec: rec,
    pool: pool,
    index: modIndex,
    totalSteps: totalSteps,
    seenCount: seenCount,
    allSeen: allSeen,
    nextUnseen: nextUnseen,
    quiz: quizRec,
    passed: passed,
    unlocked: unlocked,
    testAvailable: testAvailable,
    allPassed: allPassed,
    finalAvailable: finalAvailable,
    finalPassed: finalPassed,
    wrongList: wrongList,
    streak: streak,
    stats: stats,
    parseRoute: parseRoute,
    continueTarget: continueTarget
  };
})();
