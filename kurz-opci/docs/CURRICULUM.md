# Kurz opcí — curriculum (brief for content authors)

Audience: a Czech adult beginner who knows what a stock is but has never traded options. Goal: after the course they
understand how options work, how they are priced, the main strategies, and how to trade them carefully. Tone: friendly,
concrete, "ty". Every concept gets a worked numeric example. Each module = 6–9 steps of ~250–450 words + 1–3 widgets +
1–3 inline `check`s, then the automatic summary step and a 5-question mini-test from a pool of ≥ 12.
Target 15–30 minutes per module (reading ~170 words/min + ~2 min per widget).

Consistency rules across modules:
- Fictional stock **XYZ** at **100 $** is the default underlying. Default assumptions when prices come from the model:
  **IV 30 %, r 4 %**, 30/45/60 days. Modules 1–3 may use simple round illustrative premiums (e.g. call 100 for 4,50 $);
  from module 4 on, premiums in text must match `K.bs` with the stated inputs (so the widgets show the same numbers).
- Reference values (XYZ = 100 $, IV 30 %, r 4 %), price per share:

| days | strike | call | Δ call | put | Δ put |
|---|---|---|---|---|---|
| 30 | 90 | 10,70 | 0,90 | 0,40 | −0,10 |
| 30 | 95 | 6,65 | 0,75 | 1,33 | −0,25 |
| 30 | 100 | 3,59 | 0,53 | 3,26 | −0,47 |
| 30 | 105 | 1,66 | 0,31 | 6,32 | −0,69 |
| 30 | 110 | 0,66 | 0,15 | 10,29 | −0,85 |
| 45 | 100 | 4,44 | 0,54 | 3,95 | −0,46 |
| 60 | 100 | 5,17 | 0,55 | 4,51 | −0,45 |

  ATM call 100 time decay (IV 30 %): 90 d 6,41 · 60 d 5,17 · 45 d 4,44 · 30 d 3,59 · 21 d 2,98 · 14 d 2,42 · 7 d 1,70 · 3 d 1,10 · 1 d 0,63
  (theta per day: 30 d −0,062 · 7 d −0,124 · 1 d −0,32). ATM call 30 d by IV: 15 % 1,88 · 30 % 3,59 · 45 % 5,30 · 60 % 7,01.
  Expected move 30 d at IV 30 %: ±8,60 $. Compute anything else with `K.bs` / `K.payoff` in Node (`tools/load.mjs`).
- Each module ends with practical intuition, not just definitions. Mention risks honestly. No recommendations to buy/sell anything real.
- Do not repeat whole sections of earlier modules; refer back briefly ("jak víš z lekce o callu…").

---

## Part A — Základy (blue line)

### 1. `zaklady` — Co je opce (m01-zaklady.js), ~20 min
Goals: option = right, not obligation; call vs. put; strike, expiration, premium, underlying; buyer vs. seller;
1 contract = 100 shares; why people use options; where they trade.
Steps:
1. **Opce jako rezervace** — analogy (deposit to reserve a flat/car at a fixed price; if the price rises you use the right,
   if not you lose only the deposit). Right vs. obligation. The premium is the price of the right.
2. **Call a put** — call = right to BUY at strike by expiration; put = right to SELL. `compare` block. Put as insurance analogy.
   Simple example with XYZ.
3. **Anatomie opce** — widget `anatomy` (XYZ, 100 C, premium 4,50). Explain each part; American vs. European style (brief).
4. **Kontrakt = 100 akcií** — quoted premium is per share; ×100 per contract; example 4,50 → 450 $. `check` (num): cost of 3 contracts.
5. **Kupující a prodávající** — long (holder) pays premium, has rights; short (writer) receives premium, has obligations;
   zero-sum between them; 2×2 `table` of the four basic positions (long/short call/put: view, max profit, max loss — in words).
   Exercise & assignment (uplatnění, přidělení) intro; OCC as clearing house guarantees.
6. **Co se stane při expiraci** — three fates: closed before expiry (most common), exercised/assigned, expires worthless.
   Widget `expiry` (long call 100 @ 4,50, lock side). ITM/OTM in one sentence (detail in module 2).
7. **Proč (a proč ne) opce** — leverage, hedging, income, defined risk for buyers; risks: can lose 100 % of premium,
   time works against buyers, complexity, sellers can lose a lot. Where traded: exchanges (Cboe), brokers, approval levels mention.
Quiz focus: definitions, rights vs. obligations, 100 multiplier (gen: cost of n contracts), who pays/receives premium,
exercise vs. assignment, what happens to OTM options at expiry, call vs. put direction.

### 2. `call` — Kupní opce (call) (m02-call.js), ~20 min
Goals: long call payoff at expiry; break-even = strike + premium; max loss = premium; ITM/ATM/OTM for calls;
leverage vs. stock; choosing strike and expiry; selling to close vs. exercising.
Steps:
1. **Kdy koupit call** — bullish view with limited risk; example XYZ 100, buy 105 call for 2,00 $ (30 days).
2. **Zisk a ztráta při expiraci** — formula `Zisk = max(S − K; 0) − prémie` (per share, ×100); worked `table` for S = 95, 100, 105, 107, 110, 120.
3. **Výplatní diagram** — widget `payoff` (single long call, editable strike & premium); hockey stick; break-even marker.
4. **V penězích, na penězích, mimo peníze** — for calls: S > K ITM, S ≈ K ATM, S < K OTM; intrinsic value = max(S − K; 0); `check`.
5. **Páka: call vs. akcie** — same 10 000 $ in shares vs. in calls; % returns in a `table` for several final prices; widget `payoff`
   with `compareStock`. Leverage cuts both ways: the call can go to zero while the stock only drops 5 %.
6. **Jaký strike a expiraci vybrat** — ITM (more expensive, behaves more like stock) vs. ATM vs. OTM (cheap, low probability, "loterijní los");
   more time costs more but gives the thesis room. No recommendation, just trade-offs.
7. **Prodat, nebo uplatnit?** — you can sell the call any time before expiry (sell to close); usually better than exercising early
   because exercising throws away remaining time value; example with numbers; exercising needs cash for 100 shares.
Quiz focus: break-even (gen), P/L at expiry (gen), ITM/OTM classification (gen or single), max loss, leverage %, sell vs. exercise.

### 3. `put` — Prodejní opce (put) (m03-put.js), ~20 min
Goals: long put payoff; break-even = strike − premium; max profit = (strike − premium) × 100 when the stock goes to 0;
ITM/OTM for puts; protective put; put vs. short selling; overview of the 4 basic positions.
Steps:
1. **Kdy koupit put** — bearish view; example XYZ 100, buy 95 put for 1,80 $.
2. **Zisk a ztráta při expiraci** — `Zisk = max(K − S; 0) − prémie`; `table`; break-even; max profit.
3. **Výplatní diagram putu** — widget `expiry` (long put) or `payoff`.
4. **V penězích u putu** — reversed: S < K ITM; intrinsic = max(K − S; 0); `check`.
5. **Put jako pojištění (protective put)** — own 100 XYZ + buy put; floor; cost of insurance; deductible analogy (distance to strike);
   widget `payoff` with stock + long put legs. Mention cost drag if bought repeatedly.
6. **Put, nebo short akcií?** — shorting: unlimited risk, borrow fees, margin calls; long put: risk limited to premium but time decay
   and needs the move to happen in time. `compare`.
7. **Čtyři základní pozice** — long call, short call, long put, short put: view and risk profile; widget `payoff` with 4 presets
   (each with a strike 100 and illustrative premiums). Preview that selling is covered in module 7.
Quiz focus: put break-even (gen), put P/L (gen), max profit of long put (gen), ITM put, protective put floor, put vs. short.

## Part B — Cena opce (amber line)

### 4. `cena` — Z čeho se skládá cena opce (m04-cena.js), ~25 min
Goals: premium = intrinsic + time (extrinsic) value; the six price drivers; time decay is non-linear; volatility raises
both calls and puts; the model (Black–Scholes) intuitively; put–call parity; cheap ≠ good value.
Steps:
1. **Vnitřní a časová hodnota** — definitions; example: call 95 with XYZ at 100 (30 d) costs 6,65 → intrinsic 5,00, time 1,65;
   OTM options are 100 % time value; at expiry time value = 0.
2. **Cenová laboratoř** — widget `pricelab` (show split, chart 'price'): move S and watch intrinsic vs. time value.
3. **Šest faktorů ceny** — `table`: factor ↑ → call / put: price of underlying, strike, time to expiry, volatility, interest rate,
   dividends (with short reasons).
4. **Čas: rozpad časové hodnoty** — non-linear decay (roughly with √time); ATM 100 call numbers from the reference list;
   widget `pricelab` chart 'time'. Last 30 days decay fastest for ATM.
5. **Volatilita zdražuje opce** — more uncertainty → higher price for both calls and puts; numbers for ATM call by IV; `check`.
6. **Jak cenu počítá model** — Black–Scholes intuitively: inputs (S, K, T, σ, r, dividends) → fair price; assumptions and limits
   (constant volatility, lognormal prices, European exercise); the market sets the price, the model translates it into IV
   (link to module 6). No heavy math; one `formula` with the names of inputs is enough.
7. **Parita put–call** — C − P = S − K·e^(−rT) (European, no dividends); numeric check with the reference values
   (3,59 − 3,26 ≈ 100 − 100·e^(−0,04·30/365) ≈ 0,33); intuition: synthetic positions, arbitrage keeps prices consistent.
8. **Levná ≠ výhodná** — far OTM options are cheap because they rarely pay off; price reflects probability; illustration
   with 110 call (0,66) vs. 100 call (3,59) and how far XYZ must move.
Quiz focus: intrinsic/time value (gen), direction of each factor (single), decay non-linearity, volatility effect, parity (gen or single).

### 5. `recka` — Řecká písmena (m05-recka.js), ~30 min
Goals: delta, gamma, theta, vega, rho — meaning, sign, typical values; position greeks; using greeks for quick estimates.
Steps:
1. **Palubní deska opce** — greeks = sensitivities; analogy: speed (delta), acceleration (gamma), fuel consumption (theta), weather sensitivity (vega).
2. **Delta** — change of option price per +1 $ in the underlying; calls 0…1, puts −1…0, ATM ≈ ±0,5; share-equivalent
   (0,53 × 100 ≈ 53 shares); rough proxy for probability of finishing ITM (with caveat). Example: 30 d 100 call 3,59, Δ 0,53 → XYZ 101 ≈ 4,12.
3. **Delta v laboratoři** — widget `pricelab` with greeks ['delta'] and chart 'price'; tasks in text (watch delta ITM/OTM/near expiry).
4. **Gama** — change of delta per +1 $; highest ATM near expiry; long options have +gamma, short −gamma; gamma risk.
5. **Théta** — time decay per day; long options −theta, short +theta; grows toward expiry for ATM (reference numbers). `check`.
6. **Vega** — change per 1 vol point; longer expiry → higher vega; long options +vega; example: vega 0,11 and IV +5 points → +0,57.
7. **Rhó a dividendy** — small for short-dated options; calls +rho, puts −rho; dividends lower calls, raise puts.
8. **Řecká písmena celé pozice** — position delta = Σ delta × 100 × contracts × (±1); `table` of signs (Δ Γ Θ V) for long/short call/put;
   example: long 2 calls Δ 0,53 + short 1 put Δ −0,47 → position delta. `check`.
9. **Co když…? Scénáře** — widget `scenario` (long call 100, presets: "+5 % za týden", "IV −10 bodů", "Nic se nestane 10 dní");
   estimate vs. exact; greeks are local approximations (gamma explains the difference for big moves).
Quiz focus: delta estimate (gen), position delta (gen), theta P/L over days (gen), signs of greeks by position, where gamma is highest, vega and expiry.

### 6. `volatilita` — Volatilita (m06-volatilita.js), ~25 min
Goals: historical vs. implied volatility; expected move; IV rank/percentile; earnings and IV crush; skew; VIX;
volatility risk premium (sellers vs. buyers).
Steps:
1. **Co je volatilita** — annualised standard deviation of returns; HV from past prices; IV 30 % ≈ typical yearly range ±30 %;
   rule of 16: daily move ≈ IV / 16 (√252 ≈ 15,9 trading days).
2. **Implikovaná volatilita** — derived from option prices (model in reverse); market's expectation + fear premium; each strike/expiry has its IV.
3. **Očekávaný pohyb** — `formula` S · IV · √(dny/365); widget `expmove`; 68 % (±1σ) and 95 % (±2σ); fat tails caveat;
   ATM straddle price ≈ 0,8 × expected move (rough market estimate).
4. **IV rank a IV percentil** — is today's IV high or low vs. the last year; IVR = (IV − min) / (max − min); example; heuristic
   "high IV → options expensive", not a rule. `check` (num).
5. **Výsledky hospodaření a IV crush** — IV rises before earnings, collapses after; worked example: ATM call 7 d with IV 80 % costs 4,45,
   after earnings XYZ +3 % but IV 35 % → call 3,75 (loss despite being right on direction); widget `scenario` with an IV-crush preset.
6. **Úsměv a sklon volatility** — equity skew: OTM puts have higher IV than OTM calls (crash protection demand, since 1987);
   smile in other markets; effect on spread pricing.
7. **VIX — index strachu** — 30-day implied volatility of the S&P 500 from SPX options; calm ~12–20, stress > 30; mean reversion;
   not directly tradable (futures/ETPs exist and behave differently — brief).
8. **Kupovat, nebo prodávat volatilitu?** — IV is on average above later realised volatility (volatility risk premium) → sellers earn
   small frequent gains with rare large losses; buyers pay for protection/convexity. Balanced, no recommendation.
Quiz focus: expected move (gen), daily move rule of 16 (gen), IV rank (gen), IV crush reasoning, skew direction, HV vs. IV, VIX meaning.

## Part C — Strategie a praxe (red line)

### 7. `prodej` — Prodej opcí (m07-prodej.js), ~30 min
Goals: short option payoffs and obligations; covered call; cash-secured put; the wheel; naked call risk; assignment and early
exercise; margin and approval levels; managing positions (buy to close, rolling).
Steps:
1. **Druhá strana obchodu** — seller receives premium, takes obligation; max profit = premium; probability vs. payoff trade-off;
   "sbírání drobných před parním válcem" with numbers.
2. **Prodaný put (short put)** — obligation to buy at K; break-even K − premium; max loss (K − premium) × 100; widget `expiry` (short put).
3. **Nekrytý call** — unlimited risk; why brokers restrict it; widget `payoff` short call; gap/short squeeze example.
4. **Krytý call (covered call)** — 100 shares + short call; capped upside, small downside cushion; widget `payoff` (stock + short call)
   and/or `income` (mode cc); when it fits; opportunity cost.
5. **Hotovostí krytý put (cash-secured put)** — collateral K × 100; "limit order that pays you"; widget `income` (mode csp);
   effective purchase price K − premium; risk = owning shares in a falling market.
6. **Kolo (wheel)** — CSP → assigned → covered call → called away → repeat; `steps` block; pros/cons; not free money.
7. **Přidělení a předčasné uplatnění** — how assignment works (OCC random → broker); American options can be assigned any time;
   early assignment risk: deep ITM with little time value, short calls before ex-dividend; what it does to the account; pin risk preview.
8. **Marže a úrovně oprávnění** — broker approval levels (typical: covered calls/CSP → buying → spreads → naked); margin requirement
   concept; cash-secured vs. margin; leverage danger.
9. **Správa pozice: uzavření a rolování** — buy to close (e.g. after capturing 50 % of max profit, as a common rule of thumb);
   rolling out/up/down with a numeric example (net credit/debit); don't roll losers forever.
Quiz focus: short put BE/max loss (gen), covered call max profit (gen), CSP return/annualised (gen), naked call risk, assignment facts,
early exercise before ex-dividend, rolling math.

### 8. `spready` — Vertikální spready (m08-spready.js), ~25 min
Goals: what a vertical spread is; debit vs. credit; the four verticals with formulas; width and risk/reward; probability trade-off;
practical execution and assignment in spreads.
Steps:
1. **Co je spread** — long + short option of the same type and expiry, different strikes; why: cheaper, defined risk, less theta/vega.
2. **Bull call spread** — buy lower call, sell higher call; max profit = width − debit; max loss = debit; BE = lower K + debit;
   example 100/110 with model premiums (30 d: 3,59 − 0,66 = 2,93 debit); widget `payoff` editable.
3. **Bear put spread** — buy higher put, sell lower put; formulas; example 100/90 (3,26 − 0,40 = 2,86).
4. **Bull put spread (kreditní)** — sell higher put, buy lower put; max profit = credit; max loss = width − credit; BE = higher K − credit;
   example 95/90 (1,33 − 0,40 = 0,93).
5. **Bear call spread (kreditní)** — sell lower call, buy higher call; BE = lower K + credit; example 105/110 (1,66 − 0,66 = 1,00).
6. **Debet vs. kredit** — `table` of the four verticals (view, debit/credit, max profit, max loss, BE, theta sign); widget `payoff`
   with 4 presets.
7. **Šířka spreadu a riziko** — wider = more risk & reward; credit vs. width (e.g. 1/3 of width as a common guide); short-strike delta
   as a rough probability; risk/reward vs. win rate.
8. **Spready v praxi** — enter as one combo limit order at net price; legging risk; early assignment of the short leg and what to do;
   close before expiry to avoid pin risk; partial assignment.
Quiz focus: max profit/loss/BE for each vertical (gen ×3), debit vs. credit identification, width/risk reasoning, combo orders, assignment of short leg.

### 9. `strategie` — Neutrální a volatilitní strategie (m09-strategie.js), ~25 min
Goals: strategy map by direction × volatility view; long straddle & strangle; short straddle/strangle risks; iron condor;
butterfly; calendar spread; how to choose.
Steps:
1. **Mapa strategií** — `table`: rows = direction view (up/down/sideways/big move), columns = volatility view; which strategies fit.
2. **Long straddle** — ATM call + ATM put; BEs = K ± total premium; example 30 d 100: 3,59 + 3,26 = 6,85 → BE 93,15 / 106,85;
   relate to expected move (8,60); widget `payoff` preset.
3. **Long strangle** — OTM call + OTM put (105 call 1,66 + 95 put 1,33 = 2,99); cheaper, needs bigger move; BEs 92,01 / 107,99.
4. **Short straddle a strangle** — the mirror: collect premium, profit in a range, unlimited risk; who uses it; warning.
5. **Iron condor** — bull put spread + bear call spread (90/95/105/110: credit 0,93 + 1,00 = 1,93); max profit = credit,
   max loss = width − credit = 3,07 → 307 $; BEs 93,07 / 106,93; widget `payoff` preset.
6. **Motýlek (butterfly)** — long call butterfly 95/100/105 (buy 1, sell 2, buy 1); cheap; max profit at middle strike;
   compute debit from model premiums; widget.
7. **Kalendářní spread** — sell near-term, buy longer-term same strike; profits from faster decay of the short leg and from rising IV;
   widget `payoff` with legs having different `days` (e.g. short 100 call 30 d, long 100 call 60 d; showT0 off; chart shows P/L at the first expiry).
8. **Jak vybrat strategii** — checklist: direction, volatility (IV rank), time frame, max acceptable loss, defined vs. undefined risk,
   liquidity; widget `payoff` sandbox with all presets.
Quiz focus: straddle/strangle BEs (gen), iron condor max loss/BEs (gen), butterfly max profit (gen), matching strategy to view, calendar intuition.

### 10. `praxe` — Obchodování v praxi a řízení rizika (m10-praxe.js), ~30 min
Goals: read an option chain; liquidity (bid/ask, volume, open interest); order types; expiration mechanics; position sizing;
trade plan; common beginner mistakes; how to start safely; taxes note; final recap.
Steps:
1. **Opční řetězec** — layout and columns; widget `chain` with 4–5 tasks (ATM call, put with delta ≈ −0,30, max OI, widest spread, a given strike).
2. **Likvidita: bid, ask a spread** — mid price; cost of crossing the spread (example: bid 2,40 / ask 2,60 → 0,20 × 100 = 20 $ per round trip
   per contract relative to mid… compute precisely); volume vs. open interest; practical thresholds as rough guides.
3. **Typy příkazů** — buy to open, sell to close, sell to open, buy to close; limit orders (start at mid), avoid market orders;
   combo orders; day vs. GTC.
4. **Expirace v praxi** — standard monthly expiry (3rd Friday), weeklies, 0DTE (high risk); automatic exercise of options ITM by ≥ 0,01 $;
   do-not-exercise instructions; after-hours moves; pin risk; physical settlement (100 shares) vs. cash-settled index options.
5. **Velikost pozice** — widget `sizing`; risk 1–2 % per trade as a common guide; define max loss before entry; consecutive-loss table.
6. **Obchodní plán** — before entry: thesis, strategy, entry, max loss, profit target, exit/adjust rules, time stop; journal; `steps` block.
7. **Nejčastější chyby začátečníků** — far OTM lottery tickets, ignoring IV/earnings, oversizing, illiquid options, naked selling without
   understanding, no exit plan, confusing per-share vs. per-contract prices, holding through expiry by accident.
8. **Jak začít bezpečně** — paper trading; broker with options approval; start with defined-risk strategies and 1 contract;
   currency (USD/CZK) and fees; taxes: gains from options are taxable in CZ and rules differ from shares (e.g. the time test) — consult
   a tax advisor; disclaimer.
9. **Co sis odnesl z kurzu** — recap of the journey (map of modules), pointer to the final exam, lab and glossary.
Quiz focus: mid/spread cost (gen), contracts by risk % (gen), BTO/STC/STO/BTC meaning, auto-exercise rule, liquidity signs, plan elements, mistakes.
