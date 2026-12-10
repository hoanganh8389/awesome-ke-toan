#!/usr/bin/env node
// Repository gate: catalog integrity, SKILL.md frontmatter (Agent Skills spec), manifests vs catalog,
// maturity rules (L2 needs tests + evidence), lib mirrors, secrets, relative links. Exit 1 on any error.
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { join, dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execSync } from 'node:child_process';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const errors = []; const warnings = [];
const err = (m) => errors.push(m); const warn = (m) => warnings.push(m);
const json = (p) => JSON.parse(readFileSync(join(root, p), 'utf8'));

// 1. Catalog
const cat = json('catalog/skills.json');
const ids = new Set(); const slugs = new Set();
for (const s of cat.skills) {
  if (ids.has(s.id)) err(`catalog: trùng id ${s.id}`); ids.add(s.id);
  if (slugs.has(s.slug)) err(`catalog: trùng slug ${s.slug}`); slugs.add(s.slug);
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(s.slug) || s.slug.length > 64) err(`catalog: slug không hợp lệ ${s.slug}`);
  for (const f of ['title_vi', 'title_en', 'category', 'phase', 'min_mode', 'risk_level', 'maturity', 'decision', 'review_status']) if (!s[f]) err(`catalog ${s.id}: thiếu ${f}`);
  const w = cat.weights; const sc = s.scores;
  const expect = Math.round(Object.keys(w).reduce((a, k) => a + w[k] * sc[k] / 5, 0) * 10) / 10;
  if (expect !== s.score) err(`catalog ${s.id}: điểm ${s.score} khác công thức ${expect}`);
  if (['R3', 'R4'].includes(s.risk_level) && !s.approval_required) err(`catalog ${s.id}: rủi ro ${s.risk_level} phải approval_required`);
  if (s.maturity !== 'L0') {
    const dir = join(root, s.path ?? '');
    for (const f of ['SKILL.md', 'manifest.json', 'README.vi.md', 'PROMPT.md', 'tests/golden.mjs']) if (!s.path || !existsSync(join(dir, f))) err(`catalog ${s.id}: maturity ${s.maturity} nhưng thiếu ${s.path}/${f}`);
  }
}
for (const m of cat.merged ?? []) { if (ids.has(m.id)) err(`catalog: id đã gộp ${m.id} vẫn là skill`); if (!ids.has(m.into)) err(`catalog: gộp vào id không tồn tại ${m.into}`); }
if (cat.skills.length !== 100) err(`catalog: cần đúng 100 skill canonical, đang có ${cat.skills.length}`);
const phases = Object.fromEntries(['P1', 'P2', 'P3'].map((p) => [p, cat.skills.filter((s) => s.phase === p).length]));
if (phases.P1 !== 20 || phases.P2 !== 30 || phases.P3 !== 50) err(`catalog: phase phải 20/30/50, đang ${JSON.stringify(phases)}`);

// 2. Skills on disk
const NAME = /^[a-z0-9]+(-[a-z0-9]+)*$/;
export const BRAND = " Part of OpenSilk's awesome-ke-toan; no OpenSilk product needed.";
const ALLOWED = new Set(['name', 'description', 'license', 'compatibility', 'metadata', 'allowed-tools']);
for (const dir of readdirSync(join(root, 'skills'))) {
  const p = join(root, 'skills', dir);
  if (!statSync(p).isDirectory()) continue;
  const md = readFileSync(join(p, 'SKILL.md'), 'utf8');
  const fm = md.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!fm) { err(`${dir}: SKILL.md thiếu frontmatter`); continue; }
  const keys = [...fm[1].matchAll(/^([A-Za-z-]+):/gm)].map((m) => m[1]);
  for (const k of keys) if (!ALLOWED.has(k)) err(`${dir}: khóa frontmatter không chuẩn "${k}"`);
  const name = fm[1].match(/^name:\s*(.+)$/m)?.[1].trim();
  const desc = fm[1].match(/^description:\s*(.+)$/m)?.[1].trim() ?? '';
  if (name !== dir) err(`${dir}: name "${name}" phải trùng tên thư mục`);
  if (!NAME.test(name ?? '') || name.length > 64) err(`${dir}: name không đúng chuẩn Agent Skills`);
  if (!desc || desc.length > 1024) err(`${dir}: description rỗng hoặc > 1024 ký tự (${desc.length})`);
  if (!/\bUse when\b/i.test(desc)) warn(`${dir}: description nên có "Use when"`);
  // ADR-0006 (sửa 2026-12-10): description nêu OpenSilk để tìm được theo thương hiệu, ≤ 600 ký tự (opensilk-growth skill-brand / skill-description-long)
  if (!desc.endsWith(BRAND.trim())) err(`${dir}: description phải kết thúc bằng "${BRAND.trim()}" (ADR-0006)`);
  if (desc.length > 600) err(`${dir}: description ${desc.length} ký tự, tối đa 600 (danh sách skill cắt bớt câu dài)`);
  if (md.split('\n').length > 500) warn(`${dir}: SKILL.md > 500 dòng`);
  const man = JSON.parse(readFileSync(join(p, 'manifest.json'), 'utf8'));
  const c = cat.skills.find((s) => s.slug === dir);
  if (!c) err(`${dir}: không có trong catalog`);
  else {
    if (c.id !== man.id) err(`${dir}: id manifest ${man.id} ≠ catalog ${c.id}`);
    if (c.maturity !== man.maturity) err(`${dir}: maturity manifest ${man.maturity} ≠ catalog ${c.maturity}`);
  }
  if (man.maturity >= 'L2') {
    const ev = join(root, 'evidence', dir, man.version);
    if (!existsSync(ev) || !readdirSync(ev).some((f) => f.endsWith('.json'))) err(`${dir}: L2 cần bản ghi evidence cho v${man.version} (npm run evidence)`);
    else {
      const recs = readdirSync(ev).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(join(ev, f), 'utf8')));
      const latest = recs.sort((a, b) => a.timestamp.localeCompare(b.timestamp)).pop();
      if (latest.cases.some((x) => x.critical && !x.pass)) err(`${dir}: evidence mới nhất có ca critical thất bại`);
    }
  }
}

// 3. lib mirrors
try { execSync('node scripts/sync-lib.mjs --check', { cwd: root, stdio: 'pipe' }); } catch (e) { err(`lib: bản sao _lib lệch — ${e.stdout}${e.stderr}`); }

// 4. Secrets and real-looking data in tracked text files
const SECRET = [/sk-[A-Za-z0-9]{20,}/, /ghp_[A-Za-z0-9]{30,}/, /-----BEGIN (RSA |EC )?PRIVATE KEY-----/, /AKIA[0-9A-Z]{16}/, /xox[baprs]-[A-Za-z0-9-]{10,}/, /Apikey\s+[A-Za-z0-9]{16,}/];
const walk = (d) => readdirSync(d).flatMap((f) => {
  if (['.git', 'node_modules', 'dist', '.tmp'].includes(f)) return [];
  const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p];
});
const files = walk(root).filter((p) => /\.(md|mjs|js|json|csv|xml|ya?ml|txt)$/.test(p));
for (const p of files) {
  const t = readFileSync(p, 'utf8');
  for (const re of SECRET) if (re.test(t)) err(`secret?: ${relative(root, p)} khớp ${re}`);
  if (/examples\/|fixtures\//.test(p.replace(/\\/g, '/'))) {
    for (const m of t.matchAll(/(?<![0-9])(\d{10})(?:-\d{3})?(?![0-9])/g)) if (/MST|tax_code|<MST>/.test(t) && !m[1].startsWith('00000000')) { warn(`dữ liệu mẫu: ${relative(root, p)} có số 10 chữ số không theo dạng 00000000xx (${m[1]})`); break; }
  }
}

// 5. Relative links in markdown
for (const p of files.filter((x) => x.endsWith('.md'))) {
  const t = readFileSync(p, 'utf8');
  for (const m of t.matchAll(/\]\(([^)#\s]+)(#[^)]*)?\)/g)) {
    const href = m[1];
    if (/^(https?:|mailto:)/.test(href)) continue;
    if (!existsSync(resolve(dirname(p), href))) err(`link hỏng: ${relative(root, p)} → ${href}`);
  }
}

for (const w of warnings) console.log(`cảnh báo: ${w}`);
for (const e of errors) console.log(`LỖI: ${e}`);
console.log(`validate: ${cat.skills.length} skill trong catalog (P1 ${phases.P1} / P2 ${phases.P2} / P3 ${phases.P3}), ${errors.length} lỗi, ${warnings.length} cảnh báo`);
process.exitCode = errors.length ? 1 : 0;
