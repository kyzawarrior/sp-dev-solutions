/*
 * Kurz opcí — kvízy (SPEC §4.4, §6): losování otázek se seedem, generované otázky,
 * míchání možností, hodnocení a komponenta jedné otázky (sdílí ji mini-test i bloky „Ověř si“).
 */
(function () {
  'use strict';
  var K = window.Kurz;
  var h = K.h;
  var NBSP = ' ';
  var MINUS = K.MINUS || '−';

  var TYPES = { single: 1, multi: 1, tf: 1, num: 1 };

  function isCalc(q) { return !!q && (q.type === 'num' || q.type === 'gen'); }
  function passMark(total) { return Math.max(1, Math.ceil(total * 0.8 - 1e-9)); }
  function key(mid, qid) { return mid + ':' + qid; }
  function seedFor(base, mid, qid, i) { return K.hash(String(base) + '|' + mid + '|' + qid + '|' + (i || 0)); }

  function poolOf(m) { return K.prog ? K.prog.pool(m) : ((m && m.quiz && m.quiz.pool) || []); }
  function findQuestion(mid, qid) {
    var m = K.getModule(mid);
    if (!m) return null;
    var p = poolOf(m);
    for (var i = 0; i < p.length; i++) if (p[i].id === qid) return p[i];
    return null;
  }

  /** Zkontroluje tvar konkrétní (ne-gen) otázky. */
  function valid(q) {
    if (!q || !TYPES[q.type] || typeof q.q !== 'string' || !q.q) return false;
    if (q.type === 'single') return Array.isArray(q.options) && q.options.length >= 2 && Number.isInteger(q.answer) && q.answer >= 0 && q.answer < q.options.length;
    if (q.type === 'multi') return Array.isArray(q.options) && q.options.length >= 2 && Array.isArray(q.answers) && q.answers.length > 0 &&
      q.answers.every(function (a) { return Number.isInteger(a) && a >= 0 && a < q.options.length; });
    if (q.type === 'tf') return typeof q.answer === 'boolean';
    if (q.type === 'num') return typeof q.answer === 'number' && isFinite(q.answer);
    return false;
  }

  /**
   * Z otázky (i typu gen) udělá konkrétní instanci s promíchanými možnostmi.
   * meta = {mid, qid}. Vrací null, když otázka není platná nebo gen selže.
   */
  function make(src, seed, meta) {
    meta = meta || {};
    if (!src) return null;
    var rnd = K.rng(seed >>> 0);
    var q = src;
    if (src.type === 'gen') {
      if (typeof src.gen !== 'function') return null;
      try { q = src.gen(rnd, K); }
      catch (e) { console.warn('[Kurz] gen otázky ' + (meta.mid || '') + ':' + (meta.qid || src.id) + ' selhal', e); return null; }
    }
    if (!valid(q)) { console.warn('[Kurz] neplatná otázka ' + (meta.mid || '') + ':' + (meta.qid || src.id)); return null; }
    var inst = {
      mid: meta.mid || null, qid: meta.qid || src.id || null, seed: seed >>> 0,
      type: q.type, q: q.q, explain: typeof q.explain === 'string' ? q.explain : '',
      unit: typeof q.unit === 'string' ? q.unit : '', tol: typeof q.tol === 'number' && q.tol >= 0 ? q.tol : 0.01
    };
    if (q.type === 'single' || q.type === 'multi') {
      var order = rnd.shuffle(q.options.map(function (_, i) { return i; }));
      inst.options = order.map(function (i) { return String(q.options[i]); });
      if (q.type === 'single') inst.answer = order.indexOf(q.answer);
      else inst.answers = q.answers.map(function (a) { return order.indexOf(a); }).sort(function (a, b) { return a - b; });
    } else if (q.type === 'tf') inst.answer = q.answer === true;
    else inst.answer = q.answer;
    return inst;
  }

  function instantiate(mid, qid, seed) { return make(findQuestion(mid, qid), seed, { mid: mid, qid: qid }); }

  /**
   * Vylosuje n otázek modulu. Aspoň jedna výpočetní (num/gen), pokud v poolu je.
   * Vrací položky {m, q, s} (modul, id otázky, seed) — dají se uložit a znovu sestavit.
   */
  function drawModule(m, n, seed, opts) {
    opts = opts || {};
    var pool = poolOf(m);
    var rnd = K.rng(seed >>> 0);
    var order = rnd.shuffle(pool);
    var out = [], used = {};
    function take(q, i) {
      if (used[q.id]) return false;
      var it = { m: m.id, q: q.id, s: seedFor(seed, m.id, q.id, i) };
      if (!instantiate(it.m, it.q, it.s)) return false;
      used[q.id] = 1;
      out.push(it);
      return true;
    }
    for (var i = 0; i < order.length && out.length < n; i++) take(order[i], i);
    if (opts.needCalc !== false && out.length && !out.some(function (it) { return isCalc(findQuestion(it.m, it.q)); })) {
      for (var j = 0; j < order.length; j++) {
        var c = order[j];
        if (!isCalc(c) || used[c.id]) continue;
        var it = { m: m.id, q: c.id, s: seedFor(seed, m.id, c.id, j) };
        if (!instantiate(it.m, it.q, it.s)) continue;
        var pos = rnd.int(0, out.length - 1);
        delete used[out[pos].q];
        out[pos] = it;
        used[c.id] = 1;
        break;
      }
    }
    return out;
  }

  /** Závěrečný test: 2 otázky z každé lekce (v pořadí lekcí). */
  function drawFinal(seed, per) {
    per = per || 2;
    var out = [];
    (K.modules || []).forEach(function (m, i) {
      out = out.concat(drawModule(m, per, (seed + (i + 1) * 104729) >>> 0, { needCalc: false }));
    });
    return out;
  }

  /**
   * Procvičování: až 10 otázek ze seznamu chyb; když je prázdný, náhodný mix ze splněných lekcí.
   * Vrací {mode:'wrong'|'mix'|'none', items}.
   */
  function drawPractice(seed, max) {
    max = max || 10;
    var rnd = K.rng(seed >>> 0);
    var wrong = K.prog ? K.prog.wrongList() : [];
    var items = [];
    if (wrong.length) {
      wrong.slice(0, max).forEach(function (w, i) {
        var it = { m: w.mid, q: w.qid, s: seedFor(seed, w.mid, w.qid, i) };
        if (instantiate(it.m, it.q, it.s)) items.push(it);
      });
      if (items.length) return { mode: 'wrong', items: rnd.shuffle(items) };
    }
    var done = (K.modules || []).filter(function (m) { return K.prog && K.prog.passed(m) && poolOf(m).length; });
    if (!done.length) return { mode: 'none', items: [] };
    // round-robin přes splněné lekce, ať je mix pestrý
    var queues = done.map(function (m) { return rnd.shuffle(poolOf(m)).map(function (q) { return { m: m.id, q: q.id }; }); });
    var k = 0;
    while (items.length < max && queues.some(function (q) { return q.length; })) {
      var qq = queues[k % queues.length];
      k++;
      if (!qq.length) continue;
      var c = qq.shift();
      c.s = seedFor(seed, c.m, c.q, k);
      if (instantiate(c.m, c.q, c.s)) items.push(c);
    }
    return { mode: 'mix', items: rnd.shuffle(items) };
  }

  /* ---------------- Hodnocení ---------------- */
  function sameSet(a, b) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    var x = a.slice().sort(), y = b.slice().sort();
    for (var i = 0; i < x.length; i++) if (x[i] !== y[i]) return false;
    return true;
  }
  function grade(inst, resp) {
    if (!inst) return false;
    switch (inst.type) {
      case 'single': return resp === inst.answer;
      case 'multi': return sameSet(resp, inst.answers);
      case 'tf': return resp === inst.answer;
      case 'num': {
        var x = K.fmt.parseNum(resp);
        return typeof x === 'number' && isFinite(x) && Math.abs(x - inst.answer) <= (inst.tol != null ? inst.tol : 0.01) + 1e-9;
      }
    }
    return false;
  }
  /** Odpověď, která je správně (pro testy a nápovědu). */
  function correctResponse(inst) {
    if (!inst) return null;
    if (inst.type === 'multi') return inst.answers.slice();
    if (inst.type === 'num') return K.fmt.num(inst.answer, decimals(inst)).replace(/[\s\u00a0\u202f]/g, '');
    return inst.answer;
  }

  function decimals(inst) {
    var a = inst.answer, d = 0;
    while (d < 4 && Math.abs(K.round(a, d) - a) > 1e-9) d++;
    if (inst.unit === '$' && d === 1) d = 2;
    return d;
  }
  function numText(inst) { return K.fmt.num(inst.answer, decimals(inst)) + (inst.unit ? NBSP + inst.unit : ''); }

  /** Správná odpověď jako (důvěryhodné) HTML. */
  function correctHtml(inst) {
    switch (inst.type) {
      case 'single': return inst.options[inst.answer];
      case 'multi': return inst.answers.map(function (i) { return inst.options[i]; }).join('; ');
      case 'tf': return inst.answer ? 'Pravda' : 'Nepravda';
      case 'num': return K.esc(numText(inst));
    }
    return '';
  }
  /** Odpověď studenta jako HTML (uživatelský vstup je escapovaný). */
  function responseHtml(inst, resp) {
    if (resp == null || resp === '') return 'bez odpovědi';
    switch (inst.type) {
      case 'single': return inst.options[resp] != null ? inst.options[resp] : 'bez odpovědi';
      case 'multi': return Array.isArray(resp) && resp.length ? resp.slice().sort(function (a, b) { return a - b; }).map(function (i) { return inst.options[i]; }).join('; ') : 'nic nevybráno';
      case 'tf': return resp === true ? 'Pravda' : 'Nepravda';
      case 'num': return K.esc(String(resp)) + (inst.unit && !/[$%]/.test(String(resp)) ? NBSP + K.esc(inst.unit) : '');
    }
    return '';
  }

  /* ---------------- Komponenta otázky ---------------- */
  var ICONS = {
    check: '<path d="M20 6 9 17l-5-5"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>'
  };
  function icon(name) {
    var s = K.svg('svg', { viewBox: '0 0 24 24', width: 20, height: 20, fill: 'none', stroke: 'currentColor', 'stroke-width': 2.5,
      'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true', focusable: 'false', class: 'ico' });
    s.innerHTML = ICONS[name] || '';
    return s;
  }

  /**
   * Vykreslí otázku. opts:
   *   heading: 'h2'|'p' (tag textu otázky), checkLabel, response (předvyplnění při obnově),
   *   onCheck(ok, resp, api) — po vyhodnocení, onChange(resp)
   * Vrací api {el, heading, after, check(), isChecked(), response(), focusFirst()}.
   */
  function renderQuestion(inst, opts) {
    opts = opts || {};
    var uid = K.uid('q');
    var resp = null, checked = false;
    var root = h('div', { class: 'q q-' + inst.type, dataset: { type: inst.type } });
    var head = h(opts.heading || 'p', { class: 'q-text', id: uid + '-t', tabindex: '-1', html: inst.q });
    root.appendChild(head);

    var optBtns = [];
    var input = null, errEl = null, signBtn = null;
    var body;

    function refresh() {
      optBtns.forEach(function (b, i) {
        var on = inst.type === 'multi' ? (Array.isArray(resp) && resp.indexOf(i) >= 0) : (inst.type === 'tf' ? resp === (i === 0) : resp === i);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      checkBtn.disabled = !hasResp();
    }
    function hasResp() {
      if (inst.type === 'multi') return Array.isArray(resp) && resp.length > 0;
      if (inst.type === 'num') return typeof resp === 'string' && resp.trim() !== '';
      return resp !== null && resp !== undefined;
    }
    function choose(i) {
      if (checked) return;
      if (inst.type === 'multi') {
        var arr = Array.isArray(resp) ? resp.slice() : [];
        var at = arr.indexOf(i);
        if (at >= 0) arr.splice(at, 1); else arr.push(i);
        resp = arr.sort(function (a, b) { return a - b; });
      } else if (inst.type === 'tf') resp = i === 0;
      else resp = i;
      refresh();
      if (opts.onChange) opts.onChange(resp);
    }
    function optButton(i, html) {
      var b = h('button', { type: 'button', class: 'q-opt', 'aria-pressed': 'false', dataset: { i: String(i) },
        on: { click: function () { choose(i); } } },
      h('span', { class: 'q-box', 'aria-hidden': 'true' }),
      h('span', { class: 'q-label', html: html }),
      h('span', { class: 'q-state sr-only' }));
      optBtns.push(b);
      return b;
    }

    if (inst.type === 'single' || inst.type === 'multi') {
      if (inst.type === 'multi') root.appendChild(h('p', { class: 'q-hint', text: 'Vyber všechny správné odpovědi.' }));
      body = h('div', { class: 'q-opts', role: 'group', 'aria-labelledby': uid + '-t' });
      inst.options.forEach(function (o, i) { body.appendChild(optButton(i, o)); });
    } else if (inst.type === 'tf') {
      body = h('div', { class: 'q-opts q-tf', role: 'group', 'aria-labelledby': uid + '-t' },
        optButton(0, 'Pravda'), optButton(1, 'Nepravda'));
    } else {
      input = h('input', { type: 'text', id: uid + '-in', inputmode: 'decimal', autocomplete: 'off', autocapitalize: 'off',
        spellcheck: 'false', enterkeyhint: 'done', class: 'q-input', 'aria-describedby': uid + '-hint' });
      var onInput = function () {
        resp = input.value;
        if (errEl) errEl.textContent = '';
        checkBtn.disabled = !hasResp();
        if (opts.onChange) opts.onChange(resp);
      };
      input.addEventListener('input', onInput);
      input.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') { e.preventDefault(); check(); }
      });
      // Číselná klávesnice (inputmode=decimal) na iPhonu nemá minus – znaménko přepíná tlačítko „+/−“.
      signBtn = h('button', { type: 'button', class: 'q-sign', 'aria-controls': uid + '-in',
        'aria-label': 'Přepnout znaménko plus nebo minus', text: '+/' + MINUS });
      signBtn.addEventListener('click', function () {
        if (checked) return;
        var v = input.value.replace(/^\s+/, '');
        input.value = /^[-−–]/.test(v) ? v.replace(/^[-−–]\s*/, '') : MINUS + v;
        onInput();
        try {
          input.focus({ preventScroll: true });
          input.setSelectionRange(input.value.length, input.value.length);
        } catch (e) { /* ignoruj */ }
      });
      errEl = h('p', { class: 'q-err', role: 'alert' });
      body = h('div', { class: 'q-num' },
        h('label', { class: 'q-num-label', for: uid + '-in', text: 'Tvoje odpověď' }),
        h('div', { class: 'q-num-row' }, input, inst.unit ? h('span', { class: 'q-unit', text: inst.unit }) : null, signBtn),
        h('p', { class: 'q-num-hint', id: uid + '-hint', text: 'Desetinná čárka i tečka fungují, např. 104,5. Znaménko minus přepneš tlačítkem +/' + MINUS + '.' }),
        errEl);
    }
    root.appendChild(body);

    var checkBtn = h('button', { type: 'button', class: 'btn btn-primary btn-block q-check', disabled: true,
      text: opts.checkLabel || 'Zkontrolovat', on: { click: function () { check(); } } });
    var actions = h('div', { class: 'q-actions' }, checkBtn);
    var fb = h('div', { class: 'q-fb', 'aria-live': 'polite' });
    var after = h('div', { class: 'q-after' });
    root.appendChild(actions);
    root.appendChild(fb);
    root.appendChild(after);

    function markOptions() {
      optBtns.forEach(function (b, i) {
        var isRight, chosen;
        if (inst.type === 'tf') { isRight = inst.answer === (i === 0); chosen = resp === (i === 0); }
        else if (inst.type === 'multi') { isRight = inst.answers.indexOf(i) >= 0; chosen = resp.indexOf(i) >= 0; }
        else { isRight = inst.answer === i; chosen = resp === i; }
        b.disabled = true;
        if (isRight) b.classList.add('is-correct');
        if (isRight && !chosen && inst.type === 'multi') b.classList.add('is-missed');
        if (chosen && !isRight) b.classList.add('is-wrong');
        var st = b.querySelector('.q-state');
        st.textContent = isRight ? (chosen ? ' – tvoje volba, správně' : ' – správná odpověď') : (chosen ? ' – tvoje volba, špatně' : '');
      });
    }

    function check() {
      if (checked || !hasResp()) return;
      if (inst.type === 'num') {
        var x = K.fmt.parseNum(resp);
        if (!(typeof x === 'number' && isFinite(x))) {
          errEl.textContent = 'Napiš prosím číslo, třeba 104,5.';
          input.focus();
          return;
        }
      }
      checked = true;
      var ok = grade(inst, resp);
      root.classList.add('is-checked', ok ? 'is-ok' : 'is-bad');
      if (input) { input.readOnly = true; input.classList.add(ok ? 'is-correct' : 'is-wrong'); }
      if (signBtn) signBtn.hidden = true;
      markOptions();
      actions.hidden = true;
      fb.className = 'q-fb ' + (ok ? 'is-ok' : 'is-bad');
      fb.appendChild(h('p', { class: 'q-verdict' }, icon(ok ? 'check' : 'x'), h('span', { text: ok ? 'Správně!' : 'Tohle není správně.' })));
      if (!ok) fb.appendChild(h('p', { class: 'q-right' }, 'Správná odpověď: ', h('strong', { html: correctHtml(inst) })));
      if (inst.explain) fb.appendChild(h('div', { class: 'q-explain', html: inst.explain }));
      if (opts.onCheck) opts.onCheck(ok, resp, api);
    }

    if (opts.response != null) {
      resp = opts.response;
      if (input) input.value = String(resp);
    }
    refresh();

    var api = {
      el: root,
      heading: head,
      after: after,
      check: check,
      isChecked: function () { return checked; },
      response: function () { return resp; },
      focusFirst: function () { (optBtns[0] || input || head).focus({ preventScroll: true }); }
    };
    return api;
  }

  K.quiz = {
    passMark: passMark,
    isCalc: isCalc,
    key: key,
    findQuestion: findQuestion,
    valid: valid,
    make: make,
    instantiate: instantiate,
    drawModule: drawModule,
    drawFinal: drawFinal,
    drawPractice: drawPractice,
    grade: grade,
    correctResponse: correctResponse,
    correctHtml: correctHtml,
    responseHtml: responseHtml,
    numText: numText,
    renderQuestion: renderQuestion,
    icon: icon
  };
})();
