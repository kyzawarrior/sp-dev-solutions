/*
 * Kurz opcí — mini-test lekce (#test-<id>), závěrečný test (#zaverecny-test), procvičování (#procvicovani).
 * Jedna otázka na obrazovku, zpětná vazba s vysvětlením, výsledky s přehledem odpovědí.
 */
(function () {
  'use strict';
  var K = window.Kurz;
  var V = K.v;
  var h = K.h;
  var icon = K.ui.icon;

  var sessions = {};       // klíč → rozpracovaný test {key, kind, mid, seed, items, idx, resp, ok, phase, mode, t, recorded, info}
  var active = null;       // právě zobrazený test
  var pending = null;      // stav z hot reloadu (obnoví se při prvním zobrazení stejné trasy)

  function reduceMotion() {
    try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; }
  }
  function inst(s, i) {
    s._inst = s._inst || [];
    if (!s._inst[i]) { var it = s.items[i]; s._inst[i] = K.quiz.instantiate(it.m, it.q, it.s); }
    return s._inst[i];
  }
  function score(s) { return s.ok.filter(Boolean).length; }

  function newSession(key, kind, mid) {
    var seed = Date.now() >>> 0;          // seed = čas pokusu
    var items, mode = null;
    if (kind === 'module') items = K.quiz.drawModule(K.getModule(mid), 5, seed);
    else if (kind === 'final') items = K.quiz.drawFinal(seed);
    else { var d = K.quiz.drawPractice(seed); items = d.items; mode = d.mode; }
    var s = { key: key, kind: kind, mid: mid || null, seed: seed, items: items, idx: 0, resp: [], ok: [], phase: 'q', mode: mode, t: Date.now(), recorded: false };
    if (kind === 'practice') {
      // které otázky byly před pokusem v seznamu chyb (pro „Opraveno x z y“)
      var w = K.store.get().wrong;
      s.wasWrong = items.map(function (it) { var x = w[K.quiz.key(it.m, it.q)]; return !!(x && x.t > (x.ok || 0)); });
    }
    sessions[key] = s;
    if (kind === 'module') K.store.update(function (p) { p.last = 'test-' + mid; });
    return s;
  }

  /* ---------------- Záznam výsledků (SPEC §7) ---------------- */
  function bumpQuiz(q, sc, total, pass, now) {
    q.n = (q.n || 0) + 1;
    q.last = sc;
    q.best = Math.max(q.best || 0, sc);
    if (pass && !q.passedAt) q.passedAt = now;
    q.hist = (q.hist || []).concat([{ t: now, s: sc, of: total }]).slice(-10);
  }
  function record(s) {
    if (s.recorded) return s.info;
    var total = s.items.length, sc = score(s), pass = sc >= K.quiz.passMark(total), now = Date.now();
    var info = { score: sc, total: total, pass: pass };
    if (s.kind === 'module') {
      var m = K.getModule(s.mid), i = K.prog.index(s.mid), next = K.modules[i + 1] || null;
      var was = K.prog.passed(m), nextWas = next ? K.prog.unlocked(next) : true;
      K.store.update(function (p) {
        var mm = K.blocks.ensureMod(p, s.mid);
        mm.quiz = mm.quiz || K.store.emptyQuiz();
        bumpQuiz(mm.quiz, sc, total, pass, now);
      });
      info.firstPass = pass && !was;
      info.unlocked = next && !nextWas && K.prog.unlocked(next) ? next : null;
      info.next = next;
    } else if (s.kind === 'final') {
      var fwas = K.prog.finalPassed();
      K.store.update(function (p) { bumpQuiz(p.final, sc, total, pass, now); });
      info.firstPass = pass && !fwas;
    } else {
      info.fixed = s.items.filter(function (it, i) { return s.ok[i] && s.wasWrong && s.wasWrong[i]; }).length;
      info.wrongBefore = (s.wasWrong || []).filter(Boolean).length;
    }
    s.recorded = true;
    s.info = info;
    return info;
  }
  function recordAnswer(s, i, ok) {
    var it = s.items[i], k = K.quiz.key(it.m, it.q), now = Date.now();
    K.store.update(function (p) {
      var w = p.wrong[k];
      if (!ok) p.wrong[k] = { t: now, ok: w ? w.ok : 0 };
      else if (w) w.ok = now;
    });
  }

  /* ---------------- Části obrazovky ---------------- */
  function dots(s) {
    return h('ol', { class: 'qz-dots', 'aria-hidden': 'true' }, s.items.map(function (_, i) {
      var c = i === s.idx && s.phase !== 'done' ? 'is-cur' : (s.ok[i] === true ? 'is-ok' : s.ok[i] === false ? 'is-bad' : '');
      if (i === s.idx && s.ok[i] !== undefined) c += s.ok[i] ? ' is-ok' : ' is-bad';
      return h('li', { class: c });
    }));
  }

  function celebrate(partId, final) {
    var svg = K.svg('svg', { class: 'cel-svg', viewBox: '0 0 140 140', width: 140, height: 140, 'aria-hidden': 'true', focusable: 'false' });
    svg.appendChild(K.svg('circle', { cx: 70, cy: 70, r: 46, class: 'cel-ring r1' }));
    svg.appendChild(K.svg('circle', { cx: 70, cy: 70, r: 46, class: 'cel-ring r2' }));
    var g = K.svg('g', { class: 'cel-st' });
    g.appendChild(K.svg('circle', { cx: 70, cy: 70, r: 38, class: final ? 'cel-c is-final' : 'cel-c' }));
    g.appendChild(K.svg('path', { d: 'M52 71l12 12 25-26', class: 'cel-k' }));
    svg.appendChild(g);
    return h('div', { class: 'celebrate', style: V.partVars(partId) }, svg);
  }

  /**
   * Obecná obrazovka testu.
   * cfg = {key, kind, mid, title, backHref, backLabel, part, available(), locked(), intro(start), results(s, info), docTitle}
   */
  function quizScreen(cfg) {
    var main = h('main', { id: 'main', class: 'page page-quiz' });
    var top = V.topbar({ back: cfg.backHref, backLabel: cfg.backLabel, backIcon: 'close', title: cfg.title, titleTag: 'p', cls: 'topbar-quiz' });
    var el = V.screen('scr-quiz', cfg.part, top, main);
    var s = null;

    if (pending && pending.key === cfg.key) {
      s = restore(pending);
      pending = null;
    } else {
      s = sessions[cfg.key] || null;
      if (s && s.phase === 'done') { delete sessions[cfg.key]; s = null; }
    }

    function focusEl(x) {
      if (!x) return;
      if (!x.hasAttribute('tabindex') && !/^(A|BUTTON|INPUT|TEXTAREA)$/.test(x.tagName)) x.setAttribute('tabindex', '-1');
      try { x.focus({ preventScroll: true }); } catch (e) { x.focus(); }
    }
    function toTop() { window.scrollTo(0, 0); }

    function start() {
      s = newSession(cfg.key, cfg.kind, cfg.mid);
      active = s;
      if (!s.items.length) { showEmpty(); return; }
      showQuestion(true);
    }
    function showEmpty() {
      main.replaceChildren(V.empty('Otázky se nepodařilo připravit', 'Zkus to prosím později.', [V.btn(cfg.backHref, 'Zpět', 'btn-primary')]));
      K.ui.swapped();
    }

    function showIntro() {
      active = null;
      if (!cfg.available()) { main.replaceChildren(cfg.locked()); return; }
      main.replaceChildren(cfg.intro(start));
    }

    function showQuestion(focus) {
      active = s;
      var i = s.idx, q = inst(s, i);
      if (!q) { // otázka se nedá sestavit (změněný obsah) → přeskoč
        s.ok[i] = false; s.resp[i] = null;
        return advance();
      }
      var total = s.items.length;
      var isLast = i === total - 1;
      // „Otázka 1 z 5“ je nadpis obrazovky (h1), text otázky pod ním je h2 – osnova nadpisů bez mezer
      var count = function () { return h('h1', { class: 'qz-count', text: 'Otázka ' + (i + 1) + ' z ' + total }); };
      var head = h('div', { class: 'qz-top' }, count(), dots(s));
      var already = s.ok[i] !== undefined;
      var api = K.quiz.renderQuestion(q, {
        heading: 'h2',
        response: s.resp[i] != null ? s.resp[i] : null,
        onChange: function (r) { s.resp[i] = r; },
        onCheck: function (ok, r) {
          var first = s.ok[i] === undefined;
          s.resp[i] = r; s.ok[i] = ok; s.phase = 'fb';
          if (first) recordAnswer(s, i, ok);
          head.replaceChildren(count(), dots(s));
          K.blocks.enhanceTerms(api.el);
          var nextBtn = h('button', { type: 'button', class: 'btn btn-primary btn-block btn-go qz-next', on: { click: advance } },
            h('span', { text: isLast ? 'Zobrazit výsledek' : 'Další otázka' }), icon('next', 20));
          api.after.appendChild(nextBtn);
          if (!already) {
            var fb = api.el.querySelector('.q-fb');
            if (fb && fb.getBoundingClientRect().bottom > window.innerHeight) fb.scrollIntoView({ block: 'nearest', behavior: reduceMotion() ? 'auto' : 'smooth' });
            focusEl(nextBtn);
          }
        }
      });
      main.replaceChildren(h('div', { class: 'quiz' }, head, api.el));
      K.ui.swapped();
      K.blocks.enhanceTerms(main);
      if (already) { api.check(); }
      if (focus) { toTop(); focusEl(api.heading); }
    }

    function advance() {
      if (s.idx < s.items.length - 1) {
        s.idx += 1;
        s.phase = 'q';
        showQuestion(true);
      } else {
        s.phase = 'done';
        showResults(true);
      }
    }

    function showResults(focus) {
      active = s;
      var info = record(s);
      var node = cfg.results(s, info, function again() { start(); });
      var review = reviewList(s);
      main.replaceChildren(h('div', { class: 'results' }, node, review));
      K.ui.swapped();
      K.blocks.enhanceTerms(main);
      if (focus) { toTop(); focusEl(main.querySelector('[data-focus]') || main.querySelector('h1')); }
    }

    function render() {
      if (!s) showIntro();
      else if (s.phase === 'done') showResults(false);
      else showQuestion(false);
    }

    render();
    return {
      el: el,
      title: cfg.docTitle,
      destroy: function () { if (active === s) active = null; }
    };
  }

  function reviewList(s) {
    return h('section', { class: 'review', 'aria-labelledby': 'rv-t' },
      h('h2', { id: 'rv-t', text: 'Přehled odpovědí' }),
      h('ol', { class: 'rv-list', role: 'list' }, s.items.map(function (it, i) {
        var q = inst(s, i);
        var ok = !!s.ok[i];
        if (!q) return h('li', { class: 'rv is-bad' }, h('p', { text: 'Otázka ' + (i + 1) + ' se nedala zobrazit.' }));
        var m = s.kind !== 'module' ? K.getModule(it.m) : null;
        return h('li', { class: 'rv ' + (ok ? 'is-ok' : 'is-bad') },
          h('p', { class: 'rv-head' }, h('span', { class: 'rv-ico' }, icon(ok ? 'check' : 'x', 16)),
            h('span', { text: 'Otázka ' + (i + 1) + (ok ? ' · správně' : ' · špatně') + (m ? ' · ' + m.title : '') })),
          h('div', { class: 'rv-q', html: q.q }),
          h('p', { class: 'rv-a' }, h('span', { class: 'rv-k', text: 'Tvoje odpověď: ' }), h('span', { html: K.quiz.responseHtml(q, s.resp[i]) })),
          ok ? null : h('p', { class: 'rv-c' }, h('span', { class: 'rv-k', text: 'Správně: ' }), h('span', { html: K.quiz.correctHtml(q) })),
          q.explain ? h('div', { class: 'rv-x', html: q.explain }) : null);
      })));
  }

  function restore(d) {
    if (!d || !Array.isArray(d.items)) return null;
    var s = {
      key: d.key, kind: d.kind, mid: d.mid || null, seed: d.seed >>> 0, mode: d.mode || null, t: d.t || Date.now(),
      items: d.items.filter(function (it) { return it && typeof it.m === 'string' && typeof it.q === 'string'; }).map(function (it) { return { m: it.m, q: it.q, s: it.s >>> 0 }; }),
      idx: d.idx | 0,
      resp: Array.isArray(d.resp) ? d.resp.slice() : [],
      ok: Array.isArray(d.ok) ? d.ok.map(function (x) { return x === true ? true : x === false ? false : undefined; }) : [],
      phase: d.phase === 'done' ? 'done' : (d.phase === 'fb' ? 'fb' : 'q'),
      recorded: !!d.recorded, info: d.info || null, wasWrong: Array.isArray(d.wasWrong) ? d.wasWrong : null
    };
    if (!s.items.length) return null;
    s.idx = Math.max(0, Math.min(s.idx, s.items.length - 1));
    sessions[s.key] = s;
    return s;
  }

  /* ================= Mini-test lekce ================= */
  K.views.test = function (r) {
    var m = K.getModule(r.id);
    if (!m) return K.views.module({ view: 'module', id: r.id });
    var pool = K.prog.pool(m);
    var nQ = Math.min(5, pool.length), pm = K.quiz.passMark(nQ);
    return quizScreen({
      key: 'test-' + m.id, kind: 'module', mid: m.id, part: m.part,
      title: 'Mini-test · ' + m.title, docTitle: 'Mini-test · ' + m.title,
      backHref: '#lekce-' + m.id, backLabel: 'Přerušit test a vrátit se na přehled lekce',
      available: function () { return K.prog.testAvailable(m); },
      locked: function () {
        var unlocked = K.prog.unlocked(m), n = K.prog.nextUnseen(m);
        return h('div', { class: 'qz-intro' },
          h('p', { class: 'kicker', text: 'Lekce ' + V.moduleNo(m) + ' · ' + m.title }),
          h('h1', { tabindex: '-1', text: 'Mini-test' }),
          !pool.length ? h('p', { class: 'lead', text: 'Otázky k této lekci se teprve připravují.' })
            : h('p', { class: 'lead', text: unlocked ? 'Mini-test se odemkne, až projdeš všechny kroky lekce.' : 'Tahle lekce je zatím zamčená.' }),
          h('div', { class: 'row-btns' },
            unlocked && n ? V.btn('#lekce-' + m.id + '-' + n, n === K.prog.totalSteps(m) ? 'Na shrnutí lekce' : 'Pokračovat krokem ' + n, 'btn-primary') : V.btn('#lekce-' + m.id, 'Na přehled lekce', 'btn-primary'),
            V.btn('#prehled', 'Zpět na mapu', 'btn-ghost')));
      },
      intro: function (start) {
        var q = K.prog.quiz(m);
        return h('div', { class: 'qz-intro' },
          h('p', { class: 'kicker', text: 'Lekce ' + V.moduleNo(m) + ' · ' + m.title }),
          h('h1', { tabindex: '-1', text: 'Mini-test' }),
          h('p', { class: 'lead', text: V.questionsWord(nQ) + '. Na splnění potřebuješ aspoň ' + pm + ' správně.' }),
          h('ul', { class: 'facts', role: 'list' },
            h('li', null, V.station(18, 'open'), h('span', { text: 'Otázky se pokaždé losují znovu, čísla ve výpočtech se mění.' })),
            h('li', null, V.station(18, 'open'), h('span', { text: 'Po každé odpovědi hned uvidíš vysvětlení.' })),
            h('li', null, V.station(18, 'open'), h('span', { text: 'Počítat můžeš na papíře nebo v kalkulačce.' }))),
          q && q.n ? h('p', { class: 'muted', text: 'Tvůj nejlepší výsledek: ' + K.fmt.short(q.best) + '/' + (q.hist.length ? q.hist[q.hist.length - 1].of : nQ) + (q.passedAt ? ' · splněno' : '') }) : null,
          h('button', { type: 'button', class: 'btn btn-primary btn-block btn-go', on: { click: start } }, h('span', { text: 'Začít test' }), icon('play', 18)));
      },
      results: function (s, info, again) {
        var next = info.next;
        var nextBtn = next ? V.btn('#lekce-' + next.id, 'Další lekce', 'btn-primary')
          : (K.prog.finalAvailable() ? V.btn('#zaverecny-test', 'Na závěrečný test', 'btn-primary') : V.btn('#prehled', 'Zpět na mapu', 'btn-primary'));
        var againBtn = h('button', { type: 'button', class: 'btn ' + (info.pass ? 'btn-ghost' : 'btn-primary'), on: { click: again }, text: 'Zkusit znovu' });
        return h('div', { class: 'res-head' },
          info.pass ? celebrate(m.part) : null,
          h('p', { class: 'score', 'aria-hidden': 'true' }, h('span', { class: 'score-n', text: String(info.score) }), h('span', { class: 'score-of', text: '/ ' + info.total })),
          h('h1', { tabindex: '-1', 'data-focus': '', text: info.pass ? (info.firstPass ? 'Stanice splněna!' : 'Splněno!') : 'Tentokrát to nevyšlo' }),
          h('p', { class: 'sr-only', text: 'Výsledek ' + info.score + ' z ' + info.total + '.' }),
          h('p', { class: 'lead' }, info.pass
            ? ['Lekce „' + m.title + '“ je hotová.', info.unlocked ? [' Odemkla se další stanice: ', h('strong', { text: info.unlocked.title }), '.'] : '']
            : 'Na splnění potřebuješ aspoň ' + K.quiz.passMark(info.total) + ' správně. Projdi si vysvětlení níž a zkus to znovu, otázky se vylosují nové.'),
          h('div', { class: 'row-btns' },
            info.pass ? [nextBtn, againBtn] : [againBtn, V.btn('#lekce-' + m.id, 'Zpět na lekci', 'btn-ghost')],
            V.btn('#prehled', 'Na mapu', 'btn-ghost')));
      }
    });
  };

  /* ================= Závěrečný test ================= */
  K.views.final = function () {
    var mods = K.modules || [];
    var withPool = mods.filter(function (m) { return K.prog.pool(m).length; });
    var total = withPool.length * 2, pm = K.quiz.passMark(total || 1);
    var lastPart = mods.length ? (mods[mods.length - 1].part || 'C') : 'C';
    return quizScreen({
      key: 'final', kind: 'final', part: lastPart,
      title: 'Závěrečný test', docTitle: 'Závěrečný test',
      backHref: '#prehled', backLabel: 'Přerušit test a vrátit se na mapu',
      available: function () { return K.prog.finalAvailable() && total > 0; },
      locked: function () {
        var st = K.prog.stats();
        return h('div', { class: 'qz-intro' },
          h('h1', { tabindex: '-1', text: 'Závěrečný test' }),
          h('p', { class: 'lead', text: mods.length ? 'Odemkne se, až splníš mini-testy všech lekcí. Zatím máš hotovo ' + st.done + ' z ' + V.lessonsWord(st.total) + '.' : 'Lekce se teprve připravují.' }),
          h('div', { class: 'row-btns' }, V.btn('#prehled', 'Zpět na mapu', 'btn-primary')));
      },
      intro: function (start) {
        var f = K.store.get().final;
        return h('div', { class: 'qz-intro' },
          h('h1', { tabindex: '-1', text: 'Závěrečný test' }),
          h('p', { class: 'lead', text: V.questionsWord(total) + ', dvě z každé lekce. Na splnění potřebuješ ' + pm + ' správně.' }),
          h('ul', { class: 'facts', role: 'list' },
            h('li', null, V.station(18, 'open'), h('span', { text: 'Počítej asi s 20–30 minutami.' })),
            h('li', null, V.station(18, 'open'), h('span', { text: 'Test můžeš přerušit, rozpracované odpovědi zůstanou, dokud stránku nezavřeš.' }))),
          f.n ? h('p', { class: 'muted', text: 'Tvůj nejlepší výsledek: ' + K.fmt.short(f.best) + '/' + total + (f.passedAt ? ' · splněno' : '') }) : null,
          h('button', { type: 'button', class: 'btn btn-primary btn-block btn-go', on: { click: start } }, h('span', { text: 'Začít závěrečný test' }), icon('play', 18)));
      },
      results: function (s, info, again) {
        return h('div', { class: 'res-head' },
          info.pass ? celebrate(lastPart, true) : null,
          h('p', { class: 'score', 'aria-hidden': 'true' }, h('span', { class: 'score-n', text: String(info.score) }), h('span', { class: 'score-of', text: '/ ' + info.total })),
          h('h1', { tabindex: '-1', 'data-focus': '', text: info.pass ? 'Kurz dokončen!' : 'Ještě to nevyšlo' }),
          h('p', { class: 'sr-only', text: 'Výsledek ' + info.score + ' z ' + info.total + '.' }),
          h('p', { class: 'lead', text: info.pass
            ? 'Gratulujeme, máš za sebou celou trasu od základů až po praxi. Laboratoř a slovník ti zůstávají k dispozici.'
            : 'Na splnění potřebuješ ' + K.quiz.passMark(info.total) + ' správně. Podívej se, které lekce ti dělaly potíže, a zkus to znovu.' }),
          h('div', { class: 'row-btns' },
            info.pass ? V.btn('#laborator', 'Do laboratoře', 'btn-primary') : h('button', { type: 'button', class: 'btn btn-primary', on: { click: again }, text: 'Zkusit znovu' }),
            info.pass ? h('button', { type: 'button', class: 'btn btn-ghost', on: { click: again }, text: 'Zkusit znovu' }) : V.btn('#procvicovani', 'Procvičovat chyby', 'btn-ghost'),
            V.btn('#prehled', 'Na mapu', 'btn-ghost')));
      }
    });
  };

  /* ================= Procvičování ================= */
  K.views.practice = function () {
    var wrong = K.prog.wrongList();
    var passed = (K.modules || []).filter(function (m) { return K.prog.passed(m) && K.prog.pool(m).length; });
    var mode = wrong.length ? 'wrong' : (passed.length ? 'mix' : 'none');
    var n = mode === 'wrong' ? Math.min(10, wrong.length) : 10;
    var screen = quizScreen({
      key: 'practice', kind: 'practice', part: 'C',
      title: 'Procvičování', docTitle: 'Procvičování',
      backHref: '#prehled', backLabel: 'Zpět na mapu',
      available: function () { return mode !== 'none'; },
      locked: function () {
        var ct = K.prog.continueTarget();
        return h('div', { class: 'qz-intro' },
          h('h1', { tabindex: '-1', text: 'Procvičování' }),
          h('p', { class: 'lead', text: 'Zatím tu nic není. Jakmile uděláš první mini-test, najdeš tu otázky, které ti nešly, nebo mix z hotových lekcí.' }),
          h('div', { class: 'row-btns' }, ct ? V.btn('#' + ct.route, 'Pokračovat v kurzu', 'btn-primary') : V.btn('#prehled', 'Zpět na mapu', 'btn-primary')));
      },
      intro: function (start) {
        return h('div', { class: 'qz-intro' },
          h('h1', { tabindex: '-1', text: 'Procvičování' }),
          mode === 'wrong'
            ? h('p', { class: 'lead', text: 'Máš ' + V.questionsWord(wrong.length) + ', které ti minule nešly. Zkus ' + (n < wrong.length ? 'posledních ' + n : (wrong.length === 1 ? 'ji' : 'je')) + ' znovu, čísla ve výpočtech se změní.' })
            : h('p', { class: 'lead', text: 'Teď nemáš žádné chyby k opakování. Procvič si náhodný mix otázek z hotových lekcí.' }),
          h('p', { class: 'muted', text: 'Správná odpověď otázku ze seznamu chyb vyřadí. Do výsledků lekcí se procvičování nepočítá.' }),
          h('button', { type: 'button', class: 'btn btn-primary btn-block btn-go', on: { click: function () { start(); } } }, h('span', { text: 'Začít procvičovat' }), icon('play', 18)));
      },
      results: function (s, info, again) {
        var wrongNow = K.prog.wrongList().length;
        return h('div', { class: 'res-head' },
          h('p', { class: 'score', 'aria-hidden': 'true' }, h('span', { class: 'score-n', text: String(info.score) }), h('span', { class: 'score-of', text: '/ ' + info.total })),
          h('h1', { tabindex: '-1', 'data-focus': '', text: info.score === info.total ? 'Bez chyby!' : 'Hotovo' }),
          h('p', { class: 'sr-only', text: 'Výsledek ' + info.score + ' z ' + info.total + '.' }),
          h('p', { class: 'lead', text: (info.wrongBefore ? 'Opraveno ' + info.fixed + ' z ' + info.wrongBefore + '. ' : '') +
            (wrongNow ? 'V seznamu chyb zbývá ' + V.questionsWord(wrongNow) + '.' : 'Seznam chyb je prázdný.') }),
          h('div', { class: 'row-btns' },
            h('button', { type: 'button', class: 'btn btn-primary', on: { click: again }, text: 'Procvičit znovu' }),
            V.btn('#prehled', 'Na mapu', 'btn-ghost')));
      }
    });
    return screen;
  };

  /* ---------------- Hot reload + ladění ---------------- */
  K.quizState = {
    snapshot: function () {
      var s = active;
      if (!s) return null;
      return { key: s.key, kind: s.kind, mid: s.mid, seed: s.seed, mode: s.mode, t: s.t, items: s.items, idx: s.idx,
        resp: s.resp, ok: s.ok.map(function (x) { return x === undefined ? null : x; }), phase: s.phase,
        recorded: s.recorded, info: s.info || null, wasWrong: s.wasWrong || null };
    },
    restore: function (d) { if (d && typeof d === 'object' && typeof d.key === 'string') pending = d; },
    active: function () { return active; },
    reset: function () { sessions = {}; active = null; pending = null; }
  };

  K.debug = K.debug || {};
  /** Rozpracovaný test i se správnými odpověďmi (jen pro testy). */
  K.debug.quiz = function () {
    var s = active;
    if (!s) return null;
    return { kind: s.kind, idx: s.idx, phase: s.phase, total: s.items.length, items: s.items,
      questions: s.items.map(function (_, i) { var q = inst(s, i); return q ? { type: q.type, answer: q.answer, answers: q.answers, options: q.options, unit: q.unit } : null; }) };
  };
  K.debug.question = function () { return active ? inst(active, active.idx) : null; };
  K.debug.correct = function () { var q = K.debug.question(); return q ? K.quiz.correctResponse(q) : null; };
})();
