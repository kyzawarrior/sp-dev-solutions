// Vygeneruje css/fonts.css: písmo Figtree (fonts/*.woff2) vložené jako data URI.
// Spuštění: node tools/make-fonts-css.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './load.mjs';

const faces = [
  ['figtree-latin-ext-wght-normal.woff2', 'U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF'],
  ['figtree-latin-wght-normal.woff2', 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD']
];
const out = [
  '/*',
  ' * Písmo Figtree (variabilní, řez 300–900), vložené jako data URI, aby fungovalo offline,',
  ' * z file:// i v artefaktu na claude.ai. Zdroj: @fontsource-variable/figtree 5.3.1 (npm).',
  ' * Licence: SIL Open Font License 1.1 — viz fonts/OFL.txt. Copyright 2022 The Figtree Project Authors.',
  ' * Soubory .woff2 ve složce fonts/ jsou zdroj; tento soubor se z nich generuje (tools/make-fonts-css.mjs).',
  ' */'
];
for (const [file, range] of faces) {
  const b64 = readFileSync(join(ROOT, 'fonts', file)).toString('base64');
  out.push(`@font-face{font-family:'Figtree';font-style:normal;font-display:swap;font-weight:300 900;src:url(data:font/woff2;base64,${b64}) format('woff2');unicode-range:${range};}`);
}
writeFileSync(join(ROOT, 'css/fonts.css'), out.join('\n') + '\n');
console.log('css/fonts.css vygenerován');
