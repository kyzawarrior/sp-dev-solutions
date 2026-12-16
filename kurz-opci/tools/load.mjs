// Načte skripty aplikace (klasické IIFE soubory) do izolovaného Node kontextu.
// Použití: const K = loadKurz(['js/core/base.js', 'js/shared/bs.js', ...])
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export function loadKurz(files, { quiet = false } = {}) {
  const logs = [];
  const sandboxConsole = {
    log: (...a) => { logs.push(['log', a.join(' ')]); if (!quiet) console.log(...a); },
    warn: (...a) => { logs.push(['warn', a.join(' ')]); if (!quiet) console.warn(...a); },
    error: (...a) => { logs.push(['error', a.join(' ')]); if (!quiet) console.error(...a); },
    info: (...a) => logs.push(['info', a.join(' ')])
  };
  const ctx = { console: sandboxConsole, Intl, Math, Date, JSON, Number, String, Object, Array, Error, isFinite, isNaN };
  ctx.globalThis = ctx;
  ctx.window = ctx;
  vm.createContext(ctx);
  for (const f of files) {
    const abs = path.isAbsolute(f) ? f : path.join(ROOT, f);
    const code = fs.readFileSync(abs, 'utf8');
    vm.runInContext(code, ctx, { filename: abs });
  }
  ctx.Kurz.__logs = logs;
  return ctx.Kurz;
}

export const SHARED = ['js/core/base.js', 'js/shared/bs.js', 'js/shared/pnl.js'];
