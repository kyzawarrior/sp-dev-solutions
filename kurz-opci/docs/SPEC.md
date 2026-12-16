# Kurz opcí — technical specification (contract for every contributor)

Read this whole file before writing code or content. It is the contract between the
**engine** (app shell), the **widgets** (interactive tools) and the **content** (lessons + quizzes).
Course outline per module: `docs/CURRICULUM.md`.

## 0. What we are building

A mobile-first web app, in **Czech**, that teaches options trading through a simple course:
10 modules (each 15–30 min: lesson steps with interactive widgets and inline self-checks),
each ending with a **5-question mini-test** drawn from a pool (pass = 4/5). Progress is remembered.
Extras: final exam (20 questions), practice of wrongly answered questions, glossary, a "lab" with
all tools as a sandbox, settings (text size, unlock all, export/import/reset progress).

It must run in three ways, with the same files:
1. **Static hosting** (GitHub Pages, any web server, `python3 -m http.server`) → PWA, offline via service worker, "Add to Home Screen".
2. **claude.ai artifact** published from these files: sandboxed iframe — no service worker, no `alert/confirm/prompt`,
   no downloads, no `window.open`; localStorage may be missing or throw; hash routing limited to plain `#name`.
   Progress additionally syncs to the artifact `db` (per-user private document) — see §7.
3. **Single inlined file** `offline/kurz-opci.html` (built by `tools/build-single.mjs`) opened directly from disk (`file://`).

## 1. Hard constraints (all code)

- **Classic scripts only**: every JS file is an IIFE `(function () { 'use strict'; … })();` that reads/extends
  `window.Kurz`. NO ES modules, NO import/export, NO bundler, NO npm runtime deps, NO CDN scripts, NO fetch of app data.
  ES2017 syntax is fine (let/const, arrows, template strings, classes, async/await). Targets: iOS Safari 16+, Chrome Android 110+.
- Must work from `file://` (that is why content is JS, not JSON).
- Never call `alert/confirm/prompt/window.open/print`. Build in-page dialogs. Copy with `navigator.clipboard.writeText`
  inside a click handler, wrapped in try/catch, with a fallback (select the text in a visible textarea).
- **Hash routes are plain names** matching `^[a-z0-9-]+$` (no `#/`, no `=`, no `?`). Never use reserved names
  `settings, sidebar, customize, upgrade, downloads, comment-*`.
- Works at **360 px** width with no horizontal page scroll (also check 768 px and 1280 px). Touch targets ≥ 44 px.
  Inputs font-size ≥ 16 px. Visible focus. `prefers-reduced-motion` disables animation.
- Colours only via the CSS variables in `css/base.css` (light & dark via `light-dark()`; the host may set
  `data-theme="dark|light"` on `<html>` — all three states must read well). No theme switch UI.
- **No emoji** anywhere (UI or content). No external images. Icons = small inline SVG (stroke = currentColor).
- One failing widget must not break the page: the engine wraps every widget mount in try/catch and shows a small error box.
  All storage access is wrapped in try/catch.
- Content HTML is trusted (authored in this repo) and may be set with innerHTML. Anything user-entered or loaded
  (imported progress, numeric answers, db data) is NEVER inserted as HTML — use textContent.
- Font: Figtree from Google Fonts (`<link>` in index.html) with system fallback (`var(--font)`); the app must look fine offline without it.

## 2. Files and ownership

```
kurz-opci/
  index.html                  engine
  manifest.webmanifest        engine
  sw.js                       engine   (service worker; registered only when allowed)
  icons/                      engine   (icon.svg, icon-192.png, icon-512.png, apple-touch-icon.png)
  css/base.css                SHARED (exists) — tokens + primitives (.btn, .chip, .seg, .field, .card, .stat, tables, .term …)
  css/app.css                 engine
  css/widgets.css             widgets  (all classes prefixed .w-)
  js/core/base.js             SHARED (exists) — namespace, registry, K.fmt, K.h, K.svg, K.esc, K.rng, K.today, events
  js/shared/bs.js             SHARED (exists) — K.bs Black–Scholes + greeks
  js/shared/pnl.js            SHARED (exists) — K.payoff position P/L, analysis, bsLeg, describe
  js/shared/chart.js          widgets  — K.chart (SVG line charts)
  js/shared/controls.js       widgets  — K.ctl (slider, segmented, stepper, stat helpers)
  js/widgets/<name>.js        widgets  — one file per widget (see §5)
  js/content/glossary.js      content  — K.addTerms([...])
  js/content/m01-zaklady.js … m10-praxe.js   content — K.addModule({...})
  js/core/storage.js          engine   — progress model, merge, localStorage
  js/core/sync.js             engine   — claude.ai artifact db sync (§7)
  js/core/quiz.js             engine   — quiz building/grading
  js/core/blocks.js           engine   — renders lesson blocks (§4.3)
  js/core/views.js            engine   — screens (may be split into several files views-*.js)
  js/core/app.js              engine   — router, boot
  tools/                      SHARED + engine (build-single.mjs), validate-content.mjs (exists), test-shared.mjs (exists)
  tests/                      engine + widgets test pages/scripts
  offline/kurz-opci.html      generated by tools/build-single.mjs
```

**Script order in index.html** (engine owns the file, but must keep exactly this order):

```
js/core/base.js
js/shared/bs.js
js/shared/pnl.js
js/shared/chart.js
js/shared/controls.js
js/widgets/anatomy.js  expiry.js  payoff.js  pricelab.js  scenario.js  expmove.js  income.js  chain.js  sizing.js
js/content/glossary.js
js/content/m01-zaklady.js  m02-call.js  m03-put.js  m04-cena.js  m05-recka.js
js/content/m06-volatilita.js  m07-prodej.js  m08-spready.js  m09-strategie.js  m10-praxe.js
js/core/storage.js  js/core/sync.js  js/core/quiz.js  js/core/blocks.js  js/core/views*.js  js/core/app.js
```

CSS order: `css/base.css`, `css/app.css`, `css/widgets.css`.

## 3. Shared API (exists — do not modify base.js / bs.js / pnl.js / base.css without the lead's OK)

`window.Kurz` (`K`):

| API | Meaning |
|---|---|
| `K.addModule(m)` / `K.modules` / `K.getModule(id)` | module registry (sorted by `order`) |
| `K.addTerms(list)` / `K.terms[id]` | glossary |
| `K.registerWidget(name, {mount(el, config, ctx)})` / `K.widgetTypes` | widget registry |
| `K.parts` / `K.getPart('A')` | `[{id:'A',title:'Základy',color:'var(--partA)'}, B 'Cena opce', C 'Strategie a praxe']` |
| `K.fmt.num(x,d=2)` | `"1 234,50"` (NBSP thousands, decimal comma, U+2212 minus) |
| `K.fmt.short(x,d=2)` | no trailing zeros: `4,5`, `100` |
| `K.fmt.money(x,d=2)` | `"450,00 $"` |
| `K.fmt.signedMoney(x)` / `K.fmt.signed(x)` | `"+520,00 $"`, `"−120,00 $"` |
| `K.fmt.pct(frac,d=1)` | `0.125 → "12,5 %"` |
| `K.fmt.date('2027-06-18')` | `"18. 6. 2027"` |
| `K.fmt.parseNum(str)` | user input → number (accepts `1 234,5 $`, `105.50`, `−3`), else NaN |
| `K.round(x,d)` | rounding |
| `K.today()` / `K.daysBetween(a,b)` | local `YYYY-MM-DD` |
| `K.h(tag, props, ...children)` | DOM builder; props: `class, text, html (trusted only), on:{click}, style:{}, dataset:{}`, attrs |
| `K.svg(tag, props, ...children)` | same for SVG |
| `K.esc(str)` | HTML-escape |
| `K.uid(prefix)` | unique id |
| `K.rng(seed)` → `rnd()` in [0,1) + `rnd.int(lo,hi)`, `rnd.pick(arr)`, `rnd.step(lo,hi,step)`, `rnd.float(lo,hi,d)`, `rnd.shuffle(arr)` | seeded RNG |
| `K.hash(str)` | 32-bit hash |
| `K.on(evt, fn)` / `K.off` / `K.emit(evt, data)` | event bus |

`K.bs` (all prices **per share**; T in years = days/365; sigma, r as fractions):
`price({type,S,K,T,r,sigma,q})`, `greeks(...)` → `{price, delta, gamma, theta (per calendar day), vega (per 1 vol point), rho (per 1 % point), d1, d2}`,
`intrinsic(type,S,K)`, `impliedVol(o, marketPrice)`, `probITM(o)`, `expectedMove(S, iv, days)` = S·IV·√(days/365),
`priceDays(type,S,K,days,iv,r)`, `greeksDays(...)`, `normCdf`, `normPdf`.

`K.payoff` (P/L in **$ for the whole position**, contract multiplier 100):
- Leg: `{kind:'call'|'put', side:'long'|'short', strike, premium (per share), qty (contracts, default 1), days?, iv?}`
  or `{kind:'stock', side:'long'|'short', price, qty (shares, default 100)}`.
- `pnl(legs, S, {iv, r, days, daysElapsed})`, `pnlAtExpiry(legs, S, opts)` (at the FIRST expiry; later legs valued by BS),
  `legPnl`, `legValue`, `analyze(legs, opts)` → `{maxProfit, maxLoss (±Infinity = unlimited), unlimitedProfit, unlimitedLoss,
  breakevens[], netPremium (+credit/−debit, options only), netType:'credit'|'debit'|'zero', slope, horizon, multiExpiry}`,
  `bsLeg(kind, side, strike, {S, iv, days, r, qty, legDays})` → leg with BS premium rounded to 0.01,
  `describe(leg)` → Czech label ("Koupený call 105 za 2,10 $"), `horizonDays`, `isMultiExpiry`, `slopeInf`, `MULT`.

Run `node tools/test-shared.mjs` to check the shared math.

## 4. Content schema

### 4.1 Module file `js/content/mNN-<id>.js`

```js
(function () {
  'use strict';
  var K = window.Kurz;
  K.addModule({
    id: 'call',               // ^[a-z]+$ ; fixed ids: zaklady call put cena recka volatilita prodej spready strategie praxe
    order: 2,                 // 1..10
    part: 'A',                // A = Základy (1–3), B = Cena opce (4–6), C = Strategie a praxe (7–10)
    title: 'Kupní opce (call)',
    subtitle: 'Jak vydělat na růstu s omezeným rizikem',   // one line
    minutes: 20,              // honest estimate, 15–30
    intro: '<p>…</p>',        // optional, 1–3 sentences shown on the module page
    goals: ['…', '…', '…'],   // 3–6 "Co se naučíš" bullets (html allowed, short)
    steps: [                  // 6–9 steps; the engine appends an automatic summary step (from `summary`)
      { title: 'Kdy koupit call', blocks: [ /* blocks, §4.3 */ ] }
    ],
    summary: ['…', '…'],      // 4–7 key takeaways (html allowed)
    terms: [],                // optional extra glossary terms {id, term, en, def}
    quiz: { pool: [ /* ≥ 12 questions, §4.4 */ ] }
  });
})();
```

### 4.2 HTML allowed inside content strings

Tags: `p strong em b i ul ol li br span sub sup code small h3 h4`. Attributes: only `class` and `data-term`.
Classes: `profit` (green), `loss` (red), `term` (glossary link — must have `data-term="<glossary id>"`), `nowrap`, `muted`, `hl` (highlight), `num`.
Glossary link: `<span class="term" data-term="strike">realizační cena</span>` → tapping opens the definition.
Use it at the first meaningful mention of a term in a module (not on every mention).

### 4.3 Block types (`steps[].blocks[]`)

| type | fields | rendering |
|---|---|---|
| `text` | `html` | paragraphs/lists |
| `callout` | `variant: 'tip'|'warn'|'example'|'info'|'key'`, `title?`, `html` | tinted box. tip = blue (Tip), warn = red (Pozor), example = neutral (Příklad), info = amber (Pro zajímavost), key = outlined (Zapamatuj si). Default titles in parentheses are used when `title` is missing. |
| `keyterms` | `items: [{term, def}]` | definition list |
| `table` | `head: []`, `rows: [[]]`, `caption?`, `note?`, `stack?: bool`, `num?: [colIdx]` | table in `.scroll`; `stack:true` → stacked cards on phones (use for > 4 columns); `num` columns right-aligned tabular |
| `check` | `question: {type:'single'|'tf'|'num'|'multi', …}` (same shape as quiz questions, no `gen`, no `id` needed) | inline self-check card ("Ověř si"): answer → immediate feedback + explanation; not graded, but recorded |
| `reveal` | `label`, `html` | collapsible ("Ukaž výpočet") |
| `steps` | `items: [html]` | numbered procedure |
| `compare` | `items: [{title, html}]` (2–3) | side-by-side columns, stacked on phones |
| `formula` | `html`, `note?` | highlighted formula box (write formulas in words + symbols, e.g. `Zisk = max(S − K; 0) − prémie`) |
| `widget` | `name`, `config`, `caption?` | interactive widget (§5) |

### 4.4 Quiz questions (`quiz.pool[]`)

Every question has a unique `id` (`^[a-z0-9-]+$`, e.g. `q1`…`q14`) and an `explain` (1–3 sentences: why the right answer is right; mention the typical mistake).

```js
{ id:'q1', type:'single', q:'…', options:['…','…','…','…'], answer: 2, explain:'…' }   // options are shuffled by the engine
{ id:'q2', type:'multi',  q:'Vyber všechny správné…', options:[…4–6…], answers:[0,2], explain:'…' }  // all-or-nothing
{ id:'q3', type:'tf',     q:'…', answer: true, explain:'…' }
{ id:'q4', type:'num',    q:'… (v $ za akcii)', answer: 104.5, tol: 0.01, unit: '$', explain:'…' }
{ id:'q5', type:'gen', gen: function (rnd, K) {        // parametric: new numbers every attempt
    var S = rnd.step(40, 160, 5), prem = rnd.step(1, 6, 0.1);
    var be = K.round(S + prem, 2);
    return { type:'num', q:'Koupíš call se strike ' + K.fmt.short(S) + ' $ za ' + K.fmt.money(prem) + '. Kde je bod zvratu při expiraci? (v $ za akcii)',
             answer: be, tol: 0.01, unit: '$',
             explain: 'Bod zvratu = strike + prémie = ' + K.fmt.short(S) + ' + ' + K.fmt.num(prem) + ' = ' + K.fmt.num(be) + ' $.' };
} }
```

Rules: pool ≥ 12 questions; ≥ 3 computational (`gen` or `num`), of which ≥ 2 `gen`; ≤ 3 `tf`; ≤ 2 `multi`; the rest `single`
with 4 options (3–5 allowed) of similar length and plausibility. No "všechny/žádná z uvedených" (options are shuffled).
Only ask what the module (or earlier modules) taught. `gen` must be pure (only `rnd` and `K` helpers), always return a valid
concrete question, never NaN/Infinity, and must produce nice numbers (use `rnd.step`). Numeric answers: say the unit and
rounding in the question text ("v $ za kontrakt", "zaokrouhli na 2 desetinná místa"); set `tol` accordingly
(0.01 for exact cents, bigger for rounding of BS results). Users may type `105,5`, `105.50` or `105,50 $` — all accepted.

### 4.5 Glossary `js/content/glossary.js`

```js
K.addTerms([{ id:'strike', term:'Realizační cena (strike)', en:'strike price', def:'<p>…</p>', module:'zaklady' }, …]);
```
Required ids (link targets used by content): see `EXPECTED_TERMS` in `tools/validate-content.mjs`. `def` 1–3 sentences, may contain allowed HTML.

### 4.6 Validation

`node tools/validate-content.mjs` (or with file names) must report **0 errors**; fix warnings unless there is a good reason.
It checks schema, HTML whitelist, glossary links, widget names/config keys, quiz pools, runs every `gen` with 300 seeds,
and estimates module length.

## 5. Widgets (name → config). All keys optional unless marked; sensible defaults required.

Registration: `K.registerWidget('payoff', { mount: function (el, config, ctx) { …; return { destroy: function () {} }; } })`.
`ctx = { id, done(), moduleId, compact }` — call `ctx.done()` once after the first meaningful user interaction
(slider moved, chip tapped, task answered) — it marks the widget as "vyzkoušeno" in progress.
Widgets render into `el` (the engine gives an empty `<div class="widget">` inside a card) and must:
size to their container (ResizeObserver for charts), work at 300 px inner width, use 44 px controls, Czech labels,
`K.fmt` for every number, be keyboard accessible, never throw on odd configs, and never use `id` attributes that
could collide (use `K.uid`). Several instances of the same widget can be on one page.

Common conventions: underlying is the fictional stock **XYZ**; money values per share unless stated "za kontrakt";
P/L shown per position (×100 per contract) with `K.fmt.signedMoney`; profit in `var(--profit)`, loss in `var(--loss)`.

1. **`anatomy`** — `{symbol:'XYZ', expiry:'2027-06-18', strike:100, type:'call'|'put', premium:4.5, multiplier:100}`
   A ticket "XYZ · 18. 6. 2027 · 100 · C · 4,50" of tappable chips (podkladové aktivum, expirace, strike, typ, prémie);
   tapping one explains it below (expiry shows days remaining from today). Shows contract cost = premium × 100.
   Toggles: Call/Put and Kupující/Prodávající (rights vs. obligations in one sentence each).

2. **`expiry`** — `{type:'call', side:'long', strike:100, premium:4.5, price:110, min, max, step:0.5, qty:1, lock:['type','side','strike','premium'], showChart:true}`
   "What happens at expiration" simulator: slider for the stock price at expiry; shows status (V penězích / Na penězích / Mimo peníze),
   whether the option is exercised (and a one-sentence Czech explanation of what happens), intrinsic value,
   P/L per share and per position, break-even; small payoff chart with the current point. `lock` hides those controls.
   Default range min/max = strike ± 40 %.

3. **`payoff`** — multi-leg payoff diagram
   `{legs:[…], presets:[{name, legs}], editable:false|true|['strike','premium','qty','side'], addRemove:false, showT0:false,
     iv:0.30, r:0.04, days:30, spot:100, range:[60,140], compareStock:false|{shares:100, price:100}, showStats:true,
     showTable:false|[80,90,100,110,120], title}`
   Chart of P/L at (first) expiry: profit area green, loss area red, zero line, break-even markers, spot marker, touch/drag crosshair
   showing "Cena XYZ 104,50 $ → P/L +120,00 $". `showT0` adds a dashed "dnes" curve (BS with iv/r/days). `compareStock` overlays
   the P/L of owning the shares. Stats (K.payoff.analyze): max zisk, max ztráta ("neomezený/á" for infinity), bod(y) zvratu,
   zaplaceno/přijato (net premium). Presets render as chips (selecting one replaces legs). Editing: per-leg rows with steppers.
   Leg list uses `K.payoff.describe`. If `legs` is empty, the first preset is used.

4. **`pricelab`** — Black–Scholes laboratory
   `{type:'call', S:100, K:100, days:30, iv:0.30, r:0.04, controls:['type','S','K','days','iv'], show:{split:true, greeks:false|['delta','gamma','theta','vega','rho'], chart:'price'|'time'|'iv'|'none'}, ranges:{S:[50,150], K:[50,150], days:[0,365], iv:[0.05,1.5], r:[0,0.1]}}`
   Sliders for the listed controls; outputs: price per share + per contract, split bar intrinsic vs. time value,
   greeks with one plain-Czech sentence each ("Delta 0,54: když XYZ stoupne o 1 $, opce zdraží zhruba o 0,54 $").
   chart 'price' = option value today vs. S (plus expiry hockey stick), 'time' = value vs. days remaining (decay curve, marker at current days),
   'iv' = value vs. IV.

5. **`scenario`** — "What if?" for a position
   `{legs:[{kind, side, strike, qty, days?}], S:100, days:30, iv:0.30, r:0.04, presets:[{name, dS:0.03, dDays:1, dIV:-0.25}], showBreakdown:true}`
   Premiums are computed by BS at the start. Sliders: price change ΔS (−20 % … +20 %), days passed (0 … days), IV change (−50 … +50 vol points).
   Outputs: position value before/after, P/L, and (showBreakdown) estimate by greeks: delta, gamma, theta, vega contributions vs. exact
   BS repricing ("zbytek" = difference). Presets set the sliders (e.g. "Výsledky hospodaření: IV crush").
   `dS` is a fraction of S, `dDays` days, `dIV` absolute change of IV (−0.25 = −25 bodů).

6. **`expmove`** — expected move `{S:100, iv:0.30, days:30, controls:['S','iv','days']}`
   1σ move = S·IV·√(days/365); shows ±move in $ and %, 68 % range (±1σ), 95 % range (±2σ), rough daily move IV/√252
   ("pravidlo šestnácti" ≈ IV/16), bell-curve chart with shaded 1σ/2σ bands.

7. **`income`** — covered call / cash-secured put calculator
   `{mode:'cc'|'csp', allowSwitch:true, S:50, K:52.5, premium:1.2, days:30, qty:1, costBasis:50}`
   cc: premium income (premium×100×qty), return = premium/S, annualised (×365/days, simple), max profit if called away
   ((K − costBasis + premium)×100×qty), downside break-even (costBasis − premium), upside cap at K.
   csp: collateral K×100×qty, income, return on collateral premium/K, annualised, effective purchase price K − premium,
   break-even K − premium, max loss (K − premium)×100×qty.

8. **`chain`** — simulated option chain
   `{symbol:'XYZ', S:100, days:30, iv:0.30, r:0.04, skew:0.15, strikeStep:5, count:9, seed:7, tasks:[{text, side:'call'|'put', pick:'atm'|'delta'|'maxOI'|'widestSpread'|'strike'|'firstITM'|'firstOTM', value?}]}`
   Deterministic chain (seeded): BS theoretical price with skewed IV (iv + skew·(S−K)/S, floored), bid/ask around it
   (wider spreads for far strikes and cheap options; tick 0.01 under 3 $, 0.05 above), delta, volume, open interest (higher near ATM).
   Phone layout: Calls/Puts toggle; columns Strike · Bid · Ask · Delta · OI; ITM rows shaded; a spot divider row "XYZ 100,00 $".
   Tap a row → detail: mid, spread ($ and %), intrinsic, time value, IV, volume, break-even if bought at ask.
   Tasks shown one at a time: the user taps a row → correct/incorrect with explanation → next. `pick`:
   atm = strike nearest S; delta = |delta| nearest |value|; maxOI = highest open interest; widestSpread = highest spread % of mid;
   strike = given strike (`value`); firstITM / firstOTM = nearest-to-spot ITM / OTM strike.

9. **`sizing`** — position sizing `{account:10000, riskPct:2, maxLoss:250, controls:['account','riskPct','maxLoss']}`
   Max risk per trade = account × riskPct %; max contracts = floor(risk / maxLoss) (warn when 0);
   table "losing trades in a row to lose half the account" for 1/2/5/10/20 % (n = ceil(ln 0.5 / ln(1 − r))), user's row highlighted.

## 6. Engine — screens, routes, behaviour

Routes (`location.hash`, plain names; unknown → home):

| hash | screen |
|---|---|
| `` / `#prehled` | Home: title, status line, **metro map** of the course, Continue button, links |
| `#lekce-<id>` | Module page: part, title, minutes, intro, goals, list of steps (seen ✓), widgets tried n/m, mini-test card |
| `#lekce-<id>-<n>` | Lesson step n (1-based; n = steps.length + 1 is the auto summary step) |
| `#test-<id>` | Mini-test of a module (intro → 5 questions → results) |
| `#zaverecny-test` | Final exam: 2 random questions from each module (20), pass ≥ 16 |
| `#procvicovani` | Practice: up to 10 questions from the "wrong" list (or a random mix of passed modules if empty) |
| `#laborator` | Lab: tabs with all widgets in full sandbox configs |
| `#slovnik` | Glossary with search (Czech collation), each term links to its module |
| `#nastaveni` | Settings: text size S/M/L, unlock all modules, export/import progress (copy/paste JSON), reset (in-page confirm), sync status, disclaimer, version |

Home "picture" = the course drawn as a **metro line** (vertical on phones, 45° bends between parts): stations = modules
(filled = passed, ring = available, grey + lock = locked), the current station bigger with label "Jsi tady",
line segments coloured by part (A blue, B amber, C red), the terminus = "Závěrečný test". Tap a station → module page.
Below: big "Pokračovat" button (last position or next unseen step), small stats (lekce hotovo x/10, průměrné skóre, série dní),
links: Laboratoř, Slovník, Procvičování (badge = count of wrong questions), Nastavení. Footer: one-line disclaimer
("Vzdělávací kurz, ne investiční doporučení.") + sync status.

Unlocking: module 1 always unlocked; module n unlocked when module n−1's mini-test is passed, or `prefs.unlockAll`.
Mini-test available after all steps of the module (incl. summary step) were seen, or if already passed, or `unlockAll`.
Final exam available after all modules passed (or `unlockAll`).

Lesson step screen: sticky top bar (back to module, module title, "Krok n z N", segmented progress in part colour);
step title (h2) + blocks in a max-680 px column; sticky bottom bar "Zpět" / "Další" (last step: "Spustit mini-test");
←/→ keys navigate. Steps are marked seen when shown. Scroll to top on route change. Glossary terms (`.term`) open a
bottom sheet with the definition and a link to `#slovnik`.

Quiz: one question per screen, "Otázka 2 z 5" + progress dots; options = full-width buttons; `num` = input with
`inputmode="decimal"` and unit; "Zkontrolovat" → feedback (correct/incorrect, correct answer, explanation, aria-live) → "Další otázka".
Results: big score "4 / 5", passed / not passed (pass = 4), per-question review, buttons "Zkusit znovu" (new random draw),
"Další lekce" / "Zpět na mapu". Draw: 5 questions from the pool via seeded RNG (seed = time of attempt), at least one
computational question when available, options shuffled (answer indices remapped). Wrong answers are recorded in `wrong`
(key `<moduleId>:<questionId>`); a later correct answer clears it.

Hot reload (artifact host): register `window.claude?.hot?.snapshot(() => ({route, quiz}))` (plain JSON) and boot with
`window.claude?.hot?.ready ? window.claude.hot.ready(start) : start(window.claude?.hot?.data ?? {})`.

Service worker: register `sw.js` only if `'serviceWorker' in navigator`, `location.protocol === 'https:'` or localhost,
and not inside an iframe; catch and ignore failures. Cache-first for app files, versioned cache name.

## 7. Progress model and sync

localStorage key `kurzOpci.v1` (try/catch; fall back to memory). Shape (keep it small, JSON-safe):

```js
{
  v: 1, epoch: 0, updated: 1765900000000,          // epoch changes on reset (newer epoch wins wholesale)
  mods: { call: { seen: [1,2,3], tried: ['2-1'], checks: { '2-3': 1 }, started: ms, lastStep: 3,
                  quiz: { n: 2, best: 4, last: 4, passedAt: ms|null, hist: [{ t: ms, s: 4, of: 5 }] } } },
  final: { n, best, last, passedAt, hist },
  wrong: { 'call:q3': { t: ms, ok: ms } },          // wrong if t > (ok || 0)
  days: ['2026-12-16'],                             // local dates with activity (keep last 90)
  prefs: { unlockAll: false, size: 'm' },
  last: 'lekce-call-3'                              // last route for "Pokračovat"
}
```

`merge(a, b)` (deterministic, used for import and db sync): different `epoch` → take the higher wholesale; else union of
`seen`/`tried`/`days`, `checks` merged, `quiz.n = max`, `best = max`, `passedAt = min non-null`, `hist` = union by `t`
(keep last 10), `last`/`lastStep` from the newer, `wrong[k] = {t: max, ok: max}`, `prefs`/`last` from the newer `updated`.

**Artifact db sync** (`js/core/sync.js`): only when `window.claude && claude.use` exist.
`const db = await claude.use('db'); const user = await claude.use('user');` (either may be `null` → stay local-only).
`const id = await user.id()`; doc `db.doc('data/users/' + id + '/progress')` holds `{ v: 1, updated: ms, json: '<JSON string of progress>' }`
(stored as a string to avoid nested-array/key restrictions). Subscribe once with `onSnapshot`; ignore snapshots with
`metadata.fromCache && !exists`; on a real snapshot merge remote into local and re-render if changed; write only after a real
(non-cache) remote answer has been seen, only when the merged progress differs from what is stored, debounced (1.5 s),
one write at a time; never write on load if the local progress is empty. 10 s timeout on the first answer → stay local,
keep trying silently. Show status in settings/footer: "Uloženo v tomto zařízení" / "Synchronizováno s účtem Claude".

## 8. Czech language and number conventions (content AND UI)

- Informal "ty" (tykání), friendly, concrete, short paragraphs (2–4 sentences). No emoji. No investment advice; neutral tone,
  warnings where risk is real.
- Typography: quotes „…“, en dash – with spaces, ellipsis …, non-breaking space after one-letter prepositions is optional.
- Numbers: decimal comma `4,50`; thousands with space `10 000`; money `4,50 $` (symbol after the number, with space);
  percent `12,5 %`. In widgets use `K.fmt`. In prose write the numbers yourself in this format.
- Always say whether a price is **za akcii** or **za kontrakt** (1 contract = 100 shares).
- First mention of an English term: Czech term + English in parentheses, e.g. „realizační cena (strike)“.
- Fictional underlying **XYZ** (default price 100 $) for examples; real names only for real institutions (CBOE, OCC, VIX, S&P 500).
- Conventions: T = days/365, theta per calendar day, vega per 1 vol point, rate r = 4 % unless stated, US equity options
  are American-style and settle physically (100 shares); index options (SPX) are European-style and cash-settled.

Terminology (use consistently):
opce · kupní opce (call) · prodejní opce (put) · podkladové aktivum · realizační cena (strike) · datum expirace (expirace) ·
prémie · kontrakt (100 akcií) · kupující / držitel (long) · prodávající / vypisovatel (short) · uplatnění (exercise) ·
přidělení (assignment) · v penězích (ITM) · na penězích (ATM) · mimo peníze (OTM) · vnitřní hodnota · časová hodnota ·
bod zvratu (break-even) · výplatní diagram · páka · zajištění · implikovaná volatilita (IV) · historická volatilita (HV) ·
řecká písmena (delta, gama, théta, vega, rhó) · nákupní cena (bid) · prodejní cena (ask) · rozpětí bid–ask · střední cena (mid) ·
objem · otevřené pozice (open interest) · opční řetězec (option chain) · krytý call (covered call) ·
hotovostí krytý put (cash-secured put) · marže (margin) · vertikální spread · debetní / kreditní spread ·
straddle · strangle · iron condor · motýlek (butterfly) · kalendářní spread · rolování (roll).

## 9. Design system (css/base.css — exists)

Look: "metro map" — Figtree (800 titles, 400–700 text), white ground (night #0e1116), black ink, line colours blue #0a5cff (part A),
amber #ffb400 (part B), red #e6261f (part C); profit green, loss red. Flat colour fields, generous white space, large confident titles
(32–52 px, line-height 1.05), body 17 px. Leave out: emoji icons, tracked capitals, monospace eyebrows, "01/02/03" eyebrows,
accent bars on cards, purple gradients, slogans, theme switch. Cards = `var(--surface)` with radius 16 px (no borders/shadows).
Primitives: `.btn .btn-primary .btn-ghost .btn-block .btn-s .icon-btn .chips .chip[aria-pressed] .seg>button[aria-pressed]
.field input[type=range] .card .stats .stat>.k/.v table .stack .scroll .term .profit .loss .muted .hl .sr-only`.
Variables: `--bg --ink --muted --line --surface --surface-2 --link --on-ink --blue --red --amber --green --partA/B/C
--profit --loss --profit-fill --loss-fill --profit-tint --loss-tint --blue-tint --amber-tint --radius --radius-s --font --fs --gutter --measure`.
SVG takes `var()` in fill/stroke. Charts are drawn at their container's clientWidth (ResizeObserver) with labels in clear space.

## 10. Testing

- `node tools/test-shared.mjs` — shared math.
- `node tools/validate-content.mjs` — content.
- Playwright (preinstalled: `require('playwright')`, `chromium.launch()`): serve with `python3 -m http.server 8765` from `kurz-opci/`
  (or open via file://). Check at 360×740 and 1280×800: no console errors, no horizontal overflow
  (`document.documentElement.scrollWidth <= innerWidth`), every step of every module renders, every widget mounts,
  quizzes complete, progress survives reload. Screenshots go to the scratchpad, not the repo.
