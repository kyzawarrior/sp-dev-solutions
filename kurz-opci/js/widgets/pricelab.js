/*
 * Widget „pricelab“ — laboratoř Black–Scholes.
 * config: {type:'call', S:100, K:100, days:30, iv:0.30, r:0.04, controls:['type','S','K','days','iv'(,'r')],
 *          show:{split:true, greeks:false|true|['delta','gamma','theta','vega','rho'], chart:'price'|'time'|'iv'|'none'},
 *          ranges:{S:[50,150], K:[50,150], days:[0,365], iv:[0.05,1.5], r:[0,0.1]}}
 * Výstupy: cena za akcii i za kontrakt, pruh vnitřní vs. časová hodnota, řecká písmena s větou v češtině,
 * graf: 'price' = hodnota dnes vs. cena akcie (+ „hokejka“ při expiraci), 'time' = hodnota vs. dny do expirace,
 * 'iv' = hodnota vs. implikovaná volatilita.
 */
(function () {
  'use strict';
  var K = window.Kurz;

  var GREEKS = ['delta', 'gamma', 'theta', 'vega', 'rho'];
  var CONTROLS = ['type', 'S', 'K', 'days', 'iv', 'r'];

  K.registerWidget('pricelab', {
    mount: function (el, config, ctx) {
      var C = K.ctl, f = K.fmt, h = K.h;
      var cfg = C.isObj(config) ? config : {};
      var done = C.doneFn(ctx);
      var show = C.isObj(cfg.show) ? cfg.show : {};
      var rg = C.isObj(cfg.ranges) ? cfg.ranges : {};

      var st = {
        type: C.oneOf(cfg.type, ['call', 'put'], 'call'),
        S: C.num(cfg.S, 100, 0.01, 1e6),
        K: C.num(cfg.K, NaN, 0.01, 1e6),
        days: C.num(cfg.days, 30, 0, 3650),
        iv: C.num(cfg.iv, 0.30, 0.01, 5),
        r: C.num(cfg.r, 0.04, -0.05, 0.5)
      };
      if (!isFinite(st.K)) st.K = st.S;

      function range(key, def, lo, hi) {
        var a = rg[key];
        var out = (Array.isArray(a) && typeof a[0] === 'number' && typeof a[1] === 'number' && isFinite(a[0]) && isFinite(a[1]) && a[1] > a[0])
          ? [Math.max(lo, a[0]), Math.min(hi, a[1])] : def;
        if (!(out[1] > out[0])) out = def;
        return out;
      }
      function around(v) { return [K.round(Math.max(0.5, v * 0.5), 0), K.round(v * 1.5, 0)]; }
      var R = {
        S: range('S', st.S >= 50 && st.S <= 150 ? [50, 150] : around(st.S), 0.01, 1e6),
        K: range('K', st.K >= 50 && st.K <= 150 ? [50, 150] : around(st.K), 0.01, 1e6),
        days: range('days', [0, 365], 0, 3650),
        iv: range('iv', [0.05, 1.5], 0.01, 5),
        r: range('r', [0, 0.1], -0.05, 0.5)
      };
      ['S', 'K', 'days', 'iv', 'r'].forEach(function (k) { st[k] = Math.min(R[k][1], Math.max(R[k][0], st[k])); });

      var controls = (Array.isArray(cfg.controls) ? cfg.controls : ['type', 'S', 'K', 'days', 'iv'])
        .filter(function (c, i, a) { return CONTROLS.indexOf(c) >= 0 && a.indexOf(c) === i; });
      var greeks = show.greeks === true ? GREEKS.slice()
        : (Array.isArray(show.greeks) ? show.greeks.filter(function (g, i, a) { return GREEKS.indexOf(g) >= 0 && a.indexOf(g) === i; }) : []);
      var chartKind = C.oneOf(show.chart, ['price', 'time', 'iv', 'none'], 'price');
      var showSplit = show.split !== false;

      var root = C.root(el, 'pricelab');

      /* --- cena --- */
      var bigVal = h('div', { class: 'w-big' });
      var bigSub = h('span', { class: 'w-big-sub' });
      var fixedLine = h('p', { class: 'w-note' });
      var head = h('div', { class: 'w-pl-price' }, h('div', { class: 'w-pl-k', text: 'Cena opce (model Black–Scholes)' }), bigVal, bigSub, fixedLine);
      root.appendChild(head);

      /* --- pruh: vnitřní vs. časová hodnota --- */
      var split = null;
      if (showSplit) {
        var barIn = h('span', { class: 'w-split-in' });
        var barTv = h('span', { class: 'w-split-tv' });
        var bar = h('div', { class: 'w-split-bar', role: 'img' }, barIn, barTv);
        var lgIn = h('b'), lgTv = h('b');
        var note = h('p', { class: 'w-note' });
        note.hidden = true;
        split = { bar: bar, barIn: barIn, barTv: barTv, lgIn: lgIn, lgTv: lgTv, note: note };
        root.appendChild(h('div', { class: 'w-split' }, bar,
          h('div', { class: 'w-split-legend' },
            h('span', null, h('i', { class: 'w-sw is-in', 'aria-hidden': 'true' }), 'Vnitřní hodnota ', lgIn),
            h('span', null, h('i', { class: 'w-sw is-tv', 'aria-hidden': 'true' }), 'Časová hodnota ', lgTv)),
          note));
      }

      /* --- graf --- */
      var chart = null;
      var dmax = 0;
      if (chartKind !== 'none') {
        var copt = { onInteract: done };
        if (chartKind === 'price') {
          copt.label = 'Hodnota opce podle ceny akcie';
          copt.caption = 'Hodnota opce za akcii podle ceny XYZ: plně dnes, čárkovaně při expiraci (jen vnitřní hodnota).';
          copt.idle = 'Táhni prstem po grafu a uvidíš cenu opce při jiné ceně XYZ.';
          copt.snap = st.S >= 20 ? 0.5 : 0.05;
          copt.readout = function (x) {
            var v = price({ S: x }), e = K.bs.intrinsic(st.type, x, st.K);
            return [{ t: 'XYZ ' + f.money(x) + ' → opce ' }, { t: f.money(v) }, { t: 'při expiraci ' + f.money(e), c: 'w-rd-2' }];
          };
        } else if (chartKind === 'time') {
          copt.label = 'Hodnota opce podle zbývajících dní';
          copt.caption = 'Hodnota opce za akcii podle počtu dní do expirace (čas běží zleva doprava, ostatní vstupy beze změny).';
          copt.idle = 'Táhni prstem po grafu a uvidíš cenu opce při jiném počtu dní.';
          copt.snap = 1;
          copt.xFmt = function (v) { return f.short(v, 0); };
          copt.readout = function (x) { return [{ t: 'Zbývá ' + C.days(x) + ' → opce ' }, { t: f.money(price({ days: x })) }]; };
        } else {
          copt.label = 'Hodnota opce podle implikované volatility';
          copt.caption = 'Hodnota opce za akcii podle implikované volatility (IV), ostatní vstupy beze změny.';
          copt.idle = 'Táhni prstem po grafu a uvidíš cenu opce při jiné IV.';
          copt.snap = 1;
          copt.xFmt = function (v) { return f.short(v, 0) + K.NBSP + '%'; };
          copt.readout = function (x) { return [{ t: 'IV ' + f.short(x, 0) + K.NBSP + '% → opce ' }, { t: f.money(price({ iv: x / 100 })) }]; };
        }
        chart = K.chart.create(root, copt);
      }

      /* --- ovládání --- */
      var ctrl = h('div', { class: 'w-controls w-cols' });
      var sliders = {};
      function onCtl(key) { return function (v) { st[key] = v; done(); fr.schedule(); }; }
      controls.forEach(function (c) {
        if (c === 'type') {
          ctrl.appendChild(C.seg({ label: 'Typ opce', value: st.type,
            options: [{ value: 'call', label: 'Call' }, { value: 'put', label: 'Put' }],
            onChange: function (v) { st.type = v; done(); fr.schedule(); } }).el);
          return;
        }
        var o = { min: R[c][0], max: R[c][1], value: st[c], onInput: onCtl(c) };
        if (c === 'S') { o.label = 'Cena akcie XYZ (S)'; o.step = R.S[1] - R.S[0] >= 20 ? 0.5 : 0.05; o.format = function (v) { return f.money(v); }; }
        if (c === 'K') { o.label = 'Strike (K)'; o.step = R.K[1] - R.K[0] >= 20 ? 1 : 0.5; o.format = function (v) { return f.money(v); }; }
        if (c === 'days') { o.label = 'Dny do expirace'; o.step = 1; o.format = function (v) { return C.days(v); }; }
        if (c === 'iv') { o.label = 'Implikovaná volatilita (IV)'; o.step = 0.01; o.format = function (v) { return f.pct(v, 0); }; }
        if (c === 'r') { o.label = 'Úroková sazba (r)'; o.step = 0.0025; o.format = function (v) { return f.short(v * 100, 2) + K.NBSP + '%'; }; }
        sliders[c] = C.slider(o);
        ctrl.appendChild(sliders[c].el);
      });
      if (ctrl.children.length) root.appendChild(ctrl);

      /* --- řecká písmena --- */
      var gRows = {};
      var gNote = null;
      if (greeks.length) {
        var gs = h('div', { class: 'w-sec w-greeks' }, h('h3', { class: 'w-sec-t', text: 'Řecká písmena' }));
        greeks.forEach(function (g) {
          var v = h('span', { class: 'w-greek-v' });
          var n = h('span', { class: 'w-greek-n' });
          var s = h('p', { class: 'w-greek-s' });
          gRows[g] = { v: v, n: n, s: s };
          gs.appendChild(h('div', { class: 'w-greek' }, h('div', { class: 'w-greek-h' }, n, v), s));
        });
        gNote = h('p', { class: 'w-note' });
        gNote.hidden = true;
        gs.appendChild(gNote);
        root.appendChild(gs);
      }

      /* --- výpočty --- */
      function inputs(over) {
        var o = { type: st.type, S: st.S, K: st.K, T: st.days / 365, sigma: st.iv, r: st.r };
        if (over) {
          if (over.S != null) o.S = over.S;
          if (over.days != null) o.T = over.days / 365;
          if (over.iv != null) o.sigma = over.iv;
        }
        return o;
      }
      function price(over) { return K.bs.price(inputs(over)); }

      var NAMES = { delta: 'Delta', gamma: 'Gama', theta: 'Théta', vega: 'Vega', rho: 'Rhó' };
      function moveWord(x) { return x >= 0 ? 'zdraží' : 'zlevní'; }
      function greekSentence(g, gr) {
        var d = gr.delta;
        if (st.days <= 0) {
          if (g === 'delta') return 'V den expirace: opce v penězích se hýbe s akcií 1 : 1 (delta ' + f.num(st.type === 'put' ? -1 : 1, 0) + '), opce na penězích nebo mimo peníze už nereaguje (delta 0).';
          return 'V den expirace je ' + (g === 'gamma' ? 'gama' : g === 'theta' ? 'théta' : g === 'vega' ? 'vega' : 'rhó') + ' nulová – opce už nemá žádnou časovou hodnotu.';
        }
        if (g === 'delta') {
          if (Math.abs(d) < 0.005) return 'Když XYZ stoupne o 1 $, cena opce se skoro nezmění – opce je daleko mimo peníze.';
          return 'Když XYZ stoupne o 1 $, opce ' + moveWord(d) + ' zhruba o ' + f.num(Math.abs(d)) + '\u00a0$ (za kontrakt o ' + f.money(K.round(Math.abs(d), 2) * 100) + ').';
        }
        if (g === 'gamma') {
          if (gr.gamma < 0.0005) return 'Když XYZ stoupne o 1 $, delta se skoro nezmění.';
          return 'Když XYZ stoupne o 1 $, delta se zvýší zhruba o ' + f.num(gr.gamma, 3) + ' (z ' + f.num(d) + ' na ' + f.num(d + gr.gamma) + ').';
        }
        if (g === 'theta') {
          if (Math.abs(gr.theta) < 0.0005) return 'Uplynutí jednoho dne cenu opce skoro nezmění.';
          return 'Každý den, který uplyne (při jinak stejných podmínkách), opce ' + moveWord(gr.theta) + ' zhruba o ' + f.num(Math.abs(gr.theta), 3) +
            '\u00a0$ (za kontrakt o ' + f.money(K.round(Math.abs(gr.theta), 3) * 100) + ').';
        }
        if (g === 'vega') {
          if (gr.vega < 0.005) return 'Změna implikované volatility cenu opce skoro neovlivní.';
          return 'Když IV stoupne o 1 bod (z ' + f.pct(st.iv, 0) + ' na ' + f.pct(st.iv + 0.01, 0) + '), opce zdraží zhruba o ' + f.num(gr.vega) + '\u00a0$.';
        }
        if (Math.abs(gr.rho) < 0.005) return 'Změna úrokové sazby o 1 procentní bod cenu opce skoro neovlivní.';
        return 'Když úroková sazba stoupne o 1 procentní bod, opce ' + moveWord(gr.rho) + ' zhruba o ' + f.num(Math.abs(gr.rho)) + '\u00a0$.';
      }
      var DEC = { delta: 2, gamma: 3, theta: 3, vega: 2, rho: 2 };

      function fixedText() {
        var parts = [];
        if (controls.indexOf('type') < 0) parts.push(st.type === 'call' ? 'call' : 'put');
        if (controls.indexOf('S') < 0) parts.push('XYZ ' + f.money(st.S));
        if (controls.indexOf('K') < 0) parts.push('strike ' + f.money(st.K));
        if (controls.indexOf('days') < 0) parts.push(C.days(st.days));
        if (controls.indexOf('iv') < 0) parts.push('IV ' + f.pct(st.iv, 0));
        if (controls.indexOf('r') < 0) parts.push('úrok ' + f.short(st.r * 100, 2) + K.NBSP + '%');
        return parts.length ? 'Pevné vstupy: ' + parts.join(', ') + '.' : '';
      }

      function update() {
        var gr = K.bs.greeks(inputs());
        var p = gr.price;
        var intr = K.bs.intrinsic(st.type, st.S, st.K);
        var tv = p - intr;
        C.setText(bigVal, f.money(p));
        C.setText(bigSub, 'za akcii · ' + f.money(K.round(p, 2) * 100) + ' za kontrakt (100 akcií)');
        var ft = fixedText();
        C.setText(fixedLine, ft);
        fixedLine.hidden = !ft;

        if (split) {
          var tot = Math.max(p, intr, 1e-9);
          var wi = Math.max(0, Math.min(100, intr / tot * 100));
          var wt = tv > 0 ? Math.max(0, Math.min(100 - wi, tv / tot * 100)) : 0;
          split.barIn.style.width = K.round(wi, 2) + '%';
          split.barTv.style.width = K.round(wt, 2) + '%';
          C.setText(split.lgIn, f.money(intr));
          C.setText(split.lgTv, f.money(tv));
          split.bar.setAttribute('aria-label', 'Vnitřní hodnota ' + f.money(intr) + ', časová hodnota ' + f.money(tv));
          var neg = tv < -0.005;
          split.note.hidden = !neg;
          if (neg) C.setText(split.note, 'Časová hodnota vyšla záporná: model počítá s evropskou opcí, a ta je hluboko v penězích kvůli úroku levnější než její vnitřní hodnota.');
        }

        greeks.forEach(function (g) {
          var row = gRows[g];
          C.setText(row.n, NAMES[g]);
          C.setText(row.v, f.num(gr[g], DEC[g]));
          C.setText(row.s, greekSentence(g, gr));
        });
        if (gNote) {
          var expired = st.days <= 0 && controls.indexOf('days') >= 0;
          gNote.hidden = !expired;
          if (expired) C.setText(gNote, 'Posuň dny do expirace nad nulu a uvidíš, jak se řecká písmena „probudí“.');
        }

        if (!chart) return;
        if (chartKind === 'price') {
          chart.set({
            x: R.S, yMin0: true, minSpan: 1,
            series: [
              { fn: function (x) { return K.bs.intrinsic(st.type, x, st.K); }, kinks: [st.K], dashed: true, cls: 'is-muted', label: 'expirace' },
              { fn: function (x) { return price({ S: x }); }, label: 'dnes', cls: '', width: 3 }
            ],
            markers: [{ x: st.K, label: 'strike ' + f.short(st.K), kind: 'strike' }, { x: st.S, label: 'XYZ ' + f.short(st.S), kind: 'spot', at: 'axis' }],
            dot: { x: st.S, y: p, tone: 'blue' }
          });
        } else if (chartKind === 'time') {
          var want = Math.min(R.days[1], Math.max(60, Math.ceil(st.days * 3 / 30) * 30));
          if (!dmax || st.days > dmax * 0.92 || (want < dmax && st.days < dmax / 6)) dmax = Math.max(want, Math.min(R.days[1], st.days));
          if (!(dmax > 0)) dmax = 30;
          chart.set({
            x: [0, dmax], xReverse: true, yMin0: true, minSpan: 1,
            series: [{ fn: function (x) { return price({ days: x }); }, width: 3 }],
            markers: [{ x: st.days, label: C.days(st.days), kind: 'cur', at: 'axis' }],
            dot: { x: st.days, y: p, tone: 'amber' }
          });
        } else {
          var ivr = [R.iv[0] * 100, R.iv[1] * 100];
          chart.set({
            x: ivr, yMin0: true, minSpan: 1,
            series: [{ fn: function (x) { return price({ iv: x / 100 }); }, width: 3 }],
            markers: [{ x: st.iv * 100, label: 'IV ' + f.pct(st.iv, 0), kind: 'cur', at: 'axis' }],
            dot: { x: st.iv * 100, y: p, tone: 'amber' }
          });
        }
      }
      var fr = C.frame(update);
      update();

      return {
        destroy: function () { fr.cancel(); if (chart) chart.destroy(); }
      };
    }
  });
})();
