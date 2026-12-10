#!/usr/bin/env node
// Build one ZIP per released skill (folder name = skill name, as Claude requires) and per pack, plus SHA256SUMS.
// Zero dependencies: a minimal ZIP writer with deflate. Fixed timestamps → byte-reproducible archives.
import { readFileSync, writeFileSync, readdirSync, statSync, mkdirSync, existsSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { zip } from '../lib/zip.mjs';
import { createHash } from 'node:crypto';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'dist');
const INCLUDE = ['SKILL.md', 'manifest.json', 'PROMPT.md', 'README.vi.md', 'references', 'scripts', 'examples'];
const files = (p) => statSync(p).isDirectory() ? readdirSync(p).sort().flatMap((f) => files(join(p, f))) : [p];
function skillEntries(slug, prefix = slug) {
  const dir = join(root, 'skills', slug);
  return INCLUDE.filter((x) => existsSync(join(dir, x))).flatMap((x) => files(join(dir, x)))
    .map((p) => ({ name: `${prefix}/${relative(dir, p).replace(/\\/g, '/')}`, data: readFileSync(p) }));
}

mkdirSync(out, { recursive: true });
const sums = [];
const cat = JSON.parse(readFileSync(join(root, 'catalog/skills.json'), 'utf8'));
const released = cat.skills.filter((s) => s.maturity !== 'L0' && s.path);
for (const s of released) {
  const v = JSON.parse(readFileSync(join(root, s.path, 'manifest.json'), 'utf8')).version;
  const name = `${s.slug}-${v}.zip`;
  const buf = zip(skillEntries(s.slug));
  writeFileSync(join(out, name), buf);
  sums.push(`${createHash('sha256').update(buf).digest('hex')}  ${name}`);
}
const packs = JSON.parse(readFileSync(join(root, 'catalog/packs.json'), 'utf8')).packs;
for (const p of packs) {
  const avail = p.skills.map((id) => cat.skills.find((s) => s.id === id)).filter((s) => s && s.maturity !== 'L0');
  if (!avail.length) continue;
  const buf = zip(avail.flatMap((s) => skillEntries(s.slug, `${p.slug}/${s.slug}`)));
  const name = `pack-${p.slug}-${cat.version}.zip`;
  writeFileSync(join(out, name), buf);
  sums.push(`${createHash('sha256').update(buf).digest('hex')}  ${name}`);
}
writeFileSync(join(out, 'SHA256SUMS'), sums.join('\n') + '\n');
console.log(sums.join('\n'));
