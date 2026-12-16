/*
 * Widget „chain“ — simulovaný opční řetězec.
 * config: {symbol:'XYZ', S:100, days:30, iv:0.30, r:0.04, skew:0.15, strikeStep:5, count:9, seed:7,
 *          tasks:[{text, side:'call'|'put', pick:'atm'|'delta'|'maxOI'|'widestSpread'|'strike'|'firstITM'|'firstOTM', value?}]}
 * Deterministický řetězec (pro daný seed): teoretická cena Black–Scholes se sklonem IV (iv + skew·(S−K)/S, min. 5 %),
 * bid/ask kolem ní (širší u vzdálených striků a levných opcí; tick 0,01 pod 3 $, jinak 0,05), delta, objem, open interest
 * (nejvyšší u ATM). Telefon: přepínač Cally/Puty, sloupce Strike · Bid · Ask · Delta · OI, řádky v penězích podbarvené,
 * dělicí řádek s cenou akcie. Klepnutí na řádek → detail. Úkoly po jednom: klepni na řádek → správně/špatně s vysvětlením → další.
 */
(function () {
  'use strict';
  var K = window.Kurz;

  var PICKS = ['atm', 'delta', 'maxOI', 'widestSpread', 'strike', 'firstITM', 'firstOTM'];

  /** Vygeneruje řetězec: {strikes, call:[row], put:[row]} — row = {k, bid, ask, mid, spr, sprPct, iv, delta, oi, vol, theo, itm}. */
  function buildChain(p) {
    var center = Math.round(p.S / p.step) * p.step;
    var half = Math.floor((p.count - 1) / 2);
    var strikes = [];
    for (var i = 0; i < p.count; i++) {
      var k = K.round(center + (i - half) * p.step, 4);
      if (k > 0) strikes.push(k);
    }
    var out = { strikes: strikes, call: [], put: [] };
    ['call', 'put'].forEach(function (type) {
      strikes.forEach(function (k) {
        var rnd = K.rng(p.seed + ':' + type + ':' + k);
        var ivK = Math.max(0.05, p.iv + p.skew * (p.S - k) / p.S);
        var g = K.bs.greeks({ type: type, S: p.S, K: k, T: p.days / 365, sigma: ivK, r: p.r });
        var theo = Math.max(0, g.price);
        var m = Math.abs(k - p.S) / p.S;
        var tick = theo < 3 ? 0.01 : 0.05;
        var hs = theo * (0.012 + 0.10 * m) + 0.012 + rnd() * 0.02;
        if (theo < 0.6) hs = Math.max(hs, 0.02 + rnd() * 0.025);
        hs = Math.max(hs, tick * 0.6);
        var bid = Math.floor((theo - hs) / tick + 1e-9) * tick;
        var ask = Math.ceil((theo + hs) / tick - 1e-9) * tick;
        bid = Math.max(0.01, K.round(bid, 2));
        ask = K.round(Math.max(ask, bid + tick), 2);
        var mid = K.round((bid + ask) / 2, 3);
        var oiBase = 5200 * Math.exp(-Math.pow(m / 0.085, 2)) + 160 + 40 * rnd();
        var oi = Math.round(oiBase * (0.6 + 0.8 * rnd()));
        var vol = Math.max(1, Math.round(oi * (0.04 + 0.22 * rnd())));
        var itm = type === 'call' ? k < p.S - 1e-9 : k > p.S + 1e-9;
        out[type].push({ type: type, k: k, bid: bid, ask: ask, mid: mid, spr: K.round(ask - bid, 2), sprPct: mid > 0 ? (ask - bid) / mid : 0,
          iv: ivK, delta: g.delta, oi: oi, vol: vol, theo: theo, itm: itm });
      });
    });
    return out;
  }

  /** Správné řádky pro úkol (může jich být víc při shodě). */
  function answers(task, rows, S) {
    var best = [];
    function pickMin(score) {
      var min = Infinity;
      rows.forEach(function (r) { var s = score(r); if (s < min - 1e-9) { min = s; best = [r]; } else if (Math.abs(s - min) <= 1e-9) best.push(r); });
    }
    switch (task.pick) {
      case 'atm': pickMin(function (r) { return Math.abs(r.k - S); }); break;
      case 'delta': pickMin(function (r) { return Math.abs(Math.abs(r.delta) - Math.abs(task.value)); }); break;
      case 'maxOI': pickMin(function (r) { return -r.oi; }); break;
      case 'widestSpread': pickMin(function (r) { return -K.round(r.sprPct, 6); }); break;
      case 'strike': best = rows.filter(function (r) { return Math.abs(r.k - task.value) < 1e-6; }); break;
      case 'firstITM': pickMin(function (r) { return r.itm ? Math.abs(r.k - S) : Infinity; }); best = best.filter(function (r) { return r.itm; }); break;
      case 'firstOTM': pickMin(function (r) { return !r.itm && Math.abs(r.k - S) > 1e-9 ? Math.abs(r.k - S) : Infinity; });
        best = best.filter(function (r) { return !r.itm && Math.abs(r.k - S) > 1e-9; }); break;
    }
    return best;
  }

  K.registerWidget('chain', {
    mount: function (el, config, ctx) {
      var C = K.ctl, f = K.fmt, h = K.h;
      var cfg = C.isObj(config) ? config : {};
      var done = C.doneFn(ctx);

      var p = {
        symbol: typeof cfg.symbol === 'string' && cfg.symbol.trim() ? cfg.symbol.trim().slice(0, 8) : 'XYZ',
        S: C.num(cfg.S, 100, 0.5, 1e5),
        days: C.num(cfg.days, 30, 1, 3650),
        iv: C.num(cfg.iv, 0.30, 0.05, 3),
        r: C.num(cfg.r, 0.04, -0.05, 0.5),
        skew: C.num(cfg.skew, 0.15, -1, 1),
        count: Math.round(C.num(cfg.count, 9, 3, 21)),
        seed: Math.round(C.num(cfg.seed, 7, 0, 1e9))
      };
      p.step = C.num(cfg.strikeStep, p.S >= 50 ? 5 : (p.S >= 20 ? 2.5 : 1), 0.5, 1e4);
      if (p.step * 2 > p.S) p.step = Math.max(0.5, K.round(p.S / 10, 1));
      var chain = buildChain(p);
      var sym = p.symbol;

      var tasks = C.arr(cfg.tasks, []).filter(function (t) {
        if (!C.isObj(t) || !t.text || PICKS.indexOf(t.pick) < 0) return false;
        if ((t.pick === 'delta' || t.pick === 'strike') && !(typeof t.value === 'number' && isFinite(t.value))) return false;
        var side = t.side === 'put' ? 'put' : 'call';
        return answers(t, chain[side], p.S).length > 0;
      }).map(function (t) { return { text: String(t.text), side: t.side === 'put' ? 'put' : 'call', pick: t.pick, value: t.value }; });

      var side = tasks.length ? tasks[0].side : 'call';
      var taskIdx = 0, wrongs = 0, solved = false, finished = false;
      var sel = null;      // vybraný řádek {type, k}
      var reveal = false;  // ukázat správné řádky

      var root = C.root(el, 'chain');

      /* --- karta úkolu --- */
      var taskCard = null, taskNum, taskText, taskState;
      if (tasks.length) {
        taskNum = h('span', { class: 'w-pill is-ink' });
        taskState = h('span', { class: 'w-pill is-profit' });
        taskText = h('p', { class: 'w-ch-task-t', tabindex: '-1' });
        taskCard = h('div', { class: 'w-panel w-ch-task', 'aria-live': 'polite' }, h('div', { class: 'w-pills' }, taskNum, taskState), taskText);
        root.appendChild(taskCard);
      }

      /* --- přepínač a info --- */
      var seg = C.seg({ label: 'Strana řetězce', hideLabel: true, value: side,
        options: [{ value: 'call', label: 'Cally' }, { value: 'put', label: 'Puty' }],
        onChange: function (v) { if (v !== side) { side = v; sel = null; reveal = false; renderRows(); } } });
      root.appendChild(h('div', { class: 'w-ch-top' }, seg.el,
        h('p', { class: 'w-note', text: sym + ' ' + f.money(p.S) + ' · expirace za ' + C.days(p.days) + ' · ceny za akcii' })));

      /* --- tabulka (mřížka tlačítek) --- */
      var list = h('div', { class: 'w-ch-list' });
      var headRow = h('div', { class: 'w-ch-row w-ch-head', 'aria-hidden': 'true' },
        h('span', { text: 'Strike' }), h('span', { text: 'Bid' }), h('span', { text: 'Ask' }), h('span', { text: 'Delta' }), h('span', { text: 'OI' }));
      root.appendChild(h('div', { class: 'w-ch-table' }, headRow, list));
      root.appendChild(h('p', { class: 'w-note', text: 'Podbarvené řádky jsou v penězích (ITM). OI = otevřené pozice (open interest). Klepni na řádek pro detail.' }));

      function rowLabel(r) {
        return (r.type === 'call' ? 'Call' : 'Put') + ' strike ' + f.short(r.k, 2) + ': bid ' + f.num(r.bid) + ', ask ' + f.num(r.ask) +
          ', delta ' + f.num(r.delta) + ', OI ' + f.short(r.oi, 0) + (r.itm ? ', v penězích' : '');
      }

      function explainCorrect(t, r) {
        var rows = chain[t.side];
        switch (t.pick) {
          case 'atm': return 'Na penězích (ATM) je strike nejblíž ceně ' + sym + ' (' + f.money(p.S) + '): ' + f.short(r.k, 2) + '.';
          case 'delta': return 'Delta tohoto ' + (t.side === 'call' ? 'callu' : 'putu') + ' je ' + f.num(r.delta) + ' – nejblíž hodnotě ' + f.num(t.value) + '.';
          case 'maxOI': return 'Strike ' + f.short(r.k, 2) + ' má nejvíc otevřených pozic: ' + f.short(r.oi, 0) + '. Vysoký open interest = dobrá likvidita.';
          case 'widestSpread': return 'Rozpětí ' + f.num(r.bid) + ' / ' + f.num(r.ask) + ' je ' + f.money(r.spr) + ', tedy ' + f.pct(r.sprPct, 0) +
            ' ze střední ceny ' + f.money(r.mid) + '. Tolik bys ztratil(a) jen tím, že koupíš za ask a hned prodáš za bid.';
          case 'strike': return 'Strike ' + f.short(r.k, 2) + ': bid ' + f.money(r.bid) + ', ask ' + f.money(r.ask) + ' (za akcii; za kontrakt ' + f.money(r.ask * 100) + ' při nákupu).';
          case 'firstITM': return t.side === 'call'
            ? 'Call je v penězích, když je strike pod cenou akcie. Nejbližší takový strike pod ' + f.money(p.S) + ' je ' + f.short(r.k, 2) + '.'
            : 'Put je v penězích, když je strike nad cenou akcie. Nejbližší takový strike nad ' + f.money(p.S) + ' je ' + f.short(r.k, 2) + '.';
          case 'firstOTM': return t.side === 'call'
            ? 'Call je mimo peníze, když je strike nad cenou akcie. Nejbližší takový strike nad ' + f.money(p.S) + ' je ' + f.short(r.k, 2) + '.'
            : 'Put je mimo peníze, když je strike pod cenou akcie. Nejbližší takový strike pod ' + f.money(p.S) + ' je ' + f.short(r.k, 2) + '.';
        }
        return '';
      }
      function explainWrong(t, r) {
        if (r.type !== t.side) return 'Tenhle úkol se týká ' + (t.side === 'call' ? 'callů' : 'putů') + ' – přepni nahoře na ' + (t.side === 'call' ? 'Cally' : 'Puty') + '.';
        switch (t.pick) {
          case 'atm': return 'Strike ' + f.short(r.k, 2) + ' je od ceny akcie ' + f.money(Math.abs(r.k - p.S)) + ' daleko. Hledej strike nejblíž ' + f.money(p.S) + '.';
          case 'delta': return 'Delta tohoto řádku je ' + f.num(r.delta) + '. Hledej hodnotu co nejblíž ' + f.num(t.value) + '.';
          case 'maxOI': return 'OI tohoto řádku je ' + f.short(r.oi, 0) + '. Některý jiný strike má víc – projdi sloupec OI.';
          case 'widestSpread': return 'Rozpětí je tu ' + f.money(r.spr) + ' (' + f.pct(r.sprPct, 0) + ' ze střední ceny). Porovnávej rozpětí vzhledem k ceně, ne v dolarech.';
          case 'strike': return 'Tohle je strike ' + f.short(r.k, 2) + '. Hledáš ' + f.short(t.value, 2) + '.';
          case 'firstITM': return r.itm ? 'Je v penězích, ale není nejblíž ceně akcie.' : 'Tenhle strike v penězích není – podívej se na podbarvené řádky.';
          case 'firstOTM': return !r.itm && Math.abs(r.k - p.S) > 1e-9 ? 'Je mimo peníze, ale není nejblíž ceně akcie.' : 'Tenhle strike mimo peníze není – mimo peníze jsou nepodbarvené řádky.';
        }
        return '';
      }

      var fb = null; // poslední zpětná vazba {ok, text}

      function onTap(r) {
        sel = { type: r.type, k: r.k };
        reveal = false;
        fb = null;
        if (tasks.length && !finished && !solved) {
          var t = tasks[taskIdx];
          var ok = answers(t, chain[t.side], p.S).some(function (a) { return a.type === r.type && Math.abs(a.k - r.k) < 1e-9; });
          if (ok) { solved = true; fb = { ok: true, text: 'Správně! ' + explainCorrect(t, r) }; }
          else { wrongs++; fb = { ok: false, text: 'Ještě ne. ' + explainWrong(t, r) }; }
        }
        done();
        renderRows(true);
      }

      function nextTask() {
        if (taskIdx < tasks.length - 1) {
          taskIdx++; solved = false; wrongs = 0; fb = null; sel = null; reveal = false;
          if (tasks[taskIdx].side !== side) { side = tasks[taskIdx].side; seg.set(side, true); }
        } else {
          finished = true; fb = null; sel = null; reveal = false;
        }
        renderTask();
        renderRows();
        if (taskCard) {
          try { taskCard.scrollIntoView({ block: 'nearest' }); } catch (e) { /* nevadí */ }
          if (taskText && taskText.focus) { try { taskText.focus({ preventScroll: true }); } catch (e2) { taskText.focus(); } }
        }
      }
      function restart() {
        taskIdx = 0; solved = false; wrongs = 0; finished = false; fb = null; sel = null; reveal = false;
        side = tasks[0].side; seg.set(side, true);
        renderTask(); renderRows();
        if (taskText && taskText.focus) { try { taskText.focus({ preventScroll: true }); } catch (e) { taskText.focus(); } }
      }

      function renderTask() {
        if (!taskCard) return;
        if (finished) {
          C.setText(taskNum, 'Hotovo');
          taskState.hidden = true;
          C.setText(taskText, 'Všechny úkoly (' + f.short(tasks.length, 0) + ') máš splněné. Řetězec můžeš dál prozkoumávat klepáním na řádky.');
          if (!taskCard.querySelector('.w-ch-again')) {
            var again = h('button', { type: 'button', class: 'btn btn-s btn-ghost w-ch-again' }, C.icon('reset', 18), 'Projít úkoly znovu');
            again.addEventListener('click', function () { again.remove(); restart(); });
            taskCard.appendChild(again);
          }
          return;
        }
        C.setText(taskNum, 'Úkol ' + f.short(taskIdx + 1, 0) + ' z ' + f.short(tasks.length, 0));
        taskState.hidden = !solved;
        C.setText(taskState, 'Splněno');
        C.setText(taskText, tasks[taskIdx].text);
      }

      function detailPanel(r) {
        var intr = K.bs.intrinsic(r.type, p.S, r.k);
        var be = r.type === 'call' ? r.k + r.ask : r.k - r.ask;
        var box = h('div', { class: 'w-ch-detail' });
        if (fb) {
          box.appendChild(h('p', { class: 'w-ch-fb ' + (fb.ok ? 'is-ok' : 'is-bad'), text: fb.text }));
        }
        box.appendChild(h('p', { class: 'w-ch-dt', text: (r.type === 'call' ? 'Call ' : 'Put ') + f.short(r.k, 2) + ' · bid ' + f.num(r.bid) + ' / ask ' + f.num(r.ask) }));
        var dl = h('dl', { class: 'w-ch-dl' });
        function item(k, v) { dl.appendChild(h('div', null, h('dt', { text: k }), h('dd', { text: v }))); }
        item('Střední cena (mid)', f.money(r.mid));
        item('Rozpětí bid–ask', f.money(r.spr) + ' (' + f.pct(r.sprPct, 1) + ')');
        item('Vnitřní hodnota', f.money(intr));
        item('Časová hodnota', f.money(Math.max(0, r.mid - intr)));
        item('Implikovaná volatilita', f.pct(r.iv, 1));
        item('Objem dnes', f.short(r.vol, 0));
        item('Otevřené pozice (OI)', f.short(r.oi, 0));
        item('Bod zvratu při nákupu za ask', f.money(be));
        box.appendChild(dl);
        box.appendChild(h('p', { class: 'w-note', text: 'Ceny jsou za akcii, kontrakt = 100 akcií: nákup za ask stojí ' + f.money(r.ask * 100) + '. Časová hodnota = mid − vnitřní hodnota.' }));
        var acts = h('div', { class: 'w-actions' });
        if (tasks.length && !finished) {
          if (solved) {
            var nx = h('button', { type: 'button', class: 'btn btn-primary btn-s' }, taskIdx < tasks.length - 1 ? 'Další úkol' : 'Dokončit', C.icon('arrow', 18));
            nx.addEventListener('click', nextTask);
            acts.appendChild(nx);
          } else if (fb && !fb.ok && wrongs >= 2) {
            var sh = h('button', { type: 'button', class: 'btn btn-s btn-ghost' }, 'Ukaž řešení');
            sh.addEventListener('click', function () {
              var t = tasks[taskIdx];
              var a = answers(t, chain[t.side], p.S)[0];
              if (t.side !== side) { side = t.side; seg.set(side, true); }
              sel = { type: a.type, k: a.k };
              solved = true; reveal = true;
              fb = { ok: true, text: 'Řešení: ' + explainCorrect(t, a) };
              renderTask();
              renderRows(true);
            });
            acts.appendChild(sh);
          }
        }
        var close = h('button', { type: 'button', class: 'btn btn-s btn-ghost' }, 'Zavřít');
        close.addEventListener('click', function () {
          var k = sel ? sel.k : null;
          sel = null; renderRows();
          var b = k != null ? list.querySelector('[data-k="' + k + '"]') : null;
          if (b) b.focus();
        });
        acts.appendChild(close);
        box.appendChild(acts);
        return box;
      }

      function renderRows(focusSel) {
        renderTask();
        while (list.firstChild) list.removeChild(list.firstChild);
        var rows = chain[side];
        var t = tasks.length && !finished ? tasks[taskIdx] : null;
        var good = reveal && t ? answers(t, chain[t.side], p.S) : [];
        var spotDone = false;
        var focusBtn = null;
        rows.forEach(function (r) {
          if (!spotDone && r.k >= p.S - 1e-9) {
            list.appendChild(h('div', { class: 'w-ch-spot', 'aria-hidden': 'true' }, h('span', { text: sym + ' ' + f.money(p.S) })));
            spotDone = true;
          }
          var isSel = sel && sel.type === r.type && Math.abs(sel.k - r.k) < 1e-9;
          var isGood = good.some(function (a) { return a.type === r.type && Math.abs(a.k - r.k) < 1e-9; });
          var cls = 'w-ch-row' + (r.itm ? ' is-itm' : '') + (isSel ? ' is-sel' : '') +
            (isSel && fb ? (fb.ok ? ' is-ok' : ' is-bad') : '') + (isGood ? ' is-ok' : '');
          var b = h('button', { type: 'button', class: cls, 'data-k': String(r.k), 'aria-label': rowLabel(r), 'aria-expanded': isSel ? 'true' : 'false' },
            h('span', { class: 'w-ch-k', text: f.short(r.k, 2) }),
            h('span', { text: f.num(r.bid) }),
            h('span', { text: f.num(r.ask) }),
            h('span', { text: f.num(r.delta) }),
            h('span', { text: f.short(r.oi, 0) }));
          b.addEventListener('click', function () { onTap(r); });
          list.appendChild(b);
          if (isSel) { list.appendChild(detailPanel(r)); focusBtn = b; }
        });
        if (!spotDone) list.appendChild(h('div', { class: 'w-ch-spot', 'aria-hidden': 'true' }, h('span', { text: sym + ' ' + f.money(p.S) })));
        if (focusSel && focusBtn) { try { focusBtn.focus({ preventScroll: true }); } catch (e) { focusBtn.focus(); } }
      }

      renderRows();

      return { destroy: function () { } };
    }
  });
})();
