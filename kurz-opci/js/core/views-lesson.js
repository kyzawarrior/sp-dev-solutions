/*
 * Kurz opcí — stránka lekce (#lekce-<id>) a kroky lekce (#lekce-<id>-<n>, poslední = shrnutí).
 */
(function () {
  'use strict';
  var K = window.Kurz;
  var V = K.v;
  var h = K.h;
  var icon = K.ui.icon;

  function bestText(m) {
    var q = K.prog.quiz(m);
    if (!q || !q.n) return null;
    var of = q.hist.length ? q.hist[q.hist.length - 1].of : 5;
    return K.fmt.short(q.best) + '/' + of;
  }
  function widgetKeys(m) {
    var keys = [];
    (m.steps || []).forEach(function (s, si) {
      (s.blocks || []).forEach(function (b, bi) { if (b && b.type === 'widget') keys.push((si + 1) + '-' + (bi + 1)); });
    });
    return keys;
  }
  /** „zbývá 1 krok“, „zbývají 3 kroky“, „zbývá 5 kroků“ */
  function leftText(n) {
    if (n === 1) return 'zbývá 1\u00a0krok';
    if (n >= 2 && n <= 4) return 'zbývají ' + n + '\u00a0kroky';
    return 'zbývá ' + n + '\u00a0kroků';
  }
  function prevModule(m) { var i = K.prog.index(m.id); return i > 0 ? K.modules[i - 1] : null; }
  function nextModule(m) { var i = K.prog.index(m.id); return i >= 0 ? K.modules[i + 1] || null : null; }

  /** Obrazovka „nenalezeno“ (neznámá lekce). */
  function missing() {
    var main = h('main', { id: 'main', class: 'page' },
      h('h1', { tabindex: '-1', text: 'Tahle lekce tu není' }),
      h('p', { class: 'lead', text: 'Odkaz možná vede na lekci, která se ještě připravuje.' }),
      V.btn('#prehled', 'Zpět na mapu kurzu', 'btn-primary'));
    return { el: V.screen('scr-missing', null, V.topbar({ back: '#prehled', backLabel: 'Zpět na mapu kurzu', title: 'Kurz opcí' }), main, V.footer()), title: 'Nenalezeno' };
  }

  function lockedNotice(m) {
    var prev = prevModule(m);
    return h('section', { class: 'notice notice-lock' },
      icon('lock', 22),
      h('div', null,
        h('p', { class: 'notice-t', text: 'Tahle lekce je zatím zamčená.' }),
        h('p', null, prev ? 'Odemkne se, až splníš mini-test lekce ' : 'Odemkne se později. ',
          prev ? h('a', { href: '#lekce-' + prev.id, text: prev.title }) : null, prev ? '.' : null),
        h('p', { class: 'small muted' }, 'Pokud už látku znáš, můžeš si v ', h('a', { href: '#nastaveni', text: 'nastavení' }), ' odemknout všechny lekce.')));
  }

  function partKicker(m, extra) {
    var p = V.partOf(m);
    return h('p', { class: 'kicker' }, h('span', { class: 'kicker-dot', 'aria-hidden': 'true' }),
      'Část ' + p.id + ' · ' + p.title + ' · Lekce ' + V.moduleNo(m) + ' z ' + K.modules.length + (extra || ''));
  }

  /* ================= Stránka lekce ================= */
  K.views.module = function (r) {
    var m = K.getModule(r.id);
    if (!m) return missing();
    var N = K.prog.totalSteps(m);
    var rec = K.prog.rec(m.id);
    var state = V.modState(m);
    var unlocked = state !== 'locked';
    var pool = K.prog.pool(m);
    var testAv = K.prog.testAvailable(m);
    var nextUnseen = K.prog.nextUnseen(m);
    var next = nextModule(m);
    var nQ = Math.min(5, pool.length);

    // hlavní akce
    var cta = null;
    if (unlocked) {
      if (state === 'passed') {
        cta = h('div', { class: 'row-btns' },
          next ? V.btn('#lekce-' + next.id, 'Další lekce: ' + next.title, 'btn-primary') : V.btn('#prehled', 'Zpět na mapu', 'btn-primary'),
          V.btn('#lekce-' + m.id + '-1', 'Projít znovu', 'btn-ghost'));
      } else if (!rec.seen.length) cta = V.btn('#lekce-' + m.id + '-1', 'Začít lekci', 'btn-primary btn-block btn-go');
      else if (nextUnseen) cta = V.btn('#lekce-' + m.id + '-' + nextUnseen, nextUnseen === N ? 'Pokračovat shrnutím' : 'Pokračovat krokem ' + nextUnseen, 'btn-primary btn-block btn-go');
      else if (testAv) cta = V.btn('#test-' + m.id, 'Spustit mini\u2011test', 'btn-primary btn-block btn-go');
    }

    // kroky
    var steps = (m.steps || []).map(function (s) { return s.title || 'Krok'; }).concat(['Shrnutí']);
    var stepList = h('ol', { class: 'steplist', role: 'list' }, steps.map(function (t, i) {
      var n = i + 1, seen = rec.seen.indexOf(n) >= 0, cur = rec.lastStep === n;
      var inner = [
        h('span', { class: 'sl-dot', 'aria-hidden': 'true' }, seen ? icon('check', 14) : null),
        h('span', { class: 'sl-n', 'aria-hidden': 'true', text: String(n) }),
        h('span', { class: 'sl-t', text: t }),
        seen ? h('span', { class: 'sr-only', text: ', prohlédnuto' }) : null
      ];
      return h('li', { class: (seen ? 'is-seen' : '') + (cur ? ' is-cur' : '') },
        unlocked ? h('a', { href: '#lekce-' + m.id + '-' + n, 'aria-current': cur ? 'step' : null }, inner) : h('span', { class: 'sl-row' }, inner));
    }));
    var wk = widgetKeys(m);
    var triedN = wk.filter(function (k) { return rec.tried.indexOf(k) >= 0; }).length;

    // karta mini-testu
    var best = bestText(m);
    var testBody = [];
    if (!pool.length) testBody.push(h('p', { class: 'muted', text: 'Mini-test se připravuje.' }));
    else {
      testBody.push(h('p', { text: V.questionsWord(nQ) + ' z ' + pool.length + '. Na splnění potřebuješ ' + K.quiz.passMark(nQ) + ' správně.' }));
      if (state === 'passed') {
        testBody.push(h('p', { class: 'test-state is-pass' }, icon('check', 18), 'Splněno · nejlepší výsledek ' + best));
        testBody.push(V.btn('#test-' + m.id, 'Zkusit znovu', 'btn-ghost'));
      } else if (testAv) {
        if (best) testBody.push(h('p', { class: 'test-state', text: 'Zatím nejlépe ' + best + '. Zkus to znovu.' }));
        testBody.push(V.btn('#test-' + m.id, 'Spustit mini\u2011test', 'btn-primary'));
      } else if (unlocked) {
        var left = N - K.prog.seenCount(m);
        testBody.push(h('p', { class: 'test-state' }, icon('lock', 18),
          'Odemkne se, až projdeš všechny kroky (' + leftText(left) + ').'));
      } else testBody.push(h('p', { class: 'test-state' }, icon('lock', 18), 'Zamčeno.'));
    }

    var main = h('main', { id: 'main', class: 'page page-module' },
      partKicker(m),
      h('h1', { tabindex: '-1', text: m.title }),
      m.subtitle ? h('p', { class: 'lead', text: m.subtitle }) : null,
      h('ul', { class: 'meta', role: 'list' },
        h('li', null, icon('clock', 18), V.minutes(m)),
        h('li', null, V.stepsWord(N)),
        pool.length ? h('li', null, 'mini-test ' + V.questionsWord(nQ)) : null),
      unlocked ? null : lockedNotice(m),
      cta ? h('div', { class: 'cta' }, cta) : null,
      m.intro ? h('div', { class: 'intro', html: m.intro }) : null,
      (m.goals && m.goals.length) ? h('section', { class: 'goals card', 'aria-labelledby': 'goals-t' },
        h('h2', { id: 'goals-t', text: 'Co se naučíš' }),
        h('ul', { class: 'checklist', role: 'list' }, m.goals.map(function (g) { return h('li', null, V.station(18, 'open'), h('span', { html: g })); }))) : null,
      h('section', { class: 'mod-steps', 'aria-labelledby': 'steps-t' },
        h('h2', { id: 'steps-t', text: 'Kroky lekce' }),
        stepList,
        wk.length ? h('p', { class: 'small muted', text: 'Interaktivní prvky: vyzkoušeno ' + triedN + ' z ' + wk.length + '.' }) : null),
      h('section', { class: 'test-card card', 'aria-labelledby': 'test-t' }, h('h2', { id: 'test-t', text: 'Mini-test' }), testBody),
      next && state === 'passed' ? null : (next ? h('p', { class: 'next-line small muted' }, 'Další stanice: ', h('a', { href: '#lekce-' + next.id, text: next.title })) : null));

    return {
      el: V.screen('scr-module', m.part, V.topbar({ back: '#prehled', backLabel: 'Zpět na mapu kurzu', title: 'Mapa kurzu', titleTag: 'p' }), main, V.footer()),
      title: m.title,
      refreshable: true
    };
  };

  /* ================= Krok lekce ================= */
  function progressBar(m, n, N) {
    var rec = K.prog.rec(m.id);
    var ol = h('ol', { class: 'seg-bar', role: 'list', 'aria-label': 'Postup lekcí' });
    for (var i = 1; i <= N; i++) {
      var seen = rec.seen.indexOf(i) >= 0;
      ol.appendChild(h('li', { class: (i === n ? 'is-cur' : seen ? 'is-seen' : ''), 'aria-current': i === n ? 'step' : null },
        h('span', { class: 'sr-only', text: 'Krok ' + i + (i === n ? ' (aktuální)' : seen ? ' (prohlédnuto)' : '') })));
    }
    return ol;
  }

  function summary(m) {
    var pool = K.prog.pool(m);
    var nQ = Math.min(5, pool.length);
    var next = nextModule(m);
    var items = (m.summary || []);
    var box = h('div', { class: 'summary' },
      h('p', { class: 'lead', text: 'Co si z lekce odnést:' }),
      items.length ? h('ul', { class: 'checklist summary-list', role: 'list' }, items.map(function (x) {
        return h('li', null, V.station(18, 'passed'), h('div', { html: x }));
      })) : null);
    var card;
    if (!pool.length) card = h('section', { class: 'card test-cta' }, h('p', { text: 'Mini-test k této lekci se připravuje.' }));
    else if (K.prog.passed(m)) {
      card = h('section', { class: 'card test-cta' },
        h('h3', { text: 'Mini-test máš splněný' }),
        h('p', { text: 'Nejlepší výsledek: ' + bestText(m) + '. Můžeš si ho zopakovat, nebo jet dál.' }),
        h('div', { class: 'row-btns' },
          next ? V.btn('#lekce-' + next.id, 'Další lekce', 'btn-primary') : V.btn('#prehled', 'Zpět na mapu', 'btn-primary'),
          V.btn('#test-' + m.id, 'Zkusit znovu', 'btn-ghost')));
    } else if (K.prog.testAvailable(m)) {
      card = h('section', { class: 'card test-cta' },
        h('h3', { text: 'Teď si to ověř' }),
        h('p', { text: 'Mini-test: ' + V.questionsWord(nQ) + ', na splnění ' + K.quiz.passMark(nQ) + ' správně. Otázky se pokaždé losují znovu.' }),
        V.btn('#test-' + m.id, 'Spustit mini\u2011test', 'btn-primary btn-block btn-go'));
    } else {
      var N = K.prog.totalSteps(m), rec = K.prog.rec(m.id), missingSteps = [];
      for (var i = 1; i < N; i++) if (rec.seen.indexOf(i) < 0) missingSteps.push(i);
      card = h('section', { class: 'card test-cta' },
        h('h3', { text: 'Ještě kousek' }),
        h('p', null, 'Mini-test se odemkne, až projdeš všechny kroky. Chybí ti: ',
          missingSteps.map(function (n, j) { return [j ? ', ' : '', h('a', { href: '#lekce-' + m.id + '-' + n, text: 'krok ' + n })]; }), '.'));
    }
    box.appendChild(card);
    return box;
  }

  K.views.step = function (r) {
    var m = K.getModule(r.id);
    if (!m) return missing();
    var N = K.prog.totalSteps(m);
    if (!(r.n >= 1 && r.n <= N)) return K.views.module({ view: 'module', id: m.id });
    var n = r.n;
    if (!K.prog.unlocked(m)) {
      var lockedMain = h('main', { id: 'main', class: 'page' },
        partKicker(m), h('h1', { tabindex: '-1', text: m.title }), lockedNotice(m));
      return { el: V.screen('scr-step', m.part, V.topbar({ back: '#lekce-' + m.id, backLabel: 'Zpět na přehled lekce', title: m.title }), lockedMain, V.footer()), title: m.title };
    }

    // krok je „viděný“, jakmile se zobrazí
    K.store.update(function (p) {
      var mm = K.blocks.ensureMod(p, m.id);
      if (mm.seen.indexOf(n) < 0) mm.seen.push(n);
      mm.lastStep = n;
      if (!mm.started) mm.started = Date.now();
      p.last = 'lekce-' + m.id + '-' + n;
    });

    var isSummary = n === N;
    var step = isSummary ? null : m.steps[n - 1];
    var rendered = null;
    var content;
    if (isSummary) content = summary(m);
    else {
      rendered = K.blocks.render(step.blocks || [], { moduleId: m.id, step: n });
      content = rendered.el;
    }

    var pool = K.prog.pool(m);
    var prevHref = n > 1 ? '#lekce-' + m.id + '-' + (n - 1) : '#lekce-' + m.id;
    var nextHref, nextLabel;
    if (!isSummary) { nextHref = '#lekce-' + m.id + '-' + (n + 1); nextLabel = n + 1 === N ? 'Shrnutí' : 'Další'; }
    else if (pool.length) { nextHref = '#test-' + m.id; nextLabel = 'Spustit mini\u2011test'; }
    else { nextHref = '#prehled'; nextLabel = 'Na mapu'; }

    var bottom = h('nav', { class: 'bottombar', 'aria-label': 'Navigace v lekci' }, h('div', { class: 'bb-in' },
      h('a', { class: 'btn btn-ghost bb-prev', href: prevHref }, icon('back', 20), h('span', { text: 'Zpět' })),
      h('a', { class: 'btn btn-primary bb-next', href: nextHref }, h('span', { text: nextLabel }), icon('next', 20))));

    var main = h('main', { id: 'main', class: 'page page-step' },
      h('h2', { class: 'step-title', tabindex: '-1', 'data-focus': '', text: isSummary ? 'Shrnutí lekce' : (step.title || 'Krok ' + n) }),
      content);

    var top = V.topbar({
      back: '#lekce-' + m.id, backLabel: 'Zpět na přehled lekce',
      title: m.title, titleTag: 'h1', sub: 'Krok ' + n + ' z ' + N,
      cls: 'topbar-step', progress: progressBar(m, n, N)
    });

    return {
      el: V.screen('scr-step', m.part, top, main, bottom),
      title: m.title + ' · krok ' + n,
      mount: function () { if (rendered) rendered.mount(); },
      destroy: function () { if (rendered) rendered.destroy(); },
      onArrow: function (dir) { location.hash = dir < 0 ? prevHref : nextHref; }
    };
  };
})();
