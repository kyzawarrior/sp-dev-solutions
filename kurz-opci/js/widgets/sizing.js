/*
 * Widget „sizing“ — velikost pozice.
 * config: {account:10000, riskPct:2, maxLoss:250, controls:['account','riskPct','maxLoss']}
 * Max. riziko na obchod = účet × riskPct %; max. počet kontraktů = floor(riziko / maxLoss) (varování při 0);
 * tabulka „kolik ztrát v řadě tě připraví o polovinu účtu“ pro 1/2/5/10/20 % (n = ceil(ln 0,5 / ln(1 − r))),
 * řádek uživatele zvýrazněný (jiné % se do tabulky doplní).
 */
(function () {
  'use strict';
  var K = window.Kurz;

  function lossesToHalf(pct) {
    var r = pct / 100;
    if (!(r > 0) || r >= 1) return NaN;
    return Math.ceil(Math.log(0.5) / Math.log(1 - r) - 1e-9);
  }

  K.registerWidget('sizing', {
    mount: function (el, config, ctx) {
      var C = K.ctl, f = K.fmt, h = K.h;
      var cfg = C.isObj(config) ? config : {};
      var done = C.doneFn(ctx);

      var st = {
        account: C.num(cfg.account, 10000, 100, 1e9),
        riskPct: C.num(cfg.riskPct, 2, 0.1, 50),
        maxLoss: C.num(cfg.maxLoss, 250, 1, 1e8)
      };
      var controls = (Array.isArray(cfg.controls) ? cfg.controls : ['account', 'riskPct', 'maxLoss'])
        .filter(function (c, i, a) { return ['account', 'riskPct', 'maxLoss'].indexOf(c) >= 0 && a.indexOf(c) === i; });
      var has = function (c) { return controls.indexOf(c) >= 0; };

      var root = C.root(el, 'sizing');

      /* --- ovládání --- */
      var ctrl = h('div', { class: 'w-controls' });
      if (has('account')) {
        ctrl.appendChild(C.stepper({ label: 'Velikost účtu ($)', inline: true, value: st.account, step: 1000, min: 100, max: 1e9, decimals: 0,
          format: function (v) { return f.num(v, 0); },
          onChange: function (v) { st.account = v; done(); fr.schedule(); } }).el);
      }
      if (has('riskPct')) {
        var rmax = Math.max(10, Math.ceil(st.riskPct));
        ctrl.appendChild(C.slider({ label: 'Riziko na jeden obchod', min: 0.5, max: rmax, step: 0.5, value: Math.max(0.5, st.riskPct),
          format: function (v) { return f.short(v, 1) + K.NBSP + '% účtu'; },
          onInput: function (v) { st.riskPct = v; done(); fr.schedule(); } }).el);
        if (st.riskPct < 0.5) st.riskPct = 0.5;
      }
      if (has('maxLoss')) {
        ctrl.appendChild(C.stepper({ label: 'Max. ztráta 1 kontraktu ($)', inline: true, value: st.maxLoss, step: 10, min: 1, max: 1e8, decimals: 2,
          format: function (v) { return f.short(v, 2); },
          onChange: function (v) { st.maxLoss = v; done(); fr.schedule(); } }).el);
      }
      if (ctrl.children.length) root.appendChild(ctrl);
      var fixed = h('p', { class: 'w-note' });
      root.appendChild(fixed);

      /* --- výsledek --- */
      var big = h('div', { class: 'w-big' });
      var bigSub = h('span', { class: 'w-big-sub' });
      var msg = h('p', { class: 'w-sentence' });
      var panel = h('div', { class: 'w-panel w-sz-res', 'aria-live': 'polite' }, h('div', { class: 'w-pl-k', text: 'Max. počet kontraktů' }), big, bigSub, msg);
      root.appendChild(panel);
      var stats = C.stats([
        { key: 'risk', label: 'Max. riziko na obchod' },
        { key: 'used', label: 'Riziko této pozice' }
      ]);
      root.appendChild(stats.el);

      /* --- tabulka ztrát v řadě --- */
      var tbody = h('tbody');
      root.appendChild(h('div', { class: 'w-sec' },
        h('h3', { class: 'w-sec-t', text: 'Kolik ztrát v řadě tě připraví o polovinu účtu' }),
        h('div', { class: 'scroll w-table' }, h('table', null,
          h('thead', null, h('tr', null, h('th', { text: 'Riziko na obchod' }), h('th', { class: 'n', text: 'Ztrát v řadě do −50 %' }))), tbody)),
        h('p', { class: 'w-note', text: 'Každá ztráta odečte stanovené procento z aktuálního zůstatku: n = ln 0,5 / ln(1 − riziko), zaokrouhleno nahoru.' })));

      function update() {
        var risk = st.account * st.riskPct / 100;
        var n = Math.floor(risk / st.maxLoss + 1e-9);
        C.setText(big, f.short(n, 0), n === 0 ? 'loss' : '');
        C.setText(bigSub, n === 1 ? 'kontrakt' : C.plural(n, 'kontrakt', 'kontrakty', 'kontraktů'));
        panel.classList.toggle('is-warn', n === 0);
        C.setText(msg, n === 0
          ? 'Pozor: i jediný kontrakt riskuje ' + f.money(st.maxLoss) + ', víc než tvůj limit ' + f.money(risk) + '. Hledej menší riziko (třeba užší spread), nebo obchod vynech.'
          : 'Do limitu ' + f.money(risk) + ' se vejde ' + C.contracts(n) + ': ' + f.short(n, 0) + ' × ' + f.money(st.maxLoss) + ' = ' + f.money(n * st.maxLoss) + '.');
        stats.set('risk', f.money(risk));
        stats.sub('risk', f.money(st.account, 0) + ' × ' + f.short(st.riskPct, 1) + K.NBSP + '%');
        stats.set('used', f.money(n * st.maxLoss));
        stats.sub('used', n > 0 ? f.pct(n * st.maxLoss / st.account, 1) + ' účtu' : 'žádný kontrakt');
        var fx = [];
        if (!has('account')) fx.push('účet ' + f.money(st.account, 0));
        if (!has('riskPct')) fx.push('riziko ' + f.short(st.riskPct, 1) + K.NBSP + '%');
        if (!has('maxLoss')) fx.push('max. ztráta 1 kontraktu ' + f.money(st.maxLoss));
        C.setText(fixed, fx.length ? 'Pevně: ' + fx.join(', ') + '.' : '');
        fixed.hidden = !fx.length;

        var list = [1, 2, 5, 10, 20];
        var mine = K.round(st.riskPct, 2);
        if (list.every(function (x) { return Math.abs(x - mine) > 1e-9; })) list.push(mine);
        list.sort(function (a, b) { return a - b; });
        while (tbody.firstChild) tbody.removeChild(tbody.firstChild);
        list.forEach(function (pct) {
          var me = Math.abs(pct - mine) < 1e-9;
          var cnt = lossesToHalf(pct);
          tbody.appendChild(h('tr', { class: me ? 'is-me' : null },
            h('td', { text: f.short(pct, 2) + K.NBSP + '%' + (me ? ' (ty)' : '') }),
            h('td', { class: 'n', text: isFinite(cnt) ? f.short(cnt, 0) + ' ' + C.plural(cnt, 'ztráta', 'ztráty', 'ztrát') : '–' })));
        });
      }
      var fr = C.frame(update);
      update();

      return { destroy: function () { fr.cancel(); } };
    }
  });
})();
