#!/usr/bin/env node
// Usage: node scan-tax-risk.mjs <so-mua-vao.csv> [--ky mm/yyyy] [--mst MST] [--cong file|thư-mục]... [--ban-ra file|thư-mục]...
//        [--doanh-thu doanh-thu.csv] [--trang-thai-mst ds.csv] [--to-khai to-khai.csv] [--nguong-tien-mat <số tiền>] [--sai-so 10] [--out folder]
// Writes ra-soat-thue.xlsx + result.json. Read-only. Exit 0 when the scan ran (even with findings), 2 on usage error.
import { readFileSync, writeFileSync, mkdirSync, statSync, readdirSync } from 'node:fs';
import { join, resolve, basename } from 'node:path';
import { createHash } from 'node:crypto';
import { scan } from './scan.mjs';
import { xlsx } from './_lib/xlsx.mjs';

const LV = { error: 'Lỗi', warning: 'Cảnh báo', info: 'Thông tin' };
const sha = (b) => createHash('sha256').update(b).digest('hex');
const files = (p) => (statSync(p).isDirectory() ? readdirSync(p, { recursive: true }).map(String).filter((f) => /\.(csv|xml|zip|json)$/i.test(f)).sort().map((f) => ({ name: f, data: readFileSync(join(p, f)) })) : [{ name: basename(p), data: readFileSync(p) }]);

export function run(bookFile, o = {}) {
  const txt = (f) => (f ? readFileSync(f, 'utf8') : null);
  const portal = (o.portal ?? []).flatMap(files); const sales = (o.sales ?? []).flatMap(files);
  const r = scan({ book: txt(bookFile), portal, sales, revenue: txt(o.revenue), statuses: txt(o.statuses), taxReturn: txt(o.taxReturn) },
    { period: o.period, ownTax: o.ownTax, cashThreshold: o.cashThreshold, toleranceVnd: o.toleranceVnd });
  const one = (f) => (f ? { file: basename(f), sha256: sha(readFileSync(f)) } : null);
  r.sources = { book: one(bookFile), portal: portal.map((x) => ({ file: x.name, sha256: sha(x.data) })), sales: sales.map((x) => ({ file: x.name, sha256: sha(x.data) })), revenue: one(o.revenue), statuses: one(o.statuses), tax_return: one(o.taxReturn) };
  return r;
}

export function sheets(r) {
  const s = r.summary;
  const tong = [
    ['Kỳ', r.period ?? 'tất cả dòng trong sổ'], ['MST công ty', r.own_tax ?? 'chưa nhập'],
    ['Dòng sổ / hóa đơn trong sổ', `${s.book_rows} / ${s.book_invoices}`], ['Kiểm tra đã chạy', `${s.checks_ran}/${s.checks_total}`],
    ['Dấu hiệu — Lỗi', s.by_level.error], ['Dấu hiệu — Cảnh báo', s.by_level.warning], ['Dấu hiệu — Thông tin', s.by_level.info],
    ['Ngưỡng tiền mặt bạn đặt', s.cash_threshold ?? 'chưa đặt (R07 không chạy)'],
    ...r.assumptions.map((a) => ['Giả định', a]),
    ['Duyệt', 'Đây là danh sách dấu hiệu cần xem, không phải kết luận thuế. Kế toán trưởng / chuyên gia quyết định từng mục'],
  ].map(([a, b]) => ({ 'Mục': a, 'Giá trị': b }));
  return [
    { name: 'Tong hop', columns: ['Mục', 'Giá trị'], rows: tong },
    { name: 'Kiem tra', columns: ['Mã', 'Kiểm tra', 'Đã chạy', 'Thiếu dữ liệu', 'Số dấu hiệu', 'Số tiền liên quan', 'Việc cần làm'], rows: r.checks.map((c) => ({ 'Mã': c.id, 'Kiểm tra': c.title, 'Đã chạy': c.ran ? 'có' : 'không', 'Thiếu dữ liệu': c.missing.join(', '), 'Số dấu hiệu': c.findings, 'Số tiền liên quan': c.amount, 'Việc cần làm': c.action })), numeric: ['Số dấu hiệu', 'Số tiền liên quan'] },
    { name: 'Dau hieu', columns: ['STT', 'Mức', 'Mã', 'Hóa đơn', 'Chứng từ', 'Số tiền', 'Thuế GTGT', 'Nội dung', 'Việc cần làm', 'Người xử lý', 'Kết luận', 'Đã xử lý'], rows: r.findings.map((f) => ({ 'STT': f.no, 'Mức': LV[f.level], 'Mã': f.check, 'Hóa đơn': f.invoice ?? '', 'Chứng từ': f.voucher ?? '', 'Số tiền': f.amount ?? '', 'Thuế GTGT': f.vat ?? '', 'Nội dung': f.message, 'Việc cần làm': f.action, 'Người xử lý': '', 'Kết luận': '', 'Đã xử lý': '' })), numeric: ['STT', 'Số tiền', 'Thuế GTGT'] },
    { name: 'Loi', columns: ['Mức', 'Mã', 'Nội dung'], rows: r.issues.map((i) => ({ 'Mức': LV[i.severity], 'Mã': i.code, 'Nội dung': i.message })) },
  ];
}

export function writeOutputs(r, outDir) {
  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, 'ra-soat-thue.xlsx'), xlsx(sheets(r)));
  writeFileSync(join(outDir, 'result.json'), JSON.stringify(r, null, 2));
}

const HELP = 'node scan-tax-risk.mjs <so-mua-vao.csv> [--ky mm/yyyy] [--mst MST] [--cong file|thư-mục]... [--ban-ra file|thư-mục]... [--doanh-thu file.csv] [--trang-thai-mst file.csv] [--to-khai file.csv] [--nguong-tien-mat số-tiền] [--sai-so 10] [--out thư-mục]';

function main(argv) {
  const a = [...argv]; let out = 'ra-soat-thue'; let book = null; const o = { portal: [], sales: [] };
  const map = { '--ky': 'period', '--mst': 'ownTax', '--doanh-thu': 'revenue', '--trang-thai-mst': 'statuses', '--to-khai': 'taxReturn', '--nguong-tien-mat': 'cashThreshold', '--sai-so': 'toleranceVnd' };
  while (a.length) {
    const x = a.shift();
    if (map[x]) o[map[x]] = a.shift();
    else if (x === '--cong') o.portal.push(a.shift());
    else if (x === '--ban-ra') o.sales.push(a.shift());
    else if (x === '--out') out = a.shift();
    else if (x === '-h' || x === '--help') { console.log(HELP); return 0; }
    else if (x.startsWith('--')) { console.error(`Không hiểu tham số "${x}"\n${HELP}`); return 2; }
    else book = x;
  }
  if (!book) { console.error(`Cần sổ mua vào / chi phí (CSV)\n${HELP}`); return 2; }
  if (o.toleranceVnd !== undefined && !/^\d+$/.test(o.toleranceVnd)) { console.error('--sai-so cần số đồng không âm, ví dụ 10'); return 2; }
  let r;
  try { r = run(book, o); } catch (e) { if (e.code === 'ENOENT') { console.error(`Không mở được file: ${e.path}`); return 2; } if (e.code) { console.error(e.message); return 2; } throw e; }
  writeOutputs(r, out);
  const s = r.summary;
  console.log(`Rà soát ${r.period ?? '(mọi dòng)'}: ${s.findings} dấu hiệu — ${s.by_level.error} lỗi, ${s.by_level.warning} cảnh báo, ${s.by_level.info} thông tin; ${s.checks_ran}/${s.checks_total} kiểm tra đã chạy.`);
  for (const f of r.findings.filter((x) => x.level === 'error')) console.log(`  ${f.check} ${f.message}`);
  for (const c of r.checks.filter((x) => !x.ran)) console.log(`  Chưa chạy ${c.id} (${c.title}): thiếu ${c.missing.join(', ')}`);
  console.log(`Kết quả: ${resolve(out, 'ra-soat-thue.xlsx')} — danh sách dấu hiệu, không phải kết luận thuế.`);
  return 0;
}

if (process.argv[1]?.endsWith('scan-tax-risk.mjs')) process.exitCode = main(process.argv.slice(2));
