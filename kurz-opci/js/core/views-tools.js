/*
 * Kurz opcí — Laboratoř (#laborator), Slovník (#slovnik), Nastavení (#nastaveni).
 */
(function () {
  'use strict';
  var K = window.Kurz;
  var V = K.v;
  var h = K.h;
  var icon = K.ui.icon;

  function page(cls, title, sub) {
    var main = h('main', { id: 'main', class: 'page ' + cls });
    return { main: main, top: V.topbar({ back: '#prehled', backLabel: 'Zpět na mapu kurzu', title: title, sub: sub || null }) };
  }

  /* ================= Laboratoř ================= */
  function strategyPresets() {
    var o = { S: 100, iv: 0.30, days: 30, r: 0.04 };
    function leg(kind, side, strike, extra) { return K.payoff.bsLeg(kind, side, strike, Object.assign({}, o, extra || {})); }
    var stock = function () { return { kind: 'stock', side: 'long', price: 100, qty: 100 }; };
    return [
      { name: 'Koupený call', legs: [leg('call', 'long', 100)] },
      { name: 'Prodaný call', legs: [leg('call', 'short', 100)] },
      { name: 'Koupený put', legs: [leg('put', 'long', 100)] },
      { name: 'Prodaný put', legs: [leg('put', 'short', 100)] },
      { name: 'Krytý call', legs: [stock(), leg('call', 'short', 105)] },
      { name: 'Ochranný put', legs: [stock(), leg('put', 'long', 95)] },
      { name: 'Bull call spread', legs: [leg('call', 'long', 100), leg('call', 'short', 110)] },
      { name: 'Bear put spread', legs: [leg('put', 'long', 100), leg('put', 'short', 90)] },
      { name: 'Bull put spread', legs: [leg('put', 'short', 95), leg('put', 'long', 90)] },
      { name: 'Bear call spread', legs: [leg('call', 'short', 105), leg('call', 'long', 110)] },
      { name: 'Koupený straddle', legs: [leg('call', 'long', 100), leg('put', 'long', 100)] },
      { name: 'Koupený strangle', legs: [leg('call', 'long', 105), leg('put', 'long', 95)] },
      { name: 'Iron condor', legs: [leg('put', 'long', 90), leg('put', 'short', 95), leg('call', 'short', 105), leg('call', 'long', 110)] },
      { name: 'Motýlek (butterfly)', legs: [leg('call', 'long', 95), leg('call', 'short', 100, { qty: 2 }), leg('call', 'long', 105)] },
      { name: 'Kalendářní spread', legs: [leg('call', 'short', 100, { days: 30, legDays: 30 }), leg('call', 'long', 100, { days: 60, legDays: 60 })] }
    ];
  }

  var LAB = [
    { id: 'payoff', label: 'Výplatní diagram', name: 'payoff',
      desc: 'Sestav pozici z opcí a akcií a uvidíš zisk a ztrátu při expiraci i dnes. Vyber hotovou strategii, nebo uprav nohy.',
      config: function () {
        return { legs: [], presets: K.payoff ? strategyPresets() : [], editable: true, addRemove: true, showT0: true,
          spot: 100, iv: 0.30, r: 0.04, days: 30, showStats: true };
      } },
    { id: 'pricelab', label: 'Cena opce', name: 'pricelab',
      desc: 'Black–Scholes kalkulačka. Posouvej cenu akcie, strike, čas, volatilitu a sazbu a sleduj cenu opce i řecká písmena.',
      config: function () {
        return { type: 'call', S: 100, K: 100, days: 30, iv: 0.30, r: 0.04, controls: ['type', 'S', 'K', 'days', 'iv', 'r'],
          show: { split: true, greeks: ['delta', 'gamma', 'theta', 'vega', 'rho'], chart: 'price' } };
      } },
    { id: 'scenario', label: 'Scénáře', name: 'scenario',
      desc: 'Co se stane s pozicí, když se pohne cena, uplyne čas nebo se změní volatilita? Odhad podle řeckých písmen proti přesnému přecenění.',
      config: function () {
        return { legs: [{ kind: 'call', side: 'long', strike: 100, qty: 1 }], S: 100, days: 30, iv: 0.30, r: 0.04, showBreakdown: true,
          presets: [
            { name: '+5 % za týden', dS: 0.05, dDays: 7, dIV: 0 },
            { name: 'IV −10 bodů', dS: 0, dDays: 0, dIV: -0.10 },
            { name: 'Nic se nestane 10 dní', dS: 0, dDays: 10, dIV: 0 },
            { name: 'Výsledky: IV crush', dS: 0.03, dDays: 1, dIV: -0.25 }
          ] };
      } },
    { id: 'chain', label: 'Opční řetězec', name: 'chain',
      desc: 'Simulovaný opční řetězec akcie XYZ. Klepni na řádek a uvidíš detail: střední cenu, rozpětí, vnitřní a časovou hodnotu.',
      config: function () { return { symbol: 'XYZ', S: 100, days: 30, iv: 0.30, r: 0.04 }; } },
    { id: 'expmove', label: 'Očekávaný pohyb', name: 'expmove',
      desc: 'Jak velký pohyb trh čeká podle implikované volatility: pásma 68 % a 95 % a denní pohyb.',
      config: function () { return { S: 100, iv: 0.30, days: 30 }; } },
    { id: 'income', label: 'Krytý call a put', name: 'income',
      desc: 'Kalkulačka příjmu z krytého callu a hotovostí krytého putu: výnos, roční výnos, bod zvratu a maximum.',
      config: function () { return { mode: 'cc', allowSwitch: true, S: 50, K: 52.5, premium: 1.2, days: 30, qty: 1, costBasis: 50 }; } },
    { id: 'sizing', label: 'Velikost pozice', name: 'sizing',
      desc: 'Kolik kontraktů si můžeš dovolit při zvoleném riziku na jeden obchod a kolik ztrát v řadě by tě stálo půl účtu.',
      config: function () { return { account: 10000, riskPct: 2, maxLoss: 250 }; } }
  ];
  var labTab = 'payoff';

  K.views.lab = function () {
    var pg = page('page-lab', 'Laboratoř');
    var handle = null;
    var panel = h('section', { class: 'lab-panel' });
    var chips = h('div', { class: 'chips lab-tabs', role: 'group', 'aria-label': 'Nástroje laboratoře' });
    var btns = LAB.map(function (t) {
      var b = h('button', { type: 'button', class: 'chip', 'aria-pressed': String(t.id === labTab), text: t.label,
        on: { click: function () { select(t.id); } } });
      chips.appendChild(b);
      return b;
    });
    function select(id) {
      if (handle) { handle.destroy(); handle = null; }
      labTab = id;
      var t = LAB.filter(function (x) { return x.id === id; })[0] || LAB[0];
      btns.forEach(function (b, i) {
        var on = LAB[i].id === t.id;
        b.setAttribute('aria-pressed', String(on));
        // na telefonu je řada záložek posuvná: vybranou posuň do zorného pole (bez posunu stránky)
        if (on && chips.scrollWidth > chips.clientWidth) chips.scrollLeft = Math.max(0, b.offsetLeft - (chips.clientWidth - b.offsetWidth) / 2);
      });
      var w = h('div', { class: 'widget' });
      panel.replaceChildren(
        h('h2', { class: 'lab-t', text: t.label }),
        h('p', { class: 'lab-d', text: t.desc }),
        h('figure', { class: 'widget-card lab-card', dataset: { widget: t.name } }, w));
      var cfg;
      try { cfg = t.config(); } catch (e) { cfg = {}; }
      handle = K.blocks.mountWidget(w, t.name, cfg, { id: 'lab-' + t.id, moduleId: null, compact: false, done: function () {} });
    }
    pg.main.appendChild(h('h1', { tabindex: '-1', text: 'Laboratoř' }));
    pg.main.appendChild(h('p', { class: 'lead', text: 'Všechny nástroje kurzu na jednom místě. Nic se tu nehodnotí, zkoušej, co tě napadne.' }));
    pg.main.appendChild(chips);
    pg.main.appendChild(panel);
    return {
      el: V.screen('scr-lab', 'A', pg.top, pg.main, V.footer()),
      title: 'Laboratoř',
      mount: function () { select(labTab); },
      destroy: function () { if (handle) handle.destroy(); }
    };
  };

  /* ================= Slovník ================= */
  function fold(s) {
    return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  }
  function letterOf(s) {
    var t = String(s || '').trim();
    if (!t) return '#';
    if (/^ch/i.test(t)) return 'Ch';
    var c = t.charAt(0).toUpperCase();
    if ('ČŘŠŽ'.indexOf(c) >= 0) return c;
    var base = c.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    return /[A-Z]/.test(base) ? base : '#';
  }

  K.views.glossary = function () {
    var pg = page('page-glossary', 'Slovník');
    var ids = Object.keys(K.terms || {});
    var list = ids.map(function (id) {
      var t = K.terms[id];
      var term = K.ui.textOf(t.term || id);
      return { id: id, t: t, term: term, key: fold(term + ' ' + (t.en || '')) };
    }).sort(function (a, b) { return a.term.localeCompare(b.term, 'cs', { sensitivity: 'base' }); });

    pg.main.appendChild(h('h1', { tabindex: '-1', text: 'Slovník' }));
    if (!list.length) {
      pg.main.appendChild(V.empty('Slovník se připravuje', 'Pojmy z lekcí tu budou co nevidět.', [V.btn('#prehled', 'Zpět na mapu', 'btn-primary')]));
      return { el: V.screen('scr-glossary', 'B', pg.top, pg.main, V.footer()), title: 'Slovník' };
    }
    pg.main.appendChild(h('p', { class: 'lead', text: list.length + ' ' + V.plural(list.length, 'pojem', 'pojmy', 'pojmů') + ' z kurzu. Hledat můžeš česky i anglicky.' }));
    var uid = K.uid('gl');
    var input = h('input', { type: 'search', id: uid, class: 'gl-search', placeholder: 'Hledat pojem…', autocomplete: 'off', spellcheck: 'false', enterkeyhint: 'search' });
    var count = h('p', { class: 'gl-count', 'aria-live': 'polite' });
    pg.main.appendChild(h('div', { class: 'gl-searchbox' },
      h('label', { for: uid, class: 'sr-only', text: 'Hledat pojem' }), icon('search', 20, 'gl-search-ico'), input));
    pg.main.appendChild(count);

    var box = h('div', { class: 'gl-list' });
    var groups = [], cur = null;
    list.forEach(function (it) {
      var L = letterOf(it.term);
      if (!cur || cur.letter !== L) {
        cur = { letter: L, items: [], el: h('section', { class: 'gl-group' }, h('h2', { class: 'gl-letter', text: L })) };
        groups.push(cur);
        box.appendChild(cur.el);
      }
      var m = it.t.module ? K.getModule(it.t.module) : null;
      it.el = h('article', { class: 'gl-item', dataset: { term: it.id } },
        h('h3', { class: 'gl-term', text: it.term }),
        K.ui.showEn(it.t) ? h('p', { class: 'gl-en' }, 'anglicky ', h('span', { lang: 'en', text: it.t.en })) : null,
        h('div', { class: 'gl-def', html: it.t.def || '' }),
        m ? h('p', { class: 'gl-mod' }, h('a', { href: '#lekce-' + m.id, text: 'Lekce ' + V.moduleNo(m) + ': ' + m.title })) : null);
      cur.items.push(it);
      cur.el.appendChild(it.el);
    });
    pg.main.appendChild(box);
    var empty = h('p', { class: 'gl-empty', hidden: true, text: 'Nic takového ve slovníku není. Zkus jiné slovo, třeba „delta“ nebo „strike“.' });
    pg.main.appendChild(empty);

    function filter() {
      var q = fold(input.value).trim();
      var n = 0;
      groups.forEach(function (g) {
        var any = false;
        g.items.forEach(function (it) { var ok = !q || it.key.indexOf(q) >= 0; it.el.hidden = !ok; if (ok) { any = true; n++; } });
        g.el.hidden = !any;
      });
      empty.hidden = n > 0;
      count.textContent = q ? (n ? 'Nalezeno: ' + n : 'Nenalezeno') : '';
    }
    input.addEventListener('input', filter);

    return {
      el: V.screen('scr-glossary', 'B', pg.top, pg.main, V.footer()),
      title: 'Slovník',
      mount: function () {
        var id = K.ui.takeGlossaryFocus();
        if (!id) return;
        var it = list.filter(function (x) { return x.id === id; })[0];
        if (!it) return;
        it.el.classList.add('is-hit');
        setTimeout(function () {
          it.el.scrollIntoView({ block: 'center' });
          it.el.setAttribute('tabindex', '-1');
          try { it.el.focus({ preventScroll: true }); } catch (e) { /* ignoruj */ }
        }, 0);
      }
    };
  };

  /* ================= Nastavení ================= */
  K.views.settings = function () {
    var pg = page('page-settings', 'Nastavení');
    var p = K.store.get();
    var unsub = null;

    // velikost písma
    var SIZES = [['s', 'Menší'], ['m', 'Střední'], ['l', 'Větší']];
    var segBtns = [];
    var seg = h('div', { class: 'seg size-seg', role: 'group', 'aria-labelledby': 'set-size' }, SIZES.map(function (x) {
      var b = h('button', { type: 'button', 'aria-pressed': String(p.prefs.size === x[0]), on: { click: function () { setSize(x[0]); } } },
        h('span', { class: 'seg-a sz-' + x[0], 'aria-hidden': 'true', text: 'A' }), h('span', { text: x[1] }));
      segBtns.push(b);
      return b;
    }));
    function setSize(v) {
      K.store.update(function (d) { d.prefs.size = v; });
      document.documentElement.setAttribute('data-size', v);
      syncControls();
    }

    // odemknout vše
    var sw = h('button', { type: 'button', class: 'switch', role: 'switch', 'aria-checked': String(p.prefs.unlockAll), 'aria-labelledby': 'set-unl', 'aria-describedby': 'set-unl-d',
      on: { click: function () { var on = !K.store.get().prefs.unlockAll; K.store.update(function (d) { d.prefs.unlockAll = on; }); syncControls(); } } },
    h('span', { class: 'switch-knob' }));

    // záloha
    var expTa = h('textarea', { id: 'set-exp', class: 'mono', readonly: true, rows: 4, spellcheck: 'false' });
    var expStatus = h('p', { class: 'status', 'aria-live': 'polite' });
    var copyBtn = h('button', { type: 'button', class: 'btn btn-primary' }, icon('copy', 18), h('span', { text: 'Kopírovat' }));
    copyBtn.addEventListener('click', function () {
      var text = expTa.value;
      function done(ok) {
        expStatus.textContent = ok ? 'Zkopírováno do schránky.' : 'Text zálohy je označený, zkopíruj ho ručně.';
        expStatus.className = 'status ' + (ok ? 'is-ok' : '');
      }
      function fallback() {
        expTa.focus();
        expTa.select();
        try { expTa.setSelectionRange(0, text.length); } catch (e) { /* ignoruj */ }
        var ok = false;
        try { ok = !!(document.execCommand && document.execCommand('copy')); } catch (e) { ok = false; }
        done(ok);
      }
      try {
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
          navigator.clipboard.writeText(text).then(function () { done(true); }, fallback);
          return;
        }
      } catch (e) { /* spadni do zálohy */ }
      fallback();
    });

    // import
    var impTa = h('textarea', { id: 'set-imp', rows: 4, spellcheck: 'false', autocomplete: 'off', placeholder: '{"v":1, …}' });
    var impStatus = h('p', { class: 'status', role: 'status' });
    var impBtn = h('button', { type: 'button', class: 'btn btn-primary', text: 'Načíst', on: { click: function () {
      var res = K.store.importJSON(impTa.value);
      if (!res.ok) { impStatus.textContent = res.error; impStatus.className = 'status is-err'; return; }
      impStatus.textContent = res.changed ? 'Hotovo. Záloha je načtená a sloučená s tvým postupem.' : 'Záloha neobsahuje nic nového, tvůj postup zůstal stejný.';
      impStatus.className = 'status is-ok';
      impTa.value = '';
      syncControls();
    } } });

    // reset
    var resetStatus = h('p', { class: 'status', role: 'status' });
    var resetBtn = h('button', { type: 'button', class: 'btn btn-danger', text: 'Smazat celý postup', on: { click: function () {
      K.ui.confirm({ title: 'Smazat celý postup?', text: 'Zmizí splněné lekce, výsledky testů i seznam chyb. Tohle nejde vrátit, takže si případně nejdřív zkopíruj zálohu.',
        ok: 'Smazat', cancel: 'Zrušit', danger: true }).then(function (yes) {
        if (!yes) return;
        K.store.reset();
        if (K.quizState) K.quizState.reset();
        resetStatus.textContent = 'Postup je smazaný. Můžeš začít od první stanice.';
        resetStatus.className = 'status is-ok';
        document.documentElement.setAttribute('data-size', K.store.get().prefs.size);
        syncControls();
      });
    } } });

    function syncControls() {
      var q = K.store.get();
      segBtns.forEach(function (b, i) { b.setAttribute('aria-pressed', String(q.prefs.size === SIZES[i][0])); });
      sw.setAttribute('aria-checked', String(q.prefs.unlockAll));
      expTa.value = K.store.exportJSON();
    }

    function card(title, id) {
      var c = h('section', { class: 'card set-card', 'aria-labelledby': id }, h('h2', { id: id, text: title }));
      for (var i = 2; i < arguments.length; i++) if (arguments[i]) c.appendChild(arguments[i]);
      return c;
    }

    pg.main.appendChild(h('h1', { tabindex: '-1', text: 'Nastavení' }));
    pg.main.appendChild(card('Velikost písma', 'set-size', seg));
    pg.main.appendChild(card('Lekce', 'set-lessons',
      h('div', { class: 'switch-row' },
        h('div', null, h('p', { class: 'sw-t', id: 'set-unl', text: 'Odemknout všechny lekce' }),
          h('p', { class: 'small muted', id: 'set-unl-d', text: 'Hodí se, když už něco znáš a chceš přeskakovat. Splněné lekce a výsledky zůstanou.' })),
        sw)));
    pg.main.appendChild(card('Záloha postupu', 'set-backup',
      h('p', { text: 'Zkopíruj si tento text a ulož ho třeba do poznámek. Na jiném zařízení ho vložíš do pole Obnovit ze zálohy.' }),
      h('label', { for: 'set-exp', class: 'sr-only', text: 'Text zálohy postupu' }),
      expTa,
      h('div', { class: 'row-btns' }, copyBtn),
      expStatus));
    pg.main.appendChild(card('Obnovit ze zálohy', 'set-import',
      h('p', { text: 'Vlož text zálohy. Sloučí se s tím, co už máš, takže nic nepřijde nazmar.' }),
      h('label', { for: 'set-imp', class: 'field-label', text: 'Text zálohy' }),
      impTa,
      h('div', { class: 'row-btns' }, impBtn),
      impStatus));
    pg.main.appendChild(card('Smazat postup', 'set-reset',
      h('p', { text: 'Vymaže postup v tomto zařízení, a pokud se synchronizuje, i v tvém účtu.' }),
      h('div', { class: 'row-btns' }, resetBtn),
      resetStatus));
    pg.main.appendChild(card('Ukládání', 'set-sync',
      V.syncLine('set-sync-line'),
      h('p', { class: 'small muted', text: 'Postup se ukládá automaticky po každém kroku. Když kurz otevřeš na claude.ai, synchronizuje se navíc s tvým účtem.' })));
    pg.main.appendChild(h('section', { class: 'about', 'aria-labelledby': 'set-about' },
      h('h2', { id: 'set-about', text: 'O kurzu' }),
      h('p', { text: 'Vzdělávací kurz, ne investiční doporučení. Obchodování s opcemi je rizikové: kupující může přijít o celou zaplacenou prémii, prodávající i o mnohem víc. Akcie XYZ a všechny ceny v příkladech jsou smyšlené.' }),
      h('p', { class: 'muted', text: 'Verze ' + (K.version || '1.0.0') })));

    syncControls();
    return {
      el: V.screen('scr-settings', 'A', pg.top, pg.main, V.footer()),
      title: 'Nastavení',
      mount: function () { unsub = K.store.on(syncControls); },
      destroy: function () { if (unsub) unsub(); }
    };
  };
})();
