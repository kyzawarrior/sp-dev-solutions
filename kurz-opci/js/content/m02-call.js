/*
 * Lekce 2 — Kupní opce (call).
 * Hlavní příklad podle docs/CURRICULUM.md: XYZ 100 $, koupený call 105 za 2,00 $ (30 dní).
 * Modelové ceny v krocích 6 a 7 počítá Black–Scholes s volatilitou, při které call 105 stojí právě 2,00 $
 * (≈ 33,3 %), aby všechna čísla v lekci navzájem seděla. Od lekce 4 platí referenční IV 30 % (call 100 = 3,59 $),
 * proto poznámka pod tabulkou v kroku 6 vysvětluje, proč tam tytéž cally vyjdou o něco levněji.
 */
(function () {
  'use strict';
  var K = window.Kurz;
  var f = K.fmt;

  var S0 = 100, R = 0.04;
  var IV2 = K.bs.impliedVol({ type: 'call', S: S0, K: 105, T: 30 / 365, r: R }, 2.00);
  /* cena callu za akcii, zaokrouhlená na centy */
  function cp(k, days, s) { return K.round(K.bs.priceDays('call', s == null ? S0 : s, k, days, IV2, R), 2); }
  /* 1 kontrakt, 2–4 kontrakty, 5+ kontraktů */
  function kontrakty(n) { return n === 1 ? 'kontrakt' : (n <= 4 ? 'kontrakty' : 'kontraktů'); }

  /* Hlavní obchod lekce */
  var C1 = { kind: 'call', side: 'long', strike: 105, premium: 2, qty: 1 };
  var C50 = { kind: 'call', side: 'long', strike: 105, premium: 2, qty: 50 };

  /* Krok 6: srovnání striků (30 dní) */
  function strikeRow(k, label) {
    var p = cp(k, 30), be = K.round(k + p, 2);
    var win = K.bs.probITM({ type: 'call', S: S0, K: be, T: 30 / 365, r: R, sigma: IV2 });
    var ret = (Math.max(115 - k, 0) - p) / p;
    return { k: k, p: p, be: be, win: win, row: [k + ' (' + label + ')', f.money(p), f.money(be), 'asi ' + f.pct(win, 0), '+' + f.pct(ret, 0)] };
  }
  var ROWS = [strikeRow(95, 'ITM'), strikeRow(100, 'ATM'), strikeRow(105, 'OTM'), strikeRow(110, 'OTM')];
  var R110 = ROWS[3];
  var D95 = K.bs.greeksDays('call', S0, 95, 30, IV2, R).delta;
  var D110 = K.bs.greeksDays('call', S0, 110, 30, IV2, R).delta;
  var C105_60 = cp(105, 60), C105_90 = cp(105, 90);

  /* Krok 7: prodat, nebo uplatnit (XYZ 110 $, zbývá 20 dní) */
  var SELL = cp(105, 20, 110), TV = K.round(SELL - 5, 2);
  /* Kontrolní otázka kroku 7 (XYZ 112 $, zbývá 20 dní) */
  var SELL2 = cp(105, 20, 112), EXTRA2 = K.round((SELL2 - 7) * 100, 2);

  K.addModule({
    id: 'call',
    order: 2,
    part: 'A',
    title: 'Kupní opce (call)',
    subtitle: 'Jak vydělat na růstu s omezeným rizikem',
    minutes: 20,
    intro: '<p>Koupený call bývá první opcí, kterou si začátečník pořídí: sází na růst a předem víš, kolik nejvýš ztratíš. Spočítáš zisk a ztrátu, najdeš bod zvratu a uvidíš, jak silná – a zrádná – je páka.</p>',
    goals: [
      'Spočítáš zisk a ztrátu koupeného callu při expiraci',
      'Najdeš bod zvratu: <strong>strike + prémie</strong>',
      'Poznáš, kdy je call v penězích, na penězích a mimo peníze',
      'Porovnáš páku callu s nákupem akcií',
      'Zvážíš výběr striku a expirace',
      'Víš, proč je obvykle lepší call prodat než předčasně uplatnit'
    ],
    steps: [
      /* ---------- 1 ---------- */
      {
        title: 'Kdy koupit call',
        blocks: [
          { type: 'text', html: '<p>Koupený <span class="term" data-term="call">call</span> (long call) je sázka na růst. Dává smysl, když čekáš, že akcie v určitém čase výrazně vyroste, a chceš mít předem jasno, kolik můžeš nejvýš ztratit.</p>' +
            '<p>Celou lekci budeme sledovat jeden obchod. Akcie XYZ stojí 100 $ a ty čekáš, že během příštího měsíce vyroste. Místo akcií si koupíš jeden call.</p>' },
          { type: 'callout', variant: 'example', title: 'Tvůj obchod', html: '<p>Koupě 1 kontraktu: call XYZ se strikem 105 $ a expirací za 30 dní.<br>Prémie 2,00 $ za akcii, tedy <strong>200 $ za kontrakt</strong>.</p>' },
          { type: 'text', html: '<p>Co sis koupil? Právo koupit 100 akcií XYZ po 105 $ kdykoli během příštích 30 dní. Zaplatil jsi 200 $ a víc ztratit nemůžeš, ani kdyby akcie spadla na nulu. Když XYZ hodně vyroste, zisk nemá horní hranici.</p>' +
            '<p>Na 100 akcií bys potřeboval 10 000 $, call tě stál 200 $. Cenou za to je, že může celý propadnout. Aby obchod při expiraci vydělal, nestačí, že XYZ vyroste – musí skončit <strong>nad 107 $</strong>: strike 105 $ plus zaplacená prémie 2 $.</p>' },
          { type: 'callout', variant: 'key', title: 'Tři věci, které musíš trefit', html: '<p><strong>Směr</strong> (nahoru), <strong>velikost</strong> pohybu (nad 107 $) a <strong>čas</strong> (do 30 dní). Když jedna z nich nevyjde, na callu proděláš – i když jsi s růstem nakonec měl pravdu.</p>' },
          { type: 'text', html: '<p>Kdy naopak call nedává smysl? Třeba když čekáš jen pomalý růst během několika let. Akcie žádnou expiraci nemají a počkají na tebe, call ne.</p>' }
        ]
      },
      /* ---------- 2 ---------- */
      {
        title: 'Zisk a ztráta při expiraci',
        blocks: [
          { type: 'text', html: '<p>V den expirace je počítání jednoduché. Call má hodnotu jen tehdy, když akcie stojí nad strikem: můžeš ji koupit za strike a hned prodat za tržní cenu. Jinak je bezcenný. Od jeho hodnoty pak odečteš zaplacenou prémii.</p>' },
          { type: 'formula', html: 'Zisk při expiraci = <span class="nowrap">max(S − K; 0)</span> − prémie', note: 'S = cena akcie při expiraci, K = strike. Výsledek je za akcii, za kontrakt ho vynásob 100.' },
          { type: 'text', html: '<p>Zápis <span class="nowrap">max(S − K; 0)</span> znamená „větší z čísel S − K a 0“. Hodnota callu tedy nikdy neklesne pod nulu – když je akcie pod strikem, call prostě nevyužiješ.</p>' },
          { type: 'table', caption: 'Call 105 koupený za 2,00 $ v den expirace',
            head: ['XYZ při<br>expiraci', 'Hodnota<br>callu', 'Zisk<br>za akcii', 'Zisk za<br>kontrakt'], num: [0, 1, 2, 3],
            rows: [
              ['95 $', '0,00 $', '−2,00 $', '<span class="loss">−200 $</span>'],
              ['100 $', '0,00 $', '−2,00 $', '<span class="loss">−200 $</span>'],
              ['105 $', '0,00 $', '−2,00 $', '<span class="loss">−200 $</span>'],
              ['107 $', '2,00 $', '0,00 $', '0 $'],
              ['110 $', '5,00 $', '+3,00 $', '<span class="profit">+300 $</span>'],
              ['120 $', '15,00 $', '+13,00 $', '<span class="profit">+1 300 $</span>']
            ] },
          { type: 'reveal', label: 'Ukaž výpočet pro 110 $', html: '<p>Hodnota callu: max(110 − 105; 0) = 5,00 $.</p><p>Zisk za akcii: 5,00 − 2,00 = 3,00 $.</p><p>Zisk za kontrakt: 3,00 × 100 = 300 $.</p>' },
          { type: 'text', html: '<p>Z tabulky vyčteš tři klíčová čísla koupeného callu:</p>' +
            '<ul><li><strong>Maximální ztráta</strong> je zaplacená prémie, 200 $. Je stejná při 105 $ i při 50 $.</li>' +
            '<li><span class="term" data-term="break-even">Bod zvratu (<span class="nowrap">break-even</span>)</span> leží na 107 $ (strike + prémie). Tam jsi přesně na nule.</li>' +
            '<li><strong>Maximální zisk</strong> je neomezený. Nad strikem ti každý další dolar růstu přidá 100 $ na kontrakt.</li></ul>' },
          { type: 'formula', html: 'Bod zvratu = strike + prémie = 105 + 2 = 107 $' },
          { type: 'callout', variant: 'tip', html: '<p>Tabulka platí jen v den expirace. Před ní má call navíc <span class="term" data-term="casova-hodnota">časovou hodnotu</span>, takže se prodává za víc, než je <span class="nowrap">max(S − K; 0)</span>.</p>' },
          { type: 'check', question: { type: 'num',
            q: 'XYZ je při expiraci na 115 $. Kolik vyděláš na jednom kontraktu callu 105 koupeného za 2,00 $? (v $ za kontrakt)',
            answer: 800, tol: 0.01, unit: '$',
            explain: 'Hodnota callu je 115 − 105 = 10 $, po odečtení prémie zbývá 8 $ na akcii, tedy 8 × 100 = 800 $ na kontrakt. Častá chyba je zapomenout odečíst prémii – vyšlo by 1 000 $.' } }
        ]
      },
      /* ---------- 3 ---------- */
      {
        title: 'Výplatní diagram',
        blocks: [
          { type: 'text', html: '<p>Tabulku z předchozího kroku můžeš nakreslit jako graf, kterému se říká <span class="term" data-term="payoff">výplatní diagram (payoff diagram)</span>. Na vodorovné ose je cena akcie při expiraci, na svislé zisk nebo ztráta celé pozice.</p>' +
            '<p>Koupený call má tvar hokejky. Vlevo od striku je čára vodorovná: ať akcie skončí na 105 $, nebo na 80 $, ztratíš stejných 200 $. Od striku čára stoupá – každý dolar navíc znamená 100 $ na kontrakt. Nulu protne v bodě zvratu na 107 $.</p>' },
          { type: 'widget', name: 'payoff', config: { legs: [C1], editable: ['strike', 'premium'], spot: 100, range: [80, 130] },
            caption: 'Táhni prstem po grafu a čti zisk při různých cenách XYZ. Pak změň strike nebo prémii a sleduj, kam se posune bod zvratu.' },
          { type: 'text', html: '<p>Vyzkoušej si v grafu:</p>' +
            '<ol><li>Najdi cenu, při které je pozice přesně na nule. Sedí s výpočtem 105 + 2?</li>' +
            '<li>Zvyš prémii na 3,00 $. Kam se posune bod zvratu a jak se změní maximální ztráta?</li>' +
            '<li>Vrať prémii na 2,00 $ a sniž strike na 100 $. Proč by takový call ve skutečnosti stál víc?</li></ol>' },
          { type: 'reveal', label: 'Ukaž odpovědi', html: '<p>1. Na 107 $.</p><p>2. Bod zvratu se posune na 108 $ a maximální ztráta vzroste na 300 $.</p><p>3. Call 100 je k ceně akcie blíž a má větší šanci skončit v penězích, a proto je dražší. Srovnání najdeš v kroku 6.</p>' },
          { type: 'callout', variant: 'tip', title: 'Jak číst výplatní diagram', html: '<p>Vodorovná část = maximální ztráta. Průsečík s nulou = bod zvratu. Šikmá část ukazuje, jak rychle přibývá zisk – u jednoho callu 100 $ na každý dolar.</p>' }
        ]
      },
      /* ---------- 4 ---------- */
      {
        title: 'V penězích, na penězích, mimo peníze',
        blocks: [
          { type: 'text', html: '<p>Z minulé lekce víš, že opce může být v penězích, nebo mimo peníze. U callu rozhoduje, kde je cena akcie (S) vůči striku (K):</p>' +
            '<ul><li><span class="term" data-term="itm">V penězích (ITM, in the money)</span>: akcie stojí nad strikem, S &gt; K. Call má vnitřní hodnotu.</li>' +
            '<li><span class="term" data-term="atm">Na penězích (ATM, at the money)</span>: akcie stojí na striku, S ≈ K. V praxi se tak označuje strike nejbližší aktuální ceně.</li>' +
            '<li><span class="term" data-term="otm">Mimo peníze (OTM, out of the money)</span>: akcie stojí pod strikem, S &lt; K. Call nemá žádnou vnitřní hodnotu.</li></ul>' +
            '<p><span class="term" data-term="vnitrni-hodnota">Vnitřní hodnota (intrinsic value)</span> je to, co by ti call vynesl, kdybys ho uplatnil hned: <span class="nowrap">max(S − K; 0)</span>. Nikdy není záporná.</p>' },
          { type: 'table', caption: 'XYZ stojí 100 $: stav callů s různými striky',
            head: ['Strike callu', 'Stav', 'Vnitřní hodnota'], num: [0, 2],
            rows: [
              ['90 $', 'v penězích (ITM)', '10 $'],
              ['95 $', 'v penězích (ITM)', '5 $'],
              ['100 $', 'na penězích (ATM)', '0 $'],
              ['105 $', 'mimo peníze (OTM)', '0 $'],
              ['110 $', 'mimo peníze (OTM)', '0 $']
            ] },
          { type: 'text', html: '<p>Call prakticky vždy stojí aspoň tolik, kolik je jeho vnitřní hodnota – kdyby stál méně, stačilo by ho koupit, hned uplatnit a akcie se ziskem prodat. Call 95 proto stojí víc než 5 $ – zbytek je časová hodnota, kterou platíš za to, že se do expirace může ještě leccos stát (podrobně v lekci 4). Call 105 z našeho obchodu je mimo peníze, takže celá jeho prémie 2,00 $ je časová hodnota.</p>' +
            '<p>Stav se mění s cenou akcie. Tvůj call 105 je dnes mimo peníze. Když XYZ vystoupá na 106 $, bude v penězích s vnitřní hodnotou 1 $. Kdyby na 106 $ skončila i při expiraci, byl bys přesto ve ztrátě: 1 $ hodnoty minus 2 $ prémie je −1 $ na akcii, tedy −100 $ na kontrakt. V penězích ještě neznamená v zisku – ten začíná až nad bodem zvratu 107 $.</p>' },
          { type: 'widget', name: 'expiry', config: { type: 'call', side: 'long', strike: 105, premium: 2, price: 103, min: 85, max: 125, step: 0.5, lock: ['type', 'side'] },
            caption: 'Posouvej cenu XYZ při expiraci kolem striku 105 $. Sleduj, kdy je call mimo peníze, na penězích a v penězích – a kdy je opravdu v zisku.' },
          { type: 'check', question: { type: 'single',
            q: 'XYZ stojí 97 $. Jak označíš call se strikem 105 $ a jaká je jeho vnitřní hodnota?',
            options: ['Mimo peníze, vnitřní hodnota 0 $', 'V penězích, vnitřní hodnota 8 $', 'Mimo peníze, vnitřní hodnota −8 $', 'Na penězích, vnitřní hodnota 0 $'],
            answer: 0,
            explain: 'Akcie je pod strikem, takže call je mimo peníze. Vnitřní hodnota je <span class="nowrap">max(97 − 105; 0)</span> = 0 – záporná být nemůže, protože call, který se nevyplatí, prostě neuplatníš.' } }
        ]
      },
      /* ---------- 5 ---------- */
      {
        title: 'Páka: call vs. akcie',
        blocks: [
          { type: 'text', html: '<p>Proč kupovat call místo akcií? Kvůli <span class="term" data-term="paka">páce (leverage)</span>: s malým vkladem se podílíš na pohybu velkého množství akcií. Ukážeme si to na schválně extrémním srovnání. Dva investoři mají po 10 000 $ a oba sázejí na růst XYZ:</p>' +
            '<ul><li><strong>Adam</strong> koupí 100 akcií XYZ po 100 $.</li>' +
            '<li><strong>Bára</strong> koupí 50 kontraktů callu 105 po 2,00 $ (50 × 200 $ = 10 000 $).</li></ul>' },
          { type: 'table', caption: 'Výsledek v den expirace, vklad 10 000 $',
            head: ['XYZ při<br>expiraci', 'Adam<br>100 akcií', 'Bára<br>50 callů 105'], num: [0, 1, 2],
            rows: [
              ['90 $', '<span class="loss">−1 000 $<br>(−10 %)</span>', '<span class="loss">−10 000 $<br>(−100 %)</span>'],
              ['95 $', '<span class="loss">−500 $<br>(−5 %)</span>', '<span class="loss">−10 000 $<br>(−100 %)</span>'],
              ['100 $', '0 $<br>(0 %)', '<span class="loss">−10 000 $<br>(−100 %)</span>'],
              ['105 $', '<span class="profit">+500 $<br>(+5 %)</span>', '<span class="loss">−10 000 $<br>(−100 %)</span>'],
              ['107 $', '<span class="profit">+700 $<br>(+7 %)</span>', '0 $<br>(0 %)'],
              ['110 $', '<span class="profit">+1 000 $<br>(+10 %)</span>', '<span class="profit">+15 000 $<br>(+150 %)</span>'],
              ['120 $', '<span class="profit">+2 000 $<br>(+20 %)</span>', '<span class="profit">+65 000 $<br>(+650 %)</span>']
            ] },
          { type: 'text', html: '<p>Při růstu na 120 $ Bára vydělá 650 %, Adam 20 %. Páka ale funguje oběma směry. Když XYZ klesne o 5 % na 95 $, Adam ztratí 500 $, Bára celých 10 000 $. A dokonce i když XYZ vyroste o 5 % na 105 $, Adam vydělá a Bára přijde o všechno – call skončil přesně na striku a propadl.</p>' },
          { type: 'callout', variant: 'warn', html: '<p>Celý účet do callů nikdo rozumný nevkládá – srovnání je schválně extrémní. Procenta ale platí stejně, ať do callů dáš 200 $, nebo 10 000 $: když XYZ skončí na 105 $ nebo níž, přijdeš o 100 % toho, co jsi do callů vložil.</p>' },
          { type: 'text', html: '<p>Páku můžeš použít i opatrně. Místo 100 akcií koupíš 1 call za 200 $ a zbylých 9 800 $ necháš na účtu. Při růstu XYZ na 120 $ vyděláš 1 300 $ místo 2 000 $. Při pádu na 80 $ ale ztratíš jen 200 $, zatímco akcie by tě stály 2 000 $.</p>' },
          { type: 'widget', name: 'payoff', config: {
            presets: [{ name: '1 call (200 $)', legs: [C1] }, { name: '50 callů (10 000 $)', legs: [C50] }],
            compareStock: { shares: 100, price: 100 }, spot: 100, range: [80, 125] },
            caption: 'Graf porovnává call se 100 akciemi XYZ koupenými za 100 $. Přepínej mezi 1 a 50 kontrakty a táhni po grafu: kde vede akcie a kde call?' }
        ]
      },
      /* ---------- 6 ---------- */
      {
        title: 'Jaký strike a expiraci vybrat',
        blocks: [
          { type: 'text', html: '<p>Opční trh nabízí na jednu akcii spoustu striků a expirací. Který call je „nejlepší“? Žádný – každý nabízí jinou kombinaci ceny, šance a možného výnosu. Porovnej čtyři cally na XYZ (cena 100 $) se stejnou expirací za 30 dní:</p>' },
          { type: 'table', caption: 'Cally XYZ s expirací za 30 dní', stack: true, num: [1, 2, 3, 4],
            head: ['Call', 'Prémie', 'Bod zvratu', 'Šance na zisk', 'Výnos při 115 $'],
            rows: ROWS.map(function (x) { return x.row; }),
            note: 'Prémie a šance jsou modelové odhady (jak trh opce oceňuje, uvidíš v lekci 4). Model je nastavený tak, aby call 105 stál 2,00 $ jako v tvém obchodu. Od lekce 4 počítáme s o něco klidnější akcií, a proto tam tytéž cally vyjdou o trochu levněji. Šance na zisk = pravděpodobnost, že XYZ při expiraci skončí nad bodem zvratu.' },
          { type: 'text', html: '<p><strong>ITM call</strong> (95) je drahý, ale k zisku mu stačí malý růst. Chová se víc jako akcie: když XYZ zdraží o 1 $, call 95 zdraží zhruba o ' + f.money(D95) + ', kdežto call 110 jen asi o ' + f.money(D110) + '. <strong>ATM call</strong> (100) je kompromis. <strong>OTM call</strong> (105, 110) je levný a při velkém růstu vydělá nejvíc procent, jenže akcie musí urazit dlouhou cestu.</p>' },
          { type: 'callout', variant: 'info', title: 'Loterijní los', html: '<p>Call 110 stojí jen ' + f.money(R110.p * 100, 0) + ' za kontrakt a při silném růstu může vynést několikanásobek. Šanci na zisk mu ale model dává jen asi ' + f.pct(R110.win, 0) + '. Levná opce není automaticky výhodná – je levná, protože většinou propadne.</p>' },
          { type: 'text', html: '<p>Podobné je to s časem. Call 105 s expirací za 30 dní stojí 2,00 $, za 60 dní ' + f.money(C105_60) + ' a za 90 dní ' + f.money(C105_90) + '. Delší expirace je dražší, ale dává tvé předpovědi víc času, aby se naplnila. Každý další měsíc přitom stojí méně než ten předchozí – proč, uvidíš v lekci o ceně opce.</p>' },
          { type: 'callout', variant: 'key', html: '<p>Neexistuje strike ani expirace, které by byly správné pro každého. Levnější opce = nižší šance na zisk, dražší opce = vyšší šance, ale menší procentní výnos. Rozhoduje, jak velký pohyb a v jakém čase čekáš a kolik jsi ochoten ztratit.</p>' }
        ]
      },
      /* ---------- 7 ---------- */
      {
        title: 'Prodat, nebo uplatnit?',
        blocks: [
          { type: 'text', html: '<p>Call nemusíš držet do expirace. Kdykoli před ní ho můžeš prodat na burze – takovému obchodu se říká <span class="term" data-term="prikazy">prodej k uzavření (sell to close)</span>. Takhle končí většina opčních pozic: zisk nebo ztrátu si vybereš prodejem a s akciemi vůbec nepřijdeš do styku. Prodat můžeš i se ztrátou, když růst nepřichází – zachráníš tak aspoň část prémie.</p>' +
            '<p>Příklad: deset dní po nákupu XYZ vyskočí na 110 $. Tvůj call 105 má do expirace ještě 20 dní a na trhu se prodává za ' + f.money(SELL) + '. Z toho 5,00 $ je vnitřní hodnota a ' + f.money(TV) + ' časová hodnota – cena za to, co se může stát během zbývajících 20 dní.</p>' },
          { type: 'compare', items: [
            { title: 'Prodáš call', html: '<p>Dostaneš ' + f.num(SELL) + ' × 100 = <strong>' + f.money(SELL * 100, 0) + '</strong>.</p><p>Zisk po odečtení prémie: ' + f.num(SELL * 100, 0) + ' − 200 = <span class="profit">' + f.signedMoney(SELL * 100 - 200, 0) + '</span>.</p>' },
            { title: 'Uplatníš a akcie prodáš', html: '<p>Koupíš 100 akcií za 10 500 $ a prodáš je za 11 000 $: <strong>500 $</strong>.</p><p>Zisk po odečtení prémie: 500 − 200 = <span class="profit">+300 $</span>.</p>' }
          ] },
          { type: 'text', html: '<p>Prodej vynese o ' + f.money(TV * 100, 0) + ' víc – přesně časovou hodnotu (' + f.num(TV) + ' × 100). Uplatněním bys ji zahodil. Uplatnění navíc potřebuje hotovost: za 100 akcií po 105 $ musíš zaplatit 10 500 $. A když si akcie po uplatnění necháš, neseš od té chvíle celé riziko jejich poklesu, ne jen 200 $.</p>' },
          { type: 'callout', variant: 'info', title: 'Kdy se předčasné uplatnění vyplatí', html: '<p>Výjimečně – typicky u callu hluboko v penězích těsně před <span class="term" data-term="ex-dividend"><span class="nowrap">ex-dividendovým</span> dnem</span>, prvním dnem, kdy se akcie obchoduje už bez nároku na nejbližší dividendu. Pokud je dividenda vyšší než časová hodnota, která callu zbývá, může se vyplatit call den předtím uplatnit a dividendu tak získat. Víc v lekci 7.</p>' },
          { type: 'check', question: { type: 'num',
            q: 'XYZ stojí 112 $, tvůj call 105 má do expirace 20 dní a na trhu se prodává za ' + f.money(SELL2) + '. O kolik víc dostaneš, když call prodáš, než když ho uplatníš a akcie hned prodáš? (v $ za kontrakt)',
            answer: EXTRA2, tol: 0.01, unit: '$',
            explain: 'Uplatnění vynese jen vnitřní hodnotu: (112 − 105) × 100 = 700 $. Prodej vynese ' + f.num(SELL2) + ' × 100 = ' + f.money(SELL2 * 100, 0) + '. Rozdíl ' + f.money(EXTRA2, 0) + ' je časová hodnota, o kterou bys uplatněním přišel.' } }
        ]
      }
    ],
    summary: [
      'Koupený call je sázka na růst s <strong>omezenou ztrátou</strong>: víc než zaplacenou prémii ztratit nemůžeš.',
      'Zisk při expiraci = <span class="nowrap">max(S − K; 0)</span> − prémie; za kontrakt výsledek vynásob 100.',
      '<strong>Bod zvratu = strike + prémie.</strong> V penězích ještě neznamená v zisku.',
      'Call je v penězích, když akcie stojí nad strikem; vnitřní hodnota = <span class="nowrap">max(S − K; 0)</span>.',
      'Páka zvětšuje zisky i ztráty: call může ztratit 100 %, i když akcie mírně vzroste.',
      'OTM cally jsou levné, ale mají nízkou šanci na zisk; delší expirace je dražší, ale dává víc času.',
      'Prodej callu před expirací obvykle vynese víc než uplatnění – uplatněním přijdeš o časovou hodnotu.'
    ],
    quiz: {
      pool: [
        { id: 'q1', type: 'gen', gen: function (rnd, K) {
          var k = rnd.step(40, 200, 5), p = rnd.step(0.5, 8, 0.05), be = K.round(k + p, 2);
          return { type: 'num',
            q: 'Koupíš call se strikem ' + K.fmt.short(k) + ' $ za ' + K.fmt.money(p) + ' (za akcii). Kde leží bod zvratu při expiraci? (v $ za akcii)',
            answer: be, tol: 0.01, unit: '$',
            explain: 'Bod zvratu = strike + prémie = ' + K.fmt.short(k) + ' + ' + K.fmt.num(p) + ' = ' + K.fmt.money(be) + '. Teprve nad touto cenou je call při expiraci v zisku – nestačí, aby akcie skončila nad strikem.' };
        } },
        { id: 'q2', type: 'gen', gen: function (rnd, K) {
          var k = rnd.step(50, 150, 5), p = rnd.step(1, 6, 0.1), n = rnd.int(1, 3);
          var s = k + rnd.step(-10, 15, 1);
          var val = Math.max(s - k, 0), pl = K.round((val - p) * 100 * n, 2);
          var why = '';
          if (s < k) why = ' Call skončil pod strikem a propadl, takže ztrácíš celou prémii.';
          else if (s === k) why = ' Call skončil přesně na striku a propadl, takže ztrácíš celou prémii.';
          else if (pl < 0) why = ' Call je sice v penězích, ale jeho hodnota nepokryla zaplacenou prémii.';
          else if (pl === 0) why = ' Akcie skončila přesně v bodě zvratu.';
          return { type: 'num',
            q: 'Koupil jsi ' + n + ' ' + kontrakty(n) + ' callu se strikem ' + K.fmt.short(k) + ' $ za ' + K.fmt.money(p) + '. Při expiraci stojí akcie ' + K.fmt.short(s) + ' $. Jaký je tvůj celkový zisk, nebo ztráta? (v $; ztrátu zadej se znaménkem minus)',
            answer: pl, tol: 0.01, unit: '$',
            explain: 'Hodnota callu = <span class="nowrap">max(' + K.fmt.short(s) + ' − ' + K.fmt.short(k) + '; 0)</span> = ' + K.fmt.money(val) + '. Výsledek = (' + K.fmt.num(val) + ' − ' + K.fmt.num(p) + ') × 100 × ' + n + ' = ' + K.fmt.signedMoney(pl, 0) + '.' + why };
        } },
        { id: 'q3', type: 'gen', gen: function (rnd, K) {
          var k = rnd.step(50, 150, 5), d = rnd.pick([-20, -15, -10, -5, 0, 0, 5, 10, 15, 20]), s = k + d;
          var ans = d > 0 ? 0 : (d === 0 ? 1 : 2);
          var why;
          if (ans === 0) why = 'Akcie je nad strikem, takže call je v penězích s vnitřní hodnotou <span class="nowrap">max(' + K.fmt.short(s) + ' − ' + K.fmt.short(k) + '; 0)</span> = ' + K.fmt.short(d) + ' $.';
          else if (ans === 1) why = 'Akcie stojí přesně na striku, takže call je na penězích a jeho vnitřní hodnota je nulová.';
          else why = 'Akcie je pod strikem, takže call je mimo peníze a jeho vnitřní hodnota je nulová (záporná být nemůže).';
          return { type: 'single',
            q: 'Akcie XYZ stojí ' + K.fmt.short(s) + ' $. Jak označíš call se strikem ' + K.fmt.short(k) + ' $?',
            options: ['V penězích (ITM)', 'Na penězích (ATM)', 'Mimo peníze (OTM)'],
            answer: ans,
            explain: why + ' U callu platí: akcie nad strikem = v penězích, pod strikem = mimo peníze.' };
        } },
        { id: 'q4', type: 'gen', gen: function (rnd, K) {
          var s0 = rnd.pick([50, 100, 200]);
          var k = K.round(s0 * (1 + rnd.pick([0, 0.05, 0.1])), 2);
          var p = s0 === 200 ? rnd.step(1, 8, 0.1) : (s0 === 100 ? rnd.step(0.5, 5, 0.05) : rnd.step(0.25, 3, 0.05));
          var be = K.round(k + p, 2), pct = K.round((be - s0) / s0 * 100, 2);
          return { type: 'num',
            q: 'Akcie XYZ stojí ' + K.fmt.short(s0) + ' $. Koupíš call se strikem ' + K.fmt.short(k) + ' $ za ' + K.fmt.money(p) + '. O kolik procent musí akcie do expirace vyrůst, aby byl obchod na nule? (v %, na 2 desetinná místa)',
            answer: pct, tol: 0.01, unit: '%',
            explain: 'Bod zvratu = ' + K.fmt.short(k) + ' + ' + K.fmt.num(p) + ' = ' + K.fmt.money(be) + '. Potřebný růst = (' + K.fmt.num(be) + ' − ' + K.fmt.short(s0) + ') / ' + K.fmt.short(s0) + ' × 100 = ' + K.fmt.num(pct) + ' %. Nestačí dorůst ke striku, akcie musí pokrýt i prémii.' };
        } },
        { id: 'q5', type: 'gen', gen: function (rnd, K) {
          var k = rnd.step(50, 150, 5), p = rnd.pick([1, 2, 2.5, 4, 5]);
          var s = k + rnd.step(-5, 20, 1);
          var val = Math.max(s - k, 0), ret = K.round((val - p) / p * 100, 2);
          return { type: 'num',
            q: 'Koupil jsi call se strikem ' + K.fmt.short(k) + ' $ za ' + K.fmt.money(p) + '. Při expiraci stojí akcie ' + K.fmt.short(s) + ' $. Jaký je tvůj výnos v procentech ze zaplacené prémie? (v %; ztrátu zadej se znaménkem minus)',
            answer: ret, tol: 0.01, unit: '%',
            explain: 'Hodnota callu = <span class="nowrap">max(' + K.fmt.short(s) + ' − ' + K.fmt.short(k) + '; 0)</span> = ' + K.fmt.money(val) + '. Výnos = (' + K.fmt.num(val) + ' − ' + K.fmt.num(p) + ') / ' + K.fmt.num(p) + ' × 100 = ' + K.fmt.signed(ret, 0) + ' %.' +
              (val === 0 ? ' Call propadl, takže přicházíš o celou prémii – to je druhá strana páky.' : '') };
        } },
        { id: 'q6', type: 'gen', gen: function (rnd, K) {
          var k = rnd.step(50, 150, 5), itm = rnd.step(2, 12, 1), days = rnd.pick([10, 15, 20, 30, 45]), iv = rnd.pick([0.25, 0.3, 0.35, 0.4]);
          var s = k + itm;
          var price = K.round(K.bs.priceDays('call', s, k, days, iv, 0.04), 2);
          var extra = K.round((price - itm) * 100, 2);
          return { type: 'num',
            q: 'Akcie stojí ' + K.fmt.short(s) + ' $. Tvůj call se strikem ' + K.fmt.short(k) + ' $ má do expirace ' + days + ' dní a na trhu se prodává za ' + K.fmt.money(price) + '. O kolik víc dostaneš, když call prodáš, než když ho uplatníš a akcie hned prodáš? (v $ za kontrakt)',
            answer: extra, tol: 0.01, unit: '$',
            explain: 'Uplatnění vynese jen vnitřní hodnotu: (' + K.fmt.short(s) + ' − ' + K.fmt.short(k) + ') × 100 = ' + K.fmt.money(itm * 100, 0) + '. Prodej vynese ' + K.fmt.num(price) + ' × 100 = ' + K.fmt.money(price * 100, 0) + '. Rozdíl ' + K.fmt.money(extra, 0) + ' je časová hodnota, o kterou bys uplatněním přišel.' };
        } },
        { id: 'q7', type: 'single', q: 'Koupíš 3 kontrakty callu XYZ za 1,50 $. Kolik můžeš nejvýš ztratit?',
          options: ['450 $', '150 $', '4,50 $', 'Neomezeně mnoho'],
          answer: 0,
          explain: 'Maximální ztráta koupeného callu je zaplacená prémie: 1,50 × 100 × 3 = 450 $. Neomezenou ztrátu má prodávající nekrytého callu, ne kupující.' },
        { id: 'q8', type: 'single', q: 'Proč se call před expirací obvykle vyplatí spíš prodat než uplatnit?',
          options: ['Prodej vynese i časovou hodnotu, uplatnění jen vnitřní', 'Americký call před expirací uplatnit nelze', 'Při prodeji se ti vrátí i zaplacená prémie', 'Po uplatnění musíš akcie držet až do expirace'],
          answer: 0,
          explain: 'Cena callu před expirací = vnitřní + časová hodnota. Prodejem inkasuješ obojí, uplatnění ti dá jen vnitřní hodnotu a časovou zahodí. Americký call uplatnit kdykoli jde, jen se to obvykle nevyplatí.' },
        { id: 'q9', type: 'single', q: 'Co obvykle platí pro vzdálený OTM call ve srovnání s ATM callem se stejnou expirací?',
          options: ['Je levnější, ale má menší šanci skončit v zisku', 'Je dražší, protože má větší potenciál zisku', 'Je levnější a má i větší šanci skončit v zisku', 'Stojí stejně, liší se jen bodem zvratu'],
          answer: 0,
          explain: 'OTM call je levný, protože akcie musí urazit dlouhou cestu, než se dostane nad jeho bod zvratu. Při velkém růstu vydělá nejvíc procent, ale většinou propadne – jako loterijní los.' },
        { id: 'q10', type: 'single', q: 'Jak se liší call se 60 dny do expirace od jinak stejného callu s 30 dny?',
          options: ['Je dražší, ale dává akcii víc času na růst', 'Je levnější, protože riziko se rozloží do delší doby', 'Stojí přesně dvakrát tolik, protože má dvojnásobný čas', 'Stojí stejně, protože cenu určuje jen strike'],
          answer: 0,
          explain: 'Víc času = větší šance na příznivý pohyb, a proto vyšší cena. Cena ale s časem neroste úměrně: call 105 za 30 dní stál v lekci 2,00 $, za 60 dní ' + f.money(C105_60) + ' – ne 4,00 $.' },
        { id: 'q11', type: 'single', q: 'XYZ stoupla ze 100 na 104 $ a tvůj call 105 koupený za 2,00 $ právě expiruje. Jak jsi dopadl?',
          options: ['Ztráta 200 $ – call propadl bezcenný', 'Zisk 400 $ – akcie vzrostla o 4 $', 'Zisk 200 $ – růst 4 $ minus prémie 2 $', 'Ztráta 100 $ – call má hodnotu 1 $'],
          answer: 0,
          explain: 'Akcie skončila pod strikem 105 $, takže call je mimo peníze a propadne bezcenný – ztrácíš celou prémii 200 $. Se směrem jsi měl pravdu, ale pohyb nebyl dost velký.' },
        { id: 'q12', type: 'tf', q: 'Aby byl koupený call při expiraci v zisku, stačí, když akcie skončí nad strikem.',
          answer: false,
          explain: 'Nestačí – akcie musí skončit nad bodem zvratu (strike + prémie). Mezi strikem a bodem zvratu má call sice hodnotu, ale nevrátí celou zaplacenou prémii.' },
        { id: 'q13', type: 'tf', q: 'Koupený call nemůže ztratit víc než zaplacenou prémii, ani kdyby akcie spadla na nulu.',
          answer: true,
          explain: 'Pod strikem call jen propadne, takže ztráta se zastaví na zaplacené prémii. Kdo místo callu drží akcie, může při pádu na nulu přijít o celou investici.' },
        { id: 'q14', type: 'multi', q: 'Vyber všechna pravdivá tvrzení o koupeném callu drženém do expirace.',
          options: ['Bod zvratu je strike plus prémie', 'Zisk směrem nahoru není omezený', 'Pod strikem je ztráta vždy celá prémie', 'Při ceně akcie rovné striku je pozice na nule', 'Ztráta roste s každým dolarem poklesu akcie'],
          answers: [0, 1, 2],
          explain: 'Pod strikem call propadne, takže ztráta je vždy právě prémie a dál neroste. Při ceně rovné striku má call nulovou hodnotu a ty jsi ve ztrátě celé prémie; na nule jsi až v bodě zvratu.' }
      ]
    }
  });
})();
