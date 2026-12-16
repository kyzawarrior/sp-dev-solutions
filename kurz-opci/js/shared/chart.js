/*
 * Kurz opcí — K.chart: jednoduché SVG spojnicové grafy pro widgety.
 *
 * Graf se kreslí v aktuální šířce kontejneru (ResizeObserver), výšku určuje CSS
 * (220 px na telefonu, 260 px v širším kontejneru; varianta size:'s' je nižší).
 * Umí: P/L křivku se zeleně tónovanou plochou nad nulou a červeně pod nulou (dělené polygony, bez id),
 * čárkované řady s malým popiskem přímo v grafu, svislé značky (bod zvratu, strike, cena) s popisky
 * v horním pásu (bez překryvů: druhý řádek, jinak se popisek vynechá), bod aktuální hodnoty a zaměřovací
 * kříž s textovým odečtem nad grafem (myš, dotyk s vodorovným tažením, klávesnice ← →).
 *
 *   var ch = K.chart.create(hostEl, {label, caption, idle, readout(x), snap, keyStep, xFmt, yFmt, yAxis, size, onInteract});
 *   ch.set({x:[x0,x1], xReverse, zero, yMin0, minSpan, series:[…], markers:[…], dot, xTicks});
 *   ch.destroy();
 */
(function () {
  'use strict';
  var K = window.Kurz;
  if (!K) return;

  var WIN = typeof window !== 'undefined' ? window : {};
  var raf = WIN.requestAnimationFrame ? WIN.requestAnimationFrame.bind(WIN) : function (f) { return setTimeout(f, 16); };
  var caf = WIN.cancelAnimationFrame ? WIN.cancelAnimationFrame.bind(WIN) : clearTimeout;

  var FS = 12;        // písmo popisků v grafu (px) — musí odpovídat css/widgets.css (.w-ch-t)
  var ROW_H = 21;     // výška jednoho řádku popisků značek
  var PILL_H = 18;

  function finite(v) { return typeof v === 'number' && isFinite(v); }
  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function f1(v) { return (Math.round(v * 10) / 10).toString(); }
  function okPt(p) { return p && finite(p[0]) && finite(p[1]); }
  function byX(a, b) { return a[0] - b[0]; }

  /* ---------- měření textu (canvas, se zálohou na odhad) ---------- */
  var mctx = null;
  function textW(str, weight, family) {
    str = String(str == null ? '' : str);
    if (mctx === null) {
      try { mctx = document.createElement('canvas').getContext('2d') || false; } catch (e) { mctx = false; }
    }
    if (mctx) {
      try {
        mctx.font = (weight || 600) + ' ' + FS + 'px ' + (family || 'sans-serif');
        /* malá rezerva: vykreslený text se může o pár procent lišit (hinting, jiné písmo) */
        return mctx.measureText(str).width * 1.04 + 1;
      } catch (e) { /* záloha níže */ }
    }
    return str.length * FS * 0.62;
  }

  /* ---------- pěkné dílky os (1, 2, 5 × 10^k) ---------- */
  function niceStep(span, target) {
    if (!(span > 0) || !finite(span)) return 1;
    var raw = span / Math.max(1, target);
    var p = Math.pow(10, Math.floor(Math.log(raw) / Math.LN10));
    var m = raw / p;
    var f = m <= 1 ? 1 : (m <= 2 ? 2 : (m <= 5 ? 5 : 10));
    return f * p;
  }
  function niceTicks(lo, hi, target) {
    var step = niceStep(hi - lo, target);
    var out = [];
    var start = Math.ceil(lo / step - 1e-9);
    for (var i = start; i * step <= hi + step * 1e-9; i++) {
      out.push(K.round(i * step, 10));
      if (out.length > 60) break;
    }
    return { ticks: out, step: step };
  }
  /**
   * Nejjemnější „pěkný“ krok (1, 2, 5 × 10^k), při kterém jsou dílky od sebe aspoň need(ticks, step) px
   * (a nejvýš 12 dílků). pxSpan = délka osy v px.
   */
  function fitTicks(lo, hi, pxSpan, need) {
    var span = hi - lo;
    if (!(span > 0) || !finite(span)) return { ticks: [lo], step: 1 };
    var e0 = Math.floor(Math.log(span / 60) / Math.LN10), e1 = Math.ceil(Math.log(span) / Math.LN10) + 1;
    var last = null;
    for (var e = e0; e <= e1; e++) {
      var p = Math.pow(10, e);
      for (var m = 0; m < 3; m++) {
        var step = [1, 2, 5][m] * p;
        var ticks = [];
        var start = Math.ceil(lo / step - 1e-9);
        for (var i = start; i * step <= hi + step * 1e-9 && ticks.length < 40; i++) ticks.push(K.round(i * step, 10));
        last = { ticks: ticks, step: step };
        if (ticks.length > 12) continue;
        var gap = step / span * pxSpan;
        if (gap >= need(ticks, step)) return last;
      }
    }
    return last || { ticks: [lo], step: 1 };
  }
  function decimalsFor(step) {
    for (var d = 0; d < 6; d++) {
      var s = step * Math.pow(10, d);
      if (Math.abs(s - Math.round(s)) < 1e-6) return d;
    }
    return 6;
  }

  /** Vzorkování funkce: n+1 rovnoměrných bodů v [x0, x1] + zlomové body (kinks) uvnitř intervalu. */
  function sample(fn, x0, x1, n, kinks) {
    var xs = [];
    n = Math.max(2, n || 100);
    for (var i = 0; i <= n; i++) xs.push(x0 + (x1 - x0) * i / n);
    (kinks || []).forEach(function (k) { if (finite(k) && k > x0 && k < x1) xs.push(k); });
    xs.sort(function (a, b) { return a - b; });
    var out = [], last = null;
    for (var j = 0; j < xs.length; j++) {
      var x = xs[j];
      if (last !== null && Math.abs(x - last) < 1e-9) continue;
      last = x;
      var y;
      try { y = fn(x); } catch (e) { y = NaN; }
      if (finite(y)) out.push([x, y]);
    }
    return out;
  }

  /** Lineární interpolace y v bodě x (body seřazené podle x). */
  function yAtPts(p, x) {
    if (!p.length) return NaN;
    if (x <= p[0][0]) return p[0][1];
    if (x >= p[p.length - 1][0]) return p[p.length - 1][1];
    var lo = 0, hi = p.length - 1;
    while (hi - lo > 1) { var mid = (lo + hi) >> 1; if (p[mid][0] <= x) lo = mid; else hi = mid; }
    var a = p[lo], b = p[hi];
    if (b[0] === a[0]) return a[1];
    return a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]);
  }

  /** Vloží průsečíky s nulou (pro přesné dělení plochy zisk/ztráta). */
  function withCrossings(p) {
    var out = [];
    for (var i = 0; i < p.length; i++) {
      out.push(p[i]);
      if (i < p.length - 1) {
        var a = p[i], b = p[i + 1];
        if ((a[1] > 0 && b[1] < 0) || (a[1] < 0 && b[1] > 0)) {
          out.push([a[0] + (0 - a[1]) * (b[0] - a[0]) / (b[1] - a[1]), 0]);
        }
      }
    }
    return out;
  }

  var MARKER_CLS = { be: 'be', spot: 'spot', strike: 'strike', cur: 'cur', muted: 'muted' };

  function create(host, opts) {
    opts = opts || {};
    var fmtX = typeof opts.xFmt === 'function' ? opts.xFmt : function (v) { return K.fmt.short(v); };
    var fmtY = typeof opts.yFmt === 'function' ? opts.yFmt : function (v, d) { return K.fmt.num(v, d); };
    var yAxis = opts.yAxis !== false;

    var root = K.h('div', { class: 'w-chart' + (opts.size === 's' ? ' w-chart-s' : '') });
    var read = K.h('div', { class: 'w-chart-read is-idle' });
    var svg = K.svg('svg', {
      class: 'w-chart-svg', role: 'slider', tabindex: '0', focusable: 'true',
      'aria-label': opts.label || 'Graf', 'aria-orientation': 'horizontal'
    });
    root.appendChild(read);
    root.appendChild(svg);
    var capEl = K.h('p', { class: 'w-chart-cap', text: opts.caption || '' });
    capEl.hidden = !opts.caption;
    root.appendChild(capEl);
    host.appendChild(root);

    var data = null;      // poslední data (set)
    var lay = null;       // poslední rozvržení (měřítka) — pro kříž a ukazatel
    var crossX = null;    // poloha kříže v datových souřadnicích (null = skrytý)
    var drag = null;
    var family = null;
    var destroyed = false;
    var frameId = 0, needFull = false, needCross = false;
    var lastW = 0, lastH = 0;
    var touched = false;
    var readKey = null;
    var gCross = null;

    function interacted() {
      if (touched) return;
      touched = true;
      if (typeof opts.onInteract === 'function') {
        try { opts.onInteract(); } catch (e) { console.error('[Kurz] chart onInteract', e); }
      }
    }

    /* ---------- odečet nad grafem ---------- */
    function setRead(content, idle) {
      var key = (idle ? '0' : '1') + (typeof content === 'string' ? content : JSON.stringify(content || ''));
      if (key === readKey) return plainOf(content);
      readKey = key;
      read.className = 'w-chart-read' + (idle ? ' is-idle' : '');
      while (read.firstChild) read.removeChild(read.firstChild);
      if (typeof content === 'string') read.textContent = content;
      else if (Array.isArray(content)) {
        content.forEach(function (seg) {
          if (seg == null) return;
          if (typeof seg === 'string') { read.appendChild(document.createTextNode(seg)); return; }
          /* druhý řádek odečtu: mezera, aby text (i pro čtečky) nesplýval */
          if (seg.c === 'w-rd-2' && read.firstChild) read.appendChild(document.createTextNode(' '));
          read.appendChild(K.h('span', { class: seg.c || null, text: seg.t }));
        });
      }
      holdReadHeight();
      return plainOf(content);
    }
    /* Výška odečtu nad grafem jen roste (do změny šířky): graf pod prstem ani pod myší
     * neposkočí, když se nápověda (2–3 řádky) vystřídá s kratším odečtem a zpět. */
    var readHoldW = 0, readHoldH = 0;
    function holdReadHeight() {
      var w = read.clientWidth;
      if (!w) return;
      if (w !== readHoldW) { readHoldW = w; readHoldH = 0; read.style.minHeight = ''; }
      var hh = read.offsetHeight;
      if (hh > readHoldH) { readHoldH = hh; read.style.minHeight = hh + 'px'; }
    }
    function plainOf(content) {
      if (content == null) return '';
      if (typeof content === 'string') return content;
      if (Array.isArray(content)) return content.map(function (s) { return s == null ? '' : (typeof s === 'string' ? s : (s.t || '')); }).join('');
      return '';
    }

    /* ---------- kreslení ---------- */
    function draw() {
      if (destroyed || !data) return;
      var W = svg.clientWidth, H = svg.clientHeight;
      if (!(W > 60 && H > 60)) return;
      lastW = W; lastH = H;
      if (!family) {
        try { family = WIN.getComputedStyle(svg).fontFamily || 'sans-serif'; } catch (e) { family = 'sans-serif'; }
      }

      var x0 = data.x && finite(data.x[0]) ? data.x[0] : 0;
      var x1 = data.x && finite(data.x[1]) ? data.x[1] : x0 + 1;
      if (!(x1 > x0)) x1 = x0 + 1;
      var rev = !!data.xReverse;
      var n = clamp(Math.round(W / 2.5), 40, 320);

      var series = [];
      (data.series || []).forEach(function (s) {
        if (!s) return;
        var p;
        if (Array.isArray(s.pts)) p = s.pts.filter(okPt).slice().sort(byX);
        else if (typeof s.fn === 'function') p = sample(s.fn, x0, x1, s.n || n, s.kinks);
        else p = [];
        p = p.filter(function (pt) { return pt[0] >= x0 - 1e-9 && pt[0] <= x1 + 1e-9; });
        if (p.length >= 2) series.push({ s: s, p: p });
      });

      /* rozsah osy y */
      var ymin = Infinity, ymax = -Infinity;
      series.forEach(function (o) {
        if (o.s.scale === false) return;
        o.p.forEach(function (pt) { if (pt[1] < ymin) ymin = pt[1]; if (pt[1] > ymax) ymax = pt[1]; });
      });
      if (!finite(ymin) || !finite(ymax)) { ymin = 0; ymax = 1; }
      if (data.zero) { if (ymin > 0) ymin = 0; if (ymax < 0) ymax = 0; }
      var floor0 = !!data.yMin0 && ymin >= 0;
      if (floor0) ymin = 0;
      var minSpan = finite(data.minSpan) && data.minSpan > 0 ? data.minSpan : 1e-6;
      if (ymax - ymin < minSpan) {
        var mid = (ymax + ymin) / 2;
        ymin = mid - minSpan / 2; ymax = mid + minSpan / 2;
        if (floor0 && ymin < 0) { ymin = 0; ymax = minSpan; }
        if (data.zero && ymin > 0) ymin = 0;
      }
      var span = ymax - ymin;
      ymax += span * 0.1;
      if (!floor0) ymin -= span * 0.08;

      /* značky a jejich popisky */
      var markers = (data.markers || []).filter(function (m) {
        return m && finite(m.x) && m.x >= x0 - 1e-9 && m.x <= x1 + 1e-9;
      });
      var nLab = markers.filter(function (m) { return m.label && m.at !== 'axis'; }).length;
      var rows = nLab === 0 ? 0 : (nLab === 1 ? 1 : 2);
      var padT = rows ? rows * ROW_H + 6 : 12;
      var padB = 24;
      var plotH = Math.max(40, H - padT - padB);

      var yt = fitTicks(ymin, ymax, plotH, function () { return 26; });
      var yDec = decimalsFor(yt.step);
      var yLab = yt.ticks.map(function (v) { return fmtY(v, yDec); });
      var padL = 10;
      if (yAxis) {
        var mw = 0;
        yLab.forEach(function (l) { mw = Math.max(mw, textW(l, 500, family)); });
        padL = Math.ceil(mw) + 12;
      }
      var padR = 14;
      var plotW = Math.max(40, W - padL - padR);

      function X(x) { var t = (x - x0) / (x1 - x0); return padL + (rev ? 1 - t : t) * plotW; }
      function Y(y) { return padT + (ymax - y) / (ymax - ymin) * plotH; }
      function P(pt) { return f1(X(pt[0])) + ',' + f1(Y(pt[1])); }
      function line(p) { return 'M' + p.map(P).join('L'); }

      while (svg.firstChild) svg.removeChild(svg.firstChild);
      svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
      var S = K.svg;

      /* mřížka a osy */
      var gAxis = S('g', { class: 'w-ch-axis' });
      yt.ticks.forEach(function (v, i) {
        var y = f1(Y(v));
        if (yAxis) gAxis.appendChild(S('line', { class: 'w-ch-grid', x1: padL, x2: padL + plotW, y1: y, y2: y }));
        if (yAxis) gAxis.appendChild(S('text', { class: 'w-ch-t w-ch-tick', x: padL - 7, y: f1(Y(v) + 4), 'text-anchor': 'end', text: yLab[i] }));
      });
      gAxis.appendChild(S('line', { class: 'w-ch-base', x1: padL, x2: padL + plotW, y1: f1(padT + plotH), y2: f1(padT + plotH) }));

      var xTicks = [];
      if (Array.isArray(data.xTicks)) {
        data.xTicks.forEach(function (t) {
          if (t && finite(t.x) && t.x >= x0 - 1e-9 && t.x <= x1 + 1e-9) xTicks.push({ x: t.x, l: t.label != null ? String(t.label) : fmtX(t.x, 2) });
        });
      } else {
        var xt = fitTicks(x0, x1, plotW, function (ticks, step) {
          var xd = decimalsFor(step), maxw = 0;
          ticks.forEach(function (v) { maxw = Math.max(maxw, textW(fmtX(v, xd), 500, family)); });
          return maxw + 14;
        });
        var xd = decimalsFor(xt.step);
        xTicks = xt.ticks.map(function (v) { return { x: v, l: fmtX(v, xd) }; });
      }
      /* značky na ose x (např. cena XYZ): pilulka v řádku popisků osy, překrývající se dílky se vynechají */
      var axisTaken = [];
      /* popisky osy x nezajedou pod popisky osy y (roh vlevo dole) */
      var xLabMin = yAxis ? padL - 3 : 1;
      markers.forEach(function (m) {
        m._lab = null; m._axis = null;
        if (!m.label || m.at !== 'axis') return;
        var tw = textW(m.label, 700, family) + 12;
        var left = clamp(X(m.x) - tw / 2, xLabMin, W - 1 - tw);
        var free = axisTaken.every(function (iv) { return left + tw + 4 <= iv[0] || left >= iv[1] + 4; });
        if (free) { axisTaken.push([left, left + tw]); m._axis = { x: left, y: padT + plotH + 4, w: tw }; }
      });
      /* popisky osy x bez překryvů (hladově zleva) */
      var xs = xTicks.map(function (t) {
        var w = textW(t.l, 500, family), cx = X(t.x);
        return { t: t, w: w, left: clamp(cx - w / 2, xLabMin, W - 1 - w) };
      }).sort(function (a, b) { return a.left - b.left; });
      var lastR = -Infinity;
      xs.forEach(function (o) {
        if (o.left < lastR + 8) return;
        if (axisTaken.some(function (iv) { return o.left < iv[1] + 6 && o.left + o.w > iv[0] - 6; })) return;
        lastR = o.left + o.w;
        gAxis.appendChild(S('text', { class: 'w-ch-t w-ch-tick', x: f1(o.left + o.w / 2), y: f1(padT + plotH + 17), 'text-anchor': 'middle', text: o.t.l }));
      });
      svg.appendChild(gAxis);

      /* plochy pod řadami (pásma) */
      series.forEach(function (o) {
        (o.s.bands || []).forEach(function (b) {
          if (!b || !finite(b.x0) || !finite(b.x1)) return;
          var a0 = Math.max(x0, Math.min(b.x0, b.x1)), a1 = Math.min(x1, Math.max(b.x0, b.x1));
          if (!(a1 > a0)) return;
          var base = Math.max(ymin, 0);
          var pts = [[a0, yAtPts(o.p, a0)]];
          o.p.forEach(function (pt) { if (pt[0] > a0 && pt[0] < a1) pts.push(pt); });
          pts.push([a1, yAtPts(o.p, a1)]);
          var d = 'M' + f1(X(a0)) + ',' + f1(Y(base)) + 'L' + pts.map(P).join('L') + 'L' + f1(X(a1)) + ',' + f1(Y(base)) + 'Z';
          svg.appendChild(S('path', { class: 'w-ch-band' + (b.cls ? ' ' + b.cls : ''), d: d }));
        });
      });

      /* P/L plochy (zisk nad nulou zeleně, ztráta pod nulou červeně) */
      var hasZero = data.zero && ymin <= 0 && ymax >= 0;
      series.forEach(function (o) {
        if (!o.s.pnl || !hasZero) return;
        var q = withCrossings(o.p);
        o.q = q;
        ['pos', 'neg'].forEach(function (kind) {
          var d = 'M' + f1(X(q[0][0])) + ',' + f1(Y(0));
          q.forEach(function (pt) {
            var y = kind === 'pos' ? Math.max(pt[1], 0) : Math.min(pt[1], 0);
            d += 'L' + f1(X(pt[0])) + ',' + f1(Y(y));
          });
          d += 'L' + f1(X(q[q.length - 1][0])) + ',' + f1(Y(0)) + 'Z';
          svg.appendChild(S('path', { class: 'w-ch-area w-ch-area-' + kind, d: d }));
        });
      });

      /* svislé čáry značek (pod křivkami) */
      var gMk = S('g', { class: 'w-ch-mk' });
      svg.appendChild(gMk);

      /* nulová čára */
      if (hasZero) {
        svg.appendChild(S('line', { class: 'w-ch-zero', x1: padL, x2: padL + plotW, y1: f1(Y(0)), y2: f1(Y(0)) }));
      }

      /* řady: nejdřív čárkované, pak plné, P/L nakonec */
      var order = series.slice().sort(function (a, b) {
        function rank(o) { return o.s.pnl ? 2 : (o.s.dashed ? 0 : 1); }
        return rank(a) - rank(b);
      });
      order.forEach(function (o) {
        var s = o.s;
        if (s.pnl && hasZero) {
          var q = o.q || withCrossings(o.p);
          var paths = { pos: '', neg: '', zero: '' }, cur = null;
          for (var i = 0; i < q.length - 1; i++) {
            var a = q[i], b = q[i + 1], m = (a[1] + b[1]) / 2;
            var tone = Math.abs(a[1]) < 1e-9 && Math.abs(b[1]) < 1e-9 ? 'zero' : (m >= 0 ? 'pos' : 'neg');
            if (tone !== cur) { paths[tone] += 'M' + P(a); cur = tone; }
            paths[tone] += 'L' + P(b);
          }
          ['zero', 'neg', 'pos'].forEach(function (k) {
            if (paths[k]) svg.appendChild(S('path', { class: 'w-ch-line w-ch-pl-' + k + (s.dashed ? ' is-dashed' : ''), d: paths[k] }));
          });
        } else {
          var attrs = { class: 'w-ch-line' + (s.dashed ? ' is-dashed' : '') + (s.cls ? ' ' + s.cls : ''), d: line(o.p) };
          if (s.color) attrs.style = 'stroke:' + s.color;
          if (s.width) attrs['stroke-width'] = s.width;
          svg.appendChild(S('path', attrs));
        }
      });

      /* obsazená místa (popisky se jim vyhýbají) */
      var boxes = [];
      function hit(a, b) { return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y; }

      /* kroužky bodů zvratu na nulové čáře */
      markers.forEach(function (m) {
        if (m.kind === 'be' && hasZero) {
          var cx = X(m.x), cy = Y(0);
          gMk.appendChild(S('line', { class: 'w-ch-mline is-be', x1: f1(cx), x2: f1(cx), y1: f1(padT), y2: f1(padT + plotH) }));
          boxes.push({ x: cx - 6, y: cy - 6, w: 12, h: 12 });
        }
      });

      /* popisky značek v horním pásu: řádek 0 (nahoře), jinak řádek 1, jinak vynechat */
      var occupied = [[], []];
      markers.forEach(function (m) {
        if (!m.label || !rows || m.at === 'axis') return;
        var tw = textW(m.label, 700, family) + 12;
        var cx = X(m.x);
        var left = clamp(cx - tw / 2, 1, W - 1 - tw);
        for (var r = 0; r < rows; r++) {
          var free = occupied[r].every(function (iv) { return left + tw + 4 <= iv[0] || left >= iv[1] + 4; });
          if (free) { occupied[r].push([left, left + tw]); m._lab = { x: left, y: 2 + r * ROW_H, w: tw }; return; }
        }
        m._lab = null;
      });
      markers.forEach(function (m) {
        var cls = MARKER_CLS[m.kind] || 'muted';
        var cx = f1(X(m.x));
        var top = m._lab ? m._lab.y + PILL_H : padT;
        var bottom = m._axis ? m._axis.y : padT + plotH;
        if (m.kind !== 'be' || !hasZero) {
          gMk.appendChild(S('line', { class: 'w-ch-mline is-' + cls, x1: cx, x2: cx, y1: f1(top), y2: f1(bottom) }));
        } else if (m._lab) {
          gMk.appendChild(S('line', { class: 'w-ch-mline is-be', x1: cx, x2: cx, y1: f1(top), y2: f1(padT) }));
        }
      });

      /* bod aktuální hodnoty */
      var dot = data.dot;
      var dotOk = dot && finite(dot.x) && finite(dot.y) && dot.x >= x0 - 1e-9 && dot.x <= x1 + 1e-9;
      if (dotOk) boxes.push({ x: X(dot.x) - 9, y: Y(dot.y) - 9, w: 18, h: 18 });

      /* popisky řad přímo v grafu */
      var labeled = order.filter(function (o) { return o.s.label; });
      labeled.forEach(function (o) {
        var s = o.s;
        var tw = textW(s.label, 700, family) + 4, th = FS + 4;
        var fr = Array.isArray(s.labelAt) ? s.labelAt : [0.9, 0.78, 0.64, 0.5, 0.36, 0.22, 0.1];
        var pick = null;
        for (var i = 0; i < fr.length && !pick; i++) {
          var px = padL + plotW * fr[i];
          var lo = Infinity, hi = -Infinity;
          for (var q = 0; q <= 6; q++) {
            var yy = Y(yAtPts(o.p, invX(px - tw / 2 - 2 + (tw + 4) * q / 6)));
            if (yy < lo) lo = yy;
            if (yy > hi) hi = yy;
          }
          var cands = [{ x: px - tw / 2, y: lo - th - 3, w: tw, h: th }, { x: px - tw / 2, y: hi + 3, w: tw, h: th }];
          for (var c = 0; c < cands.length; c++) {
            var bx = cands[c];
            if (bx.x < padL + 2 || bx.x + bx.w > padL + plotW - 2 || bx.y < padT + 1 || bx.y + bx.h > padT + plotH - 1) continue;
            if (boxes.some(function (b) { return hit(bx, b); })) continue;
            var clash = series.some(function (other) {
              if (other === o) return false;
              for (var k = 0; k <= 4; k++) {
                var sx = invX(bx.x + bx.w * k / 4);
                var sy = Y(yAtPts(other.p, sx));
                if (sy >= bx.y - 3 && sy <= bx.y + bx.h + 3) return true;
              }
              return false;
            });
            if (clash) continue;
            pick = bx;
            break;
          }
        }
        if (!pick) return;
        boxes.push(pick);
        var t = S('text', { class: 'w-ch-t w-ch-slab' + (s.labelCls ? ' ' + s.labelCls : ''), x: f1(pick.x + pick.w / 2), y: f1(pick.y + th - 4), 'text-anchor': 'middle', text: s.label });
        if (s.color) t.setAttribute('style', 'fill:' + (s.labelColor || s.color));
        svg.appendChild(t);
      });

      /* popisky značek (pilulky) */
      markers.forEach(function (m) {
        var L = m._lab || m._axis;
        if (!L) return;
        var cls = MARKER_CLS[m.kind] || 'muted';
        var g = S('g', { class: 'w-ch-pill is-' + cls });
        g.appendChild(S('rect', { x: f1(L.x), y: f1(L.y), width: f1(L.w), height: PILL_H, rx: 9 }));
        g.appendChild(S('text', { class: 'w-ch-t', x: f1(L.x + L.w / 2), y: f1(L.y + 13), 'text-anchor': 'middle', text: m.label }));
        svg.appendChild(g);
      });
      markers.forEach(function (m) {
        if (m.kind === 'be' && hasZero) {
          svg.appendChild(S('circle', { class: 'w-ch-becirc', cx: f1(X(m.x)), cy: f1(Y(0)), r: 4.5 }));
        }
      });

      if (dotOk) {
        var tone = dot.tone || (dot.pnl ? (dot.y > 0.005 ? 'pos' : (dot.y < -0.005 ? 'neg' : 'ink')) : 'ink');
        svg.appendChild(S('circle', { class: 'w-ch-dot is-' + tone, cx: f1(X(dot.x)), cy: f1(Y(dot.y)), r: 6.5 }));
      }

      gCross = S('g', { class: 'w-ch-cross' });
      svg.appendChild(gCross);

      lay = { X: X, Y: Y, invX: invX, padL: padL, padT: padT, plotW: plotW, plotH: plotH, x0: x0, x1: x1, rev: rev, series: series, ymin: ymin, ymax: ymax };
      function invX(px) { var t = (px - padL) / plotW; if (rev) t = 1 - t; return x0 + t * (x1 - x0); }

      svg.setAttribute('aria-valuemin', String(K.round(x0, 4)));
      svg.setAttribute('aria-valuemax', String(K.round(x1, 4)));
      drawCross();
      holdReadHeight();
    }

    function snapX(x) {
      if (!lay) return x;
      x = clamp(x, lay.x0, lay.x1);
      var st = opts.snap;
      if (finite(st) && st > 0) x = K.round(Math.round(x / st) * st, 8);
      return clamp(x, lay.x0, lay.x1);
    }

    function drawCross() {
      if (!lay || !gCross) return;
      while (gCross.firstChild) gCross.removeChild(gCross.firstChild);
      var plain;
      if (crossX == null || !finite(crossX)) {
        var idle = typeof opts.idle === 'function' ? opts.idle() : (opts.idle || '');
        plain = setRead(idle, true);
        var now = data && data.dot && finite(data.dot.x) ? data.dot.x : lay.x0;
        svg.setAttribute('aria-valuenow', String(K.round(now, 4)));
        svg.setAttribute('aria-valuetext', plain || (opts.label || 'Graf'));
        return;
      }
      var x = clamp(crossX, lay.x0, lay.x1);
      var cx = f1(lay.X(x));
      gCross.appendChild(K.svg('line', { class: 'w-ch-xline', x1: cx, x2: cx, y1: f1(lay.padT), y2: f1(lay.padT + lay.plotH) }));
      lay.series.forEach(function (o) {
        if (o.s.cross === false) return;
        var y;
        if (typeof o.s.fn === 'function') { try { y = o.s.fn(x); } catch (e) { y = NaN; } } else y = yAtPts(o.p, x);
        if (!finite(y) || y < lay.ymin || y > lay.ymax) return;
        var tone = o.s.pnl ? (y > 0.005 ? 'pos' : (y < -0.005 ? 'neg' : 'ink')) : 'ser';
        var c = K.svg('circle', { class: 'w-ch-xdot is-' + tone, cx: cx, cy: f1(lay.Y(y)), r: 5 });
        if (tone === 'ser' && o.s.color) c.setAttribute('style', 'fill:' + o.s.color);
        gCross.appendChild(c);
      });
      var content = typeof opts.readout === 'function' ? opts.readout(x) : fmtX(x) + ' → ' + K.fmt.num(yAtPts(lay.series[0] ? lay.series[0].p : [], x));
      plain = setRead(content, false);
      svg.setAttribute('aria-valuenow', String(K.round(x, 4)));
      svg.setAttribute('aria-valuetext', plain);
    }

    function schedule(full) {
      if (destroyed) return;
      if (full) needFull = true; else needCross = true;
      if (!frameId) {
        frameId = raf(function () {
          frameId = 0;
          if (needFull) { needFull = false; needCross = false; draw(); }
          else if (needCross) { needCross = false; drawCross(); }
        });
      }
    }

    /* ---------- ovládání: myš, dotyk, klávesnice ---------- */
    function xFromEvent(e) {
      if (!lay) return null;
      var rect = svg.getBoundingClientRect();
      var sx = rect.width ? lastW / rect.width : 1;
      return snapX(lay.invX((e.clientX - rect.left) * sx));
    }
    function setCross(x) { crossX = x; schedule(false); }

    function onDown(e) {
      if (!lay) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      var touch = e.pointerType === 'touch' || e.pointerType === 'pen';
      drag = { id: e.pointerId, touch: touch, sx: e.clientX, sy: e.clientY, active: !touch };
      if (!touch) {
        setCross(xFromEvent(e));
        interacted();
        try { svg.setPointerCapture(e.pointerId); } catch (err) { /* nevadí */ }
      }
    }
    function onMove(e) {
      if (!lay) return;
      if (drag && e.pointerId === drag.id) {
        if (!drag.active) {
          var dx = Math.abs(e.clientX - drag.sx), dy = Math.abs(e.clientY - drag.sy);
          if (dx > 4 && dx >= dy) { drag.active = true; interacted(); }
          else return;
        }
        setCross(xFromEvent(e));
      } else if (!drag && e.pointerType === 'mouse') {
        setCross(xFromEvent(e));
      }
    }
    function onUp(e) {
      if (drag && e.pointerId === drag.id) {
        if (!drag.active && drag.touch) { setCross(xFromEvent(e)); interacted(); }
        drag = null;
      }
    }
    function onCancel(e) { if (drag && e.pointerId === drag.id) drag = null; }
    function onLeave(e) { if (e.pointerType === 'mouse' && !drag) setCross(null); }
    function onKey(e) {
      if (!lay) return;
      var k = e.key;
      var stepX = finite(opts.keyStep) && opts.keyStep > 0 ? opts.keyStep : (finite(opts.snap) && opts.snap > 0 ? opts.snap : (lay.x1 - lay.x0) / 100);
      var base = crossX != null ? crossX : (data && data.dot && finite(data.dot.x) ? data.dot.x : (lay.x0 + lay.x1) / 2);
      var dir = lay.rev ? -1 : 1;
      var nx = null;
      if (k === 'ArrowRight' || k === 'ArrowUp') nx = base + dir * stepX;
      else if (k === 'ArrowLeft' || k === 'ArrowDown') nx = base - dir * stepX;
      else if (k === 'PageUp') nx = base + dir * stepX * 10;
      else if (k === 'PageDown') nx = base - dir * stepX * 10;
      else if (k === 'Home') nx = lay.rev ? lay.x1 : lay.x0;
      else if (k === 'End') nx = lay.rev ? lay.x0 : lay.x1;
      else if (k === 'Escape') { if (crossX != null) { setCross(null); e.preventDefault(); } return; }
      if (nx == null) return;
      e.preventDefault();
      if (crossX == null && (k === 'ArrowRight' || k === 'ArrowLeft' || k === 'ArrowUp' || k === 'ArrowDown')) nx = base;
      setCross(snapX(nx));
      interacted();
    }

    svg.addEventListener('pointerdown', onDown);
    svg.addEventListener('pointermove', onMove);
    svg.addEventListener('pointerup', onUp);
    svg.addEventListener('pointercancel', onCancel);
    svg.addEventListener('pointerleave', onLeave);
    svg.addEventListener('keydown', onKey);

    /* ---------- velikost: ResizeObserver (záloha: resize okna) ---------- */
    function onResize() {
      if (destroyed) return;
      var w = svg.clientWidth, hh = svg.clientHeight;
      if (w !== lastW || hh !== lastH) { if (frameId) { caf(frameId); frameId = 0; } needFull = needCross = false; draw(); }
    }
    const resizeObserver = typeof ResizeObserver === 'function' ? new ResizeObserver(onResize) : null;
    if (resizeObserver) resizeObserver.observe(svg);
    else if (WIN.addEventListener) WIN.addEventListener('resize', onResize);

    return {
      el: root,
      svg: svg,
      /** Nová data; překreslí se v příštím snímku (více volání v jednom snímku = jedno kreslení). */
      set: function (d) { data = d || null; schedule(true); },
      /** Okamžité překreslení (např. v testech). */
      draw: function () { if (frameId) { caf(frameId); frameId = 0; } needFull = needCross = false; draw(); },
      setCross: function (x) { setCross(x == null ? null : snapX(x)); },
      /** Změní popisek pod grafem (prázdný = skrýt). */
      setCaption: function (t) { t = t || ''; if (capEl.textContent !== t) capEl.textContent = t; capEl.hidden = !t; },
      /** Změní přístupný název grafu. */
      setLabel: function (t) { svg.setAttribute('aria-label', t || 'Graf'); },
      getCross: function () { return crossX; },
      destroy: function () {
        destroyed = true;
        if (frameId) caf(frameId);
        frameId = 0;
        if (resizeObserver) resizeObserver.disconnect();
        else if (WIN.removeEventListener) WIN.removeEventListener('resize', onResize);
        svg.removeEventListener('pointerdown', onDown);
        svg.removeEventListener('pointermove', onMove);
        svg.removeEventListener('pointerup', onUp);
        svg.removeEventListener('pointercancel', onCancel);
        svg.removeEventListener('pointerleave', onLeave);
        svg.removeEventListener('keydown', onKey);
      }
    };
  }

  K.chart = {
    create: create,
    sample: sample,
    niceTicks: niceTicks,
    niceStep: niceStep,
    fitTicks: fitTicks,
    decimalsFor: decimalsFor,
    textWidth: textW,
    yAt: yAtPts
  };
})();
