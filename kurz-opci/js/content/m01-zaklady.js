/*
 * Lekce 1 — Co je opce (zaklady).
 * Ilustrativní prémie (call 100 za 4,50 $) podle docs/CURRICULUM.md; lekce 1–3 ještě nepoužívají model.
 */
(function () {
  'use strict';
  var K = window.Kurz;

  /* Expirace na ukázkovém lístku: nejbližší třetí pátek v měsíci, který je aspoň 30 dní od dneška
     (standardní měsíční expirace). Lístek tak nikdy neukazuje opci, která už vypršela. */
  function sampleExpiry() {
    var now = new Date();
    var today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    for (var i = 0; i < 4; i++) {
      var first = new Date(today.getFullYear(), today.getMonth() + i, 1);
      var friday = new Date(first.getFullYear(), first.getMonth(), 1 + (5 - first.getDay() + 7) % 7 + 14);
      if (Math.round((friday - today) / 86400000) >= 30) return K.today(friday);
    }
    return '2027-06-18';
  }
  var EXP = sampleExpiry();

  /* 1 kontrakt, 2–4 kontrakty, 5+ kontraktů */
  function kontrakty(n) { return n === 1 ? 'kontrakt' : (n <= 4 ? 'kontrakty' : 'kontraktů'); }

  K.addModule({
    id: 'zaklady',
    order: 1,
    part: 'A',
    title: 'Co je opce',
    subtitle: 'Právo, nikoli povinnost – a co všechno k němu patří',
    minutes: 20,
    intro: '<p>Opce zní složitě, ale princip znáš z běžného života: zaplatíš malou částku za možnost, kterou nemusíš využít. V této lekci projdeš všechny základní pojmy na jednoduchých příkladech s akcií XYZ.</p>',
    goals: [
      'Pochopíš, proč je opce <strong>právo, a ne povinnost</strong>',
      'Rozlišíš kupní opci (call) a prodejní opci (put)',
      'Přečteš opci: podklad, strike, expirace, prémie',
      'Spočítáš cenu kontraktu na 100 akcií',
      'Víš, co má kupující a co prodávající – a co se děje při expiraci',
      'Znáš hlavní důvody pro opce i jejich rizika'
    ],
    steps: [
      /* ---------- 1 ---------- */
      {
        title: 'Opce jako rezervace',
        blocks: [
          { type: 'text', html: '<p>Představ si, že ti developer nabízí nový byt za 5 000 000 Kč. Ještě si nejsi jistý, a tak se dohodnete: zaplatíš nevratný rezervační poplatek 50 000 Kč a developer ti byt za tuhle cenu tři měsíce podrží. Do té doby se rozhodneš, jestli ho koupíš.</p>' +
            '<p>Pak mohou nastat dvě situace. Ceny bytů v okolí vyskočí a podobný byt stojí 5 500 000 Kč – ty ten svůj koupíš za dohodnutých 5 000 000 Kč a i po odečtení poplatku jsi o 450 000 Kč v plusu. Nebo ceny klesnou na 4 600 000 Kč – pak byt nekoupíš, rezervace propadne a přijdeš „jen“ o 50 000 Kč.</p>' },
          { type: 'text', html: '<p>Přesně takhle funguje <span class="term" data-term="opce">opce (option)</span>. Je to smlouva, která ti dává <strong>právo, ale ne povinnost</strong>, koupit nebo prodat určité aktivum za předem dohodnutou cenu do určitého data. Za toto právo platíš předem a peníze ti nikdo nevrátí, ať ho využiješ, nebo ne.</p>' +
            '<p>Cena opce se jmenuje <span class="term" data-term="premie">prémie (premium)</span>. V příkladu s bytem je prémií rezervační poplatek: malá částka, za kterou získáš velkou možnost.</p>' },
          { type: 'table', caption: 'Rezervace bytu a opce mají stejné součásti',
            head: ['Rezervace bytu', 'Opce na akcie'],
            rows: [
              ['Byt', '<span class="term" data-term="podklad">Podkladové aktivum</span>, např. akcie XYZ'],
              ['Dohodnutá cena 5 000 000 Kč', 'Realizační cena (strike)'],
              ['Tři měsíce na rozmyšlenou', 'Doba do expirace'],
              ['Rezervační poplatek 50 000 Kč', 'Prémie'],
              ['Developer, který musí byt podržet', 'Prodávající opce']
            ] },
          { type: 'text', html: '<p>Developer to má obráceně. Poplatek dostal hned, ale zavázal se: když se rozhodneš byt koupit, musí ti ho prodat za 5 000 000 Kč, i kdyby mezitím stál mnohem víc. Kdo opci prodává, inkasuje prémii a nese povinnost. Podrobně se k němu dostaneme v kroku 5.</p>' },
          { type: 'callout', variant: 'key', html: '<p>Opce = <strong>právo, ne povinnost</strong>. Kupující za něj platí prémii a nikdy nemůže ztratit víc než tuto prémii.</p>' },
          { type: 'callout', variant: 'tip', title: 'Jeden rozdíl', html: '<p>Rezervaci bytu většinou přeprodat nejde. Opci na burze ano – a prodej opce ještě před koncem její platnosti je v praxi nejčastější způsob, jak opční obchod uzavřít.</p>' }
        ]
      },
      /* ---------- 2 ---------- */
      {
        title: 'Call a put',
        blocks: [
          { type: 'text', html: '<p>Opce mají dva základní typy. <span class="term" data-term="call">Kupní opce (call)</span> ti dává právo podkladové aktivum <strong>koupit</strong> za předem danou cenu. <span class="term" data-term="put">Prodejní opce (put)</span> ti dává právo ho za předem danou cenu <strong>prodat</strong>. Této ceně se říká <span class="term" data-term="strike">realizační cena (strike)</span>.</p>' },
          { type: 'compare', items: [
            { title: 'Call = právo koupit', html: '<p>Zamkneš si <strong>nákupní</strong> cenu.</p><p>Uplatnit ho má smysl, když akcie stojí <strong>nad</strong> strikem.</p><p>Vydělává na <strong>růstu</strong> ceny.</p>' },
            { title: 'Put = právo prodat', html: '<p>Zamkneš si <strong>prodejní</strong> cenu.</p><p>Uplatnit ho má smysl, když akcie stojí <strong>pod</strong> strikem.</p><p>Vydělává na <strong>poklesu</strong> ceny.</p>' }
          ] },
          { type: 'text', html: '<p>Příklad: akcie XYZ dnes stojí 100 $ a ty koupíš call se strikem 100 $. Když XYZ do expirace vystoupá na 120 $, můžeš akcie koupit za 100 $, přestože na trhu stojí 120 $ – tvoje právo má hodnotu 20 $ na akcii. Když XYZ spadne na 80 $, právo koupit za 100 $ nemá smysl využít a opce propadne.</p>' +
            '<p>Put funguje zrcadlově. S putem se strikem 100 $ můžeš akcie prodat za 100 $, i když XYZ spadla na 80 $ – právo má hodnotu 20 $ na akcii. Když XYZ vyroste na 120 $, prodávat za 100 $ nedává smysl a put propadne.</p>' },
          { type: 'callout', variant: 'example', title: 'Put jako pojistka', html: '<p>Vlastníš akcie XYZ a bojíš se propadu? Put funguje podobně jako havarijní pojištění auta. Zaplatíš pojistné (prémii) a doufáš, že pojistku nebudeš potřebovat. Když ale cena akcií prudce spadne, put ti zaručí, že je prodáš za strike, a ztrátu pod strikem ti tak vynahradí.</p>' },
          { type: 'callout', variant: 'tip', title: 'Pomůcka', html: '<p><em>Call</em> si akcie „zavolá“ k sobě – dává právo je koupit. <em>Put</em> je „odloží“ pryč – dává právo je prodat.</p>' },
          { type: 'check', question: { type: 'single',
            q: 'Jana čeká, že akcie XYZ (dnes 100 $) během dvou měsíců výrazně vyroste. Které právo odpovídá jejímu očekávání?',
            options: ['Call – právo koupit XYZ za strike', 'Put – právo prodat XYZ za strike', 'Put – právo koupit XYZ za strike', 'Call – právo prodat XYZ za strike'],
            answer: 0,
            explain: 'Na růst sází call: když XYZ vystoupá nad strike, Jana může akcie koupit levněji, než stojí na trhu. Put vydělává na poklesu. Pozor na častou záměnu: call = koupit, put = prodat.' } }
        ]
      },
      /* ---------- 3 ---------- */
      {
        title: 'Anatomie opce',
        blocks: [
          { type: 'text', html: '<p>Opce na burze jsou standardizované, takže každou přesně popíše pár údajů. Brokeři je zapisují podobně jako na lístku níže: <strong>XYZ · ' + K.fmt.date(EXP) + ' · 100 · C · 4,50</strong>. Rozeberme ho zleva doprava.</p>' },
          { type: 'keyterms', items: [
            { term: 'XYZ', def: '<span class="term" data-term="podklad">Podkladové aktivum (underlying)</span> – akcie, ETF nebo index, ke kterému se opce vztahuje. Od jeho ceny se odvíjí hodnota opce.' },
            { term: K.fmt.date(EXP), def: '<span class="term" data-term="expirace">Datum expirace</span> – poslední den platnosti opce. Standardní měsíční opce končí třetí pátek v měsíci, existují ale i týdenní a dlouhodobé, až na pár let dopředu.' },
            { term: '100', def: 'Realizační cena (strike) – cena za akcii, za kterou můžeš akcie koupit (call) nebo prodat (put).' },
            { term: 'C', def: 'Typ opce – C znamená call, P znamená put.' },
            { term: '4,50', def: 'Prémie – cena opce v dolarech, a to <strong>za jednu akcii</strong>. Kolik stojí celý kontrakt, uvidíš v dalším kroku.' }
          ] },
          { type: 'widget', name: 'anatomy', config: { symbol: 'XYZ', expiry: EXP, strike: 100, type: 'call', premium: 4.5 },
            caption: 'Klepni postupně na jednotlivé části lístku. Pak přepni na put a na prodávajícího a porovnej, kdo má práva a kdo povinnosti.' },
          { type: 'text', html: '<p>Jeden důležitý údaj na lístku nevidíš: <strong>styl opce</strong>. <span class="term" data-term="americka-opce">Americkou opci</span> můžeš uplatnit kdykoli až do expirace – takové jsou opce na americké akcie a ETF, kterým se kurz věnuje. <span class="term" data-term="evropska-opce">Evropskou opci</span> lze uplatnit jen při expiraci; tak fungují třeba opce na index S&amp;P 500 (SPX). Se zeměpisem to nesouvisí, jde jen o pravidla uplatnění.</p>' },
          { type: 'callout', variant: 'info', html: '<p>Na jednu akcii se obchodují desítky, u velkých firem i tisíce různých opcí: několik expirací, u každé řada striků (třeba 90, 95, 100, 105…) a ke každému striku call i put. Přehledné tabulce všech těchto opcí se říká <span class="term" data-term="opcni-retezec">opční řetězec (option chain)</span> – naučíš se ho číst v lekci 10.</p>' }
        ]
      },
      /* ---------- 4 ---------- */
      {
        title: 'Kontrakt = 100 akcií',
        blocks: [
          { type: 'text', html: '<p>Prémie, kterou u opce vidíš v kotaci (třeba 4,50), je vždy <strong>cena za jednu akcii</strong>. Opce se ale po jedné akcii nekupují. Obchoduje se v <span class="term" data-term="kontrakt">kontraktech (contracts)</span> a jeden standardní kontrakt na americkou akcii se vztahuje na <strong>100 akcií</strong>.</p>' },
          { type: 'formula', html: 'Cena celkem = prémie za akcii × 100 × počet kontraktů', note: 'K tomu se připočítávají poplatky brokera.' },
          { type: 'callout', variant: 'example', html: '<p>Call XYZ 100 se kotuje za 4,50 $. Jeden kontrakt tě tedy stojí 4,50 × 100 = <strong>450 $</strong>. Za tuto částku máš právo koupit 100 akcií po 100 $, tedy akcie v hodnotě 10 000 $.</p>' },
          { type: 'text', html: '<p>Stejně se počítá i zisk a ztráta. Když opce zdraží ze 4,50 $ na 6,00 $, vyděláš 1,50 $ na akcii, tedy 150 $ na kontrakt. Když zlevní na 3,00 $, o 150 $ přijdeš.</p>' +
            '<p>Všimni si poměru: za 450 $ ovládáš akcie za 10 000 $. To je zárodek <span class="term" data-term="paka">páky (leverage)</span>, ke které se vrátíme na konci lekce a podrobně v té příští.</p>' },
          { type: 'callout', variant: 'warn', title: 'Za akcii, nebo za kontrakt?', html: '<p>Kotace 4,50 znamená 4,50 $ za akcii, tedy 450 $ za kontrakt. Záměna těchto dvou čísel patří k nejčastějším chybám začátečníků, a proto v kurzu vždy uvádíme, o kterou cenu jde.</p>' },
          { type: 'callout', variant: 'info', html: '<p>Po neobvyklém splitu, fúzi nebo mimořádné dividendě může vzniknout <em>upravený</em> kontrakt, který se vztahuje na jiný počet akcií nebo i na hotovost. Obvykle ho poznáš podle změněného symbolu (třeba XYZ1). Jako začátečník se mu raději vyhni.</p>' },
          { type: 'check', question: { type: 'num',
            q: 'Kolik zaplatíš za 3 kontrakty callu XYZ, když se kotuje za 4,50 $? (v $ celkem, bez poplatků)',
            answer: 1350, tol: 0.01, unit: '$',
            explain: '4,50 $ × 100 akcií × 3 kontrakty = 1 350 $. Častá chyba je zapomenout na násobek 100 a odpovědět 13,50 $.' } }
        ]
      },
      /* ---------- 5 ---------- */
      {
        title: 'Kupující a prodávající',
        blocks: [
          { type: 'text', html: '<p>Každá opce má dvě strany. <strong>Kupující</strong> zaplatí prémii a získá právo. Říká se mu také držitel a jeho pozici <span class="term" data-term="long">long</span>. <strong>Prodávající</strong> prémii inkasuje a převezme povinnost. Jeho pozice je <span class="term" data-term="short">short</span>, a protože opci „vypsal“, říká se mu také <span class="term" data-term="vypisovatel">vypisovatel (writer)</span>.</p>' +
            '<p>Prodávající callu musí na požádání akcie <strong>prodat</strong> za strike, prodávající putu je musí za strike <strong>koupit</strong>. Co jedna strana vydělá, druhá ztratí – bez poplatků je to hra s nulovým součtem.</p>' },
          { type: 'table', caption: 'Čtyři základní opční pozice', stack: true,
            head: ['Pozice', 'Sázka na', 'Max. zisk', 'Max. ztráta'],
            rows: [
              ['Koupený call', 'růst', 'neomezený', 'zaplacená prémie'],
              ['Prodaný call', 'stagnaci nebo pokles', 'přijatá prémie', 'neomezená'],
              ['Koupený put', 'pokles', 'strike − prémie (akcie na nule)', 'zaplacená prémie'],
              ['Prodaný put', 'stagnaci nebo růst', 'přijatá prémie', 'strike − prémie (akcie na nule)']
            ],
            note: 'Částky jsou za akcii, za kontrakt je vynásob 100. Neomezená ztráta prodaného callu platí, když nevlastníš podkladové akcie.' },
          { type: 'text', html: '<p>Když kupující své právo využije, říká se tomu <span class="term" data-term="uplatneni">uplatnění (exercise)</span>. Prodávající se to dozví tak, že dostane <span class="term" data-term="prideleni">přidělení (assignment)</span> – oznámení, že musí svou povinnost splnit. Americkou opci lze uplatnit kdykoli, takže přidělení může přijít i před expirací. Většinou ale přichází až při ní.</p>' +
            '<p>Kupující a prodávající se přitom vůbec neznají. Mezi ně se staví clearingová ústava <span class="term" data-term="occ">OCC (Options Clearing Corporation)</span>, která je protistranou každého obchodu a ručí za jeho splnění. Když někdo opci uplatní, OCC náhodně vybere brokera s odpovídající krátkou pozicí a ten povinnost přidělí některému ze svých klientů.</p>' },
          { type: 'callout', variant: 'warn', html: '<p>Prodávající vydělá nejvýš přijatou prémii, ale ztratit může mnohonásobně víc. Prodeji opcí se proto věnuje až lekce 7 – do té doby se budeme dívat hlavně na kupující.</p>' },
          { type: 'check', question: { type: 'single',
            q: 'Kdo při opčním obchodu dostává prémii a nese povinnost?',
            options: ['Prodávající (vypisovatel)', 'Kupující (držitel)', 'Clearingová ústava OCC', 'Burza, kde se opce obchoduje'],
            answer: 0,
            explain: 'Prémii platí kupující prodávajícímu. Ten ji inkasuje hned, ale musí na požádání akcie prodat (call), nebo koupit (put) za strike. OCC jen ručí za to, že obě strany své závazky splní.' } }
        ]
      },
      /* ---------- 6 ---------- */
      {
        title: 'Co se stane při expiraci',
        blocks: [
          { type: 'text', html: '<p>Každá opce má datum, kdy zaniká. Do té doby ji čeká jeden ze tří osudů:</p>' +
            '<ol><li><strong>Uzavření před expirací.</strong> Kupující opci prodá na burze, prodávající ji zpět koupí. Zisk nebo ztráta je rozdíl mezi nákupní a prodejní cenou opce. Takhle končí většina opčních pozic.</li>' +
            '<li><strong>Uplatnění a přidělení.</strong> Opce, která má při expiraci hodnotu, se uplatní: držitel callu koupí 100 akcií za strike, držitel putu je za strike prodá. Prodávající dostane přidělení a obchod musí splnit.</li>' +
            '<li><strong>Bezcenný zánik.</strong> Opce, kterou nemá smysl uplatnit, propadne. Kupující přijde o celou prémii, prodávající si ji celou nechá.</li></ol>' },
          { type: 'text', html: '<p>Kterou cestou se opce vydá, rozhoduje cena akcie vůči striku. Opce je <span class="term" data-term="itm">v penězích (ITM)</span>, když má smysl ji uplatnit: call, když akcie stojí nad strikem, put, když stojí pod ním. Když akcie stojí na opačné straně striku, je opce <span class="term" data-term="otm">mimo peníze (OTM)</span> a uplatnit ji nemá smysl. Podrobně se na to podíváš v příští lekci.</p>' +
            '<p>O uplatnění při expiraci se nemusíš starat ručně. Opci, která je v penězích aspoň o 0,01 $, OCC automaticky uplatní, pokud nedáš jiný pokyn. U callu to ale znamená nákup 100 akcií, který musíš zaplatit. Když na něj nemáš na účtu dost peněz, broker může pozici před expirací sám uzavřít.</p>' },
          { type: 'widget', name: 'expiry', config: { type: 'call', side: 'long', strike: 100, premium: 4.5, price: 110, lock: ['side'] },
            caption: 'Posouvej cenu XYZ v den expirace. Sleduj, kdy se opce uplatní, kdy propadne a od jaké ceny jsi v zisku. Přepni si i na put.' },
          { type: 'callout', variant: 'key', html: '<p><strong>V penězích ještě neznamená v zisku.</strong> Call 100 koupený za 4,50 $ se při ceně 102 $ uplatní, ale vrátí jen 2 $ na akcii. Po odečtení prémie jsi ve ztrátě 2,50 $ na akcii, tedy 250 $ na kontrakt. Zisk začíná až nad 104,50 $ – této ceně se říká <span class="term" data-term="break-even">bod zvratu (<span class="nowrap">break-even</span>)</span>.</p>' }
        ]
      },
      /* ---------- 7 ---------- */
      {
        title: 'Proč (a proč ne) opce',
        blocks: [
          { type: 'text', html: '<p>Proč lidé opce vůbec používají? Důvodů je několik:</p>' +
            '<ul><li><strong>Páka.</strong> Za 450 $ ovládáš 100 akcií v hodnotě 10 000 $. Když XYZ do expirace vyroste o 10 % na 110 $, call 100 koupený za 4,50 $ bude mít hodnotu 10 $ – zisk 122 %, zatímco akcie vydělala 10 %.</li>' +
            '<li><strong><span class="term" data-term="zajisteni">Zajištění (hedging)</span>.</strong> Put chrání akcie, které už vlastníš, před propadem – jako pojistka.</li>' +
            '<li><strong>Příjem.</strong> Prodávající opcí inkasují prémie. Majitel akcií na ně může prodávat cally – takzvané <span class="term" data-term="covered-call">kryté cally (covered call)</span> – a vybírat za to pravidelnou prémii (lekce 7).</li>' +
            '<li><strong>Omezené riziko kupujícího.</strong> Kdo opci koupí, předem ví, kolik nejvýš může ztratit: zaplacenou prémii.</li>' +
            '<li><strong>Pružnost.</strong> Kombinacemi opcí můžeš sázet i na to, že se cena téměř nepohne, nebo naopak že se pohne hodně, ať už kterýmkoli směrem (lekce 9).</li></ul>' },
          { type: 'text', html: '<p>Stejná páka ale funguje i opačně. Kdyby XYZ zůstala na 100 $, akcie by neztratila nic, kdežto call by propadl a ty bys přišel o celých 450 $ – o 100 % vložených peněz.</p>' },
          { type: 'callout', variant: 'warn', title: 'Rizika, o kterých musíš vědět', html: '<ul>' +
            '<li>Kupující může přijít o <strong>celou prémii</strong> – a stává se to často.</li>' +
            '<li><strong>Čas hraje proti kupujícímu.</strong> S blížící se expirací opce ztrácí hodnotu, i když se cena akcie nehýbe.</li>' +
            '<li>Musíš trefit směr, velikost i načasování pohybu – nestačí mít pravdu „někdy“.</li>' +
            '<li>Prodávající může ztratit mnohonásobek přijaté prémie, u <span class="term" data-term="nekryta-opce">nekrytého callu</span> (prodaného bez vlastněných akcií) teoreticky neomezeně.</li>' +
            '<li>Opce jsou složitější než akcie a každý obchod stojí poplatky i rozdíl mezi nákupní a prodejní cenou.</li></ul>' },
          { type: 'text', html: '<p>A kde se s opcemi obchoduje? Opce na americké akcie, ETF a indexy jsou kotované na regulovaných burzách. Nejznámější je chicagská burza Cboe, kde v roce 1973 začal burzovní obchod se standardizovanými opcemi. Ty se k nim dostaneš přes brokera, který opce nabízí.</p>' +
            '<p>Broker ti opce nezpřístupní automaticky. Nejdřív se zeptá na tvé zkušenosti a finanční situaci a podle toho ti přidělí <span class="term" data-term="urovne-opravneni">úroveň oprávnění</span>. Nejnižší úrovně obvykle zahrnují kryté cally a nákup opcí, rizikovější strategie jako nekrytý prodej přicházejí na řadu až později.</p>' }
        ]
      }
    ],
    summary: [
      'Opce je <strong>právo, ne povinnost</strong>, koupit (call) nebo prodat (put) podkladové aktivum za strike do expirace.',
      'Kupující platí <strong>prémii</strong> a víc než ni ztratit nemůže; prodávající ji inkasuje a nese povinnost.',
      'Prémie se kotuje <strong>za akcii</strong>, kontrakt má 100 akcií: 4,50 $ = 450 $ za kontrakt.',
      'Uplatnění provádí kupující, přidělení dostává prodávající; splnění obchodů garantuje OCC.',
      'Při expiraci se opce v penězích (aspoň o 0,01 $) automaticky uplatní a opce mimo peníze propadne. Většina pozic se ale uzavře dřív.',
      'Opce nabízejí páku, zajištění i příjem – kupující ale často přijde o celou prémii a prodávající může ztratit mnohem víc, než inkasoval.'
    ],
    quiz: {
      pool: [
        { id: 'q1', type: 'single', q: 'Co dává držiteli kupní opce (call)?',
          options: ['Právo koupit akcie za strike do expirace', 'Povinnost koupit akcie za strike při expiraci', 'Právo prodat akcie za strike do expirace', 'Povinnost prodat akcie za strike při přidělení'],
          answer: 0,
          explain: 'Call = právo koupit. Držitel má vždy jen práva; povinnost nese prodávající – u callu povinnost prodat akcie za strike, když dostane přidělení.' },
        { id: 'q2', type: 'single', q: 'Petr vlastní akcie XYZ a bojí se propadu ceny. Která opční pozice mu může posloužit jako pojistka?',
          options: ['Koupený put', 'Koupený call', 'Prodaný put', 'Prodaný call'],
          answer: 0,
          explain: 'Koupený put dává Petrovi právo prodat akcie za strike, takže ztrátu pod strikem mu vynahradí. Call vydělává na růstu a prodaný put by ho naopak zavázal akcie při poklesu ještě přikoupit.' },
        { id: 'q3', type: 'gen', gen: function (rnd, K) {
          var n = rnd.int(2, 9), p = rnd.step(0.4, 8, 0.05), typ = rnd.pick(['callu', 'putu']);
          var tot = K.round(n * p * 100, 2);
          return { type: 'num',
            q: 'Prémie ' + typ + ' XYZ je ' + K.fmt.money(p) + '. Kolik zaplatíš za ' + n + ' ' + kontrakty(n) + '? (v $ celkem, bez poplatků)',
            answer: tot, tol: 0.01, unit: '$',
            explain: K.fmt.money(p) + ' × 100 akcií × ' + n + ' = ' + K.fmt.money(tot, 0) + '. Prémie je cena za jednu akcii a kontrakt jich zahrnuje 100 – zapomenutý násobek 100 je nejčastější chyba.' };
        } },
        { id: 'q4', type: 'gen', gen: function (rnd, K) {
          var n = rnd.int(2, 6), p = rnd.step(0.5, 9, 0.1);
          var tot = K.round(n * p * 100, 2);
          return { type: 'num',
            q: 'Za ' + n + ' ' + kontrakty(n) + ' putu XYZ jsi zaplatil ' + K.fmt.money(tot, 0) + ' (bez poplatků). Jaká byla prémie? (v $ za akcii)',
            answer: p, tol: 0.01, unit: '$',
            explain: K.fmt.money(tot, 0) + ' / (' + n + ' × 100 akcií) = ' + K.fmt.money(p) + ' za akcii. Opční kotace je vždy cena za jednu akcii, ne za kontrakt.' };
        } },
        { id: 'q5', type: 'gen', gen: function (rnd, K) {
          var k = rnd.step(40, 150, 5), s = k + rnd.step(1, 15, 1), n = rnd.int(1, 4);
          var cash = n * k * 100;
          return { type: 'num',
            q: 'XYZ stojí ' + K.fmt.short(s) + ' $ a ty uplatníš ' + n + ' ' + kontrakty(n) + ' callu se strikem ' + K.fmt.short(k) + ' $. Kolik zaplatíš za akcie? (v $ celkem)',
            answer: cash, tol: 0.01, unit: '$',
            explain: 'Při uplatnění callu kupuješ za strike, ne za tržní cenu: ' + n + ' × 100 akcií × ' + K.fmt.short(k) + ' $ = ' + K.fmt.money(cash, 0) + '. Tržní cena ' + K.fmt.short(s) + ' $ jen říká, kolik takové akcie právě stojí.' };
        } },
        { id: 'q6', type: 'gen', gen: function (rnd, K) {
          var typ = rnd.pick(['call', 'put']), k = rnd.step(50, 150, 5);
          var s = k + rnd.step(1, 12, 1) * (rnd() < 0.5 ? -1 : 1);
          var itm = typ === 'call' ? s > k : s < k;
          var ans = itm ? (typ === 'call' ? 0 : 1) : 2;
          var ks = K.fmt.short(k) + ' $', ss = K.fmt.short(s) + ' $';
          var explain;
          if (ans === 0) explain = 'Call je v penězích – XYZ (' + ss + ') je nad strikem ' + ks + '. Při expiraci se proto automaticky uplatní a koupíš 100 akcií za ' + ks + ' (pokud na ně máš peníze).';
          else if (ans === 1) explain = 'Put je v penězích – XYZ (' + ss + ') je pod strikem ' + ks + '. Při expiraci se proto automaticky uplatní a prodáš 100 akcií za ' + ks + '; pokud je nevlastníš, vznikne ti krátká pozice v akciích.';
          else explain = 'Opce je mimo peníze – ' + (typ === 'call' ? 'XYZ (' + ss + ') je pod strikem ' + ks : 'XYZ (' + ss + ') je nad strikem ' + ks) + ', takže uplatnit ji nemá smysl. Propadne bezcenná a ty přijdeš o zaplacenou prémii, nic víc. Na další expiraci se opce sama nikdy nepřesouvá.';
          return { type: 'single',
            q: 'Máš koupený ' + typ + ' XYZ se strikem ' + ks + '. V den expirace skončí XYZ na ' + ss + ' a ty nic neuděláš. Co se s opcí stane?',
            options: ['Uplatní se a ty koupíš 100 akcií za strike', 'Uplatní se a ty prodáš 100 akcií za strike', 'Propadne bezcenná a ty přijdeš o prémii', 'Automaticky se přesune na další expiraci'],
            answer: ans, explain: explain };
        } },
        { id: 'q7', type: 'single', q: 'Co je přidělení (assignment)?',
          options: ['Oznámení prodávajícímu, že musí splnit povinnost z opce', 'Rozhodnutí kupujícího využít své právo z opce', 'Převod opce na jiného kupujícího před expirací', 'Připsání prémie na účet prodávajícího po obchodu'],
          answer: 0,
          explain: 'Přidělení dostává prodávající, když kupující opci uplatní. Samotné využití práva kupujícím se nazývá uplatnění (exercise) – tyhle dva pojmy se často pletou.' },
        { id: 'q8', type: 'single', q: 'Opce XYZ se kotuje za 2,30 $. Co to znamená?',
          options: ['Kontrakt stojí 230 $, protože zahrnuje 100 akcií', 'Kontrakt stojí 2,30 $ bez ohledu na počet akcií', 'Za 2,30 $ získáš právo na 1 000 akcií XYZ', 'Kontrakt stojí 23 $, protože zahrnuje 10 akcií'],
          answer: 0,
          explain: 'Prémie se kotuje za jednu akcii a standardní kontrakt zahrnuje 100 akcií: 2,30 × 100 = 230 $. Záměna ceny za akcii a za kontrakt je častá chyba začátečníků.' },
        { id: 'q9', type: 'tf', q: 'Kupující opce může ztratit víc peněz, než kolik zaplatil na prémii (bez poplatků).',
          answer: false,
          explain: 'Kupující má jen právo, žádnou povinnost. Nejhorší, co se mu může stát, je, že opce propadne bezcenná a on přijde o celou zaplacenou prémii. Poplatky brokerovi k tomu přidají jen malou částku.' },
        { id: 'q10', type: 'tf', q: 'Prodávající putu může být povinen koupit akcie za strike, i když na trhu stojí mnohem méně.',
          answer: true,
          explain: 'Prodávající putu převzal povinnost akcie za strike koupit. Když dostane přidělení, musí je koupit za strike, i kdyby tržní cena byla výrazně nižší – proto může ztratit mnohem víc, než inkasoval.' },
        { id: 'q11', type: 'single', q: 'Jaký je rozdíl mezi americkou a evropskou opcí?',
          options: ['Americkou lze uplatnit kdykoli do expirace, evropskou jen při expiraci', 'Americká se obchoduje v USA, evropská jen na evropských burzách', 'Americká se vztahuje na 100 akcií, evropská jen na 10 akcií', 'Evropskou lze uplatnit kdykoli do expirace, americkou jen při expiraci'],
          answer: 0,
          explain: 'Rozdíl je jen ve stylu uplatnění, ne v místě obchodování. Opce na americké akcie jsou americké, opce na index S&amp;P 500 (SPX) jsou evropské.' },
        { id: 'q12', type: 'single', q: 'Jakou roli hraje OCC (Options Clearing Corporation)?',
          options: ['Je protistranou obchodů a ručí za jejich splnění', 'Stanovuje ceny, za které se opce na burze obchodují', 'Rozhoduje za kupující, kdy mají opce uplatnit', 'Vrací kupujícím prémii, když opce propadne'],
          answer: 0,
          explain: 'OCC stojí mezi kupujícím a prodávajícím, takže se nemusíš bát, že protistrana nezaplatí. Ceny určuje trh (nabídka a poptávka), ne OCC, a o uplatnění rozhoduje držitel.' },
        { id: 'q13', type: 'multi', q: 'Vyber všechna tvrzení, která platí pro koupenou opci (long).',
          options: ['Prémii platíš hned při nákupu', 'Maximální ztráta je zaplacená prémie', 'Opci můžeš před expirací prodat', 'Při přidělení musíš dodat akcie za strike', 'Prémie se ti vrátí, když opci neuplatníš'],
          answers: [0, 1, 2],
          explain: 'Kupující platí prémii předem, víc než ni ztratit nemůže a opci může kdykoli prodat. Přidělení se týká prodávajícího a zaplacená prémie se nevrací.' },
        { id: 'q14', type: 'single', q: 'Co je realizační cena (strike)?',
          options: ['Cena, za kterou lze podle opce akcie koupit nebo prodat', 'Cena, za kterou se opce obchoduje na burze', 'Cena akcie v den expirace opce', 'Cena akcie v okamžiku nákupu opce'],
          answer: 0,
          explain: 'Strike je pevně sjednaná cena za akcii, za kterou držitel může akcie koupit (call) nebo prodat (put). Cena samotné opce se jmenuje prémie – tyto dva pojmy si začátečníci často pletou.' }
      ]
    }
  });
})();
