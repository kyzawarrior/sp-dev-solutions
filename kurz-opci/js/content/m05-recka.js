/*
 * Lekce 5 — Řecká písmena.
 * Všechna čísla odpovídají K.bs (XYZ 100 $, IV 30 %, r 4 %, bez dividend, T = dny / 365),
 * takže sedí s cenovou laboratoří i se scénáři. Tabulky se počítají přímo zde.
 * Klíčové hodnoty (call 100 / put 100, 30 dní): cena 3,59 / 3,26 $, delta 0,53 / −0,47, gama 0,046,
 * théta −0,062 / −0,052 $, vega 0,114 $, rhó 0,04 / −0,04 $.
 */
(function () {
  'use strict';
  var K = window.Kurz;
  var f = K.fmt;
  var NB = '\u00a0';
  var S0 = 100, IV = 0.30, R = 0.04;

  /* Pevné mezery v číslech („1 319 $“, „30 %“), aby se na úzkém displeji nerozdělila na dva řádky. */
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
  /* Řecká písmena za akcii; o = {S, iv, r} přepíše výchozí hodnoty. */
  function gr(type, strike, days, o) {
    o = o || {};
    return K.bs.greeks({ type: type, S: o.S == null ? S0 : o.S, K: strike, T: days / 365,
      sigma: o.iv == null ? IV : o.iv, r: o.r == null ? R : o.r });
  }
  function px(type, strike, days, o) { return K.round(gr(type, strike, days, o).price, 2); }

  /* Krok 1: přehled pro call a put 100 (30 dní) */
  var gc = gr('call', 100, 30), gp = gr('put', 100, 30);
  var rowsOverview = [
    ['Delta (Δ)', 'změna ceny opce, když akcie zdraží o 1 $', f.num(gc.delta, 2), f.num(gp.delta, 2)],
    ['Gama (Γ)', 'změna delty, když akcie zdraží o 1 $', f.num(gc.gamma, 3), f.num(gp.gamma, 3)],
    ['Théta (Θ)', 'změna ceny opce za 1 den', f.money(gc.theta, 3), f.money(gp.theta, 3)],
    ['Vega', 'změna ceny opce, když IV vzroste o 1 bod', f.money(gc.vega, 2), f.money(gp.vega, 2)],
    ['Rhó (ρ)', 'změna ceny opce, když sazba vzroste o 1 bod', f.money(gc.rho, 2), f.money(gp.rho, 2)]
  ];

  /* Krok 2: delta a šance skončit v penězích podle striku (30 dní) */
  var rowsDelta = [90, 95, 100, 105, 110].map(function (k) {
    var c = gr('call', k, 30), p = gr('put', k, 30);
    var prob = K.bs.probITM({ type: 'call', S: S0, K: k, T: 30 / 365, sigma: IV, r: R });
    var row = [String(k), f.num(c.delta, 2), 'asi ' + f.pct(prob, 0), f.num(p.delta, 2)];
    return k === S0 ? row.map(function (x) { return '<strong>' + x + '</strong>'; }) : row;
  });

  /* Krok 4: delta callu 100 podle ceny XYZ a času */
  var rowsGamma = [95, 98, 100, 102, 105].map(function (S) {
    var row = [S + ' $'].concat([30, 7, 1].map(function (d) { return f.num(gr('call', 100, d, { S: S }).delta, 2); }));
    return S === S0 ? row.map(function (x) { return '<strong>' + x + '</strong>'; }) : row;
  });

  /* Krok 5: théta callů podle striku a času */
  var LBL = { 90: '90 (ITM)', 95: '95 (ITM)', 100: '100 (ATM)', 105: '105 (OTM)', 110: '110 (OTM)' };
  var rowsTheta = [90, 95, 100, 105, 110].map(function (k) {
    var row = [LBL[k], f.money(gr('call', k, 30).theta, 3), f.money(gr('call', k, 7).theta, 3)];
    return k === S0 ? row.map(function (x) { return '<strong>' + x + '</strong>'; }) : row;
  });

  /* Krok 6: vega callu 100 podle času */
  var rowsVega = [[7, '7 dní'], [30, '30 dní'], [90, '90 dní'], [365, '1 rok']].map(function (x) {
    var g = gr('call', 100, x[0]);
    return [x[1], f.money(g.price), f.money(g.vega, 2)];
  });

  /* Krok 7: sazba a dividenda */
  var divS = S0 - 1 * Math.exp(-R * 15 / 365);   // dividenda 1 $ vyplacená za 15 dní (stejně jako v lekci 4)
  function arrow(a, b) { return f.num(a) + ' → ' + f.money(b); }
  var rowsRho = [
    ['Sazba 4 → 5 %, expirace 30 dní', arrow(px('call', 100, 30), px('call', 100, 30, { r: 0.05 })), arrow(px('put', 100, 30), px('put', 100, 30, { r: 0.05 }))],
    ['Sazba 4 → 5 %, expirace 1 rok', arrow(px('call', 100, 365), px('call', 100, 365, { r: 0.05 })), arrow(px('put', 100, 365), px('put', 100, 365, { r: 0.05 }))],
    ['Dividenda 1 $, expirace 30 dní', arrow(px('call', 100, 30), px('call', 100, 30, { S: divS })), arrow(px('put', 100, 30), px('put', 100, 30, { S: divS }))]
  ];

  /* Krok 8: příklad pozice (2 koupené cally 100 + 1 prodaný put 100) — hodnoty za kontrakt */
  var cC = { g: K.round(gc.gamma * 100, 2), t: K.round(gc.theta * 100, 2), v: K.round(gc.vega * 100, 2) };
  var cP = { g: K.round(gp.gamma * 100, 2), t: K.round(gp.theta * 100, 2), v: K.round(gp.vega * 100, 2) };

  K.addModule(nb({
    id: 'recka',
    order: 5,
    part: 'B',
    title: 'Řecká písmena',
    subtitle: 'Jak cena opce reaguje na akcii, čas a volatilitu',
    minutes: 30,
    intro: '<p>Cena opce se mění, i když se akcie nepohne – stačí, že uplyne den nebo se změní nálada na trhu. Řecká písmena ti řeknou, o kolik. Naučíš se s nimi rychle odhadnout, co udělá cena opce i celé pozice. Čísla platí pro XYZ za 100 $, IV 30 % a sazbu 4 %; ceny jsou za akcii, pokud není uvedeno jinak.</p>',
    goals: [
      'Pochopíš, co měří delta, gama, théta, vega a rhó',
      'Odhadneš změnu ceny opce pomocí delty a gamy',
      'Spočítáš, kolik opci ubere čas a kolik změna volatility',
      'Poznáš znaménka řeckých písmen u koupených a prodaných opcí',
      'Sečteš řecká písmena celé pozice',
      'Víš, kdy odhad pomocí řeckých písmen přestává platit'
    ],
    steps: [
      /* ---------- 1 ---------- */
      {
        title: 'Palubní deska opce',
        blocks: [
          { type: 'text', html: '<p>Z minulé lekce víš, že cenu opce ovlivňuje šest faktorů. V praxi tě ale nezajímá jen to, <em>co</em> s cenou hýbe, ale hlavně <em>o kolik</em>. Na to slouží <span class="term" data-term="recka-pismena">řecká písmena (greeks)</span>. Každé z nich měří, jak citlivě cena opce reaguje na jeden faktor, když všechno ostatní zůstane stejné.</p>' +
            '<p>Představ si je jako přístroje na palubní desce auta:</p>' +
            '<ul><li><strong>Delta</strong> je rychlost – o kolik se změní cena opce, když se akcie pohne o 1 $.</li>' +
            '<li><strong>Gama</strong> je zrychlení – jak rychle se mění sama delta.</li>' +
            '<li><strong>Théta</strong> je spotřeba – kolik tě stojí každý den, kdy opci držíš.</li>' +
            '<li><strong>Vega</strong> je citlivost na počasí – jak cena reaguje, když trh začne čekat větší, nebo menší výkyvy.</li>' +
            '<li><strong>Rhó</strong> je tlak v pneumatikách – na krátké cestě ho skoro nevnímáš.</li></ul>' },
          { type: 'table', caption: 'Řecká písmena callu a putu 100 (XYZ 100 $, 30 dní do expirace), hodnoty za akcii',
            head: ['Písmeno', 'Co měří', 'Call 100', 'Put 100'], num: [2, 3], rows: rowsOverview,
            note: 'Bod = procentní bod: IV z 30 % na 31 %, sazba ze 4 % na 5 %. Théta je za kalendářní den.' },
          { type: 'text', html: '<p>Jak tabulku číst? Delta callu 0,53 znamená, že když XYZ zdraží ze 100 na 101 $, call zdraží zhruba o 0,53 $. Théta −0,062 $ zase říká, že za jeden den, kdy se nic jiného nezmění, call zlevní asi o 6 centů. Všechna písmena platí jen pro <strong>malé změny</strong> – proč na tom záleží, uvidíš v posledním kroku.</p>' },
          { type: 'callout', variant: 'key', html: '<p>Řecká písmena se uvádějí <strong>za akcii</strong>. Za kontrakt je vynásob 100: théta −0,062 $ znamená, že kontrakt callu ztrácí asi 6,20 $ denně.</p>' },
          { type: 'callout', variant: 'info', html: '<p>Vega ve skutečnosti není písmeno řecké abecedy, název se mezi obchodníky prostě ujal. Proto u ní v tabulce chybí řecký symbol. Zbylá čtyři písmena řecká jsou.</p>' }
        ]
      },
      /* ---------- 2 ---------- */
      {
        title: 'Delta',
        blocks: [
          { type: 'text', html: '<p><span class="term" data-term="delta">Delta</span> říká, o kolik se přibližně změní cena opce, když akcie zdraží o 1 $. Call 100 stojí 3,59 $ a má deltu 0,53. Když XYZ vyskočí ze 100 na 101 $, call zdraží zhruba o 0,53 $ na 4,12 $. Model by ukázal 4,15 $ – malý rozdíl vysvětlí gama ve čtvrtém kroku.</p>' +
            '<p>Call má deltu od 0 do 1, protože s rostoucí akcií zdražuje. Put má deltu od −1 do 0: když akcie zdraží, put zlevní. Put 100 s deltou −0,47 při růstu XYZ o 1 $ zlevní zhruba o 0,47 $.</p>' +
            '<ul><li>Opce <span class="term" data-term="atm">na penězích</span> mají deltu kolem ±0,5.</li>' +
            '<li>Opce hluboko <span class="term" data-term="itm">v penězích</span> se blíží ±1 – chovají se skoro jako akcie.</li>' +
            '<li>Opce hluboko <span class="term" data-term="otm">mimo peníze</span> mají deltu blízko 0 – na malé pohyby akcie skoro nereagují.</li></ul>' },
          { type: 'table', caption: 'Delta opcí na XYZ (100 $) s expirací za 30 dní', head: ['Strike', 'Delta<br>callu', 'Šance, že call<br>skončí v penězích', 'Delta<br>putu'], num: [0, 1, 2, 3], rows: rowsDelta,
            note: 'Šanci počítá model z IV, tedy z dnešních cen opcí. Je to jen odhad, žádná jistota.' },
          { type: 'text', html: '<p>Delta má ještě dva praktické významy. Za prvé, vynásobená stem říká, kolika akciím se kontrakt právě podobá. Call s deltou 0,53 se chová jako 53 akcií XYZ: když XYZ zdraží o 1 $, kontrakt vydělá zhruba 53 $. Put s deltou −0,47 se chová jako 47 prodaných akcií (short).</p>' +
            '<p>Za druhé, delta callu zhruba odpovídá šanci, že opce skončí v penězích. Call 110 má deltu 0,15 a model mu dává šanci asi 13 %. Ber to jen jako hrubé vodítko – a pamatuj, že v penězích ještě neznamená v zisku.</p>' },
          { type: 'callout', variant: 'info', html: '<p>Delta callu 100 a putu 100 dávají v absolutní hodnotě dohromady 1: 0,53 + 0,47 = 1. Není to náhoda. Z parity put–call víš, že koupený call a prodaný put se stejným strikem tvoří syntetickou akcii – a ta má deltu přesně 1.</p>' },
          { type: 'check', question: { type: 'num', q: 'Put 100 na XYZ stojí 3,26 $ a má deltu −0,47. XYZ zdraží ze 100 na 102 $. Odhadni pomocí delty, kolik bude put stát. (v $ za akcii)', answer: 2.32, tol: 0.01, unit: '$',
            explain: 'Změna ceny ≈ delta × změna akcie = −0,47 × 2 = −0,94 $. Put bude stát zhruba 3,26 − 0,94 = 2,32 $. Častá chyba je deltu přičíst – u putu je záporná. Model by ukázal 2,42 $; rozdíl vysvětlí gama.' } }
        ]
      },
      /* ---------- 3 ---------- */
      {
        title: 'Delta v laboratoři',
        blocks: [
          { type: 'text', html: '<p>Graf v laboratoři ukazuje cenu opce dnes (plná čára) a při expiraci (čárkovaná hokejka). Delta je <strong>sklon plné čáry</strong>. Kde je čára plochá, je delta blízko nuly. Kde stoupá stejně strmě jako hokejka vpravo od striku, blíží se jedné.</p>' },
          { type: 'widget', name: 'pricelab', config: { type: 'call', S: 100, K: 100, days: 30, iv: 0.30, r: 0.04, controls: ['type', 'S', 'days'], show: { split: false, greeks: ['delta'], chart: 'price' }, ranges: { S: [70, 130], days: [1, 60] } },
            caption: 'Posouvej cenu XYZ a počet dní do expirace a sleduj deltu pod grafem. Pak splň čtyři úkoly pod laboratoří.' },
          { type: 'steps', items: [
            '<p>Posuň XYZ na 115 $. Call je hluboko v penězích. Jaká je jeho delta?</p>',
            '<p>Posuň XYZ na 85 $. Jak se delta změnila?</p>',
            '<p>Vrať XYZ na 100 $ a stáhni dny do expirace na 2. Pak zkus XYZ 102 $ a 98 $. Co dělá delta?</p>',
            '<p>Nastav znovu 30 dní, přepni na put a zkus XYZ 115 $ a 85 $.</p>'
          ] },
          { type: 'reveal', label: 'Ukaž, co jsi měl vidět', html: '<p>1. Při 115 $ má call deltu 0,96 – chová se skoro jako 100 akcií.</p>' +
            '<p>2. Při 85 $ je delta jen 0,04. Call je hluboko mimo peníze a na pohyb o dolar skoro nereaguje.</p>' +
            '<p>3. Na penězích zůstane delta kolem 0,5 (při 2 dnech 0,51). Jenže už malý pohyb ji prudce změní: při 102 $ je 0,82, při 98 $ jen 0,19. Se 30 dny do expirace by to bylo 0,62 a 0,44.</p>' +
            '<p>4. Put má při 115 $ deltu −0,04 a při 85 $ −0,96. Hluboko v penězích se pohybuje skoro jako 100 prodaných akcií.</p>' },
          { type: 'text', html: '<p>Třetí úkol ukazuje nejdůležitější vlastnost delty: <strong>není stálá</strong>. Mění se s cenou akcie i s časem. Těsně před expirací se opce na penězích „rozhoduje“, jestli skončí v penězích (delta 1), nebo propadne (delta 0), a delta mezi těmi krajnostmi skáče. Jak rychle se mění, měří další písmeno – gama.</p>' }
        ]
      },
      /* ---------- 4 ---------- */
      {
        title: 'Gama',
        blocks: [
          { type: 'text', html: '<p><span class="term" data-term="gama">Gama</span> říká, o kolik se změní delta, když akcie zdraží o 1 $. Je to zrychlení: delta je rychlost, s jakou opce reaguje na akcii, a gama říká, jak rychle se ta rychlost mění.</p>' +
            '<p>Call 100 má deltu 0,53 a gamu 0,046. Když XYZ vzroste na 101 $, delta se zvýší zhruba na 0,58. Při 105 $ už bude kolem 0,76 (model ukáže 0,74). Call tedy s každým dalším dolarem růstu vydělává víc. Když akcie klesá, delta se zmenšuje a call s každým dalším dolarem poklesu ztrácí méně.</p>' },
          { type: 'formula', html: 'Změna ceny opce ≈ delta × ΔS + ½ × gama × ΔS²', note: 'ΔS = změna ceny akcie v $. U malých pohybů stačí první část, u větších pomůže gama.' },
          { type: 'callout', variant: 'example', html: '<p>XYZ vyskočí ze 100 na 105 $, takže ΔS = 5 $. Odhad jen deltou: 0,53 × 5 = 2,65 $, call by stál 3,59 + 2,65 = 6,24 $. S gamou přidáš ½ × 0,046 × 5² = 0,58 $ a vyjde 6,82 $. Model ukáže 6,80 $ – odhad s gamou je skoro přesný.</p>' },
          { type: 'table', caption: 'Delta callu 100 podle ceny XYZ a času do expirace', head: ['XYZ', '30 dní', '7 dní', '1 den'], num: [0, 1, 2, 3], rows: rowsGamma,
            note: 'Čím blíž expirace, tím prudčeji se delta kolem striku mění – gama roste.' },
          { type: 'text', html: '<p>Z tabulky vyčteš, kde je gama nejvyšší: <strong>u opcí na penězích těsně před expirací</strong>. Call 100 má měsíc před expirací gamu 0,046, týden před ní 0,096 a den před ní 0,25. Opce hluboko v penězích nebo mimo peníze mají gamu blízko nuly, protože jejich delta se už skoro nemění.</p>' +
            '<p>Koupené opce (call i put) mají gamu kladnou: když se akcie pohne v jejich prospěch, zisk se zrychluje, a když proti nim, ztráta se zpomaluje. Prodané opce mají gamu zápornou a je to přesně naopak – velký pohyb proti nim bolí čím dál víc.</p>' },
          { type: 'callout', variant: 'warn', title: 'Gama riziko', html: '<p>Prodal jsi call 100 a do expirace zbývá jeden den. Při XYZ 98 $ se tvoje pozice chová jako 10 prodaných akcií, při 102 $ už jako 90. Stačí pohyb o 4 $ a riziko se zdevítinásobí. Proto jsou prodané opce na penězích těsně před expirací tak nevyzpytatelné; vrátíme se k tomu v lekcích o prodeji opcí a o praxi.</p>' }
        ]
      },
      /* ---------- 5 ---------- */
      {
        title: 'Théta',
        blocks: [
          { type: 'text', html: '<p><span class="term" data-term="theta">Théta</span> říká, o kolik opce zlevní za jeden kalendářní den, když se cena akcie ani volatilita nezmění. Je to cena za čas: každý den ubere kousek <span class="term" data-term="casova-hodnota">časové hodnoty</span>, kterou znáš z minulé lekce.</p>' +
            '<p>Call 100 má 30 dní před expirací thétu −0,062 $, kontrakt tedy ztrácí asi 6,20 $ denně. Týden před expirací je to −0,124 $ (asi 12,40 $ denně) a den před expirací −0,32 $ (asi 32 $ denně). Čím blíž expirace, tím rychleji opce na penězích ztrácí.</p>' },
          { type: 'table', caption: 'Théta callů na XYZ (100 $) za akcii a den', head: ['Call', '30 dní', '7 dní'], num: [1, 2], rows: rowsTheta,
            note: 'Opce daleko od striku ztrácejí pomaleji, protože mají méně časové hodnoty. Call 110 má týden před expirací už jen pár centů, takže skoro nemá co ztratit.' },
          { type: 'text', html: '<p>Koupené opce mají thétu zápornou – čas pracuje proti tobě. Prodané opce mají thétu kladnou: prodávající každý den „inkasuje“ kousek časové hodnoty, který kupující ztrácí.</p>' +
            '<p>Théta a gama jsou dvě strany jedné mince. Kdo opci koupí, má kladnou gamu (velký pohyb mu pomůže) a platí za ni thétou. Kdo opci prodá, inkasuje thétu, ale nese zápornou gamu. Nejvíc platí obojí u opcí na penězích těsně před expirací.</p>' },
          { type: 'callout', variant: 'warn', title: 'Théta se zrychluje', html: '<p>Thétu nemůžeš jen vynásobit počtem dní. Call 100 má 30 dní před expirací thétu −0,062 $, takže by za 30 dní ztratil 30 × 0,062 = 1,86 $. Ve skutečnosti ztratí celých 3,59 $, protože opce na penězích ztrácí den ode dne rychleji. Odhad théta × dny proto funguje jen na pár dní dopředu.</p>' },
          { type: 'check', question: { type: 'num', q: 'Koupíš 3 kontrakty callu s thétou −0,05 $. Kolik pozice zhruba vydělá, nebo ztratí za 4 dny, když se cena XYZ ani IV nezmění? (v $ za celou pozici, ztrátu zadej se znaménkem minus)', answer: -60, tol: 0.01, unit: '$',
            explain: 'Théta pozice = −0,05 × 100 × 3 = −15 $ za den. Za 4 dny je to zhruba −15 × 4 = −60 $. Kdybys stejné opce prodal, bylo by to +60 $ – u prodané opce se znaménko théty otočí.' } }
        ]
      },
      /* ---------- 6 ---------- */
      {
        title: 'Vega',
        blocks: [
          { type: 'text', html: '<p><span class="term" data-term="vega">Vega</span> říká, o kolik se změní cena opce, když <span class="term" data-term="iv">implikovaná volatilita (IV)</span> vzroste o 1 procentní bod – třeba z 30 na 31 %. Koupené opce (call i put) mají vegu kladnou, protože vyšší IV je zdražuje. Prodané opce mají vegu zápornou.</p>' +
            '<p>Call 100 má vegu 0,114 $ (zaokrouhleně 0,11). Když IV vzroste o 5 bodů z 30 na 35 %, call zdraží zhruba o 5 × 0,114 = 0,57 $ na 4,16 $, tedy o 57 $ na kontrakt. Platí to i obráceně: když IV klesne o 10 bodů, call zlevní o 1,14 $ – i když se akcie vůbec nepohne.</p>' },
          { type: 'table', caption: 'Vega callu 100 podle času do expirace (XYZ 100 $, IV 30 %)', head: ['Do expirace', 'Cena callu', 'Vega'], num: [1, 2], rows: rowsVega,
            note: 'Vega za akcii a 1 bod IV. Roční opce má víc než třikrát vyšší vegu než měsíční.' },
          { type: 'text', html: '<p>Čím delší expirace, tím vyšší vega. U roční opce se změna IV promítne do celého roku, kdežto u týdenní jen do pár dní. U krátkých opcí proto rozhoduje hlavně pohyb akcie a čas (gama a théta), u dlouhých roste význam změn volatility (vega).</p>' +
            '<p>V laboratoři vidíš gamu, thétu a vegu najednou. Graf ukazuje cenu callu podle IV a vega je sklon této čáry.</p>' },
          { type: 'widget', name: 'pricelab', config: { type: 'call', S: 100, K: 100, days: 60, iv: 0.30, r: 0.04, controls: ['S', 'days'], show: { split: false, greeks: ['gamma', 'theta', 'vega'], chart: 'iv' }, ranges: { S: [80, 120], days: [1, 120] } },
            caption: 'Stahuj dny do expirace až na 1 den: gama roste, théta je čím dál zápornější a vega klesá. Graf přitom mění měřítko, takže sleduj čísla na svislé ose: při 60 dnech vystoupá cena callu s rostoucí IV až ke 24 $, den před expirací jen ke 3 $. Pak nastav 7 dní a posuň XYZ na 110 $.' },
          { type: 'reveal', label: 'Ukaž, co jsi měl vidět', html: '<p>Při 60 dnech má call gamu 0,033, thétu −0,046 $ a vegu 0,16 $. Týden před expirací je gama 0,096 a théta −0,124 $, zatímco vega klesne na 0,06 $. Den před expirací: gama 0,254, théta −0,319 $, vega 0,02 $.</p>' +
            '<p>Při XYZ 110 $ a 7 dnech je call hluboko v penězích: gama 0,006, théta −0,019 $ a vega skoro nulová. Chová se téměř jako akcie, takže s ním čas ani volatilita moc nehýbou.</p>' }
        ]
      },
      /* ---------- 7 ---------- */
      {
        title: 'Rhó a dividendy',
        blocks: [
          { type: 'text', html: '<p><span class="term" data-term="rho">Rhó</span> říká, o kolik se změní cena opce, když úroková sazba vzroste o 1 procentní bod. Cally mají rhó kladné, puty záporné. Důvod znáš z minulé lekce: s callem zaplatíš strike až později a peníze ti mezitím vydělávají úrok.</p>' +
            '<p>U krátkých opcí je rhó zanedbatelné. Call 100 s expirací za 30 dní má rhó 0,04 $: kdyby sazba vzrostla ze 4 na 5 %, zdražil by z 3,59 na 3,63 $. Jediný den théty s ním pohne víc. U opcí s expirací za rok už rhó znát je.</p>' },
          { type: 'table', caption: 'Call a put 100 na XYZ (100 $, IV 30 %): cena za akcii před změnou a po ní', head: ['Co se změní', 'Call 100', 'Put 100'], num: [1, 2], rows: rowsRho,
            note: 'Dividenda: XYZ vyplatí 1 $ na akcii zhruba v polovině doby do expirace (stejný příklad jako v lekci 4).' },
          { type: 'text', html: '<p>U dividend je to podobně jednoduché. V <span class="term" data-term="ex-dividend">ex-dividendový den</span> akcie zlevní zhruba o dividendu, kterou držitel opce nedostane. Očekávaná dividenda proto call zlevňuje a put zdražuje. Trh ji do cen započítává dopředu, takže opce se výrazněji pohnou hlavně tehdy, když firma dividendu nečekaně zvýší, sníží nebo zruší.</p>' },
          { type: 'callout', variant: 'key', html: '<p>U opcí do pár měsíců rozhodují delta, gama, théta a vega. Rhó sleduj u opcí s expirací za rok a víc, a hlavně když se sazby výrazně mění – jako v roce 2022, kdy americká centrální banka zvedla sazby z blízkosti nuly na víc než 4 %.</p>' }
        ]
      },
      /* ---------- 8 ---------- */
      {
        title: 'Řecká písmena celé pozice',
        blocks: [
          { type: 'text', html: '<p>Když máš v pozici víc opcí, jejich řecká písmena prostě sečteš. Každé vynásobíš 100 (kontrakt má 100 akcií) a počtem kontraktů. U prodaných opcí (<span class="term" data-term="short">short</span>) otočíš znaménko. Akcie mají deltu 1 za kus a ostatní řecká písmena nulová.</p>' },
          { type: 'formula', html: 'Delta pozice = Σ delta × 100 × počet kontraktů × (+1 u koupené, −1 u prodané opce)', note: 'Σ = součet přes všechny opce v pozici. Stejně se počítá gama, théta i vega. 100 akcií má deltu +100.' },
          { type: 'table', caption: 'Znaménka řeckých písmen základních pozic', head: ['Pozice', 'Delta', 'Gama', 'Théta', 'Vega'], stack: true, rows: [
            ['Koupený call', '+', '+', '−', '+'],
            ['Prodaný call', '−', '−', '+', '−'],
            ['Koupený put', '−', '+', '−', '+'],
            ['Prodaný put', '+', '−', '+', '−'],
            ['100 akcií', '+100', '0', '0', '0']
          ] },
          { type: 'text', html: '<p>Pravidlo k zapamatování: <strong>koupená opce má kladnou gamu a vegu a zápornou thétu</strong>. Prodaná opce má všechna tři znaménka obráceně. Delta závisí na typu opce: call kladná, put záporná – a u prodané opce opět obráceně.</p>' },
          { type: 'callout', variant: 'example', title: 'Příklad pozice', html: '<p>Koupíš 2 kontrakty callu 100 (delta 0,53) a prodáš 1 kontrakt putu 100 (delta −0,47).</p>' +
            '<p>Delta pozice = 2 × 0,53 × 100 + (−1) × (−0,47) × 100 = 106 + 47 = <strong>+153</strong>.</p>' +
            '<p>Pozice se chová jako 153 akcií XYZ: když XYZ zdraží o 1 $, vydělá zhruba 153 $.</p>' },
          { type: 'reveal', label: 'Ukaž gamu, thétu a vegu této pozice', html: '<p>Hodnoty za kontrakt (řecké písmeno × 100): call 100 má gamu ' + f.num(cC.g) + ', thétu ' + f.money(cC.t) + ' a vegu ' + f.money(cC.v) + ', put 100 gamu ' + f.num(cP.g) + ', thétu ' + f.money(cP.t) + ' a vegu ' + f.money(cP.v) + '.</p>' +
            '<p>Gama: 2 × ' + f.num(cC.g) + ' − 1 × ' + f.num(cP.g) + ' = +' + f.num(2 * cC.g - cP.g) + '. O tolik se zvýší delta pozice, když XYZ zdraží o 1 $.</p>' +
            '<p>Théta: 2 × (' + f.money(cC.t) + ') − 1 × (' + f.money(cP.t) + ') = ' + f.money(2 * cC.t - cP.t) + ' za den. Prodaný put část časového rozpadu vrací.</p>' +
            '<p>Vega: 2 × ' + f.num(cC.v) + ' − 1 × ' + f.num(cP.v) + ' = +' + f.money(2 * cC.v - cP.v) + ' za každý bod IV.</p>' },
          { type: 'text', html: '<p>Obchodní platformy řecká písmena pozice spočítají samy, rozumět jim ale musíš ty. Delta +153 znamená, že sázíš na růst. Théta ' + f.money(2 * cC.t - cP.t) + ' znamená, že tě každý klidný den stojí pár dolarů. Kladná vega znamená, že ti pomůže růst IV. A když se kladné a záporné delty vyruší, je pozice <strong>delta-neutrální</strong>: na malé pohyby akcie skoro nereaguje a vydělává nebo ztrácí hlavně na čase a volatilitě.</p>' },
          { type: 'check', question: { type: 'num', q: 'Vlastníš 100 akcií XYZ a prodáš na ně 1 kontrakt callu s deltou 0,30 (krytý call). Jaká je delta celé pozice? (v akciích)', answer: 70, tol: 0.01, unit: 'akcií',
            explain: 'Akcie mají deltu +100. Prodaný call: −1 × 0,30 × 100 = −30. Celkem 100 − 30 = +70. Pozice se chová jako 70 akcií – prodaný call ti část zisku z růstu odebírá.' } }
        ]
      },
      /* ---------- 9 ---------- */
      {
        title: 'Co když…? Scénáře',
        blocks: [
          { type: 'text', html: '<p>Ve skutečnosti se cena akcie, čas i volatilita mění zároveň. Řecká písmena ti dovolí rozložit změnu ceny opce na části: kolik udělal pohyb akcie (delta a gama), kolik čas (théta) a kolik volatilita (vega). Laboratoř scénářů to spočítá za tebe a odhad porovná s přesným výpočtem modelu.</p>' },
          { type: 'widget', name: 'scenario', config: { legs: [{ kind: 'call', side: 'long', strike: 100, qty: 1 }], S: 100, days: 30, iv: 0.30, r: 0.04,
            presets: [
              { name: '+5 % za týden', dS: 0.05, dDays: 7, dIV: 0 },
              { name: 'IV −10 bodů', dS: 0, dDays: 0, dIV: -0.10 },
              { name: 'Nic se nestane 10 dní', dS: 0, dDays: 10, dIV: 0 },
              { name: 'Skok +15 %', dS: 0.15, dDays: 0, dIV: 0 }
            ], showBreakdown: true },
            caption: 'Vyzkoušej všechny čtyři scénáře a porovnej řádek „Odhad celkem“ se „Skutečností“. Pak si posuvníky nastav vlastní kombinaci.' },
          { type: 'text', html: '<p>Co jsi měl vidět u koupeného callu 100 za 3,59 $ (359 $ za kontrakt):</p>' +
            '<ul><li><strong>+5 % za týden:</strong> delta přidá asi 266 $, gama 58 $ a théta ubere 44 $. Odhad +280 $ sedí s modelem téměř na dolar.</li>' +
            '<li><strong>IV −10 bodů:</strong> vega pozice 11,40 $ × (−10) = −114 $. Model ukáže totéž – akcie se ani nepohnula, a přesto ztrácíš.</li>' +
            '<li><strong>Nic se nestane 10 dní:</strong> théta odhadne −62 $, skutečnost je −68 $. Théta se během těch 10 dní zrychlila.</li>' +
            '<li><strong>Skok +15 %:</strong> odhad +1 319 $, model +1 192 $. Rozdíl 127 $ je velký, protože odhad počítá s gamou při 100 $. Jak call zabíhá hluboko do peněz, gama klesá (při 115 $ už je jen asi 0,01) a delta už roste pomaleji, než odhad předpokládá.</li></ul>' },
          { type: 'callout', variant: 'key', html: '<p>Řecká písmena jsou <strong>místní odhad</strong>: přesná pro malé změny a krátký čas. Při velkém skoku ceny nebo těsně před expirací se sama rychle mění a odhad z nich ujíždí. Pak je lepší pozici přecenit modelem – přesně to dělá řádek „Skutečnost“.</p>' }
        ]
      }
    ],
    summary: [
      'Řecká písmena měří citlivost ceny opce: <strong>delta</strong> na cenu akcie, <strong>gama</strong> změnu delty, <strong>théta</strong> čas, <strong>vega</strong> implikovanou volatilitu a <strong>rhó</strong> úrokovou sazbu.',
      'Delta callu je od 0 do 1, putu od −1 do 0, na penězích kolem ±0,5. Delta × 100 říká, kolika akciím se kontrakt podobá.',
      'Gama je nejvyšší u opcí na penězích těsně před expirací – tehdy se delta mění nejrychleji.',
      'Théta: koupené opce každý den ztrácejí, prodané inkasují. U opcí na penězích se rozpad ke konci zrychluje.',
      'Vega říká, o kolik se cena změní, když IV vzroste o 1 bod. Čím delší expirace, tím vyšší vega.',
      'Koupená opce má kladnou gamu a vegu a zápornou thétu, prodaná naopak. Řecká písmena pozice sečteš: × 100 × počet kontraktů, u prodaných opcí se znaménkem minus.',
      'Řecká písmena jsou místní odhad. Při velkém pohybu nebo blízko expirace odhad ujíždí a je lepší přecenit pozici modelem.'
    ],
    quiz: {
      pool: [
        { id: 'q1', type: 'gen', gen: function (rnd, K) {
          var isCall = rnd() < 0.5;
          var p = rnd.step(2, 9, 0.05), d = rnd.step(0.2, 0.8, 0.05), m = rnd.pick([1, 2]), up = rnd() < 0.5;
          var delta = isCall ? d : -d, move = up ? m : -m;
          var chg = K.round(delta * move, 2), np = K.round(p + chg, 2);
          var name = isCall ? 'Call' : 'Put';
          return { type: 'num',
            q: name + ' na akcii XYZ stojí ' + K.fmt.money(p) + ' a má deltu ' + K.fmt.num(delta) + '. Akcie ' + (up ? 'zdraží' : 'zlevní') + ' o ' + m + '\u00a0$. Odhadni pomocí delty, kolik bude ' + (isCall ? 'call' : 'put') + ' stát. (v $ za akcii)',
            answer: np, tol: 0.01, unit: '$',
            explain: 'Změna ceny ≈ delta × změna akcie = ' + K.fmt.num(delta) + ' × (' + K.fmt.signed(move, 0) + ') = ' + K.fmt.signed(chg) + '\u00a0$. ' + name + ' bude stát zhruba ' + K.fmt.num(p) + (chg >= 0 ? ' + ' : ' − ') + K.fmt.num(Math.abs(chg)) + ' = ' + K.fmt.money(np) + '.' +
              (isCall ? ' Call má kladnou deltu, takže s akcií roste i klesá stejným směrem.' : ' Put má zápornou deltu, takže se hýbe opačně než akcie.') };
        } },
        { id: 'q2', type: 'gen', gen: function (rnd, K) {
          function adj(long, n) { return long ? (n === 1 ? 'koupený' : (n <= 4 ? 'koupené' : 'koupených')) : (n === 1 ? 'prodaný' : (n <= 4 ? 'prodané' : 'prodaných')); }
          function noun(n) { return n === 1 ? 'kontrakt' : (n <= 4 ? 'kontrakty' : 'kontraktů'); }
          var legs = [], i;
          var withStock = rnd() < 0.3;
          var nOpt = withStock ? 1 : 2;
          for (i = 0; i < nOpt; i++) {
            var isCall = rnd() < 0.5, long = rnd() < 0.5, n = rnd.int(1, 5), d = rnd.step(0.1, 0.9, 0.05);
            // druhá noha nesmí být stejná opce jako první (stejný typ i delta) – působilo by to jako chyták
            while (i === 1 && legs[0].isCall === isCall && Math.abs(legs[0].delta) === d) d = rnd.step(0.1, 0.9, 0.05);
            legs.push({ isCall: isCall, long: long, n: n, delta: isCall ? d : -d });
          }
          function optNoun(isCall, n) { return (isCall ? 'call' : 'put') + (n === 1 ? '' : (n <= 4 ? 'y' : 'ů')); }
          var parts = [], descr = [], total = 0;
          if (withStock) { descr.push('100 akcií XYZ'); parts.push('+100 (100 akcií)'); total += 100; }
          legs.forEach(function (l) {
            var v = K.round((l.long ? 1 : -1) * l.n * l.delta * 100, 2);
            total = K.round(total + v, 2);
            descr.push(l.n + ' ' + adj(l.long, l.n) + ' ' + noun(l.n) + ' ' + (l.isCall ? 'callu' : 'putu') + ' s deltou ' + K.fmt.num(l.delta));
            parts.push((l.long ? '+' : '−') + l.n + ' × ' + (l.delta < 0 ? '(' + K.fmt.num(l.delta) + ')' : K.fmt.num(l.delta)) + ' × 100 = ' + K.fmt.signed(v, 0) + ' (' + l.n + ' ' + adj(l.long, l.n) + ' ' + optNoun(l.isCall, l.n) + ')');
          });
          var concl = total === 0 ? 'Delta je nulová – pozice je delta-neutrální.' : ('Pozice se chová zhruba jako ' + (total > 0 ? '' : 'short ') + K.fmt.num(Math.abs(total), 0) + ' akcií.');
          return { type: 'num',
            q: 'Tvoje pozice: ' + descr.join(' a ') + '. Jaká je delta celé pozice? (v akciích, zápornou zadej se znaménkem minus)',
            answer: total, tol: 0.01, unit: 'akcií',
            explain: 'Každou opci vynásob 100 a počtem kontraktů, u prodané otoč znaménko. Výpočet: ' + parts.join('; ') + '. Celkem ' + K.fmt.signed(total, 0) + '. ' + concl };
        } },
        { id: 'q3', type: 'gen', gen: function (rnd, K) {
          var long = rnd() < 0.5, isCall = rnd() < 0.5, n = rnd.int(1, 5), th = rnd.step(0.02, 0.15, 0.01), d = rnd.int(2, 7);
          var noun = n === 1 ? 'kontrakt' : (n <= 4 ? 'kontrakty' : 'kontraktů');
          var dny = d <= 4 ? 'dny' : 'dní';
          var perDay = K.round((long ? -1 : 1) * th * 100 * n, 2), tot = K.round(perDay * d, 2);
          return { type: 'num',
            q: (long ? 'Koupil' : 'Prodal') + ' jsi ' + n + ' ' + noun + ' ' + (isCall ? 'callu' : 'putu') + ' s thétou −' + K.fmt.num(th) + '\u00a0$. Kolik na pozici zhruba vyděláš, nebo ztratíš za ' + d + ' ' + dny + ', když se cena akcie ani IV nezmění? (v $ za celou pozici, ztrátu zadej se znaménkem minus)',
            answer: tot, tol: 0.01, unit: '$',
            explain: 'Théta pozice = ' + (long ? '−' : '+') + K.fmt.num(th) + ' × 100 × ' + n + ' = ' + K.fmt.signedMoney(perDay) + ' za den' + (long ? '' : ' (prodaná opce má thétu s opačným znaménkem)') + '. Za ' + d + ' ' + dny + ': ' + K.fmt.signedMoney(perDay) + ' × ' + d + ' = ' + K.fmt.signedMoney(tot) + '. ' +
              (long ? 'Kupujícímu čas bere.' : 'Prodávajícímu čas přidává.') + ' Jde o odhad – théta se s blížící expirací zrychluje.' };
        } },
        { id: 'q4', type: 'gen', gen: function (rnd, K) {
          var long = rnd() < 0.5, isCall = rnd() < 0.5, n = rnd.int(1, 4), v = rnd.step(0.05, 0.3, 0.01);
          var iv0 = rnd.step(20, 60, 1), dv = rnd.pick([-10, -8, -6, -5, -4, -3, 3, 4, 5, 6, 8, 10]), iv1 = iv0 + dv;
          var noun = n === 1 ? 'kontrakt' : (n <= 4 ? 'kontrakty' : 'kontraktů');
          var perPt = K.round((long ? 1 : -1) * v * 100 * n, 2), tot = K.round(perPt * dv, 2);
          var nbsp = '\u00a0';
          return { type: 'num',
            q: (long ? 'Koupil' : 'Prodal') + ' jsi ' + n + ' ' + noun + ' ' + (isCall ? 'callu' : 'putu') + ' s vegou ' + K.fmt.money(v) + '. IV ' + (dv > 0 ? 'vzroste' : 'klesne') + ' z ' + iv0 + nbsp + '% na ' + iv1 + nbsp + '%. Kolik na pozici zhruba vyděláš, nebo ztratíš? (v $ za celou pozici, ztrátu zadej se znaménkem minus)',
            answer: tot, tol: 0.01, unit: '$',
            explain: 'Vega pozice = ' + (long ? '+' : '−') + K.fmt.num(v) + ' × 100 × ' + n + ' = ' + K.fmt.signedMoney(perPt) + ' za bod IV. IV se změnila o ' + K.fmt.signed(dv, 0) + (Math.abs(dv) <= 4 ? ' body' : ' bodů') + ', takže ' + K.fmt.signedMoney(perPt) + ' × (' + K.fmt.signed(dv, 0) + ') = ' + K.fmt.signedMoney(tot) + '. ' +
              (long ? 'Koupená opce má kladnou vegu: růst IV jí pomáhá, pokles škodí.' : 'Prodaná opce má zápornou vegu: růst IV jí škodí, pokles pomáhá.') };
        } },
        { id: 'q5', type: 'gen', gen: function (rnd, K) {
          var P = [
            { g: 'koupeného callu', long: true, call: true },
            { g: 'prodaného callu', long: false, call: true },
            { g: 'koupeného putu', long: true, call: false },
            { g: 'prodaného putu', long: false, call: false }
          ];
          var G = ['delta', 'gama', 'théta', 'vega'];
          var pos = rnd.pick(P), gk = rnd.pick(G);
          var positive, why;
          if (gk === 'delta') {
            positive = pos.call === pos.long;
            why = 'Call zdražuje s růstem akcie (delta +), put zlevňuje (delta −) a u prodané opce se znaménko otočí.';
          } else if (gk === 'théta') {
            positive = !pos.long;
            why = 'Koupená opce každý den ztrácí časovou hodnotu (théta −), prodávající ji naopak inkasuje (théta +).';
          } else if (gk === 'gama') {
            positive = pos.long;
            why = 'Koupené opce mají gamu kladnou, prodané zápornou – u callu i u putu stejně.';
          } else {
            positive = pos.long;
            why = 'Vyšší IV zdražuje call i put, takže koupené opce mají vegu kladnou a prodané zápornou.';
          }
          return { type: 'single',
            q: 'Jaké znaménko má ' + gk + ' ' + pos.g + '?',
            options: ['Kladné', 'Záporné', 'Nulové'], answer: positive ? 0 : 1,
            explain: why + ' ' + gk.charAt(0).toUpperCase() + gk.slice(1) + ' ' + pos.g + ' je proto ' + (positive ? 'kladná.' : 'záporná.') };
        } },
        { id: 'q6', type: 'single', q: 'Kdy má opce nejvyšší gamu?',
          options: ['Na penězích, krátce před expirací', 'Hluboko v penězích, s expirací za rok', 'Hluboko mimo peníze, krátce před expirací', 'Na penězích, s expirací za rok'], answer: 0,
          explain: 'Gama je nejvyšší u opcí na penězích těsně před expirací, kde delta skáče mezi 0 a 1: call 100 má den před expirací gamu 0,25, měsíc před ní 0,046. Hluboko v penězích nebo mimo peníze se delta skoro nemění.' },
        { id: 'q7', type: 'single', q: 'XYZ stojí 100 $. Která z těchto opcí má nejvyšší vegu?',
          options: ['Call 100 s expirací za rok', 'Call 100 s expirací za týden', 'Call 110 s expirací za týden', 'Call 90 s expirací za měsíc'], answer: 0,
          explain: 'Vega roste s časem do expirace: call 100 má při roční expiraci vegu asi 0,38 $, při týdenní jen 0,06 $. Opce daleko od striku s krátkou expirací mají vegu téměř nulovou.' },
        { id: 'q8', type: 'single', q: 'Call na XYZ má deltu 0,25. Co to znamená?',
          options: ['Když XYZ zdraží o 1 $, kontrakt zdraží zhruba o 25 $', 'Když XYZ zdraží o 1 %, opce zdraží zhruba o 25 %', 'Když XYZ zdraží o 1 $, opce zdraží o 25 $ za akcii', 'Opce skončí v zisku s pravděpodobností 25 %'], answer: 0,
          explain: 'Delta 0,25 znamená změnu asi o 0,25 $ za akcii, tedy o 25 $ za kontrakt (× 100). Šanci, že opce skončí v penězích (ne v zisku), odhaduje delta jen přibližně.' },
        { id: 'q9', type: 'single', q: 'Při skoku XYZ o 15 % odhadla řecká písmena zisk koupeného callu na 1 319 $ za kontrakt, přesný výpočet modelem dal 1 192 $. Proč se liší?',
          options: ['Řecká písmena se během velkého pohybu sama mění', 'Model Black–Scholes velké pohyby počítá chybně', 'Při velkém pohybu automaticky vzroste IV', 'Odhad zapomněl odečíst zaplacenou prémii'], answer: 0,
          explain: 'Řecká písmena jsou místní odhad pro malé změny. Odhad počítá s deltou a gamou při výchozí ceně, jenže jak call zabíhá do peněz, gama klesá a delta roste pomaleji. Pro velké změny je lepší pozici přecenit modelem.' },
        { id: 'q10', type: 'single', q: 'Jak se mění théta opce na penězích, když se blíží expirace?',
          options: ['Je čím dál zápornější – opce ztrácí každý den víc', 'Blíží se nule – opce už nemá co ztratit', 'Zůstává až do expirace stejná', 'Mění se, jen když se pohne akcie'], answer: 0,
          explain: 'U opce na penězích se rozpad časové hodnoty ke konci zrychluje: call 100 ztrácí 30 dní před expirací asi 0,06 $ denně, týden před ní 0,12 $ a den před ní 0,32 $. Pomalu ztrácejí opce daleko od striku, které už skoro žádnou časovou hodnotu nemají.' },
        { id: 'q11', type: 'tf', q: 'Delta koupeného putu je vždy mezi −1 a 0.', answer: true,
          explain: 'Put zlevňuje, když akcie roste, takže má zápornou deltu. Hluboko v penězích se blíží −1 (chová se jako 100 prodaných akcií), hluboko mimo peníze se blíží 0.' },
        { id: 'q12', type: 'tf', q: 'U opce na penězích s expirací za 14 dní má změna úrokové sazby o 1 procentní bod větší vliv na cenu než změna IV o 1 bod.', answer: false,
          explain: 'Call 100 na XYZ (100 $) s expirací za 14 dní má rhó asi 0,02 $, ale vegu asi 0,08 $. U krátkých opcí je rhó obvykle ze všech řeckých písmen nejméně důležité.' },
        { id: 'q13', type: 'multi', q: 'Vyber všechny pozice, kterým plynutí času (při jinak stejných podmínkách) přináší zisk.',
          options: ['Prodaný call', 'Prodaný put', 'Koupený call', 'Koupený put', '100 akcií XYZ'], answers: [0, 1],
          explain: 'Kladnou thétu mají prodané opce: prodávající inkasuje časovou hodnotu, kterou kupující ztrácí. Koupené opce mají thétu zápornou a akcie žádnou thétu nemají.' },
        { id: 'q14', type: 'single', q: 'Prodal jsi call 100 na XYZ. Do expirace zbývá jeden den a XYZ stojí přesně 100 $. Co je na pozici nejrizikovější?',
          options: ['Záporná gama: malý pohyb XYZ prudce změní deltu', 'Kladná théta: každý další den ti ubírá peníze', 'Kladná vega: růst IV ti přinese velkou ztrátu', 'Rhó: změna sazeb přes noc pozici výrazně změní'], answer: 0,
          explain: 'Den před expirací má call 100 gamu 0,25. Při XYZ 98 $ se prodaný call chová jako 10 prodaných akcií, při 102 $ už jako 90. Théta prodávajícímu naopak pomáhá a vega prodané opce je záporná a blízko expirace malá.' }
      ]
    }
  }));
})();
