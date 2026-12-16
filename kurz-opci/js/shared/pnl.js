/*
 * Kurz opcí — zisk a ztráta opčních pozic (K.payoff).
 *
 * Noha pozice (leg):
 *   {kind:'call'|'put', side:'long'|'short', strike:100, premium:3.2, qty:1, days:30, iv:0.3}
 *     premium = cena za 1 akcii, qty = počet kontraktů (výchozí 1), kontrakt = 100 akcií
 *     days    = dny do expirace této nohy (volitelné; jinak opts.days) — využijí kalendářní spready
 *     iv      = vlastní volatilita nohy (volitelné; jinak opts.iv)
 *   {kind:'stock', side:'long'|'short', price:100, qty:100}
 *     price = vstupní cena akcie, qty = počet akcií (výchozí 100)
 *
 * Všechny výsledky P/L jsou v $ za CELOU pozici.
 * opts = {iv:0.30, r:0.04, days:30, daysElapsed:0}  (výchozí iv 0,30 a r 0,04 = konvence kurzu)
 */
(function () {
  'use strict';
  var root = typeof window !== 'undefined' ? window : globalThis;
  var K = (root.Kurz = root.Kurz || {});

  var MULT = 100;

  function isOpt(leg) { return leg && (leg.kind === 'call' || leg.kind === 'put'); }
  function sign(leg) { return leg.side === 'short' ? -1 : 1; }
  function units(leg) {
    if (isOpt(leg)) return (leg.qty == null ? 1 : leg.qty) * MULT;
    return leg.qty == null ? 100 : leg.qty;
  }
  function legDays(leg, opts) {
    if (typeof leg.days === 'number') return leg.days;
    return opts && typeof opts.days === 'number' ? opts.days : 30;
  }

  /** Nejbližší expirace mezi opčními nohami (v dnech). Bez opcí 0. */
  function horizonDays(legs, opts) {
    var h = Infinity;
    (legs || []).forEach(function (l) { if (isOpt(l)) h = Math.min(h, legDays(l, opts)); });
    return h === Infinity ? 0 : h;
  }
  function isMultiExpiry(legs, opts) {
    var seen = null, multi = false;
    (legs || []).forEach(function (l) {
      if (!isOpt(l)) return;
      var d = legDays(l, opts);
      if (seen === null) seen = d; else if (Math.abs(d - seen) > 1e-9) multi = true;
    });
    return multi;
  }

  /** Hodnota opční nohy za 1 akcii při ceně S po uplynutí opts.daysElapsed dní. */
  function legValue(leg, S, opts) {
    opts = opts || {};
    if (!isOpt(leg)) return S;
    var remaining = legDays(leg, opts) - (opts.daysElapsed || 0);
    if (remaining <= 1e-9) return K.bs.intrinsic(leg.kind, S, leg.strike);
    var iv = typeof leg.iv === 'number' ? leg.iv : (typeof opts.iv === 'number' ? opts.iv : 0.3);
    return K.bs.price({ type: leg.kind, S: S, K: leg.strike, T: remaining / 365, sigma: iv, r: typeof opts.r === 'number' ? opts.r : 0.04 });
  }

  /** P/L jedné nohy v $. */
  function legPnl(leg, S, opts) {
    if (!leg) return 0;
    if (!isOpt(leg)) return sign(leg) * (S - (leg.price || 0)) * units(leg);
    return sign(leg) * (legValue(leg, S, opts) - (leg.premium || 0)) * units(leg);
  }

  /** P/L celé pozice v $ (opts.daysElapsed = kolik dní uplynulo od otevření). */
  function pnl(legs, S, opts) {
    var s = 0;
    (legs || []).forEach(function (l) { s += legPnl(l, S, opts); });
    return s;
  }

  /** P/L při (první) expiraci. U kalendářních spreadů se delší nohy oceňují Black–Scholesem. */
  function pnlAtExpiry(legs, S, opts) {
    var o = Object.assign({}, opts || {});
    o.daysElapsed = horizonDays(legs, o);
    return pnl(legs, S, o);
  }

  /** Sklon P/L pro S → ∞ (v $ na 1 $ pohybu): call a akcie ±jednotky, put 0. */
  function slopeInf(legs) {
    var s = 0;
    (legs || []).forEach(function (l) {
      if (l.kind === 'call' || l.kind === 'stock') s += sign(l) * units(l);
    });
    return s;
  }

  function uniqSorted(arr) {
    var a = arr.filter(function (x) { return typeof x === 'number' && isFinite(x) && x >= 0; })
      .sort(function (x, y) { return x - y; });
    var out = [];
    a.forEach(function (x) { if (!out.length || Math.abs(out[out.length - 1] - x) > 1e-9) out.push(x); });
    return out;
  }

  /**
   * Analýza pozice při první expiraci:
   * {maxProfit, maxLoss, breakevens[], unlimitedProfit, unlimitedLoss, netPremium, netType,
   *  slope, horizon, multiExpiry}
   *   maxProfit/maxLoss v $ (Infinity / −Infinity = neomezené)
   *   netPremium: + = přijatý kredit, − = zaplacený debet (jen opční prémie)
   */
  function analyze(legs, opts) {
    opts = opts || {};
    legs = legs || [];
    var hz = horizonDays(legs, opts);
    var multi = isMultiExpiry(legs, opts);
    var eo = Object.assign({}, opts, { daysElapsed: hz });
    var f = function (S) { return pnl(legs, S, eo); };

    var levels = [];
    legs.forEach(function (l) {
      if (isOpt(l)) levels.push(l.strike);
      else levels.push(l.price);
    });
    if (typeof opts.spot === 'number') levels.push(opts.spot);
    var maxLevel = Math.max.apply(null, levels.concat([1]));
    var slope = slopeInf(legs);
    var Smax = maxLevel * 10;

    var pts;
    if (!multi) {
      pts = uniqSorted([0, Smax].concat(levels));
    } else {
      var grid = [];
      var N = 3000, top = maxLevel * 4;
      for (var i = 0; i <= N; i++) grid.push(top * i / N);
      pts = uniqSorted(grid.concat(levels).concat([Smax]));
    }
    var vals = pts.map(f);

    var maxP = -Infinity, minP = Infinity;
    vals.forEach(function (v) { if (v > maxP) maxP = v; if (v < minP) minP = v; });
    var unlimitedProfit = slope > 1e-9;
    var unlimitedLoss = slope < -1e-9;

    var roots = [];
    for (var j = 0; j < pts.length - 1; j++) {
      var a = pts[j], b = pts[j + 1], fa = vals[j], fb = vals[j + 1];
      if (Math.abs(fa) < 1e-9) { roots.push(a); continue; }
      if (fa * fb < 0) {
        if (!multi) {
          roots.push(a + (0 - fa) * (b - a) / (fb - fa));
        } else {
          var lo = a, hi = b, flo = fa;
          for (var it = 0; it < 60; it++) {
            var mid = (lo + hi) / 2, fm = f(mid);
            if (flo * fm <= 0) { hi = mid; } else { lo = mid; flo = fm; }
          }
          roots.push((lo + hi) / 2);
        }
      }
    }
    var last = vals[vals.length - 1];
    if (Math.abs(last) < 1e-9) roots.push(pts[pts.length - 1]);
    var breakevens = [];
    roots.map(function (x) { return K.round(x, 4); }).forEach(function (x) {
      if (x > 0 && breakevens.every(function (y) { return Math.abs(y - x) > 1e-6; })) breakevens.push(x);
    });

    var netPremium = 0;
    legs.forEach(function (l) { if (isOpt(l)) netPremium -= sign(l) * (l.premium || 0) * units(l); });
    netPremium = K.round(netPremium, 6);

    return {
      maxProfit: unlimitedProfit ? Infinity : maxP,
      maxLoss: unlimitedLoss ? -Infinity : minP,
      unlimitedProfit: unlimitedProfit,
      unlimitedLoss: unlimitedLoss,
      breakevens: breakevens,
      netPremium: netPremium,
      netType: netPremium > 1e-9 ? 'credit' : (netPremium < -1e-9 ? 'debit' : 'zero'),
      slope: slope,
      horizon: hz,
      multiExpiry: multi
    };
  }

  /**
   * Vytvoří opční nohu s prémií spočtenou Black–Scholesem (zaokrouhleno na 0,01).
   * K.payoff.bsLeg('call','long',105,{S:100, iv:0.3, days:30, r:0.04, qty:1})
   */
  function bsLeg(kind, side, strike, o) {
    o = o || {};
    var days = o.days == null ? 30 : o.days;
    var prem = K.bs.price({ type: kind, S: o.S == null ? 100 : o.S, K: strike, T: days / 365,
      sigma: o.iv == null ? 0.3 : o.iv, r: o.r == null ? 0.04 : o.r });
    var leg = { kind: kind, side: side, strike: strike, premium: K.round(prem, 2), qty: o.qty == null ? 1 : o.qty };
    if (o.legDays != null) leg.days = o.legDays;
    return leg;
  }

  /** Lidský popis nohy česky: "Koupený call 105 za 2,10 $" */
  function describe(leg) {
    var f = K.fmt;
    if (!leg) return '';
    if (!isOpt(leg)) {
      return (leg.side === 'short' ? 'Prodané akcie (short) ' : 'Koupené akcie ') +
        (leg.qty == null ? 100 : leg.qty) + ' ks za ' + f.money(leg.price || 0);
    }
    var q = leg.qty == null ? 1 : leg.qty;
    return (leg.side === 'short' ? 'Prodaný ' : 'Koupený ') + leg.kind + ' ' + f.short(leg.strike) +
      (q !== 1 ? ' ×' + q : '') + ' za ' + f.money(leg.premium || 0) +
      (typeof leg.days === 'number' ? ' (' + leg.days + ' dní)' : '');
  }

  K.payoff = {
    MULT: MULT,
    isOption: isOpt,
    sign: sign,
    units: units,
    horizonDays: horizonDays,
    isMultiExpiry: isMultiExpiry,
    legValue: legValue,
    legPnl: legPnl,
    pnl: pnl,
    pnlAtExpiry: pnlAtExpiry,
    slopeInf: slopeInf,
    analyze: analyze,
    bsLeg: bsLeg,
    describe: describe
  };
})();
