#!/usr/bin/env node
// Usage: node reconcile-stock.mjs --so-kho bao-cao-ton.csv --kiem-ke phieu-kiem.csv [--so-du so-du-tk.csv | --so-du 156=28350000,152=900000] [--da-kiem-het] [--out folder]
// Writes doi-chieu-kho.xlsx (+ chenh-lech.csv, loi.csv, result.json). Read-only on inputs; proposes no entry.
// Exit 0 when the run completed (even with issues), 2 on usage error.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, resolve, basename } from 'node:path';
import { createHash } from 'node:crypto';
import { reconcileStock } from './stockrecon.mjs';
import { toCsv } from './_lib/csv.mjs';
import { xlsx } from './_lib/xlsx.mjs';

const SEV = { error: 'Lỗi', warning: 'Cảnh báo', info: 'Thông tin' };
export const STATUS_VI = { khop: 'Khớp', thua: 'Thừa', thieu: 'Thiếu', 'chua-kiem': 'Chưa kiểm', 'co-thuc-te-khong-co-so': 'Có thực tế, không có trên sổ', 'khac-dvt': 'Khác ĐVT — chưa so được' };
const sha = (buf) => createHash('sha256').update(buf).digest('hex');

export function run({ book, count, gl = null }, opts = {}) {
  const b = readFileSync(book); const c = readFileSync(count);
  let glIn = null; let glSrc = null;
  if (gl && existsSync(gl)) { const g = readFileSync(gl); glIn = g.toString('utf8'); glSrc = { file: basename(gl), sha256: sha(g) }; }
  else if (gl) {
    glIn = {};
    for (const part of String(gl).split(',')) {
      const [a, v] = part.split('=');
      if (!a?.trim() || v === undefined) throw Object.assign(new Error(`--so-du: cần dạng TK=số, ví dụ 156=28350000 (nhận "${part}")`), { code: 'USAGE' });
      glIn[a.trim()] = v.trim();
    }
  }
  const result = reconcileStock({ book: b.toString('utf8'), count: c.toString('utf8'), gl: glIn }, opts);
  result.sources = { book: { file: basename(book), sha256: sha(b) }, count: { file: basename(count), sha256: sha(c) }, gl: glSrc ?? (glIn ? 'nhập tay (--so-du)' : null) };
  return result;
}

export function sheets(r) {
  const s = r.summary;
  const tong = [
    ['Số mã hàng', s.items],
    ...Object.entries(s.by_status).map(([k, v]) => [`— ${STATUS_VI[k]}`, v]),
    ['Giá trị thừa (ước tính)', s.surplus_value], ['Giá trị thiếu (ước tính)', s.shortage_value], ['Chênh lệch ròng (ước tính)', s.net_difference_value],
    ['Chênh lệch chưa định giá được', s.unvalued_differences],
    ...(r.stock_book_vs_gl ?? []).map((g) => [`Sổ kho ↔ sổ cái TK ${g.account}`, g.general_ledger === null ? 'không có số dư sổ cái' : g.matched ? 'khớp' : `LỆCH ${g.difference}`]),
    ...(r.stock_book_vs_gl ? [] : [['Sổ kho ↔ sổ cái', 'chưa nhập số dư — nên đối chiếu (--so-du)']]),
    ...r.assumptions.map((a) => ['Giả định', a]),
    ['Duyệt', 'Không tự điều chỉnh kho, không đề xuất bút toán: xử lý thừa / thiếu cần biên bản kiểm kê và quyết định của người có thẩm quyền'],
  ].map(([a, b]) => ({ 'Mục': a, 'Giá trị': b }));
  const cols = ['Mã hàng', 'Tên hàng', 'ĐVT', ...(s.by_warehouse ? ['Kho'] : []), 'TK', 'SL sổ kho', 'Giá trị sổ kho', 'SL thực tế', 'Chênh lệch SL', 'Đơn giá bình quân', 'Giá trị chênh lệch', 'Trạng thái', 'Ghi chú'];
  const rows = r.rows.map((x) => ({ 'Mã hàng': x.code, 'Tên hàng': x.name, 'ĐVT': x.unit, ...(s.by_warehouse ? { Kho: x.warehouse } : {}), TK: x.account, 'SL sổ kho': x.book_qty, 'Giá trị sổ kho': x.book_value, 'SL thực tế': x.count_qty, 'Chênh lệch SL': x.diff_qty, 'Đơn giá bình quân': x.unit_cost, 'Giá trị chênh lệch': x.diff_value, 'Trạng thái': STATUS_VI[x.status], 'Ghi chú': x.flags.join(', ') }));
  // differences plus matched items that still carry a flag (e.g. value left on zero quantity)
  const diffs = rows.filter((x, i) => r.rows[i].status !== 'khop' || r.rows[i].flags.length);
  const glRows = (r.stock_book_vs_gl ?? []).map((g) => ({ 'Tài khoản': g.account, 'Tổng sổ kho': g.stock_book, 'Số dư sổ cái': g.general_ledger, 'Chênh lệch (sổ kho − sổ cái)': g.difference, 'Kết quả': g.general_ledger === null ? 'Thiếu số dư' : g.matched ? 'Khớp' : 'Lệch' }));
  const loi = r.issues.map((i) => ({ 'Mức': SEV[i.severity], 'Mã': i.code, 'Nội dung': i.message }));
  const num = ['SL sổ kho', 'Giá trị sổ kho', 'SL thực tế', 'Chênh lệch SL', 'Đơn giá bình quân', 'Giá trị chênh lệch'];
  return [
    { name: 'Tong hop', columns: ['Mục', 'Giá trị'], rows: tong },
    { name: 'Chenh lech', columns: cols, rows: diffs, numeric: num },
    { name: 'Tat ca ma', columns: cols, rows, numeric: num },
    { name: 'So kho - so cai', columns: ['Tài khoản', 'Tổng sổ kho', 'Số dư sổ cái', 'Chênh lệch (sổ kho − sổ cái)', 'Kết quả'], rows: glRows, numeric: ['Tổng sổ kho', 'Số dư sổ cái', 'Chênh lệch (sổ kho − sổ cái)'] },
    { name: 'Loi', columns: ['Mức', 'Mã', 'Nội dung'], rows: loi },
  ];
}

export function writeOutputs(r, outDir) {
  mkdirSync(outDir, { recursive: true });
  const sh = sheets(r);
  writeFileSync(join(outDir, 'doi-chieu-kho.xlsx'), xlsx(sh));
  for (const [name, file] of [['Chenh lech', 'chenh-lech.csv'], ['Loi', 'loi.csv']]) {
    const s = sh.find((x) => x.name === name); writeFileSync(join(outDir, file), toCsv(s.rows, s.columns));
  }
  writeFileSync(join(outDir, 'result.json'), JSON.stringify(r, null, 2));
}

const HELP = 'node reconcile-stock.mjs --so-kho bao-cao-ton.csv --kiem-ke phieu-kiem.csv [--so-du file.csv | --so-du 156=28350000] [--da-kiem-het] [--out thư-mục]';

function main(argv) {
  const a = [...argv]; let out = 'ket-qua-doi-chieu-kho'; const files = {}; const opts = {};
  while (a.length) {
    const x = a.shift();
    if (x === '--so-kho') files.book = a.shift();
    else if (x === '--kiem-ke') files.count = a.shift();
    else if (x === '--so-du') files.gl = a.shift();
    else if (x === '--da-kiem-het') opts.countedOnlyComplete = true;
    else if (x === '--out') out = a.shift();
    else if (x === '-h' || x === '--help') { console.log(HELP); return 0; }
    else { console.error(`Không hiểu tham số "${x}"\n${HELP}`); return 2; }
  }
  if (!files.book || !files.count) { console.error(`Cần --so-kho và --kiem-ke\n${HELP}`); return 2; }
  let r;
  try { r = run(files, opts); } catch (e) { if (e.code) { console.error(e.message); return 2; } throw e; }
  writeOutputs(r, out);
  const s = r.summary;
  console.log(`Đối chiếu kho: ${s.items} mã — khớp ${s.by_status.khop}, thừa ${s.by_status.thua}, thiếu ${s.by_status.thieu}, chưa kiểm ${s.by_status['chua-kiem']}, có thực tế không có sổ ${s.by_status['co-thuc-te-khong-co-so']}, khác ĐVT ${s.by_status['khac-dvt']}.`);
  console.log(`Giá trị (ước tính theo giá bình quân sổ): thừa ${s.surplus_value}, thiếu ${s.shortage_value}, ròng ${s.net_difference_value}; ${s.unvalued_differences} chênh lệch chưa định giá được.`);
  for (const g of r.stock_book_vs_gl ?? []) console.log(`Sổ kho ↔ sổ cái TK ${g.account}: ${g.general_ledger === null ? 'thiếu số dư' : g.matched ? 'khớp' : `LỆCH ${g.difference}`}`);
  const errs = r.issues.filter((i) => i.severity === 'error').length;
  if (errs) console.log(`CẢNH BÁO: ${errs} lỗi — xem sheet Loi trước khi lập biên bản.`);
  console.log(`Kết quả: ${resolve(out, 'doi-chieu-kho.xlsx')}`);
  return 0;
}

if (process.argv[1]?.endsWith('reconcile-stock.mjs')) process.exitCode = main(process.argv.slice(2));
