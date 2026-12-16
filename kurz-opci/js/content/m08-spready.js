/*
 * Lekce 8 — Vertikální spready (spready).
 * Všechny prémie odpovídají K.bs (XYZ 100 $, IV 30 %, r 4 %, bez dividend, 30 dní, T = dny / 365),
 * takže sedí s widgety: call 100 = 3,59 $, call 105 = 1,66 $, call 110 = 0,66 $, call 115 = 0,22 $,
 * put 100 = 3,26 $, put 95 = 1,33 $, put 90 = 0,40 $, put 85 = 0,08 $.
 * Modelové ceny v dalších scénářích (jiná cena XYZ, sklon volatility) se počítají níže.
 */
(function () {
  'use strict';
  var K = window.Kurz;
  var P = K.payoff;
  var f = K.fmt;
  var NB = ' ';
  var S0 = 100, IV = 0.30, R = 0.04, D = 30;

  /* Pevné mezery v číslech („1 000 $“, „72 %“), aby se na úzkém displeji nerozdělila na dva řádky. */
  function nb(x) {
    if (typeof x === 'string') {
      return x.replace(/(\d) (?=\d{3}(?!\d))/g, '$1' + NB).replace(/(\d) (?=[$%])/g, '$1' + NB);
    }
    if (Array.isArray(x)) return x.map(nb);
    if (x && typeof x === 'object') {
      var o = {};
      Object.keys(x).forEach(function (k) { o[k] = nb(x[k]); });
      return o;
    }
    return x;
  }
  /* Modelová cena za akcii zaokrouhlená na centy (s = cena XYZ, iv = volatilita; výchozí 100 $ a 30 %). */
  function bs(type, strike, s, iv) {
    return K.round(K.bs.price({ type: type, S: s == null ? S0 : s, K: strike, T: D / 365, sigma: iv || IV, r: R }), 2);
  }
  /* Pravděpodobnost podle modelu, že XYZ za 30 dní skončí nad cenou x. */
  function above(x) { return K.bs.probITM({ type: 'call', S: S0, K: x, T: D / 365, sigma: IV, r: R }); }
  /* Cena akcie: 80 $, 102,93 $ */
  function px(S) { return f.num(S, Math.abs(S % 1) > 1e-9 ? 2 : 0) + NB + '$'; }
  /* Zisk/ztráta za kontrakt se znaménkem a barvou */
  function pl(x) {
    var v = K.round(x, 0);
    if (v === 0) return f.money(0, 0);
    return '<span class="' + (v > 0 ? 'profit' : 'loss') + '">' + f.signedMoney(v, 0) + '</span>';
  }
  function usd(x) { return f.money(x, 0); }
  /* Šance v celých procentech: „72 %“ */
  function pc(x) { return f.pct(x, 0); }
  /* Řecká písmena celé pozice za kontrakt (théta za den, vega za 1 bod IV), XYZ 100 $ */
  function greek(legs, key) {
    var sum = 0;
    legs.forEach(function (l) {
      sum += (l.side === 'long' ? 1 : -1) * K.bs.greeksDays(l.kind, S0, l.strike, D, IV, R)[key];
    });
    return sum * 100;
  }

  var o30 = { S: S0, iv: IV, days: D, r: R };
  function leg(kind, side, strike) { return P.bsLeg(kind, side, strike, o30); }

  /* Jednotlivé opce (prémie za akcii) */
  var lc100 = leg('call', 'long', 100), sc110 = leg('call', 'short', 110);
  var sc105 = leg('call', 'short', 105), lc110 = leg('call', 'long', 110);
  var lp100 = leg('put', 'long', 100), sp90 = leg('put', 'short', 90);
  var sp95 = leg('put', 'short', 95), lp90 = leg('put', 'long', 90);
  var c100 = lc100.premium, c105 = sc105.premium, c110 = sc110.premium;   // 3,59 / 1,66 / 0,66
  var p100 = lp100.premium, p95 = sp95.premium, p90 = sp90.premium;       // 3,26 / 1,33 / 0,40
  var c115 = bs('call', 115);                                              // 0,22

  /* Čtyři spready */
  var BC = [lc100, sc110], BP = [lp100, sp90], BUP = [sp95, lp90], BEC = [sc105, lc110];
  var aBC = P.analyze(BC), aBP = P.analyze(BP), aBUP = P.analyze(BUP), aBEC = P.analyze(BEC);
  var dBC = K.round(c100 - c110, 2);                                       // debet 2,93
  var dBP = K.round(p100 - p90, 2);                                        // debet 2,86
  var cBUP = K.round(p95 - p90, 2);                                        // kredit 0,93
  var cBEC = K.round(c105 - c110, 2);                                      // kredit 1,00
  var beBC = K.round(aBC.breakevens[0], 2), beBP = K.round(aBP.breakevens[0], 2);     // 102,93 / 97,14
  var beBUP = K.round(aBUP.breakevens[0], 2), beBEC = K.round(aBEC.breakevens[0], 2); // 94,07 / 106
  var mpBC = aBC.maxProfit, mlBC = -aBC.maxLoss;                           // 707 / 293
  var mpBP = aBP.maxProfit, mlBP = -aBP.maxLoss;                           // 714 / 286
  var mpBUP = aBUP.maxProfit, mlBUP = -aBUP.maxLoss;                       // 93 / 407
  var mpBEC = aBEC.maxProfit, mlBEC = -aBEC.maxLoss;                       // 100 / 400

  /* Krok 1: call 100 proti spreadu 100/110 */
  var cheaper = (c100 - dBC) / c100;                                       // ≈ 18 %
  var aC100 = P.analyze([lc100]);
  var rowsCmp = [
    ['Zaplatíš', usd(c100 * 100), usd(dBC * 100)],
    ['Max. zisk', 'neomezený', usd(mpBC)],
    ['Max. ztráta', usd(-aC100.maxLoss), usd(mlBC)],
    ['Bod zvratu', px(K.round(aC100.breakevens[0], 2)), px(beBC)],
    ['Delta', f.num(greek([lc100], 'delta') / 100), f.num(greek(BC, 'delta') / 100)],
    ['Théta (za den)', f.signedMoney(greek([lc100], 'theta')), f.signedMoney(greek(BC, 'theta'))],
    ['Vega (na 1 bod IV)', f.signedMoney(greek([lc100], 'vega')), f.signedMoney(greek(BC, 'vega'))]
  ];

  /* Krok 2: bull call 100/110 proti samotnému callu 100 */
  var rowsBC = [95, 100, beBC, 105, 110, 115, 120].map(function (S) {
    return [px(S), pl(P.pnlAtExpiry(BC, S)), pl(P.pnlAtExpiry([lc100], S))];
  });
  var crossC = K.round(100 + c100 + mpBC / 100, 2);                         // 110,66 $: od této ceny vede samotný call

  /* Krok 3: bear put 100/90 proti samotnému putu 100 */
  var rowsBP = [80, 85, 90, 95, beBP, 100, 105].map(function (S) {
    return [px(S), pl(P.pnlAtExpiry(BP, S)), pl(P.pnlAtExpiry([lp100], S))];
  });
  var crossP = K.round(100 - p100 - mpBP / 100, 2);                         // 89,60 $: pod touto cenou vede samotný put
  var dBPskew = K.round(p100 - bs('put', 90, S0, 0.36), 2);                 // 2,52 $ se sklonem (IV putu 90 = 36 %, jako v lekci 6)
  var dBP95 = K.round(p100 - p95, 2);                                       // 1,93 $
  var mpBP95 = K.round((5 - dBP95) * 100, 2);                               // 307 $

  /* Krok 4: bull put 95/90 */
  var rowsBUP = [80, 85, 90, beBUP, 95, 100].map(function (S) {
    return [px(S), pl(P.pnlAtExpiry(BUP, S)), pl(P.pnlAtExpiry([sp95], S))];
  });
  var nakedLoss95 = K.round((95 - p95) * 100, 2);                           // 9 367 $
  var pFullBUP = above(95), pBeBUP = above(beBUP), pMaxBUP = 1 - above(90); // ≈ 72 % / 76 % / 11 % (≈ 1 z 9)
  var thBUP = greek(BUP, 'theta');                                          // ≈ +1,93 $ za den
  /* Scénáře před expirací (přesný model jako ve widgetu scenario) */
  function vBUP(S, days, iv) {
    var o = { S: S, T: days / 365, sigma: iv || IV, r: R };
    return (-K.bs.price(Object.assign({ type: 'put', K: 95 }, o)) + K.bs.price(Object.assign({ type: 'put', K: 90 }, o))) * 100;
  }
  var sc15 = vBUP(100, D - 15) - vBUP(100, D);                              // ≈ +40 $
  var scDrop = vBUP(95, D) - vBUP(100, D);                                  // ≈ −97 $
  var scIV = vBUP(100, D, IV + 0.15) - vBUP(100, D);                        // ≈ −50 $ (jen růst IV o 15 bodů)

  /* Krok 5: bear call 105/110 */
  var pFullBEC = 1 - above(105), pBeBEC = 1 - above(beBEC);                // ≈ 72 % / 75 %
  var gapNaked = -P.pnlAtExpiry([sc105], 130), gapSpread = -P.pnlAtExpiry(BEC, 130);   // 2 334 $ / 400 $

  /* Krok 6: přehled čtyř spreadů */
  function timeCell(legs) {
    var th = greek(legs, 'theta');
    return (th > 0 ? 'pro tebe (' : 'proti tobě (') + f.signedMoney(th) + ' denně)';
  }
  var rowsAll = [
    ['Bull call 100/110', 'růst', 'zaplatíš ' + usd(dBC * 100), usd(mpBC), usd(mlBC), px(beBC), timeCell(BC)],
    ['Bear put 100/90', 'pokles', 'zaplatíš ' + usd(dBP * 100), usd(mpBP), usd(mlBP), px(beBP), timeCell(BP)],
    ['Bull put 95/90', 'růst nebo stagnace', 'dostaneš ' + usd(cBUP * 100), usd(mpBUP), usd(mlBUP), px(beBUP), timeCell(BUP)],
    ['Bear call 105/110', 'pokles nebo stagnace', 'dostaneš ' + usd(cBEC * 100), usd(mpBEC), usd(mlBEC), px(beBEC), timeCell(BEC)]
  ];

  /* Krok 7: šířka a vzdálenost bull put spreadů */
  var widths = [[100, 95], [95, 90], [90, 85], [95, 85]].map(function (w) {
    var cr = K.round(bs('put', w[0]) - bs('put', w[1]), 2), wd = w[0] - w[1];
    return { name: w[0] + '/' + w[1], credit: cr * 100, loss: K.round((wd - cr) * 100, 2), ratio: cr / wd, p: above(w[0]) };
  });
  var rowsW = widths.map(function (w) {
    return [w.name, usd(w.credit), usd(w.loss), pc(w.p)];
  });
  var w9085 = widths[2], wins = Math.floor(w9085.loss / w9085.credit);     // 468 / 32 → 14
  var addCredit = widths[3].credit - widths[1].credit, addLoss = widths[3].loss - widths[1].loss;   // +32 $ / +468 $
  var dP95 = K.bs.greeksDays('put', S0, 95, D, IV, R).delta;               // −0,25
  var pBelow95 = 1 - above(95);                                            // ≈ 28 %

  /* Krok 8: skládání po nohách a expirace mezi striky */
  var c110at98 = bs('call', 110, 98);                                      // 0,40 $
  var dLeg = K.round(c100 - c110at98, 2), mpLeg = K.round((10 - dLeg) * 100, 2);   // 3,19 $ / 681 $
  var close93 = -P.pnlAtExpiry(BUP, 93);                                   // 107 $
  var weekend = K.round((88 - 95) * 100 + cBUP * 100, 2);                  // −607 $

  K.addModule(nb({
    id: 'spready',
    order: 8,
    part: 'C',
    title: 'Vertikální spready',
    subtitle: 'Dvě opce, omezené riziko i zisk',
    minutes: 25,
    intro: '<p>Koupená opce omezuje riziko, prodaná přináší prémii – a když je spojíš, vznikne spread: pozice, u které už při otevření víš, kolik nejvýš vyděláš a kolik nejvýš ztratíš. Projdeš čtyři základní vertikální spready, jejich vzorce i to, jak volba striků mění poměr rizika a šance. Ceny opcí počítá model pro XYZ za 100 $, IV 30 %, sazbu 4 % a 30 dní do expirace.</p>',
    goals: [
      'Pochopíš, co je vertikální spread a proč omezuje riziko i zisk',
      'Rozlišíš debetní a kreditní spread a poznáš čtyři základní varianty',
      'Spočítáš max. zisk, max. ztrátu a bod zvratu každé z nich',
      'Posoudíš, jak šířka a vzdálenost striků mění riziko a šanci na zisk',
      'Naučíš se spread zadat jedním příkazem a zvládnout přidělení prodané nohy'
    ],
    steps: [
      /* ---------- 1 ---------- */
      {
        title: 'Co je vertikální spread',
        blocks: [
          { type: 'text', html: '<p>Zatím jsi opce kupoval nebo prodával jednotlivě, teď je začneš spojovat. <span class="term" data-term="vertikalni-spread">Vertikální spread (vertical spread)</span> vznikne, když jednu opci koupíš a druhou prodáš. Obě musí být <strong>stejného typu a se stejnou expirací</strong>, liší se jen strikem: buď dva cally, nebo dva puty. Opcím ve spreadu se říká <strong>nohy</strong> (legs) – koupená a prodaná noha.</p>' +
            '<p>Proč „vertikální“? V <span class="term" data-term="opcni-retezec">opčním řetězci (option chain)</span> jsou striky seřazené pod sebou, takže obě opce leží ve stejném sloupci nad sebou. Jedna opce tu hlídá druhou: prodaná zlevní tu koupenou a koupená omezí riziko té prodané.</p>' },
          { type: 'text', html: '<p>Vezmi call 100 za ' + f.money(c100) + ' (30 dní). Když k němu prodáš call 110 za ' + f.money(c110) + ', zaplatíš jen ' + f.num(c100) + ' − ' + f.num(c110) + ' = <strong>' + f.money(dBC) + '</strong> za akcii. Takový spread zapíšeme 100/110. Porovnej ho se samotným callem:</p>' },
          { type: 'table', caption: 'Call 100 a spread 100/110 na XYZ za 100 $, 30 dní do expirace; peníze za kontrakt',
            head: ['Údaj', 'Call 100', 'Spread 100/110'], num: [1, 2], rows: rowsCmp },
          { type: 'text', html: '<p>Spread stojí o ' + pc(cheaper) + ' méně, má nižší bod zvratu a čas ho denně stojí méně než polovinu toho, co samotný call. Prodaná opce totiž část <span class="term" data-term="theta">théty</span> i <span class="term" data-term="vega">vegy</span> koupené opce vyruší, takže spread méně trápí i změny implikované volatility. Platíš za to stropem: víc než ' + usd(mpBC) + ' nevyděláš, ať XYZ vyroste jakkoli.</p>' +
            '<p>Spready se pojmenovávají podle dvou věcí. Podle sázky: <strong>bull</strong> (býčí) spread vydělává na růstu, <strong>bear</strong> (medvědí) na poklesu. A podle peněz při otevření:</p>' +
            '<ul><li><span class="term" data-term="debetni-spread">Debetní spread (debit spread)</span> zaplatíš – koupená opce je dražší než prodaná.</li>' +
            '<li><span class="term" data-term="kreditni-spread">Kreditní spread (credit spread)</span> ti peníze přinese – prodaná opce je dražší než koupená.</li></ul>' +
            '<p>Tak vzniknou čtyři základní spready: <strong>bull call</strong> a <strong>bear put</strong> jsou debetní, <strong>bull put</strong> a <strong>bear call</strong> kreditní. V zápisu jako 100/110 uvádíme v tomto kurzu nejdřív strike dražší opce – u debetního spreadu ji kupuješ, u kreditního prodáváš.</p>' },
          { type: 'callout', variant: 'key', html: '<p>Rozdíl mezi striky je <span class="term" data-term="sirka-spreadu">šířka spreadu (spread width)</span>. Při expiraci má spread hodnotu nejméně 0 a nejvýš šířku, a proto vždy platí: <strong>max. zisk + max. ztráta = šířka × 100</strong>. U spreadu 100/110: ' + f.num(mpBC, 0) + ' + ' + f.num(mlBC, 0) + ' = ' + usd(mpBC + mlBC) + '.</p>' }
        ]
      },
      /* ---------- 2 ---------- */
      {
        title: 'Bull call spread',
        blocks: [
          { type: 'text', html: '<p><strong>Bull call spread</strong> je debetní sázka na růst: koupíš call s nižším strikem a prodáš call s vyšším strikem. Spread 100/110 stojí ' + f.money(dBC) + ', tedy ' + usd(dBC * 100) + ' za kontrakt. Při expiraci nastane jedna ze tří situací:</p>' +
            '<ul><li><strong>XYZ pod 100 $:</strong> obě opce propadnou a ztratíš celý debet ' + usd(mlBC) + '.</li>' +
            '<li><strong>XYZ mezi 100 a 110 $:</strong> koupený call má hodnotu S − 100 (S = cena XYZ), prodaný propadne. Nad <span class="term" data-term="break-even">bodem zvratu</span> ' + px(beBC) + ' už vyděláváš.</li>' +
            '<li><strong>XYZ nad 110 $:</strong> spread má plnou hodnotu 10 $, tedy šířku. Zisk ' + usd(mpBC) + ' a dál už neroste.</li></ul>' },
          { type: 'formula', html: 'Max. zisk = (šířka − debet) × 100<br>Max. ztráta = debet × 100<br>Bod zvratu = nižší strike + debet',
            note: 'Debet = prémie koupeného callu − prémie prodaného callu (za akcii). Pro 100/110: (10 − ' + f.num(dBC) + ') × 100 = ' + usd(mpBC) + ', ' + f.num(dBC) + ' × 100 = ' + usd(mlBC) + ', 100 + ' + f.num(dBC) + ' = ' + px(beBC) + '.' },
          { type: 'table', caption: 'Bull call 100/110 za ' + f.money(dBC) + ' a samotný call 100 za ' + f.money(c100) + ' při expiraci (zisk za kontrakt)',
            head: ['Cena XYZ', 'Spread 100/110', 'Call 100'], num: [0, 1, 2], rows: rowsBC },
          { type: 'text', html: '<p>Až do ' + px(crossC) + ' vede spread: je levnější, takže při poklesu ztratí méně a při mírném růstu vydělá víc. Nad touto cenou vítězí samotný call, protože jeho zisk nemá strop. Bull call spread se proto hodí, když čekáš růst zhruba ke striku prodaného callu, ne raketový start.</p>' },
          { type: 'widget', name: 'payoff', config: {
            title: 'Bull call spread 100/110',
            presets: [
              { name: 'Bull call 100/110', legs: BC },
              { name: 'Jen call 100', legs: [lc100] }
            ],
            editable: ['strike', 'premium'], spot: 100, range: [85, 125], showStats: true },
            caption: 'Přepínej mezi spreadem a samotným callem a porovnej max. zisk, max. ztrátu a bod zvratu. Pak zkus jiný prodaný strike: podle modelu má call 105 cenu ' + f.money(c105) + ' a call 115 cenu ' + f.money(c115) + ' za akcii. Při změně striku přepiš i prémii.' }
        ]
      },
      /* ---------- 3 ---------- */
      {
        title: 'Bear put spread',
        blocks: [
          { type: 'text', html: '<p><strong>Bear put spread</strong> je zrcadlová verze pro pokles: koupíš put s vyšším strikem a prodáš put s nižším strikem. Koupený put je dražší, takže jde o debetní spread.</p>' +
            '<p>Příklad: XYZ stojí 100 $. Koupíš put 100 za ' + f.money(p100) + ' a prodáš put 90 za ' + f.money(p90) + '. Zaplatíš ' + f.num(p100) + ' − ' + f.num(p90) + ' = <strong>' + f.money(dBP) + '</strong>, tedy ' + usd(dBP * 100) + ' za kontrakt. Vzorce jsou stejné jako u bull call spreadu, jen bod zvratu leží pod vyšším strikem:</p>' +
            '<ul><li>Max. zisk = (10 − ' + f.num(dBP) + ') × 100 = <strong>' + usd(mpBP) + '</strong>, když XYZ skončí na 90 $ nebo níž.</li>' +
            '<li>Max. ztráta = debet = <strong>' + usd(mlBP) + '</strong>, když XYZ skončí na 100 $ nebo výš.</li>' +
            '<li>Bod zvratu = vyšší strike − debet = 100 − ' + f.num(dBP) + ' = <strong>' + px(beBP) + '</strong>.</li></ul>' },
          { type: 'table', caption: 'Bear put 100/90 za ' + f.money(dBP) + ' a samotný put 100 za ' + f.money(p100) + ' při expiraci (zisk za kontrakt)',
            head: ['Cena XYZ', 'Spread 100/90', 'Put 100'], num: [0, 1, 2], rows: rowsBP },
          { type: 'text', html: '<p>Samotný put vydělá víc až při propadu pod ' + px(crossP) + '. Za to, že se tohoto zisku vzdáš, ti ale prodaný put 90 vrátil jen ' + f.money(p90) + ' na akcii. V našem modelu je to málo, protože počítá se stejnou IV pro všechny striky.</p>' },
          { type: 'callout', variant: 'info', title: 'Se sklonem volatility', html: '<p>Na skutečném trhu bývají puty mimo peníze dražší, než by odpovídalo IV opcí na penězích – to je <span class="term" data-term="skew">sklon volatility (skew)</span> z lekce 6. Prodaný put 90 by ti tak vrátil víc: s IV 36 % by tě bear put 100/90 stál jen ' + f.money(dBPskew) + ' místo ' + f.money(dBP) + '.</p>' },
          { type: 'check', question: { type: 'num', q: 'Místo putu 90 prodáš put 95 za ' + f.money(p95) + '. Jaký je max. zisk bear put spreadu 100/95? (v $ za kontrakt)',
            answer: mpBP95, tol: 0.01, unit: '$',
            explain: 'Debet = ' + f.num(p100) + ' − ' + f.num(p95) + ' = ' + f.money(dBP95) + '. Max. zisk = (šířka − debet) × 100 = (5 − ' + f.num(dBP95) + ') × 100 = ' + usd(mpBP95) + '. Užší spread je levnější, ale má i nižší strop.' } }
        ]
      },
      /* ---------- 4 ---------- */
      {
        title: 'Bull put spread (kreditní)',
        blocks: [
          { type: 'text', html: '<p>Teď přijdou na řadu kreditní spready. <strong>Bull put spread</strong> vznikne, když prodáš put s vyšším strikem a koupíš put s nižším strikem. Prodaný put je dražší, takže při otevření dostaneš <strong>kredit</strong>. Je to vlastně prodaný put z lekce 7, ke kterému sis koupil pojistku.</p>' +
            '<p>Příklad: prodáš put 95 za ' + f.money(p95) + ' a koupíš put 90 za ' + f.money(p90) + '. Dostaneš ' + f.num(p95) + ' − ' + f.num(p90) + ' = <strong>' + f.money(cBUP) + '</strong>, tedy ' + usd(cBUP * 100) + ' za kontrakt.</p>' },
          { type: 'formula', html: 'Max. zisk = kredit × 100<br>Max. ztráta = (šířka − kredit) × 100<br>Bod zvratu = vyšší strike − kredit',
            note: 'Kredit = prémie prodaného putu − prémie koupeného putu (za akcii). Pro 95/90: ' + f.num(cBUP) + ' × 100 = ' + usd(mpBUP) + ', (5 − ' + f.num(cBUP) + ') × 100 = ' + usd(mlBUP) + ', 95 − ' + f.num(cBUP) + ' = ' + px(beBUP) + '.' },
          { type: 'table', caption: 'Bull put 95/90 za kredit ' + f.money(cBUP) + ' a samotný prodaný put 95 za ' + f.money(p95) + ' při expiraci (zisk za kontrakt)',
            head: ['Cena XYZ', 'Spread 95/90', 'Put 95'], num: [0, 1, 2], rows: rowsBUP },
          { type: 'text', html: '<p>Pojistka tě stojí ' + usd(p90 * 100) + ' z prémie, ale max. ztráta klesne z ' + usd(nakedLoss95) + ' na ' + usd(mlBUP) + '. Broker ti na spread obvykle zablokuje právě tuto max. ztrátu jako <span class="term" data-term="margin">marži</span> – a ta tentokrát odpovídá skutečnému riziku, ne jen vzorci jako u nekrytého putu.</p>' +
            '<p>Podle modelu skončí XYZ nad 95 $ (plný zisk) asi v ' + pc(pFullBUP) + ' případů a nad bodem zvratu asi v ' + pc(pBeBUP) + '. Zisk ' + usd(mpBUP) + ' na riziko ' + usd(mlBUP) + ' (asi ' + pc(mpBUP / mlBUP) + ' za měsíc) zní lákavě, jenže zhruba v jednom případě z devíti skončí XYZ pod 90 $ a přijdeš o celých ' + usd(mlBUP) + '. Pracuje pro tebe i čas: když se XYZ nehýbe, spread ztrácí hodnotu a ty na tom vyděláváš, na začátku zhruba ' + f.money(thBUP) + ' denně za kontrakt.</p>' },
          { type: 'widget', name: 'scenario', config: {
            legs: [
              { kind: 'put', side: 'short', strike: 95, qty: 1 },
              { kind: 'put', side: 'long', strike: 90, qty: 1 }
            ],
            S: 100, days: 30, iv: 0.30, r: 0.04,
            presets: [
              { name: 'Uplyne 15 dní', dS: 0, dDays: 15, dIV: 0 },
              { name: 'Hned pokles o 5 %', dS: -0.05, dDays: 0, dIV: 0 },
              { name: 'Růst IV o 15 bodů', dS: 0, dDays: 0, dIV: 0.15 }
            ],
            showBreakdown: false },
            caption: 'Takhle se spread chová ještě před expirací. Když XYZ 15 dní stojí na místě, vyděláš asi ' + usd(sc15) + '. Rychlý pokles o 5 % tě hned stojí asi ' + usd(-scDrop) + ' a samotný růst IV o 15 bodů asi ' + usd(-scIV) + '. Pak si posuvníky nastav vlastní kombinaci.' }
        ]
      },
      /* ---------- 5 ---------- */
      {
        title: 'Bear call spread (kreditní)',
        blocks: [
          { type: 'text', html: '<p><strong>Bear call spread</strong> je kreditní sázka, že akcie neporoste: prodáš call s nižším strikem a koupíš call s vyšším strikem. Je to <span class="term" data-term="nekryta-opce">nekrytý call</span> z lekce 7, kterému koupený call nasadil strop.</p>' +
            '<p>Příklad: prodáš call 105 za ' + f.money(c105) + ' a koupíš call 110 za ' + f.money(c110) + '. Dostaneš kredit ' + f.num(c105) + ' − ' + f.num(c110) + ' = <strong>' + f.money(cBEC) + '</strong>, tedy ' + usd(cBEC * 100) + ' za kontrakt.</p>' +
            '<ul><li>Max. zisk = kredit = <strong>' + usd(mpBEC) + '</strong>, když XYZ skončí na 105 $ nebo níž.</li>' +
            '<li>Max. ztráta = (5 − ' + f.num(cBEC) + ') × 100 = <strong>' + usd(mlBEC) + '</strong>, když XYZ skončí na 110 $ nebo výš.</li>' +
            '<li>Bod zvratu = nižší strike + kredit = 105 + ' + f.num(cBEC) + ' = <strong>' + px(beBEC) + '</strong>.</li></ul>' +
            '<p>Podle modelu skončí XYZ pod 105 $ asi v ' + pc(pFullBEC) + ' případů a pod bodem zvratu asi v ' + pc(pBeBEC) + '.</p>' },
          { type: 'callout', variant: 'example', title: 'Skok přes noc podruhé', html: '<p>Vzpomeň si na převzetí za 130 $ z lekce 7. Nekrytý call 105 by tě stál ' + usd(gapNaked) + '. Bear call spread 105/110 ztratí jen ' + usd(gapSpread) + ' – a stejně tolik i při skoku na 200 $. Všechno nad 110 $ za tebe pokryje koupený call 110.</p>' },
          { type: 'callout', variant: 'info', title: 'Typ opce neurčuje směr', html: '<p>Nenech se splést názvem: bull put spread sází na růst nebo stagnaci, i když se skládá z putů, a bear call spread na pokles nebo stagnaci, i když je z callů. Směr určuje, kterou opci prodáváš a kterou kupuješ.</p>' }
        ]
      },
      /* ---------- 6 ---------- */
      {
        title: 'Debet vs. kredit',
        blocks: [
          { type: 'text', html: '<p>Všechny čtyři spready mají stejný tvar výplaty: vodorovnou čáru dole (max. ztráta), šikmý úsek mezi striky a vodorovnou čáru nahoře (max. zisk). Liší se tím, na kterou stranu se graf zvedá, a tím, jestli peníze na začátku platíš, nebo dostáváš.</p>' },
          { type: 'table', caption: 'Čtyři vertikální spready na XYZ (100 $, 30 dní), částky za kontrakt',
            head: ['Spread', 'Sázka', 'Při otevření', 'Max. zisk', 'Max. ztráta', 'Bod zvratu', 'Čas (théta)'], stack: true, rows: rowsAll,
            note: 'Théta platí pro XYZ na 100 $. Když se cena přesune k jiným strikům, může se znaménko otočit.' },
          { type: 'text', html: '<p>Debetní spready s koupenou opcí na penězích potřebují, aby se akcie pohnula správným směrem – když stojí, ztrácejí. Kreditní spready s opcemi mimo peníze vydělávají i na tom, že se nic neděje, za cenu horšího poměru zisku a ztráty: riskuješ ' + usd(mlBEC) + ', abys vydělal ' + usd(mpBEC) + '.</p>' +
            '<p>Na implikovanou volatilitu reagují spready méně než samotné opce, protože se vegy obou nohou z velké části vyruší. Někteří obchodníci přesto při vysoké IV (lekce 6) volí spíš kreditní spready a při nízké debetní.</p>' },
          { type: 'callout', variant: 'key', html: '<p><strong>Bod zvratu u všech čtyř:</strong> call spready = nižší strike + čistá prémie, put spready = vyšší strike − čistá prémie. Čistá prémie je debet, nebo kredit za akcii.</p>' },
          { type: 'widget', name: 'payoff', config: {
            title: 'Čtyři vertikální spready',
            presets: [
              { name: 'Bull call 100/110', legs: BC },
              { name: 'Bear put 100/90', legs: BP },
              { name: 'Bull put 95/90', legs: BUP },
              { name: 'Bear call 105/110', legs: BEC }
            ],
            spot: 100, range: [80, 120], showStats: true },
            caption: 'Přepínej mezi spready a sleduj, kde leží dnešní cena 100 $: u debetních spreadů v pásmu ztráty, u kreditních v pásmu zisku. Tažením prstu po grafu zjistíš výsledek pro jakoukoli cenu XYZ.' },
          { type: 'check', question: { type: 'single', q: 'XYZ stojí 100 $ a do expirace se cena nepohne. Které dva spready z tabulky vydělají?',
            options: ['Bull put 95/90 a bear call 105/110', 'Bull call 100/110 a bear put 100/90', 'Bull call 100/110 a bull put 95/90', 'Bear put 100/90 a bear call 105/110'],
            answer: 0,
            explain: 'Kreditní spready mimo peníze vydělají, když se nic nestane: obě jejich opce propadnou a kredit ' + usd(mpBUP) + ', resp. ' + usd(mpBEC) + ' ti zůstane. Debetní spready s koupenou opcí 100 při ceně 100 $ propadnou celé a ztratíš debet.' } }
        ]
      },
      /* ---------- 7 ---------- */
      {
        title: 'Šířka spreadu a riziko',
        blocks: [
          { type: 'text', html: '<p>U kreditního spreadu volíš dvě věci: jak daleko od ceny opci prodáš a jak širokou pojistku koupíš. Podívej se, co to udělá s bull put spready na XYZ:</p>' },
          { type: 'table', caption: 'Bull put spready na XYZ (100 $, 30 dní), částky za kontrakt',
            head: ['Spread', 'Kredit', 'Max. ztráta', 'Plný zisk'], num: [1, 2, 3], rows: rowsW,
            note: 'Plný zisk = šance podle modelu, že XYZ při expiraci skončí nad prodaným strikem.' },
          { type: 'text', html: '<ul><li><strong>Blíž k ceně = víc peněz, menší šance.</strong> Spread 100/95 vynese ' + usd(widths[0].credit) + ', ale plný zisk má jen asi v polovině případů. Spread 90/85 má plný zisk asi v ' + pc(w9085.p) + ' případů, jenže jedna ztráta ' + usd(w9085.loss) + ' smaže zisk z ' + (w9085.loss / w9085.credit > wins + 1e-9 ? 'víc než ' : '') + wins + ' úspěšných obchodů.</li>' +
            '<li><strong>Širší = víc kreditu i rizika.</strong> Spread 95/85 místo 95/90 přidá ' + usd(addCredit) + ' kreditu, ale ' + usd(addLoss) + ' možné ztráty. Šance na plný zisk zůstane stejná, protože prodaný put je pořád 95.</li>' +
            '<li><strong>Kredit jako podíl šířky.</strong> Častým orientačním pravidlem je brát kredit aspoň ve výši třetiny šířky. Splňuje ho jen spread 100/95 (' + f.pct(widths[0].ratio, 1) + ' šířky), spread 95/90 má ' + f.pct(widths[1].ratio, 1) + ' a 90/85 jen ' + f.pct(widths[2].ratio, 1) + '. Vysoký podíl tedy jde ruku v ruce s nižší šancí na úspěch – kredit je prostě cena za riziko.</li></ul>' +
            '<p>Šanci rychle odhadneš z <span class="term" data-term="delta">delty</span> prodané opce. Z lekce 5 víš, že delta zhruba odpovídá šanci, že opce skončí v penězích – u putu ji ber bez znaménka minus. Put 95 má deltu ' + f.num(dP95) + ', takže XYZ skončí pod 95 $ přibližně ve čtvrtině případů (model přesně: ' + pc(pBelow95) + ').</p>' },
          { type: 'callout', variant: 'key', html: '<p>Podle modelu mají všechny tyto spready očekávaný výsledek zhruba nulový. Vysoká úspěšnost je vždy vykoupená velkou ztrátou v neúspěšných případech, a naopak. Rozhoduje, jestli uneseš nejhorší výsledek, ne jak často vyhráváš.</p>' }
        ]
      },
      /* ---------- 8 ---------- */
      {
        title: 'Spready v praxi',
        blocks: [
          { type: 'text', html: '<p><strong>Zadávej spread jako jeden příkaz.</strong> Brokeři umožňují kombinovaný příkaz (combo), který obě nohy vyplní najednou, nebo vůbec. Zadáváš jen čistou cenu: <span class="term" data-term="limitni-prikaz">limitní příkaz</span> na debet, který jsi ochoten zaplatit, nebo na kredit, který chceš dostat. Rozumný začátek bývá kolem <span class="term" data-term="mid">střední ceny (mid)</span> spreadu.</p>' +
            '<p>Proč ne po jedné noze? Chceš bull call 100/110. Koupíš call 100 za ' + f.money(c100) + ' a call 110 plánuješ prodat za chvíli, až bude dráž.</p><p>Jenže XYZ mezitím klesne na 98 $ a call 110 stojí už jen ' + f.money(c110at98) + '. Spread tě vyjde na ' + f.money(dLeg) + ' místo ' + f.money(dBC) + ' a max. zisk klesne z ' + f.num(mpBC, 0) + ' na ' + usd(mpLeg) + '. Tomu se říká riziko skládání po nohách (legging risk).</p>' +
            '<p><strong>Prodanou nohu ti mohou přidělit předčasně.</strong> Prodaná opce ve spreadu je pořád americká, takže platí totéž co v lekci 7: <span class="term" data-term="prideleni">přidělení</span> hrozí hlavně hluboko v penězích a u callů před <span class="term" data-term="ex-dividend">ex-dividendovým dnem</span>. Spread se tím ale nerozpadne – koupená noha dál chrání.</p>' },
          { type: 'callout', variant: 'example', title: 'Přidělení u bear call spreadu', html: '<p>Máš bear call 105/110 za kredit ' + f.money(cBEC) + '. XYZ vyskočí na 116 $, zítra je ex-dividendový den a prodaný call 105 ti přidělí. Na účtu teď máš krátkou pozici ve 100 akciích za 105 $ a pořád koupený call 110.</p><p>Ten ti dovolí akcie kdykoli koupit za 110 $, takže horší než max. ztráta ' + usd(mlBEC) + ' to nebude – jen k ní připočti dividendu, kterou jako krátký akcionář zaplatíš. Nejjednodušší je obojí uzavřít: akcie koupit zpět a call 110 prodat. Prodat ho je lepší než uplatnit, protože na trhu má ještě časovou hodnotu.</p>' },
          { type: 'text', html: '<p>Když máš víc kontraktů, mohou ti přidělit jen část – třeba 2 z 5 prodaných opcí – a na účtu pak máš směs akcií a opcí, kterou je potřeba srovnat. A nezapomeň na poplatky: spread má dvě nohy, takže platíš za dvě opce při otevření a za další dvě při uzavření.</p>' +
            '<p><strong>Před expirací spread uzavři</strong>, hlavně když je cena mezi striky nebo blízko nich. Zkus si nejdřív odhadnout proč:</p>' },
          { type: 'check', question: { type: 'single', q: 'Máš bull put 95/90 a XYZ v den expirace skončí na 93 $. Co se stane, když spread neuzavřeš?',
            options: ['Put 95 ti přidělí a koupíš 100 akcií za 95 $; put 90 propadne', 'Oba puty propadnou a ty si necháš celý kredit 93 $', 'Spread se automaticky vypořádá v hotovosti se ztrátou 107 $', 'Uplatní se oba puty a akcie se ti navzájem vyruší'],
            answer: 0,
            explain: 'Put 95 je v penězích, takže ho držitel uplatní a tobě ho přidělí. Put 90 je mimo peníze a propadne. Akciové opce se vypořádávají dodáním akcií, v hotovosti jen indexové.' } },
          { type: 'callout', variant: 'warn', title: 'Přes víkend bez pojistky', html: '<p>Po expiraci tak držíš 100 akcií koupených za 9 500 $ a pojistka v podobě putu 90 zmizela. Když XYZ v pondělí otevře na 88 $, ztráta je (88 − 95) × 100 + ' + f.num(cBUP * 100, 0) + ' = <strong>' + f.signedMoney(weekend, 0) + '</strong> – víc než max. ztráta spreadu ' + usd(mlBUP) + '. Kdybys spread před expirací uzavřel, ztratil bys asi ' + usd(close93) + '. A když cena skončí těsně u striku, přidá se <span class="term" data-term="pin-risk">riziko přišpendlení (pin risk)</span>: nevíš, jestli ti opci přidělí.</p>' },
          { type: 'callout', variant: 'info', title: 'Indexové opce', html: '<p>Opce na index S&amp;P 500 (SPX) jsou <span class="term" data-term="evropska-opce">evropské</span> a <span class="term" data-term="vyporadani">vypořádávají se</span> v hotovosti. Předčasné přidělení u nich nehrozí a při expiraci se jen vyrovná rozdíl v penězích, žádné akcie. I proto je řada obchodníků používá právě na spready. Víc v lekci 10.</p>' }
        ]
      }
    ],
    summary: [
      'Vertikální spread = koupená a prodaná opce stejného typu a expirace s různým strikem. Riziko i zisk jsou omezené.',
      'Debetní spready (bull call, bear put): max. ztráta = debet, max. zisk = (šířka − debet) × 100.',
      'Kreditní spready (bull put, bear call): max. zisk = kredit, max. ztráta = (šířka − kredit) × 100.',
      'Bod zvratu: u call spreadů nižší strike + čistá prémie, u put spreadů vyšší strike − čistá prémie. <strong>Max. zisk + max. ztráta = šířka × 100.</strong>',
      'Blíž k ceně = víc peněz, ale menší šance; širší spread = víc kreditu i rizika. Delta prodané opce zhruba ukazuje šanci, že skončí v penězích.',
      'Spread zadávej jedním kombinovaným příkazem a před expirací ho uzavři, hlavně když je cena mezi striky. Při předčasném přidělení tě koupená noha dál chrání.'
    ],
    quiz: {
      pool: [
        { id: 'q1', type: 'gen', gen: function (rnd, K) {
          var nbsp = ' ', F = K.fmt;
          var k1 = rnd.step(40, 150, 5), w = rnd.pick([5, 10]), k2 = k1 + w;
          var cheap = rnd.step(0.3, 2.5, 0.05), dear = K.round(cheap + rnd.step(0.25 * w, 0.65 * w, 0.05), 2);
          var debit = K.round(dear - cheap, 2), mp = K.round((w - debit) * 100, 2);
          return { type: 'num',
            q: 'Koupíš call se strikem ' + F.short(k1) + nbsp + '$ za ' + F.money(dear) + ' a prodáš call se strikem ' + F.short(k2) + nbsp + '$ za ' + F.money(cheap) + ' (stejná expirace). Jaký je max. zisk tohoto bull call spreadu? (v $ za kontrakt)',
            answer: mp, tol: 0.01, unit: '$',
            explain: 'Debet = ' + F.num(dear) + ' − ' + F.num(cheap) + ' = ' + F.money(debit) + '. Max. zisk = (šířka − debet) × 100 = (' + w + ' − ' + F.num(debit) + ') × 100 = ' + F.money(mp, 0) + '. Dosáhneš ho, když akcie při expiraci skončí na ' + F.short(k2) + nbsp + '$ nebo výš.' };
        } },
        { id: 'q2', type: 'gen', gen: function (rnd, K) {
          var nbsp = ' ', F = K.fmt;
          var k2 = rnd.step(40, 150, 5), w = rnd.pick([5, 10]), k1 = k2 - w;
          var cheap = rnd.step(0.3, 2.5, 0.05), dear = K.round(cheap + rnd.step(0.25 * w, 0.65 * w, 0.05), 2);
          var debit = K.round(dear - cheap, 2), be = K.round(k2 - debit, 2);
          return { type: 'num',
            q: 'Koupíš put se strikem ' + F.short(k2) + nbsp + '$ za ' + F.money(dear) + ' a prodáš put se strikem ' + F.short(k1) + nbsp + '$ za ' + F.money(cheap) + ' (stejná expirace). Kde je bod zvratu tohoto bear put spreadu při expiraci? (v $ za akcii, na 2 desetinná místa)',
            answer: be, tol: 0.01, unit: '$',
            explain: 'Debet = ' + F.num(dear) + ' − ' + F.num(cheap) + ' = ' + F.money(debit) + '. Bod zvratu = vyšší strike − debet = ' + F.short(k2) + ' − ' + F.num(debit) + ' = ' + F.money(be) + '. Pod touto cenou spread při expiraci vydělává.' };
        } },
        { id: 'q3', type: 'gen', gen: function (rnd, K) {
          var nbsp = ' ', F = K.fmt;
          var k2 = rnd.step(30, 150, 5), w = rnd.pick([5, 10]), k1 = k2 - w, n = rnd.int(1, 5);
          var cheap = rnd.step(0.2, 2, 0.05), dear = K.round(cheap + rnd.step(0.15 * w, 0.45 * w, 0.05), 2);
          var credit = K.round(dear - cheap, 2), loss = K.round((w - credit) * 100 * n, 2);
          var word = n === 1 ? 'kontrakt' : (n <= 4 ? 'kontrakty' : 'kontraktů');
          return { type: 'num',
            q: 'Otevřeš ' + n + ' ' + word + ' bull put spreadu: prodáš put se strikem ' + F.short(k2) + nbsp + '$ za ' + F.money(dear) + ' a koupíš put se strikem ' + F.short(k1) + nbsp + '$ za ' + F.money(cheap) + '. Kolik můžeš celkem nejvýš ztratit? (v $ celkem, jako kladné číslo)',
            answer: loss, tol: 0.01, unit: '$',
            explain: 'Kredit = ' + F.num(dear) + ' − ' + F.num(cheap) + ' = ' + F.money(credit) + '. Max. ztráta = (šířka − kredit) × 100 × počet = (' + w + ' − ' + F.num(credit) + ') × 100 × ' + n + ' = ' + F.money(loss, 0) + '. Nastane, když akcie při expiraci skončí na ' + F.short(k1) + nbsp + '$ nebo níž.' };
        } },
        { id: 'q4', type: 'gen', gen: function (rnd, K) {
          var nbsp = ' ', F = K.fmt;
          var k1 = rnd.step(40, 150, 5), w = rnd.pick([5, 10]), k2 = k1 + w;
          var cheap = rnd.step(0.2, 2, 0.05), dear = K.round(cheap + rnd.step(0.15 * w, 0.45 * w, 0.05), 2);
          var credit = K.round(dear - cheap, 2), be = K.round(k1 + credit, 2);
          return { type: 'num',
            q: 'Prodáš call se strikem ' + F.short(k1) + nbsp + '$ za ' + F.money(dear) + ' a koupíš call se strikem ' + F.short(k2) + nbsp + '$ za ' + F.money(cheap) + ' (stejná expirace). Kde je bod zvratu tohoto bear call spreadu při expiraci? (v $ za akcii, na 2 desetinná místa)',
            answer: be, tol: 0.01, unit: '$',
            explain: 'Kredit = ' + F.num(dear) + ' − ' + F.num(cheap) + ' = ' + F.money(credit) + '. Bod zvratu = nižší strike + kredit = ' + F.short(k1) + ' + ' + F.num(credit) + ' = ' + F.money(be) + '. Nad touto cenou spread při expiraci prodělává.' };
        } },
        { id: 'q5', type: 'gen', gen: function (rnd, K) {
          var nbsp = ' ', F = K.fmt;
          var t = rnd.int(0, 3);                    /* 0 bull call, 1 bear put, 2 bull put, 3 bear call */
          var lo = rnd.step(40, 140, 5), w = rnd.pick([5, 10]), hi = lo + w;
          var isCall = t === 0 || t === 3, isDebit = t < 2, typ = isCall ? 'call' : 'put';
          var cheap = rnd.step(0.2, 1.5, 0.05);
          var dear = K.round(cheap + (isDebit ? rnd.step(0.3 * w, 0.6 * w, 0.05) : rnd.step(0.15 * w, 0.45 * w, 0.05)), 2);
          var net = K.round(dear - cheap, 2);
          var s = rnd.step(lo - 4, hi + 4, 1);
          var kDear = isCall ? lo : hi, kCheap = isCall ? hi : lo;   /* dražší je call s nižším a put s vyšším strikem */
          var value = function (k) { return isCall ? Math.max(s - k, 0) : Math.max(k - s, 0); };
          var vDear = value(kDear), vCheap = value(kCheap), val = K.round(vDear - vCheap, 2);
          var res = K.round((isDebit ? val - net : net - val) * 100, 2);
          var a = typ + ' se strikem ' + F.short(kDear) + nbsp + '$ za ' + F.money(dear), b = typ + ' se strikem ' + F.short(kCheap) + nbsp + '$ za ' + F.money(cheap);
          var legsTxt = isDebit ? 'Koupíš ' + a + ' a prodáš ' + b : 'Prodáš ' + a + ' a koupíš ' + b;
          var ex = 'Při ceně ' + F.short(s) + nbsp + '$ má ' + typ + ' ' + F.short(kDear) + ' hodnotu ' + F.money(vDear) + ' a ' + typ + ' ' + F.short(kCheap) + ' hodnotu ' + F.money(vCheap) + ', spread tedy ' + F.money(val) + '. ' +
            (isDebit
              ? 'Zaplatil jsi debet ' + F.num(dear) + ' − ' + F.num(cheap) + ' = ' + F.money(net) + '. Výsledek = (' + F.num(val) + ' − ' + F.num(net) + ') × 100 = ' + F.signedMoney(res, 0) + '.'
              : 'Dostal jsi kredit ' + F.num(dear) + ' − ' + F.num(cheap) + ' = ' + F.money(net) + '. Výsledek = (' + F.num(net) + ' − ' + F.num(val) + ') × 100 = ' + F.signedMoney(res, 0) + '.');
          return { type: 'num',
            q: legsTxt + ' (stejná expirace). Při expiraci stojí akcie ' + F.short(s) + nbsp + '$. Jaký je výsledek spreadu? (v $ za kontrakt, ztrátu zadej se znaménkem minus)',
            answer: res, tol: 0.01, unit: '$', explain: ex };
        } },
        { id: 'q6', type: 'gen', gen: function (rnd, K) {
          var nbsp = ' ';
          var t = rnd.int(0, 3), lo = rnd.step(40, 140, 5), hi = lo + rnd.pick([5, 10]);
          var L = [['call', lo, hi], ['put', hi, lo], ['put', lo, hi], ['call', hi, lo]][t];   /* [typ, koupený strike, prodaný strike] */
          var buy = 'koupíš ' + L[0] + ' se strikem ' + K.fmt.short(L[1]) + nbsp + '$', sell = 'prodáš ' + L[0] + ' se strikem ' + K.fmt.short(L[2]) + nbsp + '$';
          var txt = rnd.int(0, 1) ? buy + ' a ' + sell : sell + ' a ' + buy;
          var why = [
            'Koupený call s nižším strikem je dražší než prodaný call s vyšším strikem, takže platíš debet. Spread vydělává na růstu: je to bull call spread.',
            'Koupený put s vyšším strikem je dražší než prodaný put s nižším strikem, takže platíš debet. Spread vydělává na poklesu: je to bear put spread.',
            'Prodaný put s vyšším strikem je dražší než koupený put s nižším strikem, takže dostaneš kredit. Spread vydělá, když akcie nespadne: je to bull put spread.',
            'Prodaný call s nižším strikem je dražší než koupený call s vyšším strikem, takže dostaneš kredit. Spread vydělá, když akcie neporoste: je to bear call spread.'
          ][t];
          return { type: 'single',
            q: txt.charAt(0).toUpperCase() + txt.slice(1) + ', obě opce se stejnou expirací. Jaký spread jsi otevřel?',
            options: ['Bull call spread (debetní)', 'Bear put spread (debetní)', 'Bull put spread (kreditní)', 'Bear call spread (kreditní)'],
            answer: t, explain: why };
        } },
        { id: 'q7', type: 'tf', q: 'U každého vertikálního spreadu platí: max. zisk + max. ztráta = šířka spreadu × 100 (za kontrakt).',
          answer: true,
          explain: 'Spread má při expiraci hodnotu mezi nulou a šířkou. Čistá prémie tuto šířku jen rozdělí mezi možný zisk a ztrátu: u bull call 100/110 je to 707 + 293 = 1 000 $.' },
        { id: 'q8', type: 'single', q: 'Máš bull put 95/90 za kredit 0,93 $. Zvažuješ místo něj spread 95/85 za kredit 1,25 $. Co se změní?',
          options: ['Kredit vzroste o 32 $, ale max. ztráta o 468 $', 'Kredit i max. ztráta vzrostou o stejnou částku', 'Max. ztráta klesne, protože koupený put je levnější', 'Výrazně vzroste šance, že spread skončí v plném zisku'],
          answer: 0,
          explain: 'Max. ztráta 95/90 = (5 − 0,93) × 100 = 407 $, u 95/85 = (10 − 1,25) × 100 = 875 $. Kredit přibude jen 32 $. Šance na plný zisk se nezmění, protože prodaný put 95 zůstal stejný.' },
        { id: 'q9', type: 'single', q: 'Prodaný put v kreditním spreadu má deltu −0,20. Co z toho zhruba vyčteš?',
          options: ['Šance, že put skončí v penězích, je asi 20 %', 'Spread ti vynese asi 20 % z vázaných peněz', 'Šance, že put propadne bezcenný, je asi 20 %', 'Akcie musí klesnout aspoň o 20 %, aby put skončil v penězích'],
          answer: 0,
          explain: 'Delta v absolutní hodnotě zhruba odpovídá šanci, že opce skončí v penězích. Put s deltou −0,20 tedy propadne bezcenný přibližně v 80 % případů. Je to jen hrubý odhad, ale pro výběr striku stačí.' },
        { id: 'q10', type: 'single', q: 'Proč se spread obvykle zadává jako jeden kombinovaný příkaz?',
          options: ['Obě nohy se vyplní najednou za čistou cenu, kterou zadáš', 'Burza by jinak spread nepovolila a druhou opci by zrušila', 'Kombinovaný příkaz zaručí vyplnění přesně za střední cenu', 'Jen tak ti broker nemůže přidělit prodanou opci předčasně'],
          answer: 0,
          explain: 'Kombinovaný příkaz se vyplní celý, nebo vůbec, za debet či kredit, který určíš. Nehrozí tak, že se po nákupu první nohy cena pohne a druhou prodáš hůř. Vyplnění za mid ani ochranu před přidělením ale nezaručuje.' },
        { id: 'q11', type: 'single', q: 'Máš bear call spread 105/110. XYZ stojí 116 $ a den před ex-dividendovým dnem ti přidělí prodaný call 105. Co teď na účtu máš?',
          options: ['Krátkou pozici ve 100 akciích a pořád koupený call 110', 'Nic, přidělení zruší i koupený call a spread se uzavře', '100 akcií XYZ koupených za 105 $ a koupený call 110', 'Krátkou pozici ve 100 akciích a už žádnou opci'],
          answer: 0,
          explain: 'Přidělením prodaného callu prodáš 100 akcií za 105 $, které nemáš, takže vznikne krátká pozice. Koupený call 110 ti zůstává a dovolí akcie kdykoli koupit za 110 $, takže riziko je dál omezené – jen si připočti dividendu, kterou jako krátký akcionář platíš.' },
        { id: 'q12', type: 'tf', q: 'Když akcie při expiraci skončí mezi striky kreditního put spreadu, nemusíš nic řešit – obě opce propadnou.',
          answer: false,
          explain: 'Mezi striky je prodaný put (vyšší strike) v penězích a přidělí ti ho, kdežto koupený put propadne. Zůstanou ti akcie bez pojistky, proto se takový spread obvykle uzavírá před expirací.' },
        { id: 'q13', type: 'single', q: 'XYZ stojí 100 $. Čekáš, že do expirace mírně vzroste, nebo aspoň nespadne pod 95 $. Chceš peníze dostat hned a mít omezené riziko. Který spread to splňuje?',
          options: ['Bull put 95/90', 'Bear call 105/110', 'Bull call 100/110', 'Bear put 100/90'],
          answer: 0,
          explain: 'Bull put spread je kreditní (prémii dostaneš hned) a vydělá, když XYZ zůstane nad 95 $. Bull call také sází na růst, ale je debetní; bear call je kreditní, ale sází na pokles nebo stagnaci.' },
        { id: 'q14', type: 'multi', q: 'Vyber všechna tvrzení, která platí pro kreditní vertikální spread.',
          options: ['Při otevření dostaneš peníze (čistý kredit)', 'Max. zisk je přijatý kredit (× 100 za kontrakt)', 'Když cena stojí a opce jsou mimo peníze, čas pracuje pro tebe', 'Max. ztráta je neomezená stejně jako u nekrytého callu', 'Broker po tobě kvůli omezenému riziku nechce žádné zajištění'],
          answers: [0, 1, 2],
          explain: 'Kreditní spread inkasuje prémii a vydělává, když opce ztrácejí hodnotu – proto mu pomáhá čas. Ztráta je ale omezená šířkou: max. ztráta = (šířka − kredit) × 100, a právě tuto částku ti broker obvykle zablokuje.' }
      ]
    }
  }));
})();
