/*
 * Lekce 3 — Prodejní opce (put).
 * Ilustrační prémie (lekce 1–3): put 95 za 1,80 $, put 90 za 0,70 $, put 100 za 3,80 $ s expirací za 6 týdnů
 * (odpovídají modelu při IV 30 %, r 4 %: 1,81 / 0,69 / 3,82 $). Čtyři základní pozice používají modelové
 * prémie z K.payoff.bsLeg (XYZ 100 $, 30 dní, IV 30 %, r 4 %): call 100 = 3,59 $, put 100 = 3,26 $.
 */
(function () {
  'use strict';
  var K = window.Kurz;
  var P = K.payoff;
  var f = K.fmt;
  var NB = ' ';

  /* Pevné mezery, aby se na úzkém displeji nerozdělilo, co patří k sobě: čísla („9 320 $“, „15 %“),
     jednopísmenné předložky a spojky („v penězích“, „a ty“), pomlčka, která nemá začínat řádek, a „× 100“.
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
  /* Cena akcie: 80 $, 93,20 $ */
  function px(S) { return f.num(S, S % 1 ? 2 : 0) + NB + '$'; }
  /* Zisk/ztráta se znaménkem a barvou */
  function pl(x, d) {
    var v = K.round(x, d);
    if (v === 0) return f.money(0, d);
    return '<span class="' + (v > 0 ? 'profit' : 'loss') + '">' + f.signedMoney(v, d) + '</span>';
  }

  /* Pozice v lekci */
  var put95 = { kind: 'put', side: 'long', strike: 95, premium: 1.8, qty: 1 };
  var put90 = { kind: 'put', side: 'long', strike: 90, premium: 0.7, qty: 1 };
  var put100 = { kind: 'put', side: 'long', strike: 100, premium: 3.8, qty: 1 };
  var shares = { kind: 'stock', side: 'long', price: 100, qty: 100 };
  var o30 = { S: 100, iv: 0.30, days: 30, r: 0.04 };
  var lc = P.bsLeg('call', 'long', 100, o30);   // 3,59 $
  var sc = P.bsLeg('call', 'short', 100, o30);
  var lp = P.bsLeg('put', 'long', 100, o30);    // 3,26 $
  var sp = P.bsLeg('put', 'short', 100, o30);

  /* Tabulka: koupený put 95 za 1,80 $ při expiraci */
  var rowsPut = [80, 85, 90, 93.2, 95, 100, 110].map(function (S) {
    var val = K.bs.intrinsic('put', S, put95.strike);
    return [px(S), f.money(val), pl(val - put95.premium, 2), pl(P.pnlAtExpiry([put95], S), 0)];
  });

  /* Tabulka: tři ochranné puty ke 100 akciím za 100 $ */
  var rowsProtect = [put90, put95, put100].map(function (leg) {
    var a = P.analyze([shares, leg]);
    return ['Put ' + leg.strike + ' za ' + f.money(leg.premium), f.money(leg.premium * 100, 0),
      f.money(shares.price - leg.strike, 0), f.money(-a.maxLoss, 0), f.money(a.breakevens[0])];
  });

  /* Tabulka: čtyři základní pozice (modelové prémie) */
  function rowBasic(name, leg) {
    var a = P.analyze([leg]);
    var up = (leg.kind === 'call') === (leg.side === 'long');
    return [name, (up ? 'nad ' : 'pod ') + f.money(a.breakevens[0]),
      a.unlimitedProfit ? 'neomezený' : f.money(a.maxProfit, 0),
      a.unlimitedLoss ? 'neomezená' : f.money(-a.maxLoss, 0)];
  }
  var rowsBasic = [rowBasic('Koupený call', lc), rowBasic('Prodaný call', sc), rowBasic('Koupený put', lp), rowBasic('Prodaný put', sp)];

  K.addModule(nb({
    id: 'put',
    order: 3,
    part: 'A',
    title: 'Prodejní opce (put)',
    subtitle: 'Jak vydělat na poklesu a jak pojistit akcie',
    minutes: 20,
    intro: '<p>Put je zrcadlo callu: vydělává, když akcie klesá. Spočítáš si jeho zisk a ztrátu, vyzkoušíš ho jako pojistku pro akcie, které držíš, a porovnáš ho se shortem akcií. Na konci uvidíš všechny čtyři základní opční pozice vedle sebe.</p>',
    goals: [
      'Spočítáš zisk a ztrátu koupeného putu při expiraci',
      'Určíš bod zvratu a maximální zisk putu',
      'Poznáš, kdy je put v penězích a kdy mimo peníze',
      'Pochopíš, jak put pojistí akcie, které držíš',
      'Porovnáš koupený put se shortem akcií',
      'Uvidíš vedle sebe všechny čtyři základní opční pozice'
    ],
    steps: [
      {
        title: 'Kdy koupit put',
        blocks: [
          { type: 'text', html: '<p>Z první lekce víš, že <span class="term" data-term="put">prodejní opce (put)</span> dává kupujícímu právo prodat 100 akcií za <span class="term" data-term="strike">realizační cenu (strike)</span> kdykoli do expirace. Toto právo je tím cennější, čím níž akcie spadne: prodat za 95 $ akcii, kterou na trhu koupíš za 80 $, se vyplatí.</p>' +
            '<p>Put se kupuje ze dvou hlavních důvodů. Buď čekáš pokles a chceš na něm vydělat s předem omezeným rizikem, nebo už akcie vlastníš a chceš je pojistit proti propadu. Té druhé roli se říká <span class="term" data-term="zajisteni">zajištění</span> a vyzkoušíš si ho v pátém kroku.</p>' },
          { type: 'callout', variant: 'example', title: 'Příklad: sázka na pokles', html: '<p>XYZ stojí 100 $ a ty čekáš, že v příštích týdnech klesne, třeba po slabých výsledcích. Koupíš put se strikem 95 $ a expirací za šest týdnů. <span class="term" data-term="premie">Prémie</span> je 1,80 $ za akcii.</p>' +
            '<ul><li>Zaplatíš 1,80 $ × 100 = <strong>180 $ za kontrakt</strong>. Víc ztratit nemůžeš.</li>' +
            '<li>Získáš právo prodat 100 akcií XYZ za 95 $, i kdyby spadly třeba na 80 $.</li>' +
            '<li>Když XYZ zůstane nad 95 $, put při expiraci propadne a přijdeš o celých 180 $.</li></ul>' },
          { type: 'text', html: '<p>Akcie XYZ přitom vlastnit nemusíš. Put je samostatný kontrakt a většina kupujících ho před expirací prostě prodá na burze za aktuální cenu. Zisk nebo ztráta je pak rozdíl mezi prodejní a nákupní cenou opce.</p>' +
            '<p>Kdybys put bez akcií uplatnil, prodal bys akcie, které nemáš. Vznikla by ti krátká pozice v akciích (short), která vyžaduje <span class="term" data-term="margin">maržový účet (margin)</span> a jejíž ztráta už omezená není (víc v šestém kroku). Pozor: put v penězích se při expiraci uplatní automaticky. Pokud to nechceš, prodej ho ještě před expirací, nebo dej brokerovi včas pokyn ho neuplatnit (podrobnosti v lekci 10).</p>' },
          { type: 'callout', variant: 'key', html: '<p>Koupený put je sázka na pokles s předem známým rizikem. Nejvíc ztratíš zaplacenou prémii.</p>' }
        ]
      },
      {
        title: 'Zisk a ztráta při expiraci',
        blocks: [
          { type: 'text', html: '<p>Při expiraci má put hodnotu jen tehdy, když je akcie pod strikem. Pak se ho vyplatí uplatnit: prodáš za 95 $ akcie, které se na trhu dají koupit levněji. Rozdíl mezi strikem a cenou akcie je <span class="term" data-term="vnitrni-hodnota">vnitřní hodnota</span> putu. Tvůj výsledek je vnitřní hodnota minus prémie, kterou jsi zaplatil.</p>' },
          { type: 'formula', html: 'Zisk při expiraci = <span class="nowrap">max(K − S; 0)</span> − prémie', note: 'K = strike, S = cena akcie při expiraci, vše za akcii. Za kontrakt výsledek vynásob 100.' },
          { type: 'table', caption: 'Koupený put 95 za 1,80 $ při expiraci', head: ['XYZ při<br>expiraci', 'Hodnota<br>putu', 'Zisk<br>za akcii', 'Zisk<br>za kontrakt'], num: [0, 1, 2, 3], rows: rowsPut },
          { type: 'text', html: '<p><span class="term" data-term="break-even">Bod zvratu (break-even)</span> leží pod strikem, protože pokles musí nejdřív „zaplatit“ prémii: <strong>bod zvratu = strike − prémie</strong>, tady 95 − 1,80 = 93,20 $. Mezi 93,20 a 95 $ dostaneš část prémie zpět, ale pořád jsi ve ztrátě. Nad 95 $ put propadne a ztratíš celých 180 $.</p>' +
            '<p>Na rozdíl od callu má koupený put strop zisku. Akcie nemůže klesnout pod nulu, takže nejvíc vyděláš, když akcie XYZ spadne na nulu (firma zkrachuje): <span class="nowrap">(95 − 1,80) × 100</span> = <strong>9 320 $ za kontrakt</strong>. U zdravé firmy je to jen teoretická hranice, ukazuje ale podstatu: zisk putu může být velký, nikdy však neomezený.</p>' },
          { type: 'callout', variant: 'example', title: 'Páka funguje oběma směry', html: '<p>Když XYZ do expirace spadne o 15 % na 85 $, put bude mít hodnotu 10 $ na akcii a vyděláš 820 $ na 180 $ vložených, tedy +456 %. To je <span class="term" data-term="paka">páka</span>, kterou znáš z lekce o callu. Platí ale i opačně: stačí, aby XYZ do expirace zůstala nad 95 $, a přijdeš o všech 180 $, tedy o 100 % vložených peněz.</p>' },
          { type: 'callout', variant: 'key', html: '<p><strong>Koupený put:</strong> max. ztráta = prémie (180 $), max. zisk = (strike − prémie) × 100 (9 320 $), bod zvratu = strike − prémie (93,20 $).</p>' }
        ]
      },
      {
        title: 'Výplatní diagram putu',
        blocks: [
          { type: 'text', html: '<p><span class="term" data-term="payoff">Výplatní diagram</span> koupeného putu je zrcadlově obrácená hokejka z lekce o callu. Vpravo od striku vede vodorovná čára na úrovni −180 $: put propadne a ztratíš prémii. Vlevo od striku čára stoupá – za každý dolar poklesu pod 95 $ přibude 100 $ na kontrakt. Nulu protne v bodě zvratu 93,20 $.</p>' },
          { type: 'widget', name: 'expiry', config: { type: 'put', side: 'long', strike: 95, premium: 1.8, price: 100, min: 70, max: 120, step: 0.1, qty: 1, lock: ['type', 'side'], showChart: true },
            caption: 'Posouvej cenu XYZ při expiraci a sleduj, kdy se put uplatní a kdy začne vydělávat. Zkus 100 $, 95 $, 93,20 $ a 85 $. Pak změň strike nebo prémii a sleduj, kam se posune bod zvratu.' },
          { type: 'check', question: { type: 'num', q: 'XYZ při expiraci stojí 88 $. Kolik vyděláš na jednom kontraktu putu 95, který jsi koupil za 1,80 $? (v $ za kontrakt)', answer: 520, tol: 0.01, unit: '$',
            explain: '(95 − 88 − 1,80) × 100 = 5,20 × 100 = 520 $. Častá chyba je zapomenout na prémii – pak vyjde 700 $.' } },
          { type: 'text', html: '<p>Diagram ukazuje výsledek při expiraci. Před ní put obvykle stojí víc než jeho vnitřní hodnota, protože má i <span class="term" data-term="casova-hodnota">časovou hodnotu</span> – cenu za šanci, že se do expirace ještě něco stane. Kolik ta šance stojí, rozebere příští lekce.</p>' }
        ]
      },
      {
        title: 'V penězích u putu',
        blocks: [
          { type: 'text', html: '<p>Pojmy <span class="term" data-term="itm">v penězích (ITM)</span>, <span class="term" data-term="atm">na penězích (ATM)</span> a <span class="term" data-term="otm">mimo peníze (OTM)</span> znáš z lekce o callu. U putu platí obráceně. Put je právo prodat, takže se ho vyplatí uplatnit, když je strike <em>nad</em> cenou akcie.</p>' },
          { type: 'table', caption: 'Kdy je opce v penězích (<span class="nowrap">S = cena akcie</span>, <span class="nowrap">K = strike</span>)', head: ['Akcie vůči striku', 'Call', 'Put'], rows: [
            ['S > K', 'v penězích (ITM)', 'mimo peníze (OTM)'],
            ['S = K', 'na penězích (ATM)', 'na penězích (ATM)'],
            ['S < K', 'mimo peníze (OTM)', 'v penězích (ITM)']
          ], note: 'Na penězích se v praxi říká i opci se strikem jen velmi blízko ceny akcie.' },
          { type: 'formula', html: 'Vnitřní hodnota putu = <span class="nowrap">max(K − S; 0)</span>', note: 'Kolik by put vynesl, kdybys ho uplatnil hned. U callu je to naopak <span class="nowrap">max(S − K; 0)</span>.' },
          { type: 'text', html: '<p>Příklad: XYZ stojí 100 $. Put 110 je v penězích – má vnitřní hodnotu 10 $ na akcii, tedy 1 000 $ na kontrakt. Put 100 je na penězích a put 90 mimo peníze. Oba mají vnitřní hodnotu nulovou: platíš za ně jen šanci, že se do expirace dostanou do peněz.</p>' },
          { type: 'callout', variant: 'warn', title: 'V penězích neznamená v zisku', html: '<p>Put 95 koupený za 1,80 $ je při ceně XYZ 94 $ v penězích o 1 $. Při expiraci z něj získáš 1 $ na akcii, jenže jsi zaplatil 1,80 $. Jsi tedy ve ztrátě 0,80 $ na akcii, 80 $ na kontrakt. Zisk začíná až pod bodem zvratu.</p>' },
          { type: 'check', question: { type: 'single', q: 'XYZ stojí 103 $. Který z těchto putů je v penězích (ITM)?', options: ['Put se strikem 105 $', 'Put se strikem 100 $', 'Put se strikem 95 $', 'Put se strikem 90 $'], answer: 0,
            explain: 'Put je v penězích, když je strike nad cenou akcie: 105 > 103, vnitřní hodnota je 2 $ na akcii. Ostatní puty mají strike pod cenou akcie, jsou tedy mimo peníze. Typická chyba je převzít pravidlo z callu.' } }
        ]
      },
      {
        title: 'Put jako pojištění (protective put)',
        blocks: [
          { type: 'text', html: '<p>Teď druhé využití putu. Vlastníš 100 akcií XYZ koupených za 100 $ a bojíš se propadu, ale prodávat je nechceš. Koupíš k nim put 95 za 1,80 $. Této kombinaci se říká <span class="term" data-term="protective-put">ochranný put (protective put)</span>.</p>' +
            '<p>Ať XYZ spadne kamkoli, do expirace můžeš akcie prodat za 95 $. Dokud put platí, má pro tebe tvých 100 akcií hodnotu aspoň 9 500 $ – to je tvoje <strong>podlaha</strong>. Nejvyšší možná ztráta je pokles ke striku plus zaplacená prémie: (100 − 95 + 1,80) × 100 = <strong>680 $</strong>. Bez putu by tě pád na 70 $ stál 3 000 $, s putem jen 680 $.</p>' +
            '<p>Nahoru zůstává cesta otevřená. Když XYZ vyroste na 120 $, vyděláš na akciích 2 000 $, odečteš 180 $ za pojistku a zbude ti 1 820 $. Bod zvratu celé pozice je 100 + 1,80 = 101,80 $.</p>' },
          { type: 'callout', variant: 'example', title: 'Jako pojištění auta', html: '<p>Prémie je pojistné. Vzdálenost od nákupní ceny ke striku (100 − 95 = 5 $ na akcii) je spoluúčast – tu neseš sám. Vyšší strike znamená menší spoluúčast, ale dražší pojistné.</p>' },
          { type: 'table', caption: 'Tři pojistky pro 100 akcií XYZ koupených za 100 $ (expirace za 6 týdnů)', head: ['Ochranný put', 'Pojistné za kontrakt', 'Spoluúčast na akcii', 'Max. ztráta pozice', 'Bod zvratu'], num: [1, 2, 3, 4], stack: true, rows: rowsProtect },
          { type: 'widget', name: 'payoff', config: {
            title: 'Ochranný put: 100 akcií XYZ + koupený put',
            legs: [shares, put95],
            presets: [
              { name: 'Put 90', legs: [shares, put90] },
              { name: 'Put 95', legs: [shares, put95] },
              { name: 'Put 100', legs: [shares, put100] }
            ],
            spot: 100, range: [70, 130], compareStock: { shares: 100, price: 100 }, showStats: true },
            caption: 'Porovnej křivku pozice (akcie + put) s křivkou samotných akcií. Přepínej mezi puty 90, 95 a 100 a sleduj, jak se mění maximální ztráta a bod zvratu.' },
          { type: 'callout', variant: 'warn', title: 'Pojištění není zadarmo', html: '<p>Put po expiraci zanikne a ochrana s ním. Kdybys takový put (strike 5 % pod cenou akcie) kupoval znovu každých šest týdnů, za rok bys ho koupil zhruba 8–9krát a na pojistném zaplatil přes 15 $ na akcii, tedy přes 15 % hodnoty akcie. Část peněz se ti vrátí, když akcie opravdu spadne, většina pojistek ale propadne bez užitku. Trvalé pojištění tak může výrazně snížit výnos, který od akcie čekáš. Proto se ochranné puty kupují spíš cíleně, na dobu zvýšeného rizika.</p>' },
          { type: 'callout', variant: 'info', html: '<p>Všimni si tvaru křivky: omezená ztráta vlevo, neomezený zisk vpravo. Vypadá jako koupený call – a není to náhoda. Proč, uvidíš v příští lekci u <span class="nowrap">parity put–call</span>.</p>' }
        ]
      },
      {
        title: 'Put, nebo short akcií?',
        blocks: [
          { type: 'text', html: '<p>Na pokles se dá vsadit i bez opcí – prodejem akcií nakrátko (short selling). Akcie si půjčíš od brokera, prodáš je za 100 $ a později je koupíš zpět, nejlépe levněji, a vrátíš. Rozdíl mezi prodejní a nákupní cenou je tvůj zisk nebo ztráta.</p>' +
            '<p>Háček je v riziku. Akcie může klesnout nejvýš na nulu, ale růst může bez omezení. Když XYZ místo poklesu vyroste na 150 $, short 100 akcií tě stojí 5 000 $. Koupený put 95 by tě ve stejné situaci stál jen zaplacenou prémii 180 $.</p>' },
          { type: 'compare', items: [
            { title: 'Short 100 akcií XYZ', html: '<ul><li>Vydělává na každém dolaru poklesu.</li><li>Ztráta je teoreticky neomezená.</li><li>Potřebuješ maržový účet a za vypůjčení akcií platíš poplatek – u běžných akcií obvykle malý, u těžko dostupných i velmi vysoký.</li><li>Při růstu ti hrozí výzva k doplnění marže (margin call).</li><li>Vyplacené dividendy musíš uhradit tomu, od koho sis akcie půjčil.</li><li>Nemá pevnou expiraci – pozici držíš, dokud máš akcie půjčené. Broker si je ale může vyžádat zpět a pozici ti uzavřít.</li></ul>' },
            { title: 'Koupený put 95 za 1,80 $', html: '<ul><li>Při expiraci vydělává až pod bodem zvratu 93,20 $.</li><li>Ztráta je omezená na prémii 180 $.</li><li>Prémii zaplatíš celou předem, žádná půjčka akcií ani výzva k doplnění marže.</li><li>Dividendy neplatíš.</li><li>Má expiraci: pokles musí přijít včas a put mezitím ztrácí časovou hodnotu.</li></ul>' }
          ] },
          { type: 'callout', variant: 'key', html: '<p>Short akcií: riziko bez horní hranice, ale bez časového limitu. Koupený put: riziko omezené prémií, ale pokles musí přijít do expirace a musí být dost velký.</p>' },
          { type: 'check', question: { type: 'tf', q: 'Při shortu akcií můžeš ztratit víc peněz, než kolik jsi za prodané akcie dostal.', answer: true,
            explain: 'Ano. Prodáš za 100 $, a když musíš akcie koupit zpět za 250 $, ztratíš 150 $ na akcii – víc, než jsi při prodeji inkasoval. U koupeného putu ztratíš nejvýš zaplacenou prémii.' } }
        ]
      },
      {
        title: 'Čtyři základní pozice',
        blocks: [
          { type: 'text', html: '<p>Obě opce teď znáš z pohledu kupujícího. Každý obchod má ale i druhou stranu – prodávajícího (<span class="term" data-term="short">short</span>), který prémii inkasuje a přebírá povinnost. Dohromady tak vznikají čtyři základní pozice. Z nich se skládá každá opční strategie, i ta nejsložitější.</p>' +
            '<p>V tabulce mají všechny pozice strike 100 a expiraci za 30 dní. Prémie jsou spočítané modelem, se kterým se seznámíš v příští lekci.</p>' },
          { type: 'table', caption: 'Strike 100, expirace za 30 dní: call za ' + f.money(lc.premium) + ', put za ' + f.money(lp.premium) + ' za akcii (max. zisk a ztráta za kontrakt)', head: ['Pozice', 'V zisku, když XYZ skončí', 'Max. zisk', 'Max. ztráta'], num: [2, 3], stack: true, rows: rowsBasic },
          { type: 'text', html: '<p>Všimni si zrcadla: co kupující vydělá, prodávající ztratí, a naopak (bez poplatků). Kupující mají ztrátu omezenou prémií a velký potenciál zisku. Prodávající mají zisk omezený prémií a velké, u callu dokonce neomezené riziko. Za to vydělávají častěji – podle modelu skončí koupený call i koupený put v zisku zhruba jen ve třetině případů.</p>' },
          { type: 'widget', name: 'payoff', config: {
            title: 'Čtyři základní pozice (strike 100, 30 dní)',
            legs: [lc],
            presets: [
              { name: 'Koupený call', legs: [lc] },
              { name: 'Prodaný call', legs: [sc] },
              { name: 'Koupený put', legs: [lp] },
              { name: 'Prodaný put', legs: [sp] }
            ],
            spot: 100, range: [70, 130], showStats: true },
            caption: 'Přepínej mezi čtyřmi pozicemi. Prodaná opce je vždy převrácený obraz koupené: co je u jedné zisk, je u druhé ztráta.' },
          { type: 'callout', variant: 'info', title: 'Co dál', html: '<p>Prodej opcí má vlastní pravidla – marži, přidělení akcií a řízení rizika. Podrobně ho probereme v lekci 7. Zatím si pamatuj, že prodávající bere menší, ale častější zisk výměnou za velké riziko.</p>' }
        ]
      }
    ],
    summary: [
      'Koupený put vydělává na poklesu akcie: zisk při expiraci = <span class="nowrap">max(K − S; 0)</span> − prémie, za kontrakt × 100.',
      'Bod zvratu putu = strike − prémie <span class="nowrap">(95 − 1,80 = 93,20 $)</span>. Max. ztráta = prémie, max. zisk = (strike − prémie) × 100.',
      'Put je v penězích, když je akcie pod strikem – obráceně než call. V penězích ale ještě neznamená v zisku.',
      'Ochranný put (akcie + koupený put) vytvoří podlahu: max. ztráta = (nákupní cena − strike + prémie) × 100. Opakované pojištění je drahé.',
      'Proti shortu akcií má koupený put omezené riziko a nepotřebuje marži, pokles ale musí přijít včas.',
      'Ze čtyř základních pozic mají kupující omezenou ztrátu, prodávající omezený zisk a velké riziko.'
    ],
    quiz: {
      pool: [
        { id: 'q1', type: 'gen', gen: function (rnd, K) {
          var nbsp = ' ';
          var k = rnd.step(40, 150, 5), p = rnd.step(0.5, 5, 0.05), be = K.round(k - p, 2);
          return { type: 'num',
            q: 'Koupíš put se strikem ' + K.fmt.short(k) + nbsp + '$ za ' + K.fmt.money(p) + '. Kde je bod zvratu při expiraci? (v $ za akcii)',
            answer: be, tol: 0.01, unit: '$',
            explain: 'Bod zvratu putu = strike − prémie = ' + K.fmt.short(k) + ' − ' + K.fmt.num(p) + ' = ' + K.fmt.money(be) + '. U putu se prémie od striku odečítá, přičítá se jen u callu.' };
        } },
        { id: 'q2', type: 'gen', gen: function (rnd, K) {
          var nbsp = ' ';
          var k = rnd.step(40, 150, 5), p = rnd.step(0.8, 5, 0.1), s = k + rnd.step(-15, 10, 1);
          var val = Math.max(k - s, 0), res = K.round((val - p) * 100, 2);
          var ex;
          if (val > 0) {
            ex = 'Vnitřní hodnota = ' + K.fmt.short(k) + ' − ' + K.fmt.short(s) + ' = ' + K.fmt.money(val) + ' na akcii. Výsledek = (' + K.fmt.num(val) + ' − ' + K.fmt.num(p) + ') × 100 = ' + K.fmt.signedMoney(res, 0) + '.' +
              (res < 0 ? ' Put je v penězích, ale vnitřní hodnota nepokryje celou prémii.' : (res === 0 ? ' Akcie skončila přesně v bodě zvratu.' : ''));
          } else {
            ex = 'Akcie skončila na striku nebo nad ním, takže put propadne bez hodnoty. Ztratíš celou prémii: ' + K.fmt.num(p) + ' × 100 = ' + K.fmt.money(-res, 0) + ', výsledek je tedy ' + K.fmt.signedMoney(res, 0) + '.';
          }
          return { type: 'num',
            q: 'Koupil jsi 1 kontrakt putu se strikem ' + K.fmt.short(k) + nbsp + '$ za ' + K.fmt.money(p) + '. Při expiraci stojí akcie ' + K.fmt.short(s) + nbsp + '$. Jaký je tvůj výsledek? (v $ za kontrakt, ztrátu zadej se znaménkem minus)',
            answer: res, tol: 0.01, unit: '$', explain: ex };
        } },
        { id: 'q3', type: 'gen', gen: function (rnd, K) {
          var nbsp = ' ';
          var k = rnd.step(20, 120, 5), p = rnd.step(0.5, 4, 0.05), mp = K.round((k - p) * 100, 2);
          return { type: 'num',
            q: 'Koupíš 1 kontrakt putu se strikem ' + K.fmt.short(k) + nbsp + '$ za ' + K.fmt.money(p) + '. Jaký je nejvyšší možný zisk při expiraci? (v $ za kontrakt)',
            answer: mp, tol: 0.01, unit: '$',
            explain: 'Nejvíc put vydělá, když akcie spadne na nulu: (strike − prémie) × 100 = (' + K.fmt.short(k) + ' − ' + K.fmt.num(p) + ') × 100 = ' + K.fmt.money(mp, 0) + '. Neomezený zisk má jen koupený call.' };
        } },
        { id: 'q4', type: 'gen', gen: function (rnd, K) {
          var nbsp = ' ';
          var buy = rnd.step(40, 120, 5), gap = rnd.pick([0, 5, 10]), k = buy - gap;
          var p = gap === 0 ? rnd.step(2.5, 5, 0.1) : (gap === 5 ? rnd.step(1, 2.5, 0.1) : rnd.step(0.3, 1.2, 0.1));
          var loss = K.round((buy - k + p) * 100, 2);
          return { type: 'num',
            q: 'Vlastníš 100 akcií koupených za ' + K.fmt.short(buy) + nbsp + '$ a koupíš k nim 1 put se strikem ' + K.fmt.short(k) + nbsp + '$ za ' + K.fmt.money(p) + '. Kolik nejvýš můžeš na celé pozici do expirace ztratit? (v $ za celou pozici, jako kladné číslo)',
            answer: loss, tol: 0.01, unit: '$',
            explain: 'Akcie můžeš vždy prodat aspoň za strike, takže max. ztráta = (nákupní cena − strike + prémie) × 100 = (' + K.fmt.short(buy) + ' − ' + K.fmt.short(k) + ' + ' + K.fmt.num(p) + ') × 100 = ' + K.fmt.money(loss, 0) + '.' };
        } },
        { id: 'q5', type: 'gen', gen: function (rnd, K) {
          var nbsp = ' ';
          var k = rnd.step(40, 150, 5), s = k + rnd.step(-10, 10, 5);
          var ans = s < k ? 0 : (s === k ? 1 : 2);
          var sk = K.fmt.short(k) + nbsp + '$', ss = K.fmt.short(s) + nbsp + '$';
          var ex = ans === 0 ? 'Strike ' + sk + ' je nad cenou akcie ' + ss + ', put má vnitřní hodnotu ' + K.fmt.money(k - s) + ' na akcii, takže je v penězích. U putu platí obráceně než u callu.'
            : (ans === 1 ? 'Strike je stejný jako cena akcie, put je na penězích a nemá žádnou vnitřní hodnotu.'
              : 'Strike ' + sk + ' je pod cenou akcie ' + ss + '. Prodat za strike by se nevyplatilo, put je mimo peníze. Typická chyba je převzít pravidlo z callu.');
          return { type: 'single', q: 'Akcie stojí ' + ss + '. Put se strikem ' + sk + ' je…', options: ['v penězích (ITM)', 'na penězích (ATM)', 'mimo peníze (OTM)'], answer: ans, explain: ex };
        } },
        { id: 'q6', type: 'tf', q: 'Put, který je při expiraci v penězích, přináší kupujícímu vždy zisk.', answer: false,
          explain: 'V penězích znamená jen to, že put má vnitřní hodnotu. Zisk vzniká až pod bodem zvratu: put 95 za 1,80 $ je při ceně 94 $ v penězích, a přesto skončí ve ztrátě 80 $ na kontrakt.' },
        { id: 'q7', type: 'tf', q: 'Abys mohl koupit put na akcie XYZ, musíš je vlastnit.', answer: false,
          explain: 'Put je samostatný kontrakt. Můžeš ho koupit jako sázku na pokles a před expirací ho prodat. Akcie potřebuješ, jen když chceš put uplatnit a nechceš tím otevřít short.' },
        { id: 'q8', type: 'single', q: 'Proč si investor, který drží 100 akcií XYZ, kupuje ochranný put?', options: ['Aby omezil ztrátu při propadu a zachoval si zisk z růstu', 'Aby z akcií dostával pravidelný příjem z prémií', 'Aby mohl akcie levněji dokoupit, až klesnou', 'Aby vydělal na růstu akcií s menším vkladem'], answer: 0,
          explain: 'Put zaručí, že akcie do expirace prodáš aspoň za strike – vznikne podlaha. Zisk z růstu zůstane, jen se zmenší o zaplacenou prémii. Pravidelný příjem z prémií by přinesl naopak prodej opcí.' },
        { id: 'q9', type: 'single', q: 'Máš 100 akcií XYZ koupených za 100 $. Místo putu 95 zvažuješ put 90 se stejnou expirací. Co se změní?', options: ['Zaplatíš méně, ale tvoje maximální ztráta bude vyšší', 'Zaplatíš méně a tvoje maximální ztráta bude nižší', 'Zaplatíš víc, ale tvoje maximální ztráta bude nižší', 'Zaplatíš víc a tvoje maximální ztráta bude vyšší'], answer: 0,
          explain: 'Nižší strike znamená levnější pojistné, ale větší spoluúčast: ochrana začíná až pod 90 $. V příkladu z lekce vzroste max. ztráta z 680 $ na 1 070 $.' },
        { id: 'q10', type: 'multi', q: 'Vyber všechna rizika a náklady, které nese short akcií, ale koupený put ne.', options: ['Teoreticky neomezená ztráta', 'Poplatek za vypůjčení akcií', 'Výzva k doplnění marže (margin call)', 'Postupná ztráta časové hodnoty', 'Placení dividend tomu, kdo akcie půjčil'], answers: [0, 1, 2, 4],
          explain: 'Short akcií nese neomezené riziko, poplatek za půjčku, margin cally a povinnost platit dividendy. Ztráta časové hodnoty je naopak nevýhoda koupeného putu – short akcií expiraci nemá.' },
        { id: 'q11', type: 'single', q: 'XYZ místo očekávaného poklesu vyroste ze 100 na 130 $. Kolik při expiraci ztratí short 100 akcií a kolik koupený put 95 za 1,80 $?', options: ['Short 3 000 $, put 180 $', 'Short 3 000 $, put 3 180 $', 'Short 180 $, put 3 000 $', 'Short 1 300 $, put 180 $'], answer: 0,
          explain: 'Short: (130 − 100) × 100 = 3 000 $. Put propadne bez hodnoty a ztratíš jen prémii 1,80 × 100 = 180 $. Riziko koupeného putu je omezené, riziko shortu ne.' },
        { id: 'q12', type: 'single', q: 'Která ze čtyř základních pozic má teoreticky neomezenou ztrátu?', options: ['Prodaný call', 'Prodaný put', 'Koupený put', 'Koupený call'], answer: 0,
          explain: 'Prodávající callu musí při přidělení dodat akcie za strike, i kdyby mezitím zdražily na jakoukoli cenu. Prodaný put má ztrátu velkou, ale omezenou – akcie nemůže klesnout pod nulu.' },
        { id: 'q13', type: 'single', q: 'Která pozice vydělává tím víc, čím víc akcie klesá (až k nule)?', options: ['Koupený put', 'Prodaný call', 'Prodaný put', 'Koupený call'], answer: 0,
          explain: 'Koupený put získává s každým dolarem poklesu pod strike. Prodaný call na poklesu také vydělá, ale nejvýš přijatou prémii.' }
      ]
    }
  }));
})();
