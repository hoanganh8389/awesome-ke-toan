#!/usr/bin/env node
// Usage: node excel-to-erp.mjs <file.xlsx | thư-mục-csv> [--out thư-mục]
// Writes excel-sang-ung-dung.xlsx, routing-plan.json (draft for excel-to-anything), cau-hoi.md and result.json.
// Read-only: the workbook is never changed, recalculated or sent anywhere. Exit 0 when the analysis ran, 2 on usage error.
import { readFileSync, writeFileSync, mkdirSync, existsSync, statSync, readdirSync } from 'node:fs';
import { join, resolve, basename, extname, sep } from 'node:path';
import { createHash } from 'node:crypto';
import { buildModel, tablesFromWorkbook, tablesFromCsv } from './model.mjs';
import { readXlsx } from './_lib/xlsx-read.mjs';
import { parseCsv } from './_lib/csv.mjs';
import { xlsx } from './_lib/xlsx.mjs';

const LV = { error: 'Lỗi', warning: 'Cảnh báo', info: 'Thông tin' };
const KIND = { ma: 'mã', 'ma-vach': 'mã vạch', mst: 'MST', 'dien-thoai': 'điện thoại', email: 'email', ngay: 'ngày', tien: 'tiền', 'so-luong': 'số lượng', so: 'số', chu: 'chữ' };
const sha = (b) => createHash('sha256').update(b).digest('hex');
const usage = (m) => Object.assign(new Error(m), { code: 'USAGE' });
export const MAX_CSV_FILES = 200;

export function run(input) {
  if (!existsSync(input)) throw usage(`Không thấy ${input}`);
  if (statSync(input).isDirectory()) {
    const names = readdirSync(input).filter((n) => /\.csv$/i.test(n)).sort();
    if (!names.length) throw usage(`${input}: không có file .csv nào`);
    if (names.length > MAX_CSV_FILES) throw usage(`${input}: hơn ${MAX_CSV_FILES} file .csv`);
    const files = names.map((n) => { const b = readFileSync(join(input, n)); return { name: basename(n, extname(n)), file: n, sha256: sha(b), rows: parseCsv(b.toString('utf8').replace(/^﻿/, '')) }; });
    const r = buildModel(tablesFromCsv(files), { source: { name: basename(resolve(input)), kind: 'csv', files: files.map((f) => ({ file: f.file, sha256: f.sha256 })) } });
    return r;
  }
  const ext = extname(input).toLowerCase();
  if (ext === '.xls' || ext === '.xlsb') throw usage(`${basename(input)}: định dạng ${ext} chưa đọc được — mở bằng Excel, lưu lại dạng .xlsx`);
  if (ext === '.xlsm') throw usage(`${basename(input)}: file có macro (.xlsm) — lưu bản sao dạng .xlsx (macro sẽ không chạy) rồi đưa bản đó`);
  const b = readFileSync(input);
  const wb = readXlsx(b);
  return buildModel(tablesFromWorkbook(wb), { source: { name: basename(input), kind: 'xlsx', sha256: sha(b), bytes: b.length }, features: wb.features });
}

export function questionsMd(r) {
  const out = [`# Câu hỏi cần người dùng trả lời — ${r.source.name}`, '', '> Dự thảo do skill excel-to-erp lập. Trả lời từng câu (người trả lời, ngày) trước khi duyệt `routing-plan.json` và chạy excel-to-anything. Skill không tự điền câu trả lời.', ''];
  for (const [lv, title] of [['cao', 'Mức cao — ảnh hưởng tiền, mã, giá vốn, thuế'], ['vua', 'Mức vừa — cấu trúc ứng dụng']]) {
    const qs = r.questions.filter((q) => q.level === lv);
    if (!qs.length) continue;
    out.push(`## ${title}`, '');
    for (const q of qs) out.push(`- **${q.id}** (${q.about}) ${q.text}`, '  - Trả lời: …', '  - Người trả lời, ngày: …', '');
  }
  const errs = r.findings.filter((f) => f.level === 'error');
  if (errs.length) { out.push('## Lỗi cần sửa trong file trước khi chuyển', ''); for (const f of errs) out.push(`- ${f.message} — ${f.action}`); out.push(''); }
  out.push('## Bước sau', '', '```', r.next.replace(/^.*?: /, ''), '```', '');
  return out.join('\n');
}

export function sheets(r) {
  const s = r.summary;
  const tong = [
    ['File', r.source.name], ['Tình trạng', s.ready_for_e2a ? 'Không còn lỗi — trả lời câu hỏi, duyệt routing-plan.json rồi chạy excel-to-anything' : 'Còn lỗi — sửa file trước (sheet Van de)'],
    ['Sheet / bảng / không phải bảng', `${s.sheets} / ${s.tables} / ${s.not_tables}`], ['Dòng dữ liệu', s.rows], ['Liên kết giữa bảng / cột tính bằng công thức', `${s.references} / ${s.computed_columns}`],
    ['Ứng dụng dự thảo / bảng chưa xếp', `${s.apps} / ${s.unrouted}`], ['Câu hỏi (mức cao)', `${s.questions} (${s.questions_high})`], ['Lỗi / cảnh báo / thông tin', `${s.errors} / ${s.warnings} / ${s.infos}`],
    ['Bước sau', r.next], ['Lưu ý', r.note],
  ].map(([a, b]) => ({ 'Mục': a, 'Giá trị': b }));
  return [
    { name: 'Tong hop', columns: ['Mục', 'Giá trị'], rows: tong },
    { name: 'Bang', columns: ['Bảng', 'Loại', 'Ứng dụng', 'Số dòng', 'Dòng tiêu đề', 'Chứng từ nhiều dòng', 'Bảng tính ra', 'Ẩn', 'Kiểm khi chuyển (tổng)'],
      rows: r.model.map((t) => ({ 'Bảng': t.name, 'Loại': t.role_label, 'Ứng dụng': t.app ?? '(chưa xếp)', 'Số dòng': t.rows, 'Dòng tiêu đề': t.header_line, 'Chứng từ nhiều dòng': t.document_lines ? 'có' : '', 'Bảng tính ra': t.derived ? 'có' : '', 'Ẩn': t.hidden ? 'có' : '', 'Kiểm khi chuyển (tổng)': t.totals.map((x) => `${x.column} = ${x.sum ?? '(có ô không đọc được)'}`).join('; ') })), numeric: ['Số dòng', 'Dòng tiêu đề'] },
    { name: 'Cot', columns: ['Bảng', 'Cột', 'Vị trí', 'Kiểu', 'Có giá trị', 'Khác nhau', 'Khóa', 'Trỏ tới', 'Công thức (theo tên cột)'],
      rows: r.model.flatMap((t) => t.columns.map((c) => ({ 'Bảng': t.name, 'Cột': c.name, 'Vị trí': c.col, 'Kiểu': KIND[c.kind] ?? c.kind, 'Có giá trị': c.filled, 'Khác nhau': c.distinct, 'Khóa': c.key ? 'có' : '', 'Trỏ tới': (c.refers_to ?? []).join(' / '), 'Công thức (theo tên cột)': c.rule ?? '' }))), numeric: ['Có giá trị', 'Khác nhau'] },
    { name: 'Ung dung', columns: ['Ứng dụng', 'Kit', 'Bảng sở hữu', 'Phát sự kiện', 'Nhận sự kiện'],
      rows: r.routing_plan.apps.map((a) => ({ 'Ứng dụng': a.name, 'Kit': a.kit, 'Bảng sở hữu': a.tables.join(', '), 'Phát sự kiện': (a.publishes ?? []).map((p) => p.event).join(', '), 'Nhận sự kiện': (a.consumes ?? []).map((c) => `${c.event} (từ ${c.from})`).join(', ') })) },
    { name: 'Van de', columns: ['Mức', 'Mã', 'Vị trí', 'Nội dung', 'Việc cần làm', 'Người xử lý', 'Đã xử lý'], rows: r.findings.map((f) => ({ 'Mức': LV[f.level], 'Mã': f.code, 'Vị trí': f.ref, 'Nội dung': f.message, 'Việc cần làm': f.action, 'Người xử lý': '', 'Đã xử lý': '' })) },
    { name: 'Cau hoi', columns: ['Mã', 'Mức', 'Về', 'Câu hỏi', 'Trả lời', 'Người trả lời', 'Ngày'], rows: r.questions.map((q) => ({ 'Mã': q.id, 'Mức': q.level === 'cao' ? 'Cao' : 'Vừa', 'Về': q.about, 'Câu hỏi': q.text, 'Trả lời': '', 'Người trả lời': '', 'Ngày': '' })) },
  ];
}

export function writeOutputs(r, outDir) {
  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, 'excel-sang-ung-dung.xlsx'), xlsx(sheets(r)));
  writeFileSync(join(outDir, 'routing-plan.json'), JSON.stringify(r.routing_plan, null, 2) + '\n');
  writeFileSync(join(outDir, 'cau-hoi.md'), questionsMd(r));
  writeFileSync(join(outDir, 'result.json'), JSON.stringify(r, null, 2));
}

const HELP = 'node excel-to-erp.mjs <file.xlsx | thư-mục-csv> [--out thư-mục]';

function main(argv) {
  const a = [...argv]; let out = 'excel-sang-ung-dung'; let input = null;
  while (a.length) {
    const x = a.shift();
    if (x === '--out') out = a.shift();
    else if (x === '-h' || x === '--help') { console.log(HELP); return 0; }
    else if (x.startsWith('--')) { console.error(`Không hiểu tham số "${x}"\n${HELP}`); return 2; }
    else input = x;
  }
  if (!input || !out) { console.error(`Cần file .xlsx hoặc thư mục CSV\n${HELP}`); return 2; }
  if (existsSync(input) && statSync(input).isDirectory() && (resolve(out) === resolve(input) || resolve(out).startsWith(resolve(input) + sep))) { console.error('--out không được nằm trong thư mục CSV đầu vào'); return 2; }
  let r;
  try { r = run(input); } catch (e) { if (['USAGE', 'NOT_XLSX', 'TOO_BIG', 'NO_DATA', 'NO_TABLE'].includes(e.code)) { console.error(e.message); return 2; } throw e; }
  writeOutputs(r, out);
  const s = r.summary;
  console.log(`${r.source.name}: ${s.tables} bảng, ${s.rows} dòng, ${s.references} liên kết, ${s.computed_columns} cột công thức → ${s.apps} ứng dụng dự thảo${s.unrouted ? `, ${s.unrouted} bảng chưa xếp` : ''}.`);
  console.log(`  ${s.errors} lỗi, ${s.warnings} cảnh báo; ${s.questions} câu hỏi (${s.questions_high} mức cao) cần người dùng trả lời.`);
  for (const f of r.findings.filter((x) => x.level === 'error')) console.log(`  ${f.message}`);
  console.log(`Kết quả: ${resolve(out)} — dự thảo, chưa dựng ứng dụng, chưa chuyển dữ liệu.`);
  return 0;
}

if (process.argv[1]?.endsWith('excel-to-erp.mjs')) process.exitCode = main(process.argv.slice(2));
