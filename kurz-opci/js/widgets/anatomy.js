/*
 * Widget „anatomy“ — anatomie opce.
 * config: {symbol:'XYZ', expiry:'2027-06-18', strike:100, type:'call'|'put', premium:4.5, multiplier:100}
 * „Lístek“ XYZ · 18. 6. 2027 · 100 · C · 4,50 z klepatelných částí (podkladové aktivum, expirace, strike, typ, prémie);
 * klepnutí vysvětlí část pod lístkem (u expirace i počet zbývajících dní od dneška). Cena kontraktu = prémie × 100.
 * Přepínače Call/Put a Kupující/Prodávající s jednou větou o právech a povinnostech.
 */
(function () {
  'use strict';
  var K = window.Kurz;

  K.registerWidget('anatomy', {
    mount: function (el, config, ctx) {
      var C = K.ctl, f = K.fmt, h = K.h;
      var cfg = C.isObj(config) ? config : {};
      var done = C.doneFn(ctx);

      var symbol = typeof cfg.symbol === 'string' && cfg.symbol.trim() ? cfg.symbol.trim().slice(0, 6) : 'XYZ';
      var expiry = typeof cfg.expiry === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(cfg.expiry) ? cfg.expiry : '2027-06-18';
      var st = {
        type: C.oneOf(cfg.type, ['call', 'put'], 'call'),
        side: 'long',
        strike: C.num(cfg.strike, 100, 0.01, 1e6),
        premium: C.num(cfg.premium, 4.5, 0, 1e6)
      };
      /* Násobitel < 1 nedává smysl → standardních 100 akcií. */
      var mult = Math.round(C.num(cfg.multiplier, 100, 0, 1e5));
      if (!(mult >= 1)) mult = 100;
      var sel = null;

      var root = C.root(el, 'anatomy');

      /* --- lístek --- */
      var parts = [
        { key: 'sym', cap: 'akcie' },
        { key: 'exp', cap: 'expirace' },
        { key: 'k', cap: 'strike' },
        { key: 'type', cap: 'typ' },
        { key: 'prem', cap: 'prémie' }
      ];
      /* Dva řádky (aktivum · expirace / strike · typ · prémie): oddělovač nikdy nezůstane viset na konci řádku. */
      var rows = [h('div', { class: 'w-an-row' }), h('div', { class: 'w-an-row' })];
      var ticket = h('div', { class: 'w-an-ticket', role: 'group', 'aria-label': 'Opční kontrakt – klepni na část' }, rows[0], rows[1]);
      parts.forEach(function (p, i) {
        var row = rows[i < 2 ? 0 : 1];
        if (row.firstChild) row.appendChild(h('span', { class: 'w-an-sep', 'aria-hidden': 'true', text: '·' }));
        p.val = h('span', { class: 'w-an-v' });
        p.btn = h('button', { type: 'button', class: 'w-an-part', 'aria-pressed': 'false' }, p.val, h('span', { class: 'w-an-c', text: p.cap }));
        p.btn.addEventListener('click', function () { sel = sel === p.key ? null : p.key; done(); render(); });
        row.appendChild(p.btn);
      });
      root.appendChild(ticket);

      var exTitle = h('h4', { class: 'w-sec-t' });
      var exText = h('p', { class: 'w-sentence' });
      var explain = h('div', { class: 'w-panel w-an-ex', 'aria-live': 'polite' }, exTitle, exText);
      root.appendChild(explain);

      /* --- přepínače práv a povinností --- */
      var segType = C.seg({ label: 'Typ opce', value: st.type,
        options: [{ value: 'call', label: 'Call' }, { value: 'put', label: 'Put' }],
        onChange: function (v) { st.type = v; done(); render(); } });
      var segSide = C.seg({ label: 'Strana', value: st.side,
        options: [{ value: 'long', label: 'Kupující' }, { value: 'short', label: 'Prodávající' }],
        onChange: function (v) { st.side = v; done(); render(); } });
      var rights = h('p', { class: 'w-sentence w-an-rights' });
      root.appendChild(h('div', { class: 'w-sec' }, h('div', { class: 'w-segrow' }, segType.el, segSide.el), rights));

      var stats = C.stats([{ key: 'cost', label: 'Cena kontraktu' }, { key: 'size', label: 'Kontrakt' }]);
      root.appendChild(stats.el);

      function daysText() {
        var d = K.daysBetween(K.today(), expiry);
        if (d > 0) return 'zbývá ' + C.days(d);
        if (d === 0) return 'expiruje dnes';
        return 'expirovala před ' + f.short(-d, 0) + K.NBSP + C.plural(-d, 'dnem', 'dny', 'dny');
      }

      function render() {
        var call = st.type === 'call';
        var n = C.shares(mult), nAcc = C.sharesAcc(mult);
        var cost = st.premium * mult;
        var vals = { sym: symbol, exp: f.date(expiry), k: f.short(st.strike, 2), type: call ? 'C' : 'P', prem: f.num(st.premium) };
        parts.forEach(function (p) {
          C.setText(p.val, vals[p.key]);
          p.btn.setAttribute('aria-pressed', sel === p.key ? 'true' : 'false');
          p.btn.setAttribute('aria-label', p.cap + ': ' + vals[p.key]);
        });
        var title = '', text = '';
        if (sel === 'sym') {
          title = 'Podkladové aktivum: ' + symbol;
          text = 'Opce se vztahuje k akciím ' + symbol + '. Její cena se odvíjí od ceny ' + symbol + ' – když se akcie hýbe, hýbe se i opce.';
        } else if (sel === 'exp') {
          var d = K.daysBetween(K.today(), expiry);
          title = 'Expirace: ' + f.date(expiry);
          text = d >= 0
            ? 'Do tohoto dne opce platí – ' + daysText() + '. Potom právo zanikne a opce, která není v penězích, propadne bezcenná.'
            : 'Tahle opce už ' + daysText() + '. Po expiraci už žádné právo neexistuje.';
        } else if (sel === 'k') {
          title = 'Realizační cena (strike): ' + f.money(st.strike);
          text = 'Za tuto cenu má kupující právo akcie ' + (call ? 'koupit' : 'prodat') + ' – bez ohledu na to, kolik budou stát na trhu.';
        } else if (sel === 'type') {
          title = call ? 'C = call (kupní opce)' : 'P = put (prodejní opce)';
          text = call ? 'Call je právo koupit ' + nAcc + ' ' + symbol + ' za strike. Vydělává, když akcie roste.'
            : 'Put je právo prodat ' + nAcc + ' ' + symbol + ' za strike. Vydělává, když akcie klesá.';
        } else if (sel === 'prem') {
          title = 'Prémie: ' + f.money(st.premium) + ' za akcii';
          text = 'Prémie je cena opce za jednu akcii. Kontrakt = ' + n + ', takže ' + (st.side === 'long' ? 'zaplatíš ' : 'dostaneš ') +
            f.num(st.premium) + ' × ' + f.short(mult, 0) + ' = ' + f.money(cost) + '.';
        } else {
          title = 'Klepni na část opce';
          text = 'Každá opce má pět údajů: podkladové aktivum, expiraci, strike, typ a prémii. Klepni na kteroukoli část lístku nahoře.';
        }
        C.setText(exTitle, title);
        C.setText(exText, text);

        var who = st.side === 'long' ? 'Kupující' : 'Prodávající';
        var what = call ? 'callu' : 'putu';
        C.setText(rights, st.side === 'long'
          ? who + ' ' + what + ' má právo (ne povinnost) ' + (call ? 'koupit' : 'prodat') + ' ' + nAcc + ' ' + symbol + ' za ' + f.money(st.strike) +
            ' až do ' + f.date(expiry) + '. Za to platí prémii ' + f.money(cost) + '.'
          : who + ' ' + what + ' má povinnost ' + (call ? 'prodat' : 'koupit') + ' ' + nAcc + ' ' + symbol + ' za ' + f.money(st.strike) +
            ', pokud kupující opci uplatní. Za to dostane prémii ' + f.money(cost) + '.');

        stats.label('cost', st.side === 'long' ? 'Cena kontraktu (zaplatíš)' : 'Prémie za kontrakt (dostaneš)');
        stats.set('cost', f.money(cost));
        stats.sub('cost', f.money(st.premium) + ' za akcii × ' + f.short(mult, 0));
        stats.set('size', n);
        stats.sub('size', vals.exp + ' · ' + daysText());
      }
      render();

      return { destroy: function () { } };
    }
  });
})();
