/*
 * Kurz opcí — Black–Scholes(–Merton) pro evropské opce + řecká písmena.
 * Konvence (platí v celém kurzu):
 *   T      = roky do expirace = dny / 365 (kalendářní dny)
 *   sigma  = volatilita jako zlomek (0.30 = 30 %)
 *   r      = bezriziková sazba jako zlomek (0.04 = 4 %), spojité úročení
 *   q      = dividendový výnos (výchozí 0)
 *   theta  = změna ceny za 1 KALENDÁŘNÍ den (roční theta / 365)
 *   vega   = změna ceny při změně volatility o 1 procentní bod (0.01)
 *   rho    = změna ceny při změně sazby o 1 procentní bod (0.01)
 *   Všechny ceny jsou ZA 1 AKCII (kontrakt = 100 akcií).
 */
(function () {
  'use strict';
  var root = typeof window !== 'undefined' ? window : globalThis;
  var K = (root.Kurz = root.Kurz || {});

  var SQRT2PI = Math.sqrt(2 * Math.PI);

  function normPdf(x) { return Math.exp(-0.5 * x * x) / SQRT2PI; }

  /* Doplňková chybová funkce erfc(x) — Numerical Recipes (erfcc), rel. chyba < 1.2e-7. */
  function erfc(x) {
    var z = Math.abs(x);
    var t = 1 / (1 + 0.5 * z);
    var r = t * Math.exp(-z * z - 1.26551223 + t * (1.00002368 + t * (0.37409196 + t * (0.09678418 +
      t * (-0.18628806 + t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 +
      t * (-0.82215223 + t * 0.17087277)))))))));
    return x >= 0 ? r : 2 - r;
  }

  /* Přesnější N(x): Hart / West (2005) "Better approximations to cumulative normal functions" (double precision). */
  function normCdf(x) {
    var XAbs = Math.abs(x), c;
    if (XAbs > 37) return x > 0 ? 1 : 0;
    var e = Math.exp(-XAbs * XAbs / 2);
    if (XAbs < 7.07106781186547) {
      var b = 3.52624965998911e-02 * XAbs + 0.700383064443688;
      b = b * XAbs + 6.37396220353165;
      b = b * XAbs + 33.912866078383;
      b = b * XAbs + 112.079291497871;
      b = b * XAbs + 221.213596169931;
      b = b * XAbs + 220.206867912376;
      c = e * b;
      b = 8.83883476483184e-02 * XAbs + 1.75566716318264;
      b = b * XAbs + 16.064177579207;
      b = b * XAbs + 86.7807322029461;
      b = b * XAbs + 296.564248779674;
      b = b * XAbs + 637.333633378831;
      b = b * XAbs + 793.826512519948;
      b = b * XAbs + 440.413735824752;
      c = c / b;
    } else {
      var d = XAbs + 0.65;
      d = XAbs + 4 / d;
      d = XAbs + 3 / d;
      d = XAbs + 2 / d;
      d = XAbs + 1 / d;
      c = e / d / 2.506628274631;
    }
    return x > 0 ? 1 - c : c;
  }

  function num(v, def) { return typeof v === 'number' && isFinite(v) ? v : def; }

  /** Vnitřní hodnota za akcii. */
  function intrinsic(type, S, K_) {
    return type === 'put' ? Math.max(K_ - S, 0) : Math.max(S - K_, 0);
  }

  function norm(o) {
    return {
      type: o.type === 'put' ? 'put' : 'call',
      S: num(o.S, 100),
      K: num(o.K, 100),
      T: Math.max(0, num(o.T, 0)),
      r: num(o.r, 0),
      sigma: Math.max(0, num(o.sigma, 0)),
      q: num(o.q, 0)
    };
  }

  /** Cena evropské opce za 1 akcii. o = {type, S, K, T, r, sigma, q} */
  function price(o) {
    var p = norm(o);
    if (p.S <= 0) return p.type === 'put' ? p.K * Math.exp(-p.r * p.T) : 0;
    if (p.T <= 0) return intrinsic(p.type, p.S, p.K);
    var dfq = Math.exp(-p.q * p.T), dfr = Math.exp(-p.r * p.T);
    if (p.sigma <= 1e-9) {
      var fwdDiff = p.S * dfq - p.K * dfr;
      return p.type === 'put' ? Math.max(-fwdDiff, 0) : Math.max(fwdDiff, 0);
    }
    var sq = p.sigma * Math.sqrt(p.T);
    var d1 = (Math.log(p.S / p.K) + (p.r - p.q + 0.5 * p.sigma * p.sigma) * p.T) / sq;
    var d2 = d1 - sq;
    if (p.type === 'put') return p.K * dfr * normCdf(-d2) - p.S * dfq * normCdf(-d1);
    return p.S * dfq * normCdf(d1) - p.K * dfr * normCdf(d2);
  }

  /**
   * Cena + řecká písmena. Vrací {price, delta, gamma, theta, vega, rho, d1, d2}
   * theta = za kalendářní den, vega = na 1 bod volatility, rho = na 1 p. b. sazby.
   */
  function greeks(o) {
    var p = norm(o);
    var isPut = p.type === 'put';
    var out = { price: price(p), delta: 0, gamma: 0, theta: 0, vega: 0, rho: 0, d1: NaN, d2: NaN };
    if (p.T <= 0 || p.sigma <= 1e-9 || p.S <= 0) {
      var itm = isPut ? p.S < p.K : p.S > p.K;
      out.delta = itm ? (isPut ? -1 : 1) : 0;
      return out;
    }
    var sqrtT = Math.sqrt(p.T);
    var sq = p.sigma * sqrtT;
    var d1 = (Math.log(p.S / p.K) + (p.r - p.q + 0.5 * p.sigma * p.sigma) * p.T) / sq;
    var d2 = d1 - sq;
    var dfq = Math.exp(-p.q * p.T), dfr = Math.exp(-p.r * p.T);
    var pdf = normPdf(d1);
    out.d1 = d1; out.d2 = d2;
    out.gamma = dfq * pdf / (p.S * sq);
    out.vega = p.S * dfq * pdf * sqrtT / 100;
    var thetaYear;
    if (isPut) {
      out.delta = -dfq * normCdf(-d1);
      thetaYear = -p.S * dfq * pdf * p.sigma / (2 * sqrtT) + p.r * p.K * dfr * normCdf(-d2) - p.q * p.S * dfq * normCdf(-d1);
      out.rho = -p.K * p.T * dfr * normCdf(-d2) / 100;
    } else {
      out.delta = dfq * normCdf(d1);
      thetaYear = -p.S * dfq * pdf * p.sigma / (2 * sqrtT) - p.r * p.K * dfr * normCdf(d2) + p.q * p.S * dfq * normCdf(d1);
      out.rho = p.K * p.T * dfr * normCdf(d2) / 100;
    }
    out.theta = thetaYear / 365;
    return out;
  }

  /** Implikovaná volatilita z tržní ceny (bisekce). Vrací NaN, pokud cena leží mimo meze. */
  function impliedVol(o, marketPrice) {
    var p = norm(o);
    var lo = 1e-4, hi = 5;
    var pLo = price(Object.assign({}, p, { sigma: lo }));
    var pHi = price(Object.assign({}, p, { sigma: hi }));
    if (!(marketPrice >= pLo - 1e-9 && marketPrice <= pHi + 1e-9)) return NaN;
    for (var i = 0; i < 100; i++) {
      var mid = (lo + hi) / 2;
      var pm = price(Object.assign({}, p, { sigma: mid }));
      if (pm > marketPrice) hi = mid; else lo = mid;
      if (hi - lo < 1e-8) break;
    }
    return (lo + hi) / 2;
  }

  /** Pravděpodobnost (rizikově neutrální), že opce skončí v penězích: N(d2) pro call, N(−d2) pro put. */
  function probITM(o) {
    var p = norm(o);
    if (p.T <= 0 || p.sigma <= 1e-9) return intrinsic(p.type, p.S, p.K) > 0 ? 1 : 0;
    var g = greeks(p);
    return p.type === 'put' ? normCdf(-g.d2) : normCdf(g.d2);
  }

  /** Očekávaný pohyb (1 směrodatná odchylka) za `days` kalendářních dní: S · IV · √(dny/365). */
  function expectedMove(S, iv, days) { return S * iv * Math.sqrt(Math.max(0, days) / 365); }

  K.bs = {
    normPdf: normPdf,
    normCdf: normCdf,
    erfc: erfc,
    intrinsic: intrinsic,
    price: price,
    greeks: greeks,
    impliedVol: impliedVol,
    probITM: probITM,
    expectedMove: expectedMove,
    /** Pohodlná varianta se dny: K.bs.priceDays('call', S, K, days, iv, r) */
    priceDays: function (type, S, K_, days, iv, r) {
      return price({ type: type, S: S, K: K_, T: days / 365, sigma: iv, r: r == null ? 0 : r });
    },
    greeksDays: function (type, S, K_, days, iv, r) {
      return greeks({ type: type, S: S, K: K_, T: days / 365, sigma: iv, r: r == null ? 0 : r });
    }
  };
})();
