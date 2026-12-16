// Jednotkové testy sdílené matematiky (base.js, bs.js, pnl.js).
// Spuštění: node tools/test-shared.mjs
import { loadKurz, SHARED } from './load.mjs';

const K = loadKurz(SHARED);
let fails = 0, passes = 0;
function ok(cond, msg) { if (cond) passes++; else { fails++; console.error('FAIL:', msg); } }
function near(a, b, tol, msg) { ok(Math.abs(a - b) <= tol, `${msg}: ${a} vs ${b} (tol ${tol})`); }

// --- normCdf ---
near(K.bs.normCdf(0), 0.5, 1e-12, 'N(0)');
near(K.bs.normCdf(1.96), 0.9750021048517795, 1e-10, 'N(1.96)');
near(K.bs.normCdf(-1), 0.15865525393145707, 1e-10, 'N(-1)');
near(K.bs.normCdf(3), 0.9986501019683699, 1e-10, 'N(3)');

// --- Black–Scholes: Hull, S=100 K=100 T=1 r=5% sigma=20% ---
const base = { S: 100, K: 100, T: 1, r: 0.05, sigma: 0.2 };
near(K.bs.price({ ...base, type: 'call' }), 10.450583572185565, 1e-6, 'BS call Hull');
near(K.bs.price({ ...base, type: 'put' }), 5.573526022256971, 1e-6, 'BS put Hull');
// Hull příklad 15.6: S=42 K=40 r=10% sigma=20% T=0.5 -> c=4.76, p=0.81
near(K.bs.price({ type: 'call', S: 42, K: 40, T: 0.5, r: 0.1, sigma: 0.2 }), 4.7594, 1e-4, 'Hull 15.6 call');
near(K.bs.price({ type: 'put', S: 42, K: 40, T: 0.5, r: 0.1, sigma: 0.2 }), 0.8086, 1e-4, 'Hull 15.6 put');

// Parita put-call: C - P = S - K e^{-rT}
{
  const c = K.bs.price({ ...base, type: 'call' }), p = K.bs.price({ ...base, type: 'put' });
  near(c - p, 100 - 100 * Math.exp(-0.05), 1e-9, 'put-call parity');
}

// --- Greeks (Hull: S=49 K=50 r=5% sigma=20% T=0.3846) ---
{
  const g = K.bs.greeks({ type: 'call', S: 49, K: 50, T: 0.3846, r: 0.05, sigma: 0.2 });
  near(g.delta, 0.522, 1e-3, 'Hull delta');
  near(g.gamma, 0.066, 1e-3, 'Hull gamma');
  near(g.theta * 365, -4.31, 0.01, 'Hull theta/year');
  near(g.vega * 100, 12.1, 0.05, 'Hull vega per 1.00');
  near(g.rho * 100, 8.91, 0.01, 'Hull rho per 1.00');
}
// Numerické derivace musí sedět s analytickými
for (const type of ['call', 'put']) {
  const o = { type, S: 103, K: 100, T: 45 / 365, r: 0.04, sigma: 0.35 };
  const g = K.bs.greeks(o);
  const h = 0.01;
  const dP = (K.bs.price({ ...o, S: o.S + h }) - K.bs.price({ ...o, S: o.S - h })) / (2 * h);
  near(g.delta, dP, 1e-5, `${type} delta numeric`);
  const dD = (K.bs.greeks({ ...o, S: o.S + h }).delta - K.bs.greeks({ ...o, S: o.S - h }).delta) / (2 * h);
  near(g.gamma, dD, 1e-5, `${type} gamma numeric`);
  const dT = (K.bs.price({ ...o, T: o.T - 1 / 365 }) - K.bs.price(o));
  near(g.theta, dT, 2e-3, `${type} theta per day numeric`);
  const dV = (K.bs.price({ ...o, sigma: o.sigma + 0.005 }) - K.bs.price({ ...o, sigma: o.sigma - 0.005 }));
  near(g.vega, dV, 1e-5, `${type} vega per point numeric`);
  const dR = (K.bs.price({ ...o, r: o.r + 0.005 }) - K.bs.price({ ...o, r: o.r - 0.005 }));
  near(g.rho, dR, 1e-5, `${type} rho per point numeric`);
}
// Implikovaná volatilita
{
  const c = K.bs.price({ type: 'call', S: 100, K: 110, T: 60 / 365, r: 0.04, sigma: 0.42 });
  near(K.bs.impliedVol({ type: 'call', S: 100, K: 110, T: 60 / 365, r: 0.04 }, c), 0.42, 1e-6, 'IV roundtrip');
}
// Expirace = vnitřní hodnota
near(K.bs.price({ type: 'call', S: 110, K: 100, T: 0, r: 0.04, sigma: 0.3 }), 10, 1e-12, 'T=0 call intrinsic');
near(K.bs.price({ type: 'put', S: 110, K: 100, T: 0, r: 0.04, sigma: 0.3 }), 0, 1e-12, 'T=0 put intrinsic');
near(K.bs.expectedMove(100, 0.3, 365), 30, 1e-9, 'expected move 1y');
near(K.bs.expectedMove(200, 0.25, 30), 200 * 0.25 * Math.sqrt(30 / 365), 1e-9, 'expected move 30d');

// --- P/L pozic ---
const P = K.payoff;
{
  const lc = [{ kind: 'call', side: 'long', strike: 100, premium: 4.5 }];
  near(P.pnlAtExpiry(lc, 110), 550, 1e-9, 'long call @110');
  near(P.pnlAtExpiry(lc, 90), -450, 1e-9, 'long call @90');
  const a = P.analyze(lc);
  ok(a.maxProfit === Infinity && a.unlimitedProfit, 'long call unlimited profit');
  near(a.maxLoss, -450, 1e-9, 'long call max loss');
  ok(a.breakevens.length === 1, 'long call 1 BE');
  near(a.breakevens[0], 104.5, 1e-9, 'long call BE');
  ok(a.netType === 'debit' && a.netPremium === -450, 'long call debit');
}
{
  const sp = [{ kind: 'put', side: 'short', strike: 50, premium: 1.2 }];
  const a = P.analyze(sp);
  near(a.maxProfit, 120, 1e-9, 'short put max profit');
  near(a.maxLoss, -(50 - 1.2) * 100, 1e-9, 'short put max loss');
  near(a.breakevens[0], 48.8, 1e-9, 'short put BE');
  ok(a.netType === 'credit', 'short put credit');
}
{
  // Bull call spread 100/110 za 3,80 debet
  const legs = [{ kind: 'call', side: 'long', strike: 100, premium: 5.3 }, { kind: 'call', side: 'short', strike: 110, premium: 1.5 }];
  const a = P.analyze(legs);
  near(a.maxProfit, (10 - 3.8) * 100, 1e-6, 'BCS max profit');
  near(a.maxLoss, -380, 1e-6, 'BCS max loss');
  near(a.breakevens[0], 103.8, 1e-6, 'BCS BE');
  ok(!a.unlimitedProfit && !a.unlimitedLoss, 'BCS defined risk');
}
{
  // Iron condor 90/95/105/110, kredit 1,60
  const legs = [
    { kind: 'put', side: 'long', strike: 90, premium: 0.5 }, { kind: 'put', side: 'short', strike: 95, premium: 1.3 },
    { kind: 'call', side: 'short', strike: 105, premium: 1.2 }, { kind: 'call', side: 'long', strike: 110, premium: 0.4 }];
  const a = P.analyze(legs);
  near(a.maxProfit, 160, 1e-6, 'IC max profit');
  near(a.maxLoss, -(5 - 1.6) * 100, 1e-6, 'IC max loss');
  ok(a.breakevens.length === 2, 'IC two BEs');
  near(a.breakevens[0], 93.4, 1e-6, 'IC lower BE');
  near(a.breakevens[1], 106.6, 1e-6, 'IC upper BE');
}
{
  // Covered call: 100 akcií za 50, short call 55 za 1,20
  const legs = [{ kind: 'stock', side: 'long', price: 50, qty: 100 }, { kind: 'call', side: 'short', strike: 55, premium: 1.2 }];
  const a = P.analyze(legs);
  near(a.maxProfit, (55 - 50 + 1.2) * 100, 1e-6, 'CC max profit');
  near(a.maxLoss, -(50 - 1.2) * 100, 1e-6, 'CC max loss');
  near(a.breakevens[0], 48.8, 1e-6, 'CC BE');
}
{
  // Long straddle 100: call 4 + put 3.5
  const legs = [{ kind: 'call', side: 'long', strike: 100, premium: 4 }, { kind: 'put', side: 'long', strike: 100, premium: 3.5 }];
  const a = P.analyze(legs);
  ok(a.breakevens.length === 2, 'straddle 2 BEs');
  near(a.breakevens[0], 92.5, 1e-6, 'straddle low BE');
  near(a.breakevens[1], 107.5, 1e-6, 'straddle high BE');
  near(a.maxLoss, -750, 1e-6, 'straddle max loss');
}
{
  // Short call naked -> neomezená ztráta
  const a = P.analyze([{ kind: 'call', side: 'short', strike: 100, premium: 2 }]);
  ok(a.unlimitedLoss && a.maxLoss === -Infinity, 'short call unlimited loss');
}
{
  // Kalendářní spread: short 30d, long 60d — při první expiraci se dlouhá noha oceňuje BS
  const opts = { iv: 0.3, r: 0.04, spot: 100 };
  const legs = [P.bsLeg('call', 'short', 100, { S: 100, iv: 0.3, days: 30, legDays: 30 }),
                P.bsLeg('call', 'long', 100, { S: 100, iv: 0.3, days: 60, legDays: 60 })];
  ok(P.isMultiExpiry(legs, opts), 'calendar multi');
  const a = P.analyze(legs, opts);
  ok(a.breakevens.length === 2, 'calendar 2 BEs: ' + a.breakevens.join(','));
  ok(a.maxProfit > 0 && isFinite(a.maxProfit), 'calendar finite max profit');
  ok(a.maxLoss < 0 && isFinite(a.maxLoss), 'calendar finite max loss');
  const atK = P.pnlAtExpiry(legs, 100, opts);
  ok(Math.abs(atK - a.maxProfit) < 30, 'calendar max near strike');
}

// --- Formátování ---
ok(K.fmt.money(450) === '450,00 $', 'money ' + K.fmt.money(450));
ok(K.fmt.money(-1234.5) === '−1 234,50 $', 'money neg ' + K.fmt.money(-1234.5));
ok(K.fmt.signedMoney(520) === '+520,00 $', 'signed ' + K.fmt.signedMoney(520));
ok(K.fmt.pct(0.125) === '12,5 %', 'pct ' + K.fmt.pct(0.125));
ok(K.fmt.short(4.5) === '4,5' && K.fmt.short(100) === '100' && K.fmt.short(0.25) === '0,25', 'short');
ok(K.fmt.date('2027-06-18') === '18. 6. 2027', 'date');
ok(K.fmt.num(-0.001) === '0,00', 'neg zero');
ok(K.fmt.parseNum('1 234,5 $') === 1234.5, 'parse 1');
ok(K.fmt.parseNum('105.50') === 105.5, 'parse 2');
ok(K.fmt.parseNum('−12,3') === -12.3, 'parse 3');
ok(Number.isNaN(K.fmt.parseNum('abc')), 'parse NaN');
ok(K.fmt.parseNum('12 %') === 12, 'parse pct');
{
  const r1 = K.rng(42), r2 = K.rng(42);
  const a = [r1(), r1(), r1()], b = [r2(), r2(), r2()];
  ok(a.join() === b.join(), 'rng deterministic');
  const r3 = K.rng('abc');
  for (let i = 0; i < 200; i++) { const x = r3.step(1, 3, 0.05); ok(x >= 1 && x <= 3 && Math.abs(x * 100 - Math.round(x * 100)) < 1e-9, 'step grid ' + x); }
}

console.log(`\n${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
