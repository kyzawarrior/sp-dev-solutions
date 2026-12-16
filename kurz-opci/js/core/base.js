/*
 * Kurz opcí — základní jmenný prostor (window.Kurz).
 * Registr modulů/pojmů/widgetů, české formátování čísel, DOM pomocníci,
 * seedovaný generátor náhodných čísel, jednoduchá sběrnice událostí.
 * Funguje v prohlížeči i v Node (nástroje v tools/ načítají soubor přes vm).
 */
(function () {
  'use strict';
  var root = typeof window !== 'undefined' ? window : globalThis;
  var K = (root.Kurz = root.Kurz || {});

  K.version = '1.0.0';
  K.modules = K.modules || [];
  K.terms = K.terms || {};
  K.widgetTypes = K.widgetTypes || {};

  /* Části kurzu = barevné linky metra. */
  K.parts = [
    { id: 'A', title: 'Základy', color: 'var(--partA)' },
    { id: 'B', title: 'Cena opce', color: 'var(--partB)' },
    { id: 'C', title: 'Strategie a praxe', color: 'var(--partC)' }
  ];
  K.getPart = function (id) {
    for (var i = 0; i < K.parts.length; i++) if (K.parts[i].id === id) return K.parts[i];
    return K.parts[0];
  };

  /* ---------------- Registry ---------------- */
  K.addModule = function (m) {
    if (!m || !m.id) { console.error('[Kurz] addModule: chybí id', m); return; }
    for (var i = 0; i < K.modules.length; i++) {
      if (K.modules[i].id === m.id) { console.error('[Kurz] modul už existuje: ' + m.id); return; }
    }
    K.modules.push(m);
    K.modules.sort(function (a, b) { return (a.order || 0) - (b.order || 0); });
    if (m.terms) K.addTerms(m.terms);
  };
  K.getModule = function (id) {
    for (var i = 0; i < K.modules.length; i++) if (K.modules[i].id === id) return K.modules[i];
    return null;
  };
  K.addTerms = function (list) {
    (list || []).forEach(function (t) { if (t && t.id && !K.terms[t.id]) K.terms[t.id] = t; });
  };
  K.registerWidget = function (name, def) {
    if (typeof def === 'function') def = { mount: def };
    K.widgetTypes[name] = def;
  };

  /* ---------------- Čísla a formátování (cs-CZ) ---------------- */
  var MINUS = '−';
  var NBSP = ' ';
  K.MINUS = MINUS;
  K.NBSP = NBSP;

  K.round = function (x, d) {
    var p = Math.pow(10, d || 0);
    return Math.round((x + (x >= 0 ? 1 : -1) * Number.EPSILON * Math.abs(x)) * p) / p;
  };

  var nfCache = {};
  function nf(d) {
    if (!nfCache[d]) {
      try {
        nfCache[d] = new Intl.NumberFormat('cs-CZ', { minimumFractionDigits: d, maximumFractionDigits: d });
      } catch (e) {
        nfCache[d] = { format: function (x) { return x.toFixed(d).replace('.', ','); } };
      }
    }
    return nfCache[d];
  }

  function fmtNum(x, d) {
    if (d == null) d = 2;
    if (typeof x !== 'number' || isNaN(x)) return '–';
    if (!isFinite(x)) return x > 0 ? '∞' : MINUS + '∞';
    var r = K.round(x, d);
    if (r === 0) r = 0; // odstraní −0
    var s = nf(d).format(r);
    // Intl v cs-CZ dává pevnou mezeru (U+00A0) jako oddělovač tisíců a spojovník jako minus.
    s = s.replace(/[  ]/g, NBSP).replace(/^-|^−/, MINUS);
    return s;
  }

  K.fmt = {
    /** 1234.5 -> "1 234,50" (d = počet desetinných míst, výchozí 2) */
    num: fmtNum,
    /** Počet bez zbytečných nul: 4.5 -> "4,5", 100 -> "100" (max d míst) */
    short: function (x, d) {
      if (d == null) d = 2;
      if (typeof x !== 'number' || !isFinite(x)) return fmtNum(x, 0);
      var r = K.round(x, d);
      var dd = 0;
      while (dd < d && Math.abs(K.round(r, dd) - r) > 1e-9) dd++;
      return fmtNum(r, dd);
    },
    /** 450 -> "450,00 $" ; d výchozí 2 */
    money: function (x, d) { return fmtNum(x, d == null ? 2 : d) + NBSP + '$'; },
    /** Se znaménkem: +520,00 $ / −120,00 $ */
    signedMoney: function (x, d) {
      var s = K.fmt.money(x, d);
      return (typeof x === 'number' && K.round(x, d == null ? 2 : d) > 0 ? '+' : '') + s;
    },
    signed: function (x, d) {
      var s = fmtNum(x, d);
      return (typeof x === 'number' && K.round(x, d == null ? 2 : d) > 0 ? '+' : '') + s;
    },
    /** Zlomek -> procenta: 0.125 -> "12,5 %" (d výchozí 1) */
    pct: function (frac, d) { return fmtNum(frac * 100, d == null ? 1 : d) + NBSP + '%'; },
    /** ISO datum "2027-06-18" -> "18. 6. 2027" (bez převodu časového pásma) */
    date: function (iso) {
      var p = String(iso || '').split('-');
      if (p.length !== 3) return String(iso || '');
      return (+p[2]) + '.' + NBSP + (+p[1]) + '.' + NBSP + p[0];
    },
    /** Převod uživatelského vstupu na číslo: "1 234,5 $" -> 1234.5 ; jinak NaN */
    parseNum: function (s) {
      if (typeof s === 'number') return s;
      s = String(s == null ? '' : s).trim().toLowerCase();
      s = s.replace(/[\s  ]/g, '').replace(/usd|kč|\$|%/g, '').replace(/−|–/g, '-');
      if (s.indexOf(',') >= 0 && s.indexOf('.') >= 0) s = s.replace(/\./g, '').replace(',', '.');
      else s = s.replace(',', '.');
      if (s === '' || s === '-' || s === '+') return NaN;
      if (!/^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/.test(s)) return NaN;
      return Number(s);
    }
  };

  /* ---------------- Datum ---------------- */
  /** Dnešní MÍSTNÍ datum jako "YYYY-MM-DD" (nikdy toISOString). */
  K.today = function (d) {
    d = d || new Date();
    var m = d.getMonth() + 1, day = d.getDate();
    return d.getFullYear() + '-' + (m < 10 ? '0' : '') + m + '-' + (day < 10 ? '0' : '') + day;
  };
  /** Počet dní mezi dvěma ISO daty (místně, bez UTC posunu). */
  K.daysBetween = function (isoA, isoB) {
    function parse(iso) { var p = iso.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
    return Math.round((parse(isoB) - parse(isoA)) / 86400000);
  };

  /* ---------------- DOM ---------------- */
  var SVGNS = 'http://www.w3.org/2000/svg';
  function append(el, c) {
    if (c == null || c === false) return;
    if (Array.isArray(c)) { c.forEach(function (x) { append(el, x); }); return; }
    el.appendChild(typeof c === 'object' && c.nodeType ? c : document.createTextNode(String(c)));
  }
  function setProps(el, props, isSvg) {
    if (!props) return;
    Object.keys(props).forEach(function (k) {
      var v = props[k];
      if (v == null || v === false) return;
      if (k === 'class') { if (isSvg) el.setAttribute('class', v); else el.className = v; }
      else if (k === 'text') el.textContent = v;
      else if (k === 'html') el.innerHTML = v; // POUZE důvěryhodný obsah z repozitáře
      else if (k === 'on') Object.keys(v).forEach(function (ev) { el.addEventListener(ev, v[ev]); });
      else if (k === 'style' && typeof v === 'object') Object.keys(v).forEach(function (s) { el.style.setProperty(s, v[s]); });
      else if (k === 'dataset') Object.keys(v).forEach(function (s) { el.dataset[s] = v[s]; });
      else if (!isSvg && (k === 'value' || k === 'checked' || k === 'disabled' || k === 'selected')) el[k] = v;
      else el.setAttribute(k, v === true ? '' : String(v));
    });
  }
  /** K.h('div', {class:'x', text:'…', on:{click:fn}}, child1, [child2, child3]) */
  K.h = function (tag, props) {
    var el = document.createElement(tag);
    setProps(el, props, false);
    for (var i = 2; i < arguments.length; i++) append(el, arguments[i]);
    return el;
  };
  /** Totéž pro SVG prvky. */
  K.svg = function (tag, props) {
    var el = document.createElementNS(SVGNS, tag);
    setProps(el, props, true);
    for (var i = 2; i < arguments.length; i++) append(el, arguments[i]);
    return el;
  };
  /** Escapování textu pro vložení do HTML/SVG řetězce. */
  K.esc = function (s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  };
  var uid = 0;
  K.uid = function (prefix) { uid += 1; return (prefix || 'k') + '-' + uid; };

  /* ---------------- Seedovaný RNG (mulberry32) ---------------- */
  K.hash = function (str) {
    str = String(str);
    var h = 2166136261 >>> 0;
    for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    return h >>> 0;
  };
  K.rng = function (seed) {
    var a = (typeof seed === 'string' ? K.hash(seed) : (seed >>> 0)) || 0x9e3779b9;
    function r() {
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }
    /** celé číslo v [lo, hi] včetně */
    r.int = function (lo, hi) { return lo + Math.floor(r() * (hi - lo + 1)); };
    /** náhodný prvek pole */
    r.pick = function (arr) { return arr[Math.floor(r() * arr.length)]; };
    /** číslo z mřížky lo, lo+step, …, hi (zaokrouhleno proti chybám plovoucí čárky) */
    r.step = function (lo, hi, step) {
      var n = Math.round((hi - lo) / step);
      return K.round(lo + r.int(0, n) * step, 8);
    };
    /** desetinné číslo v [lo, hi) zaokrouhlené na d míst */
    r.float = function (lo, hi, d) { return K.round(lo + r() * (hi - lo), d == null ? 2 : d); };
    /** zamíchaná kopie pole */
    r.shuffle = function (arr) {
      var b = arr.slice();
      for (var i = b.length - 1; i > 0; i--) { var j = Math.floor(r() * (i + 1)); var t = b[i]; b[i] = b[j]; b[j] = t; }
      return b;
    };
    return r;
  };

  /* ---------------- Sběrnice událostí ---------------- */
  var handlers = {};
  K.on = function (evt, fn) { (handlers[evt] = handlers[evt] || []).push(fn); return function () { K.off(evt, fn); }; };
  K.off = function (evt, fn) { handlers[evt] = (handlers[evt] || []).filter(function (f) { return f !== fn; }); };
  K.emit = function (evt, data) {
    (handlers[evt] || []).slice().forEach(function (fn) {
      try { fn(data); } catch (e) { console.error('[Kurz] handler ' + evt, e); }
    });
  };
})();
