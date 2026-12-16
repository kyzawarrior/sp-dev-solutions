// Kontrola PWA: manifest, ikony, service worker a spuštění bez připojení.
// Spustí vlastní server (python3 -m http.server) na portu 8701 a po testu ho zase zastaví.
// Spuštění: node tests/engine-pwa.mjs [--port 8701]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const PORT = Number(args[args.indexOf('--port') + 1]) || 8701;
const BASE = `http://localhost:${PORT}/`;

let passes = 0;
const fails = [];
const ok = (c, m) => { if (c) passes++; else { fails.push(m); console.log('  FAIL ' + m); } return !!c; };

const server = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
const stop = () => { try { server.kill(); } catch (e) { /* už neběží */ } };
process.on('exit', stop);

async function waitForServer() {
  for (let i = 0; i < 50; i++) {
    try { const r = await fetch(BASE + 'index.html'); if (r.ok) return true; } catch (e) { /* ještě nestartuje */ }
    await new Promise((r) => setTimeout(r, 100));
  }
  return false;
}

const browser = await chromium.launch();
try {
  ok(await waitForServer(), 'server běží na ' + BASE);
  const ctx = await browser.newContext({ viewport: { width: 360, height: 740 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(BASE + 'index.html');
  await page.waitForFunction(() => document.documentElement.hasAttribute('data-view'));

  // manifest + ikony
  const man = await page.evaluate(async () => {
    const link = document.querySelector('link[rel=manifest]');
    const r = await fetch(link.href);
    const m = await r.json();
    const icons = await Promise.all(m.icons.map(async (i) => {
      const res = await fetch(new URL(i.src, link.href));
      let size = null;
      if (i.type === 'image/png') {
        const b = await createImageBitmap(await res.blob());
        size = b.width + 'x' + b.height;
      }
      return { src: i.src, ok: res.ok, sizes: i.sizes, size, purpose: i.purpose };
    }));
    const apple = document.querySelector('link[rel=apple-touch-icon]');
    const ar = await fetch(apple.href);
    const ab = await createImageBitmap(await ar.blob());
    return { name: m.name, short: m.short_name, lang: m.lang, display: m.display, start: m.start_url, icons, apple: ab.width + 'x' + ab.height };
  });
  ok(man.short === 'Kurz opcí' && man.lang === 'cs' && man.display === 'standalone', `manifest: ${man.short}, ${man.lang}, ${man.display}`);
  for (const i of man.icons) ok(i.ok && (!i.size || i.size === i.sizes), `ikona ${i.src} (${i.size || i.sizes}, ${i.purpose})`);
  ok(man.icons.some((i) => i.purpose === 'maskable'), 'manifest má maskovatelnou ikonu');
  ok(man.apple === '180x180', `apple-touch-icon 180×180 (${man.apple})`);

  // service worker
  const sw = await page.evaluate(async () => {
    const reg = await Promise.race([navigator.serviceWorker.ready, new Promise((r) => setTimeout(() => r(null), 8000))]);
    if (!reg) return null;
    // počkej, než se dokončí instalace (uložení souborů)
    for (let i = 0; i < 80 && !navigator.serviceWorker.controller; i++) await new Promise((r) => setTimeout(r, 100));
    const names = await caches.keys();
    const app = names.find((n) => /^kurz-opci-\d/.test(n));
    const keys = app ? (await (await caches.open(app)).keys()).map((r) => new URL(r.url).pathname) : [];
    return { scope: reg.scope, controlled: !!navigator.serviceWorker.controller, names, n: keys.length, keys };
  });
  ok(sw && sw.scope === BASE, 'service worker zaregistrovaný v rozsahu aplikace');
  ok(sw && sw.controlled, 'stránku řídí service worker');
  const scripts = await page.evaluate(() => [...document.scripts].map((s) => s.getAttribute('src')).filter(Boolean));
  const missingInCache = sw ? scripts.filter((s) => !sw.keys.includes('/' + s)) : scripts;
  ok(sw && sw.keys.includes('/index.html') && sw.keys.includes('/css/app.css'), `cache obsahuje index.html a styly (${sw && sw.n} souborů)`);
  // soubory obsahu, které zatím neexistují, v cache být nemůžou
  const notOnDisk = [];
  for (const s of missingInCache) { const r = await fetch(BASE + s).catch(() => null); if (!r || !r.ok) notOnDisk.push(s); }
  ok(missingInCache.length === notOnDisk.length, 'cache obsahuje všechny existující skripty ' + missingInCache.filter((s) => !notOnDisk.includes(s)).join(', '));
  if (notOnDisk.length) console.log('  note zatím neexistuje: ' + notOnDisk.join(', '));

  // offline
  await ctx.setOffline(true);
  await page.reload();
  await page.waitForFunction(() => document.documentElement.hasAttribute('data-view'), null, { timeout: 10000 });
  const off = await page.evaluate(() => ({ mods: window.Kurz.modules.length, stations: document.querySelectorAll('.map-st').length }));
  ok(off.mods > 0 && off.stations === off.mods + 1, `bez připojení se kurz načte (${off.mods} lekcí)`);
  await page.evaluate(() => { location.hash = 'lekce-' + window.Kurz.modules[0].id + '-1'; });
  await page.waitForFunction(() => document.documentElement.getAttribute('data-view') === 'step');
  ok(await page.locator('.step-title').count() === 1, 'bez připojení funguje i krok lekce');
  // kořenová adresa (./) offline
  await page.goto(BASE);
  await page.waitForFunction(() => document.documentElement.hasAttribute('data-view'), null, { timeout: 10000 });
  ok(true, 'bez připojení funguje i adresa ./');
  await ctx.setOffline(false);
  ok(errors.length === 0, 'žádné chyby stránky ' + errors.join(' | '));
  await ctx.close();
} catch (e) {
  fails.push('výjimka: ' + (e && e.stack || e));
  console.log(e);
} finally {
  await browser.close();
  stop();
}
console.log(`\nPWA: ${passes} OK, ${fails.length} selhání`);
if (fails.length) { console.log('Selhání:\n  ' + fails.join('\n  ')); process.exit(1); }
