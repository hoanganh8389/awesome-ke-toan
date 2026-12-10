#!/usr/bin/env node
// Usage: node read-statements.mjs <file.xlsx|file.csv|thư-mục>... [--tai-khoan tai-khoan.csv] [--out thư-mục]
// Reads bank statement exports (read-only), writes sao-ke-chuan.xlsx, result.json and one normalised CSV per account in
// sao-ke-chuan/ (columns bank-reconciliation reads). Nothing is booked or sent anywhere.
import { readFileSync, writeFileSync, mkdirSync, existsSync, statSync, readdirSync, rmSync } from 'node:fs';
import { join, resolve, sep, basename } from 'node:path';
import { createHash } from 'node:crypto';
import { readStatements, rowsOf, vnc, OUT_COLUMNS } from './statement.mjs';
import { xlsx } from './_lib/xlsx.mjs';
import { toCsv } from './_lib/csv.mjs';

const LV = { error: 'Lỗi', warning: 'Cảnh báo', info: 'Thông tin' };
const sha = (b) => createHash('sha256').update(b).digest('hex');
const usage = (m) => Object.assign(new Error(m), { code: 'USAGE' });
const safe = (s) => s.replace(/[^\w.-]+/g, '_');

export function collect(paths) {
  const files = [];
  for (const p of paths) {
    if (!existsSync(p)) throw usage(`Không thấy ${p}`);
    if (statSync(p).isDirectory()) { for (const n of readdirSync(p).sort()) if (/\.(xlsx|csv)$/i.test(n) && !n.startsWith('~$')) files.push(join(p, n)); }
    else files.push(p);
  }
  return files;
}

export function run(paths, { accounts } = {}) {
  const files = collect(paths);
  const inputs = files.map((f) => ({ name: basename(f), buf: readFileSync(f) }));
  const r = readStatements(inputs, { mappingText: accounts ? readFileSync(accounts, 'utf8') : undefined });
  r.sources = inputs.map((i) => ({ file: i.name, sha256: sha(i.buf) }));
  return r;
}

export function sheets(r) {
  const A = r._accounts;
  return [
    { name: 'Tong hop', columns: ['Số tài khoản', 'Chủ tài khoản', 'Loại tiền', 'TK kế toán', 'Từ ngày', 'Đến ngày', 'Số dư đầu', 'Tiền vào', 'Tiền ra', 'Số dư cuối', 'Khớp đầu + vào − ra = cuối', 'Số giao dịch', 'Bỏ trùng', 'File'],
      rows: A.map((a) => ({ 'Số tài khoản': a.account, 'Chủ tài khoản': a.holder ?? '', 'Loại tiền': a.currency ?? '?', 'TK kế toán': a.ledger_account ?? '', 'Từ ngày': a.from ?? '', 'Đến ngày': a.to ?? '', 'Số dư đầu': vnc(a.opening, a.currency), 'Tiền vào': vnc(a.sum_in, a.currency), 'Tiền ra': vnc(a.sum_out, a.currency), 'Số dư cuối': vnc(a.closing, a.currency), 'Khớp đầu + vào − ra = cuối': a.balanced === null ? 'không đủ số dư để kiểm' : a.balanced ? 'khớp' : 'KHÔNG KHỚP', 'Số giao dịch': a.tx.length, 'Bỏ trùng': a.duplicates_removed, 'File': a.files.join(', ') })), numeric: ['Số giao dịch', 'Bỏ trùng'] },
    { name: 'Giao dich', columns: ['Số tài khoản', ...OUT_COLUMNS], rows: A.flatMap((a) => rowsOf(a).map((x) => ({ 'Số tài khoản': a.account, ...x }))) },
    { name: 'Van de', columns: ['Mức', 'Mã', 'Đối tượng', 'Nội dung', 'Việc cần làm', 'Người xử lý', 'Đã xử lý'], rows: r.findings.map((f) => ({ 'Mức': LV[f.level], 'Mã': f.code, 'Đối tượng': f.ref, 'Nội dung': f.message, 'Việc cần làm': f.action, 'Người xử lý': '', 'Đã xử lý': '' })) },
    { name: 'Tep', columns: ['File', 'Sheet', 'Dòng tiêu đề', 'Cột nhận ra', 'Số tài khoản', 'Loại tiền', 'Kỳ', 'Số dư đầu', 'Số dư cuối', 'Số giao dịch', 'SHA-256'],
      rows: r.files.map((f) => ({ 'File': f.source, 'Sheet': f.sheet ?? '', 'Dòng tiêu đề': f.header_row ?? '', 'Cột nhận ra': f.columns ? Object.entries(f.columns).map(([k, v]) => `${k}=${v}`).join('; ') : 'KHÔNG THẤY TIÊU ĐỀ', 'Số tài khoản': f.account ?? '', 'Loại tiền': f.currency ?? '', 'Kỳ': f.period ? `${f.period.from} – ${f.period.to}` : '', 'Số dư đầu': f.opening ?? '', 'Số dư cuối': f.closing ?? '', 'Số giao dịch': f.transactions ?? '', 'SHA-256': r.sources?.find((s) => f.source.startsWith(s.file))?.sha256 ?? '' })), numeric: ['Dòng tiêu đề', 'Số giao dịch'] },
  ];
}

export function writeOutputs(r, outDir) {
  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, 'sao-ke-chuan.xlsx'), xlsx(sheets(r)));
  const dir = join(outDir, 'sao-ke-chuan');
  if (existsSync(dir)) rmSync(dir, { recursive: true, force: true }); // no stale account file from an earlier run
  mkdirSync(dir, { recursive: true });
  const written = [];
  for (const a of r._accounts) { const n = `${safe(a.account)}.csv`; writeFileSync(join(dir, n), toCsv(rowsOf(a), OUT_COLUMNS)); written.push(n); }
  const { _accounts, ...json } = r;
  writeFileSync(join(outDir, 'result.json'), JSON.stringify(json, null, 2));
  return written;
}

const HELP = 'node read-statements.mjs <file.xlsx|file.csv|thư-mục>... [--tai-khoan tai-khoan.csv] [--out thư-mục]';

function main(argv) {
  const a = [...argv]; let out = 'sao-ke-ket-qua'; const paths = []; const o = {};
  while (a.length) {
    const x = a.shift();
    if (x === '--out') out = a.shift();
    else if (x === '--tai-khoan') o.accounts = a.shift();
    else if (x === '-h' || x === '--help') { console.log(HELP); return 0; }
    else if (x.startsWith('--')) { console.error(`Không hiểu tham số "${x}"\n${HELP}`); return 2; }
    else paths.push(x);
  }
  if (!paths.length) { console.error(`Cần ít nhất một file hoặc thư mục sao kê\n${HELP}`); return 2; }
  for (const p of paths) { const d = existsSync(p) && statSync(p).isDirectory() ? p : resolve(p, '..'); if (resolve(out) === resolve(d) || resolve(out).startsWith(resolve(d) + sep)) { console.error('--out không được nằm trong thư mục chứa sao kê'); return 2; } }
  let r;
  try { r = run(paths, o); } catch (e) { if (['USAGE', 'NO_DATA', 'MISSING_COLUMN'].includes(e.code)) { console.error(e.message); return 2; } throw e; }
  const written = writeOutputs(r, out);
  const s = r.summary;
  console.log(`${s.files_read}/${s.files} file đọc được, ${s.accounts} tài khoản, ${s.transactions} giao dịch (bỏ ${s.duplicates_removed} dòng trùng giữa các file). ${s.errors} lỗi, ${s.warnings} cảnh báo.`);
  for (const acc of r._accounts) console.log(`  ${acc.account} ${acc.currency ?? '?'}: đầu ${vnc(acc.opening, acc.currency) || '?'} + vào ${vnc(acc.sum_in, acc.currency)} − ra ${vnc(acc.sum_out, acc.currency)} → cuối ${vnc(acc.closing, acc.currency) || '?'} ${acc.balanced === false ? '(KHÔNG KHỚP)' : ''}`);
  for (const f of r.findings.filter((x) => x.level === 'error')) console.log(`  ${f.message}`);
  console.log(`Sao kê chuẩn (đọc được bằng bank-reconciliation): ${written.map((n) => resolve(out, 'sao-ke-chuan', n)).join(', ')}`);
  console.log(`Kết quả: ${resolve(out, 'sao-ke-chuan.xlsx')}`);
  return 0;
}

if (process.argv[1]?.endsWith('read-statements.mjs')) process.exitCode = main(process.argv.slice(2));
