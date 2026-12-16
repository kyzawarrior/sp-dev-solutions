/*
 * Widget „payoff“ — výplatní diagram vícenohé pozice.
 * config: {legs:[…], presets:[{name, legs}], editable:false|true|['strike','premium','qty','side','kind'], addRemove:false,
 *          showT0:false, iv:0.30, r:0.04, days:30, spot:100, range:[60,140], compareStock:false|true|{shares:100, price:100},
 *          showStats:true, showTable:false|true|[80,90,100,110,120], title}
 * Graf P/L při (první) expiraci se zelenou/červenou plochou, nulovou čarou, body zvratu, značkou ceny a křížem.
 * Statistiky z K.payoff.analyze. Předvolby = čipy (výběr nahradí nohy). Úpravy: řádky nohou se steppery.
 * Prázdné legs → první předvolba. Noha bez prémie dostane prémii z Black–Scholese (spot, iv, r, days).
 */
(function () {
  'use strict';
  var K = window.Kurz;

  var ALL_FIELDS = ['strike', 'premium', 'qty', 'side'];
  var MAX_LEGS = 8;

  K.registerWidget('payoff', {
    mount: function (el, config, ctx) {
      var C = K.ctl, f = K.fmt, h = K.h, P = K.payoff;
      var cfg = C.isObj(config) ? config : {};
      var done = C.doneFn(ctx);

      var iv = C.num(cfg.iv, 0.30, 0.01, 5);
      var r = C.num(cfg.r, 0.04, -0.05, 0.5);
      var days = C.num(cfg.days, 30, 0, 3650);
      var opts = { iv: iv, r: r, days: days };

      /* --- spot: z konfigurace, jinak z akciové nohy, jinak 100 (nebo průměr striků, když jsou daleko) --- */
      var rawLegs = C.arr(cfg.legs, []);
      var rawPresets = C.arr(cfg.presets, []).filter(function (p) { return C.isObj(p) && Array.isArray(p.legs) && p.legs.length; });
      var spot = C.num(cfg.spot, NaN, 0.01, 1e6);
      if (!isFinite(spot)) {
        var src = rawLegs.length ? rawLegs : (rawPresets[0] ? rawPresets[0].legs : []);
        var stock = src.filter(function (l) { return C.isObj(l) && l.kind === 'stock' && typeof l.price === 'number'; })[0];
        var ks = src.filter(function (l) { return C.isObj(l) && typeof l.strike === 'number' && l.strike > 0; }).map(function (l) { return l.strike; });
        if (stock && stock.price > 0) spot = stock.price;
        else if (ks.length && ks.some(function (k) { return k < 60 || k > 140; })) spot = K.round(ks.reduce(function (a, b) { return a + b; }, 0) / ks.length, 2);
        else spot = 100;
      }
      var kStep = spot >= 50 ? 5 : (spot >= 10 ? 1 : 0.5);
      function roundStrike(x) { return K.round(Math.max(kStep, Math.round(x / kStep) * kStep), 4); }

      function bsPremium(leg) {
        var d = typeof leg.days === 'number' ? leg.days : days;
        return K.round(K.bs.price({ type: leg.kind, S: spot, K: leg.strike, T: d / 365, sigma: typeof leg.iv === 'number' ? leg.iv : iv, r: r }), 2);
      }
      function normLeg(l) {
        if (!C.isObj(l)) return null;
        var kind = C.oneOf(l.kind, ['call', 'put', 'stock'], null);
        if (!kind) return null;
        var side = C.oneOf(l.side, ['long', 'short'], 'long');
        if (kind === 'stock') return { kind: kind, side: side, price: C.num(l.price, spot, 0, 1e6), qty: Math.round(C.num(l.qty, 100, 1, 1e6)) };
        var leg = { kind: kind, side: side, strike: C.num(l.strike, roundStrike(spot), 0.01, 1e6), qty: Math.round(C.num(l.qty, 1, 1, 1000)) };
        if (typeof l.days === 'number' && isFinite(l.days)) leg.days = C.num(l.days, days, 0, 3650);
        if (typeof l.iv === 'number' && isFinite(l.iv)) leg.iv = C.num(l.iv, iv, 0.01, 5);
        var prem = C.num(l.premium, NaN, 0, 1e6);
        leg.premium = isFinite(prem) ? prem : bsPremium(leg);
        return leg;
      }
      function normLegs(list) { return C.arr(list, []).map(normLeg).filter(Boolean).slice(0, MAX_LEGS); }

      var presets = rawPresets.map(function (p) { return { name: String(p.name || 'Předvolba'), legs: normLegs(p.legs) }; })
        .filter(function (p) { return p.legs.length; });
      var initial = normLegs(rawLegs);
      /* čip předvolby je stisknutý, když pozice přesně odpovídá některé předvolbě */
      function matchPreset(list) {
        var key = JSON.stringify(list);
        for (var i = 0; i < presets.length; i++) if (JSON.stringify(presets[i].legs) === key) return i;
        return null;
      }
      var activePreset = matchPreset(initial);
      if (!initial.length && presets.length) { initial = C.clone(presets[0].legs); activePreset = 0; }
      if (!initial.length) initial = [normLeg({ kind: 'call', side: 'long', strike: roundStrike(spot) })];
      var legs = C.clone(initial);

      var addRemove = cfg.addRemove === true;
      var fields;
      if (cfg.editable === true) fields = ALL_FIELDS.slice();
      else if (Array.isArray(cfg.editable)) fields = cfg.editable.filter(function (x) { return ALL_FIELDS.indexOf(x) >= 0 || x === 'kind'; });
      else fields = [];
      if (addRemove) {
        /* přidané nohy musí jít upravit: přidat/odebrat zapíná i úpravy (včetně call/put) */
        ALL_FIELDS.forEach(function (x) { if (fields.indexOf(x) < 0) fields.push(x); });
        if (fields.indexOf('kind') < 0) fields.push('kind');
      }
      var editable = fields.length > 0;
      var can = function (x) { return fields.indexOf(x) >= 0; };

      var cmp = null;
      if (cfg.compareStock === true) cmp = { shares: 100, price: spot };
      else if (C.isObj(cfg.compareStock)) cmp = { shares: Math.round(C.num(cfg.compareStock.shares, 100, 1, 1e6)), price: C.num(cfg.compareStock.price, spot, 0.01, 1e6) };
      var showT0 = cfg.showT0 === true;
      var showStats = cfg.showStats !== false;

      var baseRange = Array.isArray(cfg.range) && typeof cfg.range[0] === 'number' && typeof cfg.range[1] === 'number' &&
        isFinite(cfg.range[0]) && isFinite(cfg.range[1]) && cfg.range[1] > cfg.range[0]
        ? [Math.max(0, cfg.range[0]), cfg.range[1]] : [K.round(spot * 0.6, 2), K.round(spot * 1.4, 2)];
      if (!(baseRange[1] > baseRange[0])) baseRange = [K.round(spot * 0.6, 2), K.round(spot * 1.4, 2)];

      var root = C.root(el, 'payoff');
      if (cfg.title) root.appendChild(h('h3', { class: 'w-title', text: String(cfg.title) }));

      /* --- předvolby --- */
      var chips = null;
      if (presets.length) {
        chips = C.chips({ label: 'Předvolby', value: activePreset,
          options: presets.map(function (p, i) { return { value: i, label: p.name }; }),
          onChange: function (i) { legs = C.clone(presets[i].legs); activePreset = i; openIdx = legs.length === 1 ? 0 : -1; done(); rebuildLegs(); update(); } });
        root.appendChild(chips.el);
      }

      /* --- graf --- */
      var chart = K.chart.create(root, {
        label: 'Výplatní diagram pozice',
        idle: 'Táhni prstem po grafu a uvidíš zisk/ztrátu při jiné ceně XYZ.',
        snap: spot >= 20 ? 0.5 : 0.05,
        onInteract: done,
        readout: readout
      });

      /* --- statistiky --- */
      var stats = null, statNote = null;
      if (showStats) {
        stats = C.stats([
          { key: 'max', label: 'Max. zisk' },
          { key: 'min', label: 'Max. ztráta' },
          { key: 'be', label: 'Bod zvratu' },
          { key: 'net', label: 'Zaplaceno' }
        ]);
        statNote = h('p', { class: 'w-note' });
        root.appendChild(h('div', { class: 'w-sec' }, stats.el, statNote));
      }

      /* --- nohy pozice --- */
      var legsSec = h('div', { class: 'w-sec w-legs' });
      var legsHead = h(cfg.title ? 'h4' : 'h3', { class: 'w-sec-t' }); // pod nadpisem kroku (h2) bez přeskočené úrovně
      var legsList = h('div', { class: 'w-leg-list' });
      legsSec.appendChild(legsHead);
      legsSec.appendChild(legsList);
      var actions = h('div', { class: 'w-actions' });
      var addBtn = null;
      if (addRemove) {
        addBtn = h('button', { type: 'button', class: 'btn btn-s' }, C.icon('plus', 18), 'Přidat nohu');
        addBtn.addEventListener('click', function () {
          if (legs.length >= MAX_LEGS) return;
          legs.push(normLeg({ kind: 'call', side: 'long', strike: roundStrike(spot) }));
          openIdx = legs.length - 1;
          activePreset = null; if (chips) chips.set(null, true);
          done(); rebuildLegs(); update();
          var row = legsList.children[openIdx];
          var first = row && row.querySelector('button, input');
          if (first) first.focus();
        });
        actions.appendChild(addBtn);
      }
      if (editable) {
        var resetBtn = h('button', { type: 'button', class: 'btn btn-s btn-ghost' }, C.icon('reset', 18), 'Obnovit');
        resetBtn.addEventListener('click', function () {
          legs = C.clone(initial);
          activePreset = matchPreset(initial);
          if (chips) chips.set(activePreset, true);
          openIdx = legs.length === 1 ? 0 : -1;
          done(); rebuildLegs(); update();
        });
        actions.appendChild(resetBtn);
      }
      if (actions.children.length) legsSec.appendChild(actions);
      root.appendChild(legsSec);

      /* --- tabulka --- */
      var tableWrap = null, tbody = null, theadRow = null;
      var tablePrices = null;
      if (cfg.showTable === true || Array.isArray(cfg.showTable)) {
        if (Array.isArray(cfg.showTable)) {
          tablePrices = cfg.showTable.filter(function (x) { return typeof x === 'number' && isFinite(x) && x >= 0; }).slice(0, 15);
        }
        if (!tablePrices || !tablePrices.length) {
          var st = spot >= 50 ? 5 : (spot >= 10 ? 1 : 0.5);
          tablePrices = [0.8, 0.9, 1, 1.1, 1.2].map(function (m) { return K.round(Math.round(spot * m / st) * st, 2); });
        }
        theadRow = h('tr');
        tbody = h('tbody');
        tableWrap = h('div', { class: 'scroll w-table' }, h('table', null, h('caption', { class: 'w-note', text: 'Zisk/ztráta celé pozice při expiraci' }), h('thead', null, theadRow), tbody));
        root.appendChild(tableWrap);
      }

      /* --- řádky nohou --- */
      var openIdx = legs.length === 1 && editable ? 0 : -1;
      var rowRefs = [];

      function legHeadText(leg) { return P.describe(leg); }

      function rebuildLegs() {
        while (legsList.firstChild) legsList.removeChild(legsList.firstChild);
        rowRefs = [];
        C.setText(legsHead, legs.length === 1 ? 'Pozice' : 'Pozice (' + f.short(legs.length) + ' ' + C.plural(legs.length, 'noha', 'nohy', 'noh') + ')');
        if (!legs.length) {
          legsList.appendChild(h('p', { class: 'w-note', text: 'Pozice je prázdná – přidej nohu.' }));
        }
        legs.forEach(function (leg, i) { legsList.appendChild(buildRow(leg, i)); });
        if (addBtn) addBtn.disabled = legs.length >= MAX_LEGS;
      }

      function buildRow(leg, i) {
        var row = h('div', { class: 'w-leg' + (leg.side === 'short' ? ' is-short' : ' is-long') });
        var ref = { row: row };
        rowRefs[i] = ref;
        var text = h('span', { class: 'w-leg-t', text: legHeadText(leg) });
        ref.text = text;
        if (!editable && !addRemove) {
          row.appendChild(h('div', { class: 'w-leg-head is-static' }, h('span', { class: 'w-leg-dot', 'aria-hidden': 'true' }), text));
          return row;
        }
        var bodyId = K.uid('w-leg');
        var head = h('div', { class: 'w-leg-head' });
        if (editable) {
          var tog = h('button', { type: 'button', class: 'w-leg-tog', 'aria-expanded': openIdx === i ? 'true' : 'false', 'aria-controls': bodyId },
            h('span', { class: 'w-leg-dot', 'aria-hidden': 'true' }), text, h('span', { class: 'w-leg-chev', 'aria-hidden': 'true' }));
          tog.addEventListener('click', function () {
            openIdx = openIdx === i ? -1 : i;
            rowRefs.forEach(function (rr, j) {
              if (!rr || !rr.body) return;
              rr.body.hidden = openIdx !== j;
              rr.tog.setAttribute('aria-expanded', openIdx === j ? 'true' : 'false');
            });
          });
          ref.tog = tog;
          head.appendChild(tog);
        } else {
          head.appendChild(h('div', { class: 'w-leg-tog is-static' }, h('span', { class: 'w-leg-dot', 'aria-hidden': 'true' }), text));
        }
        if (addRemove) {
          var rm = h('button', { type: 'button', class: 'icon-btn w-leg-rm', 'aria-label': 'Odebrat nohu: ' + legHeadText(leg) }, C.icon('x', 20));
          rm.addEventListener('click', function () {
            legs.splice(i, 1);
            if (openIdx === i) openIdx = -1; else if (openIdx > i) openIdx--;
            activePreset = null; if (chips) chips.set(null, true);
            done(); rebuildLegs(); update();
            var focusTo = legsList.querySelector('.w-leg-tog, .w-leg-rm') || addBtn;
            if (focusTo && focusTo.focus) focusTo.focus();
          });
          ref.rm = rm;
          head.appendChild(rm);
        }
        row.appendChild(head);
        if (!editable) return row;

        var body = h('div', { class: 'w-leg-body', id: bodyId });
        body.hidden = openIdx !== i;
        ref.body = body;
        var segs = h('div', { class: 'w-segrow' });
        var isOpt = leg.kind !== 'stock';
        if (isOpt && can('kind')) {
          segs.appendChild(C.seg({ label: 'Typ', hideLabel: true, value: leg.kind,
            options: [{ value: 'call', label: 'Call' }, { value: 'put', label: 'Put' }],
            onChange: function (v) {
              if (leg.kind === v) return;
              leg.kind = v; leg.premium = bsPremium(leg);
              if (ref.prem) ref.prem.set(leg.premium, true);
              edited();
            } }).el);
        }
        if (can('side')) {
          segs.appendChild(C.seg({ label: 'Strana', hideLabel: true, value: leg.side,
            options: isOpt ? [{ value: 'long', label: 'Koupený' }, { value: 'short', label: 'Prodaný' }]
              : [{ value: 'long', label: 'Koupené' }, { value: 'short', label: 'Prodané' }],
            onChange: function (v) { leg.side = v; edited(); } }).el);
        }
        if (segs.children.length) body.appendChild(segs);
        var steps = h('div', { class: 'w-steppers is-inline' });
        if (isOpt) {
          if (can('strike')) {
            steps.appendChild(C.stepper({ label: 'Strike ($)', inline: true, value: leg.strike, step: kStep, min: kStep, max: 1e6, decimals: 2,
              format: function (v) { return f.short(v); },
              onChange: function (v) { leg.strike = v; edited(); } }).el);
          }
          if (can('premium')) {
            ref.prem = C.stepper({ label: 'Prémie ($ za akcii)', inline: true, value: leg.premium, step: 0.05, min: 0, max: 1e6, decimals: 2,
              onChange: function (v) { leg.premium = v; edited(); } });
            steps.appendChild(ref.prem.el);
          }
          if (can('qty')) {
            steps.appendChild(C.stepper({ label: 'Počet kontraktů', inline: true, value: leg.qty, step: 1, min: 1, max: 100, decimals: 0,
              onChange: function (v) { leg.qty = Math.round(v); edited(); } }).el);
          }
        } else {
          if (can('strike') || can('premium')) {
            steps.appendChild(C.stepper({ label: 'Cena akcie ($)', inline: true, value: leg.price, step: spot >= 20 ? 1 : 0.5, min: 0, max: 1e6, decimals: 2,
              onChange: function (v) { leg.price = v; edited(); } }).el);
          }
          if (can('qty')) {
            steps.appendChild(C.stepper({ label: 'Počet akcií', inline: true, value: leg.qty, step: 100, min: 1, max: 1e6, decimals: 0,
              onChange: function (v) { leg.qty = Math.round(v); edited(); } }).el);
          }
        }
        if (steps.children.length) body.appendChild(steps);
        row.appendChild(body);

        function edited() {
          row.className = 'w-leg' + (leg.side === 'short' ? ' is-short' : ' is-long');
          C.setText(text, legHeadText(leg));
          if (ref.rm) ref.rm.setAttribute('aria-label', 'Odebrat nohu: ' + legHeadText(leg));
          if (activePreset !== null) { activePreset = null; if (chips) chips.set(null, true); }
          done();
          fr.schedule();
        }
        return row;
      }

      /* --- výpočty --- */
      var an = null, multi = false, hz = 0;
      function stockPnl(S) { return cmp ? cmp.shares * (S - cmp.price) : 0; }
      function expPnl(S) { return P.pnlAtExpiry(legs, S, opts); }
      function nowPnl(S) { return P.pnl(legs, S, { iv: iv, r: r, days: days, daysElapsed: 0 }); }

      function readout(x) {
        var v = expPnl(x);
        var out = [{ t: 'Cena XYZ ' + f.money(x) + ' → P/L ' }, { t: f.signedMoney(v), c: C.tone(v) }];
        var extra = [];
        if (showT0) extra.push('dnes ' + f.signedMoney(nowPnl(x)));
        if (cmp) extra.push(C.shares(cmp.shares) + ' ' + f.signedMoney(stockPnl(x)));
        if (extra.length) out.push({ t: extra.join(' · '), c: 'w-rd-2' });
        return out;
      }

      function xRange() {
        var lo = baseRange[0], hi = baseRange[1], pad = (hi - lo) * 0.08;
        var lv = [];
        legs.forEach(function (l) { lv.push(l.kind === 'stock' ? l.price : l.strike); });
        (an ? an.breakevens : []).forEach(function (b) { lv.push(b); });
        lv.forEach(function (v) {
          if (!(v > 0) || !isFinite(v)) return;
          if (v - pad < lo) lo = Math.max(0, Math.max(v - pad, baseRange[0] - (baseRange[1] - baseRange[0]) * 2));
          if (v + pad > hi) hi = Math.min(v + pad, baseRange[1] + (baseRange[1] - baseRange[0]) * 2);
        });
        return [K.round(lo, 2), K.round(hi, 2)];
      }

      function fmtLimit(v, kind) {
        if (v === Infinity) return { t: kind === 'max' ? 'neomezený' : 'neomezená', c: 'profit' };
        if (v === -Infinity) return { t: kind === 'max' ? 'neomezený' : 'neomezená', c: 'loss' };
        return { t: f.signedMoney(v), c: C.tone(v) };
      }

      function update() {
        multi = P.isMultiExpiry(legs, opts);
        hz = P.horizonDays(legs, opts);
        an = legs.length ? P.analyze(legs, Object.assign({}, opts, { spot: spot })) : null;
        var bes = an ? an.breakevens.map(function (b) { return K.round(b, 2); }) : [];

        if (stats) {
          var mx = fmtLimit(an ? an.maxProfit : 0, 'max'), mn = fmtLimit(an ? an.maxLoss : 0, 'min');
          stats.set('max', mx.t, mx.c);
          stats.set('min', mn.t, mn.c);
          stats.label('be', bes.length > 1 ? 'Body zvratu' : 'Bod zvratu');
          stats.set('be', bes.length ? bes.map(function (b) { return f.money(b); }).join(' a ') : 'není');
          var net = an ? an.netPremium : 0;
          if (net < -1e-9) { stats.label('net', 'Zaplaceno'); stats.set('net', f.money(-net)); stats.sub('net', 'čistá prémie (debet)'); }
          else if (net > 1e-9) { stats.label('net', 'Přijato'); stats.set('net', f.money(net)); stats.sub('net', 'čistá prémie (kredit)'); }
          else { stats.label('net', 'Prémie celkem'); stats.set('net', f.money(0)); stats.sub('net', 'bez čisté platby'); }
          C.setText(statNote, multi
            ? 'Částky jsou za celou pozici (1 kontrakt = 100 akcií) při první expiraci za ' + C.days(hz) + '; delší opce je oceněná modelem (IV ' + f.pct(iv, 0) + ').'
            : 'Částky jsou za celou pozici (1 kontrakt = 100 akcií) při expiraci.');
        }

        if (tbody) renderTable();
        var vals = legs.map(function (l) { return l.kind === 'stock' ? null : l.strike; }).filter(function (x) { return x != null; });

        var series = [];
        if (cmp) series.push({ fn: stockPnl, dashed: true, label: 'akcie', cls: 'is-muted', labelCls: '', cross: true });
        if (showT0 && legs.length) series.push({ fn: nowPnl, dashed: true, label: 'dnes', cls: 'is-blue', labelCls: 'is-blue', color: 'var(--blue)', labelColor: 'var(--link)' });
        series.push({ fn: expPnl, kinks: vals, pnl: true });

        var markers = bes.map(function (b) { return { x: b, label: 'BZ ' + f.num(b), kind: 'be' }; });
        markers.push({ x: spot, label: 'XYZ ' + f.short(spot), kind: 'spot', at: 'axis' });
        chart.setCaption((multi
          ? 'Zisk/ztráta celé pozice v $ při první expiraci (za ' + C.days(hz) + ') podle ceny XYZ. BZ = bod zvratu.'
          : 'Zisk/ztráta celé pozice v $ při expiraci podle ceny XYZ. BZ = bod zvratu.') +
          (showT0 ? ' Čárkovaně „dnes“: hodnota podle modelu (IV ' + f.pct(iv, 0) + ').' : '') +
          (cmp ? ' Čárkovaně „akcie“: ' + C.shares(cmp.shares) + ' koupených za ' + f.money(cmp.price) + '.' : ''));
        chart.set({
          x: xRange(), zero: true, minSpan: 100,
          series: series,
          markers: markers,
          dot: legs.length ? { x: spot, y: expPnl(spot), pnl: true } : null
        });
      }

      function renderTable() {
        while (theadRow.firstChild) theadRow.removeChild(theadRow.firstChild);
        theadRow.appendChild(h('th', { class: 'n', text: 'Cena XYZ' }));
        theadRow.appendChild(h('th', { class: 'n', text: 'Zisk/ztráta pozice' }));
        if (cmp) theadRow.appendChild(h('th', { class: 'n', text: 'Jen akcie' }));
        while (tbody.firstChild) tbody.removeChild(tbody.firstChild);
        tablePrices.forEach(function (S) {
          var v = expPnl(S);
          var tr = h('tr', null,
            h('td', { class: 'n', text: f.money(S) }),
            h('td', { class: 'n' + (C.tone(v) ? ' ' + C.tone(v) : ''), text: f.signedMoney(v) }));
          if (cmp) { var sv = stockPnl(S); tr.appendChild(h('td', { class: 'n' + (C.tone(sv) ? ' ' + C.tone(sv) : ''), text: f.signedMoney(sv) })); }
          tbody.appendChild(tr);
        });
      }

      var fr = C.frame(update);
      rebuildLegs();
      update();

      return {
        destroy: function () { fr.cancel(); chart.destroy(); }
      };
    }
  });
})();
