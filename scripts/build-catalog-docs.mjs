#!/usr/bin/env node
// Generate docs/CATALOG.md, research/skill-scorecard.csv and the README catalog block from catalog/skills.json.
// --check: fail if any generated file is stale.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const check = process.argv.includes('--check');
const cat = JSON.parse(readFileSync(join(root, 'catalog/skills.json'), 'utf8'));
const CATS = { 'hoa-don-chung-tu': 'A. Hóa đơn và chứng từ', 'mua-hang': 'B. Mua hàng và nhà cung cấp', 'kho-item-tai-san': 'C. Hàng hóa, kho, tài sản', 'combo-bom-khuyen-mai': 'D. Combo, định mức, khuyến mại', 'ban-hang-pos-tmdt': 'E. Bán hàng, POS, TMĐT', 'tien-ngan-hang-cong-no': 'F. Tiền, ngân hàng, công nợ', 'ghi-so-khoa-so': 'G. Ghi sổ, khóa sổ', 'thue-tuan-thu': 'H. Thuế và tuân thủ', 'kiem-toan-truy-vet': 'I. Kiểm toán, truy vết', 'setup-tu-dong-hoa': 'J. Setup và tự động hóa' };
const count = (f) => cat.skills.filter(f).length;
const lvl = ['L0', 'L1', 'L2', 'L3', 'L4', 'L5'].map((l) => `${l}: ${count((s) => s.maturity === l)}`).join(' · ');
const link = (s) => (s.path ? `[\`${s.slug}\`](../${s.path}/README.vi.md)` : `\`${s.slug}\``);

let md = `# Danh mục 100 skill\n\n> Tệp sinh tự động từ [catalog/skills.json](../catalog/skills.json) bằng \`npm run catalog\` — không sửa tay.\n\n`;
md += `Cập nhật ${cat.updated} · phiên bản danh mục ${cat.version} · ${lvl}\n\n`;
md += `**Điểm** = Σ(trọng số × điểm tiêu chí / 5); trọng số: tần suất 20, tiết kiệm thời gian 20, kiểm soát 15, dễ dùng 15, khả thi 15, tái sử dụng 10, cộng đồng 5. ${cat.score_note}\n\n`;
md += `**Bán lẻ** (0–2): mức gắn với kế toán bán lẻ / TMĐT — dùng để ưu tiên khi đồng điểm, không cộng vào điểm. **Mode**: M0 chat · M1 skill · M2 có kết nối · M3 setup/tự động hóa. **Rủi ro**: R0–R4 (xem [TRUST-AND-SAFETY.md](TRUST-AND-SAFETY.md)).\n\n`;
for (const [k, title] of Object.entries(CATS)) {
  md += `## ${title}\n\n| ID | Skill | Việc | Mode | Phase | Điểm | Bán lẻ | Rủi ro | Quyết định | Mức |\n|---|---|---|---|---|---:|---:|---|---|---|\n`;
  for (const s of cat.skills.filter((x) => x.category === k).sort((a, b) => a.id.localeCompare(b.id))) {
    md += `| ${s.id} | ${link(s)} | ${s.title_vi}${s.notes ? ` — _${s.notes}_` : ''} | ${s.min_mode} | ${s.phase} | ${s.score} | ${s.retail_depth} | ${s.risk_level} | ${s.decision} | ${s.maturity} |\n`;
  }
  md += '\n';
}
md += `## Đã gộp (alias, không tính vào 100)\n\n| ID cũ | Slug | Gộp vào | Lý do |\n|---|---|---|---|\n`;
for (const m of cat.merged) md += `| ${m.id} | \`${m.slug}\` | ${m.into} | ${m.reason} |\n`;
md += `| — | \`omnichannel-sales-report\` | 050 | Phân hệ của ecommerce-profit-analyzer (theo spec) |\n`;
md += `\n## Thay đổi phase so với baseline\n\n`;
for (const s of cat.skills.filter((x) => x.phase_change)) md += `- ${s.id} \`${s.slug}\`: ${s.phase_change}\n`;

const cols = ['id', 'slug', 'phase', 'score', 'frequency', 'time_value', 'control', 'ease', 'feasibility', 'reuse', 'community', 'score_confidence', 'retail_depth', 'min_mode', 'risk_level', 'decision', 'maturity'];
const csv = [cols.join(','), ...cat.skills.map((s) => cols.map((c) => s[c] ?? s.scores[c]).join(','))].join('\n') + '\n';

const released = cat.skills.filter((s) => s.maturity !== 'L0');
let block = `<!-- akt:catalog:start -->\n| # | Skill | Việc làm được | Dùng ngay |\n|---|---|---|---|\n`;
for (const s of released) block += `| ${s.id} | [${s.title_en}](${s.path}/README.vi.md) | ${s.title_vi} | [Prompt](${s.path}/PROMPT.md) · [Skill](${s.path}/SKILL.md) |\n`;
block += `\n**Tiến độ:** ${released.length}/100 skill đạt L2 · ${count((s) => s.maturity === 'L0')} đang ở L0 (ý tưởng đã chấm điểm). Danh mục đầy đủ: [docs/CATALOG.md](docs/CATALOG.md).\n<!-- akt:catalog:end -->`;

const targets = [[join(root, 'docs/CATALOG.md'), md], [join(root, 'research/skill-scorecard.csv'), csv]];
let stale = 0;
for (const [p, content] of targets) {
  const cur = existsSync(p) ? readFileSync(p, 'utf8') : null;
  if (cur === content) continue;
  if (check) { console.error(`cũ: ${p}`); stale++; } else writeFileSync(p, content);
}
for (const readme of ['README.md', 'README.en.md']) {
  const p = join(root, readme);
  if (!existsSync(p)) continue;
  const cur = readFileSync(p, 'utf8');
  const next = cur.replace(/<!-- akt:catalog:start -->[\s\S]*?<!-- akt:catalog:end -->/, block);
  if (next === cur) continue;
  if (check) { console.error(`cũ: ${readme}`); stale++; } else writeFileSync(p, next);
}
console.log(check ? (stale ? `${stale} tệp cũ — chạy npm run catalog` : 'catalog docs: mới') : 'đã sinh docs/CATALOG.md, research/skill-scorecard.csv, khối README');
process.exitCode = stale ? 1 : 0;
