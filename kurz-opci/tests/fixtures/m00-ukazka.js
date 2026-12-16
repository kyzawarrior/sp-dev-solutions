/*
 * UKÁZKOVÝ modul (fixture) — není součástí kurzu, index.html ho nenačítá.
 * Slouží jako vzor formátu obsahu (všechny typy bloků a otázek) a jako testovací data pro engine.
 * Validace: node tools/validate-content.mjs tests/fixtures/m00-ukazka.js
 */
(function () {
  'use strict';
  var K = window.Kurz;
  var S = 100, IV = 0.30, R = 0.04;
  var c100 = K.payoff.bsLeg('call', 'long', 100, { S: S, iv: IV, days: 30, r: R }); // prémie 3,59

  K.addModule({
    id: 'ukazka',
    order: 20,
    part: 'A',
    title: 'Ukázkový modul',
    subtitle: 'Vzor všech bloků a typů otázek',
    minutes: 15,
    intro: '<p>Tento modul jen předvádí formát obsahu. Akcie XYZ stojí 100 $.</p>',
    goals: [
      'Uvidíš všechny typy bloků',
      'Vyzkoušíš si interaktivní widgety',
      'Projdeš mini-test se všemi typy otázek'
    ],
    steps: [
      {
        title: 'Text, zvýraznění a pojmy',
        blocks: [
          { type: 'text', html: '<p>Opce je <strong>právo, nikoli povinnost</strong>. Cena za toto právo je <span class="term" data-term="premie">prémie</span>. Kupní opce na XYZ s <span class="term" data-term="strike">realizační cenou (strike)</span> 100 $ stojí ' + K.fmt.money(c100.premium) + ' za akcii.</p><p>Zisk píšeme <span class="profit">+120,00 $</span>, ztrátu <span class="loss">−80,00 $</span>, důležité <span class="hl">zvýrazníme</span>.</p>' },
          { type: 'callout', variant: 'tip', html: '<p>Tip: cena opce je vždy za jednu akcii, kontrakt má 100 akcií.</p>' },
          { type: 'callout', variant: 'warn', title: 'Pozor na páku', html: '<p>Opce může ztratit celou hodnotu.</p>' },
          { type: 'callout', variant: 'example', html: '<p>Prémie 4,50 $ × 100 = 450 $ za kontrakt.</p>' },
          { type: 'callout', variant: 'info', html: '<p>Nejstarší opce se prý obchodovaly už ve starověkém Řecku.</p>' },
          { type: 'callout', variant: 'key', html: '<p>Kupující platí prémii, prodávající ji dostává.</p>' }
        ]
      },
      {
        title: 'Tabulka, vzorec a výpočet',
        blocks: [
          { type: 'formula', html: 'Zisk při expiraci = max(S − K; 0) − prémie', note: 'S = cena akcie při expiraci, K = strike' },
          { type: 'table', caption: 'Long call 100 za 3,59 $', head: ['Cena XYZ', 'Vnitřní hodnota', 'Zisk na kontrakt'], num: [0, 1, 2],
            rows: [['95 $', '0,00 $', '<span class="loss">−359 $</span>'], ['100 $', '0,00 $', '<span class="loss">−359 $</span>'], ['110 $', '10,00 $', '<span class="profit">+641 $</span>']] },
          { type: 'reveal', label: 'Ukaž výpočet', html: '<p>(110 − 100 − 3,59) × 100 = 641 $.</p>' },
          { type: 'keyterms', items: [{ term: 'Strike', def: 'Cena, za kterou lze akcie koupit (call) nebo prodat (put).' }, { term: 'Prémie', def: 'Cena opce.' }] }
        ]
      },
      {
        title: 'Postup a srovnání',
        blocks: [
          { type: 'steps', items: ['<p>Vyber podkladové aktivum.</p>', '<p>Zvol strike a expiraci.</p>', '<p>Zadej limitní příkaz.</p>'] },
          { type: 'compare', items: [{ title: 'Call', html: '<p>Právo koupit.</p>' }, { title: 'Put', html: '<p>Právo prodat.</p>' }] },
          { type: 'check', question: { type: 'single', q: 'Kdo platí prémii?', options: ['Kupující opce', 'Prodávající opce', 'Burza', 'Nikdo'], answer: 0, explain: 'Prémii platí kupující a dostává ji prodávající.' } },
          { type: 'check', question: { type: 'num', q: 'Kolik stojí 3 kontrakty při prémii 2,00 $? (v $)', answer: 600, tol: 0.01, unit: '$', explain: '2,00 × 100 × 3 = 600 $.' } },
          { type: 'check', question: { type: 'tf', q: 'Kupující callu má povinnost akcie koupit.', answer: false, explain: 'Má právo, ne povinnost.' } }
        ]
      },
      {
        title: 'Widgety I',
        blocks: [
          { type: 'widget', name: 'anatomy', config: { symbol: 'XYZ', expiry: '2027-06-18', strike: 100, type: 'call', premium: 4.5 } },
          { type: 'widget', name: 'expiry', config: { type: 'call', side: 'long', strike: 100, premium: 4.5, price: 110, lock: ['side'] }, caption: 'Posuň cenu při expiraci.' },
          { type: 'widget', name: 'payoff', config: { legs: [c100], editable: ['strike', 'premium'], spot: 100, compareStock: { shares: 100, price: 100 },
            presets: [
              { name: 'Long call', legs: [c100] },
              { name: 'Bull call spread', legs: [K.payoff.bsLeg('call', 'long', 100, { S: S, iv: IV, days: 30 }), K.payoff.bsLeg('call', 'short', 110, { S: S, iv: IV, days: 30 })] },
              { name: 'Kalendář', legs: [K.payoff.bsLeg('call', 'short', 100, { S: S, iv: IV, days: 30, legDays: 30 }), K.payoff.bsLeg('call', 'long', 100, { S: S, iv: IV, days: 60, legDays: 60 })] }
            ] } },
          { type: 'widget', name: 'pricelab', config: { type: 'call', S: 100, K: 100, days: 30, iv: 0.3, show: { split: true, greeks: ['delta', 'theta'], chart: 'time' } } },
          { type: 'widget', name: 'scenario', config: { legs: [{ kind: 'call', side: 'long', strike: 100, qty: 1 }], S: 100, days: 30, iv: 0.3, presets: [{ name: 'IV crush', dS: 0.03, dDays: 1, dIV: -0.25 }] } }
        ]
      },
      {
        title: 'Widgety II',
        blocks: [
          { type: 'widget', name: 'expmove', config: { S: 100, iv: 0.3, days: 30 } },
          { type: 'widget', name: 'income', config: { mode: 'csp', S: 50, K: 50, premium: 1.2, days: 30 } },
          { type: 'widget', name: 'chain', config: { S: 100, days: 30, iv: 0.3, tasks: [{ text: 'Klepni na call, který je na penězích (ATM).', side: 'call', pick: 'atm' }, { text: 'Najdi put s deltou nejblíže −0,30.', side: 'put', pick: 'delta', value: -0.30 }] } },
          { type: 'widget', name: 'sizing', config: { account: 10000, riskPct: 2, maxLoss: 250 } }
        ]
      }
    ],
    summary: [
      'Opce je právo, ne povinnost.',
      'Kontrakt = 100 akcií.',
      'Widgety ukazují, co se děje s cenou.'
    ],
    quiz: {
      pool: [
        { id: 'q1', type: 'single', q: 'Co dává kupujícímu kupní opce (call)?', options: ['Právo koupit akcie za strike', 'Povinnost koupit akcie', 'Právo prodat akcie za strike', 'Dividendu'], answer: 0, explain: 'Call = právo koupit.' },
        { id: 'q2', type: 'single', q: 'Co dává kupujícímu prodejní opce (put)?', options: ['Právo prodat akcie za strike', 'Povinnost prodat akcie', 'Právo koupit akcie', 'Hlasovací právo'], answer: 0, explain: 'Put = právo prodat.' },
        { id: 'q3', type: 'tf', q: 'Jeden kontrakt akciové opce v USA zahrnuje 100 akcií.', answer: true, explain: 'Standardní násobitel je 100.' },
        { id: 'q4', type: 'num', q: 'Prémie je 3,20 $. Kolik zaplatíš za 1 kontrakt? (v $)', answer: 320, tol: 0.01, unit: '$', explain: '3,20 × 100 = 320 $.' },
        { id: 'q5', type: 'multi', q: 'Vyber všechny údaje, které opci definují.', options: ['Podkladové aktivum', 'Realizační cena', 'Datum expirace', 'Barva loga burzy'], answers: [0, 1, 2], explain: 'Logo s tím nesouvisí.' },
        { id: 'q6', type: 'gen', gen: function (rnd, K) {
          var k = rnd.step(40, 160, 5), p = rnd.step(1, 6, 0.1), be = K.round(k + p, 2);
          return { type: 'num', q: 'Koupíš call se strike ' + K.fmt.short(k) + ' $ za ' + K.fmt.money(p) + '. Kde je bod zvratu při expiraci? (v $ za akcii)', answer: be, tol: 0.01, unit: '$', explain: 'Strike + prémie = ' + K.fmt.short(k) + ' + ' + K.fmt.num(p) + ' = ' + K.fmt.num(be) + ' $.' };
        } },
        { id: 'q7', type: 'gen', gen: function (rnd, K) {
          var k = rnd.step(50, 150, 5), s = k + rnd.step(-20, 20, 5);
          var st = s > k ? 0 : (s === k ? 1 : 2);
          return { type: 'single', q: 'Akcie stojí ' + K.fmt.short(s) + ' $. Call se strike ' + K.fmt.short(k) + ' $ je…', options: ['v penězích (ITM)', 'na penězích (ATM)', 'mimo peníze (OTM)'], answer: st, explain: 'Call je v penězích, když je cena akcie nad strikem.' };
        } },
        { id: 'q8', type: 'single', q: 'Kdo dostává prémii?', options: ['Prodávající (vypisovatel)', 'Kupující', 'Clearingové centrum', 'Makléř'], answer: 0, explain: 'Prémii inkasuje vypisovatel.' },
        { id: 'q9', type: 'single', q: 'Co se stane s opcí mimo peníze při expiraci?', options: ['Zanikne bezcenná', 'Automaticky se uplatní', 'Přesune se na další měsíc', 'Změní se v akcie'], answer: 0, explain: 'Opce mimo peníze propadne.' },
        { id: 'q10', type: 'tf', q: 'Prodávající callu může být povinen akcie prodat.', answer: true, explain: 'Při přidělení musí prodat za strike.' },
        { id: 'q11', type: 'single', q: 'Jaká je maximální ztráta kupujícího opce?', options: ['Zaplacená prémie', 'Neomezená', 'Strike × 100', 'Nula'], answer: 0, explain: 'Kupující riskuje jen prémii.' },
        { id: 'q12', type: 'gen', gen: function (rnd, K) {
          var n = rnd.int(2, 9), p = rnd.step(0.5, 8, 0.05), tot = K.round(n * p * 100, 2);
          return { type: 'num', q: 'Kolik zaplatíš za ' + n + ' kontraktů při prémii ' + K.fmt.money(p) + '? (v $)', answer: tot, tol: 0.01, unit: '$', explain: n + ' × ' + K.fmt.num(p) + ' × 100 = ' + K.fmt.money(tot) + '.' };
        } }
      ]
    }
  });
})();
