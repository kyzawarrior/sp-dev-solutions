/*
 * Widget „expmove“ — očekávaný pohyb ceny.
 * config: {S:100, iv:0.30, days:30, controls:['S','iv','days']}
 * 1σ pohyb = S · IV · √(dny/365) (K.bs.expectedMove): ±pohyb v $ a %, pásmo 68 % (±1σ) a 95 % (±2σ),
 * přibližný denní pohyb IV/√252 („pravidlo šestnácti“ ≈ IV/16), zvonová křivka se stínovanými pásmy 1σ a 2σ.
 */
(function () {
  'use strict';
  var K = window.Kurz;

  K.registerWidget('expmove', {
    mount: function (el, config, ctx) {
      var C = K.ctl, f = K.fmt, h = K.h;
      var cfg = C.isObj(config) ? config : {};
      var done = C.doneFn(ctx);

      var st = {
        S: C.num(cfg.S, 100, 1, 1e6),
        iv: C.num(cfg.iv, 0.30, 0.05, 1.5),
        days: Math.round(C.num(cfg.days, 30, 1, 365))
      };
      var controls = (Array.isArray(cfg.controls) ? cfg.controls : ['S', 'iv', 'days'])
        .filter(function (c, i, a) { return ['S', 'iv', 'days'].indexOf(c) >= 0 && a.indexOf(c) === i; });
      var sLo = Math.max(1, K.round(st.S * 0.25, 0)), sHi = Math.max(sLo + 10, K.round(st.S * 3, 0));
      var sStep = st.S >= 50 ? 1 : 0.5;

      var root = C.root(el, 'expmove');

      var big = h('div', { class: 'w-big' });
      var bigSub = h('span', { class: 'w-big-sub' });
      var sent = h('p', { class: 'w-sentence' });
      root.appendChild(h('div', { class: 'w-sec' },
        h('div', null, h('div', { class: 'w-pl-k', text: 'Očekávaný pohyb (1 směrodatná odchylka)' }), big, bigSub),
        sent));

      var copt = {
        label: 'Rozdělení ceny XYZ při expiraci (zjednodušeně)',
        caption: 'Zjednodušené normální rozdělení ceny XYZ za zvolený počet dní. Tmavší pásmo ±1σ (asi 68 %), světlejší ±2σ (asi 95 %).',
        idle: 'Táhni prstem po grafu a uvidíš, jak daleko je cena od dneška v násobcích σ.',
        yAxis: false,
        onInteract: done,
        snap: sStep,
        readout: function (x) {
          var m = K.bs.expectedMove(st.S, st.iv, st.days);
          var z = m > 0 ? (x - st.S) / m : 0;
          return [{ t: 'XYZ ' + f.money(x) + ' → ' }, { t: f.signedMoney(x - st.S) + ' (' + f.signed(z, 1) + 'σ)' }];
        }
      };
      var chart = K.chart.create(root, copt);

      var stats = C.stats([
        { key: 'r1', label: 'Pásmo 68 % (±1σ)' },
        { key: 'r2', label: 'Pásmo 95 % (±2σ)' },
        { key: 'day', label: 'Denní pohyb' },
        { key: 'r16', label: 'Pravidlo šestnácti' }
      ]);
      root.appendChild(stats.el);

      var ctrl = h('div', { class: 'w-controls w-cols' });
      var sliders = {};
      controls.forEach(function (c) {
        var o = { value: st[c], onInput: function (v) { st[c] = v; done(); fr.schedule(); } };
        if (c === 'S') { o.label = 'Cena akcie XYZ'; o.min = sLo; o.max = sHi; o.step = sStep; o.format = function (v) { return f.money(v); }; }
        if (c === 'iv') { o.label = 'Implikovaná volatilita (IV)'; o.min = 0.05; o.max = 1.5; o.step = 0.01; o.format = function (v) { return f.pct(v, 0); }; }
        if (c === 'days') { o.label = 'Počet dní'; o.min = 1; o.max = 365; o.step = 1; o.format = function (v) { return C.days(v); }; }
        sliders[c] = C.slider(o);
        ctrl.appendChild(sliders[c].el);
      });
      if (ctrl.children.length) root.appendChild(ctrl);

      function update() {
        var S = st.S, m = K.bs.expectedMove(S, st.iv, st.days);
        var pct = m / S;
        C.setText(big, '±' + f.money(m));
        C.setText(bigSub, '±' + f.pct(pct, 1) + ' za ' + C.days(st.days) + ' při IV ' + f.pct(st.iv, 0) + ' (XYZ ' + f.money(S) + ')');
        C.setText(sent, 'S pravděpodobností zhruba ' + f.pct(0.68, 0) + ' skončí XYZ za ' + C.days(st.days) + ' mezi ' + f.money(Math.max(0, S - m)) + ' a ' + f.money(S + m) +
          '. Výpočet: ' + f.money(S) + ' × ' + f.pct(st.iv, 0) + ' × √(' + f.short(st.days, 0) + ' / 365) = ' + f.money(m) + '.');
        stats.set('r1', f.money(Math.max(0, S - m)) + ' – ' + f.money(S + m));
        stats.set('r2', f.money(Math.max(0, S - 2 * m)) + ' – ' + f.money(S + 2 * m));
        var daily = st.iv / Math.sqrt(252);
        stats.set('day', '±' + f.pct(daily, 1));
        stats.sub('day', 'IV / √252 ≈ ±' + f.money(S * daily) + ' za obchodní den');
        stats.set('r16', f.pct(st.iv, 0) + ' / 16 ≈ ' + f.pct(st.iv / 16, 1));
        stats.sub('r16', 'rok má asi 252 obchodních dní, √252 ≈ 15,9');

        var lo = S - 3.3 * m, hi = S + 3.3 * m;
        if (!(m > 0)) { lo = S * 0.9; hi = S * 1.1; }
        /* krok kříže: ~60 kroků přes graf, nejvýš krok posuvníku ceny */
        copt.snap = Math.min(sStep, K.chart.niceStep(hi - lo, 60));
        var pdf = function (x) { var z = m > 0 ? (x - S) / m : 0; return Math.exp(-0.5 * z * z); };
        chart.set({
          x: [lo, hi], yMin0: true, minSpan: 0.1,
          series: [{ fn: pdf, width: 2.5, cross: false, bands: [{ x0: S - 2 * m, x1: S + 2 * m }, { x0: S - m, x1: S + m, cls: 'is-strong' }] }],
          markers: [
            { x: S - m, label: f.num(S - m), kind: 'muted' },
            { x: S + m, label: f.num(S + m), kind: 'muted' },
            { x: S, label: 'XYZ ' + f.short(S, 2), kind: 'spot', at: 'axis' }
          ],
          xTicks: [{ x: S - 2 * m, label: '−2σ' }, { x: S - m, label: '−1σ' }, { x: S + m, label: '+1σ' }, { x: S + 2 * m, label: '+2σ' }]
        });
      }
      var fr = C.frame(update);
      update();

      return { destroy: function () { fr.cancel(); chart.destroy(); } };
    }
  });
})();
