#!/usr/bin/env node
// Copy the canonical lib/*.mjs into skills/*/scripts/_lib/ so each skill folder is self-contained
// when zipped and uploaded to Claude. A skill gets only the libs its scripts import (directly or
// through another lib); copies it no longer imports are removed. `--check` fails on any drift.
import { readdirSync, readFileSync, writeFileSync, mkdirSync, existsSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const check = process.argv.includes('--check');
const libDir = join(root, 'lib');
const libs = new Set(readdirSync(libDir).filter((f) => f.endsWith('.mjs')));
const importsOf = (text, re) => [...text.matchAll(re)].map((m) => m[1]);

/** Libs a skill needs: scan scripts/*.mjs for './_lib/x.mjs', then follow './y.mjs' inside each lib. */
function neededLibs(scriptsDir) {
  const need = new Set();
  const queue = [];
  for (const f of readdirSync(scriptsDir).filter((f) => f.endsWith('.mjs'))) {
    queue.push(...importsOf(readFileSync(join(scriptsDir, f), 'utf8'), /from\s+['"]\.\/_lib\/([\w.-]+\.mjs)['"]/g));
  }
  while (queue.length) {
    const l = queue.shift();
    if (need.has(l)) continue;
    if (!libs.has(l)) throw new Error(`${scriptsDir}: import _lib/${l} nhưng lib/${l} không tồn tại`);
    need.add(l);
    queue.push(...importsOf(readFileSync(join(libDir, l), 'utf8'), /from\s+['"]\.\/([\w.-]+\.mjs)['"]/g));
  }
  return need;
}

let drift = 0;
for (const skill of readdirSync(join(root, 'skills'))) {
  const scripts = join(root, 'skills', skill, 'scripts');
  if (!existsSync(scripts)) continue;
  const dest = join(scripts, '_lib');
  const need = neededLibs(scripts);
  for (const f of [...need].sort()) {
    const src = readFileSync(join(libDir, f), 'utf8');
    const target = join(dest, f);
    if (existsSync(target) && readFileSync(target, 'utf8') === src) continue;
    if (check) { console.error(`lệch: skills/${skill}/scripts/_lib/${f} — chạy npm run sync-lib`); drift++; }
    else { mkdirSync(dest, { recursive: true }); writeFileSync(target, src); console.log(`đã đồng bộ skills/${skill}/scripts/_lib/${f}`); }
  }
  for (const f of existsSync(dest) ? readdirSync(dest) : []) {
    if (need.has(f)) continue;
    if (check) { console.error(`thừa: skills/${skill}/scripts/_lib/${f} — skill không import, chạy npm run sync-lib`); drift++; }
    else { rmSync(join(dest, f)); console.log(`đã xóa skills/${skill}/scripts/_lib/${f} (không dùng)`); }
  }
}
process.exitCode = drift ? 1 : 0;
