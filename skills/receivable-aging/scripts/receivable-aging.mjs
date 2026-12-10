#!/usr/bin/env node
// Usage: node receivable-aging.mjs <so-chi-tiet-131.csv | hoa-don-con-no.csv> --ngay dd/mm/yyyy [--han-no 30] [--so-du-131 43000000] [--out folder]
// Writes tuoi-no.xlsx (+ theo-khach.csv, chi-tiet.csv, loi.csv, result.json). Read-only on inputs.
// Exit 0 when the run completed (even with issues), 2 on usage error.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, resolve, basename } from 'node:path';
import { createHash } from 'node:crypto';
import { age, BUCKETS, UNKNOWN } from './aging.mjs';
import { toCsv } from './_lib/csv.mjs';
import { xlsx } from './_lib/xlsx.mjs';

const SEV = { error: 'Lỗi', warning: 'Cảnh báo', info: 'Thông tin' };
const LABEL = Object.fromEntries([...BUCKETS, UNKNOWN].map((b) => [b.key, b.label]));
const BASIS = { 'han-thanh-toan': 'Hạn thanh toán', 'ngay-hoa-don': 'Ngày hóa đơn (không có hạn)', 'khong-ro': 'Không rõ' };
const dmy = (iso) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '');

export function run(file, opts) {
  const buf = readFileSync(file);
  const result = age(buf.toString('utf8'), opts);
  result.source = { file: basename(file), sha256: createHash('sha256').update(buf).digest('hex') };
  return result;
}

export function sheets(r) {
  const keys = [...BUCKETS, UNKNOWN].map((b) => b.key);
  const s = r.summary;
  const tong = [
    ['Ngày tính tuổi nợ', dmy(r.as_of)], ['Dạng file', r.input_mode === 'so-chi-tiet' ? 'Sổ chi tiết công nợ (PS Nợ / PS Có)' : 'Danh sách hóa đơn còn nợ'],
    ['Số khách', s.customers], ['Khách có nợ quá hạn', s.customers_with_overdue],
    ['Tổng hóa đơn còn nợ', s.open_invoices_total], ['Khách trả trước / trả thừa', s.advance_total], ['Công nợ ròng (= số dư 131 theo file)', s.net_receivable],
    ['Tổng quá hạn', s.overdue_total],
    ...keys.map((k) => [`— ${LABEL[k]}`, r.totals_by_bucket[k]]),
    ...(r.control ? [['Số dư TK 131 (người dùng nhập)', r.control.ledger_131], ['Chênh lệch với số dư 131', r.control.difference]] : [['Số dư TK 131', 'chưa nhập — nên đối chiếu (--so-du-131)']]),
    ['Dòng bị loại vì lỗi', s.rows_rejected], ['Báo cáo đầy đủ', s.complete ? 'Có' : 'KHÔNG — xem sheet Loi'],
    ...r.assumptions.map((a) => ['Giả định', a]),
  ].map(([a, b]) => ({ 'Mục': a, 'Giá trị': b }));
  const custCols = ['Mã KH', 'Tên khách hàng', 'Số dư', ...keys.map((k) => LABEL[k]), 'Trả trước', 'Tổng quá hạn', 'Quá hạn lâu nhất (ngày)'];
  const cust = r.customers.map((c) => ({ 'Mã KH': c.customer_code, 'Tên khách hàng': c.customer_name, 'Số dư': c.balance, ...Object.fromEntries(keys.map((k) => [LABEL[k], c.buckets[k]])), 'Trả trước': c.advance, 'Tổng quá hạn': c.overdue, 'Quá hạn lâu nhất (ngày)': c.max_days_past_due }));
  const detCols = ['Mã KH', 'Tên khách hàng', 'Chứng từ', 'Ngày', 'Hạn', 'Cơ sở tính hạn', 'Số ngày quá hạn', 'Nhóm tuổi', 'Số tiền', 'Còn nợ', 'Đã trừ bởi'];
  const det = r.details.map((d) => ({ 'Mã KH': d.customer_code, 'Tên khách hàng': d.customer_name, 'Chứng từ': d.doc, 'Ngày': d.date, 'Hạn': d.due, 'Cơ sở tính hạn': BASIS[d.basis] ?? `Ngày hóa đơn + ${d.basis.split('+')[1]} ngày`, 'Số ngày quá hạn': d.days_past_due, 'Nhóm tuổi': LABEL[d.bucket], 'Số tiền': d.amount, 'Còn nợ': d.open, 'Đã trừ bởi': d.applied.map((a) => `${a.by} ${a.amount} (${a.rule === 'fifo' ? 'FIFO' : 'chỉ định'})`).join('; ') }));
  const loi = r.issues.map((i) => ({ 'Mức': SEV[i.severity], 'Mã': i.code, 'Dòng': i.line, 'Nội dung': i.message }));
  return [
    { name: 'Tong hop', columns: ['Mục', 'Giá trị'], rows: tong },
    { name: 'Theo khach', columns: custCols, rows: cust, numeric: custCols.slice(2) },
    { name: 'Chi tiet', columns: detCols, rows: det, numeric: ['Số ngày quá hạn', 'Số tiền', 'Còn nợ'], dates: ['Ngày', 'Hạn'] },
    { name: 'Loi', columns: ['Mức', 'Mã', 'Dòng', 'Nội dung'], rows: loi },
  ];
}

export function writeOutputs(r, outDir) {
  mkdirSync(outDir, { recursive: true });
  const sh = sheets(r);
  writeFileSync(join(outDir, 'tuoi-no.xlsx'), xlsx(sh));
  for (const [name, file] of [['Theo khach', 'theo-khach.csv'], ['Chi tiet', 'chi-tiet.csv'], ['Loi', 'loi.csv']]) {
    const s = sh.find((x) => x.name === name); writeFileSync(join(outDir, file), toCsv(s.rows, s.columns));
  }
  writeFileSync(join(outDir, 'result.json'), JSON.stringify(r, null, 2));
}

const HELP = 'node receivable-aging.mjs <file.csv> --ngay dd/mm/yyyy [--han-no 30] [--so-du-131 43000000] [--out thư-mục]';

function main(argv) {
  const a = [...argv]; let out = 'ket-qua-tuoi-no'; const opts = {}; let file = null;
  while (a.length) {
    const x = a.shift();
    if (x === '--ngay') opts.asOf = a.shift();
    else if (x === '--han-no') opts.termsDays = a.shift();
    else if (x === '--so-du-131') opts.controlBalance = a.shift();
    else if (x === '--out') out = a.shift();
    else if (x === '-h' || x === '--help') { console.log(HELP); return 0; }
    else file = x;
  }
  if (!file) { console.error(`Cần một file CSV\n${HELP}`); return 2; }
  let r;
  try { r = run(file, opts); } catch (e) { if (e.code) { console.error(e.message); return 2; } throw e; }
  writeOutputs(r, out);
  const s = r.summary;
  console.log(`Tuổi nợ tại ${dmy(r.as_of)}: ${s.customers} khách, còn nợ ${s.open_invoices_total}, quá hạn ${s.overdue_total}, trả trước ${s.advance_total}, ròng ${s.net_receivable}.`);
  if (r.control) console.log(`Đối chiếu số dư 131: ${r.control.matched ? 'khớp' : `LỆCH ${r.control.difference}`}`);
  if (!s.complete) console.log(`CẢNH BÁO: ${s.rows_rejected} dòng bị loại vì lỗi — báo cáo chưa đầy đủ.`);
  console.log(`Kết quả: ${resolve(out, 'tuoi-no.xlsx')}`);
  return 0;
}

if (process.argv[1]?.endsWith('receivable-aging.mjs')) process.exitCode = main(process.argv.slice(2));
