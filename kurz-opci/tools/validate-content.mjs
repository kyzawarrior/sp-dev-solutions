// Validátor obsahu kurzu (moduly + slovníček).
// Spuštění: node tools/validate-content.mjs            (všechny js/content/m*.js)
//           node tools/validate-content.mjs m03-put.js  (jen vybrané)
// Konec s kódem 1, pokud jsou chyby (ERROR). Varování (WARN) jsou doporučení.
import fs from 'node:fs';
import path from 'node:path';
import { loadKurz, ROOT, SHARED } from './load.mjs';

const CONTENT_DIR = path.join(ROOT, 'js/content');
const args = process.argv.slice(2).filter(a => !a.startsWith('--'));
const allModuleFiles = fs.readdirSync(CONTENT_DIR).filter(f => /^m\d\d-[a-z]+\.js$/.test(f)).sort();
const moduleFiles = args.length ? args.map(a => (a.includes('/') ? path.resolve(a) : a)) : allModuleFiles;
const hasGlossary = fs.existsSync(path.join(CONTENT_DIR, 'glossary.js'));

let errors = 0, warnings = 0;
const err = (where, msg) => { errors++; console.log(`ERROR [${where}] ${msg}`); };
const warn = (where, msg) => { warnings++; console.log(`WARN  [${where}] ${msg}`); };

// ---------- Kontrakt ----------
export const WIDGETS = {
  anatomy: ['symbol', 'expiry', 'strike', 'type', 'premium', 'multiplier'],
  expiry: ['type', 'side', 'strike', 'premium', 'price', 'min', 'max', 'step', 'lock', 'showChart', 'qty'],
  payoff: ['legs', 'presets', 'editable', 'addRemove', 'showT0', 'iv', 'r', 'days', 'spot', 'range', 'compareStock', 'showStats', 'showTable', 'title'],
  pricelab: ['type', 'S', 'K', 'days', 'iv', 'r', 'controls', 'show', 'ranges'],
  scenario: ['legs', 'S', 'days', 'iv', 'r', 'presets', 'showBreakdown'],
  expmove: ['S', 'iv', 'days', 'controls'],
  income: ['mode', 'allowSwitch', 'S', 'K', 'premium', 'days', 'qty', 'costBasis'],
  chain: ['symbol', 'S', 'days', 'iv', 'r', 'skew', 'strikeStep', 'count', 'seed', 'tasks'],
  sizing: ['account', 'riskPct', 'maxLoss', 'controls']
};
const BLOCKS = {
  text: ['html'],
  callout: ['variant', 'title', 'html'],
  keyterms: ['items'],
  table: ['head', 'rows', 'caption', 'note', 'stack', 'num'],
  check: ['question'],
  reveal: ['label', 'html'],
  steps: ['items'],
  compare: ['items'],
  formula: ['html', 'note'],
  widget: ['name', 'config', 'caption']
};
const CALLOUT_VARIANTS = ['tip', 'warn', 'example', 'info', 'key'];
const ALLOWED_TAGS = new Set(['p', 'strong', 'em', 'b', 'i', 'ul', 'ol', 'li', 'br', 'span', 'sub', 'sup', 'code', 'small', 'h3', 'h4']);
const VOID_TAGS = new Set(['br']);
const ALLOWED_CLASSES = new Set(['profit', 'loss', 'term', 'nowrap', 'muted', 'hl', 'num']);
const EXPECTED_TERMS = ['opce', 'call', 'put', 'podklad', 'strike', 'expirace', 'premie', 'kontrakt', 'long', 'short',
  'vypisovatel', 'uplatneni', 'prideleni', 'americka-opce', 'evropska-opce', 'itm', 'atm', 'otm', 'vnitrni-hodnota',
  'casova-hodnota', 'break-even', 'payoff', 'paka', 'zajisteni', 'protective-put', 'volatilita', 'hv', 'iv', 'iv-rank',
  'iv-crush', 'ocekavany-pohyb', 'skew', 'vix', 'black-scholes', 'parita', 'recka-pismena', 'delta', 'gama', 'theta',
  'vega', 'rho', 'bid', 'ask', 'spread-bid-ask', 'mid', 'objem', 'open-interest', 'opcni-retezec', 'limitni-prikaz',
  'prikazy', 'covered-call', 'csp', 'wheel', 'margin', 'urovne-opravneni', 'nekryta-opce', 'roll', 'vertikalni-spread',
  'debetni-spread', 'kreditni-spread', 'sirka-spreadu', 'straddle', 'strangle', 'iron-condor', 'butterfly',
  'kalendarni-spread', 'pin-risk', 'dte', 'occ', 'vyporadani', 'ex-dividend', 'paper-trading', 'velikost-pozice'];

const EMOJI = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{1F000}-\u{1F2FF}\u{2B50}\u{2B55}\u{2705}\u{274C}\u{FE0F}]/u;

// ---------- Načtení ----------
const files = [...SHARED];
if (hasGlossary) files.push('js/content/glossary.js');
else warn('glossary', 'js/content/glossary.js zatím neexistuje — odkazy data-term nelze ověřit');
for (const f of moduleFiles) files.push(path.isAbsolute(f) ? f : path.join('js/content', f));
let K;
try { K = loadKurz(files, { quiet: true }); }
catch (e) { console.log('ERROR načtení selhalo: ' + (e.stack || e)); process.exit(1); }
for (const [lvl, msg] of K.__logs) if (lvl === 'error') err('load', msg);

// ---------- Pomocníci ----------
const usedTerms = new Map();
let totalWords = 0;
function stripTags(html) { return String(html).replace(/<[^>]*>/g, ' ').replace(/&[a-z#0-9]+;/gi, ' '); }
function words(html) { const t = stripTags(html).trim(); return t ? t.split(/\s+/).length : 0; }

function checkHtml(where, html, { allowEmpty = false, count = true } = {}) {
  if (typeof html !== 'string') { err(where, 'html musí být řetězec'); return 0; }
  if (!allowEmpty && !html.trim()) err(where, 'prázdné html');
  const stack = [];
  const re = /<\/?([a-zA-Z0-9]+)([^>]*)>/g;
  let m;
  while ((m = re.exec(html))) {
    const [full, tagRaw, attrs] = m;
    const tag = tagRaw.toLowerCase();
    if (!ALLOWED_TAGS.has(tag)) err(where, `nepovolený tag <${tag}>`);
    if (full.startsWith('</')) {
      const top = stack.pop();
      if (top !== tag) err(where, `neuzavřený/špatně vnořený tag: čekal jsem </${top}>, je ${full}`);
    } else {
      const attrRe = /([a-zA-Z-]+)\s*=\s*("([^"]*)"|'([^']*)')/g;
      let a; const seen = [];
      while ((a = attrRe.exec(attrs))) {
        const name = a[1].toLowerCase(), val = a[3] ?? a[4];
        seen.push(name);
        if (name === 'class') val.split(/\s+/).filter(Boolean).forEach(c => { if (!ALLOWED_CLASSES.has(c)) err(where, `nepovolená třída "${c}"`); });
        else if (name === 'data-term') { usedTerms.set(val, where); }
        else err(where, `nepovolený atribut ${name}`);
      }
      if (/class=["'][^"']*\bterm\b/.test(attrs) && !seen.includes('data-term')) err(where, 'span.term bez data-term');
      if (!VOID_TAGS.has(tag) && !full.endsWith('/>')) stack.push(tag);
    }
  }
  if (stack.length) err(where, `neuzavřené tagy: ${stack.join(', ')}`);
  const text = stripTags(html);
  if (EMOJI.test(text)) err(where, 'obsahuje emoji (zakázáno)');
  if (/"/.test(text)) warn(where, 'rovné uvozovky " — v češtině používej „…“');
  if (/\s-\s/.test(text)) warn(where, 'spojovník mezi mezerami " - " — použij pomlčku " – "');
  if (/\.\.\./.test(text)) warn(where, 'tři tečky "..." — použij výpustku "…"');
  if (/\d\.\d/.test(text)) warn(where, `desetinná tečka v čísle (${(text.match(/\S*\d\.\d\S*/) || [''])[0]}) — česky čárka`);
  if (/\$\s?\d/.test(text)) warn(where, `znak $ před číslem (${(text.match(/\$\s?\d[\d ,.]*/) || [''])[0]}) — piš „4,50 $“`);
  const w = words(html); if (count) totalWords += w; return w;
}

function checkQuestion(where, q, { allowGen = true, concrete = false, quiz = false } = {}) {
  const hopt = { count: !quiz };
  if (!q || typeof q !== 'object') { err(where, 'otázka není objekt'); return; }
  const t = q.type;
  if (t === 'gen') {
    if (!allowGen) { err(where, 'gen zde není povolen'); return; }
    if (typeof q.gen !== 'function') { err(where, 'gen: chybí funkce gen(rnd, K)'); return; }
    const answers = new Set();
    for (let seed = 1; seed <= 300; seed++) {
      let out;
      try { out = q.gen(K.rng(seed * 7919), K); }
      catch (e) { err(where, `gen selhal pro seed ${seed}: ${e.message}`); return; }
      if (!out || out.type === 'gen') { err(where, 'gen musí vrátit konkrétní otázku (single/multi/tf/num)'); return; }
      const before = errors;
      checkQuestion(`${where} gen#${seed}`, out, { allowGen: false, concrete: seed > 1, quiz: true });
      if (errors > before) return;
      answers.add(JSON.stringify(out.answer ?? out.answers) + '|' + out.q);
    }
    if (answers.size < 5) warn(where, `gen vytváří málo variant (${answers.size} unikátních ze 300)`);
    return;
  }
  if (typeof q.q !== 'string' || !q.q.trim()) err(where, 'chybí text otázky q');
  else if (!concrete) checkHtml(where + '.q', q.q, hopt);
  if (typeof q.explain !== 'string' || !q.explain.trim()) err(where, 'chybí vysvětlení explain');
  else if (!concrete) checkHtml(where + '.explain', q.explain, hopt);
  if (concrete) {
    // u generovaných otázek kontroluj jen syntaxi a typografii jednou za čas
    if (EMOJI.test(q.q + q.explain)) err(where, 'emoji');
    if (/NaN|undefined|Infinity|\[object/.test(q.q + q.explain)) err(where, `text obsahuje NaN/undefined: ${q.q}`);
  }
  if (t === 'single') {
    if (!Array.isArray(q.options) || q.options.length < 3 || q.options.length > 5) err(where, 'single: 3–5 možností');
    else {
      if (new Set(q.options.map(String)).size !== q.options.length) err(where, `single: duplicitní možnosti ${JSON.stringify(q.options)}`);
      if (!Number.isInteger(q.answer) || q.answer < 0 || q.answer >= q.options.length) err(where, 'single: answer mimo rozsah');
      q.options.forEach((o, i) => { if (typeof o !== 'string' || !o.trim()) err(where, `single: možnost ${i} prázdná`); else if (!concrete) checkHtml(`${where}.options[${i}]`, o, hopt); });
      if (q.options.some(o => /všechny (výše )?uvedené|žádná z (výše )?uvedených/i.test(o))) warn(where, 'nepoužívej „všechny/žádná z uvedených“ (možnosti se míchají)');
    }
  } else if (t === 'multi') {
    if (!Array.isArray(q.options) || q.options.length < 4 || q.options.length > 6) err(where, 'multi: 4–6 možností');
    if (!Array.isArray(q.answers) || !q.answers.length || q.answers.some(a => !Number.isInteger(a) || a < 0 || a >= (q.options || []).length)) err(where, 'multi: answers musí být neprázdné pole indexů');
    if (Array.isArray(q.options) && new Set(q.options.map(String)).size !== q.options.length) err(where, 'multi: duplicitní možnosti');
  } else if (t === 'tf') {
    if (typeof q.answer !== 'boolean') err(where, 'tf: answer musí být true/false');
  } else if (t === 'num') {
    if (typeof q.answer !== 'number' || !isFinite(q.answer)) err(where, `num: answer musí být konečné číslo (${q.answer})`);
    if (q.tol != null && !(q.tol >= 0)) err(where, 'num: tol musí být ≥ 0');
    if (q.unit != null && typeof q.unit !== 'string') err(where, 'num: unit musí být řetězec');
    if (Math.abs(K.round(q.answer, 6) - q.answer) > 1e-9) warn(where, `num: answer ${q.answer} není zaokrouhlený`);
  } else err(where, `neznámý typ otázky "${t}"`);
}

function checkLeg(where, l) {
  if (!l || typeof l !== 'object') { err(where, 'noha není objekt'); return; }
  if (!['call', 'put', 'stock'].includes(l.kind)) err(where, `kind musí být call/put/stock (${l.kind})`);
  if (!['long', 'short'].includes(l.side)) err(where, `side musí být long/short (${l.side})`);
  if (l.kind === 'stock') { if (!(l.price > 0)) err(where, 'stock: price > 0'); }
  else if (l.kind) {
    if (!(l.strike > 0)) err(where, 'strike > 0');
    if (l.premium != null && !(l.premium >= 0)) err(where, 'premium ≥ 0');
  }
  if (l.qty != null && !(l.qty > 0)) err(where, 'qty > 0');
}

function checkWidget(where, b) {
  const name = b.name;
  if (!WIDGETS[name]) { err(where, `neznámý widget "${name}" (povolené: ${Object.keys(WIDGETS).join(', ')})`); return; }
  const cfg = b.config || {};
  if (typeof cfg !== 'object') { err(where, 'config musí být objekt'); return; }
  Object.keys(cfg).forEach(k => { if (!WIDGETS[name].includes(k)) warn(where, `widget ${name}: neznámý klíč config.${k}`); });
  if (b.caption != null) checkHtml(where + '.caption', b.caption);
  if (name === 'payoff' || name === 'scenario') {
    (cfg.legs || []).forEach((l, i) => checkLeg(`${where}.legs[${i}]`, l));
    (cfg.presets || []).forEach((p, i) => {
      if (name === 'payoff') {
        if (!p.name || !Array.isArray(p.legs)) err(`${where}.presets[${i}]`, 'preset {name, legs[]}');
        else p.legs.forEach((l, j) => checkLeg(`${where}.presets[${i}].legs[${j}]`, l));
      } else if (!p.name) err(`${where}.presets[${i}]`, 'preset scénáře potřebuje name');
    });
    if (name === 'payoff' && !(cfg.legs && cfg.legs.length) && !(cfg.presets && cfg.presets.length)) err(where, 'payoff potřebuje legs nebo presets');
  }
  if (name === 'chain') (cfg.tasks || []).forEach((t, i) => {
    if (!t.text || !['call', 'put'].includes(t.side) || !['atm', 'delta', 'maxOI', 'widestSpread', 'strike', 'firstITM', 'firstOTM'].includes(t.pick)) err(`${where}.tasks[${i}]`, 'úloha {text, side:call|put, pick:atm|delta|maxOI|widestSpread|strike|firstITM|firstOTM, value?}');
  });
  if (name === 'expiry' || name === 'anatomy') {
    if (cfg.type && !['call', 'put'].includes(cfg.type)) err(where, 'type call/put');
  }
}

let widgetCount = 0, checkCount = 0;
function checkBlock(where, b) {
  if (!b || !BLOCKS[b.type]) { err(where, `neznámý typ bloku "${b && b.type}"`); return; }
  Object.keys(b).forEach(k => { if (k !== 'type' && !BLOCKS[b.type].includes(k)) warn(where, `blok ${b.type}: neznámý klíč ${k}`); });
  switch (b.type) {
    case 'text': checkHtml(where, b.html); break;
    case 'callout':
      if (!CALLOUT_VARIANTS.includes(b.variant)) err(where, `callout.variant ∈ ${CALLOUT_VARIANTS.join('|')}`);
      if (b.title != null) checkHtml(where + '.title', b.title);
      checkHtml(where, b.html); break;
    case 'keyterms':
      if (!Array.isArray(b.items) || !b.items.length) err(where, 'keyterms.items[]');
      else b.items.forEach((it, i) => { if (!it.term || !it.def) err(`${where}[${i}]`, '{term, def}'); else { checkHtml(`${where}[${i}].term`, it.term); checkHtml(`${where}[${i}].def`, it.def); } });
      break;
    case 'table':
      if (!Array.isArray(b.head) || !Array.isArray(b.rows) || !b.rows.length) err(where, 'table {head[], rows[[]]}');
      else b.rows.forEach((r, i) => {
        if (!Array.isArray(r) || r.length !== b.head.length) err(`${where}.rows[${i}]`, `řádek má ${r && r.length} buněk, hlavička ${b.head.length}`);
        else r.forEach((c, j) => checkHtml(`${where}.rows[${i}][${j}]`, String(c), { allowEmpty: true }));
      });
      if (b.caption) checkHtml(where + '.caption', b.caption);
      if (b.note) checkHtml(where + '.note', b.note);
      if (Array.isArray(b.head) && b.head.length > 4 && !b.stack) warn(where, 'tabulka s >4 sloupci — zvaž stack:true (mobil)');
      break;
    case 'check': checkCount++; checkQuestion(where, b.question, { allowGen: false }); break;
    case 'reveal': if (!b.label) err(where, 'reveal.label'); checkHtml(where, b.html); break;
    case 'steps':
      if (!Array.isArray(b.items) || b.items.length < 2) err(where, 'steps.items[] (≥2)');
      else b.items.forEach((x, i) => checkHtml(`${where}[${i}]`, x)); break;
    case 'compare':
      if (!Array.isArray(b.items) || b.items.length < 2 || b.items.length > 3) err(where, 'compare.items: 2–3 × {title, html}');
      else b.items.forEach((x, i) => { if (!x.title) err(`${where}[${i}]`, 'chybí title'); checkHtml(`${where}[${i}]`, x.html); }); break;
    case 'formula': checkHtml(where, b.html); if (b.note) checkHtml(where + '.note', b.note); break;
    case 'widget': widgetCount++; checkWidget(where, b); break;
  }
}

// ---------- Moduly ----------
const ids = new Set();
const orders = new Set();
const summaryRows = [];
for (const m of K.modules) {
  const W = `${m.id}`;
  totalWords = 0; widgetCount = 0; checkCount = 0;
  if (!/^[a-z]+$/.test(m.id)) err(W, 'id jen malá písmena a–z');
  if (ids.has(m.id)) err(W, 'duplicitní id'); ids.add(m.id);
  if (!(m.order >= 1 && m.order <= 20)) err(W, 'order 1–20');
  if (orders.has(m.order)) err(W, 'duplicitní order'); orders.add(m.order);
  if (!['A', 'B', 'C'].includes(m.part)) err(W, 'part A|B|C');
  if (!m.title) err(W, 'chybí title');
  if (!(m.minutes >= 10 && m.minutes <= 35)) err(W, 'minutes 10–35');
  if (!Array.isArray(m.goals) || m.goals.length < 3 || m.goals.length > 6) err(W, 'goals: 3–6 položek');
  else m.goals.forEach((g, i) => checkHtml(`${W}.goals[${i}]`, g));
  if (m.intro) checkHtml(`${W}.intro`, m.intro);
  if (!Array.isArray(m.steps) || m.steps.length < 5 || m.steps.length > 10) err(W, `steps: 5–10 kroků (je ${m.steps && m.steps.length})`);
  (m.steps || []).forEach((s, si) => {
    const SW = `${W}.steps[${si}]`;
    if (!s.title) err(SW, 'chybí title');
    if (!Array.isArray(s.blocks) || !s.blocks.length) err(SW, 'blocks[] prázdné');
    else s.blocks.forEach((b, bi) => checkBlock(`${SW}.blocks[${bi}]`, b));
  });
  if (!Array.isArray(m.summary) || m.summary.length < 3 || m.summary.length > 8) err(W, 'summary: 3–8 bodů');
  else m.summary.forEach((x, i) => checkHtml(`${W}.summary[${i}]`, x));
  const pool = (m.quiz && m.quiz.pool) || [];
  if (pool.length < 8) err(W, `quiz.pool má ${pool.length} otázek (min. 8, doporučeno 12)`);
  else if (pool.length < 10) warn(W, `quiz.pool má ${pool.length} otázek (doporučeno 12)`);
  const qids = new Set();
  let calc = 0, tf = 0;
  pool.forEach((q, i) => {
    const QW = `${W}.quiz[${i}${q && q.id ? ':' + q.id : ''}]`;
    if (!q || !q.id || !/^[a-z0-9-]+$/.test(q.id)) err(QW, 'otázka potřebuje id [a-z0-9-]');
    else if (qids.has(q.id)) err(QW, 'duplicitní id otázky'); else qids.add(q.id);
    if (q && (q.type === 'gen' || q.type === 'num')) calc++;
    if (q && q.type === 'tf') tf++;
    checkQuestion(QW, q, { quiz: true });
  });
  if (calc < 2) warn(W, `jen ${calc} výpočetních otázek (gen/num) — doporučeno ≥ 3`);
  if (tf > 3) warn(W, `${tf} otázek ano/ne — max. 3`);
  if (m.terms) m.terms.forEach((t, i) => { if (!t.id || !t.term || !t.def) err(`${W}.terms[${i}]`, '{id, term, def}'); });
  const readMin = totalWords / 170;
  const est = readMin + widgetCount * 2 + checkCount * 0.5;
  summaryRows.push({ id: m.id, order: m.order, steps: (m.steps || []).length, words: totalWords, widgets: widgetCount, checks: checkCount, quiz: pool.length, calc, estMin: Math.round(est), declared: m.minutes });
  if (est < 12) warn(W, `odhad délky jen ${est.toFixed(0)} min (${totalWords} slov) — cílem je 15–30 min`);
  if (est > 38) warn(W, `odhad délky ${est.toFixed(0)} min — příliš dlouhé`);
}

// ---------- Slovníček ----------
if (hasGlossary) {
  const tids = Object.keys(K.terms);
  for (const id of tids) {
    const t = K.terms[id];
    if (!t.term || !t.def) err(`glossary.${id}`, 'potřebuje term a def');
    else { checkHtml(`glossary.${id}.def`, t.def); }
    if (!/^[a-z0-9-]+$/.test(id)) err(`glossary.${id}`, 'id [a-z0-9-]');
  }
  for (const id of EXPECTED_TERMS) if (!K.terms[id]) warn('glossary', `chybí očekávaný pojem "${id}"`);
  for (const [id, where] of usedTerms) if (!K.terms[id]) err(where, `data-term="${id}" není ve slovníčku`);
} else {
  for (const [id, where] of usedTerms) if (!EXPECTED_TERMS.includes(id)) warn(where, `data-term="${id}" není v seznamu očekávaných pojmů`);
}

console.log('\nModul        kroky  slov  widgety  kontroly  kvíz  výpočty  odhad/deklarováno min');
for (const r of summaryRows.sort((a, b) => a.order - b.order)) {
  console.log(`${String(r.order).padStart(2)} ${r.id.padEnd(11)} ${String(r.steps).padStart(4)} ${String(r.words).padStart(6)} ${String(r.widgets).padStart(7)} ${String(r.checks).padStart(9)} ${String(r.quiz).padStart(5)} ${String(r.calc).padStart(8)}   ${r.estMin}/${r.declared}`);
}
console.log(`\n${K.modules.length} modulů, ${Object.keys(K.terms).length} pojmů — ${errors} chyb, ${warnings} varování`);
process.exit(errors ? 1 : 0);
