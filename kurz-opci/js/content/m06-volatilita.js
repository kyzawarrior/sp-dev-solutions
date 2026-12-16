/*
 * Lekce 6 — Volatilita.
 * Čísla odpovídají K.bs (XYZ 100 $, IV 30 %, r 4 %, bez dividend, T = dny / 365) a widgetům:
 * očekávaný pohyb 30 dní ±8,60 $, ATM straddle 30 dní 3,59 + 3,26 = 6,85 $,
 * hledání IV: call 100 (30 dní) za 4,73 $ ↔ IV 40 %,
 * IV crush: call 100 (7 dní, IV 80 %) 4,45 $ → den po výsledcích XYZ 103 $, IV 35 % → 3,75 $.
 * Sklon volatility v kroku 6 je ilustrační (IV podle striku zadané ručně), ceny počítá model.
 */
(function () {
  'use strict';
  var K = window.Kurz;
  var f = K.fmt;
  var NB = '\u00a0';
  var S0 = 100, IV = 0.30, R = 0.04;

  /* Pevné mezery v číslech („10 000 $“, „30 %“), aby se na úzkém displeji nerozdělila na dva řádky. */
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
  /* Black–Scholes cena za akcii zaokrouhlená na centy */
  function bs(type, strike, days, o) {
    o = o || {};
    return K.round(K.bs.price({ type: type, S: o.S == null ? S0 : o.S, K: strike, T: days / 365,
      sigma: o.iv == null ? IV : o.iv, r: o.r == null ? R : o.r }), 2);
  }

  /* Krok 1: pravidlo šestnácti */
  var rowsDaily = [0.16, 0.24, 0.32, 0.48].map(function (v) {
    return [f.pct(v, 0), '±' + f.pct(v / 16, 1), '±' + f.money(S0 * v / 16)];
  });

  /* Krok 3: očekávaný pohyb 30 dní */
  var EM = K.round(K.bs.expectedMove(S0, IV, 30), 2);                 // 8,60 $
  var C30 = bs('call', 100, 30), P30 = bs('put', 100, 30);             // 3,59 / 3,26 $

  /* Krok 6: ilustrační sklon volatility */
  var SKEW = { 90: 0.36, 95: 0.33, 100: 0.30, 105: 0.28, 110: 0.27 };
  function skewRow(label, type, k) {
    return [label, f.pct(SKEW[k], 0), f.money(bs(type, k, 30, { iv: SKEW[k] })), f.money(bs(type, k, 30))];
  }
  var rowsSkew = [
    skewRow('Put 90', 'put', 90),
    skewRow('Put 95', 'put', 95),
    skewRow('Put 100', 'put', 100),
    skewRow('Call 100', 'call', 100),
    skewRow('Call 105', 'call', 105),
    skewRow('Call 110', 'call', 110)
  ];
  var put90s = bs('put', 90, 30, { iv: SKEW[90] }), call110s = bs('call', 110, 30, { iv: SKEW[110] });
  var bearPutFlat = K.round(P30 - bs('put', 90, 30), 2), bearPutSkew = K.round(P30 - put90s, 2);
  var bullCallFlat = K.round(C30 - bs('call', 110, 30), 2), bullCallSkew = K.round(C30 - call110s, 2);

  /* Krok 7: VIX → očekávaný pohyb S&P 500 za 30 dní */
  function vixRow(v, mood) { return [String(v), mood, '±' + f.pct(v / 100 * Math.sqrt(30 / 365), 1)]; }
  var rowsVix = [vixRow(12, 'velký klid'), vixRow(20, 'běžný stav'), vixRow(30, 'nervozita, strach'), vixRow(80, 'panika (2008, březen 2020)')];

  K.addModule(nb({
    id: 'volatilita',
    order: 6,
    part: 'B',
    title: 'Volatilita',
    subtitle: 'Kolik pohybu trh čeká a kolik za něj platíš',
    minutes: 25,
    intro: '<p>Volatilita je jediný vstup do ceny opce, který předem nikdo nezná. Naučíš se ji měřit, z cen opcí vyčteš, jak velký pohyb trh čeká, a poznáš, kdy jsou opce drahé a kdy levné. Uvidíš také, proč můžeš prodělat, i když jsi správně odhadl směr.</p>',
    goals: [
      'Rozlišíš historickou a implikovanou volatilitu',
      'Spočítáš z IV očekávaný pohyb akcie',
      'Posoudíš, jestli je IV vysoká, nebo nízká (IV rank a IV percentil)',
      'Pochopíš propad IV po výsledcích hospodaření',
      'Poznáš sklon volatility a index VIX',
      'Zvážíš, za co platí kupující a za co prodávající volatility'
    ],
    steps: [
      /* ---------- 1 ---------- */
      {
        title: 'Co je volatilita',
        blocks: [
          { type: 'text', html: '<p>Dvě akcie stojí na začátku i na konci roku 100 $. První se celý rok držela mezi 95 a 105 $, druhá se mezitím propadla na 60 $ a pak vyletěla na 140 $. Výsledek je stejný, cesta úplně jiná. <span class="term" data-term="volatilita">Volatilita</span> měří právě tu cestu – jak moc cena kolísá. O směru neříká nic.</p>' +
            '<p>Statisticky je volatilita <strong>směrodatná odchylka</strong> denních procentních změn ceny (zhruba typická velikost jednoho denního výkyvu), převedená na celý rok. Když ji spočítáš z minulých cen, dostaneš <span class="term" data-term="hv">historickou volatilitu (HV)</span>. Často se počítá z posledních 20 nebo 30 obchodních dní.</p>' },
          { type: 'formula', html: 'Denní pohyb ≈ roční volatilita / 16', note: 'Rok má asi 252 obchodních dní a √252 ≈ 15,9 ≈ 16. Obráceně: roční volatilita ≈ denní pohyb × 16.' },
          { type: 'callout', variant: 'example', html: '<p>Denní změny ceny XYZ mají za poslední měsíc směrodatnou odchylku 1,5 %. Historická volatilita je tedy zhruba 1,5 × 16 = 24 % (přesněji 1,5 × √252 ≈ 1,5 × 15,87 ≈ 23,8 %).</p>' },
          { type: 'text', html: '<p>Proč se dělí zrovna odmocninou? Náhodné výkyvy se v čase zčásti vyruší, takže rozkmit ceny neroste s časem, ale s jeho <strong>odmocninou</strong>. Za čtyřikrát delší dobu se akcie typicky pohne jen dvakrát víc. Stejnou odmocninu jsi viděl v lekci 4 u ceny opce na penězích.</p>' +
            '<p>Volatilita 30 % zjednodušeně znamená, že akcie za 100 $ skončí za rok zhruba ve dvou případech ze tří mezi 70 a 130 $. Za jeden den se typicky pohne asi o 30 / 16 ≈ 1,9 %.</p>' },
          { type: 'table', caption: 'Pravidlo šestnácti: typický denní pohyb', head: ['Roční<br>volatilita', 'Denní<br>pohyb', 'U akcie<br>za 100 $'], num: [0, 1, 2], rows: rowsDaily,
            note: 'Takto velký nebo menší pohyb přijde zhruba ve dvou dnech ze tří. Ve zbylých dnech je pohyb větší.' },
          { type: 'check', question: { type: 'num', q: 'Akcie XYZ má roční volatilitu 40 %. O kolik procent se podle pravidla šestnácti typicky pohne za jeden obchodní den? (v %, na 2 desetinná místa)', answer: 2.5, tol: 0.01, unit: '%',
            explain: '40 % / 16 = 2,50 %. U akcie za 100 $ je to zhruba ±2,50 $ denně. Pozor, nedělí se 365 ani 252: denní pohyb je roční volatilita vydělená <em>odmocninou</em> z počtu obchodních dní.' } }
        ]
      },
      /* ---------- 2 ---------- */
      {
        title: 'Implikovaná volatilita',
        blocks: [
          { type: 'text', html: '<p>Historická volatilita se dívá dozadu. Pro cenu opce je ale důležité, jak bude akcie kolísat <em>do expirace</em> – a to nikdo neví. Trh to „řekne“ cenou: kupující a prodávající se dohodnou na ceně opce a z ní se <span class="term" data-term="black-scholes">Black–Scholesovým modelem</span> dopočítá volatilita, která k té ceně vede. To je <span class="term" data-term="iv">implikovaná volatilita (IV)</span>.</p>' +
            '<p>Vyzkoušej si to. Na trhu se call 100 na XYZ s expirací za 30 dní obchoduje za 4,73 $. Jakou volatilitu trh čeká?</p>' },
          { type: 'widget', name: 'pricelab', config: { type: 'call', S: 100, K: 100, days: 30, iv: 0.30, r: 0.04, controls: ['iv'], show: { split: false, greeks: false, chart: 'iv' }, ranges: { iv: [0.10, 0.80] } },
            caption: 'Posouvej IV, dokud model neukáže cenu 4,73 $. Přesně takhle se implikovaná volatilita počítá – jen to za tebe udělá počítač.' },
          { type: 'reveal', label: 'Ukaž řešení', html: '<p>Cenu 4,73 $ dává model při IV 40 %. Trh tedy čeká víc pohybu než 30 %, se kterými počítáme jinde v kurzu. Kdyby se call obchodoval za 2,45 $, vyšla by IV jen 20 %.</p>' },
          { type: 'text', html: '<p>IV je cena opce přepsaná do procent. Díky tomu můžeš srovnávat opce s různými striky, expiracemi i podklady. Věta „call stojí 4,73 $“ sama o sobě moc neřekne. Věta „call má IV 40 %, ale historická volatilita akcie je jen 25 %“ už ano.</p>' +
            '<p>Co všechno se v IV skrývá? Hlavně odhad trhu, jak moc bude akcie kolísat, ale i strach a poptávka po ochraně. Když se blíží důležitá zpráva nebo trh panikaří, kupující jsou ochotni za opce platit víc a IV roste.</p>' },
          { type: 'compare', items: [
            { title: 'Historická volatilita (HV)', html: '<p>Počítá se z minulých cen akcie. Říká, jak moc akcie kolísala. Pro zvolené období je jen jedna.</p>' },
            { title: 'Implikovaná volatilita (IV)', html: '<p>Počítá se z dnešních cen opcí. Říká, jak moc trh čeká, že bude kolísat. Každý strike a každá expirace mají svou vlastní IV.</p>' }
          ] },
          { type: 'callout', variant: 'key', html: '<p>Když obchodníci mluví o „drahých“ nebo „levných“ opcích, myslí tím vysokou, nebo nízkou IV – ne cenu v dolarech. Opce za 0,50 $ může být drahá a opce za 10 $ levná.</p>' }
        ]
      },
      /* ---------- 3 ---------- */
      {
        title: 'Očekávaný pohyb',
        blocks: [
          { type: 'text', html: '<p>Z IV snadno spočítáš, jak velký pohyb trh do expirace čeká – <span class="term" data-term="ocekavany-pohyb">očekávaný pohyb (expected move)</span>. Roční volatilitu stačí přepočítat na čas zbývající do expirace – zase pomocí odmocniny.</p>' },
          { type: 'formula', html: 'Očekávaný pohyb = S × IV × √(dny / 365)', note: 'S = cena akcie, IV jako desetinné číslo (30 % = 0,30), dny = kalendářní dny do expirace. Výsledek je jedna směrodatná odchylka (1σ).' },
          { type: 'callout', variant: 'example', html: '<p>XYZ stojí 100 $, IV je 30 % a do expirace zbývá 30 dní: 100 × 0,30 × √(30/365) = 100 × 0,30 × 0,2867 = <strong>' + f.money(EM) + '</strong>.</p>' +
            '<ul><li>Zhruba v 68 % případů (±1σ) skončí XYZ mezi ' + f.num(S0 - EM) + ' a ' + f.money(S0 + EM) + '.</li>' +
            '<li>Zhruba v 95 % případů (±2σ) mezi ' + f.num(S0 - 2 * EM) + ' a ' + f.money(S0 + 2 * EM) + '.</li></ul>' },
          { type: 'widget', name: 'expmove', config: { S: 100, iv: 0.30, days: 30, controls: ['S', 'iv', 'days'] },
            caption: 'Nastav 120 dní: čas je čtyřikrát delší, ale očekávaný pohyb jen dvojnásobný (17,20 $). Pak zkus 7 dní a měň IV.' },
          { type: 'text', html: '<p>Očekávaný pohyb ani nemusíš počítat, trh ti ho prozradí cenou <span class="term" data-term="straddle">straddlu</span>. To je koupený call a koupený put se stejným strikem na penězích a se stejnou expirací. Straddle při expiraci vyplatí velikost pohybu bez ohledu na směr, a proto stojí zhruba <strong>0,8 × očekávaný pohyb</strong>.</p>' +
            '<p>U XYZ: straddle 100 stojí ' + f.num(C30) + ' + ' + f.num(P30) + ' = ' + f.money(C30 + P30) + ', zatímco 0,8 × ' + f.num(EM) + ' = ' + f.money(0.8 * EM) + '. Obráceně platí: očekávaný pohyb ≈ cena straddlu / 0,8. Takhle se před výsledky hospodaření rychle odhaduje, jak velký skok trh čeká.</p>' +
            '<p>Pozor, obchodní platformy „očekávaný pohyb“ nepočítají všechny stejně, některé vycházejí rovnou z ceny straddlu. Než jejich číslo použiješ, zjisti, co přesně ukazuje.</p>' },
          { type: 'reveal', label: 'Proč právě 0,8?', html: '<p>Straddle při expiraci vyplatí |S − K|, tedy velikost pohybu bez ohledu na směr. Při normálním rozdělení je průměrná velikost pohybu √(2/π) ≈ 0,8násobek směrodatné odchylky. Malých pohybů je víc než velkých, proto je průměr menší než 1σ.</p>' },
          { type: 'callout', variant: 'warn', title: 'Tlusté chvosty', html: '<p>Pásma 68 % a 95 % platí pro normální rozdělení, se kterým počítá model. Skutečné trhy mají <strong>tlusté chvosty (fat tails)</strong>: velké pohyby přicházejí častěji, než model čeká. 19. října 1987 spadl index S&amp;P 500 za jediný den o víc než 20 % – podle normálního rozdělení by takový pád neměl přijít prakticky nikdy. Očekávaný pohyb ber jako měřítko, ne jako hranici.</p>' }
        ]
      },
      /* ---------- 4 ---------- */
      {
        title: 'IV rank a IV percentil',
        blocks: [
          { type: 'text', html: '<p>Je IV 40 % hodně, nebo málo? Záleží na akcii. U klidné velké firmy by to byla výjimečně vysoká hodnota, u malé biotechnologické firmy spíš běžná. Dnešní IV proto srovnáváš s její vlastní historií za poslední rok. Nejčastěji pomocí <span class="term" data-term="iv-rank">IV ranku (IVR)</span>.</p>' },
          { type: 'formula', html: 'IV rank = (IV dnes − roční minimum) / (roční maximum − roční minimum) × 100', note: 'Vychází od 0 % (IV je na ročním minimu) do 100 % (IV je na ročním maximu).' },
          { type: 'callout', variant: 'example', html: '<p>IV XYZ je dnes 36 %. Za poslední rok byla nejníž 20 % a nejvýš 60 %. IV rank = (36 − 20) / (60 − 20) × 100 = 16 / 40 × 100 = <strong>40 %</strong>. Dnešní IV leží ve dvou pětinách ročního rozpětí.</p>' },
          { type: 'text', html: '<p><strong>IV percentil</strong> se ptá jinak: v kolika procentech dní za poslední rok byla IV nižší než dnes? Rozdíl je důležitý, když rozpětí zkreslí jediný extrém.</p>' +
            '<p>Dejme tomu, že se IV XYZ většinu roku držela mezi 20 a 30 % a jen během jednoho měsíce paniky vyskočila až na 60 %. IV rank je pořád 40 %, ale IV byla nižší než dnes zhruba v 90 % dní – IV percentil je kolem 90 %. Dnešních 36 % je tedy na poměry XYZ vysoko, i když IV rank vypadá průměrně.</p>' },
          { type: 'callout', variant: 'tip', title: 'Vodítko, ne pravidlo', html: '<p>Vysoký IV rank (třeba nad 50 %) znamená, že opce jsou na poměry dané akcie drahé, a prodávající za ně inkasují vyšší prémie. Nízký IV rank znamená levné opce, což hraje spíš do karet kupujícím. Je to ale jen vodítko: IV bývá vysoká z dobrého důvodu (blíží se zpráva, trh je nervózní) a může ještě vzrůst. Platformy navíc IV rank počítají různě, třeba z různých expirací.</p>' },
          { type: 'check', question: { type: 'num', q: 'IV akcie je dnes 42 %. Za posledních 12 měsíců byla nejníž 18 % a nejvýš 66 %. Jaký je IV rank? (v %)', answer: 50, tol: 0.01, unit: '%',
            explain: 'IV rank = (42 − 18) / (66 − 18) × 100 = 24 / 48 × 100 = 50 %. Dnešní IV je přesně uprostřed ročního rozpětí. Častá chyba je dělit samotným maximem: 42 / 66 by dalo asi 64 %.' } }
        ]
      },
      /* ---------- 5 ---------- */
      {
        title: 'Výsledky hospodaření a IV crush',
        blocks: [
          { type: 'text', html: '<p>Americké firmy zveřejňují <strong>výsledky hospodaření (earnings)</strong> jednou za čtvrtletí. Akcie po nich často skočí o několik procent, ale nikdo předem neví kterým směrem. Tuhle nejistotu trh započítá do cen opcí: před výsledky roste IV hlavně u opcí, které expirují brzy po nich.</p>' +
            '<p>Jakmile jsou čísla venku, nejistota zmizí a IV se propadne. Tomu se říká <span class="term" data-term="iv-crush">propad IV (IV crush)</span>. Opce pak můžou zlevnit, i když se akcie pohne správným směrem.</p>' },
          { type: 'callout', variant: 'example', title: 'Správný směr, a přesto ztráta', html: '<p>XYZ stojí 100 $ a večer zveřejní výsledky. Call 100 s expirací za 7 dní má IV 80 % a stojí <strong>4,45 $</strong> (445 $ za kontrakt). Trh tím čeká týdenní pohyb asi ±11 $.</p>' +
            '<p>Druhý den XYZ vzroste o 3 % na 103 $. Nejistota zmizí a IV spadne na 35 %. Call pak stojí jen <strong>3,75 $</strong> – na kontraktu ztrácíš asi 70 $, ačkoli jsi trefil směr.</p>' },
          { type: 'widget', name: 'scenario', config: { legs: [{ kind: 'call', side: 'long', strike: 100, qty: 1 }], S: 100, days: 7, iv: 0.80, r: 0.04,
            presets: [
              { name: '+3 %, IV na 35 %', dS: 0.03, dDays: 1, dIV: -0.45 },
              { name: 'Beze změny, IV na 35 %', dS: 0, dDays: 1, dIV: -0.45 },
              { name: '+3 %, IV zůstane 80 %', dS: 0.03, dDays: 1, dIV: 0 },
              { name: '+10 %, IV na 35 %', dS: 0.10, dDays: 1, dIV: -0.45 }
            ], showBreakdown: true },
            caption: 'Každý scénář ukazuje den po výsledcích. Klepni postupně na všechny čtyři a v rozkladu sleduj, kolik ubrala vega a kolik přidala delta.' },
          { type: 'text', html: '<p>Co scénáře ukazují (za kontrakt):</p>' +
            '<ul><li><strong>+3 %, IV na 35 %:</strong> −71 $. To je příklad výše (70 $ tam vyšlo ze zaokrouhlených cen).</li>' +
            '<li><strong>Beze změny, IV na 35 %:</strong> −263 $. Tolik stojí samotný propad IV a jeden den času.</li>' +
            '<li><strong>+3 %, IV zůstane 80 %:</strong> +141 $. Takhle by obchod dopadl bez propadu IV.</li>' +
            '<li><strong>+10 %, IV na 35 %:</strong> +564 $. Dost velký pohyb propad IV přebije.</li></ul>' +
            '<p>V rozkladu si všimni řádku „Zbytek“: tady je velký, u skoku o 10 % přes 139 $. IV se změnila o 45 bodů a při tak velkých změnách řecká písmena ujíždějí. Čísla v seznamu jsou proto z přesného přecenění, z řádku „Skutečnost“.</p>' +
            '<p>Aby call den po výsledcích vyšel aspoň na nulu, musela by XYZ vyrůst zhruba na 103,90 $. A nepomohla by ani sázka na pohyb oběma směry: straddle 100 by před výsledky stál 8,83 $ a druhý den (XYZ 103 $, IV 35 %) jen 4,43 $, ztratil by tedy skoro polovinu.</p>' },
          { type: 'callout', variant: 'key', html: '<p>U výsledků hospodaření nestačí trefit směr. Kupující opce potřebuje pohyb větší, než trh už zaplatil v ceně opce. Prodávající na propadu IV vydělává – ale jen do chvíle, kdy akcie skočí víc, než trh čekal.</p>' }
        ]
      },
      /* ---------- 6 ---------- */
      {
        title: 'Úsměv a sklon volatility',
        blocks: [
          { type: 'text', html: '<p>Kdyby Black–Scholesův model platil přesně, měly by všechny opce na stejnou akcii se stejnou expirací stejnou IV. Ve skutečnosti se IV liší strike od striku. Když ji vyneseš do grafu podle striku, dostaneš křivku, které se podle tvaru říká <strong>úsměv volatility (volatility smile)</strong>, nebo <span class="term" data-term="skew">sklon volatility (skew)</span>.</p>' +
            '<p>U akcií a akciových indexů je typický sklon: <strong>OTM puty mají vyšší IV než stejně vzdálené OTM cally</strong>. Investoři totiž za ochranu před propadem platí víc a trhy navíc padají prudčeji, než rostou. Výrazný sklon se drží od krachu v říjnu 1987, který ukázal, že velké propady nejsou tak vzácné, jak model čeká.</p>' },
          { type: 'table', caption: 'Opce XYZ (100 $) s expirací za 30 dní: typický akciový sklon', head: ['Opce', 'IV', 'Cena<br>se sklonem', 'Cena při<br>IV 30 %'], num: [1, 2, 3], rows: rowsSkew,
            note: 'Puty 90 a 95 a cally 105 a 110 jsou mimo peníze (OTM). IV jednotlivých striků jsou ilustrační, ale takový tvar na akciových trzích běžně uvidíš. Ceny za akcii.' },
          { type: 'text', html: '<p>Při jedné IV 30 % by byl call 110 dražší (' + f.money(bs('call', 110, 30)) + ') než stejně vzdálený put 90 (' + f.money(bs('put', 90, 30)) + '). Se sklonem je to naopak: put 90 stojí ' + f.money(put90s) + ', call 110 jen ' + f.money(call110s) + '. Ochrana před propadem je drahá, sázka na velký růst levná.</p>' +
            '<p>Jinde vypadá křivka jinak. U měn bývá souměrnější – opravdový úsměv, kdy mají vyšší IV OTM opce na obou stranách. U některých komodit, kde hrozí spíš prudký růst ceny (třeba u zemědělských plodin při neúrodě), mívají naopak vyšší IV OTM cally.</p>' +
            '<p>Sklon mění i ceny <span class="term" data-term="vertikalni-spread">vertikálních spreadů</span> z lekce 8 (tam pro jednoduchost počítáme s jednou IV 30 %). Když koupíš put 100 a prodáš drahý put 90, zaplatíš ' + f.money(bearPutSkew) + ' místo ' + f.money(bearPutFlat) + '. Když koupíš call 100 a prodáš levný call 110, zaplatíš naopak ' + f.money(bullCallSkew) + ' místo ' + f.money(bullCallFlat) + '.</p>' },
          { type: 'check', question: { type: 'single', q: 'XYZ stojí 100 $ a její opce mají typický akciový sklon volatility. Která z opcí se stejnou expirací má nejvyšší IV?', options: ['Put 90', 'Call 110', 'Call 105', 'Put 100'], answer: 0,
            explain: 'U akcií mají nejvyšší IV puty mimo peníze – investoři nejvíc platí za ochranu před propadem. Put 100 má stejnou IV jako call 100, protože oba mají stejný strike (jinak by šlo vydělat bez rizika díky paritě put–call).' } }
        ]
      },
      /* ---------- 7 ---------- */
      {
        title: 'VIX – index strachu',
        blocks: [
          { type: 'text', html: '<p><span class="term" data-term="vix">VIX</span> je nejznámější měřítko nálady na amerických akciových trzích. Burza Cboe ho počítá z cen opcí na index S&amp;P 500 s mnoha striky a vyjadřuje, jakou volatilitu indexu trh čeká na příštích 30 dní. Je to tedy implikovaná volatilita indexu S&amp;P 500, uvedená v ročních procentech.</p>' +
            '<p>Číslo převedeš na očekávaný pohyb stejně jako u XYZ. VIX 20 znamená, že trh čeká pohyb S&amp;P 500 za 30 dní zhruba ±20 % × √(30/365) ≈ ±5,7 % a podle pravidla šestnácti denně asi ±1,25 %.</p>' },
          { type: 'table', caption: 'Co znamenají různé hodnoty VIX', head: ['VIX', 'Nálada na trhu', 'Očekávaný pohyb<br>S&amp;P 500 za 30 dní'], num: [0, 2], rows: rowsVix,
            note: 'Pohyb = jedna směrodatná odchylka (±1σ), tedy pásmo, do kterého se index vejde asi ve dvou případech ze tří.' },
          { type: 'text', html: '<p>VIX se obvykle pohybuje opačně než akcie. Když trh prudce padá, investoři shánějí puty jako pojistku, IV roste a VIX vyskočí – odtud přezdívka „index strachu“. Rekordní uzavírací hodnoty 82,69 dosáhl 16. března 2020 během covidové paniky. V klidném roce 2017 naopak klesl pod 10.</p>' +
            '<p>VIX má také sklon k <strong>návratu k průměru (mean reversion)</strong>: po výkyvu se obvykle vrací k dlouhodobému průměru kolem 19–20. Panika ani klid netrvají věčně.</p>' },
          { type: 'callout', variant: 'warn', title: 'VIX si koupit nemůžeš', html: '<p>VIX je jen vypočtené číslo, přímo ho koupit nelze. Obchodují se futures a opce na VIX a burzovní produkty (ETP), které futures drží. Ty ale sledují očekávanou <em>budoucí</em> hodnotu VIX, ne tu dnešní. V klidných časech bývají futures dražší než dnešní VIX (contango), a produkty sázející na růst VIX proto dlouhodobě ztrácejí hodnotu, i když VIX stojí na místě.</p>' },
          { type: 'callout', variant: 'info', html: '<p>VIX vznikl v roce 1993. Dnešní metodiku, která místo několika opcí na penězích používá opce s celou škálou striků, má od roku 2003.</p>' }
        ]
      },
      /* ---------- 8 ---------- */
      {
        title: 'Kupovat, nebo prodávat volatilitu?',
        blocks: [
          { type: 'text', html: '<p>Zjednodušeně řečeno, kdo kupuje opci, kupuje volatilitu: vydělá, když se akcie pohne víc, než odpovídá zaplacené IV. Kdo opci prodává, volatilitu prodává: vydělá, když akcie kolísá méně, než trh čekal. Kdo z nich vydělává častěji?</p>' +
            '<p>Dlouhodobá zkušenost říká, že IV bývá v průměru <strong>vyšší</strong> než volatilita, která pak skutečně nastane. U indexu S&amp;P 500 bývá VIX ve většině období vyšší než kolísání, které index následně předvede. Rozdílu se říká <strong>riziková prémie volatility (volatility risk premium)</strong>. Funguje jako u pojištění: pojišťovna vybere na pojistném víc, než v průměru vyplatí, protože nese riziko velké katastrofy.</p>' },
          { type: 'compare', items: [
            { title: 'Prodávající volatility', html: '<ul><li>Inkasuje prémii a vydělává ve většině klidných období.</li><li>Zisky jsou malé a časté.</li><li>Vzácně přijde prudký pohyb a jediná ztráta může smazat zisky mnoha měsíců.</li></ul>' },
            { title: 'Kupující volatility', html: '<ul><li>Platí prémii a ve většině klidných období ztrácí.</li><li>Ztráty jsou malé a časté (théta).</li><li>Vzácně přijde velký pohyb: obchod pak vydělá mnohonásobek, nebo kupujícího ochrání před katastrofou.</li></ul>' }
          ] },
          { type: 'callout', variant: 'example', title: 'Únor 2018', html: '<p>5. února 2018 se VIX během jediného dne víc než zdvojnásobil – ze 17 na 37. Jeden z nejznámějších burzovních produktů (ETN), které roky vydělávaly na sázce na klid, ztratil přes 80 % hodnoty a vydavatel ho pak zrušil. Roky malých zisků smazal jediný den.</p>' },
          { type: 'text', html: '<p>Ani jedna strana tedy nemá „jisté peníze“. Prodávající dostává zaplaceno za to, že nese riziko vzácné, ale velké ztráty, a musí ji umět ustát. Kupující platí za ochranu a za šanci na velký pohyb, a proto většinou prodělává malé částky. Prodeji opcí se věnuje lekce 7, strategiím na velký pohyb i na klid lekce 9.</p>' },
          { type: 'callout', variant: 'key', html: '<p>U každého obchodu s opcemi si polož otázku: čekám pohyb větší, nebo menší, než trh už započítal do IV? Kupující potřebuje víc pohybu, než zaplatil, prodávající méně, než inkasoval. Kurz ti nic nedoporučuje – jen ukazuje, za co na které straně platíš.</p>' }
        ]
      }
    ],
    summary: [
      'Volatilita měří, jak moc cena kolísá, ne kam jde. Historická volatilita (HV) se počítá z minulých cen, implikovaná (IV) z dnešních cen opcí.',
      'Pravidlo šestnácti: denní pohyb ≈ roční volatilita / 16. Pohyby rostou s odmocninou času.',
      'Očekávaný pohyb = S × IV × √(dny / 365). Asi 68 % výsledků leží v pásmu ±1σ a 95 % v ±2σ, skutečné trhy ale mají tlusté chvosty. ATM straddle stojí zhruba 0,8 × očekávaný pohyb.',
      'IV rank a IV percentil ukazují, jestli je dnešní IV na poměry akcie vysoká, nebo nízká. Je to vodítko, ne pravidlo.',
      'Před výsledky hospodaření IV roste a po nich se propadne (IV crush). Kupující opce potřebuje pohyb větší, než trh započítal.',
      'U akcií mají OTM puty vyšší IV než OTM cally (sklon). VIX je 30denní implikovaná volatilita S&amp;P 500: v klidu kolem 12–20, ve stresu nad 30.',
      'IV bývá v průměru vyšší než volatilita, která pak skutečně nastane. Prodávající mívají časté malé zisky a vzácné velké ztráty, kupující naopak.'
    ],
    quiz: {
      pool: [
        { id: 'q1', type: 'gen', gen: function (rnd, K) {
          var nbsp = '\u00a0';
          var S = rnd.step(20, 300, 5), iv = rnd.step(15, 80, 1), days = rnd.pick([7, 14, 21, 30, 45, 60, 90]);
          var fac = Math.sqrt(days / 365), facR = K.round(fac, 4);
          var em = K.round(S * iv / 100 * facR, 2);  // stejný zaokrouhlený činitel, jaký dostane student
          return { type: 'num',
            q: 'Akcie stojí ' + K.fmt.short(S) + nbsp + '$ a její opce s expirací za ' + days + ' dní mají IV ' + iv + nbsp + '%. Jaký je očekávaný pohyb (1σ) do expirace? Použij √(' + days + '/365) ≈ ' + K.fmt.num(facR, 4) + '. (v $ za akcii, na 2 desetinná místa)',
            answer: em, tol: 0.05, unit: '$',
            explain: 'Očekávaný pohyb = S × IV × √(dny/365) = ' + K.fmt.short(S) + ' × ' + K.fmt.num(iv / 100) + ' × ' + K.fmt.num(facR, 4) + ' ≈ ' + K.fmt.money(em) + '. Zhruba v 68' + nbsp + '% případů tedy akcie do expirace skončí mezi ' + K.fmt.num(S - em) + ' a ' + K.fmt.money(S + em) + '.' };
        } },
        { id: 'q2', type: 'gen', gen: function (rnd, K) {
          var nbsp = '\u00a0';
          var iv = rnd.pick([16, 24, 32, 40, 48, 56, 64, 72, 80]), S = rnd.step(20, 250, 10);
          var pct = iv / 16, mv = K.round(S * pct / 100, 2);
          return { type: 'num',
            q: 'Akcie stojí ' + K.fmt.short(S) + nbsp + '$ a její IV je ' + iv + nbsp + '%. Jak velký denní pohyb (1σ) trh podle pravidla šestnácti zhruba čeká? (v $ za akcii, na 2 desetinná místa)',
            answer: mv, tol: 0.01, unit: '$',
            explain: 'Denní pohyb ≈ IV / 16 = ' + iv + nbsp + '% / 16 = ' + K.fmt.short(pct) + nbsp + '%. V dolarech: ' + K.fmt.short(S) + ' × ' + K.fmt.short(pct) + ' / 100 = ' + K.fmt.money(mv) + '. Šestnáctka je zaokrouhlená odmocnina z 252 obchodních dní v roce.' };
        } },
        { id: 'q3', type: 'gen', gen: function (rnd, K) {
          var nbsp = '\u00a0';
          var lo = rnd.step(12, 30, 1), range = rnd.pick([20, 25, 50]), hi = lo + range, iv = lo + rnd.int(0, range);
          var ivr = K.round((iv - lo) / range * 100, 2);
          var where = ivr === 0 ? 'Dnešní IV je na ročním minimu.' : (ivr === 100 ? 'Dnešní IV je na ročním maximu.' :
            (ivr < 34 ? 'Dnešní IV je v dolní třetině ročního rozpětí.' : (ivr <= 66 ? 'Dnešní IV je zhruba uprostřed ročního rozpětí.' : 'Dnešní IV je v horní třetině ročního rozpětí.')));
          return { type: 'num',
            q: 'IV akcie je dnes ' + iv + nbsp + '%. Za posledních 12 měsíců byla nejníž ' + lo + nbsp + '% a nejvýš ' + hi + nbsp + '%. Jaký je IV rank? (v %)',
            answer: ivr, tol: 0.01, unit: '%',
            explain: 'IV rank = (IV − minimum) / (maximum − minimum) × 100 = (' + iv + ' − ' + lo + ') / (' + hi + ' − ' + lo + ') × 100 = ' + (iv - lo) + ' / ' + range + ' × 100 = ' + K.fmt.short(ivr) + nbsp + '%. ' + where };
        } },
        { id: 'q4', type: 'gen', gen: function (rnd, K) {
          if (rnd() < 0.5) {
            var s = rnd.step(2, 16, 0.4), em = K.round(s / 0.8, 2);
            return { type: 'num',
              q: 'ATM straddle na akcii XYZ (koupený call a put se stejným strikem a expirací) stojí ' + K.fmt.money(s) + '. Jaký očekávaný pohyb (1σ) do expirace z toho zhruba vyplývá? Použij pravidlo straddle ≈ 0,8 × očekávaný pohyb. (v $ za akcii)',
              answer: em, tol: 0.01, unit: '$',
              explain: 'Očekávaný pohyb ≈ cena straddlu / 0,8 = ' + K.fmt.num(s) + ' / 0,8 = ' + K.fmt.money(em) + '. Straddle stojí méně než celý očekávaný pohyb, protože vyplácí průměrnou velikost pohybu, a ta je asi 0,8násobek směrodatné odchylky.' };
          }
          var m = rnd.step(2, 20, 0.5), st = K.round(0.8 * m, 2);
          return { type: 'num',
            q: 'Očekávaný pohyb akcie XYZ do expirace je ±' + K.fmt.money(m) + '. Kolik zhruba stojí ATM straddle (koupený call a put se stejným strikem) se stejnou expirací? Použij pravidlo straddle ≈ 0,8 × očekávaný pohyb. (v $ za akcii)',
            answer: st, tol: 0.01, unit: '$',
            explain: 'Straddle ≈ 0,8 × ' + K.fmt.num(m) + ' = ' + K.fmt.money(st) + '. Je levnější než celý očekávaný pohyb, protože vyplácí průměrnou velikost pohybu, a ta je asi 0,8násobek směrodatné odchylky.' };
        } },
        { id: 'q5', type: 'gen', gen: function (rnd, K) {
          var nbsp = '\u00a0';
          var S = rnd.step(40, 200, 10), m = rnd.step(2, 12, 0.5), p95 = rnd() < 0.5;
          function band(k) { return K.fmt.money(S - k * m) + ' – ' + K.fmt.money(S + k * m); }
          return { type: 'single',
            q: 'Akcie stojí ' + K.fmt.short(S) + nbsp + '$ a její očekávaný pohyb do expirace je ±' + K.fmt.money(m) + '. V jakém pásmu podle modelu skončí s pravděpodobností zhruba ' + (p95 ? '95' : '68') + nbsp + '%?',
            options: [band(1), band(2), band(0.5), band(3)], answer: p95 ? 1 : 0,
            explain: 'Očekávaný pohyb je jedna směrodatná odchylka (1σ). Pásmo ±1σ (' + band(1) + ') pokrývá asi 68' + nbsp + '% výsledků, pásmo ±2σ (' + band(2) + ') asi 95' + nbsp + '%. Skutečné trhy ale mají tlusté chvosty – velké pohyby přicházejí častěji, než model čeká.' };
        } },
        { id: 'q6', type: 'single', q: 'Před výsledky hospodaření koupíš call na penězích s týdenní expirací při IV 90 %. Den po výsledcích akcie vzroste o 2 % a IV spadne na 40 %. Co se s callem nejspíš stalo?',
          options: ['Zlevnil – propad IV převážil zisk z růstu akcie', 'Zdražil – akcie se pohnula správným směrem', 'Cena se nezměnila – oba vlivy se vyrušily', 'Zdražil – nižší IV snižuje riziko opce'], answer: 0,
          explain: 'Trh před výsledky čekal mnohem větší pohyb, než přišel. Ztráta z propadu IV (vega) převáží malý zisk z delty: call 100 za 5,01 $ by po takovém dni stál asi 3,26 $. Na směru nezáleží, pokud je pohyb menší, než trh započítal.' },
        { id: 'q7', type: 'single', q: 'Jak u akcií a akciových indexů obvykle vypadá sklon volatility (skew)?',
          options: ['OTM puty mají vyšší IV než stejně vzdálené OTM cally', 'OTM cally mají vyšší IV než stejně vzdálené OTM puty', 'Všechny striky se stejnou expirací mají stejnou IV', 'Nejvyšší IV mají vždy opce na penězích'], answer: 0,
          explain: 'Investoři platí víc za ochranu před propadem, a proto mají OTM puty vyšší IV. V příkladu z lekce měl put 90 IV 36 %, kdežto call 110 jen 27 %. Výrazný sklon se na akciových trzích drží od krachu v roce 1987.' },
        { id: 'q8', type: 'single', q: 'Jaký je hlavní rozdíl mezi historickou (HV) a implikovanou volatilitou (IV)?',
          options: ['HV se počítá z minulých cen akcie, IV z dnešních cen opcí', 'HV platí pro cally, IV pro puty', 'HV je vždy vyšší než IV', 'HV určuje burza, IV si každý obchodník volí sám'], answer: 0,
          explain: 'Historická volatilita měří, jak moc akcie kolísala v minulosti. Implikovaná volatilita je „schovaná“ v dnešních cenách opcí a vyjadřuje, jaké kolísání trh čeká do budoucna.' },
        { id: 'q9', type: 'single', q: 'Co měří index VIX?',
          options: ['Volatilitu S&amp;P 500 na 30 dní dopředu, jak ji čekají ceny opcí', 'Skutečnou volatilitu S&amp;P 500 za posledních 30 dní', 'Průměrnou IV všech akcií obchodovaných v USA', 'Počet opcí na S&amp;P 500 zobchodovaných za den'], answer: 0,
          explain: 'VIX počítá burza Cboe z cen opcí na index S&amp;P 500. Vyjadřuje, jakou volatilitu indexu trh čeká na příštích 30 dní – je to tedy implikovaná, ne historická volatilita.' },
        { id: 'q10', type: 'tf', q: 'Index VIX si můžeš koupit přímo, stejně jako akcii.', answer: false,
          explain: 'VIX je jen vypočtený index. Obchodovat se dají futures a opce na VIX nebo burzovní produkty (ETP), které futures drží. Ty ale sledují očekávanou budoucí hodnotu VIX, ne tu dnešní, a chovají se proto jinak.' },
        { id: 'q11', type: 'single', q: 'IV percentil akcie je dnes 90 %. Co to znamená?',
          options: ['V 90 % dní za poslední rok byla IV nižší než dnes', 'Dnešní IV dosahuje 90 % ročního maxima', 'Akcie se s pravděpodobností 90 % pohne víc, než trh čeká', 'IV je o 90 % vyšší než historická volatilita'], answer: 0,
          explain: 'IV percentil udává, v kolika procentech dní za poslední rok byla IV nižší než dnes. Na rozdíl od IV ranku ho krátký extrémní výkyv skoro nezkreslí.' },
        { id: 'q12', type: 'single', q: 'Co popisuje riziková prémie volatility (volatility risk premium)?',
          options: ['IV bývá v průměru vyšší než volatilita, která pak skutečně nastane', 'Opce s vyšší IV přinášejí kupujícímu v průměru vyšší zisk', 'Historická volatilita bývá v průměru vyšší než implikovaná', 'Prodávající opcí platí burze příplatek za riziko'], answer: 0,
          explain: 'Kupující opcí v průměru platí za ochranu víc, než kolik pohyb nakonec „spotřebuje“ – podobně jako u pojištění. Prodávajícím to přináší časté malé zisky, ale za cenu vzácných velkých ztrát.' },
        { id: 'q13', type: 'tf', q: 'Velké pohyby (třeba o víc než 3σ) přicházejí na skutečných trzích častěji, než by odpovídalo normálnímu rozdělení.', answer: true,
          explain: 'Trhy mají tlusté chvosty. Při krachu 19. října 1987 spadl index S&amp;P 500 za jediný den o víc než 20 %, což by podle normálního rozdělení nemělo nastat prakticky nikdy. Očekávaný pohyb proto ber jako měřítko, ne jako hranici.' },
        { id: 'q14', type: 'multi', q: 'Vyber všechna pravdivá tvrzení o implikované volatilitě (IV).',
          options: ['Dopočítává se z tržní ceny opce pomocí modelu', 'Opce na stejnou akcii mívají pro různé striky různou IV', 'Před výsledky hospodaření obvykle roste', 'Je to přesná předpověď budoucího kolísání akcie', 'Vysoká IV znamená, že akcie spíš poroste'], answers: [0, 1, 2],
          explain: 'IV je odhad trhu „schovaný“ v ceně opce: liší se podle striku i expirace a před důležitými událostmi roste. Přesnou předpovědí není a o směru pohybu nic neříká.' }
      ]
    }
  }));
})();
