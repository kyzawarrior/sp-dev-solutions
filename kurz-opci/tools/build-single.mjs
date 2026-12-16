// Složí celý kurz do jednoho souboru offline/kurz-opci.html (otevře se i bez serveru, přes file://).
// Vloží místní CSS a JS z index.html ve stejném pořadí, ikonu jako data URI, vynechá manifest
// a apple-touch-icon (bez serveru nedávají smysl) a přidá <html data-build="single">,
// díky čemuž se neregistruje service worker. Písmo Figtree je vložené v css/fonts.css (data URI),
// takže soubor funguje i úplně bez internetu.
// Spuštění: node tools/build-single.mjs
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = join(root, 'offline');
const outFile = join(outDir, 'kurz-opci.html');
const warnings = [];
const warn = (m) => { warnings.push(m); console.warn('Upozornění: ' + m); };

let html = readFileSync(join(root, 'index.html'), 'utf8');

const isLocal = (u) => !/^(?:[a-z]+:)?\/\//i.test(u) && !/^data:/i.test(u);
const read = (rel) => {
  const p = join(root, rel);
  if (!existsSync(p)) { warn(`soubor ${rel} neexistuje, vynechávám ho`); return null; }
  return readFileSync(p, 'utf8');
};

let nCss = 0, nJs = 0;

// Styly: <link rel="stylesheet" href="css/x.css"> -> <style>…</style>
html = html.replace(/<link\b[^>]*\brel="stylesheet"[^>]*>/g, (tag) => {
  const href = (tag.match(/\bhref="([^"]+)"/) || [])[1];
  if (!href || !isLocal(href)) return tag; // Google Fonts necháváme
  const css = read(href);
  if (css == null) return '';
  if (/url\(\s*['"]?(?!data:|https?:|#)/i.test(css)) warn(`${href} obsahuje relativní url(), v jednom souboru nebude fungovat`);
  nCss++;
  return `<style data-src="${href}">\n${css.replace(/<\/style/gi, '<\\/style')}\n</style>`;
});

// Skripty: <script src="js/x.js"></script> -> <script>…</script>
html = html.replace(/<script\b([^>]*)\bsrc="([^"]+)"([^>]*)><\/script>/g, (tag, a, src, b) => {
  if (!isLocal(src)) return tag;
  const js = read(src);
  if (js == null) return `<!-- ${src} chybí -->`;
  nJs++;
  const safe = js
    .replace(/<\/script/gi, '<\\/script')
    .replace(/<!--/g, '<\\!--');
  return `<script data-src="${src}">\n${safe}\n</script>`;
});

// Manifest a apple-touch-icon bez serveru nefungují.
html = html.replace(/\s*<link\b[^>]*\brel="(?:manifest|apple-touch-icon)"[^>]*>/g, '');

// Ikona jako data URI.
html = html.replace(/<link\b([^>]*)\brel="icon"([^>]*)>/g, (tag) => {
  const href = (tag.match(/\bhref="([^"]+)"/) || [])[1];
  if (!href || !isLocal(href)) return tag;
  const p = join(root, href);
  if (!existsSync(p)) { warn(`ikona ${href} neexistuje`); return ''; }
  const type = href.endsWith('.svg') ? 'image/svg+xml' : 'image/png';
  const data = readFileSync(p).toString('base64');
  return tag.replace(/\bhref="[^"]+"/, `href="data:${type};base64,${data}"`);
});

// Značka sestavení (vypne registraci service workeru).
html = html.replace(/<html\b([^>]*)>/, (tag, attrs) => /data-build=/.test(attrs) ? tag : `<html${attrs} data-build="single">`);

// Kontrola: nezůstal žádný odkaz na místní soubor?
const left = [...html.matchAll(/\s(?:src|href)="([^"]+)"/g)].map((m) => m[1]).filter(isLocal);
if (left.length) warn('zůstaly odkazy na místní soubory: ' + left.join(', '));

mkdirSync(outDir, { recursive: true });
writeFileSync(outFile, html);
const kb = (Buffer.byteLength(html) / 1024).toFixed(1);
console.log(`Hotovo: offline/kurz-opci.html (${kb} kB, ${nCss} stylů, ${nJs} skriptů${warnings.length ? ', upozornění: ' + warnings.length : ''})`);
