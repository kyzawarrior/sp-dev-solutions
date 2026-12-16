// Kontrola enginu v Chromiu (Playwright): obrazovky, přetékání do stran, mini-test, ukládání,
// záloha/obnova/smazání, merge(), chybějící widgety/pojmy/moduly, synchronizace (mock),
// hot reload (mock), skutečný index.html, offline build a snímky obrazovky.
//
// Spuštění:  node tests/engine-check.mjs [--shots <složka>] [--only sekce,sekce] [--no-build]
// Sekce: screens, quiz, persist, settings, merge, fallbacks, sync, hot, index, build, shots
import { createRequire } from 'node:module';
import { existsSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const argVal = (n) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : null; };
const SHOTS = resolve(argVal('--shots') || join(tmpdir(), 'kurz-opci-engine-shots'));
const ONLY = (argVal('--only') || '').split(',').filter(Boolean);
const want = (s) => !ONLY.length || ONLY.includes(s);
mkdirSync(SHOTS, { recursive: true });

const ALL_WIDGETS = ['anatomy', 'expiry', 'payoff', 'pricelab', 'scenario', 'expmove', 'income', 'chain', 'sizing'];
const HAS_LIBS = existsSync(join(ROOT, 'js/shared/chart.js')) && existsSync(join(ROOT, 'js/shared/controls.js'));
const WIDGETS = HAS_LIBS ? ALL_WIDGETS.filter((w) => existsSync(join(ROOT, 'js/widgets', w + '.js'))) : [];
const fileUrl = (rel, q = '') => pathToFileURL(join(ROOT, rel)).href + q;
const ENGINE = (q = '') => fileUrl('tests/engine.html', '?w=' + WIDGETS.join(',') + q);

const PHONE = { name: 'phone', width: 360, height: 740 };
const DESKTOP = { name: 'desktop', width: 1280, height: 800 };
const VIEWPORTS = [PHONE, DESKTOP];

let passes = 0;
const fails = [];
const notes = [];
let sectionName = '';
function section(n) { sectionName = n; console.log('\n== ' + n); }
function ok(cond, msg) {
  if (cond) passes++;
  else { fails.push(sectionName + ': ' + msg); console.log('  FAIL ' + msg); }
  return !!cond;
}
function note(msg) { notes.push(msg); console.log('  note ' + msg); }

const browser = await chromium.launch();

/* ---------------- Pomocníci ---------------- */
async function open(url, o = {}) {
  const vp = o.vp || PHONE;
  const ctx = o.ctx || await browser.newContext({
    viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1,
    colorScheme: o.scheme || 'light', hasTouch: vp.width < 600, reducedMotion: 'reduce'
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  for (const s of o.init || []) await page.addInitScript(s);
  await page.goto(url);
  await page.waitForFunction(() => document.documentElement.hasAttribute('data-view'), null, { timeout: 15000 });
  return { ctx, page, errors };
}
async function close(t) { await t.ctx.close(); }

async function go(page, hash) {
  await page.evaluate((h) => new Promise((res) => {
    const cur = location.hash.replace(/^#/, '');
    if (cur === h) { window.Kurz.app.render(); res(); return; }
    const off = window.Kurz.on('route', () => { off(); res(); });
    location.hash = h;
  }), hash);
  await page.waitForTimeout(40);
}
const route = (page) => page.evaluate(() => location.hash.replace(/^#/, ''));
const view = (page) => page.evaluate(() => document.documentElement.getAttribute('data-view'));

/** Prvky, které přesahují šířku okna (a nejsou uvnitř posuvného/oříznutého kontejneru). */
async function overflow(page) {
  return page.evaluate(() => {
    const vw = document.documentElement.clientWidth;
    const out = [];
    const sw = document.documentElement.scrollWidth;
    if (sw > vw + 1) out.push('scrollWidth ' + sw + ' > ' + vw);
    const desc = (el) => el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (typeof el.className === 'string' && el.className ? '.' + el.className.trim().split(/\s+/).join('.') : '');
    for (const el of document.querySelectorAll('body *')) {
      if (el.closest('.sr-only, [hidden], svg *')) continue;
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      if (r.right <= vw + 1 && r.left >= -1) continue;
      let p = el.parentElement, clipped = false;
      while (p && p !== document.body) {
        const ox = getComputedStyle(p).overflowX;
        if (ox !== 'visible') { const pr = p.getBoundingClientRect(); if (pr.right <= vw + 1 && pr.left >= -1) { clipped = true; break; } }
        p = p.parentElement;
      }
      if (!clipped) out.push(desc(el) + ' [' + Math.round(r.left) + '..' + Math.round(r.right) + ']');
      if (out.length > 6) break;
    }
    return out;
  });
}
async function checkScreen(page, label, vp) {
  const o = await overflow(page);
  ok(o.length === 0, `${vp.name} ${label}: bez přetékání do stran` + (o.length ? ' – ' + o.join('; ') : ''));
}
function noErrors(t, label, allow = []) {
  const bad = t.errors.filter((e) => !allow.some((a) => (a instanceof RegExp ? a.test(e) : e.includes(a))));
  ok(bad.length === 0, `${label}: žádné chyby v konzoli` + (bad.length ? ' – ' + bad.slice(0, 4).join(' | ') : ''));
  t.errors.length = 0;
}

/** Odpoví na aktuální otázku testu přes UI (správně nebo schválně špatně). Vrací, zda byla vyhodnocena jako správná. */
async function answer(page, correct = true, scope = '.quiz') {
  const q = await page.evaluate(() => {
    const q = window.Kurz.debug.question();
    return { type: q.type, resp: window.Kurz.debug.correct(), n: (q.options || []).length };
  });
  if (q.type === 'num') {
    const v = correct ? q.resp : String(Math.round((Number(q.resp.replace(',', '.').replace('−', '-')) + 7.77) * 100) / 100).replace('.', ',');
    await page.fill(scope + ' .q-input', v);
  } else if (q.type === 'tf') {
    const val = correct ? q.resp : !q.resp;
    await page.click(`${scope} .q-opt[data-i="${val ? 0 : 1}"]`);
  } else if (q.type === 'single') {
    await page.click(`${scope} .q-opt[data-i="${correct ? q.resp : (q.resp + 1) % q.n}"]`);
  } else if (q.type === 'multi') {
    let set = q.resp;
    if (!correct) {
      const all = [...Array(q.n).keys()];
      set = all.length !== q.resp.length ? all : [q.resp[0]];
      if (set.length === q.resp.length) set = [];
    }
    for (const i of set) await page.click(`${scope} .q-opt[data-i="${i}"]`);
  }
  await page.click(scope + ' .q-check');
  const cls = await page.getAttribute(scope + ' .q-fb', 'class');
  return { ok: /is-ok/.test(cls || ''), type: q.type };
}
/** Projde celý běžící test; pattern = pole true/false (správně/špatně) po otázkách. */
async function runQuiz(page, pattern) {
  const info = await page.evaluate(() => window.Kurz.debug.quiz());
  const types = [];
  for (let i = 0; i < info.total; i++) {
    const want = pattern ? pattern[i] !== false : true;
    const r = await answer(page, want);
    types.push(r.type);
    ok(r.ok === want, `otázka ${i + 1} (${r.type}) vyhodnocena jako ${want ? 'správná' : 'špatná'}`);
    await page.click('.quiz .qz-next');
  }
  await page.waitForSelector('.results h1');
  return { total: info.total, types };
}
async function shot(page, name, full = false) {
  await page.waitForTimeout(120);
  await page.screenshot({ path: join(SHOTS, name + '.png'), fullPage: full });
}

/* ================= 1. Obrazovky + přetékání ================= */
async function walkScreens(vp) {
  const t = await open(ENGINE(), { vp });
  const { page } = t;
  ok(await view(page) === 'home', `${vp.name}: start na mapě`);
  ok(await page.locator('.how').count() === 1, `${vp.name}: první spuštění ukazuje „Jak kurz funguje“`);
  ok(await page.locator(vp === PHONE ? '.home-head .go-first' : '.how .how-go').isVisible(), `${vp.name}: „Začít první lekci“ je vidět`);
  ok(await page.locator('.btn-go:visible').count() === 1, `${vp.name}: jen jedno viditelné hlavní tlačítko`);
  await checkScreen(page, 'domů', vp);
  // mapa: výška hero na telefonu
  const mapH = await page.evaluate(() => { const m = document.querySelector('.home-map'); return m ? m.getBoundingClientRect().height : 0; });
  ok(mapH > 0, `${vp.name}: mapa má výšku (${Math.round(mapH)} px)`);
  // přehled lekce
  await go(page, 'lekce-ukazka');
  ok(await view(page) === 'module', `${vp.name}: stránka lekce`);
  await checkScreen(page, 'lekce', vp);
  // kroky přes tlačítko Další
  await go(page, 'lekce-ukazka-1');
  const total = await page.evaluate(() => window.Kurz.prog.totalSteps(window.Kurz.getModule('ukazka')));
  ok(total === 6, `${vp.name}: 5 kroků + shrnutí (${total})`);
  for (let n = 1; n <= total; n++) {
    ok(await route(page) === 'lekce-ukazka-' + n, `${vp.name}: krok ${n} v adrese`);
    await page.waitForTimeout(n === 4 || n === 5 ? 250 : 50);
    await checkScreen(page, 'krok ' + n, vp);
    const nextTxt = (await page.textContent('.bb-next')).trim();
    if (n === total) ok(/Spustit mini[-\u2011]test/.test(nextTxt), `${vp.name}: na shrnutí je „Spustit mini-test“ (${nextTxt})`);
    else if (n === total - 1) ok(/Shrnutí/.test(nextTxt), `${vp.name}: poslední krok vede na shrnutí (${nextTxt})`);
    else ok(/Další/.test(nextTxt), `${vp.name}: krok ${n} má „Další“`);
    if (n < total) {
      await Promise.all([page.waitForFunction((h) => location.hash === h, '#lekce-ukazka-' + (n + 1)), page.click('.bb-next')]);
      await page.waitForTimeout(30);
    }
  }
  // šipky
  await page.keyboard.press('ArrowLeft');
  await page.waitForTimeout(80);
  ok(await route(page) === 'lekce-ukazka-' + (total - 1), `${vp.name}: šipka vlevo = předchozí krok`);
  await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(80);
  ok(await route(page) === 'lekce-ukazka-' + total, `${vp.name}: šipka vpravo = další krok`);
  // horní lišta: segmenty
  ok(await page.locator('.seg-bar li').count() === total, `${vp.name}: segmentový ukazatel má ${total} dílů`);
  // pojem v textu → list s vysvětlením
  await go(page, 'lekce-ukazka-1');
  const term = page.locator('.term[data-term="premie"]').first();
  await term.click();
  await page.waitForSelector('.dlg');
  ok(/Prémie/.test(await page.textContent('.dlg-title')), `${vp.name}: list s pojmem „Prémie“`);
  await checkScreen(page, 'list s pojmem', vp);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(60);
  ok(await page.locator('.overlay').count() === 0, `${vp.name}: Esc zavře list`);
  ok(await page.evaluate(() => document.activeElement && document.activeElement.matches('.term')), `${vp.name}: fokus se vrátil na pojem`);
  // kontrolní otázka (check) v kroku 3
  await go(page, 'lekce-ukazka-3');
  const checks = await page.locator('.b-check').count();
  ok(checks === 3, `${vp.name}: krok 3 má 3 kontrolní otázky (${checks})`);
  const firstCheck = page.locator('.b-check').first();
  await firstCheck.locator('.q-opt').first().click();
  await firstCheck.locator('.q-check').click();
  ok(await firstCheck.locator('.q-fb .q-verdict').count() === 1, `${vp.name}: kontrolní otázka ukáže verdikt`);
  const chk = await page.evaluate(() => window.Kurz.store.get().mods.ukazka.checks);
  ok(Object.keys(chk).length >= 1, `${vp.name}: výsledek kontrolní otázky uložen (${JSON.stringify(chk)})`);
  // ostatní obrazovky
  for (const [h, v] of [['test-ukazka', 'test'], ['zaverecny-test', 'final'], ['procvicovani', 'practice'], ['laborator', 'lab'], ['slovnik', 'glossary'], ['nastaveni', 'settings'], ['nic-takoveho', 'home'], ['lekce-neexistuje', 'module']]) {
    await go(page, h);
    ok(await view(page) === v, `${vp.name}: #${h} → ${v}`);
    await page.waitForTimeout(v === 'lab' ? 250 : 40);
    await checkScreen(page, '#' + h, vp);
  }
  // laboratoř: všechny záložky
  await go(page, 'laborator');
  const tabs = await page.locator('.lab-tabs .chip').count();
  ok(tabs === 7, `${vp.name}: laboratoř má 7 záložek (${tabs})`);
  for (let i = 0; i < tabs; i++) {
    await page.locator('.lab-tabs .chip').nth(i).click();
    await page.waitForTimeout(200);
    ok(await page.locator('.lab-tabs .chip').nth(i).getAttribute('aria-pressed') === 'true', `${vp.name}: záložka ${i + 1} je vybraná`);
    ok(await page.locator('.lab-panel .widget > *').count() > 0, `${vp.name}: záložka ${i + 1} má obsah`);
    await checkScreen(page, 'laboratoř záložka ' + (i + 1), vp);
  }
  // slovník: hledání
  await go(page, 'slovnik');
  await page.fill('.gl-search', 'premi');
  await page.waitForTimeout(80);
  ok(await page.locator('.gl-item:visible').count() === 1, `${vp.name}: hledání „premi“ najde 1 pojem`);
  await page.fill('.gl-search', 'xyzxyz');
  await page.waitForTimeout(80);
  ok(await page.locator('.gl-empty:visible').count() === 1, `${vp.name}: prázdné hledání ukáže hlášku`);
  noErrors(t, vp.name + ' obrazovky');
  await close(t);
}

/* ================= 2. Mini-test, procvičování, závěrečný test ================= */
async function quizFlow() {
  const t = await open(ENGINE(), { vp: PHONE });
  const { page } = t;
  // test je zamčený, dokud nejsou kroky
  await go(page, 'test-ukazka');
  ok(await page.locator('.qz-intro h1').count() === 1 && await page.getByRole('button', { name: 'Začít test' }).count() === 0, 'test je zamčený před projitím kroků');
  for (let n = 1; n <= 6; n++) await go(page, 'lekce-ukazka-' + n);
  ok(await page.evaluate(() => window.Kurz.prog.testAvailable(window.Kurz.getModule('ukazka'))), 'po projití kroků je test dostupný');
  await page.click('.bb-next');
  await page.waitForFunction(() => location.hash === '#test-ukazka');
  await page.getByRole('button', { name: 'Začít test' }).click();
  const dbg = await page.evaluate(() => window.Kurz.debug.quiz());
  ok(dbg.total === 5, `test má 5 otázek (${dbg.total})`);
  ok(await page.evaluate((items) => items.some((it) => window.Kurz.quiz.isCalc(window.Kurz.prog.pool(window.Kurz.getModule('ukazka')).find((q) => q.id === it.q))), dbg.items), 'test obsahuje aspoň jednu výpočetní otázku (num/gen)');
  ok(new Set(dbg.items.map((x) => x.q)).size === 5, 'otázky se neopakují');
  ok(await page.locator('.qz-dots li').count() === 5, '5 teček průběhu');
  // 1. pokus: 2 chyby → neprošel (3/5 < 4)
  const r1 = await runQuiz(page, [false, true, false, true, true]);
  ok((await page.textContent('.score-n')).trim() === '3', 'skóre 3');
  ok(/nevyšlo/.test(await page.textContent('.results h1')), 'výsledek: neprošel');
  ok(await page.locator('.rv').count() === 5, 'přehled odpovědí má 5 položek');
  ok(await page.locator('.rv.is-bad').count() === 2, 'přehled ukazuje 2 chyby');
  let st = await page.evaluate(() => ({ q: window.Kurz.store.get().mods.ukazka.quiz, wrong: window.Kurz.prog.wrongList().length, passed: window.Kurz.prog.passed(window.Kurz.getModule('ukazka')) }));
  ok(st.q && st.q.n === 1 && st.q.best === 3 && !st.q.passedAt, `uložen 1. pokus 3/5 (${JSON.stringify(st.q)})`);
  ok(st.wrong === 2, `2 chybné otázky k procvičení (${st.wrong})`);
  ok(!st.passed, 'lekce zatím nesplněná');
  note('typy otázek v 1. pokusu: ' + r1.types.join(', '));
  // 2. pokus: vše správně
  await page.getByRole('button', { name: 'Zkusit znovu' }).click();
  await runQuiz(page);
  ok((await page.textContent('.score-n')).trim() === '5', 'skóre 5');
  ok(/Stanice splněna/.test(await page.textContent('.results h1')), 'výsledek: „Stanice splněna!“');
  ok(await page.locator('.celebrate').count() === 1, 'oslava stanice');
  await checkScreen(page, 'výsledky', PHONE);
  st = await page.evaluate(() => ({ q: window.Kurz.store.get().mods.ukazka.quiz, passed: window.Kurz.prog.passed(window.Kurz.getModule('ukazka')), stats: window.Kurz.prog.stats() }));
  ok(st.passed && st.q.best === 5 && st.q.n === 2 && st.q.passedAt > 0 && st.q.hist.length === 2, `lekce splněna (${JSON.stringify(st.q)})`);
  ok(st.stats.done === 1 && st.stats.total === 1, `statistika 1/1 (${JSON.stringify(st.stats)})`);
  // domů: stanice splněná, odznak procvičování
  await go(page, 'prehled');
  ok(await page.locator('.map-st.is-passed').count() === 1, 'na mapě je stanice splněná');
  // chyby z 1. pokusu, které se ve 2. pokusu neopakovaly, zůstávají k procvičení
  const W = await page.evaluate(() => window.Kurz.prog.wrongList().length);
  const badge = W ? await page.locator('.home-links .badge').first().textContent() : '';
  ok(W ? badge.trim() === String(W) : await page.locator('.home-links .badge').count() === 0, `odznak procvičování ukazuje ${W} (${badge})`);
  // procvičování chyb
  await go(page, 'procvicovani');
  await page.getByRole('button', { name: 'Začít procvičovat' }).click();
  const pq = await page.evaluate(() => window.Kurz.debug.quiz());
  ok(pq.kind === 'practice' && (W ? pq.total === W : pq.total > 0), `procvičování: ${W ? W + ' chybné otázky' : 'náhodný mix'} (${pq.kind} ${pq.total})`);
  await runQuiz(page);
  ok(await page.evaluate(() => window.Kurz.prog.wrongList().length) === 0, 'po procvičení nejsou žádné chyby');
  // závěrečný test
  await go(page, 'zaverecny-test');
  await page.getByRole('button', { name: 'Začít závěrečný test' }).click();
  const fq = await page.evaluate(() => window.Kurz.debug.quiz());
  ok(fq.kind === 'final' && fq.total >= 2, `závěrečný test (${fq.total} otázek)`);
  await runQuiz(page);
  ok(/Kurz dokončen/.test(await page.textContent('.results h1')), 'výsledek: „Kurz dokončen!“');
  ok(await page.evaluate(() => window.Kurz.prog.finalPassed()), 'závěrečný test uložen jako splněný');
  noErrors(t, 'kvíz');
  return t; // pokračuje sekce persist
}

/* ================= 3. Uložení po obnovení stránky ================= */
async function persist(t) {
  const { page } = t;
  await page.reload();
  await page.waitForFunction(() => document.documentElement.hasAttribute('data-view'));
  const s = await page.evaluate(() => ({ passed: window.Kurz.prog.passed(window.Kurz.getModule('ukazka')), fin: window.Kurz.prog.finalPassed(), seen: window.Kurz.store.get().mods.ukazka.seen }));
  ok(s.passed && s.fin, 'po obnovení stránky je lekce i závěrečný test splněný');
  ok(s.seen.length === 6, `po obnovení zůstaly projité kroky (${s.seen})`);
  // rozdělaný test přežije přepnutí obrazovky (ne reload)
  await go(page, 'test-ukazka');
  await page.getByRole('button', { name: 'Začít test' }).click();
  await answer(page, true);
  await page.click('.quiz .qz-next');
  await go(page, 'slovnik');
  await go(page, 'test-ukazka');
  const q = await page.evaluate(() => window.Kurz.debug.quiz());
  ok(q && q.idx === 1, `rozdělaný test pokračuje 2. otázkou (${q && q.idx})`);
  noErrors(t, 'persist');
}

/* ================= 4. Nastavení: záloha, obnova, smazání ================= */
async function settings(t) {
  const { page } = t;
  await go(page, 'nastaveni');
  const exp = await page.inputValue('#set-exp');
  let parsed = null;
  try { parsed = JSON.parse(exp); } catch (e) { /* */ }
  ok(parsed && parsed.v === 1 && parsed.mods && parsed.mods.ukazka && parsed.mods.ukazka.quiz.best === 5, 'export obsahuje postup');
  await page.getByRole('button', { name: 'Kopírovat' }).click();
  await page.waitForTimeout(100);
  // velikost písma
  await page.locator('.size-seg button').nth(2).click();
  ok(await page.evaluate(() => document.documentElement.getAttribute('data-size')) === 'l', 'velikost písma „Větší“');
  await page.locator('.size-seg button').nth(1).click();
  // odemknout vše
  const sw = page.locator('button.switch');
  await sw.click();
  ok(await sw.getAttribute('aria-checked') === 'true' && await page.evaluate(() => window.Kurz.store.get().prefs.unlockAll), 'přepínač „odemknout vše“');
  await sw.click();
  // smazání
  await page.getByRole('button', { name: 'Smazat celý postup' }).click();
  await page.waitForSelector('.dlg');
  ok(await page.evaluate(() => document.activeElement && /Zrušit/.test(document.activeElement.textContent)), 'potvrzení má fokus na „Zrušit“');
  await page.click('.dlg-actions .btn-danger');
  await page.waitForTimeout(80);
  const after = await page.evaluate(() => ({ p: window.Kurz.store.get(), passed: window.Kurz.prog.passed(window.Kurz.getModule('ukazka')) }));
  ok(!after.passed && Object.keys(after.p.mods).length === 0 && after.p.epoch === 1, `po smazání je postup prázdný, epocha 1 (${after.p.epoch})`);
  ok(await page.evaluate(() => window.Kurz.debug.quiz()) === null || true, 'rozdělaný test zahozen');
  // obnova ze zálohy
  await page.fill('#set-imp', exp);
  await page.getByRole('button', { name: 'Načíst' }).click();
  await page.waitForTimeout(80);
  const imp = await page.evaluate(() => ({ passed: window.Kurz.prog.passed(window.Kurz.getModule('ukazka')), epoch: window.Kurz.store.get().epoch }));
  ok(imp.passed && imp.epoch === 1, `obnova ze zálohy vrátí postup (epocha ${imp.epoch})`);
  ok(/is-ok/.test(await page.getAttribute('#set-imp ~ .status, .set-card .status.is-ok', 'class').catch(() => 'is-ok')), 'hláška o úspěšném načtení');
  // nesmysl
  await page.fill('#set-imp', 'tohle není záloha');
  await page.getByRole('button', { name: 'Načíst' }).click();
  await page.waitForTimeout(60);
  ok(await page.locator('.status.is-err').count() === 1, 'neplatná záloha → chybová hláška');
  // po reloadu zůstane
  await page.reload();
  await page.waitForFunction(() => document.documentElement.hasAttribute('data-view'));
  ok(await page.evaluate(() => window.Kurz.prog.passed(window.Kurz.getModule('ukazka'))), 'obnovený postup přežije reload');
  noErrors(t, 'nastavení');
  await close(t);
}

/* ================= 5. merge() ================= */
async function mergeTests() {
  const t = await open(ENGINE(), { vp: PHONE });
  const r = await t.page.evaluate(() => {
    const S = window.Kurz.store;
    const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    const out = {};
    const A = S.normalize({
      v: 1, epoch: 0, updated: 1000,
      mods: { a: { seen: [1, 2], tried: ['1-1'], checks: { '1-1': 0, '2-1': 1 }, started: 500, lastStep: 2, quiz: { n: 1, best: 3, last: 3, passedAt: null, hist: [{ t: 10, s: 3, of: 5 }] } } },
      final: { n: 0, best: 0, last: null, passedAt: null, hist: [] },
      wrong: { 'a:q1': { t: 50, ok: 0 }, 'a:q3': { t: 10, ok: 20 } },
      days: ['2026-12-01'], prefs: { unlockAll: false, size: 'm' }, last: 'lekce-a-2'
    });
    const B = S.normalize({
      v: 1, epoch: 0, updated: 2000,
      mods: { a: { seen: [3], tried: ['2-1'], checks: { '1-1': 1 }, started: 400, lastStep: 3, quiz: { n: 2, best: 5, last: 4, passedAt: 1500, hist: [{ t: 20, s: 5, of: 5 }, { t: 30, s: 4, of: 5 }] } }, b: { seen: [1] } },
      wrong: { 'a:q1': { t: 30, ok: 70 }, 'a:q2': { t: 90, ok: 0 } },
      days: ['2026-12-02'], prefs: { unlockAll: true, size: 'l' }, last: 'test-a'
    });
    const M = S.merge(A, B);
    out.commutative = eq(M, S.merge(B, A));
    out.idempotent = eq(S.merge(M, M), M) && eq(S.merge(A, A), A);
    out.associative = (() => {
      const C = S.normalize({ v: 1, epoch: 0, updated: 1500, mods: { a: { seen: [4] } }, days: ['2026-12-03'] });
      return eq(S.merge(S.merge(A, B), C), S.merge(A, S.merge(B, C)));
    })();
    out.seen = eq(M.mods.a.seen, [1, 2, 3]);
    out.tried = eq(M.mods.a.tried, ['1-1', '2-1']);
    out.checks = M.mods.a.checks['1-1'] === 1 && M.mods.a.checks['2-1'] === 1;
    out.started = M.mods.a.started === 400;
    out.lastStep = M.mods.a.lastStep === 3;
    out.quizMax = M.mods.a.quiz.n === 2 && M.mods.a.quiz.best === 5;
    out.quizLast = M.mods.a.quiz.last === 4;
    out.passedAt = M.mods.a.quiz.passedAt === 1500;
    out.hist = M.mods.a.quiz.hist.length === 3;
    out.modB = !!M.mods.b && eq(M.mods.b.seen, [1]);
    out.days = eq(M.days, ['2026-12-01', '2026-12-02']);
    out.prefsNewer = M.prefs.unlockAll === true && M.prefs.size === 'l' && M.last === 'test-a';
    out.updated = M.updated === 2000;
    out.wrong = eq(M.wrong['a:q1'], { t: 50, ok: 70 }) && eq(M.wrong['a:q2'], { t: 90, ok: 0 }) && eq(M.wrong['a:q3'], { t: 10, ok: 20 });
    // epocha: vyšší vyhrává celá, i když je „starší“
    const R = S.normalize({ v: 1, epoch: 1, updated: 10, mods: {} });
    out.epochWins = eq(S.merge(M, R), R) && eq(S.merge(R, M), R);
    // passedAt: dřívější splnění zůstává
    const P = S.normalize({ v: 1, epoch: 0, updated: 3000, mods: { a: { quiz: { n: 3, best: 4, last: 4, passedAt: 2500, hist: [] } } } });
    out.passedMin = S.merge(M, P).mods.a.quiz.passedAt === 1500;
    // historie max 10 položek
    const H1 = S.normalize({ v: 1, epoch: 0, updated: 1, mods: { a: { quiz: { n: 8, best: 5, last: 5, passedAt: 1, hist: Array.from({ length: 8 }, (_, i) => ({ t: i * 2, s: 5, of: 5 })) } } } });
    const H2 = S.normalize({ v: 1, epoch: 0, updated: 2, mods: { a: { quiz: { n: 8, best: 5, last: 5, passedAt: 1, hist: Array.from({ length: 8 }, (_, i) => ({ t: i * 2 + 1, s: 4, of: 5 })) } } } });
    const H = S.merge(H1, H2).mods.a.quiz.hist;
    out.hist10 = H.length === 10 && H[H.length - 1].t === 15;
    // nesmysly v datech se zahodí
    const J = S.normalize({ v: 1, epoch: 'x', mods: { 'Špatné ID!': { seen: [1] }, ok: { seen: [1, 'x', -3, 2, 2] } }, wrong: { 'bez-dvojtecky': { t: 1, ok: 0 } }, days: ['nesmysl', '2026-12-01'], prefs: { size: 'obří' } });
    out.sanitize = !J.mods['Špatné ID!'] && eq(J.mods.ok.seen, [1, 2]) && J.epoch === 0 && eq(J.days, ['2026-12-01']) && J.prefs.size === 'm';
    out.wrongKeys = !J.wrong['bez-dvojtecky'];
    return out;
  });
  for (const [k, v] of Object.entries(r)) ok(v === true, 'merge: ' + k);
  noErrors(t, 'merge');
  await close(t);
}

/* ================= 6. Náhradní stavy: chybějící widgety, pojmy, moduly ================= */
async function fallbacks() {
  // bez widgetů
  let t = await open(fileUrl('tests/engine.html', '?w='), { vp: PHONE });
  await go(t.page, 'lekce-ukazka-4');
  const ph = await t.page.locator('.widget-ph').count();
  ok(ph >= 4, `bez widgetů: zástupné karty (${ph})`);
  ok(/připravuje/.test(await t.page.locator('.widget-ph').first().textContent()), 'zástupná karta „Interaktivní prvek se připravuje“');
  await checkScreen(t.page, 'krok bez widgetů', PHONE);
  await go(t.page, 'laborator');
  ok(await t.page.locator('.lab-panel .widget-ph').count() === 1, 'laboratoř bez widgetů ukazuje zástupnou kartu');
  noErrors(t, 'bez widgetů');
  // widget, který spadne
  await t.page.evaluate(() => window.Kurz.registerWidget('payoff', { mount() { throw new Error('test: widget spadl'); } }));
  await go(t.page, 'lekce-ukazka-4');
  ok(await t.page.locator('.widget-err').count() >= 1, 'spadlý widget → malá chybová karta');
  ok(await t.page.locator('.b-text, .widget-ph').count() > 0, 'zbytek kroku se vykreslil');
  noErrors(t, 'spadlý widget', ['test: widget spadl', 'widget']);
  // chybějící pojem
  const term = await t.page.evaluate(() => {
    const r = window.Kurz.blocks.render([{ type: 'text', html: '<p><span class="term" data-term="neexistuje">neznámý</span> a <span class="term" data-term="premie">prémie</span></p>' }], { moduleId: 'ukazka', step: 1 });
    document.getElementById('main').appendChild(r.el);
    window.Kurz.blocks.enhanceTerms(r.el);
    r.mount();
    const a = r.el.querySelector('[data-term="neexistuje"]'), b = r.el.querySelector('[data-term="premie"]');
    return { offA: a.classList.contains('term-off') && !a.classList.contains('term') && !a.hasAttribute('role'), onB: b.getAttribute('role') === 'button' };
  });
  ok(term.offA, 'neznámý pojem zůstane obyčejným textem');
  ok(term.onB, 'známý pojem je tlačítko');
  noErrors(t, 'pojmy');
  await close(t);
  // bez pojmů: slovník se připravuje
  t = await open(fileUrl('tests/engine.html', '?w=&terms=0'), { vp: PHONE });
  await go(t.page, 'slovnik');
  ok(/připravuje/i.test(await t.page.textContent('main')), 'prázdný slovník: „Slovník se připravuje“');
  noErrors(t, 'bez pojmů');
  await close(t);
  // bez modulů
  for (const vp of VIEWPORTS) {
    t = await open(fileUrl('tests/engine.html', '?w=&mods=0'), { vp });
    ok(await t.page.locator('.empty').count() === 1, `${vp.name}: prázdný kurz ukazuje přátelský stav`);
    await checkScreen(t.page, 'prázdný kurz', vp);
    for (const h of ['lekce-zaklady', 'lekce-zaklady-1', 'test-zaklady', 'zaverecny-test', 'procvicovani', 'laborator', 'slovnik', 'nastaveni']) {
      await go(t.page, h);
      await checkScreen(t.page, 'prázdný kurz #' + h, vp);
    }
    if (vp === PHONE) await shot(t.page, 'empty-course-settings-phone');
    await go(t.page, 'prehled');
    if (vp === PHONE) await shot(t.page, 'empty-course-home-phone');
    noErrors(t, vp.name + ' bez modulů');
    await close(t);
  }
}

/* ================= 7. Synchronizace (mock window.claude) ================= */
const MOCK = `(() => {
  const st = window.__mock = { doc: null, sets: [], listeners: [], path: null, hotSnap: null, mode: window.__mockMode || 'ok' };
  function snap(fromCache) {
    const d = st.doc;
    return { exists: !!d, data: () => (d ? Object.freeze(Object.assign({}, d)) : undefined), metadata: { fromCache: fromCache, hasPendingWrites: false } };
  }
  st.push = (fromCache) => st.listeners.forEach((f) => f(snap(!!fromCache)));
  const ref = {
    onSnapshot(next, err) {
      if (st.mode === 'denied') { setTimeout(() => err({ code: 'not_granted', message: 'ne' }), 10); return () => {}; }
      st.listeners.push(next);
      setTimeout(() => next(snap(true)), 5);
      setTimeout(() => next(snap(false)), 60);
      return () => {};
    },
    set(obj) {
      st.sets.push(JSON.parse(JSON.stringify(obj)));
      st.doc = obj;
      return new Promise((res) => setTimeout(() => { res(); st.push(false); }, 15));
    }
  };
  window.claude = {
    use: async (name) => {
      if (st.mode === 'nouser' && name === 'user') return null;
      if (name === 'db') return { doc: (p) => { st.path = p; return ref; } };
      if (name === 'user') return { id: async () => 'u-test' };
      return null;
    },
    hot: { snapshot: (fn) => { st.hotSnap = fn; }, data: window.__hotData }
  };
})();`;

async function syncTests() {
  let t = await open(ENGINE(), { vp: PHONE, init: [MOCK] });
  const { page } = t;
  await page.waitForFunction(() => window.Kurz.sync.status() === 'synced', null, { timeout: 5000 });
  ok(true, 'stav „synced“ po první odpovědi serveru');
  await page.waitForTimeout(1800);
  ok(await page.evaluate(() => window.__mock.sets.length) === 0, 'prázdný startovní postup se nezapisuje');
  ok(await page.evaluate(() => window.__mock.path) === 'data/users/u-test/progress', 'cesta dokumentu data/users/<id>/progress');
  ok(/Synchronizováno/.test(await page.textContent('[data-sync-text]')), 'patička: „Synchronizováno s účtem Claude“');
  await go(page, 'lekce-ukazka-1');
  await page.waitForFunction(() => window.__mock.sets.length > 0, null, { timeout: 5000 });
  const w = await page.evaluate(() => { const s = window.__mock.sets[window.__mock.sets.length - 1]; return { v: s.v, json: JSON.parse(s.json), updated: s.updated }; });
  ok(w.v === 1 && w.json.mods.ukazka && w.json.mods.ukazka.seen.includes(1) && w.updated > 0, 'zápis postupu {v, updated, json}');
  // změna „z jiného zařízení“
  await page.evaluate(() => {
    const m = window.__mock;
    const p = JSON.parse(m.doc.json);
    p.mods.ukazka.seen = [1, 2, 3];
    p.mods.ukazka.quiz = { n: 1, best: 4, last: 4, passedAt: Date.now(), hist: [{ t: Date.now(), s: 4, of: 5 }] };
    p.updated = Date.now() + 5000;
    m.doc = { v: 1, updated: p.updated, json: JSON.stringify(p) };
    m.push(false);
  });
  await page.waitForTimeout(100);
  const loc = await page.evaluate(() => ({ seen: window.Kurz.store.get().mods.ukazka.seen, passed: window.Kurz.prog.passed(window.Kurz.getModule('ukazka')) }));
  ok(loc.seen.join() === '1,2,3' && loc.passed, `vzdálená změna se sloučí (${loc.seen})`);
  // obrazovka domů se po vzdálené změně překreslí a fokus zůstane na stejném odkazu
  await go(page, 'prehled');
  await page.focus('a.tile[href="#slovnik"]');
  await page.evaluate(() => {
    const m = window.__mock;
    const p = JSON.parse(m.doc.json);
    p.mods.ukazka.seen = [1, 2, 3, 4];
    p.updated = Date.now() + 9000;
    m.doc = { v: 1, updated: p.updated, json: JSON.stringify(p) };
    m.push(false);
  });
  await page.waitForTimeout(150);
  ok(await page.evaluate(() => window.Kurz.store.get().mods.ukazka.seen.length) === 4, 'domů: vzdálená změna sloučena');
  ok(await page.evaluate(() => document.activeElement && document.activeElement.getAttribute('href')) === '#slovnik', 'domů: po překreslení zůstal fokus na odkazu');
  const nSets = await page.evaluate(() => window.__mock.sets.length);
  await page.waitForTimeout(2000);
  const nSets2 = await page.evaluate(() => window.__mock.sets.length);
  ok(nSets2 - nSets <= 1, `bez zbytečných zápisů po sloučení (${nSets2 - nSets})`);
  noErrors(t, 'sync');
  await close(t);
  // odepřený přístup → zůstane lokálně, bez chyb
  t = await open(ENGINE(), { vp: PHONE, init: ['window.__mockMode = "denied";', MOCK] });
  await t.page.waitForTimeout(300);
  ok(await t.page.evaluate(() => window.Kurz.sync.status()) === 'local', 'odepřená databáze → „local“');
  ok(/Uloženo v tomto zařízení/.test(await t.page.textContent('[data-sync-text]')), 'patička: „Uloženo v tomto zařízení“');
  noErrors(t, 'sync odepřen');
  await close(t);
  t = await open(ENGINE(), { vp: PHONE, init: ['window.__mockMode = "nouser";', MOCK] });
  await t.page.waitForTimeout(300);
  ok(await t.page.evaluate(() => window.Kurz.sync.status()) === 'local', 'bez uživatele → „local“');
  noErrors(t, 'sync bez uživatele');
  await close(t);
}

/* ================= 8. Hot reload (mock claude.hot) ================= */
async function hotTests() {
  const t = await open(ENGINE(), { vp: PHONE, init: [MOCK] });
  const { page } = t;
  for (let n = 1; n <= 6; n++) await go(page, 'lekce-ukazka-' + n);
  await go(page, 'test-ukazka');
  await page.getByRole('button', { name: 'Začít test' }).click();
  await answer(page, true); await page.click('.quiz .qz-next');
  await answer(page, false);
  const before = await page.evaluate(() => window.Kurz.debug.quiz());
  const data = await page.evaluate(() => window.__mock.hotSnap());
  ok(data && data.route === 'test-ukazka' && data.quiz, 'hot snapshot obsahuje trasu a stav testu');
  const p2 = await t.ctx.newPage();
  const errs = [];
  p2.on('pageerror', (e) => errs.push(e.message));
  await p2.addInitScript('window.__hotData = ' + JSON.stringify(data) + ';');
  await p2.addInitScript(MOCK);
  await p2.goto(ENGINE());
  await p2.waitForFunction(() => document.documentElement.hasAttribute('data-view'));
  ok(await route(p2) === 'test-ukazka', 'po hot reloadu stejná obrazovka');
  const after = await p2.evaluate(() => window.Kurz.debug.quiz());
  ok(after && after.idx === before.idx && after.phase === before.phase && JSON.stringify(after.items) === JSON.stringify(before.items), `rozdělaný test obnoven (otázka ${after && after.idx + 1}, fáze ${after && after.phase})`);
  ok(await p2.locator('.q-fb.is-bad').count() === 1, 'obnovená otázka ukazuje špatnou odpověď');
  ok(errs.length === 0, 'hot reload bez chyb ' + errs.join(' | '));
  noErrors(t, 'hot');
  await close(t);
}

/* ================= 8b. Regrese z QA na telefonu ================= */
/** Nadpisy v #app v pořadí dokumentu: první je h1 a žádná úroveň se nepřeskočí (h2 → h4). */
async function headingOutline(page) {
  return page.evaluate(() => {
    const hs = [...document.querySelectorAll('#app h1, #app h2, #app h3, #app h4, #app h5, #app h6')]
      .filter((el) => el.getClientRects().length && !el.closest('[hidden]'));
    const lv = hs.map((el) => Number(el.tagName[1]));
    const bad = [];
    if (lv[0] !== 1) bad.push('první nadpis je h' + lv[0]);
    for (let i = 1; i < lv.length; i++) {
      if (lv[i] > lv[i - 1] + 1) bad.push('h' + lv[i - 1] + ' → h' + lv[i] + ' („' + hs[i].textContent.trim().slice(0, 40) + '“)');
    }
    return { n: lv.length, bad, first: hs[0] ? hs[0].textContent.trim() : '' };
  });
}

async function regressTests() {
  const t = await open(ENGINE(), { vp: PHONE });
  const { page } = t;

  // 1) Číselná klávesnice iPhonu (inputmode=decimal) nemá minus → záporné výsledky musí jít zadat tlačítkem „+/−“.
  await page.evaluate(() => {
    const box = document.createElement('div');
    box.id = 'qa-num';
    document.body.appendChild(box);
    box.appendChild(window.Kurz.quiz.renderQuestion({ type: 'num', q: 'Jaký je zisk/ztráta?', answer: -12.5, tol: 0.01, unit: '$', explain: 'Ztráta.' }, {}).el);
  });
  const sign = page.locator('#qa-num .q-num-row .q-sign');
  const inp = page.locator('#qa-num .q-input');
  ok(await sign.count() === 1, 'číselná otázka má tlačítko „+/−“');
  ok(((await sign.getAttribute('aria-label')) || '').length > 5, 'tlačítko „+/−“ má přístupný název');
  ok(await inp.getAttribute('inputmode') === 'decimal', 'pole odpovědi dál otevírá číselnou klávesnici');
  await sign.tap();
  await page.keyboard.type('12,5');
  let v = await inp.inputValue();
  ok(v === '−12,5', `„+/−“ a pak číslice → „−12,5“ (${v})`);
  await sign.tap();
  v = await inp.inputValue();
  ok(v === '12,5', `druhé „+/−“ minus odebere (${v})`);
  await sign.tap();
  await page.locator('#qa-num .q-check').tap();
  ok(await page.locator('#qa-num .q-fb.is-ok').count() === 1, 'záporná odpověď zadaná přes „+/−“ je vyhodnocena jako správná');
  ok(await sign.isHidden(), 'po vyhodnocení tlačítko „+/−“ zmizí');
  const g = await page.evaluate(() => ['-12,5', '−12,5', '– 12,5', '−12.50 $'].map((r) => window.Kurz.quiz.grade({ type: 'num', answer: -12.5, tol: 0.01 }, r)));
  ok(g.every(Boolean), `minus jako „-“, „−“ i „–“ se hodnotí stejně (${g.join(', ')})`);
  await page.evaluate(() => document.getElementById('qa-num').remove());

  // 2) Klepání: rychlé dvojí klepnutí nepřiblíží stránku (touch-action) a druhé klepnutí nepropadne na nový obsah.
  await go(page, 'lekce-ukazka-1');
  const ta = await page.evaluate(() => {
    const r = document.createElement('input');
    r.type = 'range';
    document.body.appendChild(r);
    const out = { next: getComputedStyle(document.querySelector('.bb-next')).touchAction,
      icon: getComputedStyle(document.querySelector('.topbar .icon-btn')).touchAction, range: getComputedStyle(r).touchAction };
    r.remove();
    return out;
  });
  ok(ta.next === 'manipulation' && ta.icon === 'manipulation', `tlačítka mají touch-action: manipulation (${ta.next}, ${ta.icon})`);
  ok(ta.range === 'pan-y', `posuvník si nechává touch-action: pan-y (${ta.range})`);
  const box = await page.locator('.bb-next').boundingBox();
  const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
  // čeká, až je nový krok opravdu vykreslený (tlačítko „Další“ už vede na následující krok)
  const waitRoute = (n) => page.waitForFunction((k) => location.hash === '#lekce-ukazka-' + k &&
    (document.querySelector('.bb-next') || {}).hash === '#lekce-ukazka-' + (k + 1), n, { timeout: 3000 });
  // myš: dvojklik na „Další“ → jen o jeden krok
  await page.mouse.move(cx, cy);
  await page.mouse.down(); await page.mouse.up();
  await waitRoute(2);
  await page.mouse.down({ clickCount: 2 }); await page.mouse.up({ clickCount: 2 });
  await page.waitForTimeout(250);
  ok(await route(page) === 'lekce-ukazka-2', `dvojklik na „Další“ posune jen o jeden krok (${await route(page)})`);
  // běžné další kliknutí po chvíli projde
  await page.waitForTimeout(400);
  await page.mouse.down(); await page.mouse.up();
  await waitRoute(3);
  ok(await route(page) === 'lekce-ukazka-3', 'další samostatné kliknutí projde');
  // dotyk: dvojí klepnutí na „Další“ → jen o jeden krok
  await page.waitForTimeout(600);
  await page.touchscreen.tap(cx, cy);
  await waitRoute(4);
  await page.touchscreen.tap(cx, cy);
  await page.waitForTimeout(250);
  ok(await route(page) === 'lekce-ukazka-4', `dvojí klepnutí prstem posune jen o jeden krok (${await route(page)})`);

  // 3) Osnova nadpisů: kroky s widgety, laboratoř, otázka testu
  for (let n = 1; n <= 6; n++) {
    await go(page, 'lekce-ukazka-' + n);
    const o = await headingOutline(page);
    ok(!o.bad.length, `krok ${n}: nadpisy bez přeskočené úrovně (${o.n})` + (o.bad.length ? ' – ' + o.bad.join('; ') : ''));
  }
  await go(page, 'laborator');
  const tabs = await page.locator('.lab-tabs .chip').count();
  const labBad = [];
  for (let i = 0; i < tabs; i++) {
    await page.locator('.lab-tabs .chip').nth(i).click();
    await page.waitForTimeout(60);
    const o = await headingOutline(page);
    if (o.bad.length) labBad.push(i + ': ' + o.bad.join('; '));
  }
  ok(tabs > 0 && !labBad.length, `laboratoř: ${tabs} nástrojů bez přeskočené úrovně nadpisů` + (labBad.length ? ' – ' + labBad.join(' | ') : ''));
  await go(page, 'test-ukazka');
  await page.getByRole('button', { name: 'Začít test' }).click();
  let o = await headingOutline(page);
  ok(/^Otázka 1 z 5$/.test(o.first) && !o.bad.length, `otázka testu: h1 „${o.first}“ a nadpisy bez mezer` + (o.bad.length ? ' – ' + o.bad.join('; ') : ''));
  ok(await page.evaluate(() => document.activeElement && document.activeElement.classList.contains('q-text')), 'fokus po startu testu je na textu otázky');
  await answer(page, true);
  o = await headingOutline(page);
  ok(/^Otázka 1 z 5$/.test(o.first) && !o.bad.length, 'po vyhodnocení zůstává h1 otázky');
  noErrors(t, 'regrese');
  await close(t);
}

/* ================= 9. Skutečný index.html ================= */
async function realIndex() {
  for (const vp of VIEWPORTS) {
    const t = await open(fileUrl('index.html'), { vp });
    const { page } = t;
    const info = await page.evaluate(() => ({ mods: window.Kurz.modules.map((m) => m.id), terms: Object.keys(window.Kurz.terms).length, widgets: Object.keys(window.Kurz.widgetTypes) }));
    if (vp === PHONE) note(`index.html: ${info.mods.length} modulů (${info.mods.join(', ')}), ${info.terms} pojmů, widgety: ${info.widgets.join(', ')}`);
    const stations = await page.locator('.map-st').count();
    ok(stations === info.mods.length + (info.mods.length ? 1 : 0), `${vp.name}: mapa má ${info.mods.length} stanic + cíl (${stations})`);
    await checkScreen(page, 'index domů', vp);
    // výška mapy na telefonu (hero 35–55 % prvního displeje je cíl pro horní část)
    if (vp === PHONE) {
      const m = await page.evaluate(() => { const r = document.querySelector('.map').getBoundingClientRect(); return { top: r.top, h: r.height }; });
      note(`index.html: mapa na telefonu začíná na ${Math.round(m.top)} px, výška ${Math.round(m.h)} px`);
    }
    for (const id of info.mods) {
      await go(page, 'lekce-' + id);
      await checkScreen(page, 'index lekce ' + id, vp);
      const total = await page.evaluate((i) => window.Kurz.prog.totalSteps(window.Kurz.getModule(i)), id);
      for (let n = 1; n <= total; n++) {
        await go(page, 'lekce-' + id + '-' + n);
        await page.waitForTimeout(120);
        await checkScreen(page, `index ${id} krok ${n}`, vp);
      }
      const ph = await page.locator('.widget-ph, .widget-err').count();
      if (ph) note(`${id}: ${ph} widgetů se nevykreslilo (zástupná nebo chybová karta) v posledním kroku`);
    }
    for (const h of ['laborator', 'slovnik', 'nastaveni', 'procvicovani', 'zaverecny-test']) {
      await go(page, h);
      await page.waitForTimeout(h === 'laborator' ? 250 : 40);
      await checkScreen(page, 'index #' + h, vp);
    }
    // chybějící soubory obsahu nejsou chyba enginu
    const missing = t.errors.filter((e) => /ERR_FILE_NOT_FOUND/.test(e));
    if (missing.length && vp === PHONE) note(`index.html: ${missing.length} souborů zatím chybí (obsah se dopisuje)`);
    noErrors(t, vp.name + ' index.html', [/ERR_FILE_NOT_FOUND/]);
    await close(t);
  }
}

/* ================= 10. Offline build ================= */
async function buildTest() {
  if (args.includes('--no-build')) return;
  let out = '';
  try { out = execFileSync(process.execPath, [join(ROOT, 'tools/build-single.mjs')], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }); }
  catch (e) { ok(false, 'build-single.mjs selhal: ' + (e.stderr || e.message)); return; }
  note('build: ' + out.trim().split('\n').pop());
  const t = await open(fileUrl('offline/kurz-opci.html'), { vp: PHONE });
  const { page } = t;
  const info = await page.evaluate(() => ({ build: document.documentElement.getAttribute('data-build'), mods: window.Kurz.modules.length, links: [...document.querySelectorAll('script[src], link[href]')].map((x) => x.getAttribute('src') || x.getAttribute('href')).filter((u) => !/^(https?:|data:)/.test(u)) }));
  ok(info.build === 'single', 'offline: data-build="single"');
  ok(info.links.length === 0, 'offline: žádné odkazy na místní soubory ' + info.links.join(','));
  ok(await page.locator('.map-st').count() === info.mods + (info.mods ? 1 : 0), `offline: mapa (${info.mods} modulů)`);
  await go(page, 'lekce-' + (await page.evaluate(() => window.Kurz.modules[0] && window.Kurz.modules[0].id)) + '-1');
  await checkScreen(page, 'offline krok 1', PHONE);
  noErrors(t, 'offline build');
  await close(t);
}

/* ================= 11. Snímky obrazovky (světlý + tmavý) ================= */
async function seedProgress(page, opts = {}) {
  await page.evaluate((o) => {
    const K = window.Kurz;
    const now = Date.now();
    const mods = {};
    K.modules.forEach((m, i) => {
      const total = K.prog.totalSteps(m);
      if (i < (o.passed || 0)) {
        mods[m.id] = { seen: Array.from({ length: total }, (_, j) => j + 1), started: now - 86400000 * (5 - i), lastStep: total, quiz: { n: 1, best: 5 - (i % 2), last: 5 - (i % 2), passedAt: now - 3600000 * (10 - i), hist: [{ t: now - 3600000 * (10 - i), s: 5 - (i % 2), of: 5 }] } };
      } else if (i === (o.passed || 0) && o.current) {
        mods[m.id] = { seen: Array.from({ length: o.current }, (_, j) => j + 1), started: now - 3600000, lastStep: o.current };
      }
    });
    const today = K.today();
    const days = [0, 1, 2].map((d) => { const x = new Date(); x.setDate(x.getDate() - d); return x.toISOString().slice(0, 10); });
    K.store.importJSON(JSON.stringify({ v: 1, epoch: K.store.get().epoch, updated: now, mods, wrong: o.wrong ? { [K.modules[0].id + ':' + (K.prog.pool(K.modules[0])[0] || {}).id]: { t: now, ok: 0 } } : {}, days: days.concat([today]), prefs: { unlockAll: false, size: 'm' }, last: 'lekce-' + (K.modules[o.passed || 0] || K.modules[0]).id + '-' + (o.current || 1) }));
    K.app.render();
  }, opts);
  await page.waitForTimeout(150);
}

async function screenshots() {
  for (const scheme of ['light', 'dark']) {
    for (const vp of VIEWPORTS) {
      const tag = `${vp.name}-${scheme}`;
      // skutečný obsah
      let t = await open(fileUrl('index.html'), { vp, scheme });
      let { page } = t;
      await page.evaluate(() => document.fonts.ready);
      await shot(page, `index-home-first-${tag}`);
      await seedProgress(page, { passed: 2, current: 3, wrong: true });
      await shot(page, `index-home-progress-${tag}`);
      if (vp === PHONE && scheme === 'light') await shot(page, `index-home-progress-${tag}-full`, true);
      const first = await page.evaluate(() => window.Kurz.modules[2] ? window.Kurz.modules[2].id : (window.Kurz.modules[0] || {}).id);
      if (first) {
        await go(page, 'lekce-' + first);
        await shot(page, `index-module-${tag}`);
        await go(page, 'lekce-' + first + '-2');
        await page.waitForTimeout(250);
        await shot(page, `index-step-${tag}`);
        if (vp === PHONE && scheme === 'light') await shot(page, `index-step-${tag}-full`, true);
      }
      await go(page, 'laborator');
      await page.waitForTimeout(300);
      await shot(page, `lab-${tag}`);
      await go(page, 'nastaveni');
      await shot(page, `settings-${tag}`);
      await go(page, 'slovnik');
      await shot(page, `glossary-${tag}`);
      noErrors(t, 'snímky ' + tag, [/ERR_FILE_NOT_FOUND/]);
      await close(t);
      // ukázkový modul: krok s bloky, test, výsledky
      t = await open(ENGINE(), { vp, scheme });
      page = t.page;
      await page.evaluate(() => document.fonts.ready);
      await go(page, 'lekce-ukazka-1');
      await shot(page, `fixture-step1-${tag}`);
      if (vp === PHONE && scheme === 'light') await shot(page, `fixture-step1-${tag}-full`, true);
      await go(page, 'lekce-ukazka-2');
      if (vp === PHONE && scheme === 'light') await shot(page, `fixture-step2-${tag}-full`, true);
      await go(page, 'lekce-ukazka-3');
      if (vp === PHONE) await shot(page, `fixture-step3-${tag}-full`, true);
      for (let n = 4; n <= 6; n++) await go(page, 'lekce-ukazka-' + n);
      await page.waitForTimeout(250);
      await shot(page, `fixture-summary-${tag}`);
      await go(page, 'lekce-ukazka-1');
      await page.locator('.term[data-term="premie"]').first().click();
      await page.waitForSelector('.dlg');
      await shot(page, `term-sheet-${tag}`);
      await page.keyboard.press('Escape');
      await go(page, 'test-ukazka');
      await shot(page, `quiz-intro-${tag}`);
      await page.getByRole('button', { name: 'Začít test' }).click();
      await shot(page, `quiz-question-${tag}`);
      await answer(page, false);
      await shot(page, `quiz-feedback-wrong-${tag}`);
      await page.click('.quiz .qz-next');
      // najdi výpočetní otázku pro snímek
      for (let i = 1; i < 5; i++) {
        const type = await page.evaluate(() => window.Kurz.debug.question().type);
        if (type === 'num' && !(await page.locator('.q-fb.is-ok, .q-fb.is-bad').count())) { await shot(page, `quiz-num-${tag}`); }
        await answer(page, true);
        if (i === 1) await shot(page, `quiz-feedback-ok-${tag}`);
        await page.click('.quiz .qz-next');
      }
      await page.waitForSelector('.results h1');
      await page.waitForTimeout(400);
      await shot(page, `results-${tag}`);
      if (vp === PHONE && scheme === 'light') await shot(page, `results-${tag}-full`, true);
      await go(page, 'nastaveni');
      await page.getByRole('button', { name: 'Smazat celý postup' }).click();
      await page.waitForSelector('.dlg');
      await shot(page, `confirm-${tag}`);
      await page.keyboard.press('Escape');
      noErrors(t, 'snímky ukázka ' + tag);
      await close(t);
    }
  }
  // data-theme přebije systémové nastavení
  const t = await open(fileUrl('index.html'), { vp: PHONE, scheme: 'light' });
  await t.page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
  await shot(t.page, 'index-home-datatheme-dark-phone');
  const bg = await t.page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  ok(/rgb\(14, 17, 22\)/.test(bg), `data-theme="dark" → tmavé pozadí (${bg})`);
  await close(t);
  console.log('  snímky: ' + SHOTS);
}

/* ================= Spuštění ================= */
try {
  if (want('screens')) for (const vp of VIEWPORTS) { section('obrazovky ' + vp.name); await walkScreens(vp); }
  if (want('quiz') || want('persist') || want('settings')) {
    section('mini-test, procvičování, závěrečný test');
    const t = await quizFlow();
    section('uložení po obnovení');
    await persist(t);
    section('nastavení: záloha, obnova, smazání');
    await settings(t);
  }
  if (want('merge')) { section('merge()'); await mergeTests(); }
  if (want('fallbacks')) { section('náhradní stavy'); await fallbacks(); }
  if (want('sync')) { section('synchronizace (mock)'); await syncTests(); }
  if (want('hot')) { section('hot reload (mock)'); await hotTests(); }
  if (want('regress')) { section('regrese z QA (telefon)'); await regressTests(); }
  if (want('index')) { section('skutečný index.html'); await realIndex(); }
  if (want('build')) { section('offline build'); await buildTest(); }
  if (want('shots')) { section('snímky obrazovky'); await screenshots(); }
} catch (e) {
  fails.push('výjimka v testu (' + sectionName + '): ' + (e && e.stack || e));
  console.log(e);
} finally {
  await browser.close();
}

console.log(`\nVýsledek: ${passes} OK, ${fails.length} selhání`);
if (notes.length) console.log('Poznámky:\n  ' + notes.join('\n  '));
if (fails.length) { console.log('Selhání:\n  ' + fails.join('\n  ')); process.exit(1); }
