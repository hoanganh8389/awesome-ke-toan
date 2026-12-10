#!/usr/bin/env node
// Usage: node invoice-to-excel.mjs <file|folder|.zip>... --mst <MST công ty> [--out folder] [--mau mau-cot.json] [--tolerance 1]
// Writes bang-ke-hoa-don.xlsx (+ bang-ke.csv, theo-thue-suat.csv, loi.csv, [mau-nhap.csv], result.json).
// Read-only on inputs. Exit 0 when the run completed (even with invoice issues), 2 on usage / template error.
import { readFileSync, writeFileSync, statSync, readdirSync, mkdirSync } from 'node:fs';
import { join, basename, resolve, relative } from 'node:path';
import { createHash } from 'node:crypto';
import { runBatch } from './batch.mjs';
import { standardSheets, templateSheet, workbook, issueRows } from './sheets.mjs';
import { toCsv } from './_lib/csv.mjs';
import { checkTaxCode } from './_lib/einvoice.mjs';

const sha256 = (b) => createHash('sha256').update(b).digest('hex');

/** Paths → [{ name, data }]. Folders are read recursively; names are relative to the folder given. */
export function loadInputs(paths) {
  const items = [];
  const walk = (dir, base) => {
    for (const f of readdirSync(dir).sort()) {
      const p = join(dir, f);
      if (statSync(p).isDirectory()) walk(p, base);
      else items.push({ name: relative(base, p).replace(/\\/g, '/'), data: readFileSync(p) });
    }
  };
  for (const p of paths) {
    if (statSync(p).isDirectory()) walk(p, p);
    else items.push({ name: basename(p), data: readFileSync(p) });
  }
  return items;
}

export function run(paths, { mst = null, toleranceVnd = '1', template = null } = {}) {
  const result = runBatch(loadInputs(paths), { mst, toleranceVnd, sha256 });
  const tplSheet = template ? templateSheet(result, template) : null;
  return { result, tplSheet };
}

export function writeOutputs({ result, tplSheet }, outDir) {
  mkdirSync(outDir, { recursive: true });
  const sheets = standardSheets(result);
  const csv = (name) => { const s = sheets.find((x) => x.name === name); return toCsv(s.rows, s.columns); };
  writeFileSync(join(outDir, 'bang-ke-hoa-don.xlsx'), workbook(result, tplSheet));
  writeFileSync(join(outDir, 'bang-ke.csv'), csv('Bang ke'));
  writeFileSync(join(outDir, 'theo-thue-suat.csv'), csv('Theo thue suat'));
  writeFileSync(join(outDir, 'loi.csv'), toCsv(issueRows(result), ['Mức', 'Mã', 'File', 'Hóa đơn', 'Trường', 'Nội dung']));
  if (tplSheet) writeFileSync(join(outDir, 'mau-nhap.csv'), toCsv(tplSheet.rows, tplSheet.columns));
  writeFileSync(join(outDir, 'result.json'), JSON.stringify(result, null, 2));
}

const HELP = 'node invoice-to-excel.mjs <file|thư mục|.zip>... --mst <MST công ty> [--out thư-mục] [--mau mau-cot.json] [--tolerance 1]';

function main(argv) {
  const args = [...argv];
  let out = 'ket-qua-bang-ke'; let mst = null; let tol = '1'; let tplPath = null;
  const paths = [];
  while (args.length) {
    const a = args.shift();
    if (a === '--out') out = args.shift();
    else if (a === '--mst') mst = args.shift();
    else if (a === '--mau') tplPath = args.shift();
    else if (a === '--tolerance') tol = args.shift();
    else if (a === '-h' || a === '--help') { console.log(HELP); return 0; }
    else paths.push(a);
  }
  if (!paths.length) { console.error(`Cần ít nhất một file/thư mục/.zip\n${HELP}`); return 2; }
  if (mst && checkTaxCode(mst)) { console.error(`--mst: ${checkTaxCode(mst)}`); return 2; }
  if (!mst) console.error('Lưu ý: chưa có --mst nên không chia mua vào / bán ra.');
  let template = null;
  if (tplPath) {
    try { template = JSON.parse(readFileSync(tplPath, 'utf8').replace(/^\uFEFF/, '')); } catch (e) { console.error(`Không đọc được mẫu cột ${tplPath}: ${e.message}`); return 2; }
  }
  let r;
  try { r = run(paths, { mst, toleranceVnd: tol, template }); } catch (e) {
    if (e.code === 'TEMPLATE_INVALID') { console.error(e.message); return 2; }
    throw e;
  }
  writeOutputs(r, out);
  const s = r.result.summary;
  const b = s.by_status;
  console.log(`Đã đọc ${s.invoices} hóa đơn (${s.documents_read} file, bỏ qua ${s.files_skipped}): ${b.sach} sạch, ${b.loi} lỗi, ${b.trung} trùng, ${b['dieu-chinh-thay-the']} điều chỉnh/thay thế, ${b['ngoai-cong-ty']} ngoài công ty.`);
  for (const [k, v] of Object.entries(s.total_payable_clean)) console.log(`  Tổng thanh toán sạch ${k.replace('|', ' ')}: ${v}`);
  console.log(`Kết quả: ${resolve(out, 'bang-ke-hoa-don.xlsx')}`);
  return 0;
}

if (process.argv[1]?.endsWith('invoice-to-excel.mjs')) process.exitCode = main(process.argv.slice(2));
