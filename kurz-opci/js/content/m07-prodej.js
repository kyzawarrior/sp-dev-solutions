/*
 * Lekce 7 — Prodej opcí (prodej).
 * Všechny prémie odpovídají K.bs (XYZ 100 $, IV 30 %, r 4 %, bez dividend, T = dny / 365),
 * takže sedí s widgety: put 95 = 1,33 $, put 90 = 0,40 $, call 105 = 1,66 $, call 110 = 0,66 $ (30 dní).
 * Modelové ceny v dalších scénářích (jiná cena XYZ nebo jiný počet dní) se počítají níže.
 */
(function () {
  'use strict';
  var K = window.Kurz;
  var P = K.payoff;
  var f = K.fmt;
  var NB = '\u00a0';
  var S0 = 100, IV = 0.30, R = 0.04;

  /* Pevné mezery v číslech („9 367 $“, „17 %“), aby se na úzkém displeji nerozdělila na dva řádky. */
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
  /* Modelová cena za akcii zaokrouhlená na centy (s = cena XYZ, výchozí 100 $). */
  function bs(type, strike, days, s) {
    return K.round(K.bs.price({ type: type, S: s == null ? S0 : s, K: strike, T: days / 365, sigma: IV, r: R }), 2);
  }
  /* Pravděpodobnost podle modelu, že XYZ za `days` dní skončí nad cenou x. */
  function above(x, days) { return K.bs.probITM({ type: 'call', S: S0, K: x, T: days / 365, sigma: IV, r: R }); }
  /* Cena akcie: 80 $, 93,67 $ */
  function px(S) { return f.num(S, S % 1 ? 2 : 0) + NB + '$'; }
  /* Zisk/ztráta za kontrakt se znaménkem a barvou */
  function pl(x) {
    var v = K.round(x, 0);
    if (v === 0) return f.money(0, 0);
    return '<span class="' + (v > 0 ? 'profit' : 'loss') + '">' + f.signedMoney(v, 0) + '</span>';
  }
  function usd(x) { return f.money(x, 0); }
  /* 1 kontrakt, 2–4 kontrakty, 5+ kontraktů */
  function kontrakty(n) { return n === 1 ? 'kontrakt' : (n <= 4 ? 'kontrakty' : 'kontraktů'); }

  var o30 = { S: S0, iv: IV, days: 30, r: R };
  var stock = { kind: 'stock', side: 'long', price: S0, qty: 100 };

  /* Krok 1: put 90 z obou stran */
  var sp90 = P.bsLeg('put', 'short', 90, o30);                       // 0,40 $
  var p90 = sp90.premium;
  var be90 = K.round(90 - p90, 2);                                     // 89,60 $
  var winSeller = above(be90, 30);                                     // ≈ 90 %
  var loss80 = K.round((90 - 80 - p90) * 100, 2);                      // 960 $
  var trades80 = Math.floor(loss80 / (p90 * 100));                     // 24

  /* Krok 2: prodaný put 95 */
  var sp95 = P.bsLeg('put', 'short', 95, o30);                       // 1,33 $
  var p95 = sp95.premium;
  var a95 = P.analyze([sp95]);
  var be95 = K.round(a95.breakevens[0], 2);                            // 93,67 $
  var maxLoss95 = -a95.maxLoss;                                        // 9 367 $
  var pop95 = above(be95, 30);                                         // ≈ 78 %
  var rowsSP = [80, 85, 90, be95, 95, 100, 110].map(function (S) {
    return [px(S), f.money(K.bs.intrinsic('put', S, 95)), pl(P.pnlAtExpiry([sp95], S))];
  });
  var res88 = K.round(P.pnlAtExpiry([sp95], 88), 2);                   // −567 $

  /* Krok 3: nekrytý call 105 */
  var sc105 = P.bsLeg('call', 'short', 105, o30);                    // 1,66 $
  var c105 = sc105.premium;
  var be105 = K.round(105 + c105, 2);                                  // 106,66 $
  var rowsNC = [100, be105, 110, 120, 130, 150].map(function (S) {
    return [px(S), f.money(K.bs.intrinsic('call', S, 105)), pl(P.pnlAtExpiry([sc105], S))];
  });
  var gap = 130, lossGap = -P.pnlAtExpiry([sc105], gap);               // 2 334 $
  var gapMult = Math.floor(lossGap / (c105 * 100));                    // 14

  /* Krok 4: krytý call 105 */
  var cc105 = [stock, sc105];
  var aCC = P.analyze(cc105);
  var maxCC = aCC.maxProfit;                                           // 666 $
  var beCC = K.round(aCC.breakevens[0], 2);                            // 98,34 $
  var rowsCC = [80, 90, beCC, 100, 105, 110, 120].map(function (S) {
    return [px(S), pl((S - S0) * 100), pl(P.pnlAtExpiry(cc105, S))];
  });
  var missed120 = K.round((120 - S0) * 100 - P.pnlAtExpiry(cc105, 120), 2);   // 1 334 $
  var retCC = c105 / S0, annCC = retCC * 365 / 30;                     // 1,66 % → ≈ 20 %
  var c100 = bs('call', 100, 30);                                      // 3,59 $
  var sc110 = P.bsLeg('call', 'short', 110, o30);                    // 0,66 $
  var maxCC110 = P.analyze([stock, sc110]).maxProfit;                  // 1 066 $
  var dC105 = K.bs.greeksDays('call', S0, 105, 30, IV, R).delta;       // 0,31

  /* Krok 5: hotovostí krytý put 95 */
  var coll95 = 95 * 100;                                               // 9 500 $
  var retCSP = p95 / 95, annCSP = retCSP * 365 / 30;                   // 1,40 % → ≈ 17 %
  var p100 = bs('put', 100, 30), p90b = bs('put', 90, 30);             // 3,26 $ a 0,40 $
  var rowsLimit = [
    ['XYZ pod 95 $ vůbec neklesne a skončí na 110 $', usd(0) + ' (akcie nekoupíš)', pl(p95 * 100)],
    ['XYZ skončí na 90 $', pl((90 - 95) * 100) + ' (koupíš za 95 $)', pl(P.pnlAtExpiry([sp95], 90)) + ' (koupíš efektivně za ' + f.money(be95) + ')'],
    ['XYZ krátce klesne na 94 $, pak vystoupá na 110 $', pl((110 - 95) * 100), pl(p95 * 100)]
  ];

  /* Krok 6: kolo */
  var wheelS1 = 92, wheelCall = bs('call', 95, 30, wheelS1);          // call 95 při XYZ 92 $: 2,04 $
  var wheelPrem = K.round((p95 + wheelCall) * 100, 2);                 // 337 $
  var wheelBad = K.round((82 - 95) * 100 + wheelPrem, 2);              // −963 $
  var callAt82 = bs('call', 95, 30, 82);                               // 0,15 $

  /* Krok 7: předčasné uplatnění před ex-dividendovým dnem (call 100, XYZ 110 $, 10 dní, model bez dividend) */
  var tvExdiv = K.round(K.bs.price({ type: 'call', S: 110, K: 100, T: 10 / 365, sigma: IV, r: R }) - 10, 2);   // 0,16 $
  var divi = 0.5;

  /* Krok 8: marže nekrytého putu 95 (typický minimální požadavek) */
  var marginPut = K.round(p95 * 100 + 0.2 * S0 * 100 - (S0 - 95) * 100, 2);  // 1 633 $
  var marginMin = K.round(p95 * 100 + 0.1 * 95 * 100, 2);                    // 1 083 $
  var nNaked = Math.floor(coll95 / marginPut);                                // 5
  var loss80csp = -P.pnlAtExpiry([sp95], 80);                                 // 1 367 $

  /* Krok 9: uzavření a rolování */
  var btc = bs('put', 95, 15);                                         // put 95 po 15 dnech (XYZ 100 $): 0,63 $
  var btcGain = K.round((p95 - btc) * 100, 2);                         // 70 $
  var rollOld = bs('put', 95, 5, 93), rollOut = bs('put', 95, 35, 93), rollDown = bs('put', 90, 35, 93);   // 2,51 / 4,35 / 1,97 $
  var ccOld = bs('call', 105, 5, 108), ccNew = bs('call', 110, 35, 108);     // 3,49 / 3,29 $
  var ccRoll = K.round((ccOld - ccNew) * 100, 2);                       // 20 $

  K.addModule(nb({
    id: 'prodej',
    order: 7,
    part: 'C',
    title: 'Prodej opcí',
    subtitle: 'Prémie hned, povinnost až do expirace',
    minutes: 30,
    intro: '<p>Dosud jsi opce hlavně kupoval, teď se postavíš na druhou stranu obchodu: prémii dostaneš hned, ale přebíráš povinnost. Projdeš nejčastější prodejní strategie, jejich čísla i rizika, která se skrývají za drobnými pravidelnými zisky. Ceny opcí počítá model pro XYZ za 100 $, IV 30 % a sazbu 4 %.</p>',
    goals: [
      'Pochopíš, co znamená opci prodat: prémie hned, povinnost až do expirace',
      'Spočítáš bod zvratu a max. ztrátu prodaného putu a uvidíš riziko nekrytého callu',
      'Zvládneš krytý call a hotovostí krytý put a pochopíš, jak je spojuje kolo (wheel)',
      'Poznáš, kdy hrozí předčasné přidělení a co udělá s tvým účtem',
      'Zjistíš, jak fungují marže a úrovně oprávnění u brokera',
      'Naučíš se pozici uzavřít zpětným nákupem nebo přerolovat'
    ],
    steps: [
      /* ---------- 1 ---------- */
      {
        title: 'Druhá strana obchodu',
        blocks: [
          { type: 'text', html: '<p>V předchozích lekcích jsi stál většinou na straně kupujícího: zaplatil jsi prémii a čekal, až se cena pohne. Na druhé straně každého obchodu ale stojí prodávající, kterému se říká také <span class="term" data-term="vypisovatel">vypisovatel (writer)</span>. Prémii dostane hned při prodeji a výměnou přebírá povinnost: když mu opci přidělí, musí akcie za strike prodat (call), nebo koupit (put).</p>' +
            '<p>Prodávající vydělává, když opce ztrácí hodnotu. Nejlépe dopadne, když opce propadne bezcenná – pak si nechá celou prémii, víc vydělat nemůže: <strong>max. zisk = přijatá prémie</strong>. Pracuje pro něj čas, protože opce každý den přichází o kus časové hodnoty. Prodaná opce má proto kladnou <span class="term" data-term="theta">thétu</span>.</p>' },
          { type: 'text', html: '<p>Podívej se na stejný obchod z obou stran. XYZ stojí 100 $ a put 90 s expirací za 30 dní se prodává za ' + f.money(p90) + '.</p>' },
          { type: 'table', caption: 'Put 90 za ' + f.money(p90) + ' s expirací za 30 dní, částky za kontrakt',
            head: ['Put 90', 'Kupující', 'Prodávající'],
            rows: [
              ['Prémie', 'zaplatí ' + usd(p90 * 100), 'dostane ' + usd(p90 * 100)],
              ['Max. zisk', usd(be90 * 100) + ' (XYZ na nule)', usd(p90 * 100)],
              ['Max. ztráta', usd(p90 * 100), usd(be90 * 100) + ' (XYZ na nule)'],
              ['Šance na zisk podle modelu', 'asi ' + f.pct(1 - winSeller, 0), 'asi ' + f.pct(winSeller, 0)]
            ] },
          { type: 'text', html: '<p>Prodávající tedy vyhrává často, ale málo. Když XYZ skončí na 90 $ nebo výš, nechá si ' + usd(p90 * 100) + '. Když ale akcie třeba po špatných výsledcích spadne na 80 $, ztratí (90 − 80 − ' + f.num(p90) + ') × 100 = <strong>' + usd(loss80) + '</strong> – tolik, kolik vydělal na ' + trades80 + ' úspěšných obchodech dohromady.</p>' },
          { type: 'callout', variant: 'warn', title: 'Drobné před parním válcem', html: '<p>Obchodníci tomu říkají „sbírání drobných před parním válcem“. Malé zisky přicházejí pravidelně a dodávají pocit jistoty. Ztráta pak přijde najednou – a často ve chvíli, kdy padá celý trh a prodělávají všechny prodané puty současně.</p>' },
          { type: 'text', html: '<p>Kdo je tedy ve výhodě? Při férové ceně ani jeden: podle modelu vychází očekávaný výsledek obou stran zhruba na nulu, liší se jen to, jak jsou zisky a ztráty rozložené. Z lekce o volatilitě víš, že implikovaná volatilita bývá v průměru o něco vyšší než ta, která pak skutečně nastane. Prodávající tak za nesení rizika dostávají malou odměnu – pokud ovšem ustojí i vzácné velké ztráty.</p>' },
          { type: 'callout', variant: 'key', html: '<p>Prodávající opce dostane prémii hned. <strong>Max. zisk = prémie</strong>, ztráta může být mnohonásobně větší. Vysokou úspěšnost vyvažují velké ztráty v nepříznivých případech.</p>' }
        ]
      },
      /* ---------- 2 ---------- */
      {
        title: 'Prodaný put (short put)',
        blocks: [
          { type: 'text', html: '<p>Začneme nejjednodušší prodejní pozicí. Prodáš put XYZ se strikem 95 $ a expirací za 30 dní a dostaneš za něj ' + f.money(p95) + ' za akcii, tedy <strong>' + usd(p95 * 100) + ' za kontrakt</strong>. Tím ses zavázal, že pokud ti put přidělí, koupíš 100 akcií XYZ za 95 $ – bez ohledu na to, kolik budou v tu chvíli na trhu stát.</p>' +
            '<p>Prodaný put je sázka, že XYZ při expiraci <strong>nebude pod strikem</strong>. Může vyrůst, stát na místě, nebo i trochu klesnout. Když bude při expiraci na 95 $ nebo výš, put propadne bez hodnoty a prémie zůstane tobě. Proto puty prodávají ti, kdo čekají stagnaci nebo růst, a také ti, kdo by akcie rádi koupili levněji (k tomu se dostaneme v pátém kroku).</p>' },
          { type: 'formula', html: 'Zisk při expiraci = prémie − max(K − S; 0)', note: 'K = strike, S = cena XYZ při expiraci, vše za akcii. Za kontrakt výsledek vynásob 100.' },
          { type: 'text', html: '<p>Z toho plynou tři čísla, která musíš znát u každého prodaného putu:</p>' +
            '<ul><li><strong>Max. zisk</strong> = prémie = ' + usd(p95 * 100) + ', když XYZ skončí na 95 $ nebo výš.</li>' +
            '<li><span class="term" data-term="break-even">Bod zvratu</span> = strike − prémie = 95 − ' + f.num(p95) + ' = <strong>' + f.money(be95) + '</strong>.</li>' +
            '<li><strong>Max. ztráta</strong> = (strike − prémie) × 100 = <strong>' + usd(maxLoss95) + '</strong>, kdyby XYZ spadla na nulu.</li></ul>' },
          { type: 'table', caption: 'Prodaný put 95 za ' + f.money(p95) + ' při expiraci: hodnota putu za akcii, výsledek za kontrakt', head: ['Cena XYZ', 'Hodnota putu', 'Výsledek'], num: [0, 1, 2], rows: rowsSP },
          { type: 'widget', name: 'expiry', config: { type: 'put', side: 'short', strike: 95, premium: p95, price: 100, min: 70, max: 120, step: 0.1, qty: 1, lock: ['type', 'side'], showChart: true },
            caption: 'Posouvej cenu XYZ při expiraci. Sleduj, kdy ti put přidělí, kde leží bod zvratu a jak rychle pod ním roste ztráta. Pak zkus jiný strike nebo prémii.' },
          { type: 'text', html: '<p>Podle modelu skončí XYZ za 30 dní nad bodem zvratu asi v ' + f.pct(pop95, 0) + ' případů. Zbytek ale zahrnuje i propady, ve kterých jediná ztráta smaže zisky z mnoha měsíců. A pozor: k <span class="term" data-term="prideleni">přidělení (assignment)</span> nemusí dojít jen při expiraci – americkou opci ti mohou přidělit kdykoli předtím. Kdy se to stává, uvidíš v sedmém kroku.</p>' },
          { type: 'check', question: { type: 'num',
            q: 'XYZ při expiraci stojí 88 $. Jaký je výsledek prodaného putu 95, za který jsi dostal ' + f.money(p95) + '? (v $ za kontrakt, ztrátu zadej se znaménkem minus)',
            answer: res88, tol: 0.01, unit: '$',
            explain: 'Put má hodnotu 95 − 88 = 7 $ na akcii. Výsledek = (' + f.num(p95) + ' − 7) × 100 = ' + f.signedMoney(res88, 0) + '. Přidělení dopadne stejně: koupíš za 95 $ akcie, které mají cenu 88 $, a prémie ti ztrátu sníží jen o ' + usd(p95 * 100) + '.' } }
        ]
      },
      /* ---------- 3 ---------- */
      {
        title: 'Nekrytý call',
        blocks: [
          { type: 'text', html: '<p>Teď prodaný call. Když ho prodáš a akcie XYZ přitom nevlastníš, je to <span class="term" data-term="nekryta-opce">nekrytý call (naked call)</span>. Zavazuje tě na požádání dodat 100 akcií za strike. Když ti ho přidělí, prodáš za strike akcie, které nemáš: na účtu ti vznikne krátká pozice ve 100 akciích a uzavřít ji můžeš jen nákupem za aktuální tržní cenu.</p>' +
            '<p>Příklad: prodáš call 105 (30 dní) za ' + f.money(c105) + ' a za kontrakt dostaneš ' + usd(c105 * 100) + '. Když XYZ zůstane pod 105 $, prémie je tvoje. Bod zvratu je 105 + ' + f.num(c105) + ' = ' + f.money(be105) + ' a nad ním ztrácíš 100 $ za každý dolar růstu. Cena akcie žádný strop nemá, a tak ho nemá ani tvoje ztráta: <strong>riziko nekrytého callu je teoreticky neomezené</strong>.</p>' },
          { type: 'table', caption: 'Nekrytý call 105 za ' + f.money(c105) + ' při expiraci: hodnota callu za akcii, výsledek za kontrakt', head: ['Cena XYZ', 'Hodnota callu', 'Výsledek'], num: [0, 1, 2], rows: rowsNC },
          { type: 'callout', variant: 'example', title: 'Skok přes noc', html: '<p>Večer po zavření burzy, kdy XYZ stojí 100 $, oznámí větší konkurent, že XYZ převezme za ' + gap + ' $ za akcii. Ráno se XYZ začne obchodovat rovnou za ' + gap + ' $. Tvoje ztráta je v tu chvíli nejméně (' + gap + ' − 105 − ' + f.num(c105) + ') × 100 = <strong>' + usd(lossGap) + '</strong>, přes ' + gapMult + 'krát víc, než jsi inkasoval. Nepomohl by ti ani stop-loss příkaz (automatický pokyn pozici uzavřít, jakmile cena dosáhne zvolené hranice): XYZ přeskočila všechno mezi 100 a ' + gap + ' $, takže by se vyplnil až po skoku.</p>' },
          { type: 'text', html: '<p>Ještě nebezpečnější je takzvaný short squeeze. Když akcie, na jejíž pokles sází hodně lidí, začne prudce růst, prodávající nakrátko musí kupovat zpět, aby zastavili ztráty – a tím ji ženou ještě výš. Ceny silně shortovaných akcií se tak během několika dní dokázaly i znásobit.</p>' +
            '<p>Proto brokeři nekrytý call povolují jen zkušeným klientům s <span class="term" data-term="margin">maržovým účtem</span>, obvykle až na nejvyšší <span class="term" data-term="urovne-opravneni">úrovni oprávnění</span> (víc v osmém kroku). Chtějí po tobě zajištění, které s růstem akcie roste, a když na něj nemáš, pozici ti sami uzavřou – obvykle v tu nejhorší chvíli.</p>' },
          { type: 'widget', name: 'payoff', config: {
            title: 'Prodaný call 105: nekrytý, nebo krytý',
            presets: [
              { name: 'Nekrytý call 105', legs: [sc105] },
              { name: 'Krytý call 105', legs: [stock, sc105] }
            ],
            spot: 100, range: [70, 150], showStats: true },
            caption: 'Táhni prstem po grafu doprava a sleduj, jak ztráta nekrytého callu roste. Pak přepni na krytý call: se 100 akciemi v zádech riziko nad strikem zmizí. O tom je další krok.' }
        ]
      },
      /* ---------- 4 ---------- */
      {
        title: 'Krytý call (covered call)',
        blocks: [
          { type: 'text', html: '<p><span class="term" data-term="covered-call">Krytý call (covered call)</span> je jedna z nejrozšířenějších prodejních strategií. Vlastníš 100 akcií XYZ a prodáš na ně jeden call. Když ti ho přidělí, dodáš akcie, které už máš – proto „krytý“. Brokeři ho povolují už na nejnižší úrovni oprávnění.</p>' +
            '<p>Příklad: akcie máš koupené za 100 $ a prodáš call 105 (30 dní) za ' + f.money(c105) + '. Hned dostaneš ' + usd(c105 * 100) + ' za kontrakt. Při expiraci pak nastane jedna ze dvou situací:</p>' +
            '<ul><li><strong>XYZ je pod 105 $.</strong> Call propadne, akcie i prémie ti zůstanou a můžeš prodat další call.</li>' +
            '<li><strong>XYZ je nad 105 $.</strong> Akcie ti odkoupí za 105 $. Vyděláš (105 − 100 + ' + f.num(c105) + ') × 100 = <strong>' + usd(maxCC) + '</strong> a víc to nebude, ať XYZ vyroste kamkoli.</li></ul>' },
          { type: 'table', caption: '100 akcií XYZ koupených za 100 $: samotné akcie vs. krytý call 105 za ' + f.money(c105) + ' při expiraci', head: ['Cena XYZ', 'Jen akcie', 'Krytý call'], num: [0, 1, 2], rows: rowsCC },
          { type: 'text', html: '<p>Tabulka ukazuje obě tváře strategie. Při poklesu tě prémie chrání jen o ' + f.money(c105) + ' na akcii: bod zvratu je ' + f.money(beCC) + ' a pod ním proděláváš skoro stejně jako se samotnými akciemi. Při růstu nad 105 $ ti naopak utíká zisk – při 120 $ vyděláš ' + usd(maxCC) + ' místo 2 000 $. Těch ' + usd(missed120) + ' je tvůj <strong>ušlý zisk</strong>.</p>' +
            '<p>Prémie ' + usd(c105 * 100) + ' je ' + f.pct(retCC, 2) + ' hodnoty akcií za 30 dní, což při opakování dělá zhruba ' + f.pct(annCC, 0) + ' ročně. Zaručený výnos to ale není: je to platba za to, že se vzdáváš růstu nad strike, a před poklesem akcií tě skoro nechrání.</p>' },
          { type: 'callout', variant: 'tip', title: 'Kdy krytý call dává smysl', html: '<p>Dává smysl, když čekáš, že akcie poroste jen mírně nebo zůstane na místě, a nevadí ti je prodat za strike. Bližší strike přinese víc prémie, ale nižší strop: call 100 by vynesl ' + f.money(c100) + ', akcie by ti ale odkoupili už za 100 $. Vzdálenější strike nechá víc prostoru pro růst za menší prémii (call 110 jen ' + f.money(sc110.premium) + '). Šanci, že ti akcie odkoupí, zhruba odhadneš z delty callu: call 105 má deltu ' + f.num(dC105) + '.</p>' },
          { type: 'check', question: { type: 'num',
            q: 'Vlastníš 100 akcií XYZ koupených za 100 $ a prodáš call 110 (30 dní) za ' + f.money(sc110.premium) + '. Kolik nejvýš vyděláš, když ti akcie při expiraci odkoupí? (v $ za kontrakt)',
            answer: maxCC110, tol: 0.01, unit: '$',
            explain: '(110 − 100 + ' + f.num(sc110.premium) + ') × 100 = ' + usd(maxCC110) + '. Vzdálenější strike dává méně prémie, ale nechá ti víc z růstu akcie: strop je o ' + usd(maxCC110 - maxCC) + ' výš než u callu 105.' } }
        ]
      },
      /* ---------- 5 ---------- */
      {
        title: 'Hotovostí krytý put (cash-secured put)',
        blocks: [
          { type: 'text', html: '<p>Prodaný put z druhého kroku má jeden háček: když ti ho přidělí, potřebuješ ' + usd(coll95) + ' na 100 akcií. <span class="term" data-term="csp">Hotovostí krytý put (cash-secured put)</span> to řeší jednoduše – celou částku strike × 100 máš na účtu stranou po celou dobu obchodu. Nemůže se ti tak stát, že na nákup akcií nebudeš mít peníze.</p>' +
            '<p>Můžeš ho brát jako <strong>limitní příkaz, za který ti někdo zaplatí</strong>. Řekněme, že bys XYZ rád koupil, ale 100 $ ti připadá moc.</p><p>Jedna možnost je zadat <span class="term" data-term="limitni-prikaz">limitní příkaz</span> na nákup za 95 $ a čekat. Druhá je prodat put 95 za ' + f.money(p95) + ': když XYZ při expiraci skončí pod 95 $, koupíš akcie za 95 $ – a protože už máš prémii, efektivně za <strong>' + f.money(be95) + '</strong>. Když ne, necháš si ' + usd(p95 * 100) + '.</p>' },
          { type: 'table', caption: 'Limitní příkaz na 95 $, nebo prodaný put 95? Výsledek při expiraci za 100 akcií', head: ['Co se stane', 'Limitní příkaz', 'Hotovostí krytý put'], rows: rowsLimit, stack: true },
          { type: 'text', html: '<p>Výnos počítáš z vázané hotovosti: ' + usd(p95 * 100) + ' z ' + usd(coll95) + ' je ' + f.pct(retCSP, 2) + ' za 30 dní, při opakování zhruba ' + f.pct(annCSP, 0) + ' ročně. Riziko je ale stejné jako u prodaného putu: když XYZ spadne na 80 $, koupíš za 95 $ akcie, které mají hodnotu 80 $, a i po odečtení prémie jsi ' + usd(loss80csp) + ' ve ztrátě. Proto se tahle strategie hodí jen na akcie, které bys opravdu chtěl vlastnit, a jen v počtu, na který máš hotovost.</p>' },
          { type: 'widget', name: 'income', config: { mode: 'csp', allowSwitch: false, S: 100, K: 95, premium: p95, days: 30, qty: 1 },
            caption: 'Zkus i jiné striky s modelovými prémiemi pro 30 dní: put 100 za ' + f.money(p100) + ' a put 90 za ' + f.money(p90b) + '. Sleduj, jak s vyšším výnosem roste i efektivní nákupní cena – a s ní šance, že akcie opravdu koupíš.' },
          { type: 'callout', variant: 'info', title: 'Příbuzné strategie', html: '<p>Porovnej výplatní diagram v kalkulačce s krytým callem z předchozích kroků: omezený zisk nahoře, velké riziko dole. Krytý call a prodaný put mají stejný tvar – a není to náhoda, plyne to z parity put–call z lekce 4.</p>' }
        ]
      },
      /* ---------- 6 ---------- */
      {
        title: 'Kolo (wheel)',
        blocks: [
          { type: 'text', html: '<p>Hotovostí krytý put a krytý call do sebe zapadají jako ozubená kola. Strategie, která je střídá stále dokola, se jmenuje <span class="term" data-term="wheel">kolo (wheel)</span>:</p>' },
          { type: 'steps', items: [
            '<p><strong>Prodáš hotovostí krytý put</strong>, třeba put 95 za ' + f.money(p95) + '. Když propadne, prémie je tvoje a prodáš další.</p>',
            '<p><strong>Když ti put přidělí</strong>, koupíš 100 akcií za strike. Efektivně je máš za strike − prémie.</p>',
            '<p><strong>Na akcie prodáváš kryté cally</strong>, obvykle se strikem na úrovni nákupní ceny nebo nad ní. Když call propadne, prodáš další.</p>',
            '<p><strong>Když ti akcie odkoupí</strong>, máš zase hotovost a kolo se točí od začátku.</p>'
          ] },
          { type: 'callout', variant: 'example', title: 'Kolo na číslech', html: '<p><strong>1. měsíc:</strong> XYZ stojí 100 $, prodáš put 95 za ' + f.money(p95) + ' (+' + usd(p95 * 100) + '). Při expiraci je XYZ na ' + wheelS1 + ' $, put ti přidělí a koupíš 100 akcií za ' + usd(coll95) + '.</p>' +
            '<p><strong>2. měsíc:</strong> prodáš call 95 za ' + f.money(wheelCall) + ' (+' + usd(wheelCall * 100) + '). Při expiraci je XYZ na 97 $ a akcie ti odkoupí za 95 $.</p>' +
            '<p>Akcie jsi koupil i prodal za 95 $, takže vyděláváš jen na prémiích: ' + f.num(p95 * 100, 0) + ' + ' + f.num(wheelCall * 100, 0) + ' = <strong>' + usd(wheelPrem) + '</strong> za dva měsíce, tedy ' + f.pct(wheelPrem / coll95, 1) + ' z vázaných ' + usd(coll95) + '.</p>' },
          { type: 'text', html: '<p>Teď stejný začátek, jen XYZ ve druhém měsíci dál padá a skončí na 82 $. Call propadne a ty držíš akcie v hodnotě 8 200 $, za které jsi dal ' + usd(coll95) + '. Ani po započtení obou prémií nejsi v plusu: ztráta je ' + usd(-wheelBad) + '. A dál to nebude snadné – call 95 teď vynese jen asi ' + f.money(callAt82) + ' a call se strikem pod tvou nákupní cenou by ti při odkoupení ztrátu zafixoval.</p>' },
          { type: 'compare', items: [
            { title: 'Co kolo nabízí', html: '<ul><li>Pravidelný příjem z prémií.</li><li>Disciplínu: kupuješ pod dnešní cenou a prodáváš nad nákupní cenou.</li><li>Dobré výsledky v trhu, který jde do strany nebo mírně roste.</li></ul>' },
            { title: 'Co kolo nezmění', html: '<ul><li>Neseš skoro celé riziko poklesu akcie.</li><li>Při silném růstu vyděláš méně než prostý držitel akcií.</li><li>Na jeden kontrakt potřebuješ hotovost na 100 akcií.</li><li>Každý obchod stojí poplatky a zisky se daní.</li></ul>' }
          ] },
          { type: 'callout', variant: 'key', html: '<p>Kolo není stroj na peníze. Je to držení akcií s prodanou opcí navrch: v klidném trhu vydělává, v padajícím prodělává skoro stejně jako akcie samotné.</p>' }
        ]
      },
      /* ---------- 7 ---------- */
      {
        title: 'Přidělení a předčasné uplatnění',
        blocks: [
          { type: 'text', html: '<p>Jak k přidělení vlastně dojde? Držitel opce dá svému brokerovi pokyn k uplatnění. Clearingová ústava <span class="term" data-term="occ">OCC</span> pak náhodně vybere některého brokera, jehož klienti mají stejnou opci prodanou, a ten povinnost přidělí konkrétnímu klientovi – náhodně, nebo podle pořadí, v jakém klienti pozice otevírali. Odmítnout to nemůžeš a obvykle se to dozvíš až ráno další obchodní den.</p>' +
            '<p>Opce na americké akcie jsou <span class="term" data-term="americka-opce">amerického typu</span>, takže je držitel může uplatnit kterýkoli obchodní den, ne jen při expiraci. Stává se to ale zřídka. Z lekce o callu víš, že předčasným uplatněním by držitel zahodil zbývající časovou hodnotu, a proto opci raději prodá. Předčasné přidělení hrozí hlavně ve dvou situacích:</p>' +
            '<ul><li><strong>Opce je hluboko v penězích a časové hodnoty jí zbývá jen pár centů</strong>, typicky pár dní před expirací. U putu se držiteli může vyplatit uplatnit dřív, aby za akcie dostal peníze hned a mohl je úročit.</li>' +
            '<li><strong>Prodaný call před <span class="term" data-term="ex-dividend">ex-dividendovým dnem</span>.</strong> Dividendu dostane jen ten, kdo akcie vlastní už před tímto dnem. Držitel callu hluboko v penězích ho proto poslední obchodní den před ním uplatní, pokud je dividenda vyšší než časová hodnota, o kterou tím přijde.</li></ul>' },
          { type: 'callout', variant: 'example', title: 'Dividenda proti časové hodnotě', html: '<p>XYZ stojí 110 $, zítra je ex-dividendový den a dividenda je ' + f.money(divi) + ' na akcii. Prodal jsi krytý call 100, který má do expirace 10 dní a časovou hodnotu už jen ' + f.money(tvExdiv) + '. Držitel callu uplatněním přijde o ' + f.money(tvExdiv) + ', ale získá dividendu ' + f.money(divi) + ', takže si polepší o ' + f.money(divi - tvExdiv) + ' na akcii.</p><p>Počítej s tím, že ti call přidělí: akcie prodáš za 100 $ a dividendu místo tebe dostane držitel callu. Dozvíš se to až ráno v ex-dividendový den.</p>' },
          { type: 'text', html: '<p>Co přidělení udělá s tvým účtem? U prodaného putu koupíš 100 akcií za strike a z účtu ti odejde strike × 100. U krytého callu ti odejdou akcie a přijde strike × 100 v hotovosti. U nekrytého callu ti vznikne krátká pozice ve 100 akciích – a když ji držíš přes ex-dividendový den, dividendu musíš zaplatit ty.</p>' +
            '<p>Přidělení samo novou ztrátu nevytváří, jen mění opci na akcie. Vezmi prodaný put 95 za ' + f.money(p95) + ' a XYZ za 88 $: koupíš za 95 $ akcie, které mají hodnotu 88 $, a s prémií jsi na ' + f.signedMoney(res88, 0) + ' – stejně, jako kdybys put za 7 $ koupil zpět.</p>' },
          { type: 'callout', variant: 'warn', title: 'Cena těsně u striku', html: '<p>Když XYZ v den expirace skončí těsně u striku tvé prodané opce, nevíš jistě, jestli ti ji přidělí. Držitelé se mohou rozhodnout ještě nějakou dobu po zavření burzy, třeba podle pohybu ceny v obchodování po skončení řádné seance. Tomu se říká <span class="term" data-term="pin-risk">riziko přišpendlení (pin risk)</span> a nejjednodušší obranou je prodanou opci blízko striku před expirací uzavřít. Víc v lekci 10.</p>' }
        ]
      },
      /* ---------- 8 ---------- */
      {
        title: 'Marže a úrovně oprávnění',
        blocks: [
          { type: 'text', html: '<p>Než ti broker dovolí s opcemi obchodovat, zeptá se na tvé zkušenosti, příjmy a majetek a podle toho ti schválí úroveň oprávnění. Čím vyšší úroveň, tím rizikovější strategie smíš používat. Počet úrovní i jejich obsah se u brokerů liší, typické rozdělení vypadá takto:</p>' },
          { type: 'table', caption: 'Typické úrovně oprávnění pro opce', head: ['Úroveň', 'Co obvykle zahrnuje'], rows: [
            ['1', 'kryté cally, často i hotovostí kryté puty'],
            ['2', 'nákup callů a putů'],
            ['3', 'spready (lekce 8)'],
            ['4', 'nekrytý prodej callů i putů']
          ], note: 'Pro spready a nekrytý prodej obvykle potřebuješ maržový účet.' },
          { type: 'text', html: '<p><span class="term" data-term="margin">Marže (margin)</span> je zajištění, které broker blokuje u pozic, kde můžeš ztratit víc, než jsi zaplatil. Kupující opce ji obvykle neřeší: prémii zaplatí předem a víc, než zaplatil, ztratit nemůže. U krytých pozic ručí akcie nebo hotovost. U nekrytých spočítá broker požadavek podle vzorce – a ten je mnohem nižší než skutečné riziko.</p>' },
          { type: 'reveal', label: 'Ukaž výpočet marže', html: '<p>Častý minimální požadavek u nekryté akciové opce: prémie + 20 % hodnoty 100 akcií − částka, o kterou je opce mimo peníze. Nejméně však prémie + 10 % (u putu ze strike × 100, u callu z hodnoty akcií). Brokeři často chtějí víc.</p>' +
            '<p>Nekrytý put 95 za ' + f.money(p95) + ' při ceně XYZ 100 $: ' + f.num(p95 * 100, 0) + ' + 2 000 − 500 = <strong>' + usd(marginPut) + '</strong>. Minimum by bylo ' + f.num(p95 * 100, 0) + ' + 950 = ' + usd(marginMin) + ', platí tedy vyšší částka.</p>' },
          { type: 'text', html: '<p>Hotovostí krytý put 95 tedy blokuje ' + usd(coll95) + ', nekrytý podle tohoto vzorce jen ' + usd(marginPut) + '. Z toho plyne pokušení: se stejnými ' + usd(coll95) + ' bys mohl prodat ne jeden, ale ' + nNaked + ' putů a inkasovat ' + nNaked + 'krát víc prémií. Jenže i riziko je ' + nNaked + 'krát větší.</p>' },
          { type: 'compare', items: [
            { title: '1 hotovostí krytý put', html: '<p>Prémie: ' + usd(p95 * 100) + '.</p><p>XYZ při expiraci na 80 $: <span class="loss">' + f.signedMoney(-loss80csp, 0) + '</span>, tedy ' + f.pct(loss80csp / coll95, 0) + ' účtu.</p>' },
            { title: nNaked + ' nekrytých putů', html: '<p>Prémie: ' + usd(p95 * 100 * nNaked) + '.</p><p>XYZ při expiraci na 80 $: <span class="loss">' + f.signedMoney(-loss80csp * nNaked, 0) + '</span>, tedy ' + f.pct(loss80csp * nNaked / coll95, 0) + ' účtu.</p>' }
          ] },
          { type: 'text', html: '<p>K expiraci se navíc ani nemusíš dostat. S poklesem XYZ požadavek na marži roste, a když na účtu nemáš dost, přijde <strong>výzva k doplnění marže (margin call)</strong>. Pokud peníze nedoplníš, broker pozice uzavře sám – za ceny uprostřed propadu, kdy jsou puty nejdražší.</p>' },
          { type: 'callout', variant: 'key', html: '<p>Marže je páka. Nekrytý prodej ti dovolí otevřít pozice, jejichž skutečné riziko mnohonásobně převyšuje peníze na účtu. Kryté pozice a spready s omezeným rizikem (lekce 8) tě před tímhle scénářem chrání.</p>' }
        ]
      },
      /* ---------- 9 ---------- */
      {
        title: 'Správa pozice: uzavření a rolování',
        blocks: [
          { type: 'text', html: '<p>Prodanou opci nemusíš držet až do expirace. Kdykoli ji můžeš koupit zpět – <span class="term" data-term="prikazy">nákup k uzavření (buy to close)</span> – a tím se povinnosti zbavit. Tvůj výsledek je rozdíl mezi prémií, kterou jsi dostal, a cenou zpětného nákupu.</p>' },
          { type: 'callout', variant: 'example', title: 'Zpětný nákup', html: '<p>Prodal jsi put 95 za ' + f.money(p95) + '. Po 15 dnech stojí XYZ pořád 100 $, ale put zlevnil na ' + f.money(btc) + ', protože ztratil část časové hodnoty. Když ho koupíš zpět, vyděláš (' + f.num(p95) + ' − ' + f.num(btc) + ') × 100 = <strong>' + usd(btcGain) + '</strong> – přes polovinu maximálního zisku za polovinu doby.</p>' },
          { type: 'text', html: '<p>Proč nečekat na zbytek? Zbývajících ' + usd(btc * 100) + ' bys musel vybojovat v dalších 15 dnech a celou tu dobu bys nesl plné riziko propadu: max. ztráta je pořád přes 9 000 $. Kdyby se navíc cena přiblížila ke striku, opce by v posledních dnech reagovala na každý pohyb čím dál prudčeji – <span class="term" data-term="gama">gama</span> opcí na penězích je těsně před expirací nejvyšší.</p><p>Mezi obchodníky se proto ujalo pravidlo <strong>uzavřít při 50 % maximálního zisku</strong>. Není to zákon, jen oblíbený kompromis mezi výnosem a rizikem.</p>' },
          { type: 'text', html: '<p><span class="term" data-term="roll">Rolování (roll)</span> znamená stávající opci uzavřít a zároveň otevřít podobnou s pozdější expirací (rolování „ven“), jiným strikem (nahoru, nebo dolů), případně obojím. Obvykle se zadává jako jeden kombinovaný příkaz a výsledkem je čistý kredit (dostaneš), nebo čistý debet (zaplatíš).</p>' +
            '<p>Příklad: pět dní před expirací spadla XYZ na 93 $ a tvůj put 95 stojí ' + f.money(rollOld) + '. Kdybys ho koupil zpět, ztratil bys (' + f.num(rollOld) + ' − ' + f.num(p95) + ') × 100 = ' + usd((rollOld - p95) * 100) + '. Místo toho můžeš:</p>' },
          { type: 'compare', items: [
            { title: 'Rolovat ven (put 95, 35 dní)', html: '<p>Koupíš zpět put 95 za ' + f.money(rollOld) + ' a prodáš put 95 s expirací za 35 dní za ' + f.money(rollOut) + '.</p><p>Čistý kredit: <span class="profit">' + f.signedMoney((rollOut - rollOld) * 100, 0) + '</span>. Povinnost koupit akcie za 95 $ ale trvá dalších 35 dní.</p>' },
            { title: 'Rolovat ven a dolů (put 90, 35 dní)', html: '<p>Koupíš zpět put 95 za ' + f.money(rollOld) + ' a prodáš put 90 s expirací za 35 dní za ' + f.money(rollDown) + '.</p><p>Čistý debet: <span class="loss">' + f.signedMoney((rollDown - rollOld) * 100, 0) + '</span>. Zaplatíš, ale riziko posuneš o 5 $ níž.</p>' }
          ] },
          { type: 'callout', variant: 'warn', title: 'Neroluj ztráty donekonečna', html: '<p>Rolování za kredit vypadá jako výhra, ale ztráta nezmizela – jen se přesunula do nové pozice s delší dobou rizika. Než přeroluješ, zeptej se: <em>Otevřel bych tuhle novou pozici i dnes, kdybych žádnou neměl?</em> Pokud ne, je lepší ztrátu uzavřít.</p>' },
          { type: 'check', question: { type: 'num',
            q: 'Máš krytý call 105, do expirace zbývá 5 dní a XYZ stojí 108 $. Call 105 koupíš zpět za ' + f.money(ccOld) + ' a prodáš call 110 s expirací za 35 dní za ' + f.money(ccNew) + '. Kolik za toto rolování nahoru a ven zaplatíš? (v $ za kontrakt, jako kladné číslo)',
            answer: ccRoll, tol: 0.01, unit: '$',
            explain: f.num(ccOld) + ' − ' + f.num(ccNew) + ' = ' + f.money(ccRoll / 100) + ' za akcii, tedy ' + usd(ccRoll) + ' za kontrakt (čistý debet). Za to se ti strop posune ze 105 na 110 $, takže při odkoupení dostaneš za akcie o 500 $ víc.' } }
        ]
      }
    ],
    summary: [
      'Prodávající dostane prémii hned a nese povinnost. <strong>Max. zisk = prémie</strong>, ztráta může být mnohonásobná – vyhrává často, ale málo.',
      'Prodaný put: bod zvratu = strike − prémie, max. ztráta = (strike − prémie) × 100. Nekrytý call má teoreticky neomezené riziko.',
      'Krytý call (akcie + prodaný call) přináší prémii za cenu stropu; před poklesem akcií chrání jen o výši prémie.',
      'Hotovostí krytý put drží stranou strike × 100; při přidělení koupíš akcie efektivně za strike − prémie. Kolo (wheel) oba postupy střídá, riziko akcie ale nese celé.',
      'Americkou opci ti mohou přidělit kdykoli – nejčastěji hluboko v penězích nebo u callu před ex-dividendovým dnem.',
      'Marže umožňuje páku, a tím i ztráty nad síly účtu. Úrovně oprávnění odpovídají riziku strategií.',
      'Pozici můžeš uzavřít zpětným nákupem (třeba při 50 % max. zisku) nebo přerolovat; rolování ztrátu neruší, jen ji odkládá.'
    ],
    quiz: {
      pool: [
        { id: 'q1', type: 'gen', gen: function (rnd, K) {
          var nbsp = '\u00a0';
          var k = rnd.step(40, 150, 5), p = rnd.step(0.8, 4, 0.05), s = k + rnd.step(-12, 8, 1);
          var val = Math.max(k - s, 0), res = K.round((p - val) * 100, 2);
          var ex;
          if (val === 0) {
            ex = 'Akcie skončila na striku nebo nad ním, put propadne bez hodnoty a celá prémie zůstává tobě: ' + K.fmt.num(p) + ' × 100 = ' + K.fmt.signedMoney(res, 0) + '.';
          } else {
            ex = 'Put má hodnotu ' + K.fmt.short(k) + ' − ' + K.fmt.short(s) + ' = ' + K.fmt.money(val) + ' na akcii. Výsledek = (prémie − hodnota putu) × 100 = (' + K.fmt.num(p) + ' − ' + K.fmt.num(val) + ') × 100 = ' + K.fmt.signedMoney(res, 0) + '.' +
              (res > 0 ? ' Prémie pokles ještě pokryla.' : (res === 0 ? ' Akcie skončila přesně v bodě zvratu.' : ' Pod bodem zvratu (strike − prémie) prodávající prodělává.'));
          }
          return { type: 'num',
            q: 'Prodal jsi 1 kontrakt putu se strikem ' + K.fmt.short(k) + nbsp + '$ za ' + K.fmt.money(p) + '. Při expiraci stojí akcie ' + K.fmt.short(s) + nbsp + '$. Jaký je tvůj výsledek? (v $ za kontrakt, ztrátu zadej se znaménkem minus)',
            answer: res, tol: 0.01, unit: '$', explain: ex };
        } },
        { id: 'q2', type: 'gen', gen: function (rnd, K) {
          var nbsp = '\u00a0';
          var k = rnd.step(20, 120, 5), p = rnd.step(0.5, 5, 0.05), n = rnd.int(1, 5);
          var word = n === 1 ? 'kontrakt' : (n <= 4 ? 'kontrakty' : 'kontraktů');
          var loss = K.round((k - p) * 100 * n, 2);
          return { type: 'num',
            q: 'Prodáš ' + n + ' ' + word + ' putu se strikem ' + K.fmt.short(k) + nbsp + '$ za ' + K.fmt.money(p) + '. Kolik můžeš nejvýš ztratit, kdyby akcie spadla na nulu? (v $ celkem, jako kladné číslo)',
            answer: loss, tol: 0.01, unit: '$',
            explain: 'Max. ztráta prodaného putu = (strike − prémie) × 100 × počet kontraktů = (' + K.fmt.short(k) + ' − ' + K.fmt.num(p) + ') × 100 × ' + n + ' = ' + K.fmt.money(loss, 0) + '. Prémie ztrátu jen mírně zmenší – riziko je mnohonásobně větší než inkasovaná částka.' };
        } },
        { id: 'q3', type: 'gen', gen: function (rnd, K) {
          var nbsp = '\u00a0';
          var cost = rnd.step(30, 120, 5), k = cost + rnd.step(0, 15, 2.5), p = rnd.step(0.4, 3, 0.05);
          var mp = K.round((k - cost + p) * 100, 2);
          return { type: 'num',
            q: 'Vlastníš 100 akcií koupených za ' + K.fmt.short(cost) + nbsp + '$ a prodáš na ně call se strikem ' + K.fmt.short(k) + nbsp + '$ za ' + K.fmt.money(p) + '. Kolik nejvýš vyděláš, když ti akcie při expiraci odkoupí? (v $ za kontrakt)',
            answer: mp, tol: 0.01, unit: '$',
            explain: 'Max. zisk krytého callu = (strike − nákupní cena + prémie) × 100 = (' + K.fmt.short(k) + ' − ' + K.fmt.short(cost) + ' + ' + K.fmt.num(p) + ') × 100 = ' + K.fmt.money(mp, 0) + '. Další růst akcie nad strike už nevyděláš, protože akcie prodáš za strike.' };
        } },
        { id: 'q4', type: 'gen', gen: function (rnd, K) {
          var nbsp = '\u00a0';
          var k = rnd.step(20, 100, 5), days = rnd.pick([30, 45, 60]);
          var ratio = rnd.step(0.6, 2.8, 0.2) / 100;
          var p = Math.max(0.05, K.round(Math.round(k * ratio / 0.05) * 0.05, 2));
          var ret = p / k, ann = K.round(ret * 365 / days * 100, 1);
          return { type: 'num',
            q: 'Prodáš hotovostí krytý put se strikem ' + K.fmt.short(k) + nbsp + '$ a expirací za ' + days + ' dní za ' + K.fmt.money(p) + '. Jaký je roční výnos z vázané hotovosti (zjednodušeně, × 365 / ' + days + ')? (v %, zaokrouhli na 1 desetinné místo)',
            answer: ann, tol: 0.1, unit: '%',
            explain: 'Vázaná hotovost je ' + K.fmt.short(k) + ' × 100 = ' + K.fmt.money(k * 100, 0) + ' a výnos za ' + days + ' dní = prémie / strike = ' + K.fmt.num(p) + ' / ' + K.fmt.short(k) + ' ≈ ' + K.fmt.pct(ret, 2) + '. Ročně = ' + K.fmt.num(p) + ' / ' + K.fmt.short(k) + ' × 365 / ' + days + ' ≈ ' + K.fmt.num(ann, 1) + nbsp + '%. Zaručený výnos to není – vyjde jen tehdy, když se obchody opakovaně daří.' };
        } },
        { id: 'q5', type: 'gen', gen: function (rnd, K) {
          var nbsp = '\u00a0';
          var typ = rnd.pick(['put', 'call']), k = rnd.step(30, 150, 5), variant = rnd.int(0, 1);
          var oldp, newp, k2;
          if (variant === 0) {          /* jen ven: stejný strike, víc času → obvykle kredit */
            oldp = rnd.step(0.5, 4, 0.05); newp = K.round(oldp + rnd.step(0.2, 1.5, 0.05), 2); k2 = k;
          } else {                      /* ven a dál od ceny: obvykle debet */
            oldp = rnd.step(1.5, 5, 0.05); newp = K.round(oldp - rnd.step(0.1, 1.2, 0.05), 2); k2 = typ === 'put' ? k - 5 : k + 5;
          }
          var net = K.round((newp - oldp) * 100, 2);
          var ex = 'Čistý výsledek = (nová prémie − cena zpětného nákupu) × 100 = (' + K.fmt.num(newp) + ' − ' + K.fmt.num(oldp) + ') × 100 = ' + K.fmt.signedMoney(net, 0) + '. ' +
            (net > 0 ? 'Je to čistý kredit, povinnost se ti ale prodlužuje o další měsíc.' : (net < 0 ? 'Je to čistý debet: platíš za to, že posouváš strike ve svůj prospěch' + (typ === 'put' ? ' (u prodaného putu níž).' : ' (u prodaného callu výš).') : 'Rolování vyjde nastejno.'));
          return { type: 'num',
            q: 'Prodaný ' + typ + ' se strikem ' + K.fmt.short(k) + nbsp + '$ koupíš zpět za ' + K.fmt.money(oldp) + ' a zároveň prodáš ' + typ + ' se strikem ' + K.fmt.short(k2) + nbsp + '$ a expirací o měsíc později za ' + K.fmt.money(newp) + '. Jaký je čistý výsledek rolování? (v $ za kontrakt; kredit kladně, debet se znaménkem minus)',
            answer: net, tol: 0.01, unit: '$', explain: ex };
        } },
        { id: 'q6', type: 'gen', gen: function (rnd, K) {
          var nbsp = '\u00a0';
          var k = rnd.step(40, 150, 5), p = rnd.step(0.8, 3.5, 0.05), s = k + rnd.step(2, 30, 1);
          var val = s - k, res = K.round((p - val) * 100, 2);
          var ex = 'Call má hodnotu ' + K.fmt.short(s) + ' − ' + K.fmt.short(k) + ' = ' + K.fmt.money(val) + ' na akcii. Výsledek = (' + K.fmt.num(p) + ' − ' + K.fmt.num(val) + ') × 100 = ' + K.fmt.signedMoney(res, 0) + '. ';
          var ratio = K.round(-res / (p * 100), 1);
          if (res < 0 && ratio > 1) ex += 'Ztráta je ' + K.fmt.short(ratio, 1) + 'krát větší než přijatá prémie a s dalším růstem akcie by rostla bez omezení.';
          else if (res < 0 && ratio === 1) ex += 'Ztráta už je zhruba stejně velká jako přijatá prémie a s dalším růstem akcie by rostla bez omezení.';
          else if (res < 0) ex += 'Ztráta je zatím menší než přijatá prémie, ale s dalším růstem akcie by rostla bez omezení.';
          else if (res > 0) ex += 'Akcie zůstala pod bodem zvratu (strike + prémie), takže ti ještě zbyl malý zisk.';
          else ex += 'Akcie skončila přesně v bodě zvratu (strike + prémie).';
          return { type: 'num',
            q: 'Prodal jsi nekrytý call se strikem ' + K.fmt.short(k) + nbsp + '$ za ' + K.fmt.money(p) + '. Akcie po nečekané zprávě vyskočí a při expiraci stojí ' + K.fmt.short(s) + nbsp + '$. Jaký je tvůj výsledek? (v $ za kontrakt, ztrátu zadej se znaménkem minus)',
            answer: res, tol: 0.01, unit: '$', explain: ex };
        } },
        { id: 'q7', type: 'single', q: 'Prodal jsi nekrytý call a máš k němu nastavený stop-loss příkaz. Proč tě nemusí ochránit před velkou ztrátou?',
          options: ['Po zprávě přes noc může cena otevřít mnohem výš a příkaz se vyplní až po skoku', 'Stop-loss příkazy se u prodaných opcí na amerických burzách nesmějí zadávat', 'Stop-loss se u opcí vyhodnocuje jen při expiraci, kdy už je na ochranu pozdě', 'Broker při prudkém růstu ceny všechny stop-loss příkazy automaticky zruší'],
          answer: 0,
          explain: 'Stop-loss se spustí až při dosažení zadané ceny a vyplní se za nejbližší dostupnou cenu. Když cena přes noc přeskočí ze 100 na 130 $, vyplní se až po skoku – a ztráta je mnohem větší, než sis nastavil.' },
        { id: 'q8', type: 'single', q: 'Vlastníš 100 akcií XYZ koupených za 100 $ a prodal jsi na ně call 105 za 1,66 $. Při expiraci stojí XYZ 120 $. Jak to dopadne?',
          options: ['Akcie ti odkoupí za 105 $ a celkem vyděláš 666 $', 'Akcie si necháš a celkem vyděláš 2 166 $', 'Akcie ti odkoupí za 120 $ a celkem vyděláš 2 166 $', 'Call propadne a vyděláš jen prémii 166 $'],
          answer: 0,
          explain: 'Call je v penězích, takže ti ho přidělí a akcie prodáš za strike: (105 − 100 + 1,66) × 100 = 666 $. Růst ze 105 na 120 $ ti utekl – to je cena za přijatou prémii.' },
        { id: 'q9', type: 'single', q: 'Ve které situaci ti nejspíš předčasně přidělí prodaný call?',
          options: ['Před ex-dividendovým dnem, je-li call hluboko v penězích a dividenda vyšší než časová hodnota', 'Měsíc před expirací, když je call na penězích a má ještě vysokou časovou hodnotu', 'Kdykoli, když call ztratí polovinu hodnoty, kterou měl v okamžiku tvého prodeje', 'Hned po prodeji, protože kupující callu obvykle chce akcie dostat co nejdřív'],
          answer: 0,
          explain: 'Držitel uplatněním zahodí zbývající časovou hodnotu, takže to udělá, jen když tím získá víc – typicky dividendu. Opci s vysokou časovou hodnotou se mu vyplatí spíš prodat než uplatnit.' },
        { id: 'q10', type: 'tf', q: 'Prodanou opci na americkou akcii ti mohou přidělit kterýkoli obchodní den před expirací, nejen při ní.',
          answer: true,
          explain: 'Opce na americké akcie jsou amerického typu, držitel je tedy může uplatnit kdykoli. Předčasné přidělení je ale vzácné, protože by držitel přišel o zbývající časovou hodnotu.' },
        { id: 'q11', type: 'single', q: 'Co je hlavní riziko hotovostí krytého putu?',
          options: ['Koupíš akcie, které pak dál padají, a ztráta mnohonásobně převýší prémii', 'Při růstu akcie ti vznikne neomezená ztráta jako u nekrytého callu', 'Broker ti může vázanou hotovost kdykoli bez náhrady zabavit', 'Při přidělení musíš akcie koupit za tržní cenu, a ne za strike'],
          answer: 0,
          explain: 'Při přidělení koupíš akcie za strike, i když stojí mnohem méně. Max. ztráta je (strike − prémie) × 100 a nastala by, kdyby akcie spadla na nulu. Při růstu akcie nic neztratíš, jen ti zůstane prémie.' },
        { id: 'q12', type: 'multi', q: 'Vyber všechna tvrzení, která platí pro strategii kolo (wheel).',
          options: ['Začíná prodejem hotovostí krytého putu', 'Po přidělení akcií se na ně prodávají kryté cally', 'Při silném růstu akcie vyděláš méně než prostý držitel akcií', 'Prémie tě spolehlivě chrání i před velkým poklesem akcie', 'Na jeden kontrakt ti stačí hotovost ve výši prémie'],
          answers: [0, 1, 2],
          explain: 'Kolo střídá hotovostí kryté puty a kryté cally a růst akcií omezuje strike callu. Riziko poklesu akcie neseš skoro celé a na kontrakt potřebuješ hotovost na 100 akcií za strike; prémie poklesy jen mírně tlumí.' },
        { id: 'q13', type: 'single', q: 'Hotovostí krytý put 95 blokuje na účtu 9 500 $, stejný nekrytý put jen asi 1 600 $ marže. Co z toho plyne?',
          options: ['Se stejným účtem můžeš prodat víc putů, a tím mnohonásobně zvýšit riziko', 'Nekrytý put má menší riziko, protože broker blokuje méně peněz', 'U nekrytého putu nemůžeš ztratit víc než zablokovanou marži', 'Nekrytý put ti vynese vyšší prémii než stejný krytý put'],
          answer: 0,
          explain: 'Marže je jen zajištění, ne strop ztráty – riziko putu je stejné, ať je krytý, nebo ne, a prémie také. Nižší požadavek ale svádí prodat víc kontraktů a při propadu pak ztráta smaže velkou část účtu.' },
        { id: 'q14', type: 'tf', q: 'Když ztrátovou prodanou opci přeroluješ za čistý kredit, ztráta tím zmizí.',
          answer: false,
          explain: 'Rolování ztrátu jen přesune do nové pozice s delší dobou rizika. Kredit z rolování neznamená zisk; rozhoduje, jestli bys novou pozici otevřel i dnes, kdybys žádnou neměl.' }
      ]
    }
  }));
})();
