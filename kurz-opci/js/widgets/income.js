/*
 * Widget „income“ — kalkulačka krytého callu (cc) a hotovostí krytého putu (csp).
 * config: {mode:'cc'|'csp', allowSwitch:true, S:50, K:52.5, premium:1.2, days:30, qty:1, costBasis:50}
 * cc:  příjem z prémie (prémie × 100 × kontrakty), výnos prémie / S, ročně (× 365 / dny, prostě),
 *      max. zisk při odkoupení ((K − nákupní cena + prémie) × 100 × kontrakty), bod zvratu dolů (nákupní cena − prémie), strop K.
 * csp: kolaterál K × 100 × kontrakty, příjem, výnos z kolaterálu prémie / K, ročně, efektivní nákupní cena = bod zvratu K − prémie,
 *      max. ztráta (K − prémie) × 100 × kontrakty.
 * Navíc malý výplatní diagram strategie při expiraci.
 */
(function () {
  'use strict';
  var K = window.Kurz;

  K.registerWidget('income', {
    mount: function (el, config, ctx) {
      var C = K.ctl, f = K.fmt, h = K.h, P = K.payoff;
      var cfg = C.isObj(config) ? config : {};
      var done = C.doneFn(ctx);

      var mode = C.oneOf(cfg.mode, ['cc', 'csp'], 'cc');
      var S0 = C.num(cfg.S, 50, 0.01, 1e6);
      var st = {
        S: S0,
        K: C.num(cfg.K, mode === 'csp' ? S0 : K.round(S0 * 1.05, 2), 0.01, 1e6),
        premium: C.num(cfg.premium, 1.2, 0, 1e6),
        days: Math.round(C.num(cfg.days, 30, 0, 3650)),
        qty: Math.round(C.num(cfg.qty, 1, 1, 1000)),
        costBasis: C.num(cfg.costBasis, S0, 0, 1e6)
      };
      var pxStep = S0 >= 20 ? 0.5 : 0.05;

      var root = C.root(el, 'income');

      var modeDesc = h('p', { class: 'w-note' });
      if (cfg.allowSwitch !== false) {
        root.appendChild(h('div', { class: 'w-sec' }, C.seg({ label: 'Strategie', hideLabel: true, value: mode,
          options: [{ value: 'cc', label: 'Krytý call' }, { value: 'csp', label: 'Krytý put (CSP)' }],
          onChange: function (v) { if (v !== mode) { mode = v; done(); layout(); fr.schedule(); } } }).el, modeDesc));
      } else {
        root.appendChild(modeDesc);
      }

      /* --- vstupy --- */
      function stp(key, label, step, min, dec) {
        return C.stepper({ label: label, inline: true, value: st[key], step: step, min: min, max: 1e6, decimals: dec,
          onChange: function (v) { st[key] = v; done(); fr.schedule(); } });
      }
      var inS = stp('S', 'Cena akcie XYZ ($)', pxStep, 0.01, 2);
      var inCost = stp('costBasis', 'Nákupní cena akcií ($)', pxStep, 0, 2);
      var inK = stp('K', 'Strike ($)', pxStep, 0.01, 2);
      var inPrem = stp('premium', 'Prémie ($ za akcii)', 0.05, 0, 2);
      var inDays = C.stepper({ label: 'Dny do expirace', inline: true, value: st.days, step: 1, min: 0, max: 3650, decimals: 0,
        onChange: function (v) { st.days = Math.round(v); done(); fr.schedule(); } });
      var inQty = C.stepper({ label: 'Počet kontraktů', inline: true, value: st.qty, step: 1, min: 1, max: 1000, decimals: 0,
        onChange: function (v) { st.qty = Math.round(v); done(); fr.schedule(); } });
      var inputs = h('div', { class: 'w-steppers is-inline' }, inS.el, inCost.el, inK.el, inPrem.el, inDays.el, inQty.el);
      root.appendChild(inputs);

      /* --- výsledky --- */
      var sent = h('p', { class: 'w-sentence' });
      root.appendChild(h('div', { class: 'w-panel', 'aria-live': 'polite' }, sent));
      var stats = C.stats([
        { key: 'a', label: '' }, { key: 'b', label: '' }, { key: 'c', label: '' },
        { key: 'd', label: '' }, { key: 'e', label: '' }, { key: 'f', label: '' }
      ]);
      root.appendChild(stats.el);

      var legs = [];
      var chart = K.chart.create(root, {
        size: 's',
        label: 'Výplatní diagram strategie při expiraci',
        idle: 'Táhni prstem po grafu a uvidíš výsledek při jiné ceně XYZ.',
        snap: pxStep,
        onInteract: done,
        readout: function (x) {
          var v = P.pnlAtExpiry(legs, x);
          return [{ t: 'XYZ ' + f.money(x) + ' → ' }, { t: f.signedMoney(v), c: C.tone(v) }];
        }
      });

      function layout() {
        inCost.el.hidden = mode !== 'cc';
        C.setText(modeDesc, mode === 'cc'
          ? 'Krytý call: vlastníš akcie a prodáš na ně call. Prémie je tvoje hned, ale růst akcií nad strike už nevyděláš.'
          : 'Hotovostí krytý put: máš stranou hotovost na nákup akcií a prodáš put. Prémie je tvoje hned; když akcie spadnou pod strike, koupíš je.');
      }

      function update() {
        var n = st.qty, sh = n * 100;
        var income = st.premium * 100 * n;
        var annual = function (ret) { return st.days > 0 ? ret * 365 / st.days : NaN; };
        var cnt = C.contracts(n);
        if (mode === 'cc') {
          var ret = st.S > 0 ? st.premium / st.S : 0;
          var maxP = (st.K - st.costBasis + st.premium) * 100 * n;
          var be = st.costBasis - st.premium;
          C.setText(sent, 'Máš ' + C.shares(sh) + ' XYZ koupených za ' + f.money(st.costBasis) + ' a prodáš call (' + cnt + ') se strikem ' +
            f.money(st.K) + ' za ' + f.money(st.premium) + '. Hned dostaneš ' + f.money(income) + '. Když XYZ při expiraci skončí nad ' +
            f.money(st.K) + ', akcie ti odkoupí za strike a celkem ' + (maxP >= 0 ? 'vyděláš ' : 'proděláš ') + f.money(Math.abs(maxP)) + '.');
          stats.label('a', 'Příjem z prémie'); stats.set('a', f.money(income), 'profit'); stats.sub('a', f.money(st.premium) + ' × 100 × ' + f.short(n, 0));
          stats.label('b', 'Výnos za ' + C.days(st.days)); stats.set('b', f.pct(ret, 2)); stats.sub('b', 'prémie / cena akcie');
          stats.label('c', 'Ročně (zjednodušeně)'); stats.set('c', isFinite(annual(ret)) ? f.pct(annual(ret), 1) : '–'); stats.sub('c', '× 365 / ' + f.short(st.days, 0) + ' dní');
          stats.label('d', 'Max. zisk při odkoupení'); stats.set('d', f.signedMoney(maxP), C.tone(maxP)); stats.sub('d', '(strike − nákup + prémie) × 100');
          stats.label('e', 'Bod zvratu dolů'); stats.set('e', f.money(be)); stats.sub('e', 'nákupní cena − prémie');
          stats.label('f', 'Strop'); stats.set('f', f.money(st.K)); stats.sub('f', 'nad strikem už víc nevyděláš');
          legs = [{ kind: 'stock', side: 'long', price: st.costBasis, qty: sh }, { kind: 'call', side: 'short', strike: st.K, premium: st.premium, qty: n }];
        } else {
          var coll = st.K * 100 * n;
          var retc = st.K > 0 ? st.premium / st.K : 0;
          var eff = st.K - st.premium;
          var maxL = -eff * 100 * n;
          C.setText(sent, 'Odložíš si ' + f.money(coll) + ' jako zajištění a prodáš put (' + cnt + ') se strikem ' + f.money(st.K) + ' za ' +
            f.money(st.premium) + '. Hned dostaneš ' + f.money(income) + '. Když XYZ při expiraci skončí pod ' + f.money(st.K) + ', koupíš ' +
            C.shares(sh) + ' za strike – po započtení prémie efektivně za ' + f.money(eff) + ' za akcii.');
          stats.label('a', 'Kolaterál (hotovost)'); stats.set('a', f.money(coll)); stats.sub('a', 'strike × 100 × ' + f.short(n, 0));
          stats.label('b', 'Příjem z prémie'); stats.set('b', f.money(income), 'profit'); stats.sub('b', f.money(st.premium) + ' × 100 × ' + f.short(n, 0));
          stats.label('c', 'Výnos z kolaterálu'); stats.set('c', f.pct(retc, 2)); stats.sub('c', 'za ' + C.days(st.days) + ' (prémie / strike)');
          stats.label('d', 'Ročně (zjednodušeně)'); stats.set('d', isFinite(annual(retc)) ? f.pct(annual(retc), 1) : '–'); stats.sub('d', '× 365 / ' + f.short(st.days, 0) + ' dní');
          stats.label('e', 'Efektivní nákupní cena'); stats.set('e', f.money(eff)); stats.sub('e', '= bod zvratu (strike − prémie)');
          stats.label('f', 'Max. ztráta'); stats.set('f', f.signedMoney(maxL), C.tone(maxL)); stats.sub('f', 'kdyby XYZ spadla na nulu');
          legs = [{ kind: 'put', side: 'short', strike: st.K, premium: st.premium, qty: n }];
        }

        var an = P.analyze(legs);
        var bes = an.breakevens.map(function (b) { return K.round(b, 2); });
        var lv = [st.S, st.K].concat(mode === 'cc' ? [st.costBasis] : []).concat(bes);
        var lo = Math.min.apply(null, lv), hi = Math.max.apply(null, lv);
        var pad = Math.max((hi - lo) * 0.6, st.S * 0.25);
        var markers = bes.map(function (b) { return { x: b, label: 'BZ ' + f.num(b), kind: 'be' }; });
        markers.push({ x: st.K, label: 'strike ' + f.short(st.K, 2), kind: 'strike' });
        markers.push({ x: st.S, label: 'XYZ ' + f.short(st.S, 2), kind: 'spot', at: 'axis' });
        chart.setCaption('Zisk/ztráta celé pozice v $ při expiraci podle ceny XYZ' + (mode === 'cc' ? ' (akcie + prodaný call).' : ' (prodaný put).') + ' BZ = bod zvratu.');
        chart.set({
          x: [Math.max(0, K.round(lo - pad, 2)), K.round(hi + pad, 2)], zero: true, minSpan: 100,
          series: [{ pnl: true, fn: function (x) { return P.pnlAtExpiry(legs, x); }, kinks: [st.K] }],
          markers: markers,
          dot: { x: st.S, y: P.pnlAtExpiry(legs, st.S), pnl: true }
        });
      }
      var fr = C.frame(update);
      layout();
      update();

      return { destroy: function () { fr.cancel(); chart.destroy(); } };
    }
  });
})();
