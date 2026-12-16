/*
 * Kurz opcí — společné stavební kameny obrazovek (K.v) a registr obrazovek (K.views).
 * Každá obrazovka je funkce (route) → {el, title, focus?, mount?, destroy?, refreshable?, onArrow?}.
 */
(function () {
  'use strict';
  var K = window.Kurz;
  var h = K.h;
  var icon = K.ui.icon;

  K.views = K.views || {};

  var ON_PART = { A: '#ffffff', B: '#0b0d10', C: '#ffffff' };

  var V = {
    h: h,
    icon: icon,
    plural: K.ui.plural,

    /** CSS proměnné barvy části (linky): --part, --on-part */
    partVars: function (partId) {
      var p = K.getPart(partId || 'A');
      return { '--part': p.color, '--on-part': ON_PART[p.id] || '#ffffff' };
    },
    partOf: function (m) { return K.getPart((m && m.part) || 'A'); },
    moduleNo: function (m) { return K.prog.index(m.id) + 1; },

    /** Obal obrazovky. */
    screen: function (cls, partId) {
      var el = h('div', { class: 'screen ' + (cls || ''), style: partId ? V.partVars(partId) : null });
      for (var i = 2; i < arguments.length; i++) if (arguments[i]) el.appendChild(arguments[i]);
      return el;
    },

    /**
     * Horní lišta: {back:'#route', backLabel, title, sub, right, progress}
     * title je h1 (malý), hlavní nadpis obsahu je pak h2.
     */
    topbar: function (o) {
      var row = h('div', { class: 'tb-row' },
        o.back ? h('a', { class: 'icon-btn tb-back', href: o.back, 'aria-label': o.backLabel || 'Zpět' }, icon(o.backIcon || 'back', 22)) : null,
        h('div', { class: 'tb-text' },
          h(o.titleTag || 'p', { class: 'tb-title', text: o.title || '' }),
          o.sub ? h('p', { class: 'tb-sub', text: o.sub }) : null),
        o.right || null);
      return h('header', { class: 'topbar' + (o.cls ? ' ' + o.cls : '') }, h('div', { class: 'tb-in' }, row, o.progress || null));
    },

    /** Patička: upozornění + stav ukládání. */
    footer: function () {
      return h('footer', { class: 'foot' }, h('div', { class: 'foot-in' },
        h('p', { class: 'foot-disc', text: 'Vzdělávací kurz, ne investiční doporučení.' }),
        V.syncLine('foot-sync')));
    },

    /** Řádek se stavem ukládání; aktualizuje se sám. */
    syncLine: function (cls) {
      return h('p', { class: 'sync-line ' + (cls || '') },
        h('span', { class: 'sync-dot', 'aria-hidden': 'true' }),
        h('span', { 'data-sync-text': '', text: K.sync.text() }));
    },

    /** Odkaz vypadající jako tlačítko. */
    btn: function (href, label, cls, extra) {
      return h('a', Object.assign({ class: 'btn ' + (cls || 'btn-primary'), href: href }, extra || {}), label);
    },

    minutes: function (m) { return (m && m.minutes ? m.minutes : 20) + ' min'; },

    stepsWord: function (n) { return n + ' ' + V.plural(n, 'krok', 'kroky', 'kroků'); },
    questionsWord: function (n) { return n + ' ' + V.plural(n, 'otázka', 'otázky', 'otázek'); },
    lessonsWord: function (n) { return n + ' ' + V.plural(n, 'lekce', 'lekce', 'lekcí'); },

    /** Stav modulu pro mapu a přehledy. */
    modState: function (m) {
      if (K.prog.passed(m)) return 'passed';
      return K.prog.unlocked(m) ? 'open' : 'locked';
    },

    /** Text odkazu „Pokračovat“ (druhý řádek). */
    targetLabel: function (t) {
      if (!t) return '';
      var m = t.mid ? K.getModule(t.mid) : null;
      if (t.kind === 'step' && m) {
        var N = K.prog.totalSteps(m);
        return 'Lekce ' + V.moduleNo(m) + ' · ' + (t.n === N ? 'shrnutí' : 'krok ' + t.n + ' z ' + N) + ' · ' + m.title;
      }
      if (t.kind === 'module' && m) return 'Lekce ' + V.moduleNo(m) + ' · ' + m.title;
      if (t.kind === 'test' && m) return 'Mini-test · ' + m.title;
      if (t.kind === 'final') return 'Závěrečný test';
      return 'Laboratoř';
    },

    /** Malá „stanice“ jako ikona (SVG), např. pro odrážky a oslavu. */
    station: function (size, state) {
      var s = size || 18, r = s / 2 - 2;
      var svg = K.svg('svg', { width: s, height: s, viewBox: '0 0 ' + s + ' ' + s, 'aria-hidden': 'true', focusable: 'false', class: 'st-ico is-' + (state || 'open') });
      svg.appendChild(K.svg('circle', { cx: s / 2, cy: s / 2, r: r, class: 'st-ico-c' }));
      if (state === 'passed') svg.appendChild(K.svg('path', { d: 'M' + (s * 0.3) + ' ' + (s * 0.52) + 'l' + (s * 0.14) + ' ' + (s * 0.14) + 'l' + (s * 0.26) + ' -' + (s * 0.3), class: 'st-ico-k' }));
      return svg;
    },

    /** Prázdný stav (žádný obsah). */
    empty: function (title, text, actions) {
      return h('section', { class: 'empty card' },
        h('h2', { text: title }),
        text ? h('p', { text: text }) : null,
        actions ? h('div', { class: 'row-btns' }, actions) : null);
    },

    focusHeading: function (root) {
      return root.querySelector('[data-focus]') || root.querySelector('h1') || root.querySelector('h2');
    }
  };

  /* Živá aktualizace stavu synchronizace ve všech řádcích. */
  K.on('sync', function () {
    var t = K.sync.text();
    document.querySelectorAll('[data-sync-text]').forEach(function (el) { el.textContent = t; });
    document.documentElement.setAttribute('data-sync', K.sync.status());
  });

  K.v = V;
})();
