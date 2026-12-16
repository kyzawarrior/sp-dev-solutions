/*
 * Kurz opcí — UI primitiva (K.ui: ikony, dialogy, list s pojmem) a vykreslování bloků lekce (K.blocks, SPEC §4.3).
 */
(function () {
  'use strict';
  var K = window.Kurz;
  var h = K.h;

  /* ================= Ikony (inline SVG, stroke = currentColor) ================= */
  var ICONS = {
    back: '<path d="M19 12H5M12 19l-7-7 7-7"/>',
    next: '<path d="M5 12h14M12 5l7 7-7 7"/>',
    close: '<path d="M18 6 6 18M6 6l12 12"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    lab: '<path d="M9 3h6M10 3v6.5L4.6 18.6A1.6 1.6 0 0 0 6 21h12a1.6 1.6 0 0 0 1.4-2.4L14 9.5V3"/><path d="M7.5 15h9"/>',
    book: '<path d="M2 4h6a4 4 0 0 1 4 4v13a3 3 0 0 0-3-3H2z"/><path d="M22 4h-6a4 4 0 0 0-4 4v13a3 3 0 0 1 3-3h7z"/>',
    repeat: '<path d="M3 12a9 9 0 0 1 15-6.7L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-15 6.7L3 16"/><path d="M3 21v-5h5"/>',
    sliders: '<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/>',
    map: '<path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2z"/><path d="M9 4v14M15 6v14"/>',
    tip: '<path d="M9 18h6M10 22h4"/><path d="M12 2a7 7 0 0 0-4 12.7c.6.5 1 1.2 1 2V17h6v-.3c0-.8.4-1.5 1-2A7 7 0 0 0 12 2z"/>',
    warn: '<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 16v-5M12 8h.01"/>',
    example: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
    key: '<circle cx="7.5" cy="15.5" r="4.5"/><path d="m10.7 12.3 9.8-9.8M17 6l3 3M14.5 8.5l2 2"/>',
    copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/>',
    flag: '<path d="M5 22V4M5 4h11l-2 4 2 4H5"/>',
    play: '<path d="M7 4v16l13-8z"/>',
    pointer: '<path d="m9 9 5 12 1.8-5.2L21 14z"/><path d="M7.2 2.2 8 5.1M5.1 8l-2.9-.8M14 4.1 12 6M6 12l-1.9 2"/>',
    chevron: '<path d="m6 9 6 6 6-6"/>',
    target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>'
  };
  function icon(name, size, cls) {
    var s = K.svg('svg', { viewBox: '0 0 24 24', width: size || 20, height: size || 20, fill: 'none', stroke: 'currentColor',
      'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true', focusable: 'false',
      class: 'ico' + (cls ? ' ' + cls : '') });
    s.innerHTML = ICONS[name] || '';
    return s;
  }

  /** Česká množná čísla: plural(3, 'lekce', 'lekce', 'lekcí') */
  function plural(n, one, few, many) {
    var a = Math.abs(n);
    if (a === 1) return one;
    if (a >= 2 && a <= 4 && Math.floor(a) === a) return few;
    return many;
  }
  function textOf(html) {
    var d = document.createElement('div');
    d.innerHTML = String(html == null ? '' : html);
    return (d.textContent || '').replace(/\s+/g, ' ').trim();
  }

  /* ================= Dvojité klepnutí ================= */
  /*
   * Druhé klepnutí rychlého dvojkliku nesmí „propadnout“ na obsah, který otevřelo to první
   * (přeskočený krok lekce, předvybraná odpověď v další otázce, hned zavřený list s pojmem).
   * Zahodí se jen klepnutí, které přijde do 500 ms po předchozím, když se mezitím vyměnil obsah
   * (K.ui.swapped), a jde o druhé kliknutí dvojkliku (detail > 1) nebo o dotyk skoro na stejném místě.
   * Klávesnice (detail 0), jednotlivá kliknutí myší a dvojklik bez výměny obsahu (např. „+“) projdou.
   */
  var swapAt = -1, lastClick = null, lastPointer = '';
  function now() { return window.performance && performance.now ? performance.now() : Date.now(); }
  function swapped() { swapAt = now(); }
  document.addEventListener('pointerdown', function (e) { lastPointer = e.pointerType || ''; }, true);
  document.addEventListener('click', function (e) {
    if (!e.isTrusted) return;
    var t = now(), prev = lastClick;
    if (prev && e.detail && swapAt >= prev.t && t - prev.t < 500) {
      var near = Math.abs(e.clientX - prev.x) <= 40 && Math.abs(e.clientY - prev.y) <= 40;
      if (e.detail > 1 || (near && lastPointer !== 'mouse')) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }
    }
    lastClick = { x: e.clientX, y: e.clientY, t: t };
  }, true);

  /* ================= Dialogy (modální, s pastí na fokus) ================= */
  var open = [];
  function appRoot() { return document.getElementById('app'); }
  function focusables(root) {
    return Array.prototype.slice.call(root.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'))
      .filter(function (el) { return el.offsetParent !== null || el === document.activeElement; });
  }
  function onKey(e) {
    var top = open[open.length - 1];
    if (!top) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); top.close(); return; }
    if (e.key === 'Tab') {
      var f = focusables(top.box);
      if (!f.length) { e.preventDefault(); top.box.focus(); return; }
      var first = f[0], last = f[f.length - 1];
      if (e.shiftKey && (document.activeElement === first || !top.box.contains(document.activeElement))) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && (document.activeElement === last || !top.box.contains(document.activeElement))) { e.preventDefault(); first.focus(); }
    }
  }
  /**
   * K.ui.dialog({title, body, actions:[{label, kind:'primary'|'ghost'|'danger', value, href}], sheet, role, initial:'first'|'last'|el, onClose(value)})
   */
  function dialog(o) {
    o = o || {};
    var opener = document.activeElement;
    var tid = K.uid('dlg');
    var closeBtn = h('button', { type: 'button', class: 'icon-btn dlg-x', 'aria-label': 'Zavřít' }, icon('close', 22));
    var acts = (o.actions || []).map(function (a) {
      var cls = 'btn ' + (a.kind === 'primary' ? 'btn-primary' : a.kind === 'danger' ? 'btn-danger' : 'btn-ghost');
      if (a.href) return h('a', { class: cls, href: a.href, on: { click: function () { api.close(a.value); } } }, a.label);
      return h('button', { type: 'button', class: cls, on: { click: function () { api.close(a.value); } } }, a.label);
    });
    var box = h('div', { class: 'dlg' + (o.sheet ? ' dlg-sheet' : ''), role: o.role || 'dialog', 'aria-modal': 'true', 'aria-labelledby': tid, tabindex: '-1' },
      o.sheet ? h('div', { class: 'dlg-grab', 'aria-hidden': 'true' }) : null,
      h('div', { class: 'dlg-head' }, h('h2', { id: tid, class: 'dlg-title', text: o.title || '' }), closeBtn),
      h('div', { class: 'dlg-body' }, o.body || null),
      acts.length ? h('div', { class: 'dlg-actions' }, acts) : null);
    var overlay = h('div', { class: 'overlay' + (o.sheet ? ' overlay-sheet' : '') }, box);
    var closed = false;
    var api = {
      box: box,
      close: function (value) {
        if (closed) return;
        closed = true;
        overlay.remove();
        open.splice(open.indexOf(api), 1);
        if (!open.length) {
          document.removeEventListener('keydown', onKey, true);
          var app = appRoot();
          if (app) { app.inert = false; app.removeAttribute('aria-hidden'); }
          document.documentElement.classList.remove('has-dialog');
        }
        swapped();
        if (o.returnFocus !== false && opener && opener.focus && document.contains(opener)) {
          try { opener.focus({ preventScroll: true }); } catch (e) { /* ignoruj */ }
        }
        if (o.onClose) o.onClose(value);
      }
    };
    closeBtn.addEventListener('click', function () { api.close(); });
    overlay.addEventListener('click', function (e) { if (e.target === overlay) api.close(); });
    if (!open.length) document.addEventListener('keydown', onKey, true);
    open.push(api);
    var app = appRoot();
    if (app) { app.inert = true; app.setAttribute('aria-hidden', 'true'); }
    document.documentElement.classList.add('has-dialog');
    document.body.appendChild(overlay);
    swapped();
    // výchozí fokus: první akce (u potvrzení bezpečné „Zrušit“); 'box' = celý dialog (čtečka přečte obsah)
    var target = o.initial === 'box' ? box : o.initial === 'last' ? acts[acts.length - 1] : (o.initial && o.initial.nodeType ? o.initial : (acts[0] || closeBtn));
    try { (target || box).focus({ preventScroll: true }); } catch (e) { box.focus(); }
    return api;
  }
  /** Potvrzovací dialog v stránce (nikdy confirm()). Vrací Promise<boolean>. */
  function confirmDlg(o) {
    return new Promise(function (resolve) {
      dialog({
        title: o.title, role: 'alertdialog',
        body: o.text ? h('p', { text: o.text }) : null,
        actions: [{ label: o.cancel || 'Zrušit', kind: 'ghost', value: false }, { label: o.ok || 'Potvrdit', kind: o.danger ? 'danger' : 'primary', value: true }],
        onClose: function (v) { resolve(v === true); }
      });
    });
  }
  function closeAll() { open.slice().reverse().forEach(function (d) { d.close(); }); }

  /* ================= Pojmy ze slovníku (bottom sheet) ================= */
  /** Anglický název ukaž jen tehdy, když už není v závorce v českém názvu. */
  function showEn(t) {
    if (!t || !t.en) return false;
    return textOf(t.term || '').toLowerCase().indexOf(String(t.en).toLowerCase()) < 0;
  }
  var glossaryFocus = null;
  function moduleOfTerm(t) {
    var m = t && t.module ? K.getModule(t.module) : null;
    return m;
  }
  function openTerm(id, opener) {
    var t = K.terms[id];
    if (!t) return null;
    var body = [];
    if (showEn(t)) body.push(h('p', { class: 'term-en' }, 'anglicky ', h('span', { lang: 'en', text: t.en })));
    body.push(h('div', { class: 'term-def', html: t.def || '' }));
    var m = moduleOfTerm(t);
    var actions = [{ label: 'Otevřít ve slovníku', kind: 'ghost', href: '#slovnik', value: 'gl' }];
    var d = dialog({
      title: textOf(t.term || id), sheet: true, body: body, actions: actions,
      initial: 'box',
      onClose: function (v) { if (v === 'gl') glossaryFocus = id; }
    });
    if (m) {
      var p = h('p', { class: 'term-mod' }, 'Probírá se v lekci ', h('a', { href: '#lekce-' + m.id, text: m.title, on: { click: function () { d.close(); } } }), '.');
      d.box.querySelector('.dlg-body').appendChild(p);
    }
    return d;
  }
  function enhanceTerms(root) {
    if (!root || !root.querySelectorAll) return;
    root.querySelectorAll('.term[data-term]').forEach(function (el) {
      var id = el.getAttribute('data-term');
      if (!K.terms[id]) { el.classList.remove('term'); el.classList.add('term-off'); return; }
      if (el.getAttribute('role') === 'button') return;
      el.setAttribute('role', 'button');
      el.setAttribute('tabindex', '0');
      el.setAttribute('aria-haspopup', 'dialog');
    });
  }
  document.addEventListener('click', function (e) {
    var el = e.target && e.target.closest ? e.target.closest('.term[data-term]') : null;
    if (!el || !K.terms[el.getAttribute('data-term')]) return;
    e.preventDefault();
    openTerm(el.getAttribute('data-term'), el);
  });
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    var el = e.target;
    if (!el || !el.classList || !el.classList.contains('term') || el.getAttribute('role') !== 'button') return;
    e.preventDefault();
    openTerm(el.getAttribute('data-term'), el);
  });

  /* ================= Widgety ================= */
  function clone(v) {
    if (Array.isArray(v)) return v.map(clone);
    if (v && typeof v === 'object') {
      if (v.nodeType || v instanceof Date) return v;
      var o = {};
      Object.keys(v).forEach(function (k) { o[k] = clone(v[k]); });
      return o;
    }
    return v;
  }
  function placeholder() {
    return h('div', { class: 'widget-ph' }, icon('pointer', 28), h('p', { text: 'Interaktivní prvek se připravuje' }));
  }
  function errorBox() {
    return h('div', { class: 'widget-err', role: 'status' }, icon('warn', 22),
      h('p', { text: 'Tenhle interaktivní prvek se nepodařilo spustit. Zbytek stránky funguje dál.' }));
  }
  /** Bezpečné připojení widgetu. Vrací {destroy(), ok, missing, failed}. */
  function mountWidget(el, name, config, ctx) {
    var def = K.widgetTypes[name];
    if (!def || typeof def.mount !== 'function') {
      el.replaceChildren(placeholder());
      el.classList.add('is-missing');
      return { destroy: function () {}, missing: true };
    }
    var inst = null;
    try { inst = def.mount(el, clone(config || {}), ctx); }
    catch (e) {
      console.error('[Kurz] widget „' + name + '“ selhal při připojení', e);
      el.replaceChildren(errorBox());
      el.classList.add('is-failed');
      return { destroy: function () {}, failed: true };
    }
    return {
      ok: true,
      destroy: function () {
        if (inst && typeof inst.destroy === 'function') {
          try { inst.destroy(); } catch (e) { console.warn('[Kurz] widget „' + name + '“ destroy selhal', e); }
        }
      }
    };
  }

  /* ================= Bloky ================= */
  var CALLOUTS = {
    tip: { title: 'Tip', icon: 'tip' },
    warn: { title: 'Pozor', icon: 'warn' },
    example: { title: 'Příklad', icon: 'example' },
    info: { title: 'Pro zajímavost', icon: 'info' },
    key: { title: 'Zapamatuj si', icon: 'key' }
  };

  function ensureMod(p, id) {
    if (!p.mods[id]) p.mods[id] = { seen: [], tried: [], checks: {}, started: null, lastStep: 0 };
    return p.mods[id];
  }

  var R = {
    text: function (b) { return h('div', { class: 'b b-text', html: b.html || '' }); },

    callout: function (b) {
      var v = CALLOUTS[b.variant] ? b.variant : 'info';
      return h('div', { class: 'b b-callout callout-' + v, role: 'note' },
        h('p', { class: 'callout-title' }, icon(CALLOUTS[v].icon, 20), h('span', { html: b.title || CALLOUTS[v].title })),
        h('div', { class: 'callout-body', html: b.html || '' }));
    },

    keyterms: function (b) {
      return h('dl', { class: 'b b-keyterms' }, (b.items || []).map(function (it) {
        return h('div', { class: 'kt' }, h('dt', { html: it.term || '' }), h('dd', { html: it.def || '' }));
      }));
    },

    table: function (b) {
      var head = b.head || [], rows = b.rows || [], num = Array.isArray(b.num) ? b.num : [];
      var labels = head.map(textOf);
      var t = h('table', { class: b.stack ? 'stack' : null });
      if (head.length) {
        t.appendChild(h('thead', null, h('tr', null, head.map(function (x, j) {
          return h('th', { scope: 'col', class: num.indexOf(j) >= 0 ? 'n' : null, html: String(x) });
        }))));
      }
      t.appendChild(h('tbody', null, rows.map(function (r) {
        return h('tr', null, (r || []).map(function (c, j) {
          var td = h('td', { class: num.indexOf(j) >= 0 ? 'n' : null, html: c == null ? '' : String(c) });
          if (b.stack && labels[j]) td.setAttribute('data-l', labels[j]);
          return td;
        }));
      })));
      var capId = b.caption ? K.uid('cap') : null;
      var wrap = h('div', { class: 'scroll', tabindex: '0', role: 'region', 'aria-label': b.caption ? textOf(b.caption) : 'Tabulka' }, t);
      return h('figure', { class: 'b b-table' + (b.stack ? ' is-stack' : '') },
        b.caption ? h('figcaption', { id: capId, html: b.caption }) : null,
        wrap,
        b.note ? h('p', { class: 'b-note', html: b.note }) : null);
    },

    check: function (b, ctx, idx) {
      var k = ctx.step + '-' + idx;
      var slot = h('div', { class: 'b-check-q' });
      var card = h('section', { class: 'b b-check', 'aria-label': 'Ověř si' },
        h('p', { class: 'b-check-title' }, icon('target', 20), h('span', { text: 'Ověř si' })), slot);
      var seed = K.hash((ctx.moduleId || 'x') + ':' + k);
      function build(focus) {
        var inst = K.quiz.make(b.question, seed, { mid: ctx.moduleId, qid: 'check-' + k });
        if (!inst) { slot.replaceChildren(h('p', { class: 'muted', text: 'Tuhle otázku se nepodařilo načíst.' })); return; }
        var api = K.quiz.renderQuestion(inst, {
          heading: 'p',
          onCheck: function (ok) {
            if (ctx.moduleId) K.store.update(function (p) { ensureMod(p, ctx.moduleId).checks[k] = ok ? 1 : 0; });
            enhanceTerms(api.el);
            if (!ok) {
              api.after.appendChild(h('button', { type: 'button', class: 'btn btn-ghost btn-s', text: 'Zkusit znovu',
                on: { click: function () { build(true); } } }));
            }
          }
        });
        slot.replaceChildren(api.el);
        enhanceTerms(api.el);
        if (focus) { swapped(); api.focusFirst(); }
      }
      build(false);
      return card;
    },

    reveal: function (b) {
      return h('details', { class: 'b b-reveal' },
        h('summary', null, h('span', { text: b.label || 'Ukaž výpočet' }), icon('chevron', 20, 'reveal-chev')),
        h('div', { class: 'reveal-body', html: b.html || '' }));
    },

    steps: function (b) {
      return h('ol', { class: 'b b-steps', role: 'list' }, (b.items || []).map(function (x, i) {
        return h('li', null, h('span', { class: 'b-steps-n', 'aria-hidden': 'true', text: String(i + 1) }), h('div', { class: 'b-steps-body', html: x }));
      }));
    },

    compare: function (b) {
      var items = b.items || [];
      return h('div', { class: 'b b-compare cols-' + Math.min(3, Math.max(2, items.length)) }, items.map(function (it) {
        return h('section', { class: 'compare-item' }, h('h3', { html: it.title || '' }), h('div', { html: it.html || '' }));
      }));
    },

    formula: function (b) {
      return h('div', { class: 'b b-formula' }, h('p', { class: 'formula', html: b.html || '' }),
        b.note ? h('p', { class: 'formula-note', html: b.note }) : null);
    },

    widget: function (b, ctx, idx) {
      var k = ctx.step + '-' + idx;
      var el = h('div', { class: 'widget' });
      var tried = h('p', { class: 'widget-tried', hidden: true }, icon('check', 16), h('span', { text: 'Vyzkoušeno' }));
      var fig = h('figure', { class: 'b b-widget widget-card', dataset: { widget: String(b.name || '') } },
        el,
        h('figcaption', { class: 'widget-foot' }, b.caption ? h('span', { class: 'widget-cap', html: b.caption }) : null, tried));
      var mid = ctx.moduleId;
      if (mid && K.prog.rec(mid).tried.indexOf(k) >= 0) tried.hidden = false;
      var doneOnce = false;
      ctx.queue.push(function () {
        var wctx = {
          id: (mid || 'w') + '-' + k,
          moduleId: mid || null,
          compact: false,
          done: function () {
            if (doneOnce) return;
            doneOnce = true;
            tried.hidden = false;
            if (mid) K.store.update(function (p) { var m = ensureMod(p, mid); if (m.tried.indexOf(k) < 0) m.tried.push(k); });
          }
        };
        var handle = mountWidget(el, String(b.name || ''), b.config, wctx);
        ctx.handles.push(handle);
      });
      return fig;
    }
  };

  /**
   * Vykreslí bloky kroku. ctx = {moduleId, step}. Vrací {el, mount(), destroy()}:
   * mount() připojí widgety (volat až po vložení do dokumentu), destroy() je uklidí.
   */
  function render(blocks, ctx) {
    ctx = Object.assign({ moduleId: null, step: 0 }, ctx || {});
    ctx.queue = [];
    ctx.handles = [];
    var el = h('div', { class: 'blocks' });
    (blocks || []).forEach(function (b, i) {
      if (!b || !R[b.type]) { console.warn('[Kurz] neznámý typ bloku', b && b.type); return; }
      try { el.appendChild(R[b.type](b, ctx, i + 1)); }
      catch (e) {
        console.error('[Kurz] blok ' + b.type + ' selhal', e);
        el.appendChild(h('div', { class: 'widget-err', role: 'status' }, icon('warn', 22), h('p', { text: 'Tahle část lekce se nepodařila zobrazit.' })));
      }
    });
    enhanceTerms(el);
    return {
      el: el,
      mount: function () { var q = ctx.queue.splice(0); q.forEach(function (fn) { fn(); }); },
      destroy: function () { ctx.handles.splice(0).forEach(function (hd) { hd.destroy(); }); }
    };
  }

  K.ui = {
    icon: icon,
    plural: plural,
    textOf: textOf,
    swapped: swapped,
    dialog: dialog,
    confirm: confirmDlg,
    closeAll: closeAll,
    openTerm: openTerm,
    showEn: showEn,
    takeGlossaryFocus: function () { var g = glossaryFocus; glossaryFocus = null; return g; }
  };
  K.blocks = {
    render: render,
    enhanceTerms: enhanceTerms,
    mountWidget: mountWidget,
    ensureMod: ensureMod,
    clone: clone,
    types: Object.keys(R)
  };
})();
