#!/usr/bin/env node
// Usage: node sync-invoices.mjs <lô: file .csv|.xml|.zip|thư mục>... --mst <MST công ty> [--so so-hoa-don-mua-vao.csv]
//        [--nhat-ky nhat-ky-dong-bo.csv] [--ngay dd/mm/yyyy] [--out folder]
// Writes a NEW register so-hoa-don-mua-vao.csv + nhat-ky-dong-bo.csv + bao-cao-dong-bo.xlsx + result.json into --out.
// Never overwrites the input register. Exit 0 when the sync ran (even with conflicts), 2 on usage error.
import { readFileSync, writeFileSync, mkdirSync, statSync, readdirSync } from 'node:fs';
import { join, resolve, basename, relative, dirname } from 'node:path';
import { createHash } from 'node:crypto';
import { syncInvoices, STATUS } from './sync.mjs';
import { xlsx } from './_lib/xlsx.mjs';

const SEV = { error: 'Lỗi', warning: 'Cảnh báo', info: 'Thông tin' };
const sha = (b) => createHash('sha256').update(b).digest('hex');
const REGISTER = 'so-hoa-don-mua-vao.csv'; const LOG = 'nhat-ky-dong-bo.csv';

/** Files and folders → [{ name, data }]; a folder contributes its .csv / .xml / .zip / .json files, named folder/file. */
export function loadBatches(paths) {
  const out = [];
  for (const p of paths) {
    if (statSync(p).isDirectory()) {
      const files = readdirSync(p, { recursive: true }).map(String).filter((f) => /\.(csv|xml|zip|json)$/i.test(f)).sort();
      for (const f of files) out.push({ name: relative(dirname(resolve(p)), resolve(p, f)).split('\\').join('/'), data: readFileSync(join(p, f)) });
    } else out.push({ name: basename(p), data: readFileSync(p) });
  }
  return out;
}

export function run(paths, { registerFile = null, logFile = null, ownTax = null, runDate = null } = {}) {
  const batches = loadBatches(paths);
  const r = syncInvoices({ register: registerFile ? readFileSync(registerFile, 'utf8') : null, batches, log: logFile ? readFileSync(logFile, 'utf8') : null },
    { ownTax, runDate, shas: Object.fromEntries(batches.map((b) => [b.name, sha(b.data)])) });
  r.sources = { register: registerFile ? { file: basename(registerFile), sha256: sha(readFileSync(registerFile)) } : null, batches: batches.map((b) => ({ file: b.name, sha256: sha(b.data) })) };
  return r;
}

const dmy = (iso) => (iso ? iso.split('-').reverse().join('/') : '');
export function sheets(r) {
  const s = r.summary;
  const tong = [
    ['Ngày đồng bộ', dmy(r.run_date)], ['MST công ty', r.own_tax ?? 'chưa nhập'],
    ['Sổ trước / sau (dòng)', `${s.register_before} / ${s.register_after}`], ['Dòng trong lô / hóa đơn khác nhau', `${s.batch_rows} / ${s.batch_invoices}`],
    ['Thêm mới', s.added], ['Đổi trạng thái', s.changed], ['Xung đột (giữ sổ, cần người quyết)', s.conflicts], ['Bỏ qua', s.skipped], ['Không đổi', s.unchanged],
    ['Chưa hạch toán', s.unbooked], ['Đã hạch toán nhưng hóa đơn bị thay thế / hủy', s.needs_fix],
    ...r.assumptions.map((a) => ['Giả định', a]),
    ['Duyệt', 'Sổ mới nằm trong thư mục kết quả; người dùng xem rồi tự thay sổ cũ. Skill không hạch toán, không sửa sổ gốc'],
  ].map(([a, b]) => ({ 'Mục': a, 'Giá trị': b }));
  return [
    { name: 'Tong hop', columns: ['Mục', 'Giá trị'], rows: tong },
    { name: 'Them moi', columns: ['Hóa đơn', 'Người bán', 'Ngày lập', 'Tổng tiền', 'Trạng thái', 'HĐ liên quan', 'Nguồn'], rows: r.added.map((a) => ({ 'Hóa đơn': a.invoice, 'Người bán': a.seller_name, 'Ngày lập': a.date, 'Tổng tiền': a.total, 'Trạng thái': STATUS[a.status], 'HĐ liên quan': a.related ?? '', 'Nguồn': a.sources.join('; ') })), numeric: ['Tổng tiền'], dates: ['Ngày lập'] },
    { name: 'Doi trang thai', columns: ['Mức', 'Hóa đơn', 'Từ', 'Sang', 'Số chứng từ', 'Nội dung'], rows: r.changed.map((c) => ({ 'Mức': SEV[c.severity ?? 'info'], 'Hóa đơn': c.invoice, 'Từ': STATUS[c.from] ?? c.from, 'Sang': STATUS[c.to] ?? c.to, 'Số chứng từ': c.voucher ?? '', 'Nội dung': c.message })) },
    { name: 'Xung dot', columns: ['Mã', 'Hóa đơn', 'Trong sổ', 'Trong lô', 'Nội dung', 'Người xử lý', 'Đã xử lý'], rows: r.conflicts.map((c) => ({ 'Mã': c.code, 'Hóa đơn': c.invoice, 'Trong sổ': c.register ?? '', 'Trong lô': c.incoming ?? '', 'Nội dung': c.message, 'Người xử lý': '', 'Đã xử lý': '' })) },
    { name: 'Bo qua', columns: ['Mức', 'Mã', 'Hóa đơn', 'Nguồn', 'Nội dung'], rows: r.skipped.map((x) => ({ 'Mức': SEV[x.severity], 'Mã': x.code, 'Hóa đơn': x.invoice, 'Nguồn': x.source, 'Nội dung': x.message })) },
    { name: 'Chua hach toan', columns: ['Hóa đơn', 'Người bán', 'Ngày lập', 'Số ngày', 'Tổng tiền', 'Trạng thái'], rows: r.unbooked.map((u) => ({ 'Hóa đơn': u.invoice, 'Người bán': u.seller_name, 'Ngày lập': u.date, 'Số ngày': u.age_days, 'Tổng tiền': u.total, 'Trạng thái': STATUS[u.status] })), numeric: ['Số ngày', 'Tổng tiền'], dates: ['Ngày lập'] },
    { name: 'Can dieu chinh so', columns: ['Hóa đơn', 'Người bán', 'Trạng thái', 'Số chứng từ', 'Tổng tiền'], rows: r.needs_fix.map((n) => ({ 'Hóa đơn': n.invoice, 'Người bán': n.seller_name, 'Trạng thái': STATUS[n.status], 'Số chứng từ': n.voucher, 'Tổng tiền': n.total })), numeric: ['Tổng tiền'] },
    { name: 'Loi', columns: ['Mức', 'Mã', 'Nội dung'], rows: [...r.issues.map((i) => ({ 'Mức': SEV[i.severity], 'Mã': i.code, 'Nội dung': i.message })), ...r.related.map((x) => ({ 'Mức': SEV.warning, 'Mã': x.code, 'Nội dung': x.message }))] },
  ];
}

export function writeOutputs(r, outDir) {
  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, REGISTER), r.register.csv);
  writeFileSync(join(outDir, LOG), r.log.csv);
  writeFileSync(join(outDir, 'bao-cao-dong-bo.xlsx'), xlsx(sheets(r)));
  const { register, log, ...rest } = r;
  writeFileSync(join(outDir, 'result.json'), JSON.stringify({ ...rest, register: { columns: register.columns, rows: register.rows.length }, log: { rows: log.rows.length } }, null, 2));
}

const HELP = 'node sync-invoices.mjs <file|thư-mục>... --mst <MST công ty> [--so so-hoa-don-mua-vao.csv] [--nhat-ky nhat-ky-dong-bo.csv] [--ngay dd/mm/yyyy] [--out thư-mục]';
const todayVn = () => { const d = new Date(); return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`; };

function main(argv) {
  const a = [...argv]; let out = 'ket-qua-dong-bo'; const paths = []; const o = { runDate: todayVn() };
  while (a.length) {
    const x = a.shift();
    if (x === '--so') o.registerFile = a.shift();
    else if (x === '--nhat-ky') o.logFile = a.shift();
    else if (x === '--mst') o.ownTax = a.shift();
    else if (x === '--ngay') o.runDate = a.shift();
    else if (x === '--out') out = a.shift();
    else if (x === '-h' || x === '--help') { console.log(HELP); return 0; }
    else if (x.startsWith('--')) { console.error(`Không hiểu tham số "${x}"\n${HELP}`); return 2; }
    else paths.push(x);
  }
  if (!paths.length) { console.error(`Cần ít nhất một file / thư mục lô hóa đơn\n${HELP}`); return 2; }
  // the input register / log are never overwritten: the new ones go to --out, the user swaps them after review
  for (const [f, name] of [[o.registerFile, REGISTER], [o.logFile, LOG]]) {
    if (f && resolve(f).toLowerCase() === resolve(out, name).toLowerCase()) { console.error(`--out trùng thư mục của ${f}: chọn thư mục kết quả khác — skill không ghi đè sổ gốc`); return 2; }
  }
  let r;
  try { r = run(paths, o); } catch (e) { if (e.code === 'ENOENT') { console.error(`Không mở được file: ${e.path}`); return 2; } if (e.code) { console.error(e.message); return 2; } throw e; }
  writeOutputs(r, out);
  const s = r.summary;
  console.log(`Đồng bộ ${dmy(r.run_date)}: sổ ${s.register_before} → ${s.register_after} dòng; thêm ${s.added}, đổi trạng thái ${s.changed}, xung đột ${s.conflicts}, bỏ qua ${s.skipped}, không đổi ${s.unchanged}.`);
  for (const c of r.changed.filter((x) => x.severity !== 'info')) console.log(`  ${SEV[c.severity]}: ${c.message}`);
  for (const c of r.conflicts) console.log(`  Xung đột: ${c.message}`);
  for (const i of r.issues.filter((x) => x.code === 'BATCH_ALREADY_SYNCED')) console.log(`  ${i.message}`);
  console.log(`Chưa hạch toán: ${s.unbooked} hóa đơn. Sổ mới: ${resolve(out, REGISTER)} (xem rồi thay sổ cũ)`);
  return 0;
}

if (process.argv[1]?.endsWith('sync-invoices.mjs')) process.exitCode = main(process.argv.slice(2));
