#!/usr/bin/env node
// Copy the canonical lib/*.mjs into every skills/*/scripts/_lib/ so each skill folder is
// self-contained when zipped and uploaded to Claude. `--check` fails if any copy differs.
import { readdirSync, readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const check = process.argv.includes('--check');
const libs = readdirSync(join(root, 'lib')).filter((f) => f.endsWith('.mjs'));
let drift = 0;
for (const skill of readdirSync(join(root, 'skills'))) {
  const scripts = join(root, 'skills', skill, 'scripts');
  if (!existsSync(scripts)) continue;
  const dest = join(scripts, '_lib');
  for (const f of libs) {
    const src = readFileSync(join(root, 'lib', f), 'utf8');
    const target = join(dest, f);
    const cur = existsSync(target) ? readFileSync(target, 'utf8') : null;
    if (cur === src) continue;
    if (check) { console.error(`lệch: skills/${skill}/scripts/_lib/${f} — chạy npm run sync-lib`); drift++; }
    else { mkdirSync(dest, { recursive: true }); writeFileSync(target, src); console.log(`đã đồng bộ skills/${skill}/scripts/_lib/${f}`); }
  }
}
process.exitCode = drift ? 1 : 0;
