#!/usr/bin/env node
/*
 * Kurz opcí — automatická kontrola widgetů v prohlížeči (Playwright + Chromium, tests/widgets.html přes file://).
 *
 *   node tests/widgets-check.mjs                kontrola (bez snímků)
 *   node tests/widgets-check.mjs --shots DIR    + snímky obrazovky do DIR (do scratchpadu, ne do repozitáře)
 *   node tests/widgets-check.mjs --quick        jen 360×740 (světlý + tmavý) a interakce na telefonu
 *
 * Každý pohled (360×740, 768×1024, 1280×800; světlý i tmavý přes prefers-color-scheme i data-theme):
 *   - žádné chyby/varování v konzoli ani na stránce, každý widget se připojí a nic nevyhodí, ctx.done() se nevolá sám
 *   - žádné vodorovné přetečení stránky ani obsahu widgetu (nic nepřesahuje kartu)
 *   - grafy: SVG má šířku kontejneru, popisky a značky se nepřekrývají a nejsou mimo graf, touch-action: pan-y
 *   - dotykové cíle ≥ 44 px, vstupy ≥ 16 px, každý ovládací prvek má přístupný název, id jsou jedinečná a odkazy platí
 *   - kontrast textu (WCAG AA), čísla česky (žádné NaN/undefined, desetinná tečka, spojovník místo minus), bez emoji a verzálek
 * Interakce (360 dotyk, 1280 myš): posuvníky klávesnicí i fill, čipy, přepínače (i šipkami), kroky −/+/psaní, tažení po grafu
 *   myší i dotykem (svislý pohyb graf nechá být), klávesnice na grafu, řetězec až do „Hotovo“; ctx.done() přesně jednou.
 * Klávesnice: Tab projde všechny ovládací prvky widgetů a každý má viditelný fokus.
 * Čísla proti K.bs / K.payoff (long call 100 @ 4,50 při 110 → +550,00 $, iron condor, pricelab 3,59 $, …).
 * Odolnost: každý widget s ~25 nesmyslnými konfiguracemi (nesmí vyhodit ani ukázat NaN).
 * Úklid: destroy() odpojí ResizeObserver (po změně šířky se graf už nepřekreslí); překreslení je sloučené do snímku.
 */
import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PAGE_URL = pathToFileURL(path.join(HERE, 'widgets.html')).href;

const argv = process.argv.slice(2);
function argVal(name) { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : null; }
const SHOTS = argVal('--shots');
const QUICK = argv.includes('--quick');
/* --content: místo ukázek widgety ze skutečných lekcí (tests/widgets.html?content=1); bez kontrol konkrétních čísel a odolnosti */
const CONTENT = argv.includes('--content');
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });

/* ---------------- výsledky ---------------- */
let nPass = 0;
const failures = [];
function check(cond, msg) {
  if (cond) nPass++;
  else { failures.push(msg); console.log('  FAIL ' + msg); }
  return !!cond;
}
function eq(actual, expected, msg) {
  return check(actual === expected, `${msg}: čekáno ${JSON.stringify(expected)}, je ${JSON.stringify(actual)}`);
}
function list(items, msg, max = 12) {
  check(items.length === 0, `${msg} (${items.length}):\n      ` + items.slice(0, max).join('\n      ') + (items.length > max ? '\n      …' : ''));
}
const norm = (s) => String(s == null ? '' : s).replace(/[  ]/g, ' ').replace(/\s+/g, ' ').trim();

/* ---------------- pohledy ---------------- */
const VIEWS = [
  { name: '360-light', width: 360, height: 740, scheme: 'light', touch: true, shots: true, interact: true, tab: true },
  { name: '360-dark', width: 360, height: 740, scheme: 'dark', touch: true, shots: true },
  { name: '768-light', width: 768, height: 1024, scheme: 'light', shots: true },
  { name: '768-dark', width: 768, height: 1024, scheme: 'dark' },
  { name: '1280-light', width: 1280, height: 800, scheme: 'light' },
  { name: '1280-dark', width: 1280, height: 800, scheme: 'dark', shots: true, interact: true },
  { name: '360-system-light-data-theme-dark', width: 360, height: 740, scheme: 'light', theme: 'dark', touch: true },
  { name: '1280-wide-system-dark-data-theme-light', width: 1280, height: 800, scheme: 'dark', theme: 'light', wide: true, shots: true },
  /* velikost písma z nastavení aplikace (data-size=l → --fs 1,12; s → 0,92) */
  { name: '360-light-size-l', width: 360, height: 740, scheme: 'light', size: 'l', touch: true, shots: true, interact: true },
  { name: '360-dark-size-s', width: 360, height: 740, scheme: 'dark', size: 's', touch: true }
].filter((v) => !QUICK || v.width === 360 && !v.theme)
 /* --view NAZEV: jen jeden pohled (ladění), např. --view 360-light-size-l */
 .filter((v) => !argVal('--view') || v.name === argVal('--view'));

/* Pomocníci vložení do stránky před jejími skripty. */
function pageHelpers() {
  window.__T = {
    n(s) { return String(s == null ? '' : s).replace(/[  ]/g, ' ').replace(/\s+/g, ' ').trim(); },
    sec(i) { return document.querySelector('section.t-case[data-case="' + i + '"]'); },
    find(prefix) { return (window.__W || []).findIndex((r) => r.title.indexOf(prefix) === 0); },
    stat(i, label) {
      const st = Array.from(this.sec(i).querySelectorAll('.stat')).find((s) => !s.hidden && this.n(s.querySelector('.k').textContent).indexOf(label) === 0);
      return st ? this.n(st.querySelector('.v').textContent) : null;
    },
    slider(i, label) {
      const sl = Array.from(this.sec(i).querySelectorAll('.w-slider')).find((s) => this.n(s.querySelector('label').textContent).indexOf(label) === 0);
      return sl ? Number(sl.querySelector('input').value) : null;
    },
    text(i, sel) { const n = this.sec(i).querySelector(sel); return n ? this.n(n.textContent) : null; },
    money(x) { return this.n(window.Kurz.fmt.money(x)); },
    signed(x) { return this.n(window.Kurz.fmt.signedMoney(x)); },
    frames() { return new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); }
  };
}

async function frames(page) { await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))); }

async function openPage(browser, view, extraQuery) {
  const context = await browser.newContext({
    viewport: { width: view.width, height: view.height }, deviceScaleFactor: 1,
    colorScheme: view.scheme, hasTouch: !!view.touch, reducedMotion: view.reducedMotion || 'no-preference'
  });
  await context.addInitScript(pageHelpers);
  const page = await context.newPage();
  const errors = [];
  page.on('console', (m) => {
    if (m.type() !== 'error' && m.type() !== 'warning') return;
    /* v režimu --content smí chybět soubory lekcí, které ještě nevznikly */
    if (CONTENT && /ERR_FILE_NOT_FOUND/.test(m.text()) && /\/js\/content\//.test((m.location() || {}).url || '')) return;
    errors.push(`${m.type()}: ${m.text()}`);
  });
  page.on('pageerror', (e) => errors.push('pageerror: ' + (e && e.message)));
  const q = [];
  if (CONTENT && !extraQuery) q.push('content=1');
  if (view.theme) q.push('theme=' + view.theme);
  if (view.wide) q.push('wide=1');
  if (view.size) q.push('size=' + view.size);
  if (extraQuery) q.push(extraQuery);
  await page.goto(PAGE_URL + (q.length ? '?' + q.join('&') : ''));
  await page.waitForFunction(() => window.__ready === true);
  await page.evaluate(() => document.fonts && document.fonts.ready);
  await frames(page);
  return { context, page, errors };
}

/* ======================================================================
 * 1) Statické kontroly jednoho pohledu (běží ve stránce)
 * ====================================================================== */
function inPageStatic() {
  const W = window.__W || [];
  const out = { cases: W.length, mountErrors: [], empty: [], doneEarly: [], overflow: [], chart: [], touch: [], inputs: [], names: [], ids: [], text: [], contrast: [], minContrast: 99 };
  out.docOverflow = document.documentElement.scrollWidth - window.innerWidth;
  const L = (rec) => '#' + (rec.i + 1) + ' ' + rec.name;
  const desc = (n) => '<' + n.tagName.toLowerCase() + (n.getAttribute('class') ? ' class="' + n.getAttribute('class') + '"' : '') + '>' +
    (n.textContent ? ' „' + n.textContent.trim().slice(0, 30) + '“' : '');
  function visible(n) {
    const r = n.getBoundingClientRect();
    if (!r.width || !r.height) return false;
    const cs = getComputedStyle(n);
    return cs.visibility !== 'hidden' && cs.display !== 'none';
  }

  /* barvy přes 1×1 canvas (zvládne jakýkoli zápis barvy) */
  const cv = document.createElement('canvas');
  cv.width = cv.height = 1;
  const cx = cv.getContext('2d', { willReadFrequently: true });
  function rgba(str) {
    if (!str || str === 'none' || str.indexOf('url(') === 0) return null;
    cx.clearRect(0, 0, 1, 1);
    cx.fillStyle = '#000';
    cx.fillStyle = str;
    cx.fillRect(0, 0, 1, 1);
    const d = cx.getImageData(0, 0, 1, 1).data;
    return [d[0], d[1], d[2], d[3] / 255];
  }
  function over(c, base) { return [0, 1, 2].map((k) => c[k] * c[3] + base[k] * (1 - c[3])); }
  function bgOf(el) {
    const layers = [];
    for (let n = el; n && n.nodeType === 1; n = n.parentElement) {
      const cs = getComputedStyle(n);
      if (cs.backgroundImage && cs.backgroundImage !== 'none') return null;
      const c = rgba(cs.backgroundColor);
      if (c && c[3] > 0) { layers.push(c); if (c[3] >= 0.999) break; }
    }
    let base = [255, 255, 255];
    for (let i = layers.length - 1; i >= 0; i--) base = over(layers[i], base);
    return base;
  }
  function opacity(el) { let o = 1; for (let n = el; n && n.nodeType === 1; n = n.parentElement) o *= parseFloat(getComputedStyle(n).opacity); return o; }
  function lum(c) {
    const f = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]);
  }
  function ratio(a, b) { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
  function contrastOf(rec, el, fgStr, alpha, bg, what) {
    const fg = rgba(fgStr);
    if (!fg || !bg) return;
    fg[3] *= alpha;
    const col = over(fg, bg);
    const cs = getComputedStyle(el);
    const fs = parseFloat(cs.fontSize), fw = parseInt(cs.fontWeight, 10) || 400;
    const large = fs >= 24 || (fs >= 18.66 && fw >= 700);
    const need = large ? 3 : 4.5;
    const r = ratio(col, bg);
    out.minContrast = Math.min(out.minContrast, r);
    if (r < need - 0.005) out.contrast.push(L(rec) + ': ' + what + ' kontrast ' + r.toFixed(2) + ' < ' + need + ' (' + fs + 'px)');
  }

  const BAD = [
    [/NaN|undefined|Infinity|null|\[object/, 'nečíslo'],
    [/\d\.\d/, 'desetinná tečka'],
    [/(^|[\s(=:])-\d/, 'spojovník místo znaménka minus'],
    [/\p{Extended_Pictographic}/u, 'emoji']
  ];

  W.forEach((rec) => {
    if (rec.error) out.mountErrors.push(L(rec) + ': ' + String(rec.error).split('\n')[0]);
    if (!rec.el.firstChild || rec.el.getBoundingClientRect().height < 40) out.empty.push(L(rec));
    if (rec.done !== 0) out.doneEarly.push(L(rec) + ' done=' + rec.done);
    if (!rec.inst || typeof rec.inst.destroy !== 'function') out.mountErrors.push(L(rec) + ': mount nevrátil {destroy()}');

    /* přetečení */
    const wr = rec.el.getBoundingClientRect();
    if (rec.el.scrollWidth > rec.el.clientWidth + 1) out.overflow.push(L(rec) + ': scrollWidth ' + rec.el.scrollWidth + ' > ' + rec.el.clientWidth);
    rec.el.querySelectorAll('*').forEach((n) => {
      if (n.closest('svg') && n.tagName.toLowerCase() !== 'svg') return;
      if (!visible(n)) return;
      for (let p = n.parentElement; p && p !== rec.el; p = p.parentElement) {
        const ox = getComputedStyle(p).overflowX;
        if (ox === 'auto' || ox === 'scroll' || ox === 'hidden' || ox === 'clip') return;
      }
      const r = n.getBoundingClientRect();
      if (r.right > wr.right + 1 || r.left < wr.left - 1) {
        out.overflow.push(L(rec) + ': ' + desc(n) + ' přesahuje (' + Math.round(r.left) + '–' + Math.round(r.right) + ' vs. ' + Math.round(wr.left) + '–' + Math.round(wr.right) + ')');
      }
    });

    /* ovládací prvky: velikost, písmo vstupů, přístupný název */
    rec.el.querySelectorAll('button, input, select, textarea, a[href], [role=slider], [tabindex]').forEach((n) => {
      if (n.getAttribute('tabindex') === '-1' || !visible(n)) return;
      const tag = n.tagName.toLowerCase();
      const r = n.getBoundingClientRect();
      if (tag !== 'svg' && (r.height < 43.5 || r.width < 43.5)) out.touch.push(L(rec) + ': ' + desc(n) + ' ' + Math.round(r.width) + '×' + Math.round(r.height));
      if ((tag === 'input' && ['range', 'checkbox', 'radio', 'button'].indexOf(n.type) < 0) || tag === 'select' || tag === 'textarea') {
        const fs = parseFloat(getComputedStyle(n).fontSize);
        if (fs < 16) out.inputs.push(L(rec) + ': ' + desc(n) + ' font-size ' + fs + 'px');
      }
      let name = (n.getAttribute('aria-label') || '').trim();
      if (!name && n.getAttribute('aria-labelledby')) {
        name = n.getAttribute('aria-labelledby').split(/\s+/).map((id) => { const t = document.getElementById(id); return t ? t.textContent : ''; }).join(' ').trim();
      }
      if (!name && n.id) { const lab = document.querySelector('label[for="' + CSS.escape(n.id) + '"]'); if (lab) name = lab.textContent.trim(); }
      if (!name && n.closest('label')) name = n.closest('label').textContent.trim();
      if (!name && tag !== 'input') name = n.textContent.trim();
      if (!name) name = (n.getAttribute('title') || '').trim();
      if (!name) out.names.push(L(rec) + ': ' + desc(n) + ' nemá přístupný název');
    });

    /* text: čísla, emoji, verzálky + kontrast */
    const walker = document.createTreeWalker(rec.el, NodeFilter.SHOW_TEXT);
    let t;
    const seen = new Set();
    while ((t = walker.nextNode())) {
      const s = t.nodeValue;
      if (!s.trim()) continue;
      BAD.forEach(([re, what]) => { if (re.test(s)) out.text.push(L(rec) + ': ' + what + ' v „' + s.trim().slice(0, 80) + '“'); });
      const pe = t.parentElement;
      if (!pe || seen.has(pe) || !visible(pe)) continue;
      seen.add(pe);
      if (pe.closest('[aria-disabled=true], :disabled, .w-an-sep')) continue;
      if (pe.closest('svg')) {
        const svg = pe.closest('svg');
        const pill = pe.closest('.w-ch-pill');
        let bg = bgOf(svg.parentElement);
        if (pill && bg) {
          const rect = pill.querySelector('rect');
          const rf = rgba(getComputedStyle(rect).fill);
          if (rf) { rf[3] *= parseFloat(getComputedStyle(rect).fillOpacity) * opacity(rect); bg = over(rf, bg); }
        }
        const cs = getComputedStyle(pe);
        contrastOf(rec, pe, cs.fill, parseFloat(cs.fillOpacity) * opacity(pe), bg, 'graf „' + s.trim().slice(0, 24) + '“');
      } else {
        contrastOf(rec, pe, getComputedStyle(pe).color, opacity(pe), bgOf(pe), '„' + s.trim().slice(0, 24) + '“');
      }
    }
    /* jedno číslo (částka, procento) se nesmí zalomit doprostřed */
    rec.el.querySelectorAll('.stat .v, .w-big, .w-sl-v, td, .w-greek-v').forEach((v) => {
      const s = v.textContent.replace(/[\u00a0\u202f]/g, ' ').trim();
      if (!/^[±+−]?[\d ]+(,\d+)?( (\$|%|dní|dny|den))?$/.test(s) || !visible(v)) return;
      const range = document.createRange();
      range.selectNodeContents(v);
      const tops = new Set(Array.from(range.getClientRects()).filter((r) => r.width > 0).map((r) => Math.round(r.top)));
      if (tops.size > 1) out.text.push(L(rec) + ': číslo „' + s + '“ je zalomené na ' + tops.size + ' řádky');
    });
    rec.el.querySelectorAll('[aria-label], [aria-valuetext]').forEach((n) => {
      ['aria-label', 'aria-valuetext'].forEach((a) => {
        const s = n.getAttribute(a);
        if (s) BAD.forEach(([re, what]) => { if (re.test(s)) out.text.push(L(rec) + ': ' + what + ' v ' + a + ' „' + s.slice(0, 80) + '“'); });
      });
    });
    rec.el.querySelectorAll('*').forEach((n) => {
      const cs = getComputedStyle(n);
      if (cs.textTransform === 'uppercase') out.text.push(L(rec) + ': verzálky (text-transform) u ' + desc(n));
      if (parseFloat(cs.letterSpacing) > 0.5) out.text.push(L(rec) + ': prostrkání (letter-spacing ' + cs.letterSpacing + ') u ' + desc(n));
    });
  });

  /* grafy */
  document.querySelectorAll('.widget svg.w-chart-svg').forEach((svg, si) => {
    const rec = W.find((r) => r.el.contains(svg));
    const name = (rec ? L(rec) : '?') + ' graf ' + si;
    const vb = (svg.getAttribute('viewBox') || '').split(/\s+/).map(Number);
    if (!(Math.abs(vb[2] - svg.clientWidth) <= 1)) out.chart.push(name + ': viewBox ' + vb[2] + ' ≠ šířka ' + svg.clientWidth);
    if (getComputedStyle(svg).touchAction !== 'pan-y') out.chart.push(name + ': touch-action ' + getComputedStyle(svg).touchAction);
    if (svg.getAttribute('role') === 'slider' && svg.tabIndex < 0) out.chart.push(name + ': graf není dosažitelný klávesnicí');
    const sr = svg.getBoundingClientRect();
    const items = [];
    svg.querySelectorAll('text').forEach((tx) => {
      if (tx.closest('.w-ch-pill') || tx.closest('.w-ch-cross')) return;
      const r = tx.getBoundingClientRect();
      if (r.width) items.push({ k: tx.classList.contains('w-ch-slab') ? 'popisek' : 'osa', s: tx.textContent, r });
    });
    svg.querySelectorAll('.w-ch-pill').forEach((g) => { const r = g.querySelector('rect').getBoundingClientRect(); items.push({ k: 'značka', s: g.textContent, r }); });
    items.forEach((a) => {
      if (a.r.left < sr.left - 0.5 || a.r.right > sr.right + 0.5 || a.r.top < sr.top - 0.5 || a.r.bottom > sr.bottom + 0.5) out.chart.push(name + ': ' + a.k + ' „' + a.s + '“ je mimo graf');
    });
    for (let i = 0; i < items.length; i++) {
      for (let j = i + 1; j < items.length; j++) {
        const a = items[i].r, b = items[j].r;
        const ix = Math.min(a.right, b.right) - Math.max(a.left, b.left), iy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
        if (ix > 0.5 && iy > 0.5) out.chart.push(name + ': překryv ' + items[i].k + ' „' + items[i].s + '“ × ' + items[j].k + ' „' + items[j].s + '“');
      }
    }
  });

  /* id a odkazy na ně */
  const ids = {};
  document.querySelectorAll('[id]').forEach((n) => { ids[n.id] = (ids[n.id] || 0) + 1; });
  Object.keys(ids).forEach((id) => { if (ids[id] > 1) out.ids.push('duplicitní id „' + id + '“ (' + ids[id] + '×)'); });
  document.querySelectorAll('.widget [for], .widget [aria-labelledby], .widget [aria-describedby], .widget [aria-controls]').forEach((n) => {
    ['for', 'aria-labelledby', 'aria-describedby', 'aria-controls'].forEach((a) => {
      const v = n.getAttribute(a);
      if (v) v.split(/\s+/).forEach((id) => { if (!document.getElementById(id)) out.ids.push(a + '="' + id + '" míří na neexistující prvek'); });
    });
  });
  return out;
}

async function staticChecks(page, view, errors, after) {
  const r = await page.evaluate(inPageStatic);
  const tag = `[${view.name}${after ? ' po interakcích' : ''}]`;
  check(r.cases >= (CONTENT ? 1 : 30), `${tag} testovací stránka má aspoň ${CONTENT ? 1 : 30} případů (má ${r.cases})`);
  list(r.mountErrors, `${tag} chyby při připojení`);
  list(r.empty, `${tag} prázdné widgety`);
  if (!after) list(r.doneEarly, `${tag} ctx.done() zavolané bez interakce`);
  check(r.docOverflow <= 0, `${tag} vodorovné přetečení stránky o ${r.docOverflow} px`);
  list(r.overflow, `${tag} přetečení uvnitř widgetů`);
  list(r.chart, `${tag} grafy`);
  list(r.touch, `${tag} dotykové cíle menší než 44 px`);
  list(r.inputs, `${tag} vstupy s písmem menším než 16 px`);
  list(r.names, `${tag} prvky bez přístupného názvu`);
  list(r.ids, `${tag} id a odkazy`);
  list(r.text, `${tag} text`);
  list(r.contrast, `${tag} kontrast`);
  list(errors.slice(), `${tag} chyby v konzoli`);
  return r;
}

async function screenshots(page, view, suffix = '') {
  if (!SHOTS || !view.shots) return;
  const n = await page.locator('section.t-case').count();
  for (let i = 0; i < n; i++) {
    const sec = page.locator('section.t-case').nth(i);
    const name = await sec.getAttribute('data-name');
    await sec.screenshot({ path: path.join(SHOTS, `${view.name}-${String(i + 1).padStart(2, '0')}-${name}${suffix}.png`) });
  }
}

/* ======================================================================
 * 2) Interakce
 * ====================================================================== */
async function tapOrClick(loc, view) {
  await loc.scrollIntoViewIfNeeded();
  if (view.touch) await loc.tap(); else await loc.click();
}

/** Tažení po grafu: myš (skutečné události) nebo dotyk (syntetické PointerEvent typu touch). */
async function dragChart(page, svg, view, f0, f1, vertical) {
  await svg.scrollIntoViewIfNeeded();
  if (!view.touch) {
    const b = await svg.boundingBox();
    const y = b.y + b.height * 0.5;
    await page.mouse.move(b.x + b.width * f0, y);
    await page.mouse.down();
    await page.mouse.move(b.x + b.width * f1, y, { steps: 8 });
    await page.mouse.up();
  } else {
    await svg.evaluate((el, o) => {
      const r = el.getBoundingClientRect();
      const y = r.top + r.height * 0.5;
      const ev = (type, fx, dy) => el.dispatchEvent(new PointerEvent(type, {
        pointerId: 9, pointerType: 'touch', isPrimary: true, bubbles: true, cancelable: true,
        clientX: r.left + r.width * fx, clientY: y + (dy || 0)
      }));
      ev('pointerdown', o.f0);
      for (let k = 1; k <= 8; k++) ev('pointermove', o.vertical ? o.f0 + 0.002 * k : o.f0 + (o.f1 - o.f0) * k / 8, o.vertical ? 12 * k : 0);
      if (o.vertical) ev('pointercancel', o.f0); else ev('pointerup', o.f1);
    }, { f0, f1, vertical: !!vertical });
  }
  await frames(page);
}

async function doneCount(page, i) { return page.evaluate((k) => window.__W[k].done, i); }
async function readout(sec) { return norm(await sec.locator('.w-chart-read').first().textContent()); }
async function isIdle(sec) { return sec.locator('.w-chart-read').first().evaluate((n) => n.classList.contains('is-idle')); }

/** Společné pro widgety s grafem: tažení, svislý dotyk, klávesnice, Escape. Vrací text odečtu po tažení. */
async function chartGestures(page, sec, view, L, readoutRe) {
  const svg = sec.locator('svg.w-chart-svg').first();
  if (!(await svg.count())) return null;
  if (view.touch) {
    await dragChart(page, svg, view, 0.5, 0.5, true);
    check(await isIdle(sec), `${L}: svislý pohyb prstem po grafu nezapne odečet (stránka se posouvá)`);
  } else {
    await svg.scrollIntoViewIfNeeded();
    const b = await svg.boundingBox();
    await page.mouse.move(b.x + b.width * 0.6, b.y + b.height / 2);
    await frames(page);
    check(!(await isIdle(sec)), `${L}: najetí myší ukáže odečet`);
    await page.mouse.move(b.x - 8, b.y + b.height / 2, { steps: 4 });
    await frames(page);
    check(await isIdle(sec), `${L}: odjetí myší odečet skryje`);
  }
  const topOf = () => svg.evaluate((n) => n.getBoundingClientRect().top + window.scrollY);
  const top0 = await topOf();
  await dragChart(page, svg, view, 0.2, 0.7);
  const txt = await readout(sec);
  check(!(await isIdle(sec)), `${L}: tažení po grafu ukáže odečet`);
  const top1 = await topOf();
  check(top1 >= top0 - 0.5, `${L}: graf při odečtu neposkočí nahoru (kratší odečet než nápověda; ${top0.toFixed(1)} → ${top1.toFixed(1)})`);
  if (readoutRe) check(readoutRe.test(txt), `${L}: formát odečtu „${txt}“`);
  check(await sec.locator('.w-ch-cross *').count() > 0, `${L}: po tažení je vidět záměrný kříž`);
  /* klávesnice */
  await svg.focus();
  const v0 = await svg.getAttribute('aria-valuenow');
  await page.keyboard.press('ArrowRight');
  await frames(page);
  const v1 = await svg.getAttribute('aria-valuenow');
  check(v1 != null && v1 !== v0, `${L}: šipka na grafu posune kříž (aria-valuenow ${v0} → ${v1})`);
  await page.keyboard.press('Escape');
  await frames(page);
  check(await isIdle(sec), `${L}: Escape kříž skryje`);
  const top2 = await topOf();
  check(Math.abs(top2 - top1) < 0.5, `${L}: po skrytí kříže graf zůstane na místě (${top1.toFixed(1)} → ${top2.toFixed(1)})`);
  return txt;
}

async function sliderByLabel(sec, label) {
  const s = sec.locator('.w-slider').filter({ has: sec.page().locator('label', { hasText: label }) }).first();
  return s.locator('input[type=range]');
}
async function stepperByLabel(sec, label) {
  return sec.locator('.w-stepper').filter({ has: sec.page().locator('label', { hasText: label }) }).first();
}
/** Napíše hodnotu do pole stepperu po znacích (jako na klávesnici) a ověří, že pole mezitím neztratilo fokus. */
async function typeInto(page, input, text, L) {
  await input.scrollIntoViewIfNeeded();
  await input.click();
  await page.keyboard.press('Control+A');
  await page.keyboard.type(text, { delay: 15 });
  const focused = await input.evaluate((n) => document.activeElement === n);
  check(focused, `${L}: pole si při psaní „${text}“ drží fokus (nepřekresluje se pod rukama)`);
  await page.keyboard.press('Enter');
  await frames(page);
}

const DRIVERS = {
  async anatomy({ page, sec, view, L }) {
    const parts = sec.locator('.w-an-part');
    await tapOrClick(parts.nth(1), view);
    await frames(page);
    check(norm(await sec.locator('.w-an-ex .w-sec-t').textContent()).indexOf('Expirace') === 0, `${L}: klepnutí na expiraci ji vysvětlí`);
    eq(await parts.nth(1).getAttribute('aria-pressed'), 'true', `${L}: vybraná část je stisknutá`);
    await tapOrClick(parts.nth(4), view);
    check(norm(await sec.locator('.w-an-ex .w-sec-t').textContent()).indexOf('Prémie') === 0, `${L}: klepnutí na prémii ji vysvětlí`);
    await tapOrClick(parts.nth(4), view);
    eq(norm(await sec.locator('.w-an-ex .w-sec-t').textContent()), 'Klepni na část opce', `${L}: druhé klepnutí výběr zruší`);
    const typeBtns = sec.locator('.w-seg').nth(0).locator('button');
    await typeBtns.nth(0).focus();
    await page.keyboard.press('ArrowRight');
    await frames(page);
    eq(await typeBtns.nth(1).getAttribute('aria-pressed'), 'true', `${L}: šipka v přepínači vybere Put`);
    check(norm(await sec.locator('.w-an-rights').textContent()).indexOf('putu') > 0, `${L}: věta o právech mluví o putu`);
    await tapOrClick(sec.locator('.w-seg').nth(1).locator('button').nth(1), view);
    check(norm(await sec.locator('.w-an-rights').textContent()).indexOf('povinnost') > 0, `${L}: prodávající má povinnost`);
  },

  async expiry({ page, sec, view, L, i, rec }) {
    const sl = sec.locator('input[type=range]').last();
    const st = await page.evaluate((k) => {
      const c = window.__W[k].config || {};
      return { type: c.type === 'put' ? 'put' : 'call', side: c.side === 'short' ? 'short' : 'long', strike: c.strike != null ? c.strike : 100, premium: c.premium != null ? c.premium : 4.5, qty: c.qty != null ? c.qty : 1 };
    }, i);
    const lock = Array.isArray(rec.config.lock) ? rec.config.lock : ['type', 'side', 'strike', 'premium'];
    async function expectPl(tag) {
      const price = Number(await sl.inputValue());
      const exp = await page.evaluate(({ s, x }) => window.__T.signed(window.Kurz.payoff.pnlAtExpiry([{ kind: s.type, side: s.side, strike: s.strike, premium: s.premium, qty: s.qty }], x)), { s: st, x: price });
      eq(norm(await sec.locator('.w-big').textContent()), exp, `${L}: P/L pozice při ceně ${price} (${tag})`);
    }
    await sl.focus();
    const v0 = Number(await sl.inputValue());
    for (let k = 0; k < 3; k++) await page.keyboard.press('ArrowRight');
    await frames(page);
    check(Number(await sl.inputValue()) > v0, `${L}: posuvník reaguje na šipky`);
    await expectPl('klávesnice');
    // cíl 90 % striku, ale vždy v rozsahu posuvníku (např. lekce 10 ukazuje jen 94,90–95,10 $)
    const smin = Number(await sl.getAttribute('min')), smax = Number(await sl.getAttribute('max'));
    const target = st.strike * 0.9;
    await sl.fill(String(target >= smin && target <= smax ? target : smin));
    await frames(page);
    await expectPl('fill');
    await page.keyboard.press('End');
    await frames(page);
    await expectPl('End');
    if (lock.indexOf('type') < 0) {
      await tapOrClick(sec.locator('.w-seg').first().locator('button').nth(st.type === 'call' ? 1 : 0), view);
      st.type = st.type === 'call' ? 'put' : 'call';
      await frames(page);
      await expectPl('přepnutý typ');
    }
    await chartGestures(page, sec, view, L, /^XYZ [\d ,]+ \$ → [+−]?[\d ,]+ \$$/);
  },

  async payoff({ page, sec, view, L, i, rec }) {
    const cfg = rec.config || {};
    const legsNow = await page.evaluate((k) => {
      const c = window.__W[k].config || {};
      if (Array.isArray(c.legs) && c.legs.length) return c.legs;
      return c.presets && c.presets[0] ? c.presets[0].legs : null;
    }, i);
    const popts = { iv: cfg.iv != null ? cfg.iv : 0.3, r: cfg.r != null ? cfg.r : 0.04, days: cfg.days != null ? cfg.days : 30 };
    const txt = await chartGestures(page, sec, view, L, /^Cena XYZ [\d ,]+ \$ → P\/L [+−]?[\d ,]+ \$/);
    if (txt && legsNow) {
      const m = /^Cena XYZ ([\d ,]+) \$ → P\/L ([+−]?[\d ,]+ \$)/.exec(txt);
      if (m) {
        const exp = await page.evaluate(({ legs, x, o }) => window.__T.signed(window.Kurz.payoff.pnlAtExpiry(legs, window.Kurz.fmt.parseNum(x), o)), { legs: legsNow, x: m[1], o: popts });
        eq(norm(m[2]), exp, `${L}: odečet z grafu odpovídá K.payoff.pnlAtExpiry`);
      }
    }
    const chips = sec.locator('.w-chips button');
    const nChips = await chips.count();
    if (nChips > 1) {
      await tapOrClick(chips.nth(1), view);
      await frames(page);
      eq(await chips.nth(1).getAttribute('aria-pressed'), 'true', `${L}: čip předvolby je stisknutý`);
      /* stejné iv/r/dny jako widget: u kalendáře (více expirací) na nich max. zisk závisí */
      const want = await page.evaluate(({ k, o }) => {
        const T = window.__T, P = window.Kurz.payoff, c = window.__W[k].config;
        const a = P.analyze(c.presets[1].legs, Object.assign({}, o, typeof c.spot === 'number' ? { spot: c.spot } : {}));
        return isFinite(a.maxProfit) ? T.signed(a.maxProfit) : 'neomezený';
      }, { k: i, o: popts });
      eq(await page.evaluate((k) => window.__T.stat(k, 'Max. zisk'), i), want, `${L}: předvolba přepočítá max. zisk`);
    }
    /* krokování a psaní strike u první nohy */
    const editable = cfg.editable === true || cfg.addRemove === true || (Array.isArray(cfg.editable) && cfg.editable.indexOf('strike') >= 0);
    if (editable) {
      const legWithStrike = sec.locator('.w-leg').filter({ has: page.locator('label', { hasText: 'Strike' }) }).first();
      const tog = legWithStrike.locator('.w-leg-tog');
      if ((await tog.count()) && (await tog.getAttribute('aria-expanded')) === 'false') await tapOrClick(tog, view);
      const stp = await stepperByLabel(legWithStrike, 'Strike');
      if (await stp.count()) {
        const inp = stp.locator('input');
        const before = K_parse(await inp.inputValue());
        await tapOrClick(stp.locator('button').last(), view);
        await frames(page);
        check(K_parse(await inp.inputValue()) > before, `${L}: + zvýší strike`);
        await typeInto(page, inp, '103', L);
        eq(norm(await inp.inputValue()), '103', `${L}: napsaný strike`);
        check(norm(await legWithStrike.locator('.w-leg-t').textContent()).indexOf('103') >= 0, `${L}: popis nohy ukazuje nový strike`);
      }
    }
    if (cfg.addRemove) {
      const n0 = await sec.locator('.w-leg').count();
      await tapOrClick(sec.locator('button', { hasText: 'Přidat nohu' }), view);
      await frames(page);
      eq(await sec.locator('.w-leg').count(), n0 + 1, `${L}: Přidat nohu`);
      await tapOrClick(sec.locator('.w-leg-rm').last(), view);
      await frames(page);
      eq(await sec.locator('.w-leg').count(), n0, `${L}: odebrat nohu`);
    }
    const reset = sec.locator('button', { hasText: 'Obnovit' });
    if (await reset.count()) {
      await tapOrClick(reset, view);
      await frames(page);
      if (legsNow && cfg.showStats !== false) {
        const want = await page.evaluate((legs) => { const a = window.Kurz.payoff.analyze(legs); return isFinite(a.maxLoss) ? window.__T.signed(a.maxLoss) : 'neomezená'; }, legsNow);
        eq(await page.evaluate((k) => window.__T.stat(k, 'Max. ztráta'), i), want, `${L}: Obnovit vrátí původní pozici`);
      }
    }
  },

  async pricelab({ page, sec, view, L, i }) {
    async function expectPrice(tag) {
      const r = await page.evaluate((k) => {
        const T = window.__T, c = window.__W[k].config || {};
        const segB = T.sec(k).querySelector('.w-seg button[aria-pressed=true]');
        const type = segB ? (segB.textContent === 'Put' ? 'put' : 'call') : (c.type === 'put' ? 'put' : 'call');
        const v = (lab, key, def) => { const s = T.slider(k, lab); return s != null ? s : (c[key] != null ? c[key] : def); };
        const S = v('Cena akcie', 'S', 100);
        const o = { type, S, K: v('Strike', 'K', c.S != null ? c.S : 100), days: v('Dny', 'days', 30), iv: v('Implikovaná', 'iv', 0.3), r: v('Úroková', 'r', 0.04) };
        return { o, want: T.money(window.Kurz.bs.priceDays(o.type, o.S, o.K, o.days, o.iv, o.r)), got: T.text(k, '.w-big') };
      }, i);
      eq(r.got, r.want, `${L}: cena opce ${JSON.stringify(r.o)} (${tag})`);
    }
    await expectPrice('start');
    const S = await sliderByLabel(sec, 'Cena akcie');
    if (await S.count()) {
      await S.focus();
      for (let k = 0; k < 4; k++) await page.keyboard.press('ArrowRight');
      await frames(page);
      await expectPrice('S šipkami');
      await S.fill('110');
      await frames(page);
      await expectPrice('S = 110');
    }
    const iv = await sliderByLabel(sec, 'Implikovaná');
    if (await iv.count()) { await iv.fill('0.45'); await frames(page); await expectPrice('IV 45 %'); }
    const days = await sliderByLabel(sec, 'Dny do expirace');
    if (await days.count()) { await days.focus(); await page.keyboard.press('Home'); await frames(page); await expectPrice('0 dní'); await page.keyboard.press('End'); await frames(page); await expectPrice('max. dní'); }
    const seg = sec.locator('.w-seg');
    if (await seg.count()) { await tapOrClick(seg.first().locator('button').nth(1), view); await frames(page); await expectPrice('put'); }
    await chartGestures(page, sec, view, L, /→ opce [\d ,]+ \$/);
    /* sloučení překreslení: 60 událostí input v jedné úloze = jedno překreslení grafu */
    const burst = await page.evaluate(async (k) => {
      const sec = window.__T.sec(k);
      const svg = sec.querySelector('svg.w-chart-svg');
      const inp = sec.querySelector('.w-slider input');
      if (!svg || !inp) return null;
      let records = 0;
      const mo = new MutationObserver((l) => { records += l.length; });
      mo.observe(svg, { childList: true });
      const t0 = performance.now();
      const lo = Number(inp.min), hi = Number(inp.max);
      for (let j = 0; j < 60; j++) { inp.value = String(lo + (hi - lo) * j / 59); inp.dispatchEvent(new Event('input', { bubbles: true })); }
      const ms = performance.now() - t0;
      await window.__T.frames();
      mo.disconnect();
      return { ms, records, children: svg.childNodes.length };
    }, i);
    if (burst) {
      check(burst.records <= burst.children * 3 + 6, `${L}: 60 posunů v jednom snímku = jedno překreslení (${burst.records} změn, ${burst.children} prvků)`);
      check(burst.ms < 400, `${L}: 60 posunů trvá ${Math.round(burst.ms)} ms`);
    }
  },

  async scenario({ page, sec, view, L, i }) {
    const chips = sec.locator('.w-chips button');
    const n = await chips.count();
    for (let k = 0; k < n; k++) {
      await tapOrClick(chips.nth(k), view);
      await frames(page);
      eq(await chips.nth(k).getAttribute('aria-pressed'), 'true', `${L}: předvolba ${k + 1} je stisknutá`);
    }
    const sl = sec.locator('input[type=range]').first();
    await sl.focus();
    await page.keyboard.press('End');
    await frames(page);
    check(n === 0 || (await chips.nth(n - 1).getAttribute('aria-pressed')) === 'false', `${L}: ruční posun zruší označení předvolby`);
    check(/^[+−]?[\d ,]+ \$$/.test(norm(await sec.locator('.w-big').textContent())), `${L}: P/L je částka`);
    if (await sec.locator('.w-bd-row, table').count()) {
      const rows = await sec.locator('table tr').count();
      check(rows >= 7, `${L}: rozklad má řádky Delta…Zbytek (${rows})`);
    }
  },

  async expmove({ page, sec, view, L, i }) {
    async function expectMove(tag) {
      const r = await page.evaluate((k) => {
        const T = window.__T, c = window.__W[k].config || {};
        const S = T.slider(k, 'Cena akcie') != null ? T.slider(k, 'Cena akcie') : c.S;
        const iv = T.slider(k, 'Implikovaná') != null ? T.slider(k, 'Implikovaná') : c.iv;
        const days = T.slider(k, 'Počet dní') != null ? T.slider(k, 'Počet dní') : c.days;
        return { S, iv, days, want: '±' + T.money(window.Kurz.bs.expectedMove(S, iv, days)), got: T.text(k, '.w-big') };
      }, i);
      eq(r.got, r.want, `${L}: očekávaný pohyb S=${r.S} IV=${r.iv} dny=${r.days} (${tag})`);
    }
    const iv = await sliderByLabel(sec, 'Implikovaná');
    if (await iv.count()) {
      await iv.fill('0.5');
      await frames(page);
      await expectMove('IV 50 %');
      await iv.focus();
      await page.keyboard.press('ArrowLeft');
      await frames(page);
      await expectMove('šipka');
    }
    const d = await sliderByLabel(sec, 'Počet dní');
    if (await d.count()) { await d.fill('90'); await frames(page); await expectMove('90 dní'); }
    await chartGestures(page, sec, view, L, /^XYZ [\d ,]+ \$ → [+−]?[\d ,]+ \$ \([+−]?[\d ,]+σ\)$/);
  },

  async income({ page, sec, view, L, i }) {
    const seg = sec.locator('.w-seg');
    if (await seg.count()) {
      await tapOrClick(seg.first().locator('button').nth(0), view);
      await frames(page);
      check(await (await stepperByLabel(sec, 'Nákupní cena')).isVisible(), `${L}: krytý call ukáže nákupní cenu`);
      await tapOrClick(seg.first().locator('button').nth(1), view);
      await frames(page);
      check(!(await (await stepperByLabel(sec, 'Nákupní cena')).isVisible()), `${L}: CSP nákupní cenu skryje`);
      eq(await page.evaluate((k) => window.__T.stat(k, 'Kolaterál'), i) != null, true, `${L}: CSP ukazuje kolaterál`);
    }
    const prem = (await stepperByLabel(sec, 'Prémie')).locator('input');
    await typeInto(page, prem, '2,5', L);
    eq(norm(await prem.inputValue()), '2,50', `${L}: prémie se po Enter přeformátuje`);
    const r = await page.evaluate((k) => {
      const T = window.__T;
      const q = Array.from(T.sec(k).querySelectorAll('.w-stepper')).find((s) => T.n(s.querySelector('label').textContent).indexOf('Počet kontraktů') === 0);
      const n = q ? window.Kurz.fmt.parseNum(q.querySelector('input').value) : 1;
      return { got: T.stat(k, 'Příjem z prémie'), want: T.money(2.5 * 100 * n) };
    }, i);
    eq(r.got, r.want, `${L}: příjem z prémie po změně`);
    const strike = await stepperByLabel(sec, 'Strike');
    const sIn = strike.locator('input');
    const s0 = K_parse(await sIn.inputValue());
    await sIn.focus();
    await page.keyboard.press('ArrowUp');
    await frames(page);
    check(K_parse(await sIn.inputValue()) > s0, `${L}: šipka nahoru v poli zvýší strike`);
    await typeInto(page, sIn, 'abc', L);
    check(K_parse(await sIn.inputValue()) > 0, `${L}: nesmysl v poli se vrátí na platnou hodnotu`);
    await chartGestures(page, sec, view, L, /^XYZ [\d ,]+ \$ → [+−]?[\d ,]+ \$$/);
  },

  async chain({ page, sec, view, L, i }) {
    const hasTasks = await sec.locator('.w-ch-task').count();
    const seg = sec.locator('.w-seg button');
    if (!hasTasks) {
      await tapOrClick(seg.nth(1), view);
      await frames(page);
      eq(await seg.nth(1).getAttribute('aria-pressed'), 'true', `${L}: přepnutí na puty`);
      await tapOrClick(sec.locator('button.w-ch-row').nth(2), view);
      await frames(page);
      check(await sec.locator('.w-ch-detail').count() === 1, `${L}: klepnutí na řádek otevře detail`);
      await tapOrClick(sec.locator('.w-ch-detail button', { hasText: 'Zavřít' }), view);
      check(await sec.locator('.w-ch-detail').count() === 0, `${L}: Zavřít detail zavře`);
      return;
    }
    const tasks = await page.evaluate((k) => window.__W[k].config.tasks, i);
    let sawHint = false;
    for (let t = 0; t < tasks.length; t++) {
      const num = norm(await sec.locator('.w-ch-task .w-pill').first().textContent());
      eq(num, `Úkol ${t + 1} z ${tasks.length}`, `${L}: číslo úkolu`);
      const rows = sec.locator('button.w-ch-row');
      const nRows = await rows.count();
      let ok = false, accepted = null;
      for (let r = 0; r < nRows && !ok; r++) {
        await tapOrClick(sec.locator('button.w-ch-row').nth(r), view);
        await frames(page);
        const cls = (await sec.locator('.w-ch-fb').getAttribute('class')) || '';
        ok = cls.indexOf('is-ok') >= 0;
        if (ok) accepted = K_parse(await sec.locator('button.w-ch-row').nth(r).getAttribute('data-k'));
        else if (r >= 1 && await sec.locator('.w-ch-detail button', { hasText: 'Ukaž řešení' }).count()) sawHint = true;
      }
      check(ok, `${L}: úkol ${t + 1} („${tasks[t].text}“) má správnou odpověď v tabulce`);
      if (!ok) return;
      const verdict = await page.evaluate(({ k, task, acc }) => {
        const T = window.__T, f = window.Kurz.fmt;
        const S = window.__W[k].config.S != null ? window.__W[k].config.S : 100;
        const rows = Array.from(T.sec(k).querySelectorAll('button.w-ch-row')).map((b) => {
          const s = b.querySelectorAll('span');
          return { k: f.parseNum(s[0].textContent), bid: f.parseNum(s[1].textContent), ask: f.parseNum(s[2].textContent), delta: f.parseNum(s[3].textContent), oi: f.parseNum(s[4].textContent), itm: b.classList.contains('is-itm') };
        });
        const me = rows.find((r) => Math.abs(r.k - acc) < 1e-9);
        const min = (fn, rs) => Math.min.apply(null, (rs || rows).map(fn));
        const spr = (r) => (r.ask - r.bid) / ((r.ask + r.bid) / 2);
        switch (task.pick) {
          case 'atm': return Math.abs(me.k - S) <= min((r) => Math.abs(r.k - S)) + 1e-9;
          case 'delta': return Math.abs(Math.abs(me.delta) - Math.abs(task.value)) <= min((r) => Math.abs(Math.abs(r.delta) - Math.abs(task.value))) + 0.0101;
          case 'maxOI': return me.oi === Math.max.apply(null, rows.map((r) => r.oi));
          case 'widestSpread': return spr(me) >= Math.max.apply(null, rows.map(spr)) - 1e-6;
          case 'strike': return Math.abs(me.k - task.value) < 1e-9;
          case 'firstITM': return me.itm && Math.abs(me.k - S) <= min((r) => Math.abs(r.k - S), rows.filter((r) => r.itm)) + 1e-9;
          case 'firstOTM': return !me.itm && Math.abs(me.k - S) <= min((r) => Math.abs(r.k - S), rows.filter((r) => !r.itm && r.k !== S)) + 1e-9;
        }
        return false;
      }, { k: i, task: tasks[t], acc: accepted });
      check(verdict, `${L}: přijatá odpověď ${accepted} úkolu „${tasks[t].text}“ odpovídá tabulce`);
      await tapOrClick(sec.locator('.w-ch-detail button', { hasText: t < tasks.length - 1 ? 'Další úkol' : 'Dokončit' }), view);
      await frames(page);
    }
    eq(norm(await sec.locator('.w-ch-task .w-pill').first().textContent()), 'Hotovo', `${L}: po všech úkolech „Hotovo“`);
    if (tasks.length > 1) check(sawHint, `${L}: po dvou chybách se nabídne „Ukaž řešení“`);
    await tapOrClick(sec.locator('button', { hasText: 'Projít úkoly znovu' }), view);
    eq(norm(await sec.locator('.w-ch-task .w-pill').first().textContent()), `Úkol 1 z ${tasks.length}`, `${L}: úkoly znovu od začátku`);
  },

  async sizing({ page, sec, view, L, i }) {
    async function expectCount(tag) {
      const r = await page.evaluate((k) => {
        const T = window.__T, c = window.__W[k].config || {}, f = window.Kurz.fmt;
        const stp = (lab) => { const s = Array.from(T.sec(k).querySelectorAll('.w-stepper')).find((x) => T.n(x.querySelector('label').textContent).indexOf(lab) === 0); return s ? f.parseNum(s.querySelector('input').value) : null; };
        const acc = stp('Velikost účtu') != null ? stp('Velikost účtu') : c.account;
        const pct = T.slider(k, 'Riziko na jeden obchod') != null ? T.slider(k, 'Riziko na jeden obchod') : c.riskPct;
        const ml = stp('Max. ztráta') != null ? stp('Max. ztráta') : c.maxLoss;
        const n = Math.floor(acc * pct / 100 / ml + 1e-9);
        const me = T.sec(k).querySelector('tr.is-me');
        return { acc, pct, ml, want: String(n), got: T.text(k, '.w-big'), risk: T.stat(k, 'Max. riziko'), wantRisk: T.money(acc * pct / 100), me: me ? T.n(me.textContent) : '' };
      }, i);
      eq(r.got, r.want, `${L}: počet kontraktů pro ${r.acc} / ${r.pct} % / ${r.ml} (${tag})`);
      eq(r.risk, r.wantRisk, `${L}: max. riziko (${tag})`);
      check(r.me.indexOf('(ty)') > 0 && r.me.indexOf(String(r.pct).replace('.', ',')) === 0, `${L}: zvýrazněný řádek „${r.me}“ odpovídá ${r.pct} %`);
    }
    await expectCount('start');
    const sl = await sliderByLabel(sec, 'Riziko na jeden obchod');
    await sl.fill('5');
    await frames(page);
    await expectCount('5 %');
    await sl.focus();
    await page.keyboard.press('ArrowRight');
    await frames(page);
    await expectCount('šipka');
    const acc = await stepperByLabel(sec, 'Velikost účtu');
    if (await acc.count()) {
      await tapOrClick(acc.locator('button').last(), view);
      await frames(page);
      await expectCount('+ účet');
      await typeInto(page, sec.locator('.w-stepper', { hasText: 'Max. ztráta' }).locator('input'), '120', L);
      await expectCount('max. ztráta 120');
    }
  }
};
function K_parse(s) { return Number(String(s).replace(/[\s  ]/g, '').replace('−', '-').replace(',', '.')); }

async function interactions(page, view) {
  const recs = await page.evaluate(() => window.__W.map((r) => ({ i: r.i, name: r.name, title: r.title, config: r.config })));
  for (const rec of recs) {
    const L = `[${view.name}] #${rec.i + 1} ${rec.title}`;
    const sec = page.locator(`section.t-case[data-case="${rec.i}"]`);
    const drv = DRIVERS[rec.name];
    if (!check(!!drv, `${L}: chybí interakční test`)) continue;
    try {
      await drv({ page, sec, view, L, i: rec.i, rec });
    } catch (e) {
      check(false, `${L}: interakce selhala: ${String(e && e.message || e).split('\n')[0]}`);
    }
    await frames(page);
    eq(await doneCount(page, rec.i), 1, `${L}: ctx.done() přesně jednou`);
    if (SHOTS && view.shots) await sec.screenshot({ path: path.join(SHOTS, `${view.name}-${String(rec.i + 1).padStart(2, '0')}-${rec.name}-po-interakci.png`) });
  }
}

/* ======================================================================
 * 3) Klávesnice: Tab projde všechny prvky widgetů, fokus je vidět
 * ====================================================================== */
async function tabWalk(page, view) {
  const total = await page.evaluate(() => {
    let n = 0;
    document.querySelectorAll('.widget').forEach((w) => w.querySelectorAll('button, input, select, textarea, a[href], [tabindex]').forEach((el) => {
      if (el.tabIndex < 0 || el.disabled) return;
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) return;
      el.setAttribute('data-tst-f', String(n++));
    }));
    if (document.activeElement) document.activeElement.blur();
    return n;
  });
  const seen = new Map();
  for (let k = 0; k < total + 60 && seen.size < total; k++) {
    await page.keyboard.press('Tab');
    const info = await page.evaluate(() => {
      const a = document.activeElement;
      if (!a || a === document.body || !a.hasAttribute('data-tst-f')) return null;
      const cs = getComputedStyle(a);
      const ring = (cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) >= 1.5) || (cs.boxShadow && cs.boxShadow !== 'none');
      return { id: a.getAttribute('data-tst-f'), ring, d: a.tagName.toLowerCase() + '.' + (a.getAttribute('class') || '') + ' ' + (a.getAttribute('aria-label') || a.textContent || '').trim().slice(0, 24) };
    });
    if (info) seen.set(info.id, info);
  }
  check(seen.size === total, `[${view.name}] Tab projde všechny ovládací prvky widgetů (${seen.size} z ${total})`);
  list(Array.from(seen.values()).filter((x) => !x.ring).map((x) => x.d), `[${view.name}] prvky bez viditelného fokusu`);
}

/* ======================================================================
 * 4) Čísla proti K.bs / K.payoff
 * ====================================================================== */
async function numbers(page) {
  const tag = '[čísla]';
  const idx = async (prefix) => {
    const i = await page.evaluate((p) => window.__T.find(p), prefix);
    check(i >= 0, `${tag} případ „${prefix}“ existuje`);
    return i;
  };
  const stat = (i, label) => page.evaluate(({ i, label }) => window.__T.stat(i, label), { i, label });
  const text = (i, sel) => page.evaluate(({ i, sel }) => window.__T.text(i, sel), { i, sel });
  const calc = (fn, arg) => page.evaluate(fn, arg);

  /* expiry: long call 100 @ 4,50 při ceně 110 */
  let i = await idx('fixture m00: expiry');
  eq(await text(i, '.w-big'), '+550,00 $', `${tag} expiry: long call 100 @ 4,50 při 110`);
  eq(await text(i, '.w-big'), await calc(() => window.__T.signed(window.Kurz.payoff.pnlAtExpiry([{ kind: 'call', side: 'long', strike: 100, premium: 4.5, qty: 1 }], 110))), `${tag} expiry = K.payoff.pnlAtExpiry`);
  eq(await text(i, '.w-sentence'), 'Call je v penězích: kupující uplatní právo koupit 100 akcií za 100,00 $ a hned je může prodat za 110,00 $. Po odečtení prémie: +550,00 $.', `${tag} expiry: vysvětlující věta`);
  eq(await stat(i, 'Vnitřní hodnota'), '10,00 $', `${tag} expiry: vnitřní hodnota`);
  eq(await stat(i, 'Zisk/ztráta'), '+5,50 $', `${tag} expiry: zisk za akcii`);
  eq(await stat(i, 'Bod zvratu'), '104,50 $', `${tag} expiry: bod zvratu`);

  /* payoff: iron condor 90/95/105/110 (bsLeg, S 100, IV 30 %, r 4 %, 30 dní) */
  i = await idx('payoff: iron condor');
  const ic = await calc((k) => {
    const T = window.__T, a = window.Kurz.payoff.analyze(window.__W[k].config.legs);
    return { max: T.signed(a.maxProfit), min: T.signed(a.maxLoss), be: a.breakevens.map((b) => T.money(window.Kurz.round(b, 2))).join(' a '), net: T.money(Math.abs(a.netPremium) * 100) };
  }, i);
  eq(await stat(i, 'Max. zisk'), '+193,00 $', `${tag} iron condor: max. zisk`);
  eq(await stat(i, 'Max. ztráta'), '−307,00 $', `${tag} iron condor: max. ztráta`);
  eq(await stat(i, 'Body zvratu'), '93,07 $ a 106,93 $', `${tag} iron condor: body zvratu`);
  eq(await stat(i, 'Max. zisk'), ic.max, `${tag} iron condor: max. zisk = K.payoff.analyze`);
  eq(await stat(i, 'Max. ztráta'), ic.min, `${tag} iron condor: max. ztráta = K.payoff.analyze`);
  eq(await stat(i, 'Body zvratu'), ic.be, `${tag} iron condor: body zvratu = K.payoff.analyze`);
  eq(await stat(i, 'Přijato'), '193,00 $', `${tag} iron condor: přijatá prémie`);
  const tbl = await calc((k) => {
    const T = window.__T, P = window.Kurz.payoff, legs = window.__W[k].config.legs;
    return Array.from(T.sec(k).querySelectorAll('table tbody tr')).map((tr) => {
      const td = tr.querySelectorAll('td, th');
      const x = window.Kurz.fmt.parseNum(td[0].textContent);
      return [T.n(td[1].textContent), T.signed(P.pnlAtExpiry(legs, x))];
    });
  }, i);
  check(tbl.length === 5 && tbl.every((r) => r[0] === r[1]), `${tag} iron condor: tabulka = K.payoff.pnlAtExpiry ${JSON.stringify(tbl)}`);

  i = await idx('payoff: nekrytý call');
  eq(await stat(i, 'Max. zisk'), '+359,00 $', `${tag} nekrytý call: max. zisk`);
  eq(await stat(i, 'Max. ztráta'), 'neomezená', `${tag} nekrytý call: max. ztráta`);
  eq(await stat(i, 'Bod zvratu'), '103,59 $', `${tag} nekrytý call: bod zvratu`);

  i = await idx('fixture m00: payoff');
  eq(await stat(i, 'Max. zisk'), 'neomezený', `${tag} long call: max. zisk`);
  const lc = await calc((k) => { const T = window.__T, a = window.Kurz.payoff.analyze(window.__W[k].config.legs); return { min: T.signed(a.maxLoss), be: T.money(window.Kurz.round(a.breakevens[0], 2)) }; }, i);
  eq(await stat(i, 'Max. ztráta'), lc.min, `${tag} long call: max. ztráta`);
  eq(await stat(i, 'Bod zvratu'), lc.be, `${tag} long call: bod zvratu`);

  /* payoff: odečet klávesnicí na 110 u long callu 100 @ 4,50 (první předvolba) */
  i = await idx('payoff: prázdné nohy');
  const svg = page.locator(`section.t-case[data-case="${i}"] svg.w-chart-svg`);
  await svg.focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('PageUp');
  await page.keyboard.press('PageUp');
  await frames(page);
  eq(norm(await text(i, '.w-chart-read')), 'Cena XYZ 110,00 $ → P/L +550,00 $', `${tag} payoff: odečet při 110`);
  await page.keyboard.press('Escape');

  /* pricelab: S 100, K 100, 30 dní, IV 30 %, r 4 % */
  i = await idx('fixture m00: pricelab');
  eq(await text(i, '.w-big'), '3,59 $', `${tag} pricelab: cena callu`);
  eq(await text(i, '.w-big'), await calc(() => window.__T.money(window.Kurz.bs.priceDays('call', 100, 100, 30, 0.3, 0.04))), `${tag} pricelab = K.bs.price`);
  check((await text(i, '.w-big-sub')).indexOf('359,00 $ za kontrakt') >= 0, `${tag} pricelab: cena za kontrakt`);
  const gr = await calc((k) => {
    const T = window.__T, g = window.Kurz.bs.greeksDays('call', 100, 100, 30, 0.3, 0.04);
    const vals = Array.from(T.sec(k).querySelectorAll('.w-greek')).map((n) => T.n(n.textContent));
    return { vals, delta: window.Kurz.fmt.num(g.delta, 2), theta: window.Kurz.fmt.num(g.theta, 3) };
  }, i);
  check(gr.vals.length === 2 && gr.vals[0].indexOf(norm(gr.delta)) >= 0 && gr.vals[1].indexOf(norm(gr.theta)) >= 0, `${tag} pricelab: delta ${gr.delta} a théta ${gr.theta} v ${JSON.stringify(gr.vals)}`);

  i = await idx('pricelab: put hluboko');
  eq(await text(i, '.w-big'), await calc(() => window.__T.money(window.Kurz.bs.priceDays('put', 100, 120, 60, 0.3, 0.04))), `${tag} pricelab: put 120 = K.bs.price`);

  /* scenario: long call 100, předvolba IV crush (+3 %, 1 den, −25 bodů) */
  i = await idx('fixture m00: scenario');
  eq(await stat(i, 'Hodnota pozice na začátku'), await calc(() => window.__T.money(window.Kurz.bs.priceDays('call', 100, 100, 30, 0.3, 0.04) * 100)), `${tag} scenario: hodnota na začátku`);
  await page.locator(`section.t-case[data-case="${i}"] .w-chips button`).first().click();
  await frames(page);
  const sc = await calc(() => {
    const b = window.Kurz.bs;
    return window.__T.signed((b.priceDays('call', 103, 100, 29, 0.05, 0.04) - b.priceDays('call', 100, 100, 30, 0.3, 0.04)) * 100);
  });
  eq(await text(i, '.w-big'), sc, `${tag} scenario: P/L po IV crush = přecenění K.bs`);

  /* expmove */
  i = await idx('fixture m00: expmove');
  eq(await text(i, '.w-big'), '±8,60 $', `${tag} expmove: 1σ pohyb`);
  eq(await stat(i, 'Pásmo 68 %'), '91,40 $ – 108,60 $', `${tag} expmove: pásmo 68 %`);
  eq(await stat(i, 'Pásmo 95 %'), '82,80 $ – 117,20 $', `${tag} expmove: pásmo 95 %`);

  /* income */
  i = await idx('fixture m00: income');
  eq(await stat(i, 'Kolaterál'), '5 000,00 $', `${tag} CSP: kolaterál`);
  eq(await stat(i, 'Příjem z prémie'), '120,00 $', `${tag} CSP: příjem`);
  eq(await stat(i, 'Výnos z kolaterálu'), '2,40 %', `${tag} CSP: výnos`);
  eq(await stat(i, 'Ročně'), '29,2 %', `${tag} CSP: ročně`);
  eq(await stat(i, 'Efektivní nákupní cena'), '48,80 $', `${tag} CSP: efektivní cena`);
  eq(await stat(i, 'Max. ztráta'), '−4 880,00 $', `${tag} CSP: max. ztráta`);
  i = await idx('income: krytý call, 2 kontrakty');
  eq(await stat(i, 'Příjem z prémie'), '240,00 $', `${tag} CC: příjem`);
  eq(await stat(i, 'Max. zisk při odkoupení'), '+1 740,00 $', `${tag} CC: max. zisk`);
  eq(await stat(i, 'Bod zvratu dolů'), '43,80 $', `${tag} CC: bod zvratu`);
  eq(await stat(i, 'Strop'), '52,50 $', `${tag} CC: strop`);

  /* sizing */
  i = await idx('fixture m00: sizing');
  eq(await text(i, '.w-big'), '0', `${tag} sizing: 10 000 $ × 2 % / 250 $`);
  eq(await stat(i, 'Max. riziko na obchod'), '200,00 $', `${tag} sizing: max. riziko`);
  eq(await calc((k) => Array.from(window.__T.sec(k).querySelectorAll('tr.is-me > *')).map((c) => window.__T.n(c.textContent)).join(' | '), i), '2 % (ty) | 35 ztrát', `${tag} sizing: řádek uživatele`);
  i = await idx('sizing: jen posuvník');
  eq(await text(i, '.w-big'), '1', `${tag} sizing: 25 000 $ × 1 % / 180 $`);

  /* anatomy */
  i = await idx('fixture m00: anatomy');
  eq(await stat(i, 'Cena kontraktu'), '450,00 $', `${tag} anatomy: cena kontraktu`);

  /* chain: deterministický, bid ≤ teoretická ≤ ask, delta = K.bs, ITM podbarvení */
  const ch = await calc(async () => {
    const K = window.Kurz, T = window.__T;
    const host = document.getElementById('t-list');
    function mount(cfg) {
      const el = K.h('div', { class: 'widget' });
      host.appendChild(K.h('div', { class: 'card' }, el));
      const inst = K.widgetTypes.chain.mount(el, cfg, { id: 'c', moduleId: 't', compact: false, done() {} });
      return { el, inst };
    }
    function rows(el) { return Array.from(el.querySelectorAll('button.w-ch-row')).map((b) => T.n(b.textContent)); }
    const cfg = { S: 100, days: 30, iv: 0.3, seed: 11 };
    const a = mount(Object.assign({}, cfg)), b = mount(Object.assign({}, cfg)), c = mount(Object.assign({}, cfg, { seed: 12 }));
    await T.frames();
    const same = JSON.stringify(rows(a.el)) === JSON.stringify(rows(b.el));
    const differs = JSON.stringify(rows(a.el)) !== JSON.stringify(rows(c.el));
    const bad = [];
    ['call', 'put'].forEach((type, si) => {
      a.el.querySelectorAll('.w-seg button')[si].click();
      a.el.querySelectorAll('button.w-ch-row').forEach((btn) => {
        const s = btn.querySelectorAll('span');
        const k = K.fmt.parseNum(s[0].textContent), bid = K.fmt.parseNum(s[1].textContent), ask = K.fmt.parseNum(s[2].textContent), delta = K.fmt.parseNum(s[3].textContent);
        const ivK = Math.max(0.05, 0.3 + 0.15 * (100 - k) / 100);
        const g = K.bs.greeksDays(type, 100, k, 30, ivK, 0.04);
        if (!(bid >= 0.01 && bid < ask)) bad.push(type + ' ' + k + ': bid ' + bid + ' / ask ' + ask);
        if (!(bid <= g.price + 1e-9 && ask >= g.price - 1e-9)) bad.push(type + ' ' + k + ': teoretická ' + g.price.toFixed(3) + ' mimo ' + bid + '–' + ask);
        if (Math.abs(delta - K.round(g.delta, 2)) > 1e-9) bad.push(type + ' ' + k + ': delta ' + delta + ' ≠ ' + K.round(g.delta, 2));
        const itm = type === 'call' ? k < 100 : k > 100;
        if (btn.classList.contains('is-itm') !== itm) bad.push(type + ' ' + k + ': podbarvení ITM');
      });
    });
    [a, b, c].forEach((m) => { m.inst.destroy(); m.el.parentNode.remove(); });
    return { same, differs, bad };
  });
  check(ch.same, `${tag} chain: stejný seed = stejný řetězec`);
  check(ch.differs, `${tag} chain: jiný seed = jiný řetězec`);
  list(ch.bad, `${tag} chain: ceny, delta a ITM proti K.bs`);
}

/* ======================================================================
 * 5) Odolnost: nesmyslné konfigurace
 * ====================================================================== */
function inPageFuzz() {
  const K = window.Kurz;
  const rnd = K.rng('kurz-widgets-fuzz');
  const G = [undefined, null, NaN, Infinity, -Infinity, -1, 0, 0.0001, 1e9, -1e9, 'abc', '', '12,5', '1e3', true, false, [], {}, [1, 2], { a: 1 }];
  const pick = (a) => a[Math.floor(rnd() * a.length)];
  const num = () => pick([pick(G), K.round(rnd() * 200, 2), -K.round(rnd() * 50, 2), Math.round(rnd() * 400) / 4]);
  const leg = () => ({ kind: pick(['call', 'put', 'stock', 'x', undefined]), side: pick(['long', 'short', 'x', undefined]), strike: num(), premium: num(), qty: num(), price: num(), days: num(), legDays: num() });
  const legs = () => pick([undefined, null, 'x', [], [leg()], [leg(), leg(), leg()], Array.from({ length: 12 }, leg)]);
  const ctrls = (l) => pick([undefined, null, 'S', [], l, l.concat(['zzz', 5]), [l[0], l[0]]]);
  const GEN = {
    anatomy: () => ({ symbol: pick(['XYZ', '', 7, 'VELMIDLOUHYSYMBOL', null]), expiry: pick(['2027-06-18', '2020-01-01', '2027-13-45', 'x', 5, null]), strike: num(), type: pick(['call', 'put', 'x']), premium: num(), multiplier: num() }),
    expiry: () => ({ type: pick(['call', 'put', 'x']), side: pick(['long', 'short', 'x']), strike: num(), premium: num(), price: num(), min: num(), max: num(), step: num(), qty: num(), lock: pick([undefined, 'type', [], ['type', 'side', 'strike', 'premium'], ['x']]), showChart: pick([true, false, 'x']) }),
    payoff: () => ({ legs: legs(), presets: pick([undefined, 'x', [], [{ name: 'A', legs: legs() }, { name: null, legs: legs() }, 5]]), editable: pick([true, false, 'x', ['strike', 'kind', 'zzz']]), addRemove: pick([true, false, 1]), showT0: pick([true, false]), iv: num(), r: num(), days: num(), spot: num(), range: pick([undefined, [num(), num()], 'x', [1]]), compareStock: pick([true, false, { shares: num(), price: num() }, 'x']), showStats: pick([true, false]), showTable: pick([true, false, [num(), num(), num()], 'x']), title: pick([undefined, '', 'Titulek', 5]) }),
    pricelab: () => ({ type: pick(['call', 'put', 'x']), S: num(), K: num(), days: num(), iv: num(), r: num(), controls: ctrls(['type', 'S', 'K', 'days', 'iv', 'r']), show: pick([undefined, 'x', { split: pick([true, false]), greeks: pick([true, false, ['delta', 'x'], 'x']), chart: pick(['price', 'time', 'iv', 'none', 'x']) }]), ranges: pick([undefined, 'x', { S: [num(), num()], K: [num(), num()], days: [num(), num()], iv: [num(), num()], r: [num(), num()] }]) }),
    scenario: () => ({ legs: legs(), S: num(), days: num(), iv: num(), r: num(), presets: pick([undefined, 'x', [{ name: 'P', dS: num(), dDays: num(), dIV: num() }, { name: '', dS: num() }, null]]), showBreakdown: pick([true, false, 'x']) }),
    expmove: () => ({ S: num(), iv: num(), days: num(), controls: ctrls(['S', 'iv', 'days']) }),
    income: () => ({ mode: pick(['cc', 'csp', 'x']), allowSwitch: pick([true, false, 'x']), S: num(), K: num(), premium: num(), days: num(), qty: num(), costBasis: num() }),
    chain: () => ({ symbol: pick(['XYZ', '', 7, null]), S: num(), days: num(), iv: num(), r: num(), skew: num(), strikeStep: num(), count: num(), seed: num(), tasks: pick([undefined, 'x', [], [{ text: 'T', side: pick(['call', 'put', 'x']), pick: pick(['atm', 'delta', 'maxOI', 'widestSpread', 'strike', 'firstITM', 'firstOTM', 'x']), value: num() }, { text: '', pick: 'atm' }, null, 5]]) }),
    sizing: () => ({ account: num(), riskPct: num(), maxLoss: num(), controls: ctrls(['account', 'riskPct', 'maxLoss']) })
  };
  const BAD = /NaN|undefined|Infinity|null|\[object/;
  const host = document.getElementById('t-list');
  const problems = [];
  const show = (c) => { try { return JSON.stringify(c, (k, v) => (typeof v === 'number' && !isFinite(v) ? String(v) : v === undefined ? '(undefined)' : v)); } catch (e) { return '?'; } };
  const wait = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  return (async () => {
    let mounts = 0;
    for (const name of Object.keys(GEN)) {
      for (let k = 0; k < 26; k++) {
        const cfg = k === 0 ? {} : (k === 1 ? undefined : GEN[name]());
        const el = K.h('div', { class: 'widget' });
        const card = K.h('div', { class: 'card' }, el);
        host.appendChild(card);
        let inst = null;
        try {
          inst = K.widgetTypes[name].mount(el, cfg === undefined ? undefined : structuredClone(cfg), { id: 'f' + k, moduleId: 'fuzz', compact: k % 2 === 0, done() {} });
          mounts++;
        } catch (e) { problems.push(name + ' #' + k + ' mount vyhodil: ' + (e && e.message) + ' | ' + show(cfg)); }
        await wait();
        let m = BAD.exec(el.textContent);
        if (m) problems.push(name + ' #' + k + ': „' + m[0] + '“ v textu … ' + el.textContent.slice(Math.max(0, m.index - 50), m.index + 30) + ' | ' + show(cfg));
        if (el.scrollWidth > el.clientWidth + 1) problems.push(name + ' #' + k + ': přetečení ' + el.scrollWidth + ' > ' + el.clientWidth + ' | ' + show(cfg));
        try {
          el.querySelectorAll('button').forEach((b, j) => { if (j < 6) b.click(); });
          el.querySelectorAll('input[type=range]').forEach((r) => { r.value = r.max; r.dispatchEvent(new Event('input', { bubbles: true })); });
          el.querySelectorAll('input.w-st-in').forEach((r) => { r.value = '-999999'; r.dispatchEvent(new Event('input', { bubbles: true })); r.dispatchEvent(new Event('change', { bubbles: true })); });
        } catch (e) { problems.push(name + ' #' + k + ' interakce vyhodila: ' + e.message + ' | ' + show(cfg)); }
        await wait();
        m = BAD.exec(el.textContent);
        if (m) problems.push(name + ' #' + k + ' po interakci: „' + m[0] + '“ … ' + el.textContent.slice(Math.max(0, m.index - 50), m.index + 30) + ' | ' + show(cfg));
        try { if (inst && inst.destroy) inst.destroy(); } catch (e) { problems.push(name + ' #' + k + ' destroy vyhodil: ' + e.message); }
        card.remove();
      }
    }
    return { problems, mounts };
  })();
}

/* ======================================================================
 * 6) Úklid: ResizeObserver překresluje, po destroy() už ne
 * ====================================================================== */
async function destroyCheck(page, view) {
  const tag = `[${view.name}] destroy`;
  const vb = () => page.evaluate(() => Array.from(document.querySelectorAll('.widget svg.w-chart-svg')).map((s) => s.getAttribute('viewBox')));
  const v0 = await vb();
  /* sloupec testovací stránky má max. 680 px: na širokém pohledu je potřeba zúžit pod něj */
  await page.setViewportSize({ width: view.width > 700 ? 560 : view.width + 40, height: view.height });
  await page.waitForTimeout(150);
  await frames(page);
  const v1 = await vb();
  check(v0.length > 5 && v0.every((v, k) => v !== v1[k]), `${tag}: změna šířky překreslí všechny grafy (${v0.length})`);
  const errs = await page.evaluate(() => {
    const e = [];
    window.__W.forEach((r) => { try { if (r.inst) r.inst.destroy(); } catch (x) { e.push(r.name + ': ' + x.message); } });
    return e;
  });
  list(errs, `${tag}: destroy() vyhodil`);
  await page.setViewportSize({ width: view.width, height: view.height });
  await page.waitForTimeout(150);
  await frames(page);
  const v2 = await vb();
  check(v1.every((v, k) => v === v2[k]), `${tag}: po destroy() se graf při změně šířky už nepřekreslí (ResizeObserver odpojen)`);
}

/* ======================================================================
 * běh
 * ====================================================================== */
(async () => {
  const t0 = Date.now();
  const browser = await chromium.launch();
  try {
    for (const view of VIEWS) {
      console.log(`pohled ${view.name} …`);
      const { context, page, errors } = await openPage(browser, view);
      await staticChecks(page, view, errors);
      await screenshots(page, view);
      if (view.tab) await tabWalk(page, view);
      await context.close();
      if (view.interact) {
        const s = await openPage(browser, view);
        await interactions(s.page, view);
        await staticChecks(s.page, view, s.errors, true);
        await destroyCheck(s.page, view);
        list(s.errors, `[${view.name}] chyby v konzoli při interakcích`);
        await s.context.close();
      }
    }

    if (!CONTENT) await extraChecks(browser);
  } finally {
    await browser.close();
  }
  const s = ((Date.now() - t0) / 1000).toFixed(1);
  console.log(`\n${nPass} OK, ${failures.length} chyb (${s} s)${SHOTS ? ' — snímky: ' + SHOTS : ''}`);
  if (failures.length) {
    console.log('\nChyby:');
    failures.forEach((f) => console.log(' - ' + f));
    process.exit(1);
  }
})().catch((e) => { console.error(e); process.exit(2); });

/** Čísla proti K.bs/K.payoff, nesmyslné konfigurace, omezený pohyb (jen na ukázkové stránce). */
async function extraChecks(browser) {
  console.log('čísla …');
  const n = await openPage(browser, VIEWS[0]);
  await numbers(n.page);
  list(n.errors, '[čísla] chyby v konzoli');
  await n.context.close();

  console.log('nesmyslné konfigurace …');
  const z = await openPage(browser, VIEWS[0], 'only=none');
  const fz = await z.page.evaluate(inPageFuzz);
  check(fz.mounts >= 200, `[odolnost] připojeno ${fz.mounts} widgetů s nesmyslnou konfigurací`);
  list(fz.problems, '[odolnost] problémy');
  list(z.errors, '[odolnost] chyby v konzoli');
  await z.context.close();

  console.log('omezený pohyb …');
  const rm = await openPage(browser, Object.assign({}, VIEWS[0], { reducedMotion: 'reduce' }), 'only=payoff,pricelab');
  const tr = await rm.page.evaluate(() => Array.from(document.querySelectorAll('.w-leg-chev, .w-split-in, .w-split-tv')).map((n) => getComputedStyle(n).transitionDuration).filter((d) => d.split(',').some((x) => parseFloat(x) > 0)));
  list(tr, '[omezený pohyb] přechody při prefers-reduced-motion: reduce');
  await rm.context.close();
}
