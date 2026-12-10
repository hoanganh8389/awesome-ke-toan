#!/usr/bin/env node
// Usage: node check-cogs.mjs <so-chi-tiet-vthh.csv> --phuong-phap binh-quan-cuoi-ky|binh-quan-tuc-thoi|fifo [--nguong-gia 30] [--out folder]
// Writes kiem-tra-gia-von.xlsx (+ phieu-xuat.csv, loi.csv, result.json). Read-only on inputs; proposes no entry.
// Exit 0 when the run completed (even with issues), 2 on usage error.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, resolve, basename } from 'node:path';
import { createHash } from 'node:crypto';
import { checkCosts, METHODS } from './costcheck.mjs';
import { toCsv } from './_lib/csv.mjs';
import { xlsx } from './_lib/xlsx.mjs';

const SEV = { error: 'Lỗi', warning: 'Cảnh báo', info: 'Thông tin' };
const ST = { khop: 'Khớp', lech: 'Lệch', 'khong-tinh-duoc': 'Không tính lại được' };

export function run(file, opts) {
  const buf = readFileSync(file);
  const r = checkCosts(buf.toString('utf8'), opts);
  r.source = { file: basename(file), sha256: createHash('sha256').update(buf).digest('hex') };
  return r;
}

export function sheets(r) {
  const s = r.summary;
  const tong = [
    ['Phương pháp tính giá xuất (người dùng khai)', r.method_label], ['Số mã hàng', s.items], ['Mã khớp, không cảnh báo', s.items_ok], ['Mã lệch giá xuất', s.items_mismatched], ['Mã không tính lại được', s.items_not_recomputable],
    ['Số phiếu xuất', s.issue_lines], ['Phiếu xuất lệch', s.mismatched_lines],
    ['Giá vốn ghi sổ (tất cả mã)', s.cogs_booked_all], ['Giá vốn ghi sổ (mã tính lại được)', s.cogs_booked_recomputed_items], ['Giá vốn tính lại', s.cogs_expected], ['Chênh lệch (ghi sổ − tính lại)', s.cogs_difference],
    ['Đầy đủ', s.complete ? 'Có' : 'KHÔNG — có mã không tính lại được, xem sheet Loi'],
    ...r.method_notes.map((a) => ['Cách tính', a]), ...r.assumptions.map((a) => ['Giả định', a]),
    ['Duyệt', 'Không tự tính lại giá trên sổ, không đề xuất bút toán: kế toán chạy lại tính giá / điều chỉnh trong phần mềm sau khi được duyệt'],
  ].map(([a, b]) => ({ 'Mục': a, 'Giá trị': b }));
  const iCols = ['Mã hàng', ...(s.by_warehouse ? ['Kho'] : []), 'Tên hàng', 'ĐVT', 'SL tồn đầu', 'Giá trị tồn đầu', 'SL nhập', 'Giá trị nhập', 'SL xuất', 'Giá xuất ghi sổ', 'Giá xuất tính lại', 'Chênh lệch', 'SL tồn cuối', 'Giá trị tồn cuối (sổ)', 'Giá trị tồn cuối (tính lại)', 'Đơn giá bình quân kỳ', 'Kết quả', 'Ghi chú'];
  const iRows = r.items.map((i) => ({ 'Mã hàng': i.code, ...(s.by_warehouse ? { Kho: i.warehouse } : {}), 'Tên hàng': i.name, 'ĐVT': i.unit, 'SL tồn đầu': i.open_qty, 'Giá trị tồn đầu': i.open_val, 'SL nhập': i.in_qty, 'Giá trị nhập': i.in_val, 'SL xuất': i.out_qty, 'Giá xuất ghi sổ': i.out_booked, 'Giá xuất tính lại': i.out_expected, 'Chênh lệch': i.difference, 'SL tồn cuối': i.close_qty, 'Giá trị tồn cuối (sổ)': i.close_booked, 'Giá trị tồn cuối (tính lại)': i.close_expected, 'Đơn giá bình quân kỳ': i.period_unit_cost, 'Kết quả': ST[i.status], 'Ghi chú': i.flags.join(', ') }));
  const lCols = ['Mã hàng', ...(s.by_warehouse ? ['Kho'] : []), 'Ngày', 'Số CT', 'Diễn giải', 'SL xuất', 'Giá xuất ghi sổ', 'Đơn giá ghi sổ', 'Giá xuất tính lại', 'Đơn giá tính lại', 'Chênh lệch', 'Ngưỡng làm tròn', 'Kết quả'];
  const lRows = r.issue_lines.map((l) => ({ 'Mã hàng': l.code, ...(s.by_warehouse ? { Kho: l.warehouse } : {}), 'Ngày': l.date, 'Số CT': l.doc, 'Diễn giải': l.desc, 'SL xuất': l.qty, 'Giá xuất ghi sổ': l.booked, 'Đơn giá ghi sổ': l.booked_unit, 'Giá xuất tính lại': l.expected, 'Đơn giá tính lại': l.expected_unit, 'Chênh lệch': l.difference, 'Ngưỡng làm tròn': l.allowed, 'Kết quả': ST[l.status] }));
  const loi = r.issues.map((i) => ({ 'Mức': SEV[i.severity], 'Mã': i.code, 'Nội dung': i.message }));
  const numI = iCols.filter((c) => /^(SL|Giá|Chênh|Đơn giá)/.test(c));
  const numL = lCols.filter((c) => /^(SL|Giá|Chênh|Đơn giá|Ngưỡng)/.test(c));
  return [
    { name: 'Tong hop', columns: ['Mục', 'Giá trị'], rows: tong },
    { name: 'Theo ma hang', columns: iCols, rows: iRows, numeric: numI },
    { name: 'Phieu xuat', columns: lCols, rows: lRows, numeric: numL, dates: ['Ngày'] },
    { name: 'Loi', columns: ['Mức', 'Mã', 'Nội dung'], rows: loi },
  ];
}

export function writeOutputs(r, outDir) {
  mkdirSync(outDir, { recursive: true });
  const sh = sheets(r);
  writeFileSync(join(outDir, 'kiem-tra-gia-von.xlsx'), xlsx(sh));
  for (const [name, file] of [['Phieu xuat', 'phieu-xuat.csv'], ['Loi', 'loi.csv']]) {
    const s = sh.find((x) => x.name === name); writeFileSync(join(outDir, file), toCsv(s.rows, s.columns));
  }
  writeFileSync(join(outDir, 'result.json'), JSON.stringify(r, null, 2));
}

const HELP = `node check-cogs.mjs <so-chi-tiet-vthh.csv> --phuong-phap ${Object.keys(METHODS).join('|')} [--nguong-gia 30] [--out thư-mục]`;

function main(argv) {
  const a = [...argv]; let out = 'ket-qua-kiem-tra-gia-von'; const opts = {}; let file = null;
  while (a.length) {
    const x = a.shift();
    if (x === '--phuong-phap') opts.method = a.shift();
    else if (x === '--nguong-gia') opts.priceJumpPct = a.shift();
    else if (x === '--out') out = a.shift();
    else if (x === '-h' || x === '--help') { console.log(HELP); return 0; }
    else if (x.startsWith('--')) { console.error(`Không hiểu tham số "${x}"\n${HELP}`); return 2; }
    else file = x;
  }
  if (!file) { console.error(`Cần file sổ chi tiết vật tư hàng hóa (CSV)\n${HELP}`); return 2; }
  let r;
  try { r = run(file, opts); } catch (e) { if (e.code === 'ENOENT') { console.error(`Không mở được file: ${e.path}`); return 2; } if (e.code) { console.error(e.message); return 2; } throw e; }
  writeOutputs(r, out);
  const s = r.summary;
  console.log(`Kiểm tra giá xuất theo ${r.method_label.toLowerCase()}: ${s.items} mã, ${s.issue_lines} phiếu xuất — lệch ${s.mismatched_lines}, mã không tính lại được ${s.items_not_recomputable}.`);
  console.log(`Giá vốn ghi sổ ${s.cogs_booked_recomputed_items}, tính lại ${s.cogs_expected}, chênh lệch ${s.cogs_difference}${s.complete ? '' : ' (chưa gồm mã không tính lại được)'}.`);
  const errs = r.issues.filter((i) => i.severity === 'error').length;
  if (errs) console.log(`CẢNH BÁO: ${errs} lỗi — xem sheet Loi.`);
  console.log(`Kết quả: ${resolve(out, 'kiem-tra-gia-von.xlsx')}`);
  return 0;
}

if (process.argv[1]?.endsWith('check-cogs.mjs')) process.exitCode = main(process.argv.slice(2));
