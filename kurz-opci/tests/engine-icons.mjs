// Není to test: vykreslí PNG ikony aplikace z icons/icon.svg (Playwright + Chromium).
// Výstup: icons/icon-192.png, icon-512.png, apple-touch-icon.png (180), icon-maskable-512.png.
// Spuštění: node tests/engine-icons.mjs
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const dir = join(resolve(dirname(fileURLToPath(import.meta.url)), '..'), 'icons');
const svg = readFileSync(join(dir, 'icon.svg'), 'utf8');

const browser = await chromium.launch();
const page = await browser.newPage({ deviceScaleFactor: 1 });
async function render(size, file, maskable) {
  await page.setViewportSize({ width: size, height: size });
  // Maskovatelná ikona: širší viewBox, takže obsah leží v bezpečné zóně (80 %) a linka jde až k okrajům.
  const src = maskable ? svg.replace('viewBox="0 0 512 512"', 'viewBox="-64 -64 640 640"') : svg;
  const data = Buffer.from(src).toString('base64');
  await page.setContent(`<!doctype html><html><body style="margin:0;background:#fff"><img src="data:image/svg+xml;base64,${data}" style="position:absolute;inset:0;width:${size}px;height:${size}px"></body></html>`);
  await page.waitForFunction(() => [...document.images].every((i) => i.complete && i.naturalWidth > 0));
  await page.screenshot({ path: join(dir, file), clip: { x: 0, y: 0, width: size, height: size } });
  console.log('icons/' + file);
}
await render(192, 'icon-192.png');
await render(512, 'icon-512.png');
await render(180, 'apple-touch-icon.png');
await render(512, 'icon-maskable-512.png', true);
await browser.close();
