/*
 * Widget „expiry“ — co se stane při expiraci.
 * config: {type:'call'|'put', side:'long'|'short', strike:100, premium:4.5, price:110, min, max, step:0.5, qty:1,
 *          lock:['type','side','strike','premium'], showChart:true}
 * Posuvník ceny XYZ při expiraci → stav (v/na/mimo peníze), uplatnění + věta s vysvětlením,
 * vnitřní hodnota, zisk/ztráta za akcii i za pozici, bod zvratu, malý výplatní diagram s aktuálním bodem.
 * `lock` skryje uvedené ovládací prvky (výchozí: zamčeno vše kromě ceny). Výchozí rozsah = strike ± 40 %.
 */
(function () {
  'use strict';
  var K = window.Kurz;

  function strikeStep(k) { return k >= 50 ? 5 : (k >= 10 ? 1 : 0.5); }

  /** Věta, co se při expiraci stane (česky, s konkrétními čísly). */
  function sentence(st, S, pnl) {
    var f = K.fmt, C = K.ctl;
    var n = C.shares(st.qty * 100);
    var Ks = f.money(st.strike), Ss = f.money(S), P = f.signedMoney(pnl);
    var call = st.type === 'call';
    var name = call ? 'Call' : 'Put';
    var diff = call ? S - st.strike : st.strike - S;
    var itm = diff > 0.004, atm = Math.abs(diff) <= 0.004;
    if (st.side === 'long') {
      if (itm) {
        return name + ' je v penězích: kupující uplatní právo ' + (call
          ? 'koupit ' + n + ' za ' + Ks + ' a hned je může prodat za ' + Ss + '.'
          : 'prodat ' + n + ' za ' + Ks + ', přestože na trhu mají cenu jen ' + Ss + '.') +
          ' Po odečtení prémie: ' + P + '.' + (pnl < -0.004 ? ' Uplatnění aspoň zmenší ztrátu.' : '');
      }
      if (atm) return name + ' je přesně na penězích: uplatnění nic nepřinese, opce propadne bezcenná. Ztráta = zaplacená prémie: ' + P + '.';
      return name + ' je mimo peníze: ' + (call ? 'kupovat za ' + Ks + ' akcie, které jsou na trhu za ' + Ss
        : 'prodávat za ' + Ks + ' akcie, za které trh platí ' + Ss) +
        ', nedává smysl. Opce propadne bezcenná a kupující ztratí prémii: ' + P + '.';
    }
    if (itm) {
      return name + ' je v penězích: kupující ho uplatní a tobě ho přidělí – ' + (call
        ? 'musíš prodat ' + n + ' za ' + Ks + ', i když mají na trhu cenu ' + Ss + '.'
        : 'musíš koupit ' + n + ' za ' + Ks + ', i když mají na trhu cenu jen ' + Ss + '.') +
        ' Po započtení přijaté prémie: ' + P + '.';
    }
    if (atm) return name + ' je přesně na penězích: kupující ho neuplatní, opce propadne a celá prémie zůstává tobě: ' + P + '.';
    return name + ' je mimo peníze: kupující ho neuplatní, opce propadne bezcenná a celá prémie zůstává tobě: ' + P + '.';
  }

  K.registerWidget('expiry', {
    mount: function (el, config, ctx) {
      var C = K.ctl, f = K.fmt, h = K.h;
      var cfg = C.isObj(config) ? config : {};
      var done = C.doneFn(ctx);

      var st = {
        type: C.oneOf(cfg.type, ['call', 'put'], 'call'),
        side: C.oneOf(cfg.side, ['long', 'short'], 'long'),
        strike: C.num(cfg.strike, 100, 0.5, 1e6),
        premium: C.num(cfg.premium, 4.5, 0, 1e6),
        qty: Math.round(C.num(cfg.qty, 1, 1, 1000))
      };
      var lock = Array.isArray(cfg.lock) ? cfg.lock : ['type', 'side', 'strike', 'premium'];
      var locked = function (k) { return lock.indexOf(k) >= 0; };
      var step = C.num(cfg.step, 0.5, 0.01, 1e4);
      var autoRange = !(typeof cfg.min === 'number' && typeof cfg.max === 'number' && cfg.max > cfg.min);
      var lo, hi;
      function range() {
        if (!autoRange) { lo = Math.max(0, cfg.min); hi = cfg.max; }
        else {
          lo = Math.max(0, Math.floor(st.strike * 0.6 / step) * step);
          hi = Math.ceil(st.strike * 1.4 / step) * step;
        }
        if (!(hi > lo)) hi = lo + step * 10;
      }
      range();
      var price = C.num(cfg.price, st.strike * 1.1, lo, hi);

      var root = C.root(el, 'expiry');

      /* --- ovládání (jen nezamčené) --- */
      var ctrl = h('div', { class: 'w-controls' });
      var segrow = h('div', { class: 'w-segrow' });
      if (!locked('type')) {
        segrow.appendChild(C.seg({ label: 'Typ opce', value: st.type,
          options: [{ value: 'call', label: 'Call' }, { value: 'put', label: 'Put' }],
          onChange: function (v) { st.type = v; done(); update(); } }).el);
      }
      if (!locked('side')) {
        segrow.appendChild(C.seg({ label: 'Strana', value: st.side,
          options: [{ value: 'long', label: 'Kupující' }, { value: 'short', label: 'Prodávající' }],
          onChange: function (v) { st.side = v; done(); update(); } }).el);
      }
      if (segrow.children.length) ctrl.appendChild(segrow);
      var steppers = h('div', { class: 'w-steppers' });
      if (!locked('strike')) {
        steppers.appendChild(C.stepper({ label: 'Strike ($)', value: st.strike, step: strikeStep(st.strike), min: 0.5, max: 1e6, decimals: 2,
          format: function (v) { return f.short(v); },
          onChange: function (v) {
            st.strike = v; done();
            if (autoRange) { range(); slider.setRange(lo, hi, step); price = slider.get(); }
            update();
          } }).el);
      }
      if (!locked('premium')) {
        steppers.appendChild(C.stepper({ label: 'Prémie ($ za akcii)', value: st.premium, step: 0.05, min: 0, max: 1e6, decimals: 2,
          onChange: function (v) { st.premium = v; done(); update(); } }).el);
      }
      if (steppers.children.length) ctrl.appendChild(steppers);

      var slider = C.slider({
        label: 'Cena XYZ při expiraci', min: lo, max: hi, step: step, value: price,
        format: function (v) { return f.money(v); },
        onInput: function (v) { price = v; done(); fr.schedule(); }
      });
      ctrl.appendChild(slider.el);
      root.appendChild(ctrl);

      /* --- výsledek --- */
      var pillState = h('span', { class: 'w-pill' });
      var pillEx = h('span', { class: 'w-pill' });
      var big = h('div', { class: 'w-big' });
      var bigSub = h('span', { class: 'w-big-sub' });
      var sent = h('p', { class: 'w-sentence' });
      var panel = h('div', { class: 'w-panel w-exp-res', 'aria-live': 'polite' },
        h('div', { class: 'w-pills' }, pillState, pillEx),
        h('div', { class: 'w-exp-pl' }, big, bigSub),
        sent);
      root.appendChild(panel);

      var stats = C.stats([
        { key: 'intr', label: 'Vnitřní hodnota', sub: 'za akcii' },
        { key: 'pls', label: 'Zisk/ztráta', sub: 'za akcii' },
        { key: 'be', label: 'Bod zvratu', sub: 'cena XYZ při expiraci' },
        { key: 'prem', label: 'Prémie', sub: '' }
      ]);
      root.appendChild(stats.el);

      var legs = [];
      var chart = null;
      if (cfg.showChart !== false) {
        chart = K.chart.create(root, {
          size: 's',
          label: 'Výplatní diagram při expiraci',
          caption: 'Zisk/ztráta celé pozice v $ při expiraci podle ceny XYZ. BZ = bod zvratu.',
          idle: 'Táhni prstem po grafu a uvidíš zisk/ztrátu při jiné ceně.',
          snap: step,
          onInteract: done,
          readout: function (x) {
            var v = K.payoff.pnlAtExpiry(legs, x);
            return [{ t: 'XYZ ' + f.money(x) + ' → ' }, { t: f.signedMoney(v), c: C.tone(v) }];
          }
        });
      }

      function update() {
        legs = [{ kind: st.type, side: st.side, strike: st.strike, premium: st.premium, qty: st.qty }];
        var S = price;
        var intr = K.bs.intrinsic(st.type, S, st.strike);
        var pnl = K.payoff.pnlAtExpiry(legs, S);
        var perShare = pnl / (st.qty * K.payoff.MULT);
        var diff = st.type === 'call' ? S - st.strike : st.strike - S;
        var itm = diff > 0.004, atm = Math.abs(diff) <= 0.004;

        C.setText(pillState, itm ? 'V penězích (ITM)' : (atm ? 'Na penězích (ATM)' : 'Mimo peníze (OTM)'),
          itm ? 'is-blue' : (atm ? 'is-amber' : ''));
        C.setText(pillEx, itm ? (st.side === 'long' ? 'Uplatní se' : 'Přidělení: ano') : 'Propadne bezcenná', itm ? 'is-ink' : '');
        C.setText(big, f.signedMoney(pnl), C.tone(pnl));
        C.setText(bigSub, 'za celou pozici (' + C.contracts(st.qty) + ' = ' + C.shares(st.qty * 100) + ')');
        C.setText(sent, sentence(st, S, pnl));

        var an = K.payoff.analyze(legs);
        var be = an.breakevens.length ? K.round(an.breakevens[0], 2) : null;
        stats.set('intr', f.money(intr));
        stats.set('pls', f.signedMoney(perShare), C.tone(perShare));
        stats.set('be', be == null ? '–' : f.money(be));
        stats.set('prem', f.money(st.premium));
        stats.label('prem', st.side === 'long' ? 'Zaplacená prémie' : 'Přijatá prémie');
        stats.sub('prem', 'za akcii · ' + f.money(st.premium * 100) + ' za kontrakt');

        if (chart) {
          var markers = [];
          if (be != null) markers.push({ x: be, label: 'BZ ' + f.num(be), kind: 'be' });
          markers.push({ x: st.strike, label: 'strike ' + f.short(st.strike), kind: 'strike', at: 'axis' });
          chart.set({
            x: [lo, hi], zero: true, minSpan: 100,
            series: [{ pnl: true, fn: function (x) { return K.payoff.pnlAtExpiry(legs, x); }, kinks: [st.strike] }],
            markers: markers,
            dot: { x: S, y: pnl, pnl: true }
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
