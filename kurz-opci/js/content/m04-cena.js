/*
 * Lekce 4 — Z čeho se skládá cena opce.
 * Všechny ceny v textu odpovídají K.bs (XYZ 100 $, IV 30 %, r 4 %, bez dividend, T = dny / 365),
 * takže sedí s cenovou laboratoří. Tabulky se počítají přímo zde.
 */
(function () {
  'use strict';
  var K = window.Kurz;
  var P = K.payoff;
  var f = K.fmt;
  var NB = ' ';
  var S0 = 100, IV = 0.30, R = 0.04;

  /* Pevné mezery, aby se na úzkém displeji nerozdělilo, co patří k sobě: čísla („1 415 %“, „0,33 $“),
     jednopísmenné předložky a spojky („v penězích“, „a put“), pomlčka, která nemá začínat řádek, a „× 100“.
     Jednopísmenné slovo se váže jen před slovem, číslem nebo HTML značkou, ne ve vzorcích („S − K“, „K · e“).
     Druhý průchod zachytí dvě taková slova za sebou („a v penězích“); bez lookbehindu kvůli iOS 16. */
  var ONE = /(^|[\s(„>])([ksvzouaiKSVZOUAI]) (?=[0-9A-Za-zÀ-ž„($±]|<[a-z])/g;
  function nb(x) {
    if (typeof x === 'string') {
      return x.replace(/(\d) (?=\d{3}(?!\d))/g, '$1' + NB).replace(/(\d) (?=[$%])/g, '$1' + NB)
        .replace(ONE, '$1$2' + NB).replace(ONE, '$1$2' + NB).replace(/ – /g, NB + '– ')
        .replace(/ × (?=\d)/g, ' ×' + NB);
    }
    /* Generované otázky (gen) projdou stejnou úpravou až po vygenerování. */
    if (typeof x === 'function') return function () { return nb(x.apply(this, arguments)); };
    if (Array.isArray(x)) return x.map(nb);
    if (x && typeof x === 'object') {
      var o = {};
      Object.keys(x).forEach(function (k) { o[k] = nb(x[k]); });
      return o;
    }
    return x;
  }
  /* Black–Scholes cena za akcii zaokrouhlená na centy; o = {S, iv, r} přepíše výchozí hodnoty. */
  function bs(type, strike, days, o) {
    o = o || {};
    return K.round(K.bs.price({ type: type, S: o.S == null ? S0 : o.S, K: strike, T: days / 365,
      sigma: o.iv == null ? IV : o.iv, r: o.r == null ? R : o.r }), 2);
  }
  function pl(x) {
    var v = K.round(x, 0);
    if (v === 0) return f.money(0, 0);
    return '<span class="' + (v > 0 ? 'profit' : 'loss') + '">' + f.signedMoney(v, 0) + '</span>';
  }

  /* Krok 1: cena = vnitřní + časová hodnota pro striky 90–110 (30 dní) */
  function split(type, strike) {
    var price = bs(type, strike, 30), intr = K.bs.intrinsic(type, S0, strike);
    return f.num(price) + ' = ' + f.short(intr) + ' + ' + f.num(K.round(price - intr, 2));
  }
  var rowsSplit = [90, 95, 100, 105, 110].map(function (k) {
    var row = [String(k), split('call', k), split('put', k)];
    return k === S0 ? row.map(function (c) { return '<strong>' + c + '</strong>'; }) : row;
  });

  /* Krok 3: šest faktorů — vždy změníme jen jeden vstup */
  var base = { c: bs('call', 100, 30), p: bs('put', 100, 30) };
  var divS = S0 - 1 * Math.exp(-R * 15 / 365);   // dividenda 1 $ vyplacená za 15 dní (cena akcie bez současné hodnoty dividendy)
  function factor(label, c, p) {
    function cell(x, b) { return f.num(x) + (x > b ? ' (dražší)' : (x < b ? ' (levnější)' : '')); }
    return [label, cell(c, base.c), cell(p, base.p)];
  }
  var rowsFactors = [
    ['Výchozí stav', f.num(base.c), f.num(base.p)],
    factor('XYZ vzroste na 105 $', bs('call', 100, 30, { S: 105 }), bs('put', 100, 30, { S: 105 })),
    factor('Strike 105 místo 100', bs('call', 105, 30), bs('put', 105, 30)),
    factor('60 dní místo 30', bs('call', 100, 60), bs('put', 100, 60)),
    factor('IV 40 % místo 30 %', bs('call', 100, 30, { iv: 0.40 }), bs('put', 100, 30, { iv: 0.40 })),
    factor('Sazba 5 % místo 4 %', bs('call', 100, 30, { r: 0.05 }), bs('put', 100, 30, { r: 0.05 })),
    factor('Dividenda 1 $ před expirací', bs('call', 100, 30, { S: divS }), bs('put', 100, 30, { S: divS }))
  ];

  /* Krok 4: rozpad časové hodnoty callu 100 */
  var c90 = bs('call', 100, 90), c60 = bs('call', 100, 60), c30 = bs('call', 100, 30), c7 = bs('call', 100, 7);
  function decay(label, lost, days) { return [label, f.money(lost), f.money(K.round(lost / days, 2))]; }
  var rowsDecay = [
    decay('z 90 na 60 dní', K.round(c90 - c60, 2), 30),
    decay('z 60 na 30 dní', K.round(c60 - c30, 2), 30),
    decay('posledních 30' + NB + 'dní', c30, 30),
    decay('z toho posledních 7' + NB + 'dní', c7, 7)
  ];

  /* Krok 5: cena podle IV */
  var rowsIV = [0.15, 0.30, 0.45, 0.60].map(function (v) {
    return [f.pct(v, 0), f.money(bs('call', 100, 30, { iv: v })), f.money(bs('put', 100, 30, { iv: v }))];
  });

  /* Krok 8: levná vs. dražší opce (modelové prémie, 30 dní) */
  var o30 = { S: S0, iv: IV, days: 30, r: R };
  var call100 = P.bsLeg('call', 'long', 100, o30);   // 3,59 $
  var call110 = P.bsLeg('call', 'long', 110, o30);   // 0,66 $
  function outcome(leg, S) {
    var x = P.pnlAtExpiry([leg], S), cost = leg.premium * 100;
    return pl(x) + '<br><small>' + f.signed(x / cost * 100, 0) + NB + '%</small>';
  }
  var rowsCheap = [100, 105, 110, 115, 120].map(function (S) {
    return [S + ' $', outcome(call100, S), outcome(call110, S)];
  });

  K.addModule(nb({
    id: 'cena',
    order: 4,
    part: 'B',
    title: 'Z čeho se skládá cena opce',
    subtitle: 'Vnitřní a časová hodnota, čas, volatilita a model',
    minutes: 25,
    intro: '<p>Proč stojí jeden call 3,59 $ a jiný jen 0,66 $? Rozložíš cenu opce na části, uvidíš, co s ní hýbe, a pochopíš, jak ji počítá model. Čísla platí pro XYZ za 100 $, volatilitu (IV) 30 % a sazbu 4 %; ceny jsou za akcii, pokud není uvedeno jinak.</p>',
    goals: [
      'Rozložíš cenu opce na vnitřní a časovou hodnotu',
      'Poznáš šest faktorů, které hýbou cenou callu a putu',
      'Pochopíš, proč časová hodnota mizí čím dál rychleji',
      'Uvidíš, proč volatilita zdražuje call i put',
      'Zjistíš, jak cenu počítá Black–Scholesův model a co je parita put–call',
      'Naučíš se, proč levná opce není automaticky výhodná'
    ],
    steps: [
      {
        title: 'Vnitřní a časová hodnota',
        blocks: [
          { type: 'text', html: '<p>Cenu každé opce můžeš rozložit na dvě části. <span class="term" data-term="vnitrni-hodnota">Vnitřní hodnota</span> je to, co by opce vynesla, kdybys ji uplatnil hned: u callu <span class="nowrap">max(S − K; 0)</span>, u putu <span class="nowrap">max(K − S; 0)</span>. Všechno, co platíš navíc, je <span class="term" data-term="casova-hodnota">časová hodnota</span> – cena za šanci, že se do expirace ještě něco stane.</p>' },
          { type: 'formula', html: 'Prémie = vnitřní hodnota + časová hodnota' },
          { type: 'callout', variant: 'example', html: '<p>XYZ stojí 100 $. Call se strikem 95 $ a expirací za 30 dní stojí 6,65 $. Vnitřní hodnota je 100 − 95 = 5,00 $, časová hodnota je zbytek: 6,65 − 5,00 = <strong>1,65 $</strong>. Za kontrakt tedy platíš 665 $, z toho 165 $ za čas.</p>' },
          { type: 'text', html: '<p>Opce <span class="term" data-term="atm">na penězích</span> a <span class="term" data-term="otm">mimo peníze</span> žádnou vnitřní hodnotu nemají, takže celá jejich cena je časová hodnota. Call 110 za 0,66 $ je čistá sázka na to, že XYZ do 30 dní vyroste nad 110 $. V okamžiku expirace časová hodnota zmizí úplně a cena opce se rovná přesně její vnitřní hodnotě – u opce mimo peníze tedy nule.</p>' },
          { type: 'table', caption: 'XYZ za 100 $, 30 dní do expirace: cena = vnitřní + časová hodnota (v $ za akcii)', head: ['Strike', 'Call', 'Put'], num: [0, 1, 2], rows: rowsSplit,
            note: 'Časová hodnota je největší u striku 100, tedy na penězích. Směrem do peněz i mimo peníze klesá.' },
          { type: 'check', question: { type: 'num', q: 'XYZ klesla na 96 $. Put 100 s expirací za 30 dní teď stojí 5,51 $. Kolik z jeho ceny tvoří časová hodnota? (v $ za akcii)', answer: 1.51, tol: 0.01, unit: '$',
            explain: 'Vnitřní hodnota putu = 100 − 96 = 4,00 $. Časová hodnota = 5,51 − 4,00 = 1,51 $. Pozor na směr: u putu se počítá strike minus cena akcie.' } }
        ]
      },
      {
        title: 'Cenová laboratoř',
        blocks: [
          { type: 'text', html: '<p>Teď si rozklad ceny vyzkoušíš sám na callu 95. Laboratoř počítá cenu stejným modelem, ze kterého pocházejí čísla v celé lekci; seznámíš se s ním v šestém kroku. Pruh ukazuje, kolik z ceny je vnitřní a kolik časová hodnota.</p>' +
            '<p>Graf porovnává cenu opce dnes s její hodnotou při expiraci (hokejkou). Svislá mezera mezi oběma čarami je právě časová hodnota.</p>' },
          { type: 'widget', name: 'pricelab', config: { type: 'call', S: 100, K: 95, days: 30, iv: 0.30, r: 0.04, controls: ['S'], show: { split: true, greeks: false, chart: 'price' }, ranges: { S: [70, 130] } },
            caption: 'Posouvej cenu XYZ a sleduj, jak se mění poměr vnitřní a časové hodnoty. Pak splň tři úkoly pod laboratoří.' },
          { type: 'steps', items: [
            '<p>Posuň cenu XYZ na 120 $. Call 95 je hluboko v penězích. Jakou část ceny tvoří časová hodnota?</p>',
            '<p>Posuň cenu na 80 $. Opce je hluboko mimo peníze. Kolik teď stojí?</p>',
            '<p>Najdi cenu akcie, při které je časová hodnota největší.</p>'
          ] },
          { type: 'reveal', label: 'Ukaž, co jsi měl vidět', html: '<p>Při 120 $ stojí call 25,32 $: 25,00 $ je vnitřní hodnota a jen 0,32 $ časová. Hluboko v penězích se opce chová skoro jako akcie. Těch 32 centů je mimochodem hlavně úrok ze striku (0,31 $) – kupující callu platí za akcie až při uplatnění.</p>' +
            '<p>Při 80 $ stojí call jen 0,07 $. Celá cena je časová hodnota, ale je malá, protože šance, že se XYZ do měsíce vrátí nad 95 $, je mizivá.</p>' +
            '<p>Nejvíc časové hodnoty má opce na penězích: při ceně XYZ 95 $ je to 3,41 $.</p>' },
          { type: 'text', html: '<p>Proč právě na penězích? Tam je výsledek nejistější: i malý pohyb rozhoduje, jestli opce skončí v penězích, nebo propadne. Hluboko v penězích je skoro jisté, že opce hodnotu mít bude, hluboko mimo peníze zase, že ji mít nebude. A za téměř jistý výsledek se nic navíc neplatí.</p>' }
        ]
      },
      {
        title: 'Šest faktorů ceny',
        blocks: [
          { type: 'text', html: '<p>Cenu opce určuje šest vstupů. Strike a expiraci dává kontrakt, zbylé čtyři přináší trh: cenu akcie, volatilitu (IV – jak silně podle trhu bude cena akcie kolísat), úrokovou sazbu a dividendy. Tabulka ukazuje, co se stane s callem a putem 100, když změníš vždy jen jeden z nich.</p>' },
          { type: 'table', caption: 'XYZ za 100 $, strike 100, 30 dní, IV 30 %, sazba 4 % (cena v $ za akcii)', head: ['Co se změní', 'Call 100', 'Put 100'], num: [1, 2], rows: rowsFactors,
            note: 'Dividenda: XYZ vyplatí 1 $ na akcii zhruba v polovině doby do expirace.' },
          { type: 'text', html: '<ul>' +
            '<li><strong>Cena akcie:</strong> call je právo koupit, takže s dražší akcií roste. Put je právo prodat a s dražší akcií ztrácí.</li>' +
            '<li><strong>Strike:</strong> právo koupit levněji má větší hodnotu, proto je call s nižším strikem dražší. U putu je cennější právo prodat dráž, tedy vyšší strike.</li>' +
            '<li><strong>Čas:</strong> víc času znamená víc příležitostí k velkému pohybu. Opce s delší expirací je dražší – u callu i putu.</li>' +
            '<li><strong>Volatilita (IV):</strong> čím víc akcie kolísá, tím větší je šance na velký pohyb. Ztráta kupujícího je přitom omezená prémií, takže rozkmit zdražuje obě opce.</li>' +
            '<li><strong>Úroková sazba:</strong> s callem platíš strike až později a peníze ti mezitím vydělávají úrok, call proto mírně zdraží. U putu dostaneš peníze za prodej až později, takže mírně zlevní.</li>' +
            '<li><strong>Dividendy:</strong> v <span class="term" data-term="ex-dividend">ex-dividendový den</span> akcie zlevní zhruba o dividendu, kterou držitel opce nedostane. Call proto zlevní, put zdraží.</li>' +
            '</ul>' },
          { type: 'callout', variant: 'key', html: '<p>Čas a volatilita zdražují call i put zároveň. Cena akcie, strike, sazba i dividendy působí na call a put opačně. U opcí s blízkou expirací hýbou cenou nejvíc cena akcie, čas a volatilita; vliv sazby je v řádu centů.</p>' }
        ]
      },
      {
        title: 'Čas: rozpad časové hodnoty',
        blocks: [
          { type: 'text', html: '<p>Časová hodnota se s blížící expirací ztrácí, ale ne rovnoměrně: nejdřív pomalu, na konci čím dál rychleji. Když se cena XYZ ani volatilita nemění, stojí call 100 při 90 dnech do expirace 6,41 $, při 60 dnech 5,17 $, při 30 dnech 3,59 $, týden před expirací 1,70 $ a den před ní 0,63 $.</p>' },
          { type: 'table', caption: 'Kolik call 100 ztratí, když XYZ zůstane na 100 $ (IV 30 %, v $ za akcii)', head: ['Období', 'Call ztratí', 'Průměrně za den'], num: [1, 2], rows: rowsDecay },
          { type: 'text', html: '<p>Za posledních 30 dní ztratí call víc (3,59 $) než za předchozích 60 dní dohromady (2,82 $). Když ho koupíš 90 dní před expirací a akcie se nepohne, víc než polovinu ceny ztratíš až v posledním měsíci.</p>' +
            '<p>Proč? Cena opce na penězích roste zhruba s <strong>odmocninou</strong> zbývajícího času. Čtyřikrát kratší čas proto znamená zhruba poloviční cenu: call 100 s 28 dny stojí 3,46 $, se 7 dny 1,70 $. Stejně se chová i rozkmit ceny akcie – za čtyřikrát delší dobu se akcie typicky pohne jen zhruba dvakrát víc.</p>' },
          { type: 'widget', name: 'pricelab', config: { type: 'call', S: 100, K: 100, days: 60, iv: 0.30, r: 0.04, controls: ['days', 'K'], show: { split: true, greeks: ['theta'], chart: 'time' }, ranges: { days: [0, 90], K: [80, 120] } },
            caption: 'Posouvej počet dní k nule a sleduj, jak se pokles ceny zrychluje. Pak nastav strike 110 a porovnej opci mimo peníze s opcí na penězích.' },
          { type: 'text', html: '<p>Laboratoř ukazuje i <span class="term" data-term="theta">thétu</span> – o kolik opce zlevní za jeden den, když se nic jiného nezmění. U callu 100 je to 30 dní před expirací asi 0,06 $ denně, týden před expirací 0,12 $ a den před ní 0,32 $. Během posledního dne se tempo dál zrychluje, takže call do expirace ztratí celých 0,63 $. Podrobně thétu probereme v příští lekci.</p>' +
            '<p>Opce mimo peníze ztrácí hodnotu jinak. Call 110 stojí 30 dní před expirací 0,66 $, dva týdny před ní 0,14 $ a týden před ní už jen 0,02 $. Většinu ceny ztratí dřív, protože šance, že se XYZ dostane nad 110 $, s každým dnem rychle mizí.</p>' },
          { type: 'check', question: { type: 'single', q: 'Koupíš call 100 s expirací za 90 dní a XYZ se pak vůbec nepohne. Kdy opce ztratí nejvíc hodnoty?', options: ['V posledním měsíci před expirací', 'V prvním měsíci po nákupu', 'Ve všech třech měsících stejně', 'Dokud se akcie nepohne, neztratí nic'], answer: 0,
            explain: 'Rozpad časové hodnoty se zrychluje: z 90 na 60 dní ztratí call 1,24 $, z 60 na 30 dní 1,58 $ a za poslední měsíc celých 3,59 $.' } },
          { type: 'callout', variant: 'warn', title: 'Co to znamená pro kupujícího', html: '<p>Čas hraje proti kupujícímu opce. Když koupíš opci s blízkou expirací a akcie se pár týdnů nepohne, ztratíš peníze, i kdyby se tvůj odhad směru nakonec potvrdil. Delší expirace stojí víc, ale denně ztrácí pomaleji a dává tvé předpovědi víc času.</p>' }
        ]
      },
      {
        title: 'Volatilita zdražuje opce',
        blocks: [
          { type: 'text', html: '<p><span class="term" data-term="volatilita">Volatilita</span> říká, jak divoce cena akcie kolísá. Pro cenu opce je důležitá ta, kterou trh čeká do budoucna – <span class="term" data-term="iv">implikovaná volatilita (IV)</span>. IV 30 % zjednodušeně znamená, že trh čeká typický pohyb ceny akcie za rok zhruba o ±30 %. Podrobně ji rozebereme v lekci 6, teď nás zajímá jen její vliv na cenu opce.</p>' },
          { type: 'callout', variant: 'example', title: 'Myšlenkový pokus', html: '<p>Dvě akcie stojí 100 $. Klidná za měsíc skončí buď na 90 $, nebo na 110 $, divoká buď na 80 $, nebo na 120 $ – obě možnosti mají pravděpodobnost 50 %. Průměrná cena je u obou stejná, 100 $.</p>' +
            '<p>Call 100 na klidnou akcii vyplatí v průměru 0,5 × 10 = 5 $, na divokou 0,5 × 20 = 10 $. U putu 100 vyjde totéž. Opce z velkého pohybu ve svůj prospěch vydělá hodně, a když se akcie pohne opačně, ztratí jen to, co stála.</p>' },
          { type: 'table', caption: 'Call a put 100, XYZ za 100 $, 30 dní: cena za akcii podle IV', head: ['IV', 'Call 100', 'Put 100'], num: [0, 1, 2], rows: rowsIV },
          { type: 'text', html: '<p>U opcí na penězích roste cena s volatilitou téměř přímo úměrně: každých 15 bodů IV přidá zhruba 1,71 $. U opcí mimo peníze je vliv relativně ještě větší – call 110 stojí při IV 30 % 0,66 $, ale při IV 45 % už 1,88 $, skoro trojnásobek.</p>' },
          { type: 'widget', name: 'pricelab', config: { type: 'call', S: 100, K: 100, days: 30, iv: 0.30, r: 0.04, controls: ['type', 'iv'], show: { split: true, greeks: false, chart: 'iv' }, ranges: { iv: [0.10, 0.80] } },
            caption: 'Posouvej implikovanou volatilitu a sleduj cenu callu. Pak přepni na put – volatilita zdražuje obě opce.' },
          { type: 'check', question: { type: 'single', q: 'Před důležitým oznámením vzroste IV akcie XYZ z 30 % na 45 %. Cena akcie ani nic jiného se nezmění. Co se stane s callem 100 a putem 100?', options: ['Oba zdraží', 'Call zdraží, put zlevní', 'Call zlevní, put zdraží', 'Ceny se nezmění'], answer: 0,
            explain: 'Vyšší volatilita znamená větší šanci na velký pohyb oběma směry, a to se hodí callu i putu. Call 100 (30 dní) by zdražil z 3,59 na 5,30 $ a put 100 z 3,26 na 4,97 $.' } },
          { type: 'callout', variant: 'info', html: '<p>Po oznámení se IV často zase propadne a opce zlevní, i když se akcie pohne správným směrem. Tomu se říká <span class="term" data-term="iv-crush">propad IV (IV crush)</span> a vrátíme se k němu v lekci 6.</p>' }
        ]
      },
      {
        title: 'Jak cenu počítá model',
        blocks: [
          { type: 'text', html: '<p>Jak se ze šesti faktorů stane jedna cena? Nejznámější odpověď dává <span class="term" data-term="black-scholes">Black–Scholesův model</span> z roku 1973. Představ si, že model projde obrovské množství možných cest, kudy se cena akcie může do expirace vydat. Pro každou spočítá, kolik opce na konci vyplatí, výsledky zprůměruje a přepočítá na dnešní peníze.</p>' },
          { type: 'formula', html: 'Cena opce = f(S, K, T, σ, r, q)', note: 'S = cena akcie, K = strike, T = čas do expirace v letech (dny / 365), σ = volatilita, r = bezriziková úroková sazba, q = dividendový výnos' },
          { type: 'text', html: '<p>Pět vstupů znáš, nebo je snadno zjistíš: cenu akcie vidíš na trhu, strike a expiraci určuje kontrakt, sazbu a očekávané dividendy zjistíš. Neznámá je jen <strong>budoucí volatilita</strong>. Proto to v praxi funguje obráceně: cenu opce určí trh nabídkou a poptávkou a z ní se modelem dopočítá, jakou volatilitu trh čeká. To je implikovaná volatilita z předchozího kroku.</p>' +
            '<p>Zajímavé je, co v modelu chybí: očekávaný růst akcie. Cena opce nezávisí na tom, jestli ty nebo analytici čekáte, že akcie poroste. Model nesází na směr, oceňuje jen to, jak velké pohyby jsou pravděpodobné.</p>' },
          { type: 'callout', variant: 'warn', title: 'Kde model neplatí přesně', html: '<ul>' +
            '<li><strong>Stálá volatilita.</strong> Model předpokládá, že volatilita zůstane do expirace stejná. Ve skutečnosti se mění a každý strike i expirace mají na trhu trochu jinou IV.</li>' +
            '<li><strong>Žádné skoky.</strong> Cena se v modelu pohybuje plynule a extrémní pohyby jsou vzácné. Skutečné trhy občas skočí, třeba po výsledcích nebo v krizi, a velké pohyby přicházejí častěji, než model čeká.</li>' +
            '<li><strong>Evropská opce.</strong> Model počítá s <span class="term" data-term="evropska-opce">evropskou opcí</span>, kterou lze uplatnit jen při expiraci. Akciové opce v USA jsou <span class="term" data-term="americka-opce">americké</span>, proto se pro ně v praxi používají upravené modely. U většiny opcí je ale rozdíl malý.</li>' +
            '</ul>' },
          { type: 'callout', variant: 'info', html: '<p>Fischer Black, Myron Scholes a Robert Merton publikovali své práce v roce 1973 – ve stejném roce, kdy v Chicagu zahájila obchodování burza Cboe, první burza se standardizovanými opcemi. Scholes a Merton za ně v roce 1997 dostali Nobelovu cenu za ekonomii; Black se jí nedožil.</p>' }
        ]
      },
      {
        title: 'Parita put–call',
        blocks: [
          { type: 'text', html: '<p>Ceny callu a putu se stejným strikem a expirací na sobě nejsou nezávislé. Svazuje je jednoduchý vztah – <span class="term" data-term="parita">parita <span class="nowrap">put–call</span></span>. V přesné podobě platí pro evropské opce na akcie bez dividend.</p>' },
          { type: 'formula', html: 'C − P = S − K · e<sup>−r·T</sup>', note: 'C = cena callu, P = cena putu (stejný strike K i expirace), S = cena akcie, <span class="nowrap">K · e<sup>−r·T</sup></span> = dnešní hodnota striku, který zaplatíš až při expiraci' },
          { type: 'callout', variant: 'example', title: 'Ověř si to na číslech', html: '<p>Call 100 (30 dní) stojí 3,59 $, put 100 stojí 3,26 $. Levá strana: 3,59 − 3,26 = 0,33 $. Pravá strana: 100 − <span class="nowrap">100 · e<sup>−0,04 · 30/365</sup></span> = 100 − 99,67 = 0,33 $. Sedí to.</p>' },
          { type: 'text', html: '<p>Odkud parita pochází? Kup call 100 a prodej put 100 se stejnou expirací. Při expiraci akcie za 100 $ koupíš tak jako tak: nad 100 $ uplatníš call, pod 100 $ ti přidělí put. Dvojice se tedy chová jako akcie, kterou zaplatíš až při expiraci – říká se jí <strong>syntetická akcie</strong>. Rozdíl C − P proto musí odpovídat ceně akcie minus dnešní hodnota striku.</p>' +
            '<p>Kdyby se ceny od parity odchýlily, obchodníci by levnější stranu koupili, dražší prodali a inkasovali zisk bez rizika. Tomu se říká <strong>arbitráž</strong>. Velcí obchodníci a tvůrci trhu (market makers), tedy firmy, které na burze stále nabízejí opce k nákupu i prodeji, to dělají automaticky a ve velkém. Odchylky proto zmizí dřív, než si jich všimneš.</p>' },
          { type: 'reveal', label: 'Ukaž příklad arbitráže', html: '<p>Představ si, že by put 100 stál jen 3,00 $ místo 3,26 $. Koupíš akcii za 100 $, koupíš put za 3,00 $ a prodáš call za 3,59 $. Zaplatíš 99,41 $.</p>' +
            '<p>Při expiraci akcii prodáš přesně za 100 $: pod 100 $ uplatníš put, nad 100 $ ti přidělí call. Kdyby sis 99,41 $ na 30 dní půjčil za 4 % ročně, vrátíš 99,74 $. Bez jakéhokoli rizika ti zbude 0,26 $ na akcii, tedy 26 $ na kontrakt.</p>' },
          { type: 'text', html: '<p>Parita má i praktické důsledky:</p><ul>' +
            '<li>Call na penězích stojí o něco víc než put na penězích (u akcie bez dividend). Rozdíl je úrok ze striku – u XYZ 0,33 $ na 30 dní.</li>' +
            '<li>Akcie + koupený put mají stejný výplatní diagram jako koupený call + hotovost ve výši striku. Proto ochranný put z minulé lekce vypadal jako call.</li>' +
            '<li>Když znáš cenu callu, umíš dopočítat cenu putu se stejným strikem a expirací, a naopak.</li>' +
            '</ul><p>U akcií s dividendou se od S odečte ještě dnešní hodnota dividend a u amerických opcí platí parita jen přibližně. Myšlenka zůstává stejná.</p>' }
        ]
      },
      {
        title: 'Levná ≠ výhodná',
        blocks: [
          { type: 'text', html: '<p>Začátečníky často lákají levné opce. Call 110 na XYZ stojí 0,66 $, tedy 66 $ za kontrakt, zatímco call 100 stojí 3,59 $ (359 $ za kontrakt). Za cenu jednoho callu 100 tak koupíš pět callů 110 a ještě ti zbude. Vypadá to výhodně, jenže cena odráží, jak pravděpodobné je, že se opce vyplatí.</p>' +
            '<p>Aby call 110 při expiraci vydělal, musí XYZ do 30 dní vyrůst nad 110,66 $, tedy o víc než 10 %. <span class="term" data-term="ocekavany-pohyb">Očekávaný pohyb</span> XYZ za 30 dní je přitom při IV 30 % zhruba ±8,60 $ (jak se počítá, uvidíš v lekci 6). Callu 100 stačí růst nad 103,59 $. Podle modelu skončí call 110 v zisku zhruba ve 12 % případů, call 100 asi ve 34 %.</p>' },
          { type: 'table', caption: 'Zisk nebo ztráta na kontrakt při expiraci (pod částkou výnos z vložené prémie)', head: ['XYZ při<br>expiraci', 'Call 100<br>za ' + f.money(call100.premium), 'Call 110<br>za ' + f.money(call110.premium)], num: [0, 1, 2], rows: rowsCheap },
          { type: 'text', html: '<p>Levná opce mimo peníze se chová jako los: většinou propadne celá, výjimečně vydělá mnohonásobek. Opce na penězích vydělává častěji, ale méně. Ani jedna není automaticky „lepší“ – model obě oceňuje tak, aby si cena a šance odpovídaly.</p>' },
          { type: 'callout', variant: 'key', html: '<p>Levná ≠ výhodná. Nízká cena opce jen odráží nízkou pravděpodobnost výplaty. Jestli je opce levná, nebo drahá, neurčuje její cena v dolarech, ale srovnání s tím, jak velký pohyb akcie je reálný. To měří implikovaná volatilita – k ní se vrátíme v lekci 6.</p>' }
        ]
      }
    ],
    summary: [
      'Cena opce = vnitřní hodnota + časová hodnota. Opce na penězích a mimo peníze mají jen časovou hodnotu; při expiraci zbude jen vnitřní hodnota.',
      'Cena akcie, strike, sazba i dividendy působí na call a put opačně; delší čas a vyšší volatilita zdražují obě opce.',
      'Časová hodnota mizí nerovnoměrně: opce na penězích ztrácí nejvíc v posledních týdnech. Její cena roste zhruba s odmocninou času.',
      'Vyšší volatilita zdražuje call i put, protože opce vydělá na velkém pohybu a ztratí nejvýš prémii.',
      'Black–Scholesův model počítá cenu ze šesti vstupů. Jediná neznámá je volatilita, proto se z tržních cen dopočítává implikovaná volatilita.',
      'Parita put–call (C − P = S − K · e<sup>−r·T</sup>) svazuje ceny callu a putu; jinak by šlo vydělat bez rizika.',
      'Levná opce je levná, protože se pravděpodobně nevyplatí. Cena odráží pravděpodobnost i velikost výplaty.'
    ],
    quiz: {
      pool: [
        { id: 'q1', type: 'gen', gen: function (rnd, K) {
          var nbsp = ' ';
          var isCall = rnd() < 0.5;
          var s = rnd.step(60, 150, 5), d = rnd.pick([-10, -5, 0, 5, 10]), k = s + d;
          var intr = isCall ? Math.max(s - k, 0) : Math.max(k - s, 0);
          var dist = Math.abs(d);
          var tv = dist === 0 ? rnd.step(2, 5, 0.05) : (dist === 5 ? rnd.step(1, 2.5, 0.05) : rnd.step(0.3, 1.2, 0.05));
          var price = K.round(intr + tv, 2);
          var a = isCall ? s : k, b = isCall ? k : s;
          return { type: 'num',
            q: 'Akcie stojí ' + K.fmt.short(s) + nbsp + '$. ' + (isCall ? 'Call' : 'Put') + ' se strikem ' + K.fmt.short(k) + nbsp + '$ stojí ' + K.fmt.money(price) + '. Kolik z jeho ceny tvoří časová hodnota? (v $ za akcii)',
            answer: K.round(tv, 2), tol: 0.01, unit: '$',
            explain: 'Vnitřní hodnota ' + (isCall ? 'callu = <span class="nowrap">max(S − K; 0)</span>' : 'putu = <span class="nowrap">max(K − S; 0)</span>') + ' = <span class="nowrap">max(' + K.fmt.short(a) + ' − ' + K.fmt.short(b) + '; 0)</span> = ' + K.fmt.money(intr) +
              '. Časová hodnota = cena − vnitřní hodnota = ' + K.fmt.num(price) + ' − ' + K.fmt.num(intr) + ' = ' + K.fmt.money(tv) + '.' +
              (intr === 0 ? ' Opce není v penězích, takže celá její cena je časová hodnota.' : '') };
        } },
        { id: 'q2', type: 'gen', gen: function (rnd, K) {
          var nbsp = ' ';
          var k = rnd.pick([90, 95, 100, 105, 110]), days = rnd.pick([30, 45, 60, 90]);
          var c = K.round(K.bs.priceDays('call', 100, k, days, 0.3, 0.04), 2);
          var pv = K.round(k * Math.exp(-0.04 * days / 365), 2);
          var p = K.round(c - 100 + pv, 2);
          return { type: 'num',
            q: 'XYZ stojí 100' + nbsp + '$. Call se strikem ' + k + nbsp + '$ a expirací za ' + days + ' dní stojí ' + K.fmt.money(c) + '. Dnešní hodnota striku (<span class="nowrap">K · e<sup>−r·T</sup></span>) je ' + K.fmt.money(pv) + '. Kolik má podle parity put–call stát put ' + k + ' se stejnou expirací? (v $ za akcii, na 2 desetinná místa)',
            answer: p, tol: 0.01, unit: '$',
            explain: 'Z parity C − P = S − <span class="nowrap">K · e<sup>−r·T</sup></span> plyne P = C − S + <span class="nowrap">K · e<sup>−r·T</sup></span> = ' + K.fmt.num(c) + ' − 100 + ' + K.fmt.num(pv) + ' = ' + K.fmt.money(p) + '.' };
        } },
        { id: 'q3', type: 'gen', gen: function (rnd, K) {
          var nbsp = ' ';
          var s = rnd.pick([40, 50, 80, 100, 120, 160, 200]), up = rnd.pick([5, 10, 15]), days = rnd.pick([30, 45, 60]);
          var k = K.round(s * (100 + up) / 100, 2);
          var prem = K.round(K.bs.priceDays('call', s, k, days, 0.3, 0.04), 2);
          /* Přesný výsledek může končit pětkou na třetím místě (44,69 / 40 → 11,725 %). Plovoucí čárka ho
             spočítá jako 11,72499…, takže drobná korekce zajistí běžné zaokrouhlení nahoru (11,73 %). */
          var be = K.round(k + prem, 2), pct = K.round((be - s) / s * 100 + 1e-9, 2);
          return { type: 'num',
            q: 'Akcie stojí ' + K.fmt.short(s) + nbsp + '$. Call se strikem ' + K.fmt.short(k) + nbsp + '$ a expirací za ' + days + ' dní stojí ' + K.fmt.money(prem) + '. O kolik procent musí akcie do expirace vyrůst, abys byl v bodě zvratu? (v %, na 2 desetinná místa)',
            answer: pct, tol: 0.01, unit: '%',
            explain: 'Bod zvratu = strike + prémie = ' + K.fmt.short(k) + ' + ' + K.fmt.num(prem) + ' = ' + K.fmt.money(be) + '. Potřebný růst = (' + K.fmt.num(be) + ' − ' + K.fmt.short(s) + ') / ' + K.fmt.short(s) + ' × 100 = ' + K.fmt.num(pct) + nbsp + '%.' };
        } },
        { id: 'q4', type: 'gen', gen: function (rnd, K) {
          var F = [
            { t: 'vzroste cena akcie', c: 0, p: 1, w: 'Call je právo koupit, takže s dražší akcií roste. Put je právo prodat, takže s dražší akcií ztrácí.' },
            { t: 'vzroste implikovaná volatilita', c: 0, p: 0, w: 'Větší rozkmit zvyšuje šanci na velký pohyb, ze kterého těží call i put. Volatilita proto zdražuje obě opce.' },
            { t: 'vzroste úroková sazba', c: 0, p: 1, w: 'S callem platíš strike až později a peníze mezitím vydělávají úrok, call proto mírně zdraží. Put mírně zlevní, protože peníze za prodej dostaneš později.' },
            { t: 'firma oznámí vyšší dividendu vyplácenou před expirací', c: 1, p: 0, w: 'V ex-dividendový den akcie zlevní zhruba o dividendu, kterou držitel opce nedostane. Call proto zlevní a put zdraží.' },
            { t: 'uplyne týden', c: 1, p: 1, w: 'S ubývajícím časem klesá časová hodnota callu i putu. Rozpad časové hodnoty pracuje proti každému kupujícímu opce.' }
          ];
          var x = rnd.pick(F), isCall = rnd() < 0.5;
          return { type: 'single', q: 'Vše ostatní zůstane stejné, jen ' + x.t + '. Co se stane s cenou ' + (isCall ? 'callu' : 'putu') + '?',
            options: ['Zdraží', 'Zlevní', 'Nezmění se'], answer: isCall ? x.c : x.p, explain: x.w };
        } },
        { id: 'q5', type: 'single', q: 'Z čeho se skládá cena opce mimo peníze (OTM)?', options: ['Jen z časové hodnoty', 'Jen z vnitřní hodnoty', 'Z vnitřní i časové hodnoty', 'Z rozdílu mezi strikem a cenou akcie'], answer: 0,
          explain: 'Opce mimo peníze nemá vnitřní hodnotu, takže celá prémie je časová hodnota – cena za šanci, že se do expirace dostane do peněz.' },
        { id: 'q6', type: 'single', q: 'Opce na penězích má 60 dní do expirace. Jak se zhruba změní její cena, když do expirace bude zbývat 15 dní a nic jiného se nezmění?', options: ['Klesne zhruba na polovinu', 'Klesne zhruba na čtvrtinu', 'Klesne zhruba na tři čtvrtiny', 'Klesne zhruba na osminu'], answer: 0,
          explain: 'Cena opce na penězích roste zhruba s odmocninou času: √(15/60) = √0,25 = 0,5. Call 100 na XYZ stojí při 60 dnech 5,17 $ a při 15 dnech 2,51 $. Kdo počítá lineárně (čtvrtina času = čtvrtina ceny), cenu podcení.' },
        { id: 'q7', type: 'single', q: 'XYZ stojí 100 $. Který z callů se stejnou expirací má největší časovou hodnotu?', options: ['Call 100', 'Call 90', 'Call 110', 'Call 80'], answer: 0,
          explain: 'Časová hodnota je největší na penězích, kde je výsledek nejistější. Při 30 dnech má call 100 časovou hodnotu 3,59 $, call 90 jen 0,70 $ a call 110 0,66 $.' },
        { id: 'q8', type: 'single', q: 'Proč vyšší volatilita zdražuje call i put zároveň?', options: ['Velký pohyb opci hodně vynese, ztráta je omezená prémií', 'Volatilní akcie v průměru rostou rychleji než klidné', 'Vyšší volatilita zvyšuje úrokové sazby na trhu', 'Burza při vyšší volatilitě zvedá poplatky za obchod'], answer: 0,
          explain: 'Držitel opce těží z velkého pohybu ve svůj prospěch, a když se akcie pohne opačně, ztratí nejvýš prémii. Větší rozkmit proto zvyšuje průměrnou výplatu callu i putu.' },
        { id: 'q9', type: 'multi', q: 'Vyber všechny změny, po kterých put (při jinak stejných podmínkách) zdraží.', options: ['Akcie zlevní', 'Vzroste implikovaná volatilita', 'Ubude času do expirace', 'Vzroste úroková sazba', 'Firma zvýší dividendu vyplácenou před expirací'], answers: [0, 1, 4],
          explain: 'Put zdražuje, když akcie klesá, když roste volatilita a když firma vyplatí vyšší dividendu (akcie o ni v ex-dividendový den zlevní). Ubývající čas a vyšší sazba put naopak zlevňují.' },
        { id: 'q10', type: 'single', q: 'Který vstup Black–Scholesova modelu nelze přímo zjistit z trhu ani z kontraktu?', options: ['Budoucí volatilita akcie', 'Současná cena akcie', 'Realizační cena (strike)', 'Doba do expirace'], answer: 0,
          explain: 'Cenu akcie vidíš na trhu, strike a expiraci určuje kontrakt. Budoucí volatilitu nezná nikdo – proto se z tržní ceny opce zpětně dopočítává implikovaná volatilita.' },
        { id: 'q11', type: 'single', q: 'Které tvrzení o Black–Scholesově modelu je pravdivé?', options: ['Počítá se stálou volatilitou, která ve skutečnosti kolísá', 'Předpovídá, kterým směrem se cena akcie pohne', 'Platí přesně i pro americké opce na akcie s dividendou', 'Cena opce v něm závisí na očekávaném růstu akcie'], answer: 0,
          explain: 'Model předpokládá stálou volatilitu a plynulý pohyb ceny, což ve skutečnosti platí jen přibližně. Směr nepředpovídá a očekávaný růst akcie v něm vůbec nefiguruje.' },
        { id: 'q12', type: 'single', q: 'XYZ stojí přesně 100 $, firma nevyplácí dividendy a úrokové sazby jsou kladné. Co podle parity put–call platí pro call 100 a put 100 se stejnou expirací?', options: ['Call je o něco dražší než put', 'Put je o něco dražší než call', 'Oba stojí přesně stejně', 'Který je dražší, určuje volatilita'], answer: 0,
          explain: 'C − P = S − <span class="nowrap">K · e<sup>−r·T</sup></span>. Když S = K, je pravá strana kladná – je to úrok ze striku (při 30 dnech a sazbě 4 % činí 0,33 $). Volatilita zdražuje call i put stejně, takže na rozdílu nic nemění.' },
        { id: 'q13', type: 'tf', q: 'V okamžiku expirace je časová hodnota každé opce nulová.', answer: true,
          explain: 'Při expiraci už nezbývá čas na další pohyb, takže cena opce se rovná její vnitřní hodnotě. Opce mimo peníze propadá bez hodnoty.' },
        { id: 'q14', type: 'tf', q: 'Levnější opce na stejnou akcii je vždy výhodnější koupě než dražší.', answer: false,
          explain: 'Nízká cena odráží nízkou šanci na výplatu. Call 110 za 0,66 $ potřebuje, aby XYZ za 30 dní vyrostla o víc než 10 %; podle modelu skončí v zisku jen asi ve 12 % případů.' }
      ]
    }
  }));
})();
