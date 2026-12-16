/*
 * Lekce 10 — Obchodování v praxi a řízení rizika (praxe).
 * Ceny opcí počítá K.bs (XYZ 100 $, IV 30 %, r 4 %, bez dividend, T = dny / 365), stejně jako v lekcích 8 a 9:
 * 30 dní: call 100 = 3,59 · call 105 = 1,66 · call 110 = 0,66 · call 115 = 0,22 · put 95 = 1,33 $.
 * Bull call 100/110 = debet 2,93 $ (293 $), bull call 100/105 = debet 1,93 $ (193 $; max. zisk 307 $, bod zvratu 101,93 $).
 * ATM call s jediným dnem do expirace = 0,63 $ (gama 0,254 proti 0,046 u 30 dní).
 * Widget chain (seed 57): ATM call = 100 · put s deltou nejblíž −0,30 = 95 (−0,25) · nejvyšší OI u callů = 105 ·
 * nejširší rozpětí u putů = 80 (0,01 / 0,07) · call 110 = 0,51 / 0,60 $. Text na tato čísla záměrně neodkazuje.
 */
(function () {
  'use strict';
  var K = window.Kurz;
  var P = K.payoff;
  var f = K.fmt;
  var NB = '\u00a0';
  var S0 = 100, IV = 0.30, R = 0.04;

  /* Pevné mezery v číslech („10 000 $“, „8 %“), aby se na úzkém displeji nerozdělila na dva řádky. */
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
  /* Celé dolary: 193 $ */
  function usd(x) { return f.money(x, 0); }

  var o30 = { S: S0, iv: IV, days: 30, r: R };
  function leg(kind, side, strike, extra) { return P.bsLeg(kind, side, strike, Object.assign({}, o30, extra || {})); }
  var mopts = { iv: IV, r: R, days: 30 };

  /* ---------- Krok 2: rozpětí bid–ask ---------- */
  var bidA = 2.40, askA = 2.60;
  var midA = K.round((bidA + askA) / 2, 2), sprA = K.round(askA - bidA, 2);   // 2,50 a 0,20 $
  var sprPctA = sprA / midA;                                                 // 8 %
  var bidC = 0.01, askC = 0.07;
  var midC = K.round((bidC + askC) / 2, 2);                                  // 0,04 $
  var sprPctC = (askC - bidC) / midC;                                        // 150 %
  var lossPctC = (askC - bidC) / askC;                                       // 86 %
  var chkCost = K.round((1.40 - 1.20) * 100 * 2, 2);                         // 40 $

  /* ---------- Krok 3: tržní příkaz ---------- */
  var bidM = 1.00, askM = 1.60, midM = K.round((bidM + askM) / 2, 2);        // 1,30 $
  var worseM = K.round(askM - midM, 2);                                      // 0,30 $ → 30 $ za kontrakt

  /* ---------- Krok 4: expirace ---------- */
  var g1 = K.bs.greeksDays('call', S0, 100, 1, IV, R);                       // 0,63 $, gama 0,254
  var g30 = K.bs.greeksDays('call', S0, 100, 30, IV, R);                     // gama 0,046
  var c1up = K.bs.price({ type: 'call', S: 101, K: 100, T: 1 / 365, sigma: IV, r: R });   // 1,26 $
  var c1dn = K.bs.price({ type: 'call', S: 99, K: 100, T: 1 / 365, sigma: IV, r: R });    // 0,25 $
  var sp95 = leg('put', 'short', 95);                                        // 1,33 $
  var keep95 = K.round(sp95.premium * 100, 2);                               // 133 $
  var at9499 = P.pnlAtExpiry([sp95], 94.99);                                 // +132 $
  var monday = 90, stockLoss = (monday - 95) * 100, mondayTotal = stockLoss + keep95;   // −500 a −367 $

  /* ---------- Krok 5: velikost pozice ---------- */
  var acct = 10000, riskPct = 2, risk = acct * riskPct / 100;               // 200 $
  var bc110 = [leg('call', 'long', 100), leg('call', 'short', 110)];
  var bc105 = [leg('call', 'long', 100), leg('call', 'short', 105)];
  var d110 = K.round(-P.analyze(bc110, mopts).netPremium / 100, 2);          // 2,93 $
  var a105 = P.analyze(bc105, mopts);
  var d105 = K.round(-a105.netPremium / 100, 2);                             // 1,93 $
  var n110 = Math.floor(risk / (d110 * 100) + 1e-9), n105 = Math.floor(risk / (d105 * 100) + 1e-9);   // 0 a 1
  function toHalf(pct) { return Math.ceil(Math.log(0.5) / Math.log(1 - pct / 100) - 1e-9); }   // ztráty v řadě do poloviny účtu
  function recover(loss) { return loss / (1 - loss); }                       // potřebný zisk po ztrátě

  /* ---------- Krok 6: obchodní plán (bull call 100/105) ---------- */
  var maxP105 = a105.maxProfit;                                              // 307 $
  var be105 = K.round(a105.breakevens[0], 2);                                // 101,93 $
  var target = 3.45;
  var stop = K.round(P.pnl(bc105, 95, { iv: IV, r: R, days: 30, daysElapsed: 0 }) / 100 + d105, 2);   // hodnota spreadu hned po skoku XYZ na 95 $ ≈ 0,95 $
  var targetPL = K.round((target - d105) * 100, 2);                          // +152 $
  var stopPL = K.round((stop - d105) * 100, 2);                              // −98 $
  var pBE = K.bs.probITM({ type: 'call', S: S0, K: be105, T: 30 / 365, sigma: IV, r: R });            // ≈ 41 %

  /* ---------- Krok 7: loterijní los ---------- */
  var lc115 = leg('call', 'long', 115);                                      // 0,22 $
  var p115 = K.bs.probITM({ type: 'call', S: S0, K: 115, T: 30 / 365, sigma: IV, r: R });            // ≈ 5 %

  K.addModule(nb({
    id: 'praxe',
    order: 10,
    part: 'C',
    title: 'Obchodování v praxi a řízení rizika',
    subtitle: 'Od opčního řetězce k prvnímu obchodu s plánem',
    minutes: 30,
    intro: '<p>V poslední lekci se přesuneš od teorie k obrazovce brokera. Naučíš se číst opční řetězec, zadávat příkazy a zvládnout expiraci – a hlavně hlídat riziko. Na konci si zopakuješ celou cestu kurzem.</p>',
    goals: [
      'Přečteš opční řetězec a najdeš v něm opci, kterou hledáš',
      'Poznáš likvidní opci podle rozpětí bid–ask, objemu a otevřených pozic',
      'Zadáš správný příkaz: k otevření, nebo k uzavření, a s limitní cenou',
      'Zjistíš, co se děje při expiraci a jak se vyhnout nechtěnému uplatnění',
      'Určíš velikost pozice podle rizika a sepíšeš obchodní plán',
      'Poznáš nejčastější chyby začátečníků a zjistíš, jak začít bezpečně'
    ],
    steps: [
      /* ---------- 1 ---------- */
      {
        title: 'Opční řetězec',
        blocks: [
          { type: 'text', html: '<p>U brokera začíná každý opční obchod <span class="term" data-term="opcni-retezec">opčním řetězcem (option chain)</span>. Je to tabulka všech opcí na jednu akcii pro zvolenou expiraci: uprostřed sloupec striků, cally obvykle vlevo a puty vpravo. Na telefonu mezi nimi přepínáš. Řádek s cenou akcie odděluje opce v penězích od opcí mimo peníze.</p>' +
            '<p>Ke každému striku najdeš tyto údaje:</p>' +
            '<ul><li><strong><span class="term" data-term="bid">Nákupní cena (bid)</span></strong> – nejvyšší cena, za kterou teď někdo opci koupí. Za tolik ji můžeš hned prodat.</li>' +
            '<li><strong><span class="term" data-term="ask">Prodejní cena (ask)</span></strong> – nejnižší cena, za kterou ji teď někdo prodá. Za tolik ji můžeš hned koupit.</li>' +
            '<li><strong><span class="term" data-term="delta">Delta</span></strong> – o kolik se cena opce zhruba změní, když akcie zdraží o 1 $.</li>' +
            '<li><strong><span class="term" data-term="objem">Objem (volume)</span></strong> – kolik kontraktů se dnes zobchodovalo.</li>' +
            '<li><strong><span class="term" data-term="open-interest">Otevřené pozice (open interest, OI)</span></strong> – kolik kontraktů je právě otevřených.</li>' +
            '<li><strong><span class="term" data-term="iv">IV</span></strong> – implikovaná volatilita daného striku. U nižších striků bývá vyšší, to je <span class="term" data-term="skew">sklon volatility (skew)</span> z lekce 6.</li></ul>' +
            '<p>Všechny ceny v řetězci jsou za akcii. Ask 3,70 tedy znamená 370 $ za kontrakt.</p>' },
          { type: 'callout', variant: 'tip', title: 'Delta jako filtr', html: '<p>Delta ti pomůže najít strike bez počítání. Jak víš z lekce 5, delta bez znaménka zhruba odpovídá šanci, že opce skončí v penězích. Put s deltou −0,30 má tedy šanci kolem 30 %, že bude při expiraci v penězích. Je to jen hrubé vodítko: model dá číslo o pár procentních bodů jiné, u delších expirací i víc. Přesto se striky často vybírají právě podle delty.</p>' },
          { type: 'widget', name: 'chain', config: {
            symbol: 'XYZ', S: 100, days: 30, iv: IV, r: R, skew: 0.15, strikeStep: 5, count: 9, seed: 57,
            tasks: [
              { text: 'Klepni na call na penězích (ATM).', side: 'call', pick: 'atm' },
              { text: 'Najdi put s deltou nejblíž −0,30.', side: 'put', pick: 'delta', value: -0.3 },
              { text: 'Najdi call s nejvíc otevřenými pozicemi (OI).', side: 'call', pick: 'maxOI' },
              { text: 'Najdi put s nejširším rozpětím bid–ask v poměru k jeho střední ceně.', side: 'put', pick: 'widestSpread' },
              { text: 'Klepni na call se strikem 110. Kolik bys zaplatil za 1 kontrakt při nákupu za ask?', side: 'call', pick: 'strike', value: 110 }
            ] },
            caption: 'Simulovaný řetězec XYZ s expirací za 30 dní. Úkoly se zobrazují po jednom. Klepnutím na řádek otevřeš detail se střední cenou, rozpětím, vnitřní a časovou hodnotou.' }
        ]
      },
      /* ---------- 2 ---------- */
      {
        title: 'Likvidita: bid, ask a rozpětí',
        blocks: [
          { type: 'text', html: '<p>Rozdílu mezi ask a bid se říká <span class="term" data-term="spread-bid-ask">rozpětí bid–ask (bid–ask spread)</span>. Uprostřed leží <span class="term" data-term="mid">střední cena (mid)</span> = (bid + ask) / 2, běžný odhad férové ceny opce. Rozpětí je skrytý poplatek: kdo kupuje za ask a prodává za bid, zaplatí při vstupu i při výstupu jeho polovinu oproti střední ceně.</p>' },
          { type: 'callout', variant: 'example', title: 'Kolik stojí rozpětí', html: '<p>Opce má kotaci bid ' + f.num(bidA) + ' / ask ' + f.num(askA) + '. Střední cena je ' + f.money(midA) + ' a rozpětí ' + f.money(sprA) + ', tedy ' + f.pct(sprPctA, 0) + ' ze střední ceny.</p>' +
            '<p>Kdybys koupil za ask a hned prodal za bid, ztratil bys ' + f.money(sprA) + ' na akcii, tedy ' + usd(sprA * 100) + ' na kontraktu – a to se cena opce vůbec nepohnula. Aby ses dostal na nulu, musí opce zdražit o celé rozpětí, tedy zhruba o ' + f.pct(sprPctA, 0) + '.</p>' },
          { type: 'text', html: '<p>Likvidní opce má úzké rozpětí a čilý obchod, takže vstoupíš i vystoupíš blízko férové ceny. Kromě rozpětí ji poznáš podle dvou čísel. Objem počítá kontrakty zobchodované dnes a každý den začíná od nuly. Open interest říká, kolik kontraktů je celkem otevřených.</p>' +
            '<p>Open interest se aktualizuje jednou denně. Roste, když obě strany obchodu pozici otevírají, a klesá, když ji obě zavírají. Když jeden obchodník pozici otevírá a druhý zavírá, nezmění se.</p>' },
          { type: 'table', caption: 'Hrubé vodítko k likviditě', head: ['Ukazatel', 'Likvidní opce', 'Spíš se vyhni'],
            rows: [
              ['Rozpětí bid–ask', 'do 5 % ze střední ceny', '10 % a víc'],
              ['Otevřené pozice (OI)', 'stovky až tisíce', 'desítky a méně'],
              ['Objem za den', 'desítky až tisíce', 'žádný nebo jednotky'],
              ['Striky a expirace', 'hustá řada, i týdenní expirace', 'pár striků, jen měsíční']
            ],
            note: 'Hrubé vodítko, ne pevné hranice. U levných opcí za pár centů vychází rozpětí v procentech vysoké vždy – tam sleduj i rozpětí v centech.' },
          { type: 'text', html: '<p>Nejhorší likviditu mívají striky daleko od ceny akcie a vzdálené expirace. Třeba levný put daleko mimo peníze s kotací ' + f.num(bidC) + ' / ' + f.num(askC) + ' má střední cenu ' + f.money(midC) + ' a rozpětí ' + f.pct(sprPctC, 0) + ' ze střední ceny. Kdo ho koupí za ask a hned prodá za bid, přijde o ' + f.pct(lossPctC, 0) + ' zaplacené částky.</p>' },
          { type: 'check', question: { type: 'num',
            q: 'Opce má kotaci bid 1,20 / ask 1,40. Koupíš 2 kontrakty za ask a hned je prodáš za bid. Kolik ztratíš? (v $ za oba kontrakty, jako kladné číslo)',
            answer: chkCost, tol: 0.01, unit: '$',
            explain: 'Rozpětí je 1,40 − 1,20 = 0,20 $ na akcii. Za kontrakt je to 0,20 × 100 = 20 $, za 2 kontrakty ' + usd(chkCost) + '. Tolik stojí okamžitý vstup a výstup, i když se cena opce nepohne.' } }
        ]
      },
      /* ---------- 3 ---------- */
      {
        title: 'Typy příkazů',
        blocks: [
          { type: 'text', html: '<p>Opční příkaz má dvě části: jestli kupuješ, nebo prodáváš, a jestli tím pozici otevíráš, nebo zavíráš. Vzniknou tak čtyři <span class="term" data-term="prikazy">opční příkazy</span>.</p>' },
          { type: 'table', caption: 'Čtyři opční příkazy', head: ['Příkaz', 'Co tím děláš', 'Příklad'], stack: true,
            rows: [
              ['Nákup k otevření (buy to open, BTO)', 'Kupuješ opci a otevíráš novou pozici.', 'Koupíš call 105, protože čekáš růst.'],
              ['Prodej k uzavření (sell to close, STC)', 'Prodáváš opci, kterou jsi dřív koupil.', 'Prodáš call 105 a vybereš zisk.'],
              ['Prodej k otevření (sell to open, STO)', 'Vypisuješ opci a inkasuješ prémii.', 'Prodáš put 95 za prémii.'],
              ['Nákup k uzavření (buy to close, BTC)', 'Kupuješ zpět opci, kterou jsi dřív prodal.', 'Koupíš zpět put 95 a zbavíš se povinnosti.']
            ] },
          { type: 'text', html: '<p>Prodej opce, kterou nemáš, je vždy prodej k otevření – vzniká prodaná pozice se všemi povinnostmi z lekce 7. Některé platformy nabízejí jen tlačítka Koupit a Prodat a otevření či uzavření doplní samy. Ty ale musíš vědět, co tím děláš.</p>' +
            '<p>Druhá volba je typ příkazu. <strong>Tržní příkaz (market order)</strong> se provede hned za nejlepší cenu, kterou zrovna nabízí trh – při nákupu tedy za ask, při tenkém trhu i hůř. <span class="term" data-term="limitni-prikaz">Limitní příkaz (limit order)</span> určí nejhorší cenu, kterou přijmeš: provede se jen za ni, nebo za lepší. U opcí je limitní příkaz základ.</p>' },
          { type: 'steps', items: [
            '<strong>Začni u střední ceny.</strong> Při kotaci 2,40 / 2,60 zadej limit 2,50 $.',
            '<strong>Posouvej po malých krocích.</strong> Když se do minuty či dvou nic nestane, posuň limit o pár centů, třeba o 0,05 $ směrem k ask (při prodeji směrem k bid).',
            '<strong>Nehoň cenu.</strong> Když by obchod dával smysl jen za ask, raději ho vynech.'
          ] },
          { type: 'text', html: '<p>Spready a další strategie s více nohami zadávej jako jeden kombinovaný příkaz (combo) s limitem na čistý debet nebo kredit. Všechny nohy se pak vyplní najednou, nebo vůbec (lekce 8).</p>' +
            '<p>U každého příkazu ještě volíš platnost. Denní příkaz (day) na konci obchodního dne zanikne, příkaz GTC (good till cancelled) platí, dokud ho nezrušíš. Mnozí brokeři ale i GTC příkazy po čase ruší sami, často po několika měsících.</p>' },
          { type: 'callout', variant: 'warn', title: 'Tržní a stop příkazy', html: '<p>Tržní příkaz k nákupu opce s kotací ' + f.num(bidM) + ' / ' + f.num(askM) + ' se vyplní nejspíš za ' + f.money(askM) + ' – o ' + f.money(worseM) + ' nad střední cenou ' + f.money(midM) + ', tedy o ' + usd(worseM * 100) + ' na kontraktu hůř. Podobná past je stop-loss příkaz z lekce 7: u opcí ho může spustit chvilkové rozšíření rozpětí a po spuštění se z něj stane tržní příkaz za špatnou cenu.</p>' },
          { type: 'check', question: { type: 'single',
            q: 'Před týdnem jsi prodal put 95 a teď chceš pozici uzavřít. Jaký příkaz zadáš?',
            options: ['Nákup k uzavření (buy to close)', 'Prodej k uzavření (sell to close)', 'Nákup k otevření (buy to open)', 'Prodej k otevření (sell to open)'],
            answer: 0,
            explain: 'Prodanou opci zavřeš tak, že ji koupíš zpět – nákupem k uzavření. Prodej k uzavření patří ke koupené opci a prodej k otevření by tvou prodanou pozici ještě zvětšil.' } }
        ]
      },
      /* ---------- 4 ---------- */
      {
        title: 'Expirace v praxi',
        blocks: [
          { type: 'text', html: '<p>Standardní měsíční opce expirují třetí pátek v měsíci. U mnoha akcií a ETF se obchodují i týdenní opce (weeklies) s expirací každý pátek a u nejobchodovanějších indexů a ETF, třeba SPX, existuje expirace každý obchodní den. Akciové opce se v den expirace přestávají obchodovat v 16:00 newyorského času, u nás obvykle ve 22:00.</p>' +
            '<p>Opcím v den jejich expirace se říká <span class="term" data-term="dte">0DTE</span> (zero days to expiration). Časové hodnoty mají málo a na pohyb akcie reagují extrémně. Třeba ATM call XYZ s jediným dnem do expirace stojí podle modelu jen ' + f.money(g1.price) + ', jeho <span class="term" data-term="gama">gama</span> je ale ' + f.num(g1.gamma, 3) + ' – víc než pětkrát vyšší než u třicetidenního callu (' + f.num(g30.gamma, 3) + '). Když XYZ podraží o pouhý 1 $, cena callu se zdvojnásobí na ' + f.money(c1up) + '. Když o 1 $ zlevní, spadne na ' + f.money(c1dn) + '. V den expirace jsou výkyvy ještě prudší a pro začátečníka jsou takové opce příliš rizikové.</p>' },
          { type: 'text', html: '<p>Při expiraci <span class="term" data-term="occ">OCC</span> automaticky <span class="term" data-term="uplatneni">uplatní</span> každou akciovou opci, která je v penězích aspoň o 0,01 $, pokud tvůj broker nedostane jiný pokyn. Co to znamená pro tebe:</p>' +
            '<ul><li><strong>Koupený call v penězích:</strong> koupíš 100 akcií za strike. U callu 100 je to 10 000 $. Když je na účtu nemáš, broker může pozici před expirací zavřít sám nebo akcie po uplatnění prodat.</li>' +
            '<li><strong>Koupený put v penězích:</strong> prodáš 100 akcií za strike. Když je nemáš, vznikne ti krátká pozice v akciích.</li>' +
            '<li><strong>Prodaná opce v penězích:</strong> počítej s <span class="term" data-term="prideleni">přidělením</span> (lekce 7).</li></ul>' +
            '<p>Uplatnění nechceš? Opci prodej před koncem obchodování v den expirace. Druhá možnost je dát brokerovi včas pokyn opci neuplatnit (do not exercise).</p>' },
          { type: 'text', html: '<p>Rozhodování o uplatnění ale nekončí zavřením burzy. Držitelé mohou brokerovi poslat pokyn ještě po 16:00, podle pravidel až do 17:30 newyorského času (brokeři mívají uzávěrku dřív). Když se cena akcie po zavření pohne, může se uplatnit i opce, která byla při zavření těsně mimo peníze – a naopak. Ty jako prodávající se to dozvíš až další obchodní den. Tomu se říká <span class="term" data-term="pin-risk">riziko přišpendlení (pin risk)</span>.</p>' },
          { type: 'widget', name: 'expiry', config: {
            type: 'put', side: 'short', strike: 95, premium: sp95.premium, price: 95.05, min: 94.9, max: 95.1, step: 0.01, qty: 1,
            lock: ['type', 'side', 'strike', 'premium'], showChart: false },
            caption: 'Prodaný put 95 za ' + f.money(sp95.premium) + '. Posouvej cenu XYZ při zavření kolem striku. Podle automatického pravidla put při 95,00 $ propadne a celých ' + usd(keep95) + ' zůstane tobě. Při 94,99 $ ti ho přidělí a koupíš 100 akcií za 9 500 $, i když se výsledek změní jen o 1 $ (na ' + f.signedMoney(at9499, 0) + ').' },
          { type: 'text', html: '<p>Představ si, že XYZ v pátek zavře na 95,05 $. Put je mimo peníze a čekáš, že propadne. Po zavření burzy ale přijde špatná zpráva, akcie v obchodování po zavření (after-hours) klesne a část držitelů put přesto uplatní. Přidělení padne i na tebe a v pondělí máš na účtu 100 akcií za 9 500 $. Když XYZ otevře na ' + monday + ' $, ztrácíš na nich (' + monday + ' − 95) × 100 = ' + f.signedMoney(stockLoss, 0) + ' a s prémií jsi na ' + f.signedMoney(mondayTotal, 0) + '.</p>' +
            '<p>Obrana je jednoduchá: prodanou opci blízko striku před koncem obchodování koupíš zpět, i když stojí jen pár centů.</p>' },
          { type: 'text', html: '<p>Akciové opce se <span class="term" data-term="vyporadani">vypořádávají</span> fyzicky: při uplatnění se předá 100 akcií za strike. Indexové opce jako SPX (na index S&amp;P 500) jsou <span class="term" data-term="evropska-opce">evropské</span> a vypořádávají se v hotovosti. Při expiraci se ti jen připíše, nebo odepíše rozdíl mezi hodnotou indexu a strikem × 100 a předčasné přidělení nehrozí.</p>' +
            '<p>Jeden detail: standardní měsíční opce SPX se vypořádávají podle otevíracích cen akcií v pátek ráno, takže se s nimi naposledy obchoduje už ve čtvrtek.</p>' },
          { type: 'check', question: { type: 'single',
            q: 'Máš koupený call 100 na akcii XYZ. V den expirace XYZ zavře na 100,02 $ a ty nic neuděláš. Co se stane?',
            options: ['Call se automaticky uplatní a koupíš 100 akcií za 10 000 $', 'Call propadne, protože je v penězích jen o pár centů', 'Broker ti připíše 2 $ v hotovosti a pozice zanikne', 'Call se automaticky přesune do další expirace'],
            answer: 0,
            explain: 'Akciová opce v penězích aspoň o 0,01 $ se při expiraci automaticky uplatní. Za 100 akcií zaplatíš 10 000 $, i když ti uplatnění přinese jen 2 $. Vypořádání v hotovosti mají indexové opce, ne akciové.' } }
        ]
      },
      /* ---------- 5 ---------- */
      {
        title: 'Velikost pozice',
        blocks: [
          { type: 'text', html: '<p>Nejdůležitější číslo obchodu není cena opce, ale <span class="term" data-term="velikost-pozice">velikost pozice (position sizing)</span> – kolik peněz necháš v sázce. Častým vodítkem je riskovat na jeden obchod nejvýš 1–2 % účtu. U účtu 10 000 $ a 2 % je to ' + usd(risk) + '.</p>' +
            '<p>Riziko obchodu je jeho maximální ztráta. Bull call spread 100/110 z lekce 8 stojí ' + f.money(d110) + ', tedy ' + usd(d110 * 100) + ' za kontrakt. To je víc než ' + usd(risk) + ', takže podle pravidla neotevřeš ani jeden kontrakt. Užší spread 100/105 za ' + f.money(d105) + ' (' + usd(d105 * 100) + ') se do limitu vejde: ' + n105 + ' kontrakt.</p>' },
          { type: 'formula', html: 'Počet kontraktů = účet × riziko v % ÷ max. ztráta 1 kontraktu, zaokrouhleno dolů',
            note: '10 000 × 2 % = ' + usd(risk) + '. Spread 100/105: ' + f.num(risk, 0) + ' ÷ ' + f.num(d105 * 100, 0) + ' = ' + f.num(risk / (d105 * 100)) + ' → ' + n105 + ' kontrakt. Spread 100/110: ' + f.num(risk, 0) + ' ÷ ' + f.num(d110 * 100, 0) + ' = ' + f.num(risk / (d110 * 100)) + ' → ' + n110 + ' kontraktů.' },
          { type: 'text', html: '<p>U koupených opcí a <span class="term" data-term="debetni-spread">debetních spreadů</span> je max. ztráta zaplacená částka, u kreditních spreadů a iron condoru šířka minus kredit. U nekrytého callu je ztráta teoreticky neomezená a u nekrytého putu může dosáhnout (strike − prémie) × 100, u putu 95 za ' + f.money(sp95.premium) + ' tedy ' + usd((95 - sp95.premium) * 100) + '. U účtu 10 000 $ pak pravidlo 1–2 % nedovolí ani jeden kontrakt – i proto se nekryté opce pro začátek nehodí.</p>' },
          { type: 'widget', name: 'sizing', config: { account: acct, riskPct: riskPct, maxLoss: K.round(d110 * 100, 0) },
            caption: 'Výchozí nastavení odpovídá spreadu 100/110: s rizikem 2 % z 10 000 $ nevychází ani jeden kontrakt. Přepiš max. ztrátu na ' + usd(d105 * 100) + ' (spread 100/105) a pak zkus změnit účet nebo riziko.' },
          { type: 'text', html: '<p>Proč tak opatrně? Série ztrát přijde dřív nebo později na každého. Tabulka ve widgetu ukazuje, kolik ztrát v řadě tě připraví o polovinu účtu: při riziku 2 % na obchod je to ' + toHalf(2) + ' ztrát, při 10 % jen ' + toHalf(10) + ' a při 20 % pouhé ' + toHalf(20) + '.</p>' +
            '<p>A ztráta se dohání hůř, než vypadá. Když účet ztratí polovinu, musí pak vydělat 100 %, aby se vrátil na začátek.</p>' },
          { type: 'table', caption: 'Kolik musíš vydělat, abys dohnal ztrátu', head: ['Ztráta účtu', 'Potřebný zisk'], num: [0, 1],
            rows: [0.10, 0.20, 0.50, 0.75].map(function (l) {
              return [K.MINUS + f.pct(l, 0), '+' + f.pct(recover(l), recover(l) * 100 % 1 ? 1 : 0)];
            }),
            note: 'Potřebný zisk = ztráta ÷ (100 % − ztráta). Po ztrátě 50 % ti z 10 000 $ zbude 5 000 $ a na návrat musíš vydělat dalších 5 000 $, tedy 100 %.' },
          { type: 'callout', variant: 'key', html: '<p>Nejdřív urči, kolik můžeš ztratit, a teprve z toho odvoď počet kontraktů. Nikdy obráceně.</p>' }
        ]
      },
      /* ---------- 6 ---------- */
      {
        title: 'Obchodní plán',
        blocks: [
          { type: 'text', html: '<p>Plán sepisuješ před vstupem, dokud jsi v klidu. Během obchodu pak jen kontroluješ, jestli nastala situace, kterou jsi předem popsal. Bez plánu rozhodují emoce – a ty obvykle radí ztrátu držet a zisk vybrat co nejdřív.</p>' },
          { type: 'steps', items: [
            '<strong>Teze.</strong> Proč obchod děláš? Co čekáš od ceny a od volatility a do kdy?',
            '<strong>Strategie a expirace.</strong> Která strategie tezi odpovídá, s jakými striky a s kolika dny do expirace?',
            '<strong>Vstup.</strong> Za jakou limitní cenu otevřeš a kam až jsi ochoten jít?',
            '<strong>Riziko.</strong> Jaká je max. ztráta a kolik kontraktů unese tvůj účet?',
            '<strong>Cíl zisku.</strong> Kdy zisk vybereš? Například při polovině max. zisku.',
            '<strong>Výstup při ztrátě.</strong> Kdy uznáš, že ses spletl, a pozici zavřeš?',
            '<strong>Časový stop.</strong> Do kdy nejpozději pozici zavřeš, i když se nic nestalo?',
            '<strong>Deník.</strong> Zapiš si plán, výsledek a to, co ses naučil.'
          ] },
          { type: 'table', caption: 'Vyplněný plán: bull call spread na XYZ (účet 10 000 $)', head: ['Bod plánu', 'Konkrétně'],
            rows: [
              ['Teze', 'XYZ (100 $) do měsíce mírně poroste, IV je průměrná.'],
              ['Strategie', 'Bull call spread 100/105 s expirací za 30 dní.'],
              ['Vstup', 'Limitní příkaz na debet ' + f.money(d105) + ' (kolem střední ceny), nejvýš 1,98 $.'],
              ['Riziko', 'Max. ztráta ' + usd(d105 * 100) + ' = ' + f.pct(d105 * 100 / acct, 1) + ' účtu → ' + n105 + ' kontrakt. Max. zisk ' + usd(maxP105) + ', <span class="term" data-term="break-even">bod zvratu</span> ' + f.money(be105) + '.'],
              ['Cíl zisku', 'Prodat spread za ' + f.money(target) + ': zisk ' + usd(targetPL) + ', zhruba polovina max. zisku.'],
              ['Výstup při ztrátě', 'Prodat, když spread klesne na ' + f.money(stop) + ': ztráta ' + usd(-stopPL) + '. Na tuto hodnotu spadne například při rychlém poklesu XYZ na 95 $.'],
              ['Časový stop', 'Zavřít nejpozději 5 dní před expirací. Omezíš tím riziko přidělení prodaného callu i riziko přišpendlení.']
            ] },
          { type: 'text', html: '<p>Ani dobrý plán zisk nezaručí. Podle modelu skončí XYZ při expiraci nad bodem zvratu ' + f.money(be105) + ' jen asi ve ' + f.pct(pBE, 0) + ' případů. Plán ale pomůže, aby ztráty zůstaly malé a předem známé. Deník ti pak po desítkách obchodů ukáže, co ti funguje a co ne.</p>' }
        ]
      },
      /* ---------- 7 ---------- */
      {
        title: 'Nejčastější chyby začátečníků',
        blocks: [
          { type: 'text', html: '<p>Začátečníci obvykle nepřicházejí o peníze kvůli složitým strategiím, ale kvůli několika chybám, které se pořád opakují. Tady je osm typických.</p>' },
          { type: 'table', caption: 'Chyby a jak se jim vyhnout', head: ['Chyba', 'Jak se jí vyhnout'], stack: true,
            rows: [
              ['Loterijní losy: levné opce daleko mimo peníze', 'Call 115 na 30 dní stojí ' + f.money(lc115.premium) + ', ale v penězích skončí podle modelu jen asi v ' + f.pct(p115, 0) + ' případů. Levná opce ještě není výhodná.'],
              ['Nákup opcí před výsledky bez ohledu na IV', 'Před zprávou je IV vysoká a po ní spadne (<span class="term" data-term="iv-crush">IV crush</span>). Zjisti termín výsledků a porovnej cenu opcí s pohybem, který čekáš.'],
              ['Příliš velké pozice', 'Riskuj 1–2 % účtu na obchod a počet kontraktů odvoď z max. ztráty.'],
              ['Nelikvidní opce', 'Hlídej rozpětí bid–ask, objem a open interest. Široké rozpětí zaplatíš při vstupu i výstupu.'],
              ['<span class="term" data-term="nekryta-opce">Nekrytý</span> prodej bez pochopení rizika', 'Začni strategiemi s omezenou ztrátou. S nekrytým callem můžeš ztratit víc, než máš na účtu.'],
              ['Žádný plán výstupu', 'Cíl zisku, výstup při ztrátě i časový stop si napiš před vstupem.'],
              ['Záměna ceny za akcii a za kontrakt', 'Kotace 1,50 znamená 1,50 $ za akcii, tedy 150 $ za kontrakt. Před odesláním příkazu zkontroluj celkovou částku.'],
              ['Držení do expirace omylem', 'Opce v penězích se automaticky uplatní. Pozice zavírej před expirací podle plánu.']
            ] },
          { type: 'callout', variant: 'warn', title: 'Největší nepřítel jsou emoce', html: '<p>Nejdražší chyby často nevznikají z neznalosti, ale z emocí. Snaha ztrátu hned vyhrát zpátky vede k větším pozicím a horším obchodům. A <span class="term" data-term="roll">rolování (roll)</span> ztrátové pozice pořád dál jen odkládá přiznání, že se teze nenaplnila.</p>' }
        ]
      },
      /* ---------- 8 ---------- */
      {
        title: 'Jak začít bezpečně',
        blocks: [
          { type: 'text', html: '<p>Opce se nejlíp učí postupně a s malými částkami. Tenhle postup ti pomůže udělat první chyby levně.</p>' },
          { type: 'steps', items: [
            '<strong>Zkus to nanečisto.</strong> Mnoho brokerů nabízí demo účet s fiktivními penězi – <span class="term" data-term="paper-trading">papírové obchodování (paper trading)</span>. Nauč se na něm ovládat platformu a zadávat příkazy. Plnění příkazů i emoce jsou ale u skutečných peněz jiné.',
            '<strong>Vyber regulovaného brokera.</strong> Potřebuješ přístup k americkým opcím a schválenou <span class="term" data-term="urovne-opravneni">úroveň oprávnění</span>. V dotazníku odpovídej pravdivě: nižší úroveň tě chrání před strategiemi, které ještě neznáš.',
            '<strong>Začni malými pozicemi s omezeným rizikem.</strong> Koupené opce a spready po 1 kontraktu, s rizikem do 1–2 % účtu.',
            '<strong>Započítej náklady.</strong> Účet bývá v dolarech, takže řešíš převod z korun a kurzové rozdíly. Poplatky se obvykle platí za kontrakt, zhruba od desítek centů po pár dolarů. Při 1 $ za kontrakt zaplatíš za nákup a prodej 2 $ – u opce za 0,50 $ (50 $ za kontrakt) jsou to 4 % vložené částky.',
            '<strong>Mysli na daně.</strong> Zisky z opcí v Česku zpravidla podléhají dani z příjmů a pravidla nejsou stejná jako u akcií. Časový test, který po třech letech osvobozuje zisk z prodeje akcií, se podle převažujícího výkladu na opce nevztahuje. Příjmy se přepočítávají na koruny. Schovávej si proto výpisy od brokera a podrobnosti konzultuj s daňovým poradcem.'
          ] },
          { type: 'callout', variant: 'warn', title: 'Na co nezapomenout', html: '<p>Tento kurz je vzdělávací a nic v něm není investiční doporučení. S koupenými opcemi můžeš přijít o celou zaplacenou prémii, s prodanými i o víc, než máš na účtu. Obchoduj jen s penězi, jejichž ztrátu uneseš.</p>' }
        ]
      },
      /* ---------- 9 ---------- */
      {
        title: 'Co sis odnesl z kurzu',
        blocks: [
          { type: 'text', html: '<p>Prošel jsi celou cestu – od první opce až po obchodní plán. Tady je to nejdůležitější z každé lekce.</p>' },
          { type: 'table', caption: 'Kurz v deseti bodech', head: ['Lekce', 'Co si z ní pamatovat'], stack: true,
            rows: [
              ['1. Co je opce', 'Opce dává kupujícímu právo, ne povinnost. Kontrakt = 100 akcií, kotace je za akcii.'],
              ['2. Kupní opce (call)', 'Call vydělá nad bodem zvratu strike + prémie, ztrátu omezuje zaplacená prémie.'],
              ['3. Prodejní opce (put)', 'Put vydělá pod bodem zvratu strike − prémie a funguje i jako pojistka akcií.'],
              ['4. Z čeho se skládá cena opce', 'Cena = vnitřní + časová hodnota. Časová hodnota s blížící se expirací mizí.'],
              ['5. Řecká písmena', 'Delta, gama, théta a vega říkají, jak cena reaguje na pohyb akcie, čas a IV.'],
              ['6. Volatilita', 'IV určuje, jestli jsou opce drahé. Po očekávané zprávě obvykle spadne.'],
              ['7. Prodej opcí', 'Prodávající inkasuje prémii a vyhrává často, nese ale povinnosti a riziko velkých ztrát.'],
              ['8. Vertikální spready', 'Spread omezí riziko i zisk: max. zisk + max. ztráta = šířka × 100.'],
              ['9. Neutrální a volatilitní strategie', 'Koupený straddle a strangle vydělávají na velkém pohybu, iron condor a motýlek na klidu.'],
              ['10. Obchodování v praxi', 'Likvidita, limitní příkazy, velikost pozice a plán rozhodují víc než volba strategie.']
            ] },
          { type: 'text', html: '<p><strong>Co dál?</strong> Až splníš mini-testy všech lekcí včetně této, odemkne se závěrečný test: 20 otázek, dvě z každé lekce, a na splnění potřebuješ aspoň 16 správně. Otázky, ve kterých chybuješ, najdeš v Procvičování. V Laboratoři si můžeš skládat vlastní strategie a ve Slovníku dohledáš každý pojem.</p>' },
          { type: 'callout', variant: 'key', html: '<p>Opce jsou nástroj, ne zkratka ke zbohatnutí. Když rozumíš riziku dřív, než obchod otevřeš, máš před většinou začátečníků velký náskok.</p>' }
        ]
      }
    ],
    summary: [
      'Opční řetězec ukazuje ke každému striku bid, ask, deltu, objem a open interest. Ceny jsou za akcii, kontrakt stojí stokrát víc.',
      'Likvidní opce má úzké rozpětí bid–ask, vysoký open interest a denní objem. Rozpětí je skrytý náklad, který platíš při vstupu i výstupu.',
      'Zadávej limitní příkazy kolem střední ceny a rozlišuj otevření a uzavření: koupenou opci otevřeš BTO a zavřeš STC, prodanou otevřeš STO a zavřeš BTC.',
      'Akciová opce v penězích aspoň o 0,01 $ se při expiraci automaticky uplatní. Prodané opce blízko striku zavírej před koncem obchodování kvůli riziku přišpendlení.',
      'Na jeden obchod riskuj nejvýš 1–2 % účtu: počet kontraktů = riziko ÷ max. ztráta jednoho kontraktu, zaokrouhleno dolů.',
      'Před vstupem si sepiš plán: teze, strategie, vstup, riziko, cíl zisku, výstup při ztrátě a časový stop.',
      'Začni bezpečně: demo účet, strategie s omezeným rizikem a 1 kontrakt – a počítej s poplatky, kurzem dolaru a daněmi.'
    ],
    quiz: {
      pool: [
        { id: 'q1', type: 'gen', gen: function (rnd, K) {
          var nbsp = '\u00a0';
          var bid = rnd.step(0.5, 6, 0.05), spr = rnd.pick([0.05, 0.1, 0.15, 0.2, 0.25, 0.3, 0.4, 0.5]);
          var ask = K.round(bid + spr, 2), n = rnd.int(1, 5);
          var cost = K.round(spr * 100 * n, 2);
          var word = n === 1 ? 'kontrakt' : (n < 5 ? 'kontrakty' : 'kontraktů');
          return { type: 'num',
            q: 'Opce má kotaci bid ' + K.fmt.num(bid) + ' / ask ' + K.fmt.num(ask) + '. Koupíš ' + n + nbsp + word + ' za ask a hned ' + (n === 1 ? 'ho' : 'je') + ' prodáš za bid. Kolik tě to bude stát? (v $ celkem, jako kladné číslo)',
            answer: cost, tol: 0.01, unit: '$',
            explain: 'Na každé akcii ztratíš rozpětí ' + K.fmt.num(ask) + ' − ' + K.fmt.num(bid) + ' = ' + K.fmt.money(spr) + '. Za kontrakt je to ' + K.fmt.num(spr) + ' × 100 = ' + K.fmt.money(spr * 100, 0) + ', za ' + n + nbsp + word + ' ' + K.fmt.money(cost, 0) + '.' };
        } },
        { id: 'q2', type: 'gen', gen: function (rnd, K) {
          var bid, spr, x, i = 0;
          do {   // přesná polovina na druhém desetinném místě (např. 6,25 %) by šla zaokrouhlit dvěma způsoby → losuj znovu
            bid = rnd.step(0.8, 6, 0.05); spr = rnd.pick([0.1, 0.2, 0.3, 0.4, 0.5, 0.6]);
            x = spr / (bid + spr / 2) * 1000;
          } while (Math.abs(x - Math.floor(x) - 0.5) < 1e-6 && ++i < 20);
          var ask = K.round(bid + spr, 2), mid = K.round(bid + spr / 2, 3);
          var pct = K.round(spr / mid * 100, 1);
          return { type: 'num',
            q: 'Opce má kotaci bid ' + K.fmt.num(bid) + ' / ask ' + K.fmt.num(ask) + '. Kolik procent ze střední ceny činí rozpětí bid–ask? (v %, zaokrouhli na jedno desetinné místo)',
            answer: pct, tol: 0.05, unit: '%',
            explain: 'Střední cena = (' + K.fmt.num(bid) + ' + ' + K.fmt.num(ask) + ') / 2 = ' + K.fmt.money(mid) + '. Rozpětí = ' + K.fmt.money(spr) + '. Podíl = ' + K.fmt.num(spr) + ' / ' + K.fmt.num(mid) + ' = ' + K.fmt.pct(spr / mid, 1) + '.' };
        } },
        { id: 'q3', type: 'gen', gen: function (rnd, K) {
          var nbsp = '\u00a0';
          var acct = rnd.step(10000, 50000, 1000), r = rnd.pick([1, 2, 3]), maxLoss = rnd.step(50, 300, 10);
          var risk = K.round(acct * r / 100, 2), ratio = risk / maxLoss;
          var n = Math.floor(ratio + 1e-9);
          var tail = n === 0
            ? ' Riziko je menší než max. ztráta jednoho kontraktu, takže podle pravidla neotevřeš ani jeden.'
            : ' Zaokrouhluješ vždy dolů, jinak bys riskoval víc, než sis stanovil.';
          return { type: 'num',
            q: 'Máš účet ' + K.fmt.money(acct, 0) + ' a na jeden obchod chceš riskovat nejvýš ' + r + nbsp + '%. Spread, který zvažuješ, má max. ztrátu ' + K.fmt.money(maxLoss, 0) + ' na kontrakt. Kolik kontraktů můžeš nejvýš otevřít? (celé číslo)',
            answer: n, tol: 0,
            explain: 'Riziko = ' + K.fmt.money(acct, 0) + ' × ' + r + nbsp + '% = ' + K.fmt.money(risk, 0) + '. Počet kontraktů = ' + K.fmt.num(risk, 0) + ' / ' + K.fmt.num(maxLoss, 0) + ' = ' + K.fmt.num(ratio, 2) + ' → ' + n + '.' + tail };
        } },
        { id: 'q4', type: 'gen', gen: function (rnd, K) {
          var nbsp = '\u00a0';
          var acct = rnd.step(10000, 50000, 5000), loss = rnd.pick([10, 20, 25, 40, 50, 60, 75, 80]);
          var left = K.round(acct * (100 - loss) / 100, 2), lost = K.round(acct - left, 2);
          var need = K.round(lost / left * 100, 1);
          return { type: 'num',
            q: 'Na účtu bylo ' + K.fmt.money(acct, 0) + '. Po ztrátě ' + loss + nbsp + '% na něm zbývá ' + K.fmt.money(left, 0) + '. O kolik procent musí účet vyrůst, aby se vrátil na ' + K.fmt.money(acct, 0) + '? (v %, zaokrouhli na jedno desetinné místo)',
            answer: need, tol: 0.05, unit: '%',
            explain: 'Potřebuješ vydělat ' + K.fmt.money(lost, 0) + ' ze zbylých ' + K.fmt.money(left, 0) + ': ' + K.fmt.num(lost, 0) + ' / ' + K.fmt.num(left, 0) + ' = ' + K.fmt.pct(lost / left, 1) + '. Potřebný zisk je vždy větší než ztráta, protože se počítá z menší částky.' };
        } },
        { id: 'q5', type: 'single',
          q: 'Před měsícem jsi koupil call a teď ho chceš prodat a pozici uzavřít. Jaký příkaz zadáš?',
          options: ['Prodej k uzavření (sell to close)', 'Prodej k otevření (sell to open)', 'Nákup k uzavření (buy to close)', 'Nákup k otevření (buy to open)'],
          answer: 0,
          explain: 'Koupenou opci otevřeš nákupem k otevření a zavřeš prodejem k uzavření. Prodej k otevření slouží k vypsání nové opce, tedy k otevření prodané pozice.' },
        { id: 'q6', type: 'single',
          q: 'Máš koupený put 50 na akcii a akcie nevlastníš. V den expirace akcie zavře na 49,95 $ a ty nic neuděláš. Co se stane?',
          options: ['Put se uplatní a vznikne ti krátká pozice ve 100 akciích', 'Put propadne, protože je v penězích jen o 0,05 $', 'Broker ti připíše 5 $ v hotovosti a pozice zanikne', 'Put se automaticky přesune do další expirace'],
          answer: 0,
          explain: 'Akciová opce v penězích aspoň o 0,01 $ se při expiraci automaticky uplatní: prodáš 100 akcií za 50 $. Když je nemáš, vznikne ti krátká pozice. Pokud ji nechceš, put před koncem obchodování prodej.' },
        { id: 'q7', type: 'single',
          q: 'Která z těchto opcí je podle kotace a open interest nejlikvidnější?',
          options: ['Bid 2,45 / ask 2,50, open interest 8 200', 'Bid 2,20 / ask 2,80, open interest 35', 'Bid 0,05 / ask 0,15, open interest 120', 'Bid 1,10 / ask 1,40, open interest 600'],
          answer: 0,
          explain: 'Rozpětí 0,05 $ je jen 2 % ze střední ceny a open interest 8 200 kontraktů ukazuje živý trh. U ostatních je rozpětí 24 % ze střední ceny a víc, u nejlevnější opce dokonce 100 %.' },
        { id: 'q8', type: 'single',
          q: 'Opce má kotaci bid 1,80 / ask 2,00. Chceš ji koupit za rozumnou cenu s dobrou šancí na vyplnění. Jak začneš?',
          options: ['Limitním příkazem za 1,90 $, tedy za střední cenu', 'Limitním příkazem za 2,00 $, plnění je pak jisté', 'Limitním příkazem za 1,80 $, bid je přece nákupní cena', 'Tržním příkazem, u opcí na ceně tolik nezáleží'],
          answer: 0,
          explain: 'Začni u střední ceny (1,80 + 2,00) / 2 = 1,90 $ a případně limit posouvej po pár centech. Za ask zaplatíš zbytečně o 0,10 $ víc než za střední cenu, tedy 10 $ na kontraktu. Za bid se nákup obvykle nevyplní – bid je cena, za kterou chtějí nakoupit ostatní.' },
        { id: 'q9', type: 'single',
          q: 'Prodal jsi put 50. V den expirace akcie hodinu před zavřením burzy stojí 50,03 $. Co je nejbezpečnější udělat?',
          options: ['Koupit put zpět (buy to close), i když stojí pár centů', 'Nic, put je mimo peníze, takže určitě propadne', 'Prodat další put 50 a získat víc prémie', 'Počkat do pondělí a rozhodnout se podle ceny'],
          answer: 0,
          explain: 'Při ceně těsně u striku nevíš, jestli ti put přidělí – držitelé se mohou rozhodnout i podle pohybu po zavření burzy. Zpětný nákup za pár centů riziko přišpendlení (pin risk) odstraní. V pondělí už bývá pozdě.' },
        { id: 'q10', type: 'single',
          q: 'Máš koupený call na index SPX, který při expiraci skončí v penězích o 12 bodů. Co se stane?',
          options: ['Připíše se ti 12 × 100 = 1 200 $ v hotovosti', 'Dostaneš akcie firem z indexu S&amp;P 500', 'Call propadne, indexové opce se neuplatňují', 'Zaplatíš strike × 100 a dostaneš akcie fondu ETF'],
          answer: 0,
          explain: 'Opce SPX jsou evropské a vypořádávají se v hotovosti: připíše se rozdíl mezi hodnotou indexu a strikem × 100. Žádné akcie nedostaneš ani nedodáváš.' },
        { id: 'q11', type: 'single',
          q: 'Proč je nákup levných opcí daleko mimo peníze („loterijních losů“) častou chybou začátečníků?',
          options: ['Skončí v penězích jen zřídka, takže prémie většinou propadne', 'Mají vyšší deltu než opce na penězích, a tedy vyšší riziko', 'Broker je smí kdykoli zrušit, aniž by ti cokoli vrátil', 'Ztráta u nich není omezená zaplacenou prémií'],
          answer: 0,
          explain: 'Call 115 na 30 dní stojí ' + f.money(lc115.premium) + ', ale v penězích skončí podle modelu jen asi v ' + f.pct(p115, 0) + ' případů. Nízká cena odráží nízkou šanci, ne výhodnou koupi.' },
        { id: 'q12', type: 'tf',
          q: 'Objem (volume) a otevřené pozice (open interest) jsou totéž – oba udávají, kolik kontraktů je právě otevřených.',
          answer: false,
          explain: 'Objem počítá kontrakty zobchodované během dne a každý den začíná od nuly. Open interest udává, kolik kontraktů zůstává otevřených, a aktualizuje se jednou denně.' },
        { id: 'q13', type: 'tf',
          q: 'U opce se širokým rozpětím bid–ask je tržní příkaz nejlevnější způsob, jak obchod otevřít.',
          answer: false,
          explain: 'Tržní příkaz se při nákupu vyplní za ask, nebo i hůř. Oproti střední ceně tak zaplatíš aspoň polovinu rozpětí navíc a při prodeji za bid ztratíš i druhou polovinu. Limitní příkaz kolem střední ceny bývá výrazně levnější.' },
        { id: 'q14', type: 'multi',
          q: 'Vyber všechny body, které patří do obchodního plánu sepsaného ještě před vstupem.',
          options: ['Max. ztráta a počet kontraktů', 'Cíl zisku, při kterém pozici zavřeš', 'Kdy pozici zavřeš se ztrátou', 'Do kdy nejpozději obchod ukončíš', 'Kolik kontraktů přikoupíš, když se obchod nedaří', 'Kolik obchodů musíš ještě udělat, abys ztrátu dohnal'],
          answers: [0, 1, 2, 3],
          explain: 'Plán určuje riziko, cíl zisku, výstup při ztrátě a časový stop. Přikupování ztrátové pozice a snaha ztrátu rychle dohnat jsou naopak typické chyby, kterým má plán zabránit.' }
      ]
    }
  }));
})();
