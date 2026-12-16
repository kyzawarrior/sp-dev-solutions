/*
 * Kurz opcí — domovská obrazovka: mapa metra (stanice = lekce), Pokračovat, statistiky, odkazy.
 */
(function () {
  'use strict';
  var K = window.Kurz;
  var V = K.v;
  var h = K.h;
  var icon = K.ui.icon;

  /* ---------------- Data stanic ---------------- */
  function quizOf(m) {
    var q = K.prog.quiz(m);
    if (!q) return null;
    var of = q.hist.length ? q.hist[q.hist.length - 1].of : Math.min(5, K.prog.pool(m).length);
    return { best: q.best, n: q.n, of: of || 5 };
  }
  function subLine(m, state) {
    var parts = [V.minutes(m)];
    var q = quizOf(m);
    if (state === 'locked') parts.push('zamčeno');
    else if (q && q.n) parts.push('test ' + K.fmt.short(q.best) + '/' + q.of);
    else {
      var seen = K.prog.seenCount(m);
      if (seen > 0) parts.push(seen + ' z ' + K.prog.totalSteps(m) + ' kroků');
    }
    return parts.join(' · ');
  }
  function finalCount() {
    return (K.modules || []).filter(function (m) { return K.prog.pool(m).length; }).length * 2;
  }
  function stationsData() {
    var mods = K.modules || [];
    var ct = K.prog.continueTarget();
    var curMid = ct && ct.mid ? ct.mid : null;
    var out = mods.map(function (m, i) {
      var state = V.modState(m);
      return {
        kind: 'module', id: m.id, part: m.part || 'A', title: m.title || m.id, sub: subLine(m, state),
        state: state, current: m.id === curMid, href: '#lekce-' + m.id, no: i + 1
      };
    });
    if (mods.length) {
      var f = K.store.get().final;
      var fs = K.prog.finalPassed() ? 'passed' : (K.prog.finalAvailable() ? 'open' : 'locked');
      var total = finalCount();
      var sub = fs === 'passed' ? 'splněno ' + K.fmt.short(f.best) + '/' + total
        : fs === 'locked' ? V.questionsWord(total) + ' · zamčeno'
          : (f.n ? V.questionsWord(total) + ' · zatím ' + K.fmt.short(f.best) + '/' + total : V.questionsWord(total));
      out.push({
        kind: 'final', id: 'final', part: out[out.length - 1].part, title: 'Závěrečný test', sub: sub,
        state: fs, current: !!(ct && ct.kind === 'final'), href: '#zaverecny-test'
      });
    }
    out.forEach(function (s, i) { s.partStart = i === 0 || out[i - 1].part !== s.part; });
    return out;
  }

  /* ---------------- Mapa metra ---------------- */
  var SR_STATE = { passed: 'Splněno.', open: 'Otevřeno.', locked: 'Zamčeno.' };

  function buildMap(stations) {
    var nav = h('nav', { class: 'map', 'aria-label': 'Mapa kurzu' });
    var lines = h('div', { class: 'map-lines', 'aria-hidden': 'true' });
    var list = h('ol', { class: 'map-list', role: 'list' });
    var tagsBox = h('div', { class: 'map-tags', 'aria-hidden': 'true' });
    nav.appendChild(lines);
    nav.appendChild(list);
    nav.appendChild(tagsBox);

    var labels = stations.map(function (s) {
      var part = K.getPart(s.part);
      var a = h('a', {
        class: 'map-st is-' + s.state + (s.current ? ' is-current' : '') + (s.kind === 'final' ? ' is-final' : ''),
        href: s.href, 'aria-current': s.current ? 'step' : null
      },
      s.partStart && s.kind !== 'final' ? h('span', { class: 'sr-only', text: 'Část ' + part.id + ', ' + part.title + '. ' }) : null,
      s.current ? h('span', { class: 'map-here', text: 'Jsi tady' }) : null,
      h('span', { class: 'map-t' }, s.kind === 'module' ? h('span', { class: 'sr-only', text: 'Lekce ' + s.no + ': ' }) : null, s.title),
      h('span', { class: 'map-s', text: s.sub }),
      h('span', { class: 'sr-only', text: ' ' + SR_STATE[s.state] }));
      list.appendChild(h('li', null, a));
      return a;
    });

    var tags = [];
    stations.forEach(function (s, i) {
      if (!s.partStart) return;
      var p = K.getPart(s.part);
      var el = h('span', { class: 'map-tag', style: V.partVars(p.id), text: p.title });
      tagsBox.appendChild(el);
      tags.push({ i: i, el: el });
    });

    nav.style.height = (stations.length * 52 + 40) + 'px';
    var lastW = 0, ro = null;

    function layout(force) {
      var W = nav.clientWidth;
      if (!W || (W === lastW && !force)) return;
      lastW = W;
      var alt = W < 560;
      nav.classList.toggle('is-alt', alt);
      nav.classList.toggle('is-single', !alt);
      var S = alt ? 12 : 14;                 // polovina posunu linky mezi částmi
      var RN = 10, RC = 15, GAP = 10;         // poloměr stanice, aktuální stanice, mezera k popisku
      var cx = alt ? Math.round(W / 2) : Math.round(Math.min(176, Math.max(124, W * 0.27)));
      var xR = cx + S + RC + GAP;             // začátek pravých popisků
      var xL = cx - S - RC - GAP;             // konec levých popisků
      var wR = Math.max(80, W - xR), wL = Math.max(80, xL);
      var n = stations.length;

      // části → x linky (střídavě vlevo/vpravo od osy → 45° ohyb)
      var partOrder = [];
      stations.forEach(function (s) { if (partOrder.indexOf(s.part) < 0) partOrder.push(s.part); });
      function X(part) { return cx + (partOrder.indexOf(part) % 2 ? S : -S); }

      // strany popisků: střídají se; na hranici části zůstává strana (druhá strana je pro jmenovku části)
      var side = [];
      for (var i = 0; i < n; i++) {
        if (!alt) side[i] = 'R';
        else if (i === 0) side[i] = 'R';
        else side[i] = stations[i].partStart ? side[i - 1] : (side[i - 1] === 'R' ? 'L' : 'R');
      }
      function opp(sd) { return sd === 'R' ? 'L' : 'R'; }

      labels.forEach(function (a, j) {
        a.classList.toggle('side-l', side[j] === 'L');
        a.classList.toggle('side-r', side[j] === 'R');
        a.style.width = (side[j] === 'R' ? wR : wL) + 'px';
        a.style.left = (side[j] === 'R' ? xR : 0) + 'px';
        a.style.top = '0px';
      });
      var tagSide = {};
      tags.forEach(function (t) {
        var sd = alt ? opp(side[t.i]) : 'L';
        tagSide[t.i] = sd;
        t.side = sd;
        t.el.style.maxWidth = (sd === 'R' ? wR : wL) - 4 + 'px';
        t.el.classList.toggle('side-l', sd === 'L');
        t.el.classList.toggle('side-r', sd === 'R');
      });
      var hs = labels.map(function (a) { return a.offsetHeight; });
      tags.forEach(function (t) { t.h = t.el.offsetHeight; t.w = t.el.offsetWidth; });
      function tagAt(i) { for (var k = 0; k < tags.length; k++) if (tags[k].i === i) return tags[k]; return null; }

      var PAD = 10, VGAP = 6, MIN_ALT = 26;
      var y = [], lastB = { L: -1e9, R: -1e9 };
      var t0 = tagAt(0);
      var y0 = PAD + Math.max(hs[0] / 2, RC + 4, t0 ? t0.h / 2 : 0);
      y[0] = y0;
      lastB[side[0]] = y0 + hs[0] / 2;
      if (t0) { t0.y = y0; lastB[t0.side] = Math.max(lastB[t0.side], y0 + t0.h / 2); }
      for (i = 1; i < n; i++) {
        var sd = side[i];
        var yi = y[i - 1] + (alt ? MIN_ALT : 2 * RN + 8);
        var tg = stations[i].partStart ? tagAt(i) : null;
        if (stations[i].partStart) {
          yi = Math.max(yi, y[i - 1] + 4 * S + 2 * RC);          // místo pro 45° ohyb
          if (tg) yi = Math.max(yi, 2 * (lastB[tg.side] + VGAP + tg.h / 2) - y[i - 1]);
        }
        yi = Math.max(yi, lastB[sd] + VGAP + hs[i] / 2);
        y[i] = yi;
        lastB[sd] = yi + hs[i] / 2;
        if (tg) { tg.y = (y[i - 1] + yi) / 2; lastB[tg.side] = Math.max(lastB[tg.side], tg.y + tg.h / 2); }
      }
      var H = Math.ceil(Math.max(lastB.L, lastB.R, y[n - 1] + RC + 6) + PAD);

      // popisky a jmenovky
      labels.forEach(function (a, j) { a.style.top = Math.round(y[j] - hs[j] / 2) + 'px'; });
      tags.forEach(function (t) {
        t.el.style.top = Math.round(t.y - t.h / 2) + 'px';
        t.el.style.left = (t.side === 'R' ? xR + 4 : Math.max(0, xL - t.w - 4)) + 'px';
      });
      nav.style.height = H + 'px';

      // SVG: linka + stanice
      var svg = K.svg('svg', { class: 'map-svg', width: W, height: H, viewBox: '0 0 ' + W + ' ' + H, focusable: 'false' });
      var gl = K.svg('g', { class: 'map-line' });
      svg.appendChild(gl);
      function stroke(d, part, faded) {
        gl.appendChild(K.svg('path', { d: d, class: 'map-seg' + (faded ? ' is-faded' : ''), style: { stroke: K.getPart(part).color } }));
      }
      for (i = 1; i < n; i++) {
        var a0 = stations[i - 1], b0 = stations[i];
        var xa = X(a0.part), xb = X(b0.part), ya = y[i - 1], yb = y[i];
        var faded = b0.state === 'locked';
        if (xa === xb) stroke('M' + xa + ' ' + ya + 'V' + yb, b0.part, faded);
        else {
          var dx = Math.abs(xb - xa), mid = (ya + yb) / 2, y1 = mid - dx / 2, y2 = mid + dx / 2;
          // úseky se nepřekrývají (useknuté konce), aby průsvitná linka neměla tmavší místa;
          // barva se mění rovným řezem těsně před ohybem
          stroke('M' + xa + ' ' + ya + 'V' + (y1 - 1), a0.part, faded);
          stroke('M' + xa + ' ' + (y1 - 1) + 'V' + y1 + 'L' + xb + ' ' + y2 + 'V' + yb, b0.part, faded);
        }
      }
      stations.forEach(function (s, j) {
        svg.appendChild(node(s, X(s.part), y[j], s.current ? RC : (s.kind === 'final' ? 13 : RN)));
      });
      lines.replaceChildren(svg);
    }

    function node(s, x, y, r) {
      var c = K.getPart(s.part).color;
      var g = K.svg('g', { class: 'map-node is-' + s.state + (s.current ? ' is-current' : '') + (s.kind === 'final' ? ' is-final' : '') });
      g.addEventListener('click', function () { location.hash = s.href; });
      if (s.current) g.appendChild(K.svg('circle', { cx: x, cy: y, r: r + 7, class: 'map-halo', style: { stroke: c } }));
      if (s.kind === 'final') {
        g.appendChild(K.svg('circle', { cx: x, cy: y, r: r, class: 'map-term' }));
        if (s.state === 'passed') g.appendChild(check(x, y, 'map-check-ink'));
        else if (s.state === 'locked') g.appendChild(lock(x, y));
        else g.appendChild(K.svg('circle', { cx: x, cy: y, r: 4, class: 'map-term-dot' }));
        return g;
      }
      if (s.state === 'passed') {
        g.appendChild(K.svg('circle', { cx: x, cy: y, r: r, class: 'map-st-c', style: { fill: c, stroke: c } }));
        g.appendChild(check(x, y, s.part === 'B' ? 'map-check-dark' : 'map-check'));
      } else if (s.state === 'open') {
        g.appendChild(K.svg('circle', { cx: x, cy: y, r: r - 1.5, class: 'map-st-c is-ring', style: { stroke: c } }));
        if (s.current) g.appendChild(K.svg('circle', { cx: x, cy: y, r: 5, style: { fill: c } }));
      } else {
        g.appendChild(K.svg('circle', { cx: x, cy: y, r: r - 1.5, class: 'map-st-c is-locked' }));
        g.appendChild(lock(x, y));
      }
      return g;
    }
    function check(x, y, cls) {
      return K.svg('path', { d: 'M' + (x - 4.6) + ' ' + (y + 0.3) + 'L' + (x - 1.3) + ' ' + (y + 3.6) + 'L' + (x + 4.8) + ' ' + (y - 3.3), class: cls });
    }
    function lock(x, y) {
      var g = K.svg('g', { class: 'map-lock' });
      g.appendChild(K.svg('rect', { x: x - 4, y: y - 1, width: 8, height: 6, rx: 1.2 }));
      g.appendChild(K.svg('path', { d: 'M' + (x - 2.4) + ' ' + (y - 1) + 'V' + (y - 2.6) + 'a2.4 2.4 0 0 1 4.8 0V' + (y - 1) }));
      return g;
    }

    return {
      el: nav,
      mount: function () {
        layout(true);
        if (window.ResizeObserver) {
          ro = new ResizeObserver(function () { layout(false); });
          ro.observe(nav);
        } else window.addEventListener('resize', onResize);
        // popisky se měří – přepočet po načtení písma jen tehdy, když se písmo ještě načítá
        if (document.fonts && document.fonts.ready && document.fonts.status === 'loading') {
          document.fonts.ready.then(function () { if (nav.isConnected) layout(true); });
        }
      },
      destroy: function () {
        if (ro) ro.disconnect();
        window.removeEventListener('resize', onResize);
      },
      relayout: function () { layout(true); }
    };
    function onResize() { layout(false); }
  }

  /* ---------------- Ostatní části domovské obrazovky ---------------- */
  function totalTime() {
    var min = (K.modules || []).reduce(function (s, m) { return s + (m.minutes || 20); }, 0);
    if (min < 90) return 'asi ' + min + ' ' + V.plural(min, 'minuta', 'minuty', 'minut');
    var hrs = Math.round(min / 60);
    return 'asi ' + hrs + ' ' + V.plural(hrs, 'hodina', 'hodiny', 'hodin');
  }
  function isFirstRun() {
    var p = K.store.get();
    if (p.final.n) return false;
    return !Object.keys(p.mods).some(function (id) { var m = p.mods[id]; return m.seen.length || (m.quiz && m.quiz.n); });
  }
  function statusLine(st, ct, first) {
    var mods = K.modules || [];
    if (!mods.length) return 'Lekce se právě připravují.';
    if (first) return V.lessonsWord(mods.length) + ' · ' + totalTime() + ' · postup se ukládá';
    if (st.done === st.total) {
      return K.prog.finalPassed() ? 'Kurz máš hotový. Gratulujeme!' : 'Všechny lekce hotové. Zbývá závěrečný test.';
    }
    return 'Hotovo ' + st.done + ' z ' + V.lessonsWord(st.total) + (st.streak > 1 ? ' · série ' + st.streak + ' ' + V.plural(st.streak, 'den', 'dny', 'dní') : '');
  }
  function howCard() {
    var mods = K.modules;
    var mins = mods.map(function (m) { return m.minutes || 20; });
    var lo = Math.min.apply(null, mins), hi = Math.max.apply(null, mins);
    var range = lo === hi ? lo + ' minutách' : lo + '–' + hi + ' minutách';
    var pm = K.quiz.passMark(5);
    function li(html) { return h('li', null, V.station(18, 'open'), h('span', { html: html })); }
    return h('section', { class: 'how', 'aria-labelledby': 'how-t' },
      h('h2', { id: 'how-t', text: 'Jak kurz funguje' }),
      h('ul', { class: 'how-list', role: 'list' },
        li('<strong>' + K.esc(V.lessonsWord(mods.length)) + '</strong> po ' + K.esc(range) + '. Čteš, zkoušíš grafy a kalkulačky.'),
        li('Po každé lekci <strong>mini-test o 5 otázkách</strong>.'),
        li('<strong>' + pm + ' správně = splněno</strong> a odemkne se další stanice.'),
        li('Postup se <strong>ukládá</strong> sám, můžeš kdykoli odejít.')),
      startBtn('how-go'));
  }
  /** „Začít první lekci“: na telefonu v hlavičce nad mapou, na širokém displeji v kartě „Jak kurz funguje“ (řeší CSS). */
  function startBtn(cls) {
    var m = K.modules[0];
    return h('a', { class: 'btn btn-primary btn-block btn-go ' + cls, href: '#lekce-' + m.id },
      h('span', { class: 'go-txt' },
        h('span', { class: 'go-main', text: 'Začít první lekci' }),
        h('span', { class: 'go-sub', text: 'Lekce 1 · ' + m.title + ' · ' + V.minutes(m) })),
      icon('next', 22));
  }
  function continueBtn(ct) {
    if (!ct) return null;
    var done = ct.kind === 'lab';
    var href = done ? '#procvicovani' : '#' + ct.route;
    return h('a', { class: 'btn btn-primary btn-block btn-go', href: href },
      h('span', { class: 'go-txt' },
        h('span', { class: 'go-main', text: done ? 'Procvičovat' : 'Pokračovat' }),
        h('span', { class: 'go-sub', text: done ? 'Kurz máš hotový, opakuj si otázky' : V.targetLabel(ct) })),
      icon('next', 22));
  }
  function statsRow(st) {
    var avg = st.avgOf5 != null ? K.fmt.num(st.avgOf5, 1) + '/5' : (st.avg != null ? K.fmt.pct(st.avg, 0) : '–');
    function stat(k, v) { return h('div', { class: 'stat' }, h('span', { class: 'k', text: k }), h('span', { class: 'v', text: v })); }
    return h('div', { class: 'home-stats', role: 'group', 'aria-label': 'Tvůj postup' },
      stat('Lekce hotovo', st.done + '/' + st.total),
      stat('Průměrné skóre', avg),
      stat('Série dní', String(st.streak)));
  }
  function linksGrid(st) {
    var terms = Object.keys(K.terms || {}).length;
    function tile(href, ico, title, desc, partId, badge) {
      return h('a', { class: 'tile', href: href, style: V.partVars(partId) },
        h('span', { class: 'tile-ico' }, icon(ico, 22)),
        h('span', { class: 'tile-txt' }, h('span', { class: 'tile-t', text: title }), h('span', { class: 'tile-d', text: desc })),
        badge ? h('span', { class: 'badge', text: String(badge), 'aria-label': badge + ' ' + V.plural(badge, 'otázka', 'otázky', 'otázek') + ' k opakování' }) : null);
    }
    var wrongDesc = st.wrong ? V.questionsWord(st.wrong) + ' k opakování' : 'Opakuj, co ti nešlo';
    return h('nav', { class: 'home-links', 'aria-label': 'Další části kurzu' },
      tile('#laborator', 'lab', 'Laboratoř', 'Všechny nástroje na zkoušení', 'A'),
      tile('#slovnik', 'book', 'Slovník', terms ? terms + ' ' + V.plural(terms, 'pojem', 'pojmy', 'pojmů') : 'Pojmy z kurzu', 'B'),
      tile('#procvicovani', 'repeat', 'Procvičování', wrongDesc, 'C', st.wrong),
      tile('#nastaveni', 'sliders', 'Nastavení', 'Písmo, záloha postupu', null));
  }

  K.views.home = function () {
    var mods = K.modules || [];
    var st = K.prog.stats();
    var ct = K.prog.continueTarget();
    var first = mods.length > 0 && isFirstRun();
    var map = null;

    var head = h('div', { class: 'home-head' },
      h('h1', { tabindex: '-1', text: 'Obchodování s opcemi' }),
      h('p', { class: 'home-status', text: statusLine(st, ct, first) }),
      mods.length ? (first ? startBtn('go-first') : continueBtn(ct)) : null);
    var mapBox = h('section', { class: 'home-map', 'aria-label': 'Mapa kurzu' });
    if (mods.length) {
      map = buildMap(stationsData());
      mapBox.appendChild(map.el);
    } else {
      mapBox.appendChild(V.empty('Lekce se připravují',
        'Obsah kurzu tu bude co nevidět. Mezitím si můžeš vyzkoušet nástroje v laboratoři.',
        [V.btn('#laborator', 'Otevřít laboratoř', 'btn-primary')]));
    }
    var panel = h('div', { class: 'home-panel' },
      first ? howCard() : null,
      mods.length ? statsRow(st) : null,
      linksGrid(st));
    var main = h('main', { id: 'main', class: 'home' }, h('div', { class: 'home-grid' }, head, mapBox, panel));
    return {
      el: V.screen('scr-home', null, main, V.footer()),
      title: '',
      refreshable: true,
      mount: function () { if (map) map.mount(); },
      destroy: function () { if (map) map.destroy(); }
    };
  };

  K.v.buildMap = buildMap;
  K.v.stationsData = stationsData;
})();
