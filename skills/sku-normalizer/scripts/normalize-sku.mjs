#!/usr/bin/env node
// Usage: node normalize-sku.mjs --chuan <danh-muc-chuan.csv> [--kenh <ten>=<file.csv>]... [--da-duyet anh-xa.csv] [--out folder]
// Writes chuan-hoa-sku.xlsx (+ anh-xa.csv to review and feed back with --da-duyet, phat-hien.csv, result.json). Read-only.
// Exit 0 when the run completed, 2 on usage error.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, resolve, basename } from 'node:path';
import { normalize } from './sku.mjs';
import { toCsv } from './_lib/csv.mjs';
import { xlsx } from './_lib/xlsx.mjs';

const SEV = { error: 'Lỗi', warning: 'Cảnh báo', info: 'Thông tin' };
const STATUS = { 'da-duyet': 'đã duyệt', 'can-duyet': 'cần duyệt', 'nhieu-ung-vien': 'nhiều ứng viên — chọn tay', 'chua-khop': 'chưa khớp' };
const METHOD = { 'da-duyet': 'Đã duyệt trước', 'ma-vach': 'Mã vạch', ma: 'Mã giống hệt', 'ma-chuan-hoa': 'Mã sau chuẩn hóa', ten: 'Tên + ĐVT' };
const CONF = { 'da-duyet': 'đã duyệt', 'ma-vach': 'cao', ma: 'cao', 'ma-chuan-hoa': 'trung bình', ten: 'thấp' };
export const MAP_COLS = ['Kênh', 'Mã kênh', 'Tên kênh', 'ĐVT kênh', 'Mã chuẩn', 'Tên chuẩn', 'ĐVT chuẩn', 'Cách khớp', 'Độ tin cậy', 'Trạng thái', 'Ghi chú', 'Gợi ý'];

export function mappingRows(r) {
  return r.mapping.map((m) => {
    const one = m.candidates.length === 1 ? m.candidates[0] : null;
    return {
      'Kênh': m.channel, 'Mã kênh': m.channel_code, 'Tên kênh': m.channel_name, 'ĐVT kênh': m.channel_unit,
      'Mã chuẩn': one?.code ?? '', 'Tên chuẩn': one?.name ?? '', 'ĐVT chuẩn': one?.unit ?? '',
      'Cách khớp': METHOD[m.method] ?? '', 'Độ tin cậy': CONF[m.method] ?? '', 'Trạng thái': STATUS[m.status],
      'Ghi chú': [...(m.candidates.length > 1 ? [`Ứng viên: ${m.candidates.map((c) => c.code).join(', ')}`] : []), ...m.notes].join('; '),
      'Gợi ý': (m.suggestions ?? []).map((s) => `${s.code} (${s.similarity})`).join(', '),
    };
  });
}

export function sheets(r) {
  const s = r.summary;
  const tong = [
    ['Danh mục chuẩn', `${r.catalogs.master.name}: ${r.catalogs.master.items} mặt hàng`],
    ...r.catalogs.channels.map((c) => ['Danh mục kênh', `${c.name}: ${c.items} mặt hàng`]),
    ...Object.entries(s.mapping_status).map(([k, v]) => [`Ánh xạ — ${STATUS[k]}`, v]),
    ...Object.entries(s.mapping_method).map(([k, v]) => [`   khớp bằng ${METHOD[k]}`, v]),
    ['Phát hiện mức Lỗi', s.findings_errors], ['Phát hiện mức Cảnh báo', s.findings_warnings],
    ['Cách duyệt', 'Mở anh-xa.csv, sửa Mã chuẩn nếu cần, ghi "đã duyệt" ở cột Trạng thái, chạy lại với --da-duyet anh-xa.csv'],
  ].map(([a, b]) => ({ 'Mục': a, 'Giá trị': b }));
  const ph = [...r.issues.map((i) => ({ 'Mức': SEV[i.severity], 'Mã': i.code, 'Danh mục': i.source ?? '', 'Khóa': '', 'Dòng': i.line ?? '', 'Nội dung': i.message })),
    ...r.findings.map((f) => ({ 'Mức': SEV[f.severity], 'Mã': f.code, 'Danh mục': f.source, 'Khóa': f.key, 'Dòng': f.refs.join(' | '), 'Nội dung': f.message }))];
  return [
    { name: 'Tong hop', columns: ['Mục', 'Giá trị'], rows: tong },
    { name: 'Anh xa', columns: MAP_COLS, rows: mappingRows(r) },
    { name: 'Phat hien', columns: ['Mức', 'Mã', 'Danh mục', 'Khóa', 'Dòng', 'Nội dung'], rows: ph },
  ];
}

export function writeOutputs(r, outDir) {
  mkdirSync(outDir, { recursive: true });
  const sh = sheets(r);
  writeFileSync(join(outDir, 'chuan-hoa-sku.xlsx'), xlsx(sh));
  writeFileSync(join(outDir, 'anh-xa.csv'), toCsv(sh[1].rows, MAP_COLS));
  writeFileSync(join(outDir, 'phat-hien.csv'), toCsv(sh[2].rows, sh[2].columns));
  writeFileSync(join(outDir, 'result.json'), JSON.stringify(r, null, 2));
}

const HELP = 'node normalize-sku.mjs --chuan <danh-muc-chuan.csv> [--kenh <tên>=<file.csv>]... [--da-duyet anh-xa.csv] [--out thư-mục]';

function main(argv) {
  const a = [...argv]; let master = null; const ch = []; let approved = null; let out = 'ket-qua-chuan-hoa-sku';
  while (a.length) {
    const x = a.shift();
    if (x === '--chuan') master = a.shift();
    else if (x === '--kenh') { const v = a.shift(); const i = v.indexOf('='); ch.push(i > 0 ? { name: v.slice(0, i), file: v.slice(i + 1) } : { name: basename(v).replace(/\.csv$/i, ''), file: v }); }
    else if (x === '--da-duyet') approved = a.shift();
    else if (x === '--out') out = a.shift();
    else if (x === '-h' || x === '--help') { console.log(HELP); return 0; }
    else { console.error(`Không hiểu tham số "${x}"\n${HELP}`); return 2; }
  }
  if (!master) { console.error(`Cần danh mục chuẩn (--chuan)\n${HELP}`); return 2; }
  const r = normalize({ name: basename(master).replace(/\.csv$/i, ''), text: readFileSync(master, 'utf8') }, ch.map((c) => ({ name: c.name, text: readFileSync(c.file, 'utf8') })), approved ? readFileSync(approved, 'utf8') : null);
  writeOutputs(r, out);
  const s = r.summary.mapping_status;
  console.log(`Danh mục chuẩn ${r.catalogs.master.items} mặt hàng; phát hiện: ${r.summary.findings_errors} lỗi, ${r.summary.findings_warnings} cảnh báo.`);
  if (r.mapping.length) console.log(`Ánh xạ ${r.mapping.length} mã kênh: ${s['da-duyet']} đã duyệt, ${s['can-duyet']} cần duyệt, ${s['nhieu-ung-vien']} nhiều ứng viên, ${s['chua-khop']} chưa khớp.`);
  console.log(`Kết quả: ${resolve(out, 'chuan-hoa-sku.xlsx')} — duyệt ánh xạ trong ${resolve(out, 'anh-xa.csv')}`);
  return 0;
}

if (process.argv[1]?.endsWith('normalize-sku.mjs')) process.exitCode = main(process.argv.slice(2));
