#!/usr/bin/env node
// Usage: node payable-aging.mjs <so-chi-tiet-331.csv | hoa-don-con-no.csv> --ngay dd/mm/yyyy [--han-no 30]
//          [--dieu-khoan dieu-khoan-ncc.csv] [--so-du-331 32500000] [--out thư-mục]
// Writes tuoi-no-phai-tra.xlsx (+ theo-ncc.csv, lich-tra.csv, chi-tiet.csv, loi.csv, result.json). Read-only on inputs.
// Exit 0 when the run completed (even with issues), 2 on usage error.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, resolve, basename, dirname, sep } from 'node:path';
import { createHash } from 'node:crypto';
import { age, parseTerms, BUCKETS, UNKNOWN, UPCOMING } from './aging.mjs';
import { toCsv } from './_lib/csv.mjs';
import { xlsx } from './_lib/xlsx.mjs';

const SEV = { error: 'Lỗi', warning: 'Cảnh báo', info: 'Thông tin' };
const LABEL = Object.fromEntries([...BUCKETS, UNKNOWN, ...UPCOMING].map((b) => [b.key, b.label]));
const BASIS = { 'han-thanh-toan': 'Hạn thanh toán', 'ngay-hoa-don': 'Ngày hóa đơn (không có hạn)', 'khong-ro': 'Không rõ' };
const dmy = (iso) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '');
const sha = (b) => createHash('sha256').update(b).digest('hex');

export function run(file, opts) {
  if (!existsSync(file)) throw Object.assign(new Error(`Không thấy file ${file}`), { code: 'USAGE' });
  const buf = readFileSync(file);
  const sources = [{ file: basename(file), sha256: sha(buf) }];
  let termsByParty = null;
  if (opts.termsFile) {
    if (!existsSync(opts.termsFile)) throw Object.assign(new Error(`Không thấy bảng điều khoản ${opts.termsFile}`), { code: 'USAGE' });
    const t = readFileSync(opts.termsFile); sources.push({ file: basename(opts.termsFile), sha256: sha(t) });
    termsByParty = parseTerms(t.toString('utf8'));
  }
  const result = age(buf.toString('utf8'), { ...opts, termsByParty });
  result.sources = sources;
  return result;
}

export function sheets(r) {
  const keys = [...BUCKETS, UNKNOWN].map((b) => b.key);
  const up = UPCOMING.map((u) => u.key);
  const s = r.summary;
  const tong = [
    ['Ngày tính tuổi nợ', dmy(r.as_of)], ['Dạng file', r.input_mode === 'so-chi-tiet' ? 'Sổ chi tiết công nợ (PS Nợ / PS Có)' : 'Danh sách hóa đơn còn nợ'],
    ['Số nhà cung cấp', s.suppliers], ['Nhà cung cấp có nợ quá hạn', s.suppliers_with_overdue],
    ['Tổng hóa đơn còn phải trả', s.open_invoices_total], ['Ứng trước / trả thừa cho nhà cung cấp', s.advance_total], ['Công nợ ròng (= số dư 331 theo file)', s.net_payable],
    ['Tổng quá hạn', s.overdue_total],
    ...keys.map((k) => [`— ${LABEL[k]}`, r.totals_by_bucket[k]]),
    ...up.map((k) => [`Chưa đến hạn: ${LABEL[k].toLowerCase()}`, r.totals_due_next[k]]),
    ...(r.control ? [['Số dư TK 331 (người dùng nhập)', r.control.ledger_331], ['Chênh lệch với số dư 331', r.control.difference]] : [['Số dư TK 331', 'chưa nhập — nên đối chiếu (--so-du-331)']]),
    ['Dòng bị loại vì lỗi', s.rows_rejected], ['Báo cáo đầy đủ', s.complete ? 'Có' : 'KHÔNG — xem sheet Loi'],
    ...r.assumptions.map((a) => ['Giả định', a]),
  ].map(([a, b]) => ({ 'Mục': a, 'Giá trị': b }));
  const nccCols = ['Mã NCC', 'Tên nhà cung cấp', 'Số dư', ...keys.map((k) => LABEL[k]), 'Ứng trước', 'Tổng quá hạn', 'Quá hạn lâu nhất (ngày)', ...up.map((k) => LABEL[k]), 'Điều khoản (ngày)'];
  const ncc = r.suppliers.map((c) => ({ 'Mã NCC': c.supplier_code, 'Tên nhà cung cấp': c.supplier_name, 'Số dư': c.balance, ...Object.fromEntries(keys.map((k) => [LABEL[k], c.buckets[k]])), 'Ứng trước': c.advance, 'Tổng quá hạn': c.overdue, 'Quá hạn lâu nhất (ngày)': c.max_days_past_due, ...Object.fromEntries(up.map((k) => [LABEL[k], c.due_next[k]])), 'Điều khoản (ngày)': c.terms_days }));
  const basis = (b) => BASIS[b] ?? `Ngày hóa đơn + ${b.split('+')[1]} ngày`;
  const lichCols = ['Hạn', 'Còn (ngày)', 'Mã NCC', 'Tên nhà cung cấp', 'Chứng từ', 'Ngày', 'Cơ sở tính hạn', 'Còn phải trả'];
  const lich = r.details.filter((d) => d.days_past_due !== null && d.days_past_due <= 0).sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : a.line - b.line))
    .map((d) => ({ 'Hạn': d.due, 'Còn (ngày)': -d.days_past_due, 'Mã NCC': d.supplier_code, 'Tên nhà cung cấp': d.supplier_name, 'Chứng từ': d.doc, 'Ngày': d.date, 'Cơ sở tính hạn': basis(d.basis), 'Còn phải trả': d.open }));
  const detCols = ['Mã NCC', 'Tên nhà cung cấp', 'Chứng từ', 'Ngày', 'Hạn', 'Cơ sở tính hạn', 'Số ngày quá hạn', 'Nhóm tuổi', 'Số tiền', 'Còn phải trả', 'Đã trừ bởi'];
  const det = r.details.map((d) => ({ 'Mã NCC': d.supplier_code, 'Tên nhà cung cấp': d.supplier_name, 'Chứng từ': d.doc, 'Ngày': d.date, 'Hạn': d.due, 'Cơ sở tính hạn': basis(d.basis), 'Số ngày quá hạn': d.days_past_due, 'Nhóm tuổi': LABEL[d.bucket], 'Số tiền': d.amount, 'Còn phải trả': d.open, 'Đã trừ bởi': d.applied.map((a) => `${a.by} ${a.amount} (${a.rule === 'fifo' ? 'FIFO' : 'chỉ định'})`).join('; ') }));
  const loi = r.issues.map((i) => ({ 'Mức': SEV[i.severity], 'Mã': i.code, 'Dòng': i.line, 'Nội dung': i.message }));
  return [
    { name: 'Tong hop', columns: ['Mục', 'Giá trị'], rows: tong },
    { name: 'Theo NCC', columns: nccCols, rows: ncc, numeric: nccCols.slice(2) },
    { name: 'Lich tra', columns: lichCols, rows: lich, numeric: ['Còn (ngày)', 'Còn phải trả'], dates: ['Hạn', 'Ngày'] },
    { name: 'Chi tiet', columns: detCols, rows: det, numeric: ['Số ngày quá hạn', 'Số tiền', 'Còn phải trả'], dates: ['Ngày', 'Hạn'] },
    { name: 'Loi', columns: ['Mức', 'Mã', 'Dòng', 'Nội dung'], rows: loi },
  ];
}

export function writeOutputs(r, outDir) {
  mkdirSync(outDir, { recursive: true });
  const sh = sheets(r);
  writeFileSync(join(outDir, 'tuoi-no-phai-tra.xlsx'), xlsx(sh));
  for (const [name, file] of [['Theo NCC', 'theo-ncc.csv'], ['Lich tra', 'lich-tra.csv'], ['Chi tiet', 'chi-tiet.csv'], ['Loi', 'loi.csv']]) {
    const s = sh.find((x) => x.name === name); writeFileSync(join(outDir, file), toCsv(s.rows, s.columns));
  }
  writeFileSync(join(outDir, 'result.json'), JSON.stringify(r, null, 2));
}

const HELP = 'node payable-aging.mjs <file.csv> --ngay dd/mm/yyyy [--han-no 30] [--dieu-khoan điều-khoản-ncc.csv] [--so-du-331 32500000] [--out thư-mục]';

function main(argv) {
  const a = [...argv]; let out = 'ket-qua-tuoi-no-phai-tra'; const opts = {}; let file = null;
  while (a.length) {
    const x = a.shift();
    if (x === '--ngay') opts.asOf = a.shift();
    else if (x === '--han-no') opts.termsDays = a.shift();
    else if (x === '--dieu-khoan') opts.termsFile = a.shift();
    else if (x === '--so-du-331') opts.controlBalance = a.shift();
    else if (x === '--out') out = a.shift();
    else if (x === '-h' || x === '--help') { console.log(HELP); return 0; }
    else if (x.startsWith('--') || file) { console.error(`Không hiểu tham số "${x}"\n${HELP}`); return 2; }
    else file = x;
  }
  if (!file) { console.error(`Cần một file CSV\n${HELP}`); return 2; }
  const inputs = [file, opts.termsFile].filter(Boolean).map((p) => resolve(dirname(p)));
  if (inputs.some((d) => resolve(out) === d || resolve(out).startsWith(d + sep))) { console.error('--out không được nằm trong thư mục chứa file đầu vào'); return 2; }
  let r;
  try { r = run(file, opts); } catch (e) { if (e.code) { console.error(e.message); return 2; } throw e; }
  writeOutputs(r, out);
  const s = r.summary; const n = r.totals_due_next;
  console.log(`Tuổi nợ phải trả tại ${dmy(r.as_of)}: ${s.suppliers} nhà cung cấp, còn phải trả ${s.open_invoices_total}, quá hạn ${s.overdue_total}, ứng trước ${s.advance_total}, ròng ${s.net_payable}.`);
  console.log(`Chưa đến hạn: trong 7 ngày ${n['den-han-trong-7-ngay']}, 8–30 ngày ${n['den-han-8-30-ngay']}, sau 30 ngày ${n['den-han-sau-30-ngay']}.`);
  if (r.control) console.log(`Đối chiếu số dư 331: ${r.control.matched ? 'khớp' : `LỆCH ${r.control.difference}`}`);
  if (!s.complete) console.log(`CẢNH BÁO: ${s.rows_rejected} dòng bị loại vì lỗi — báo cáo chưa đầy đủ.`);
  console.log(`Kết quả: ${resolve(out, 'tuoi-no-phai-tra.xlsx')}`);
  return 0;
}

if (process.argv[1]?.endsWith('payable-aging.mjs')) process.exitCode = main(process.argv.slice(2));
