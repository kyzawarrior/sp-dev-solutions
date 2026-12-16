/*
 * Kurz opcí — K.ctl: ovládací prvky a pomocníci pro widgety.
 *   slider   — popisek, živá hodnota, min/max/krok, formát, onInput (dotyková plocha 44 px)
 *   seg      — segmentový přepínač (tlačítka s aria-pressed)
 *   chips    — řada čipů (předvolby)
 *   stepper  — číselné pole − / vstup / + (inputmode="decimal", K.fmt.parseNum, omezení min/max)
 *   stats    — mřížka statistik (.stats/.stat) s aktualizací jen změněného textu
 *   frame    — sloučení překreslení do jednoho snímku (requestAnimationFrame)
 * Plus: num/oneOf (ošetření konfigurace), plural, days, tone, doneFn, icon, root.
 */
(function () {
  'use strict';
  var K = window.Kurz;
  if (!K) return;
  var h = K.h;
  var WIN = typeof window !== 'undefined' ? window : {};
  var raf = WIN.requestAnimationFrame ? WIN.requestAnimationFrame.bind(WIN) : function (f) { return setTimeout(f, 16); };
  var caf = WIN.cancelAnimationFrame ? WIN.cancelAnimationFrame.bind(WIN) : clearTimeout;

  /* ---------------- Ošetření vstupů z konfigurace ---------------- */
  /** Konečné číslo (i z řetězce "4,50"), jinak def; volitelně omezené na [lo, hi]. */
  function num(v, def, lo, hi) {
    var x = typeof v === 'number' ? v : (typeof v === 'string' && v.trim() !== '' ? K.fmt.parseNum(v) : NaN);
    if (typeof x !== 'number' || !isFinite(x)) x = def;
    if (typeof x !== 'number' || !isFinite(x)) return x;
    if (lo != null && x < lo) x = lo;
    if (hi != null && x > hi) x = hi;
    return x;
  }
  function oneOf(v, list, def) { return list.indexOf(v) >= 0 ? v : def; }
  function isObj(v) { return v != null && typeof v === 'object' && !Array.isArray(v); }
  /** Pole z konfigurace: pole → pole, jinak def. */
  function arr(v, def) { return Array.isArray(v) ? v : def; }
  function clone(v) { try { return JSON.parse(JSON.stringify(v)); } catch (e) { return v; } }
  function decimalsOf(step) {
    for (var d = 0; d < 6; d++) {
      var s = step * Math.pow(10, d);
      if (Math.abs(s - Math.round(s)) < 1e-7) return d;
    }
    return 6;
  }

  /* ---------------- Čeština ---------------- */
  /** Tvar podle počtu: plural(1,'den','dny','dní') → 'den'; 3 → 'dny'; 5 → 'dní'. */
  function plural(n, one, few, many) {
    var a = Math.abs(n);
    if (a === 1) return one;
    if (a >= 2 && a <= 4 && Math.floor(a) === a) return few;
    return many;
  }
  function days(n) { return K.fmt.short(n, 0) + K.NBSP + plural(n, 'den', 'dny', 'dní'); }
  function contracts(n) { return K.fmt.short(n, 0) + K.NBSP + plural(n, 'kontrakt', 'kontrakty', 'kontraktů'); }
  function shares(n) { return K.fmt.short(n, 0) + K.NBSP + plural(n, 'akcie', 'akcie', 'akcií'); }
  /** 4. pád (koupit/prodat …): 1 akcii, 2 akcie, 100 akcií. */
  function sharesAcc(n) { return K.fmt.short(n, 0) + K.NBSP + plural(n, 'akcii', 'akcie', 'akcií'); }
  /** Třída pro barvu zisku/ztráty: 'profit' | 'loss' | ''. */
  function tone(x, eps) {
    eps = eps == null ? 0.005 : eps;
    return x > eps ? 'profit' : (x < -eps ? 'loss' : '');
  }

  /* ---------------- Drobnosti ---------------- */
  function once(fn) {
    var called = false;
    return function () {
      if (called) return;
      called = true;
      try { if (typeof fn === 'function') fn(); } catch (e) { console.error('[Kurz] once', e); }
    };
  }
  /** ctx.done() nejvýše jednou (po první smysluplné interakci). */
  function doneFn(ctx) {
    return once(function () { if (ctx && typeof ctx.done === 'function') ctx.done(); });
  }
  /** Sloučí volání do jednoho za snímek: var fr = frame(update); fr.schedule(); */
  function frame(fn) {
    var id = 0;
    function run() { id = 0; fn(); }
    return {
      schedule: function () { if (!id) id = raf(run); },
      flush: function () { if (id) { caf(id); id = 0; } fn(); },
      cancel: function () { if (id) caf(id); id = 0; }
    };
  }

  var ICONS = {
    minus: 'M5 12h14',
    plus: 'M12 5v14M5 12h14',
    x: 'M6 6l12 12M18 6L6 18',
    check: 'M4.5 12.5l5 5L19.5 7',
    reset: 'M4 12a8 8 0 1 0 2.4-5.7M4 4v4.5h4.5',
    arrow: 'M5 12h14M13 6l6 6-6 6',
    trash: 'M5 7h14M10 7V4.5h4V7M7 7l1 13h8l1-13'
  };
  function icon(name, size) {
    var s = size || 20;
    return K.svg('svg', { class: 'w-icon', viewBox: '0 0 24 24', width: s, height: s, 'aria-hidden': 'true', focusable: 'false' },
      K.svg('path', { d: ICONS[name] || ICONS.plus, fill: 'none', stroke: 'currentColor', 'stroke-width': '2.2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
  }

  /** Kořen widgetu: <div class="w-root w-NAME"> v el (kontejner pro @container dotazy). */
  function root(el, name) {
    var r = h('div', { class: 'w-root w-' + name });
    if (el) el.appendChild(r);
    return r;
  }

  /** Nastaví text jen při změně (šetří DOM během tažení). */
  function setText(node, text, cls) {
    if (!node) return;
    text = text == null ? '' : String(text);
    if (node.textContent !== text) node.textContent = text;
    if (cls !== undefined) {
      var base = node.getAttribute('data-base-class');
      if (base == null) { base = node.className || ''; node.setAttribute('data-base-class', base); }
      var next = (base + (cls ? ' ' + cls : '')).trim();
      if (node.className !== next) node.className = next;
    }
  }

  /* ---------------- Posuvník ---------------- */
  /**
   * slider({label, min, max, step, value, format(v), onInput(v), onChange(v), hint, cls})
   * → {el, input, get(), set(v, silent), setRange(min, max, step), setLabel(text)}
   */
  function slider(o) {
    o = o || {};
    var id = K.uid('w-sl');
    var min = num(o.min, 0), max = num(o.max, 100), step = num(o.step, 1, 1e-9);
    if (!(max > min)) max = min + step;
    var fmt = typeof o.format === 'function' ? o.format : function (v) { return K.fmt.short(v); };
    var input = h('input', { type: 'range', id: id, min: String(min), max: String(max), step: String(step) });
    var out = h('output', { class: 'w-sl-v', for: id, 'aria-hidden': 'true' });
    var lab = h('label', { class: 'w-sl-l', for: id, text: o.label || '' });
    var el = h('div', { class: 'w-slider' + (o.cls ? ' ' + o.cls : '') }, h('div', { class: 'w-sl-head' }, lab, out), input);
    var hint = null;
    if (o.hint) { hint = h('div', { class: 'w-sl-hint', text: o.hint }); el.appendChild(hint); }
    var value = min;

    function fix(v) {
      v = num(v, min);
      v = Math.min(max, Math.max(min, v));
      var d = Math.max(decimalsOf(step), decimalsOf(min));
      return K.round(min + Math.round((v - min) / step) * step, d);
    }
    function show() {
      var s = fmt(value);
      setText(out, s);
      input.setAttribute('aria-valuetext', s);
    }
    function set(v, silent) {
      value = fix(v);
      input.value = String(value);
      show();
      if (!silent && typeof o.onInput === 'function') o.onInput(value);
    }
    input.addEventListener('input', function () {
      value = fix(Number(input.value));
      show();
      if (typeof o.onInput === 'function') o.onInput(value);
    });
    input.addEventListener('change', function () {
      if (typeof o.onChange === 'function') o.onChange(value);
    });
    set(o.value == null ? min : o.value, true);

    return {
      el: el, input: input,
      get: function () { return value; },
      set: set,
      setRange: function (lo, hi, st) {
        min = num(lo, min); max = num(hi, max); if (st != null) step = num(st, step, 1e-9);
        if (!(max > min)) max = min + step;
        input.min = String(min); input.max = String(max); input.step = String(step);
        set(value, true);
      },
      setLabel: function (t) { setText(lab, t); },
      setHint: function (t) { if (hint) setText(hint, t); },
      refresh: show
    };
  }

  /* ---------------- Segmentový přepínač ---------------- */
  /**
   * seg({label, options:[{value, label}], value, onChange(v), hideLabel})
   * → {el, get(), set(v, silent), buttons}
   */
  function seg(o) {
    o = o || {};
    var opts = arr(o.options, []);
    var group = h('div', { class: 'seg w-seg', role: 'group', 'aria-label': o.label || '' });
    var buttons = [];
    var value = o.value;
    opts.forEach(function (opt) {
      var b = h('button', { type: 'button', 'aria-pressed': 'false', text: opt.label });
      b.addEventListener('click', function () { set(opt.value); });
      b.addEventListener('keydown', function (e) {
        var i = buttons.indexOf(b), j = -1;
        if (e.key === 'ArrowRight') j = (i + 1) % buttons.length;
        else if (e.key === 'ArrowLeft') j = (i - 1 + buttons.length) % buttons.length;
        if (j >= 0) { e.preventDefault(); buttons[j].focus(); buttons[j].click(); }
      });
      buttons.push(b);
      group.appendChild(b);
    });
    var el = group;
    if (o.label && !o.hideLabel) {
      el = h('div', { class: 'w-ctl' }, h('span', { class: 'w-ctl-l', 'aria-hidden': 'true', text: o.label }), group);
    }
    function render() {
      opts.forEach(function (opt, i) { buttons[i].setAttribute('aria-pressed', opt.value === value ? 'true' : 'false'); });
    }
    function set(v, silent) {
      var changed = v !== value;
      value = v;
      render();
      if (!silent && typeof o.onChange === 'function') o.onChange(value, changed);
    }
    render();
    return { el: el, group: group, buttons: buttons, get: function () { return value; }, set: set };
  }

  /* ---------------- Čipy ---------------- */
  /**
   * chips({label, options:[{value, label}], value, onChange(v)}) — jeden vybraný (nebo žádný: value null)
   * → {el, get(), set(v, silent)}
   */
  function chips(o) {
    o = o || {};
    var opts = arr(o.options, []);
    var el = h('div', { class: 'chips w-chips', role: 'group', 'aria-label': o.label || '' });
    var buttons = [];
    var value = o.value == null ? null : o.value;
    opts.forEach(function (opt) {
      var b = h('button', { type: 'button', class: 'chip', 'aria-pressed': 'false', text: opt.label });
      b.addEventListener('click', function () { set(opt.value); });
      buttons.push(b);
      el.appendChild(b);
    });
    function render() {
      opts.forEach(function (opt, i) { buttons[i].setAttribute('aria-pressed', opt.value === value ? 'true' : 'false'); });
    }
    function set(v, silent) {
      value = v;
      render();
      if (!silent && typeof o.onChange === 'function') o.onChange(value);
    }
    render();
    return { el: el, buttons: buttons, get: function () { return value; }, set: set };
  }

  /* ---------------- Číselné pole s − / + ---------------- */
  /**
   * stepper({label, value, step, min, max, decimals, format(v), onChange(v), unit, inline})
   * inline:true = popisek vlevo, ovládání vpravo na jednom řádku (úspornější na telefonu)
   * Psaní: platné číslo v mezích se hned propíše (onChange), při opuštění pole se omezí a přeformátuje.
   * → {el, input, get(), set(v, silent)}
   */
  function stepper(o) {
    o = o || {};
    var id = K.uid('w-st');
    var step = num(o.step, 1, 1e-9);
    var min = num(o.min, -Infinity), max = num(o.max, Infinity);
    var dec = o.decimals != null ? o.decimals : decimalsOf(step);
    var fmt = typeof o.format === 'function' ? o.format : function (v) { return K.fmt.num(v, dec); };
    var label = o.label || '';
    var input = h('input', {
      type: 'text', id: id, class: 'w-st-in', inputmode: 'decimal', autocomplete: 'off',
      autocapitalize: 'off', spellcheck: 'false', enterkeyhint: 'done'
    });
    var minus = h('button', { type: 'button', class: 'w-st-btn', 'aria-label': 'Méně: ' + label, 'aria-controls': id }, icon('minus'));
    var plus = h('button', { type: 'button', class: 'w-st-btn', 'aria-label': 'Více: ' + label, 'aria-controls': id }, icon('plus'));
    var row = h('div', { class: 'w-st-row' }, minus, input);
    if (o.unit) row.appendChild(h('span', { class: 'w-st-unit', 'aria-hidden': 'true', text: o.unit }));
    row.appendChild(plus);
    var el = h('div', { class: 'w-stepper' + (o.inline ? ' is-inline' : '') }, h('label', { class: 'w-st-l', for: id, text: label }), row);
    var value = num(o.value, isFinite(min) ? min : 0);

    function fix(v) {
      v = Math.min(max, Math.max(min, v));
      return K.round(v, Math.max(dec, decimalsOf(step)));
    }
    /* šířka pole (v ch) u řádkové varianty: výchozí 6 znaků, u delších hodnot se pole rozšíří (nikdy nezúží) */
    var chars = 6;
    function fit(text) {
      var n = Math.min(14, String(text).length);
      if (n > chars) { chars = n; el.style.setProperty('--w-st-ch', String(chars)); }
    }
    function render() {
      input.value = fmt(value);
      fit(input.value);
      input.removeAttribute('aria-invalid');
      minus.setAttribute('aria-disabled', value <= min + 1e-9 ? 'true' : 'false');
      plus.setAttribute('aria-disabled', value >= max - 1e-9 ? 'true' : 'false');
    }
    function commit(v, silent) {
      var nv = fix(v);
      var changed = nv !== value;
      value = nv;
      render();
      if (changed && !silent && typeof o.onChange === 'function') o.onChange(value);
    }
    function bump(dir) {
      var cur = K.fmt.parseNum(input.value);
      var base = isFinite(cur) ? fix(cur) : value;
      commit(base + dir * step);
    }
    minus.addEventListener('click', function () { if (minus.getAttribute('aria-disabled') !== 'true') bump(-1); });
    plus.addEventListener('click', function () { if (plus.getAttribute('aria-disabled') !== 'true') bump(1); });
    input.addEventListener('input', function () {
      fit(input.value);
      var v = K.fmt.parseNum(input.value);
      if (isFinite(v) && v >= min - 1e-9 && v <= max + 1e-9) {
        input.removeAttribute('aria-invalid');
        var nv = fix(v);
        if (nv !== value) { value = nv; if (typeof o.onChange === 'function') o.onChange(value); }
      } else if (input.value.trim() !== '') {
        input.setAttribute('aria-invalid', 'true');
      }
    });
    input.addEventListener('change', function () {
      var v = K.fmt.parseNum(input.value);
      if (isFinite(v)) commit(v); else render();
    });
    input.addEventListener('blur', function () {
      var v = K.fmt.parseNum(input.value);
      if (isFinite(v)) commit(v); else render();
    });
    input.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowUp') { e.preventDefault(); bump(1); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); bump(-1); }
      else if (e.key === 'Enter') {
        var v = K.fmt.parseNum(input.value);
        if (isFinite(v)) commit(v); else render();
      }
    });
    value = fix(value);
    render();
    return {
      el: el, input: input,
      get: function () { return value; },
      set: function (v, silent) { commit(num(v, value), silent); },
      setRange: function (lo, hi) { min = num(lo, min); max = num(hi, max); commit(value, true); }
    };
  }

  /* ---------------- Mřížka statistik ---------------- */
  /**
   * stats([{key, label, sub?}], cls) → {el, set(key, text, toneClass), label(key, text), sub(key, text), show(key, bool)}
   */
  /** Přibližná šířka textu v šířkách číslice (úzké znaky ~0,45, široké ~1,5). */
  function textUnits(str) {
    var u = 0;
    for (var i = 0; i < str.length; i++) {
      var c = str.charAt(i);
      if (/[\s\u00a0\u202f,.:;'’!|()\[\]ilIíjf\/]/.test(c)) u += 0.45;
      else if (/[%mwMWŠ@]/.test(c)) u += 1.55;
      else u += 1;
    }
    return u;
  }

  function stats(items, cls) {
    var el = h('div', { class: 'stats w-stats' + (cls ? ' ' + cls : '') });
    var map = {};
    arr(items, []).forEach(function (it) {
      var k = h('span', { class: 'k', text: it.label || '' });
      var v = h('span', { class: 'v' });
      var box = h('div', { class: 'stat' + (it.cls ? ' ' + it.cls : '') }, k, v);
      var sub = null;
      if (it.sub != null) { sub = h('span', { class: 'w-stat-sub', text: it.sub }); box.appendChild(sub); }
      map[it.key] = { box: box, k: k, v: v, sub: sub };
      el.appendChild(box);
    });
    return {
      el: el,
      /* Dlouhá hodnota (např. −10 100,00 $) nesmí zalomit číslo uprostřed: --w-len je její
       * přibližná šířka v číslicích a CSS podle ní a šířky dlaždice (cqi) zmenší písmo.
       * is-long je záloha pro prohlížeče bez jednotek cqi. */
      set: function (key, text, t) {
        var m = map[key];
        if (!m) return;
        var str = String(text == null ? '' : text);
        setText(m.v, str, (t || '') + (str.length > 11 ? ' is-long' : ''));
        /* rozhoduje nejdelší nezalomitelný úsek: „93,15 $ a 106,85 $“ se smí zalomit u „a“ */
        var len = 0;
        str.split(/[ \t\n]+/).forEach(function (part) { len = Math.max(len, textUnits(part)); });
        len = K.round(len, 2);
        if (m.len !== len) { m.len = len; m.v.style.setProperty('--w-len', String(Math.max(len, 1))); }
      },
      label: function (key, text) { var m = map[key]; if (m) setText(m.k, text); },
      sub: function (key, text) {
        var m = map[key];
        if (!m) return;
        if (!m.sub) { m.sub = h('span', { class: 'w-stat-sub' }); m.box.appendChild(m.sub); }
        setText(m.sub, text);
      },
      show: function (key, on) { var m = map[key]; if (m) m.box.hidden = !on; },
      node: function (key) { return map[key] ? map[key].v : null; }
    };
  }

  K.ctl = {
    num: num, oneOf: oneOf, isObj: isObj, arr: arr, clone: clone, decimalsOf: decimalsOf,
    plural: plural, days: days, contracts: contracts, shares: shares, sharesAcc: sharesAcc, tone: tone,
    once: once, doneFn: doneFn, frame: frame, icon: icon, root: root, setText: setText,
    slider: slider, seg: seg, chips: chips, stepper: stepper, stats: stats
  };
})();
