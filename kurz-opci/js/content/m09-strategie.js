/*
 * Lekce 9 — Neutrální a volatilitní strategie (strategie).
 * Všechny prémie počítá K.bs (XYZ 100 $, IV 30 %, r 4 %, bez dividend, T = dny / 365), takže sedí s widgety:
 * 30 dní: call 95 = 6,65 · call 100 = 3,59 · call 105 = 1,66 · call 110 = 0,66 · put 90 = 0,40 · put 95 = 1,33 · put 100 = 3,26 $;
 * 60 dní: call 100 = 5,17 · call 105 = 3,09 $.
 * Straddle 100 = 6,85 $ (BZ 93,15 / 106,85), strangle 95/105 = 2,99 $ (BZ 92,01 / 107,99),
 * iron condor 90/95/105/110 = kredit 1,93 $ (max. ztráta 307 $), motýlek 95/100/105 = debet 1,13 $ (max. zisk 387 $),
 * kalendář call 100 (30/60 dní) = debet 1,58 $ (zisk při první expiraci a XYZ 100 $ asi 201 $ podle modelu).
 */
(function () {
  'use strict';
  var K = window.Kurz;
  var P = K.payoff;
  var f = K.fmt;
  var NB = ' ';
  var S0 = 100, IV = 0.30, R = 0.04;

  /* Pevné mezery v číslech („1 315 $“, „43 %“), aby se na úzkém displeji nerozdělila na dva řádky. */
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
  /* Cena akcie: 100 $, 93,15 $ */
  function px(S) { return f.num(S, S % 1 ? 2 : 0) + NB + '$'; }
  /* Celé dolary: 685 $ */
  function usd(x) { return f.money(x, 0); }
  /* Zisk/ztráta za pozici se znaménkem a barvou */
  function pl(x) {
    var v = K.round(x, 0);
    if (v === 0) return f.money(0, 0);
    return '<span class="' + (v > 0 ? 'profit' : 'loss') + '">' + f.signedMoney(v, 0) + '</span>';
  }
  /* Výnos v procentech se znaménkem: +46 % */
  function ret(x) { return (x > 0 ? '+' : '') + f.pct(x, 0); }

  var o30 = { S: S0, iv: IV, days: 30, r: R };
  function leg(kind, side, strike, extra) { return P.bsLeg(kind, side, strike, Object.assign({}, o30, extra || {})); }
  var mopts = { iv: IV, r: R, days: 30 };
  function atExp(legs, S) { return P.pnlAtExpiry(legs, S, mopts); }
  /* Pravděpodobnost podle modelu, že XYZ za 30 dní skončí pod / nad cenou x. */
  function below(x) { return K.bs.probITM({ type: 'put', S: S0, K: x, T: 30 / 365, sigma: IV, r: R }); }
  function above(x) { return K.bs.probITM({ type: 'call', S: S0, K: x, T: 30 / 365, sigma: IV, r: R }); }

  /* ---------- Krok 2: koupený straddle 100 ---------- */
  var lc100 = leg('call', 'long', 100), lp100 = leg('put', 'long', 100);   // 3,59 a 3,26 $
  var straddle = [lc100, lp100];
  var tS = K.round(lc100.premium + lp100.premium, 2);                     // 6,85 $
  var beSLo = K.round(S0 - tS, 2), beSHi = K.round(S0 + tS, 2);           // 93,15 a 106,85 $
  var downS = K.round((S0 - tS) * 100, 2);                                // 9 315 $
  var EM = K.round(K.bs.expectedMove(S0, IV, 30), 2);                     // 8,60 $
  var emGain = K.round(EM - tS, 2);                                       // 1,75 $
  var pOutS = below(beSLo) + above(beSHi);                                // ≈ 43 %
  var gC = K.bs.greeksDays('call', S0, 100, 30, IV, R), gP = K.bs.greeksDays('put', S0, 100, 30, IV, R);
  var thetaS = -(gC.theta + gP.theta) * 100;                              // ≈ 11 $ za den
  var jump110 = P.pnl(straddle, 110, { iv: IV, r: R, days: 30, daysElapsed: 1 });   // ≈ 453 $
  var rowsS = [85, 90, beSLo, 100, beSHi, 110, 115].map(function (S) {
    return [px(S), f.money(K.bs.intrinsic('call', S, 100)), f.money(K.bs.intrinsic('put', S, 100)), pl(atExp(straddle, S))];
  });
  var res88 = K.round(atExp(straddle, 88), 2);                            // +515 $

  /* ---------- Krok 3: koupený strangle 95/105 ---------- */
  var lp95 = leg('put', 'long', 95), lc105 = leg('call', 'long', 105);    // 1,33 a 1,66 $
  var strangle = [lp95, lc105];
  var tG = K.round(lp95.premium + lc105.premium, 2);                      // 2,99 $
  var beGLo = K.round(95 - tG, 2), beGHi = K.round(105 + tG, 2);          // 92,01 a 107,99 $
  var pInG = 1 - below(95) - above(105);                                  // ≈ 44 %
  var pOutG = below(beGLo) + above(beGHi);                                // ≈ 35 %
  function cmpCell(legs, cost, bes) {
    var a110 = atExp(legs, 110), a120 = atExp(legs, 120);
    return '<p>Cena: ' + usd(cost * 100) + '<br>Body zvratu: ' + f.num(bes[0]) + ' a ' + px(bes[1]) + '</p>' +
      '<p>XYZ na 110 $: ' + pl(a110) + ' (' + ret(a110 / (cost * 100)) + ')<br>XYZ na 120 $: ' + pl(a120) + ' (' + ret(a120 / (cost * 100)) + ')</p>';
  }

  /* ---------- Krok 4: prodaný straddle a strangle ---------- */
  var sStraddle = [leg('call', 'short', 100), leg('put', 'short', 100)];
  var sStrangle = [leg('put', 'short', 95), leg('call', 'short', 105)];
  var rowsShort = [80, 90, 95, 100, 105, 110, 120].map(function (S) {
    return [px(S), pl(atExp(sStraddle, S)), pl(atExp(sStrangle, S))];
  });
  var pWinG = 1 - pOutG;                                                  // ≈ 65 %
  var gap = 125, lossGapG = -atExp(sStrangle, gap);                       // 1 701 $

  /* ---------- Krok 5: iron condor 90/95/105/110 ---------- */
  var lp90 = leg('put', 'long', 90), sp95 = leg('put', 'short', 95), sc105 = leg('call', 'short', 105), lc110 = leg('call', 'long', 110);
  var ic = [lp90, sp95, sc105, lc110];
  var aIC = P.analyze(ic, mopts);
  var crIC = K.round(aIC.netPremium / 100, 2);                            // 1,93 $
  var maxLossIC = -aIC.maxLoss;                                           // 307 $
  var beICLo = K.round(95 - crIC, 2), beICHi = K.round(105 + crIC, 2);    // 93,07 a 106,93 $
  var wings = K.round(lp90.premium + lc110.premium, 2);                   // 1,06 $
  var pMaxIC = 1 - below(95) - above(105);                                // ≈ 44 %
  var pWinIC = 1 - below(beICLo) - above(beICHi);                         // ≈ 58 %
  var pLossIC = below(90) + above(110);                                   // ≈ 24 %
  var res108 = K.round(atExp(ic, 108), 2);                                // −107 $
  function prem(l) { return (l.side === 'short' ? '+' : K.MINUS) + f.money(l.premium * (l.qty || 1)); }

  /* ---------- Krok 6: motýlek 95/100/105 z callů ---------- */
  var lc95 = leg('call', 'long', 95), sc100x2 = leg('call', 'short', 100, { qty: 2 }), lc105b = leg('call', 'long', 105);
  var fly = [lc95, sc100x2, lc105b];
  var aF = P.analyze(fly, mopts);
  var dF = K.round(-aF.netPremium / 100, 2);                              // 1,13 $
  var maxF = aF.maxProfit;                                                // 387 $
  var beFLo = K.round(95 + dF, 2), beFHi = K.round(105 - dF, 2);          // 96,13 a 103,87 $
  var pWinF = above(beFLo) - above(beFHi);                                // ≈ 35 %
  var fly20 = P.pnl(fly, 100, { iv: IV, r: R, days: 30, daysElapsed: 20 });   // ≈ 72 $

  /* ---------- Krok 7: kalendářní spread ---------- */
  function cal(strike) {
    return [leg('call', 'short', strike, { days: 30, legDays: 30 }), leg('call', 'long', strike, { days: 60, legDays: 60 })];
  }
  var cal100 = cal(100), cal105 = cal(105);
  var aCal = P.analyze(cal100, mopts), aCal105 = P.analyze(cal105, mopts);
  var dCal = K.round(-aCal.netPremium / 100, 2);                          // 1,58 $
  var long30 = K.round(K.bs.price({ type: 'call', S: S0, K: 100, T: 30 / 365, sigma: IV, r: R }), 2);   // 3,59 $
  var maxCal = aCal.maxProfit;                                            // ≈ 201 $
  var beCal = aCal.breakevens.map(function (b) { return K.round(b, 2); });   // 95,23 a 105,90 $
  var g30 = gC, g60 = K.bs.greeksDays('call', S0, 100, 60, IV, R);
  function calIv(iv2) { return atExp([cal100[0], Object.assign({}, cal100[1], { iv: iv2 })], 100); }
  var cal35 = calIv(0.35), cal25 = calIv(0.25);                           // ≈ 258 a 144 $
  var dCal105 = K.round(-aCal105.netPremium / 100, 2);                    // 1,43 $
  var maxCal105 = aCal105.maxProfit;                                      // ≈ 234 $

  K.addModule(nb({
    id: 'strategie',
    order: 9,
    part: 'C',
    title: 'Neutrální a volatilitní strategie',
    subtitle: 'Když nesázíš na směr, ale na velikost pohybu',
    minutes: 25,
    intro: '<p>Dosud jsi sázel hlavně na směr. S opcemi ale můžeš vydělat, i když směr netušíš – stačí mít názor na to, jak velký pohyb přijde. Ceny opcí v této lekci spočítal model pro XYZ za 100 $, IV 30 %, sazbu 4 % a expiraci za 30 dní.</p>',
    goals: [
      'Zorientuješ se v mapě strategií podle názoru na cenu a na volatilitu',
      'Spočítáš body zvratu straddlu a stranglu a zjistíš, jak velký pohyb potřebují',
      'Pochopíš, proč je prodaný straddle a strangle tak riskantní',
      'Sestavíš iron condor a motýlka a spočítáš jejich max. zisk i ztrátu',
      'Zjistíš, na čem vydělává kalendářní spread',
      'Vybereš strategii podle jednoduchého kontrolního seznamu'
    ],
    steps: [
      /* ---------- 1 ---------- */
      {
        title: 'Mapa strategií',
        blocks: [
          { type: 'text', html: '<p>Každá opční strategie odpovídá na dvě otázky. První: <strong>kam se podle tebe cena pohne?</strong> Nahoru, dolů, nikam – nebo hodně, ale nevíš kterým směrem. Druhá: <strong>jsou opce teď levné, nebo drahé?</strong> To ti napoví <span class="term" data-term="iv">implikovaná volatilita (IV)</span> a její IV rank z lekce o volatilitě.</p>' +
            '<p>Když jsou opce levné a čekáš, že IV poroste, dává smysl spíš je kupovat. Když jsou drahé a čekáš, že IV klesne, spíš je prodávat. Tabulka ukazuje, které strategie se ke kterému názoru hodí.</p>' },
          { type: 'table', caption: 'Mapa strategií: názor na cenu a na volatilitu', stack: true,
            head: ['Cena podle tebe…', 'Opce levné, IV nízká', 'Opce drahé, IV vysoká'],
            rows: [
              ['poroste', 'koupený call, bull call spread', 'prodaný put, bull put spread'],
              ['klesne', 'koupený put, bear put spread', 'bear call spread'],
              ['zůstane v pásmu', 'kalendářní spread', 'iron condor, motýlek, prodaný strangle'],
              ['se hodně pohne, nevíš kam', 'koupený straddle, koupený strangle', 'pohyb už je v ceně opcí – opatrně']
            ],
            note: 'Hrubé vodítko, ne pravidlo. Horní dva řádky znáš z lekcí 2, 3, 7 a 8, tahle lekce patří těm dolním.' },
          { type: 'text', html: '<p>Strategie ve spodních řádcích nesázejí na směr, ale na <strong>velikost pohybu</strong>. Když koupíš call i put zároveň, vyděláš na velkém pohybu, ať půjde kamkoli. Když je prodáš, vyděláš na klidu.</p>' +
            '<p>Kupující přitom potřebuje, aby skutečný pohyb byl větší, než kolik trh započítal do ceny opcí. Prodávající sází na opak. Proto se těmto strategiím říká obchodování volatility.</p>' },
          { type: 'callout', variant: 'key', html: '<p>Kdo opce kupuje, potřebuje pohyb a čas mu škodí: má zápornou <span class="term" data-term="theta">thétu</span> a kladnou <span class="term" data-term="vega">vegu</span>. Kdo opce prodává, potřebuje klid a čas mu pomáhá: théta je kladná, vega záporná.</p>' }
        ]
      },
      /* ---------- 2 ---------- */
      {
        title: 'Koupený straddle',
        blocks: [
          { type: 'text', html: '<p>Představ si, že XYZ čeká rozhodnutí, které akcii pošle výrazně nahoru, nebo výrazně dolů – třeba verdikt v důležitém patentovém sporu. Kterým směrem, netušíš, ale klidný vývoj nečekáš. Na takovou situaci se hodí <span class="term" data-term="straddle">koupený straddle (long straddle)</span>: koupíš call i put se stejným strikem a stejnou expirací, obvykle na penězích.</p>' +
            '<p>Příklad: XYZ stojí 100 $. Koupíš call 100 za ' + f.money(lc100.premium) + ' a put 100 za ' + f.money(lp100.premium) + ', oba s expirací za 30 dní. Celkem zaplatíš ' + f.money(tS) + ' za akcii, tedy <strong>' + usd(tS * 100) + '</strong> za pozici (1 kontrakt callu a 1 kontrakt putu). Při expiraci má hodnotu nanejvýš jedna z opcí: nad 100 $ call, pod 100 $ put.</p>' },
          { type: 'formula', html: 'Body zvratu = strike ± celková prémie = 100 ± ' + f.money(tS),
            note: 'Dolní bod zvratu ' + f.money(beSLo) + ', horní ' + f.money(beSHi) + '. Celková prémie = call + put, za akcii.' },
          { type: 'text', html: '<ul><li><strong>Max. ztráta</strong> je ' + usd(tS * 100) + ', když XYZ skončí přesně na 100 $ a obě opce propadnou.</li>' +
            '<li><strong>Zisk</strong> roste s každým dolarem za <span class="term" data-term="break-even">bodem zvratu</span> – nahoru bez omezení, dolů až do (100 − ' + f.num(tS) + ') × 100 = ' + usd(downS) + ', kdyby XYZ spadla na nulu.</li></ul>' },
          { type: 'table', caption: 'Koupený straddle 100 za ' + f.money(tS) + ' při expiraci', head: ['XYZ', 'Call 100', 'Put 100', 'Zisk'], num: [0, 1, 2, 3], rows: rowsS,
            note: 'Hodnota opcí je za akcii, zisk za celou pozici (1 kontrakt callu a 1 kontrakt putu).' },
          { type: 'text', html: '<p>Kolik pohybu je „hodně“? Z lekce o volatilitě víš, že <span class="term" data-term="ocekavany-pohyb">očekávaný pohyb</span> XYZ na 30 dní je ±' + f.money(EM) + ' a že straddle stojí zhruba 0,8 × očekávaný pohyb. Kupující tedy platí právě za pohyb, se kterým trh počítá.</p>' +
            '<p>Když se XYZ pohne přesně o očekávaný pohyb, vydělá straddle jen ' + f.num(EM) + ' − ' + f.num(tS) + ' = ' + f.money(emGain) + ' na akcii, tedy ' + usd(emGain * 100) + '. Za body zvratu skončí XYZ podle modelu jen asi ve ' + f.pct(pOutS, 0) + ' případů.</p>' +
            '<p>Záleží i na tom, kdy pohyb přijde. Každý den bez pohybu stojí straddle podle modelu asi ' + usd(thetaS) + ', protože obě opce ztrácejí časovou hodnotu. Když ale XYZ vyskočí na 110 $ hned druhý den, opce ještě časovou hodnotu mají a pozice vydělává asi ' + usd(jump110) + ' – víc než ' + usd(atExp(straddle, 110)) + ', které by stejná cena vynesla při expiraci.</p>' },
          { type: 'widget', name: 'payoff', config: {
            title: 'Koupený straddle a strangle',
            presets: [
              { name: 'Straddle 100', legs: straddle },
              { name: 'Strangle 95/105', legs: strangle }
            ],
            spot: 100, range: [75, 125], iv: IV, r: R, days: 30, showT0: true, showStats: true },
            caption: 'Táhni prstem po grafu a najdi oba body zvratu. Čárkovaná křivka „dnes“ ukazuje podle modelu výsledek, kdyby se cena pohnula hned po nákupu. Pak přepni na strangle – o něm je další krok.' },
          { type: 'check', question: { type: 'num',
            q: 'XYZ při expiraci skončí na 88 $. Jaký je výsledek straddlu 100, za který jsi zaplatil ' + f.money(tS) + '? (v $ za celou pozici)',
            answer: res88, tol: 0.01, unit: '$',
            explain: 'Call propadne, put má hodnotu 100 − 88 = 12 $. Výsledek = (12 − ' + f.num(tS) + ') × 100 = ' + f.signedMoney(res88, 0) + '. Straddle vydělává i na poklesu, rozhoduje jen velikost pohybu.' } }
        ]
      },
      /* ---------- 3 ---------- */
      {
        title: 'Koupený strangle',
        blocks: [
          { type: 'text', html: '<p>Straddle je drahý, protože obě opce jsou na penězích. Levnější variantou je <span class="term" data-term="strangle">koupený strangle (long strangle)</span>: koupíš call i put mimo peníze, se stejnou expirací. Například put 95 za ' + f.money(lp95.premium) + ' a call 105 za ' + f.money(lc105.premium) + ', oba na 30 dní. Zaplatíš ' + f.money(tG) + ' za akcii, tedy <strong>' + usd(tG * 100) + '</strong> – méně než polovinu ceny straddlu.</p>' },
          { type: 'formula', html: 'Dolní bod zvratu = strike putu − celková prémie = 95 − ' + f.num(tG) + ' = ' + f.money(beGLo) + '<br>Horní bod zvratu = strike callu + celková prémie = 105 + ' + f.num(tG) + ' = ' + f.money(beGHi) },
          { type: 'text', html: '<p>Za nižší cenu platíš tím, že potřebuješ větší pohyb. Body zvratu leží dál od ceny akcie než u straddlu a mezi 95 a 105 $ propadnou obě opce, takže tam ztratíš všech ' + usd(tG * 100) + '. Podle modelu skončí XYZ v tomto pásmu asi ve ' + f.pct(pInG, 0) + ' případů a za body zvratu jen asi ve ' + f.pct(pOutG, 0) + '.</p>' },
          { type: 'compare', items: [
            { title: 'Straddle 100', html: cmpCell(straddle, tS, [beSLo, beSHi]) },
            { title: 'Strangle 95/105', html: cmpCell(strangle, tG, [beGLo, beGHi]) }
          ] },
          { type: 'text', html: '<p>Při velkém pohybu vydělá strangle v dolarech o něco méně, ale v procentech z vložené částky mnohem víc. Zato častěji propadne celý. Ani jedna varianta není lepší – vyměňuješ cenu za pravděpodobnost, stejně jako při volbě striku u jediné opce.</p>' },
          { type: 'callout', variant: 'warn', title: 'Drahé před událostí', html: '<p>Před očekávanou událostí, třeba výsledky hospodaření, je IV vysoká, a straddle i strangle jsou proto drahé. Po zveřejnění IV spadne a opce zlevní, i když se akcie pohne. V lekci o volatilitě tak straddle 100 přišel přes noc skoro o polovinu hodnoty, přestože akcie vzrostla o 3 %. Tomu se říká <span class="term" data-term="iv-crush">propad IV (IV crush)</span>.</p>' }
        ]
      },
      /* ---------- 4 ---------- */
      {
        title: 'Prodaný straddle a strangle',
        blocks: [
          { type: 'text', html: '<p>Každá strategie má zrcadlovou verzi. Když straddle nebo strangle <strong>prodáš</strong>, prémii dostaneš ty a vyděláš, když XYZ zůstane v klidu. Body zvratu se nemění, jen zisk a ztráta si vymění místa.</p>' +
            '<ul><li><strong>Prodaný straddle 100:</strong> dostaneš ' + usd(tS * 100) + '. Celou prémii si necháš jen při ceně přesně 100 $, v zisku jsi mezi ' + f.num(beSLo) + ' a ' + px(beSHi) + '.</li>' +
            '<li><strong>Prodaný strangle 95/105:</strong> dostaneš ' + usd(tG * 100) + ' a necháš si je kdekoli mezi 95 a 105 $. V zisku jsi mezi ' + f.num(beGLo) + ' a ' + px(beGHi) + '.</li></ul>' },
          { type: 'table', caption: 'Prodaný straddle 100 (+' + f.money(tS) + ') a prodaný strangle 95/105 (+' + f.money(tG) + ') při expiraci', head: ['XYZ při expiraci', 'Straddle', 'Strangle'], num: [0, 1, 2], rows: rowsShort },
          { type: 'text', html: '<p>Prodávající vyhrává často – podle modelu skončí prodaný strangle v zisku asi v ' + f.pct(pWinG, 0) + ' případů. Zisk je ale omezený prémií, kdežto ztráta ne. Když XYZ po nečekané zprávě otevře o 25 % výš, na ' + gap + ' $, ztratíš na stranglu (' + gap + ' − 105 − ' + f.num(tG) + ') × 100 = <strong>' + usd(lossGapG) + '</strong>, skoro šestkrát víc, než jsi za něj dostal.</p>' +
            '<p>Prodané straddly a strangly patří do rukou zkušených obchodníků s dostatkem kapitálu, kteří umějí riziko řídit a zajišťovat dalšími obchody. Spoléhají na to, co znáš z lekce o volatilitě: IV bývá v průměru o něco vyšší než volatilita, která pak skutečně nastane. Broker ti takové obchody obvykle povolí až na nejvyšší <span class="term" data-term="urovne-opravneni">úrovni oprávnění</span> a s maržovým účtem.</p>' },
          { type: 'callout', variant: 'warn', title: 'Neomezené riziko', html: '<p>Prodaný straddle i strangle obsahují <span class="term" data-term="nekryta-opce">nekrytý call</span>, a jejich ztráta je proto teoreticky neomezená. Výsledky hospodaření, převzetí firmy nebo propad trhu umí během jediné noci smazat zisky z mnoha měsíců. Pokud chceš sázet na klid s omezeným rizikem, přikup k prodanému stranglu jako pojistku levnější put a call ještě dál od ceny akcie. Vznikne iron condor z dalšího kroku.</p>' }
        ]
      },
      /* ---------- 5 ---------- */
      {
        title: 'Iron condor',
        blocks: [
          { type: 'text', html: '<p><span class="term" data-term="iron-condor">Iron condor</span> je prodaný strangle s pojistkou na obou stranách. K prodanému putu 95 a callu 105 přikoupíš levnější put 90 a call 110 se stejnou expirací. Těmto koupeným opcím se říká křídla. Ve skutečnosti tak skládáš dva <span class="term" data-term="kreditni-spread">kreditní spready</span> z lekce 8: bull put spread 95/90 a bear call spread 105/110.</p>' },
          { type: 'table', caption: 'Iron condor 90/95/105/110 (30 dní)', head: ['Noha', 'Za akcii'], num: [1], rows: [
            ['Koupený put 90', prem(lp90)],
            ['Prodaný put 95', prem(sp95)],
            ['Prodaný call 105', prem(sc105)],
            ['Koupený call 110', prem(lc110)],
            ['<strong>Čistý kredit</strong>', '<strong>+' + f.money(crIC) + '</strong>']
          ] },
          { type: 'formula', html: 'Max. zisk = kredit = ' + f.money(crIC) + ' → ' + usd(crIC * 100) + '<br>Max. ztráta = šířka křídla − kredit = 5 − ' + f.num(crIC) + ' = ' + f.money(5 - crIC) + ' → ' + usd(maxLossIC) + '<br>Body zvratu = 95 − ' + f.num(crIC) + ' = ' + f.money(beICLo) + ' a 105 + ' + f.num(crIC) + ' = ' + f.money(beICHi),
            note: '<span class="term" data-term="sirka-spreadu">Šířka</span> křídla = vzdálenost koupeného striku od prodaného: 95 − 90 = 110 − 105 = 5 $. Částka za pozici = částka za akcii × 100.' },
          { type: 'text', html: '<p>Proč se ztráta počítá jen z jedné strany? XYZ nemůže při expiraci skončit zároveň pod 95 a nad 105 $, takže prodělat můžeš vždy jen na jednom ze spreadů. Broker ti proto obvykle zablokuje jen tuto jednu maximální ztrátu, ne součet za obě strany.</p>' +
            '<p>Křídla stojí ' + f.num(lp90.premium) + ' + ' + f.num(lc110.premium) + ' = ' + f.money(wings) + ', a condor proto vynese ' + usd(crIC * 100) + ' místo ' + usd(tG * 100) + ' za prodaný strangle. Zato je ztráta omezená: při skoku XYZ na ' + gap + ' $ přijdeš o ' + usd(maxLossIC) + ', ne o ' + usd(lossGapG) + '.</p>' },
          { type: 'table', caption: 'Iron condor za ' + f.money(crIC) + ' při expiraci', head: ['XYZ při expiraci', 'Zisk za pozici'], num: [0, 1], rows: [
            ['90 $ a méně', pl(atExp(ic, 90))],
            [px(beICLo), pl(atExp(ic, beICLo))],
            ['95 až 105 $', pl(atExp(ic, 100))],
            [px(beICHi), pl(atExp(ic, beICHi))],
            ['110 $ a více', pl(atExp(ic, 110))]
          ] },
          { type: 'text', html: '<p>Mezi prodaným a koupeným strikem se výsledek mění o 100 $ na každý dolar ceny. Podle modelu skončí condor s plným ziskem asi ve ' + f.pct(pMaxIC, 0) + ' případů, aspoň s nějakým ziskem asi v ' + f.pct(pWinIC, 0) + ' a s plnou ztrátou asi ve ' + f.pct(pLossIC, 0) + '.</p>' +
            '<p>V praxi se condor často zavírá dřív, třeba při polovině max. zisku. Hlídá se hlavně ta prodaná noha, ke které se cena blíží.</p>' },
          { type: 'check', question: { type: 'num',
            q: 'XYZ při expiraci skončí na 108 $. Jaký je výsledek iron condoru 90/95/105/110, za který jsi dostal kredit ' + f.money(crIC) + '? (v $ za pozici, ztrátu zadej se znaménkem minus)',
            answer: res108, tol: 0.01, unit: '$',
            explain: 'Oba puty i koupený call 110 propadnou. Prodaný call 105 má hodnotu 108 − 105 = 3 $. Výsledek = (' + f.num(crIC) + ' − 3) × 100 = ' + f.signedMoney(res108, 0) + '. Ztráta je menší než maximální, protože cena skončila mezi striky 105 a 110.' } }
        ]
      },
      /* ---------- 6 ---------- */
      {
        title: 'Motýlek (butterfly)',
        blocks: [
          { type: 'text', html: '<p>Iron condor vydělá v širokém pásmu. Když máš přesnější tip – třeba že XYZ bude za měsíc zhruba tam, kde je dnes – nabízí se <span class="term" data-term="butterfly">motýlek (butterfly)</span>. Postavíš ho ze tří striků se stejnými odstupy: koupíš 1 call 95, prodáš 2 cally 100 a koupíš 1 call 105, vše se stejnou expirací.</p>' },
          { type: 'table', caption: 'Motýlek 95/100/105 z callů (30 dní)', head: ['Noha', 'Za akcii'], num: [1], rows: [
            ['Koupený call 95', prem(lc95)],
            ['2× prodaný call 100', prem(sc100x2)],
            ['Koupený call 105', prem(lc105b)],
            ['<strong>Čistý debet</strong>', '<strong>' + K.MINUS + f.money(dF) + '</strong>']
          ] },
          { type: 'text', html: '<p>Za celou pozici zaplatíš <strong>' + usd(dF * 100) + '</strong>. Při expiraci:</p>' +
            '<ul><li><strong>XYZ na 100 $:</strong> call 95 má hodnotu 5 $, ostatní cally propadnou. Zisk = (5 − ' + f.num(dF) + ') × 100 = <strong>' + usd(maxF) + '</strong>, víc než trojnásobek vložené částky.</li>' +
            '<li><strong>XYZ pod 95 $ nebo nad 105 $:</strong> ztratíš jen zaplacených ' + usd(dF * 100) + '.</li>' +
            '<li><strong>Body zvratu:</strong> 95 + ' + f.num(dF) + ' = ' + f.money(beFLo) + ' a 105 − ' + f.num(dF) + ' = ' + f.money(beFHi) + '.</li></ul>' },
          { type: 'formula', html: 'Max. zisk = šířka křídla − debet = (100 − 95) − ' + f.num(dF) + ' = ' + f.money(5 - dF) + ' → ' + usd(maxF),
            note: 'Max. ztráta = zaplacený debet = ' + usd(dF * 100) + '. Body zvratu = dolní strike + debet a horní strike − debet.' },
          { type: 'text', html: '<p>Háček je v pravděpodobnosti. Maximální zisk nastane jen při jediné ceně a do pásma mezi body zvratu se XYZ podle modelu trefí asi ve ' + f.pct(pWinF, 0) + ' případů. Motýlek je navíc trpělivá strategie: i když XYZ zůstane na 100 $, po 20 dnech vydělává jen asi ' + usd(fly20) + ' a zbytek přijde až v posledních dnech před expirací.</p>' +
            '<p>Stejného motýlka můžeš složit i z putů se stejnými striky a výplatní diagram vyjde stejně.</p>' },
          { type: 'widget', name: 'payoff', config: {
            title: 'Motýlek a iron condor',
            presets: [
              { name: 'Motýlek 95/100/105', legs: fly },
              { name: 'Iron condor 90/95/105/110', legs: ic }
            ],
            spot: 100, range: [80, 120], iv: IV, r: R, days: 30, showT0: true, showStats: true },
            caption: 'Porovnej obě neutrální strategie: motýlek je levný a úzký, condor široký s nižším maximem. Čárkovaná křivka „dnes“ ukazuje, že hned po otevření jsou obě pozice kolem nuly – zisk z klidu přichází až s časem.' }
        ]
      },
      /* ---------- 7 ---------- */
      {
        title: 'Kalendářní spread',
        blocks: [
          { type: 'text', html: '<p>Všechny dosavadní strategie měly jedinou expiraci. <span class="term" data-term="kalendarni-spread">Kalendářní spread (calendar spread)</span> kombinuje dvě: prodáš opci s bližší expirací a koupíš opci stejného typu se stejným strikem, ale se vzdálenější expirací. Příklad: prodáš call 100 na 30 dní za ' + f.money(cal100[0].premium) + ' a koupíš call 100 na 60 dní za ' + f.money(cal100[1].premium) + '. Zaplatíš ' + f.money(dCal) + ' za akcii, tedy <strong>' + usd(dCal * 100) + '</strong>.</p>' },
          { type: 'text', html: '<p>Kalendář vydělává hlavně na čase. Bližší opce ztrácí časovou hodnotu rychleji: théta třicetidenního callu je ' + f.num(g30.theta, 3) + ' $ denně, šedesátidenního jen ' + f.num(g60.theta, 3) + ' $. Když XYZ za 30 dní stojí pořád na 100 $, prodaný call propadne a celá prémie ' + f.money(cal100[0].premium) + ' zůstane tobě. Koupený call má do expirace ještě 30 dní, podle modelu má hodnotu ' + f.money(long30) + ' a ztratil tedy jen ' + f.money(cal100[1].premium - long30) + '.</p>' +
            '<p>Dohromady vyděláš ' + f.num(cal100[0].premium) + ' − ' + f.num(cal100[1].premium - long30) + ' = ' + f.money(cal100[0].premium - (cal100[1].premium - long30)) + ' na akcii, tedy asi <strong>' + usd(maxCal) + '</strong>. Když se ale XYZ do první expirace pohne daleko, mají obě opce skoro stejnou hodnotu – skoro nulovou, nebo skoro jen vnitřní – a přijdeš o většinu ze ' + usd(dCal * 100) + '. Víc než zaplacený debet ztratit nemůžeš. Výplatní diagram proto připomíná stan s vrcholem u striku: podle modelu je kalendář 100 v zisku, když XYZ při první expiraci skončí zhruba mezi ' + f.num(beCal[0]) + ' a ' + px(beCal[1]) + '.</p>' },
          { type: 'text', html: '<p>Kalendář má i druhý zdroj zisku – volatilitu. Delší opce je na ni citlivější (vega ' + f.num(g60.vega) + ' proti ' + f.num(g30.vega) + ' u kratší), takže pozici <strong>pomáhá růst IV</strong> a škodí její pokles. Kdyby IV do první expirace vzrostla z 30 na 35 %, vydělal bys při 100 $ asi ' + usd(cal35) + ', kdyby klesla na 25 %, jen asi ' + usd(cal25) + '. Hodnota delší opce v diagramu je tedy jen odhad modelu, skutečnou cenu určí trh.</p>' },
          { type: 'widget', name: 'payoff', config: {
            title: 'Kalendářní spread',
            presets: [
              { name: 'Kalendář 100', legs: cal100 },
              { name: 'Kalendář 105', legs: cal105 }
            ],
            spot: 100, range: [80, 120], iv: IV, r: R, days: 30, showStats: true },
            caption: 'Graf ukazuje výsledek při první expiraci, za 30 dní. Táhni prstem a najdi vrchol stanu. Pak přepni na kalendář se strikem 105 a sleduj, jak se vrchol posune ke 105 $.' },
          { type: 'text', html: '<p>Strike kalendáře volíš podle toho, kde čekáš cenu při první expiraci. Kalendář 105 stojí ' + usd(dCal105 * 100) + ' a nejvíc vydělá, asi ' + usd(maxCal105) + ', když XYZ za 30 dní vystoupá ke 105 $. Je to tedy mírně býčí sázka.</p>' },
          { type: 'callout', variant: 'tip', title: 'Zavři včas', html: '<p>Kalendář se obvykle uzavírá celý ještě před první expirací. Kdybys ho držel přes první expiraci a prodaný call skončil v penězích, dojde k <span class="term" data-term="prideleni">přidělení</span> a na účtu ti vznikne krátká pozice ve 100 akciích (lekce 7).</p>' }
        ]
      },
      /* ---------- 8 ---------- */
      {
        title: 'Jak vybrat strategii',
        blocks: [
          { type: 'text', html: '<p>Strategií je hodně a lákavá jména svádějí k tomu, abys je zkoušel jen proto, že existují. Postupuj obráceně: nejdřív si ujasni názor a limity a teprve potom hledej strategii, která jim odpovídá.</p>' },
          { type: 'steps', items: [
            '<strong>Směr.</strong> Čekáš růst, pokles, klid, nebo velký pohyb neznámým směrem?',
            '<strong>Volatilita.</strong> Je IV vysoká, nebo nízká oproti poslednímu roku (<span class="term" data-term="iv-rank">IV rank</span>)? Nečeká akcii zpráva, po které IV spadne?',
            '<strong>Čas.</strong> Do kdy se má tvůj názor naplnit? Expirace mu musí dát dost času. Kupujícímu ale každý den ukrojí kus časové hodnoty, prodávajícímu ho naopak přidá.',
            '<strong>Maximální ztráta.</strong> Kolik můžeš ztratit, když se spleteš? Dej přednost strategiím s omezeným rizikem.',
            '<strong>Likvidita.</strong> Obchoduje se s opcemi čile? Je rozdíl mezi cenou, za kterou opci koupíš, a cenou, za kterou ji prodáš, malý? Tomu rozdílu se říká <span class="term" data-term="spread-bid-ask">rozpětí bid–ask</span> a platíš ho u každé nohy – u iron condoru tedy čtyřikrát. Podrobně ho probereš v lekci 10.'
          ] },
          { type: 'table', caption: 'Strategie této lekce (XYZ 100 $, 30 dní, částky za pozici)', stack: true,
            head: ['Strategie', 'Vydělá, když cena…', 'Max. zisk', 'Max. ztráta'],
            rows: [
              ['Koupený straddle 100', 'se hodně pohne', 'neomezený', usd(tS * 100)],
              ['Koupený strangle 95/105', 'se pohne ještě víc', 'neomezený', usd(tG * 100)],
              ['Prodaný straddle 100', 'zůstane u 100 $', usd(tS * 100), 'neomezená'],
              ['Prodaný strangle 95/105', 'zůstane mezi 95 a 105 $', usd(tG * 100), 'neomezená'],
              ['Iron condor 90/95/105/110', 'zůstane mezi 95 a 105 $', usd(crIC * 100), usd(maxLossIC)],
              ['Motýlek 95/100/105', 'skončí u 100 $', usd(maxF), usd(dF * 100)],
              ['Kalendář 100 (30/60 dní)', 'zůstane u 100 $ a IV roste', 'asi ' + usd(maxCal), usd(dCal * 100)]
            ],
            note: 'Kalendář: zisk při první expiraci podle modelu s IV 30 %.' },
          { type: 'text', html: '<p>Všimni si, že žádná strategie není zadarmo. Co jedna získá na pravděpodobnosti, ztratí na velikosti zisku, a co ušetří na ceně, zaplatí potřebou většího pohybu. Výplatní diagramy strategií z kurzu najdeš v <strong>Laboratoři</strong>, kde si je můžeš upravovat a skládat vlastní.</p>' },
          { type: 'check', question: { type: 'single',
            q: 'Čekáš, že XYZ do expirace zůstane mezi 95 a 105 $. IV je vysoká a neomezené riziko podstoupit nechceš. Která strategie tvému názoru odpovídá nejlépe?',
            options: ['Iron condor 90/95/105/110', 'Koupený strangle 95/105', 'Prodaný strangle 95/105', 'Bull call spread 100/110'],
            answer: 0,
            explain: 'Iron condor vydělá, když cena zůstane mezi prodanými striky, těží z vysoké IV a ztrátu mu omezují křídla. Prodaný strangle sází na totéž, ale s neomezeným rizikem; koupený strangle potřebuje velký pohyb a bull call spread růst.' } },
          { type: 'callout', variant: 'key', html: '<p>Strategii vybírej podle tří věcí: názoru na směr, názoru na volatilitu a ztráty, kterou uneseš. Když nemáš jasný názor ani na směr, ani na volatilitu, nejlepší strategie je neobchodovat.</p>' }
        ]
      }
    ],
    summary: [
      'Strategii vybíráš podle názoru na směr a na volatilitu. Kupující opcí potřebuje pohyb a čas mu škodí, prodávající potřebuje klid a čas mu pomáhá.',
      'Koupený straddle (call + put se stejným strikem) vydělá na velkém pohybu kterýmkoli směrem; <strong>body zvratu = strike ± celková prémie</strong>. Strangle z opcí mimo peníze je levnější, ale potřebuje větší pohyb.',
      'Prodaný straddle a strangle vydělávají na klidu a vyhrávají často, mají ale teoreticky neomezené riziko.',
      'Iron condor = bull put spread + bear call spread. <strong>Max. zisk = kredit, max. ztráta = šířka křídla − kredit</strong>; prodělat můžeš jen na jedné straně.',
      'Motýlek je levný a nejvíc vydělá při ceně přesně na středním striku: max. zisk = šířka křídla − debet, max. ztráta = debet.',
      'Kalendářní spread vydělává na rychlejším rozpadu bližší opce a na růstu IV; nejlépe dopadne, když cena zůstane u striku.',
      'Žádná strategie není zadarmo: vyšší pravděpodobnost zisku zaplatíš menším ziskem nebo větším rizikem a nižší cenu potřebou většího pohybu.'
    ],
    quiz: {
      pool: [
        { id: 'q1', type: 'gen', gen: function (rnd, K) {
          var nbsp = ' ';
          var k = rnd.step(50, 150, 5), c = rnd.step(2, 6, 0.05), p = K.round(c - rnd.step(0, 0.6, 0.05), 2);
          var t = K.round(c + p, 2), lower = rnd.int(0, 1) === 0;
          var lo = K.round(k - t, 2), hi = K.round(k + t, 2);
          return { type: 'num',
            q: 'Koupíš straddle: call i put se strikem ' + K.fmt.short(k) + nbsp + '$ a stejnou expirací, call za ' + K.fmt.money(c) + ' a put za ' + K.fmt.money(p) + '. Kde je ' + (lower ? 'dolní' : 'horní') + ' bod zvratu při expiraci? (v $ za akcii)',
            answer: lower ? lo : hi, tol: 0.01, unit: '$',
            explain: 'Celková prémie = ' + K.fmt.num(c) + ' + ' + K.fmt.num(p) + ' = ' + K.fmt.money(t) + '. Body zvratu = strike ± celková prémie: dolní ' + K.fmt.short(k) + ' − ' + K.fmt.num(t) + ' = ' + K.fmt.money(lo) + ', horní ' + K.fmt.short(k) + ' + ' + K.fmt.num(t) + ' = ' + K.fmt.money(hi) + '. Nezapomeň sečíst obě prémie.' };
        } },
        { id: 'q2', type: 'gen', gen: function (rnd, K) {
          var nbsp = ' ';
          var kp = rnd.step(40, 140, 5), kc = kp + rnd.pick([5, 10, 15, 20]);
          var pp = rnd.step(0.5, 3, 0.05), pc = rnd.step(0.5, 3, 0.05);
          var t = K.round(pp + pc, 2), lower = rnd.int(0, 1) === 0;
          var lo = K.round(kp - t, 2), hi = K.round(kc + t, 2);
          return { type: 'num',
            q: 'Koupíš strangle: put se strikem ' + K.fmt.short(kp) + nbsp + '$ za ' + K.fmt.money(pp) + ' a call se strikem ' + K.fmt.short(kc) + nbsp + '$ za ' + K.fmt.money(pc) + ', oba se stejnou expirací. Kde je ' + (lower ? 'dolní' : 'horní') + ' bod zvratu při expiraci? (v $ za akcii)',
            answer: lower ? lo : hi, tol: 0.01, unit: '$',
            explain: 'Celková prémie = ' + K.fmt.num(pp) + ' + ' + K.fmt.num(pc) + ' = ' + K.fmt.money(t) + '. Dolní bod zvratu = strike putu − celková prémie = ' + K.fmt.short(kp) + ' − ' + K.fmt.num(t) + ' = ' + K.fmt.money(lo) + '; horní = strike callu + celková prémie = ' + K.fmt.short(kc) + ' + ' + K.fmt.num(t) + ' = ' + K.fmt.money(hi) + '.' };
        } },
        { id: 'q3', type: 'gen', gen: function (rnd, K) {
          var nbsp = ' ';
          var s = rnd.step(60, 200, 10);
          var w = s < 100 ? rnd.pick([2.5, 5]) : rnd.pick([5, 10]);
          var g = Math.max(5, Math.round(s * 0.07 / 5) * 5);   // prodané striky asi 5–8 % od ceny akcie
          var kp1 = s - g, kc1 = s + g, kp2 = kp1 - w, kc2 = kc1 + w;
          var cr = rnd.step(K.round(w * 0.2, 2), K.round(w * 0.4, 2), 0.05);   // kredit 20–40 % šířky
          var mode = rnd.int(0, 2);
          var loss = K.round((w - cr) * 100, 2), lo = K.round(kp1 - cr, 2), hi = K.round(kc1 + cr, 2);
          var ask = mode === 0 ? 'Jaká je maximální možná ztráta? (v $ za pozici, jako kladné číslo)'
            : (mode === 1 ? 'Kde je dolní bod zvratu při expiraci? (v $ za akcii)' : 'Kde je horní bod zvratu při expiraci? (v $ za akcii)');
          return { type: 'num',
            q: 'Akcie stojí ' + K.fmt.short(s) + nbsp + '$. Otevřeš iron condor: koupený put ' + K.fmt.short(kp2) + ', prodaný put ' + K.fmt.short(kp1) + ', prodaný call ' + K.fmt.short(kc1) + ' a koupený call ' + K.fmt.short(kc2) + ', vše se stejnou expirací, za čistý kredit ' + K.fmt.money(cr) + '. ' + ask,
            answer: mode === 0 ? loss : (mode === 1 ? lo : hi), tol: 0.01, unit: '$',
            explain: 'Šířka křídla = ' + K.fmt.short(kp1) + ' − ' + K.fmt.short(kp2) + ' = ' + K.fmt.money(w) + '. Max. ztráta = (šířka − kredit) × 100 = (' + K.fmt.num(w) + ' − ' + K.fmt.num(cr) + ') × 100 = ' + K.fmt.money(loss, 0) + '. Body zvratu = prodaný put − kredit = ' + K.fmt.money(lo) + ' a prodaný call + kredit = ' + K.fmt.money(hi) + '.' };
        } },
        { id: 'q4', type: 'gen', gen: function (rnd, K) {
          var nbsp = ' ';
          var w = rnd.pick([2.5, 5, 10]), k1 = rnd.step(40, 150, 5), k2 = k1 + w, k3 = k1 + 2 * w;
          var d = w === 2.5 ? rnd.step(0.3, 0.9, 0.05) : (w === 5 ? rnd.step(0.6, 1.8, 0.05) : rnd.step(1.2, 3.6, 0.05));
          var mode = rnd.int(0, 2);
          var mp = K.round((w - d) * 100, 2), lo = K.round(k1 + d, 2), hi = K.round(k3 - d, 2);
          var ask = mode === 0 ? 'Jaký je maximální možný zisk při expiraci? (v $ za pozici)'
            : (mode === 1 ? 'Kde je dolní bod zvratu při expiraci? (v $ za akcii)' : 'Kde je horní bod zvratu při expiraci? (v $ za akcii)');
          return { type: 'num',
            q: 'Otevřeš motýlka z callů: koupíš 1 call se strikem ' + K.fmt.short(k1) + nbsp + '$, prodáš 2 cally se strikem ' + K.fmt.short(k2) + nbsp + '$ a koupíš 1 call se strikem ' + K.fmt.short(k3) + nbsp + '$, vše se stejnou expirací. Zaplatíš čistý debet ' + K.fmt.money(d) + '. ' + ask,
            answer: mode === 0 ? mp : (mode === 1 ? lo : hi), tol: 0.01, unit: '$',
            explain: 'Max. zisk nastane při ceně přesně ' + K.fmt.short(k2) + nbsp + '$: call ' + K.fmt.short(k1) + ' má hodnotu ' + K.fmt.money(w) + ' a ostatní cally propadnou. Max. zisk = (šířka − debet) × 100 = (' + K.fmt.num(w) + ' − ' + K.fmt.num(d) + ') × 100 = ' + K.fmt.money(mp, 0) + '. Body zvratu = ' + K.fmt.short(k1) + ' + ' + K.fmt.num(d) + ' = ' + K.fmt.money(lo) + ' a ' + K.fmt.short(k3) + ' − ' + K.fmt.num(d) + ' = ' + K.fmt.money(hi) + '.' };
        } },
        { id: 'q5', type: 'gen', gen: function (rnd, K) {
          var nbsp = ' ';
          var k = rnd.step(50, 150, 5), c = rnd.step(2, 6, 0.05), p = K.round(c - rnd.step(0, 0.6, 0.05), 2);
          var t = K.round(c + p, 2), s = k + rnd.step(-15, 15, 1);
          var val = Math.abs(s - k), res = K.round((val - t) * 100, 2);
          var ex;
          if (val === 0) {
            ex = 'Akcie skončila přesně na striku, obě opce propadnou a ztratíš celou prémii: ' + K.fmt.num(t) + ' × 100 = ' + K.fmt.signedMoney(res, 0) + '. To je maximální ztráta straddlu.';
          } else {
            ex = 'Hodnotu má jen ' + (s > k ? 'call: ' + K.fmt.short(s) + ' − ' + K.fmt.short(k) : 'put: ' + K.fmt.short(k) + ' − ' + K.fmt.short(s)) + ' = ' + K.fmt.money(val) + '. Výsledek = (hodnota − celková prémie) × 100 = (' + K.fmt.num(val) + ' − ' + K.fmt.num(t) + ') × 100 = ' + K.fmt.signedMoney(res, 0) + '.' +
              (res > 0 ? ' Pohyb překonal zaplacenou prémii.' : (res === 0 ? ' Akcie skončila přesně v bodě zvratu.' : ' Pohyb byl menší než zaplacená prémie.'));
          }
          return { type: 'num',
            q: 'Koupil jsi straddle se strikem ' + K.fmt.short(k) + nbsp + '$: call za ' + K.fmt.money(c) + ' a put za ' + K.fmt.money(p) + '. Při expiraci stojí akcie ' + K.fmt.short(s) + nbsp + '$. Jaký je výsledek celé pozice (1 kontrakt callu a 1 putu)? (v $, ztrátu zadej se znaménkem minus)',
            answer: res, tol: 0.01, unit: '$', explain: ex };
        } },
        { id: 'q6', type: 'single',
          q: 'Čekáš, že se akcie XYZ brzy výrazně pohne, ale netušíš kterým směrem. Opce jsou podle IV spíš levné. Která strategie tomu odpovídá?',
          options: ['Koupený straddle: call i put se stejným strikem', 'Prodaný straddle: prodaný call i put se stejným strikem', 'Iron condor s prodanými striky kolem současné ceny', 'Bull call spread se striky nad současnou cenou'],
          answer: 0,
          explain: 'Koupený straddle vydělá na velkém pohybu kterýmkoli směrem a nízká IV znamená, že ho koupíš levněji. Prodaný straddle a iron condor naopak sázejí na klid, bull call spread na růst.' },
        { id: 'q7', type: 'single',
          q: 'Jaká je maximální možná ztráta prodaného straddlu?',
          options: ['Teoreticky neomezená', 'Přijatá prémie', 'Strike minus přijatá prémie', 'Dvojnásobek přijaté prémie'],
          answer: 0,
          explain: 'Prodaný straddle obsahuje nekrytý call, takže při růstu akcie roste ztráta bez omezení. Přijatá prémie je naopak maximální zisk – to je častá záměna.' },
        { id: 'q8', type: 'single',
          q: 'Na čem hlavně vydělává kalendářní spread (prodaná opce s bližší a koupená se vzdálenější expirací, stejný strike)?',
          options: ['Na rychlejším rozpadu časové hodnoty bližší opce, pomáhá i růst IV', 'Na velkém pohybu akcie kterýmkoli směrem do první expirace', 'Na poklesu IV, protože kratší opce má vyšší vegu', 'Na tom, že prodaná opce je vždy dražší než ta koupená'],
          answer: 0,
          explain: 'Prodaná bližší opce ztrácí časovou hodnotu rychleji než koupená vzdálenější. Vyšší vegu má delší, koupená opce, takže pozici pomáhá růst IV a škodí její pokles. Velký pohyb akcie kalendáři také škodí.' },
        { id: 'q9', type: 'single',
          q: 'Při jaké ceně akcie má koupený motýlek z callů 95/100/105 při expiraci maximální zisk?',
          options: ['Přesně 100 $, na středním striku', 'Kdekoli mezi 95 a 105 $ stejně', 'Pod 95 $ nebo nad 105 $', 'Na obou bodech zvratu'],
          answer: 0,
          explain: 'Při ceně 100 $ má hodnotu jen koupený call 95 (5 $) a prodané cally propadnou. Čím dál od 100 $, tím menší zisk, a pod 95 nebo nad 105 $ ztratíš zaplacený debet. Stejný zisk v celém pásmu má iron condor, ne motýlek.' },
        { id: 'q10', type: 'tf',
          q: 'Iron condor může při expiraci prodělat na obou stranách zároveň – na putech i na callech.',
          answer: false,
          explain: 'Akcie nemůže skončit zároveň pod prodaným putem a nad prodaným callem. Prodělat tak můžeš jen na jedné straně, a proto je max. ztráta šířka křídla minus kredit.' },
        { id: 'q11', type: 'tf',
          q: 'Strangle je levnější než straddle se stejnou expirací, ale k zisku potřebuje větší pohyb.',
          answer: true,
          explain: 'Strangle kupuje opce mimo peníze, a proto je levnější – v lekci ' + usd(tG * 100) + ' proti ' + usd(tS * 100) + '. Jeho body zvratu ale leží dál od ceny akcie: ' + f.num(beGLo) + ' a ' + px(beGHi) + ' proti ' + f.num(beSLo) + ' a ' + px(beSHi) + '.' },
        { id: 'q12', type: 'single',
          q: 'Ze kterých dvou vertikálních spreadů se skládá iron condor, za který dostaneš kredit?',
          options: ['Z bull put spreadu a bear call spreadu', 'Z bull call spreadu a bear put spreadu', 'Z bull call spreadu a bull put spreadu', 'Z bear call spreadu a bear put spreadu'],
          answer: 0,
          explain: 'Iron condor = prodaný put spread pod cenou akcie (bull put) a prodaný call spread nad ní (bear call). Oba jsou kreditní, proto za condor peníze dostaneš. Bull call a bear put spread jsou naopak debetní – za ně bys platil.' },
        { id: 'q13', type: 'multi',
          q: 'Vyber všechny strategie, u kterých je maximální možná ztráta omezená a známá předem.',
          options: ['Koupený straddle', 'Iron condor', 'Koupený motýlek', 'Prodaný strangle', 'Prodaný straddle', 'Koupený strangle'],
          answers: [0, 1, 2, 5],
          explain: 'Koupený straddle i strangle riskují zaplacenou prémii, motýlek zaplacený debet a iron condor šířku křídla minus kredit. Prodaný straddle i strangle obsahují nekrytý call, a jejich ztráta je proto teoreticky neomezená.' },
        { id: 'q14', type: 'single',
          q: 'Den před výsledky hospodaření koupíš ATM straddle. Druhý den se akcie pohne o méně, než kolik straddle stál, a IV prudce klesne. Jak obchod nejspíš dopadne?',
          options: ['Ztrátou: pohyb nepokryl prémii a pokles IV opce zlevnil', 'Ziskem: straddle vydělává na pohybu kterýmkoli směrem', 'Přesně na nule: zisk callu vyrovná ztrátu putu', 'Ziskem: pokles IV koupené opce zdražuje'],
          answer: 0,
          explain: 'Po výsledcích IV spadne (IV crush) a obě opce ztratí většinu časové hodnoty. Zbude hlavně vnitřní hodnota, a ta je menší než zaplacená prémie, protože se akcie pohnula o méně, než straddle stál. Kupující proto potřebuje pohyb větší, než trh čekal.' }
      ]
    }
  }));
})();
