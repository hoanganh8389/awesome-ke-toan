#!/usr/bin/env node
// Usage: node retail-setup.mjs <thư-mục-thiết-lập> [--hien-tai <thư-mục bảng giá đang dùng>] [--bang-gia-chung MÃ]
//        [--so-du-kho <số dư tài khoản kho>] [--out thư-mục]
// Reads cua-hang.csv, hang-hoa.csv, don-vi-quy-doi.csv, bang-gia.csv, ton-dau.csv, thanh-toan.csv, ly-do-thu-chi.csv,
// so-chung-tu.csv from the folder. Writes kiem-tra-thiet-lap.xlsx + result.json, and ban-du-thao/*.json only when no
// error remains. Never calls any software. Exit 0 when the check ran (even with errors), 2 on usage error.
import { readFileSync, writeFileSync, mkdirSync, existsSync, rmSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { checkSetup, AREAS } from './setup.mjs';
import { xlsx } from './_lib/xlsx.mjs';

const LV = { error: 'Lỗi', warning: 'Cảnh báo', info: 'Thông tin' };
const ST = { 'thieu-bat-buoc': 'Thiếu (bắt buộc)', 'chua-thiet-lap': 'Chưa thiết lập', 'co-loi': 'Có lỗi', 'can-xem': 'Cần xem', dat: 'Đạt' };
const KIND = { moi: 'Giá mới', 'doi-gia': 'Đổi giá', 'khong-co-trong-ban-moi': 'Không có trong bản mới (giữ nguyên)' };
export const DRAFT_DIR = 'ban-du-thao';
const sha = (b) => createHash('sha256').update(b).digest('hex');
const vnd = (s) => (s === null || s === undefined ? s : String(s).replace(/^(-?\d+)/, (m) => m.replace(/\B(?=(\d{3})+(?!\d))/g, '.')));

export function run(dir, o = {}) {
  if (!existsSync(dir)) throw Object.assign(new Error(`Không thấy thư mục ${dir}`), { code: 'USAGE' });
  const files = {}; const sources = [];
  for (const a of AREAS) { const p = join(dir, a.file); if (existsSync(p)) { const b = readFileSync(p); files[a.id] = b.toString('utf8'); sources.push({ area: a.id, file: a.file, sha256: sha(b) }); } }
  if (o.current) {
    const p = join(o.current, 'bang-gia.csv');
    if (!existsSync(p)) throw Object.assign(new Error(`--hien-tai: không thấy ${p}`), { code: 'USAGE' });
    const b = readFileSync(p); files.current = { 'bang-gia': b.toString('utf8') }; sources.push({ area: 'bang-gia-hien-tai', file: 'hien-tai/bang-gia.csv', sha256: sha(b) });
  }
  const r = checkSetup(files, { companyList: o.companyList, stockLedgerBalance: o.stockLedger });
  r.sources = sources;
  return r;
}

export function sheets(r) {
  const s = r.summary;
  const tong = [
    ['Tình trạng', r.status === 'du-thao-cho-duyet' ? 'Đã có bản dự thảo — chờ người có quyền duyệt' : `Chưa đủ điều kiện: còn ${s.errors} lỗi, chưa ghi bản dự thảo`],
    ['Chi nhánh / kho', `${s.branches} / ${s.warehouses}`], ['Mặt hàng (đang bán)', `${s.items} (${s.active_items})`], ['Bảng giá / ô giá', `${s.price_lists} / ${s.prices}`],
    ['Giá trị tồn đầu', vnd(s.stock_value)], ['Dòng tồn chưa có giá vốn', s.stock_lines_without_cost], ['Số dư tài khoản kho bạn nhập', vnd(s.stock_ledger_balance) ?? 'không nhập'],
    ['Hình thức thanh toán / lý do thu chi / loại chứng từ đánh số', `${s.payment_methods} / ${s.reasons} / ${s.numbering}`],
    ['So với bảng giá đang dùng', r.price_changes.length ? `${s.price_changes} đổi giá, ${s.new_prices} giá mới` : 'không đưa bảng giá đang dùng'],
    ['Lỗi / cảnh báo / thông tin', `${s.errors} / ${s.warnings} / ${s.infos}`],
    ['Duyệt', r.approval.note],
  ].map(([a, b]) => ({ 'Mục': a, 'Giá trị': b }));
  const out = [
    { name: 'Tong hop', columns: ['Mục', 'Giá trị'], rows: tong },
    { name: 'Danh muc kiem tra', columns: ['Hạng mục', 'File', 'Bắt buộc', 'Tình trạng', 'Lỗi', 'Cảnh báo'], rows: r.checklist.map((c) => ({ 'Hạng mục': c.title, 'File': c.file, 'Bắt buộc': c.required ? 'có' : 'không', 'Tình trạng': ST[c.status], 'Lỗi': c.errors, 'Cảnh báo': c.warnings })), numeric: ['Lỗi', 'Cảnh báo'] },
    { name: 'Can sua', columns: ['Mức', 'Hạng mục', 'Mã', 'Đối tượng', 'Nội dung', 'Việc cần làm', 'Người sửa', 'Đã sửa'], rows: r.findings.map((f) => ({ 'Mức': LV[f.level], 'Hạng mục': f.area, 'Mã': f.code, 'Đối tượng': f.key, 'Nội dung': f.message, 'Việc cần làm': f.action, 'Người sửa': '', 'Đã sửa': '' })) },
    { name: 'Ton dau', columns: ['Kho', 'Mã hàng', 'Tên hàng', 'ĐVT', 'Số lượng', 'Quy ra ĐVT cơ bản', 'ĐVT cơ bản', 'Đơn giá vốn', 'Giá trị'],
      rows: [...r.stock.map((x) => ({ 'Kho': x.wh, 'Mã hàng': x.sku, 'Tên hàng': x.name, 'ĐVT': x.unit, 'Số lượng': x.qty, 'Quy ra ĐVT cơ bản': x.baseQty, 'ĐVT cơ bản': x.baseUnit, 'Đơn giá vốn': x.cost ?? '', 'Giá trị': x.value ?? '' })),
        ...r.stock_by_warehouse.map((w) => ({ 'Kho': w.wh, 'Tên hàng': `Cộng kho ${w.wh}${w.lines_without_cost ? ` (chưa tính ${w.lines_without_cost} dòng không có giá vốn)` : ''}`, 'Giá trị': w.value }))],
      numeric: ['Số lượng', 'Quy ra ĐVT cơ bản', 'Đơn giá vốn', 'Giá trị'] },
    { name: 'Thay doi gia', columns: ['Loại', 'Bảng giá', 'Mã hàng', 'ĐVT', 'Giá đang dùng', 'Giá mới', 'Chênh lệch', '% thay đổi', 'Người duyệt'],
      rows: r.price_changes.map((c) => ({ 'Loại': KIND[c.kind], 'Bảng giá': c.list, 'Mã hàng': c.sku, 'ĐVT': c.unit, 'Giá đang dùng': c.old ?? '', 'Giá mới': c.new ?? '', 'Chênh lệch': c.diff ?? '', '% thay đổi': c.pct ?? '', 'Người duyệt': '' })),
      numeric: ['Giá đang dùng', 'Giá mới', 'Chênh lệch', '% thay đổi'] },
    { name: 'Duyet', columns: ['Phần dự thảo', 'File', 'Số dòng', 'Nạp vào', 'Người duyệt', 'Ngày duyệt', 'Ghi chú'],
      rows: r.draft ? Object.entries(r.draft).map(([k, v]) => ({ 'Phần dự thảo': k, 'File': `${DRAFT_DIR}/${k}.json`, 'Số dòng': Array.isArray(v.body) ? v.body.length : Object.values(v.body).reduce((a, x) => a + x.length, 0), 'Nạp vào': v.target, 'Người duyệt': '', 'Ngày duyệt': '', 'Ghi chú': '' }))
        : [{ 'Phần dự thảo': 'Chưa có', 'Ghi chú': `Sửa ${r.summary.errors} lỗi ở sheet Can sua rồi chạy lại` }], numeric: ['Số dòng'] },
  ];
  return out;
}

export function writeOutputs(r, outDir) {
  mkdirSync(outDir, { recursive: true });
  const draftDir = join(outDir, DRAFT_DIR);
  let removed = 0;
  if (existsSync(draftDir)) for (const f of readdirSync(draftDir)) if (/\.json$/.test(f) && (f === 'README.json' || /^(catalog-import|payment-methods|chi-nhanh-kho|ly-do-thu-chi|so-chung-tu|ton-dau)\.json$/.test(f))) { rmSync(join(draftDir, f)); removed++; }
  if (r.draft) {
    mkdirSync(draftDir, { recursive: true });
    r.approval.files = [];
    for (const [k, v] of Object.entries(r.draft)) { const b = Buffer.from(JSON.stringify(v, null, 2) + '\n'); writeFileSync(join(draftDir, `${k}.json`), b); r.approval.files.push({ file: `${DRAFT_DIR}/${k}.json`, sha256: sha(b) }); }
    writeFileSync(join(draftDir, 'README.json'), JSON.stringify({ status: 'du-thao-cho-duyet', approval: r.approval }, null, 2) + '\n');
  }
  writeFileSync(join(outDir, 'kiem-tra-thiet-lap.xlsx'), xlsx(sheets(r)));
  writeFileSync(join(outDir, 'result.json'), JSON.stringify(r, null, 2));
  return { removedOldDraft: removed > 0 && !r.draft };
}

const HELP = 'node retail-setup.mjs <thư-mục-thiết-lập> [--hien-tai thư-mục] [--bang-gia-chung MÃ] [--so-du-kho số-tiền] [--out thư-mục]';

function main(argv) {
  const a = [...argv]; let out = 'thiet-lap-cua-hang'; let dir = null; const o = {};
  while (a.length) {
    const x = a.shift();
    if (x === '--hien-tai') o.current = a.shift();
    else if (x === '--bang-gia-chung') o.companyList = a.shift();
    else if (x === '--so-du-kho') o.stockLedger = a.shift();
    else if (x === '--out') out = a.shift();
    else if (x === '-h' || x === '--help') { console.log(HELP); return 0; }
    else if (x.startsWith('--')) { console.error(`Không hiểu tham số "${x}"\n${HELP}`); return 2; }
    else dir = x;
  }
  if (!dir) { console.error(`Cần thư mục chứa các file thiết lập\n${HELP}`); return 2; }
  if (resolve(out) === resolve(dir)) { console.error('--out phải khác thư mục đầu vào'); return 2; }
  let r;
  try { r = run(dir, o); } catch (e) { if (e.code) { console.error(e.message); return 2; } throw e; }
  const w = writeOutputs(r, out);
  const s = r.summary;
  console.log(`Kiểm tra thiết lập: ${s.branches} chi nhánh, ${s.items} mặt hàng, ${s.prices} ô giá, tồn đầu ${vnd(s.stock_value)}; ${s.errors} lỗi, ${s.warnings} cảnh báo, ${s.infos} thông tin.`);
  for (const c of r.checklist.filter((x) => x.status !== 'dat')) console.log(`  ${c.title}: ${ST[c.status]}${c.errors ? ` (${c.errors} lỗi)` : ''}`);
  if (r.draft) console.log(`Bản dự thảo: ${resolve(out, DRAFT_DIR)} — CHỜ DUYỆT. Skill không nạp vào phần mềm nào.`);
  else console.log(`Chưa ghi bản dự thảo: còn ${s.errors} lỗi (sheet Can sua).${w.removedOldDraft ? ' Đã xóa bản dự thảo cũ trong thư mục kết quả để tránh nạp nhầm.' : ''}`);
  console.log(`Kết quả: ${resolve(out, 'kiem-tra-thiet-lap.xlsx')}`);
  return 0;
}

if (process.argv[1]?.endsWith('retail-setup.mjs')) process.exitCode = main(process.argv.slice(2));
