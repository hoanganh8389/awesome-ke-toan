#!/usr/bin/env node
// Build one ZIP per released skill (folder name = skill name, as Claude requires) and per pack, plus SHA256SUMS.
// Zero dependencies: a minimal ZIP writer with deflate. Fixed timestamps → byte-reproducible archives.
import { readFileSync, writeFileSync, readdirSync, statSync, mkdirSync, existsSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateRawSync, crc32 } from 'node:zlib';
import { createHash } from 'node:crypto';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'dist');
const INCLUDE = ['SKILL.md', 'manifest.json', 'PROMPT.md', 'README.vi.md', 'references', 'scripts', 'examples'];
const DOS_TIME = 0; const DOS_DATE = ((2026 - 1980) << 9) | (1 << 5) | 1; // 2026-01-01 00:00

function zip(entries) {
  const locals = []; const centrals = []; let offset = 0;
  for (const { name, data } of entries) {
    const nameBuf = Buffer.from(name, 'utf8');
    const comp = deflateRawSync(data, { level: 9 });
    const crc = crc32(data);
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(0x0800, 6); lh.writeUInt16LE(8, 8);
    lh.writeUInt16LE(DOS_TIME, 10); lh.writeUInt16LE(DOS_DATE, 12); lh.writeUInt32LE(crc, 14);
    lh.writeUInt32LE(comp.length, 18); lh.writeUInt32LE(data.length, 22); lh.writeUInt16LE(nameBuf.length, 26); lh.writeUInt16LE(0, 28);
    locals.push(lh, nameBuf, comp);
    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(0x0800, 8); ch.writeUInt16LE(8, 10);
    ch.writeUInt16LE(DOS_TIME, 12); ch.writeUInt16LE(DOS_DATE, 14); ch.writeUInt32LE(crc, 16); ch.writeUInt32LE(comp.length, 20);
    ch.writeUInt32LE(data.length, 24); ch.writeUInt16LE(nameBuf.length, 28); ch.writeUInt32LE(offset, 42);
    centrals.push(ch, nameBuf);
    offset += 30 + nameBuf.length + comp.length;
  }
  const cd = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, cd, end]);
}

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
