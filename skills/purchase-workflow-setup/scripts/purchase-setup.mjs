#!/usr/bin/env node
// Usage: node purchase-setup.mjs <thư-mục-cấu-hình> [--lich-su thư-mục] [--phan-he mua-hang] [--out thư-mục]
//        node purchase-setup.mjs --mau <thư-mục-mới>   (blank config templates; never overwrites)
// Config folder: quy-trinh.csv, han-muc-duyet.csv, phan-cong.csv. History folder (optional): de-nghi.csv, don-dat.csv,
// phieu-nhap.csv, hoa-don.csv, thanh-toan.csv, tra-hang.csv. Writes quy-trinh-mua-hang.xlsx, result.json and, only when
// the config has no error, ban-du-thao/ (workflow YAML, thresholds, role permissions). Nothing is applied anywhere.
import { readFileSync, writeFileSync, mkdirSync, existsSync, statSync, rmSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import { createHash } from 'node:crypto';
import { buildSetup, STEPS } from './workflow.mjs';
import { xlsx } from './_lib/xlsx.mjs';
import { toCsv } from './_lib/csv.mjs';

const LV = { error: 'Lỗi', warning: 'Cảnh báo', info: 'Thông tin' };
const sha = (b) => createHash('sha256').update(b).digest('hex');
const usage = (m) => Object.assign(new Error(m), { code: 'USAGE' });
const CONFIG = ['quy-trinh', 'han-muc-duyet', 'phan-cong'];
const DRAFT_FILES = ['han-muc-duyet.json', 'phan-quyen.json', 'README.json'];

export const TEMPLATES = {
  'quy-trinh': [['Bước', 'Dùng', 'Sai lệch cho phép (%)', 'Ghi chú'], STEPS.map((s) => ({ 'Bước': s.label, 'Dùng': '', 'Sai lệch cho phép (%)': '', 'Ghi chú': s.tolerance ? (s.id === 'nhan-hang' ? 'so với đơn đặt' : 'so với phiếu nhập') : '' }))],
  'han-muc-duyet': [['Cấp', 'Vai trò duyệt', 'Từ số tiền'], [{ 'Cấp': '1', 'Vai trò duyệt': '', 'Từ số tiền': '0' }]],
  'phan-cong': [['Người', 'Vai trò', 'Bước', 'Kiêm nhiệm được chấp nhận'], []],
};

export function run(configDir, { history, module = 'mua-hang' } = {}) {
  if (!existsSync(configDir) || !statSync(configDir).isDirectory()) throw usage(`Không thấy thư mục cấu hình ${configDir}`);
  const files = {}; const sources = [];
  for (const k of CONFIG) { const p = join(configDir, `${k}.csv`); if (!existsSync(p)) throw usage(`${configDir}: thiếu ${k}.csv (tạo mẫu: --mau)`); const b = readFileSync(p); files[k] = b.toString('utf8'); sources.push({ file: `${k}.csv`, sha256: sha(b) }); }
  const hist = {};
  if (history) {
    if (!existsSync(history) || !statSync(history).isDirectory()) throw usage(`--lich-su: không thấy thư mục ${history}`);
    for (const s of STEPS) { const p = join(history, `${s.file}.csv`); if (existsSync(p)) { const b = readFileSync(p); hist[s.file] = b.toString('utf8'); sources.push({ file: `lich-su/${s.file}.csv`, sha256: sha(b) }); } }
  }
  const r = buildSetup(files, hist, { module });
  r.sources = sources;
  return r;
}

export function sheets(r) {
  const s = r.summary;
  const tong = [
    ['Tình trạng', s.config_errors ? 'Cấu hình còn lỗi — chưa lập bản dự thảo (sheet Cau hinh)' : 'Cấu hình không còn lỗi — đã lập bản dự thảo, chờ duyệt (thư mục ban-du-thao)'],
    ['Bước dùng', r.steps.filter((x) => x.used).map((x) => x.label).join(' → ')], ['Cấp duyệt / người', `${s.tiers} / ${s.people}`],
    ['Cấu hình: lỗi / cảnh báo / thông tin', `${s.config_errors} / ${s.config_warnings} / ${s.config_infos}`],
    ['Chạy thử trên chứng từ cũ: số chứng từ / sẽ bị chặn / cần xem', `${s.history_documents} / ${s.history_errors} / ${s.history_warnings}`],
    ['Kiểm tra chưa chạy', s.checks_not_run.join(', ') || '—'], ['Lưu ý', r.note],
  ].map(([a, b]) => ({ 'Mục': a, 'Giá trị': b }));
  const fin = (list) => list.map((f) => ({ 'Mức': LV[f.level], 'Mã': f.code, 'Đối tượng': f.ref, 'Nội dung': f.message, 'Việc cần làm': f.action, 'Người xử lý': '', 'Đã xử lý': '' }));
  const FC = ['Mức', 'Mã', 'Đối tượng', 'Nội dung', 'Việc cần làm', 'Người xử lý', 'Đã xử lý'];
  return [
    { name: 'Tong hop', columns: ['Mục', 'Giá trị'], rows: tong },
    { name: 'Buoc', columns: ['Bước', 'Đã khai', 'Dùng', 'Sai lệch cho phép (%)', 'Người làm'], rows: r.steps.map((x) => ({ 'Bước': x.label, 'Đã khai': x.declared ? 'có' : 'CHƯA', 'Dùng': x.used ? 'có' : '', 'Sai lệch cho phép (%)': x.tolerance ?? '', 'Người làm': x.people.join(', ') })) },
    { name: 'Han muc duyet', columns: ['Cấp', 'Vai trò', 'Từ số tiền', 'Người duyệt được'], rows: r.tiers.map((t) => ({ 'Cấp': t.level, 'Vai trò': t.role, 'Từ số tiền': t.from, 'Người duyệt được': t.people.join(', ') })), numeric: ['Cấp', 'Từ số tiền'] },
    { name: 'Phan quyen', columns: ['Vai trò', 'Người', 'Bước', 'Quyền (dự thảo)'], rows: r.roles.map((x) => ({ 'Vai trò': x.role, 'Người': x.people.join(', '), 'Bước': x.steps.join(', '), 'Quyền (dự thảo)': x.permissions.join(', ') })) },
    { name: 'Cau hinh', columns: FC, rows: fin(r.config_findings) },
    { name: 'Chay thu', columns: FC, rows: fin(r.history_findings) },
    { name: 'Kiem tra', columns: ['Mã', 'Kiểm tra', 'Đã chạy', 'Vì sao chưa chạy'], rows: r.history.checks.map((c) => ({ 'Mã': c.id, 'Kiểm tra': c.title, 'Đã chạy': c.ran ? 'có' : 'CHƯA', 'Vì sao chưa chạy': c.why })) },
  ];
}

export function writeOutputs(r, outDir) {
  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, 'quy-trinh-mua-hang.xlsx'), xlsx(sheets(r)));
  writeFileSync(join(outDir, 'result.json'), JSON.stringify(r, null, 2));
  const dd = join(outDir, 'ban-du-thao');
  if (!r.draft) { if (existsSync(dd)) rmSync(dd, { recursive: true, force: true }); return []; }
  mkdirSync(dd, { recursive: true });
  const files = { [`${r.draft.workflow_type}.workflow.yaml`]: r.draft.workflow_yaml, 'han-muc-duyet.json': JSON.stringify(r.draft.thresholds, null, 2) + '\n', 'phan-quyen.json': JSON.stringify({ schema: 'awesome-ke-toan/purchase-role-permissions@1', note: 'DỰ THẢO — quyền approve-n là tên đề xuất', roles: r.roles }, null, 2) + '\n' };
  for (const [n, t] of Object.entries(files)) writeFileSync(join(dd, n), t);
  writeFileSync(join(dd, 'README.json'), JSON.stringify({ status: 'DỰ THẢO — chờ duyệt, chưa áp dụng', files: Object.entries(files).map(([n, t]) => ({ file: n, sha256: sha(Buffer.from(t, 'utf8')) })) }, null, 2) + '\n');
  return Object.keys(files);
}

const HELP = 'node purchase-setup.mjs <thư-mục-cấu-hình> [--lich-su thư-mục] [--phan-he mua-hang] [--out thư-mục]\nnode purchase-setup.mjs --mau <thư-mục-mới>';

function main(argv) {
  const a = [...argv]; let out = 'quy-trinh-mua-hang'; let cfg = null; const o = {}; let tpl = null;
  while (a.length) {
    const x = a.shift();
    if (x === '--lich-su') o.history = a.shift();
    else if (x === '--phan-he') o.module = a.shift();
    else if (x === '--out') out = a.shift();
    else if (x === '--mau') tpl = a.shift();
    else if (x === '-h' || x === '--help') { console.log(HELP); return 0; }
    else if (x.startsWith('--')) { console.error(`Không hiểu tham số "${x}"\n${HELP}`); return 2; }
    else cfg = x;
  }
  if (tpl) {
    if (existsSync(tpl)) { console.error(`${tpl} đã có — không ghi đè`); return 2; }
    mkdirSync(tpl, { recursive: true });
    for (const [k, [cols, rows]] of Object.entries(TEMPLATES)) writeFileSync(join(tpl, `${k}.csv`), toCsv(rows, cols));
    console.log(`Đã ghi mẫu vào ${resolve(tpl)}: điền Dùng (Có / Không) và sai lệch cho từng bước, các cấp duyệt với số tiền của bạn, người và bước họ làm. Mẫu không có số tiền hay sai lệch mặc định.`);
    return 0;
  }
  if (!cfg) { console.error(`Cần thư mục cấu hình\n${HELP}`); return 2; }
  if (o.module && !/^[a-z][a-z0-9-]*$/.test(o.module)) { console.error('--phan-he: chữ thường, số, gạch nối'); return 2; }
  for (const d of [cfg, o.history].filter(Boolean)) if (resolve(out) === resolve(d) || resolve(out).startsWith(resolve(d) + sep)) { console.error('--out không được nằm trong thư mục đầu vào'); return 2; }
  let r;
  try { r = run(cfg, o); } catch (e) { if (['USAGE', 'NO_DATA', 'MISSING_COLUMN'].includes(e.code)) { console.error(e.message); return 2; } throw e; }
  const written = writeOutputs(r, out);
  const s = r.summary;
  console.log(`Quy trình mua: ${r.steps.filter((x) => x.used).map((x) => x.label).join(' → ')}; ${s.tiers} cấp duyệt, ${s.people} người.`);
  console.log(`  Cấu hình: ${s.config_errors} lỗi, ${s.config_warnings} cảnh báo.${s.history_documents ? ` Chạy thử ${s.history_documents} chứng từ cũ: ${s.history_errors} sẽ bị chặn, ${s.history_warnings} cần xem.` : ''}`);
  for (const f of r.config_findings.filter((x) => x.level === 'error')) console.log(`  ${f.message}`);
  console.log(written.length ? `Bản dự thảo (chờ duyệt, chưa áp dụng): ${resolve(out, 'ban-du-thao')}` : 'Chưa lập bản dự thảo vì cấu hình còn lỗi.');
  console.log(`Kết quả: ${resolve(out, 'quy-trinh-mua-hang.xlsx')}`);
  return 0;
}

if (process.argv[1]?.endsWith('purchase-setup.mjs')) process.exitCode = main(process.argv.slice(2));
