/*
 * Widget „scenario“ — „Co když…?“ pro pozici.
 * config: {legs:[{kind, side, strike, qty, days?, iv?}], S:100, days:30, iv:0.30, r:0.04,
 *          presets:[{name, dS:0.03, dDays:1, dIV:-0.25}], showBreakdown:true}
 * Prémie se na začátku spočtou Black–Scholesem. Posuvníky: změna ceny (−20 % … +20 %), uplynulé dny (0 … první expirace),
 * změna IV (−50 … +50 bodů). Výstupy: hodnota pozice před/po, zisk/ztráta a (showBreakdown) odhad řeckými písmeny
 * (delta, gama, théta, vega) proti přesnému přecenění modelem; „zbytek“ = rozdíl.
 * dS = zlomek S, dDays = dny, dIV = absolutní změna IV (−0.25 = −25 bodů).
 */
(function () {
  'use strict';
  var K = window.Kurz;

  K.registerWidget('scenario', {
    mount: function (el, config, ctx) {
      var C = K.ctl, f = K.fmt, h = K.h, P = K.payoff;
      var cfg = C.isObj(config) ? config : {};
      var done = C.doneFn(ctx);

      var S0 = C.num(cfg.S, 100, 0.01, 1e6);
      var days0 = C.num(cfg.days, 30, 0, 3650);
      var iv0 = C.num(cfg.iv, 0.30, 0.01, 5);
      var r = C.num(cfg.r, 0.04, -0.05, 0.5);
      var kStep = S0 >= 50 ? 5 : (S0 >= 10 ? 1 : 0.5);

      /* --- nohy: prémie z Black–Scholese při startu (přesně, bez zaokrouhlení) --- */
      var legs = C.arr(cfg.legs, []).map(function (l) {
        if (!C.isObj(l)) return null;
        var kind = C.oneOf(l.kind, ['call', 'put', 'stock'], null);
        if (!kind) return null;
        var side = C.oneOf(l.side, ['long', 'short'], 'long');
        if (kind === 'stock') return { kind: kind, side: side, qty: Math.round(C.num(l.qty, 100, 1, 1e6)), price: C.num(l.price, S0, 0, 1e6) };
        var leg = { kind: kind, side: side, strike: C.num(l.strike, Math.round(S0 / kStep) * kStep, 0.01, 1e6),
          qty: Math.round(C.num(l.qty, 1, 1, 1000)), days: C.num(l.days, days0, 0, 3650) };
        if (typeof l.iv === 'number' && isFinite(l.iv)) leg.iv = C.num(l.iv, iv0, 0.01, 5);
        return leg;
      }).filter(Boolean).slice(0, 8);
      if (!legs.length) legs = [{ kind: 'call', side: 'long', strike: Math.round(S0 / kStep) * kStep, qty: 1, days: days0 }];
      function legIv(l) { return typeof l.iv === 'number' ? l.iv : iv0; }
      legs.forEach(function (l) {
        if (l.kind === 'stock') return;
        l.premium = K.bs.price({ type: l.kind, S: S0, K: l.strike, T: l.days / 365, sigma: legIv(l), r: r });
      });
      var horizon = P.horizonDays(legs, { days: days0 });
      var hasOpt = legs.some(function (l) { return l.kind !== 'stock'; });

      /* řecká písmena pozice na startu (na celou pozici, v $) */
      var G = { delta: 0, gamma: 0, theta: 0, vega: 0 };
      var legG = legs.map(function (l) {
        var m = P.sign(l) * P.units(l);
        if (l.kind === 'stock') { G.delta += m; return { delta: 1, gamma: 0, theta: 0, vega: 0, m: m }; }
        var g = K.bs.greeks({ type: l.kind, S: S0, K: l.strike, T: l.days / 365, sigma: legIv(l), r: r });
        G.delta += g.delta * m; G.gamma += g.gamma * m; G.theta += g.theta * m; G.vega += g.vega * m;
        return { delta: g.delta, gamma: g.gamma, theta: g.theta, vega: g.vega, m: m };
      });

      var st = { dS: 0, dD: 0, dIV: 0 };
      var presets = C.arr(cfg.presets, []).filter(C.isObj).map(function (p) {
        return {
          name: String(p.name || 'Scénář'),
          dS: C.num(p.dS, 0, -0.2, 0.2),
          dD: Math.round(C.num(p.dDays, 0, 0, horizon)),
          dIV: C.num(p.dIV, 0, -0.5, 0.5)
        };
      });

      var root = C.root(el, 'scenario');

      /* --- pozice --- */
      var posList = h('ul', { class: 'w-sc-legs' });
      legs.forEach(function (l) {
        var shown = l.kind === 'stock' ? l : Object.assign({}, l, { premium: K.round(l.premium, 2) });
        posList.appendChild(h('li', { class: l.side === 'short' ? 'is-short' : 'is-long' },
          h('span', { class: 'w-leg-dot', 'aria-hidden': 'true' }), h('span', { text: P.describe(shown) })));
      });
      root.appendChild(h('div', { class: 'w-sec' },
        h('h4', { class: 'w-sec-t', text: 'Pozice' }),
        posList,
        h('p', { class: 'w-note', text: 'Start: XYZ ' + f.money(S0) + ', IV ' + f.pct(iv0, 0) + ', úrok ' + f.short(r * 100, 2) + K.NBSP + '%. Prémie spočítal model (za akcii).' })));

      /* --- předvolby a posuvníky --- */
      var chips = null;
      if (presets.length) {
        chips = C.chips({ label: 'Scénáře', value: null,
          options: presets.map(function (p, i) { return { value: i, label: p.name }; }),
          onChange: function (i) {
            var p = presets[i];
            sl.dS.set(p.dS, true); sl.dD.set(p.dD, true); sl.dIV.set(p.dIV, true);
            st.dS = sl.dS.get(); st.dD = sl.dD.get(); st.dIV = sl.dIV.get();
            done(); fr.schedule();
          } });
        root.appendChild(chips.el);
      }
      var sl = {};
      sl.dS = C.slider({ label: 'Změna ceny XYZ', min: -0.2, max: 0.2, step: 0.005, value: 0,
        format: function (v) { return f.signed(v * 100, 1) + K.NBSP + '% (' + f.money(S0 * (1 + v)) + ')'; },
        onInput: function (v) { st.dS = v; done(); fr.schedule(); } });
      sl.dD = C.slider({ label: 'Uplynulé dny', min: 0, max: Math.max(1, horizon), step: 1, value: 0,
        format: function (v) { return C.days(v) + (hasOpt ? ' (zbývá ' + f.short(Math.max(0, horizon - v), 0) + ')' : ''); },
        onInput: function (v) { st.dD = Math.min(v, horizon); done(); fr.schedule(); } });
      sl.dIV = C.slider({ label: 'Změna implikované volatility', min: -0.5, max: 0.5, step: 0.01, value: 0,
        format: function (v) {
          var pts = Math.round(v * 100);
          return f.signed(pts, 0) + K.NBSP + C.plural(pts, 'bod', 'body', 'bodů') + ' (IV ' + f.pct(Math.max(0.01, iv0 + v), 0) + ')';
        },
        onInput: function (v) { st.dIV = v; done(); fr.schedule(); } });
      if (horizon <= 0) sl.dD.input.disabled = true;
      root.appendChild(h('div', { class: 'w-controls' }, sl.dS.el, sl.dD.el, sl.dIV.el));

      /* --- výsledek --- */
      var big = h('div', { class: 'w-big' });
      var bigSub = h('span', { class: 'w-big-sub' });
      var stats = C.stats([
        { key: 'before', label: 'Hodnota pozice na začátku' },
        { key: 'after', label: 'Hodnota pozice po scénáři' }
      ]);
      var resNote = h('p', { class: 'w-note' });
      root.appendChild(h('div', { class: 'w-sec', 'aria-live': 'polite' },
        h('div', { class: 'w-panel' }, h('div', { class: 'w-pl-k', text: 'Zisk/ztráta celé pozice' }), big, bigSub),
        stats.el, resNote));

      /* --- rozklad podle řeckých písmen --- */
      var bd = null;
      if (cfg.showBreakdown !== false && hasOpt) {
        var tb = h('tbody');
        bd = { rows: {} };
        [['delta', 'Delta'], ['gamma', 'Gama'], ['theta', 'Théta'], ['vega', 'Vega'], ['est', 'Odhad celkem'], ['exact', 'Skutečnost (model)'], ['rest', 'Zbytek']].forEach(function (rw) {
          var lab = h('span', { class: 'w-bd-l', text: rw[1] });
          var det = h('span', { class: 'w-bd-d' });
          var val = h('td', { class: 'n' });
          var tr = h('tr', { class: 'w-bd-' + rw[0] }, h('td', null, lab, det), val);
          bd.rows[rw[0]] = { det: det, val: val };
          tb.appendChild(tr);
        });
        root.appendChild(h('div', { class: 'w-sec' },
          h('h4', { class: 'w-sec-t', text: 'Odhad pomocí řeckých písmen' }),
          h('div', { class: 'scroll w-table w-bd' }, h('table', null,
            h('thead', null, h('tr', null, h('th', { text: 'Složka' }), h('th', { class: 'n', text: 'Za pozici' }))), tb)),
          h('p', { class: 'w-note', text: 'Řecká písmena jsou jen místní odhad: při velkém pohybu ceny nebo blízko expirace roste zbytek.' })));
      }

      function posValue(S, ivShift, elapsed) {
        var v = 0;
        legs.forEach(function (l) {
          var m = P.sign(l) * P.units(l);
          if (l.kind === 'stock') { v += m * S; return; }
          var leg = Object.assign({}, l, { iv: Math.max(0.01, legIv(l) + ivShift) });
          v += m * P.legValue(leg, S, { r: r, daysElapsed: elapsed });
        });
        return v;
      }
      var before = posValue(S0, 0, 0);

      function setVal(node, x) { C.setText(node, f.signedMoney(x), C.tone(x)); }

      function update() {
        var S1 = S0 * (1 + st.dS);
        var dD = Math.min(st.dD, horizon);
        var after = posValue(S1, st.dIV, dD);
        var pl = after - before;
        C.setText(big, f.signedMoney(pl), C.tone(pl));
        C.setText(bigSub, 'XYZ ' + f.money(S1) + ' · po ' + C.days(dD) + ' · IV ' + f.pct(Math.max(0.01, iv0 + st.dIV), 0));
        stats.set('before', f.money(before));
        stats.set('after', f.money(after));
        var hasShort = legs.some(function (l) { return l.side === 'short'; });
        C.setText(resNote, 'Hodnota = co by pozice vynesla při uzavření' + (hasShort ? ' (prodané nohy se počítají se znaménkem minus)' : '') + '. Částky za celou pozici, 1 kontrakt = 100 akcií.');

        if (chips) {
          var match = null;
          presets.forEach(function (p, i) {
            if (match === null && Math.abs(p.dS - sl.dS.get()) < 1e-9 && p.dD === sl.dD.get() && Math.abs(p.dIV - sl.dIV.get()) < 1e-9) match = i;
          });
          chips.set(match, true);
        }

        if (!bd) return;
        var dSd = S1 - S0;
        var parts = { delta: G.delta * dSd, gamma: 0.5 * G.gamma * dSd * dSd, theta: G.theta * dD, vega: 0 };
        legs.forEach(function (l, i) {
          if (l.kind === 'stock') return;
          var eff = Math.max(0.01, legIv(l) + st.dIV) - legIv(l);
          parts.vega += legG[i].vega * legG[i].m * eff * 100;
        });
        var est = parts.delta + parts.gamma + parts.theta + parts.vega;
        var ivPts = Math.round((Math.max(0.01, iv0 + st.dIV) - iv0) * 100);
        C.setText(bd.rows.delta.det, 'delta pozice ' + f.num(G.delta, 1) + ' × změna ' + f.signed(dSd) + ' $');
        C.setText(bd.rows.gamma.det, '½ × gama pozice ' + f.num(G.gamma, 2) + ' × (' + f.num(dSd) + ' $)²');
        C.setText(bd.rows.theta.det, 'théta pozice ' + f.signedMoney(G.theta) + ' za den × ' + C.days(dD));
        C.setText(bd.rows.vega.det, 'vega pozice ' + f.num(G.vega, 2) + ' $ za bod × ' + f.signed(ivPts, 0) + ' ' + C.plural(ivPts, 'bod', 'body', 'bodů'));
        C.setText(bd.rows.est.det, 'součet čtyř řádků výše');
        C.setText(bd.rows.exact.det, 'přecenění Black–Scholesem');
        C.setText(bd.rows.rest.det, 'co řecká písmena nezachytí');
        setVal(bd.rows.delta.val, parts.delta);
        setVal(bd.rows.gamma.val, parts.gamma);
        setVal(bd.rows.theta.val, parts.theta);
        setVal(bd.rows.vega.val, parts.vega);
        setVal(bd.rows.est.val, est);
        setVal(bd.rows.exact.val, pl);
        setVal(bd.rows.rest.val, pl - est);
      }
      var fr = C.frame(update);
      update();

      return { destroy: function () { fr.cancel(); } };
    }
  });
})();
