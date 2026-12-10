#!/usr/bin/env node
// Usage: node trace-documents.mjs [--don-mua f.csv] [--phieu-nhap f.csv] [--hd-mua f.csv] [--chi f.csv]
//        [--don-ban f.csv] [--phieu-xuat f.csv] [--hd-ban f.csv] [--thu f.csv] [--tra <số chứng từ>]... [--sai-so 0] [--out folder]
// Each flag may repeat (several files of one type). Writes truy-vet-chung-tu.xlsx + result.json. Read-only.
// Exit 0 when the trace ran (even with findings), 2 on usage error.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, resolve, basename } from 'node:path';
import { createHash } from 'node:crypto';
import { buildTrace, traceOne, TYPES, FLOW_LABEL } from './trace.mjs';
import { xlsx } from './_lib/xlsx.mjs';
import { str } from './_lib/decimal.mjs';

const LV = { error: 'Lỗi', warning: 'Cảnh báo', info: 'Thông tin' };
const sha = (b) => createHash('sha256').update(b).digest('hex');
const plain = (v) => (v === null || v === undefined ? '' : String(v));

export function run(files, o = {}) {
  const inputs = files.map(({ type, path }) => { const data = readFileSync(path); return { type, name: basename(path), text: data.toString('utf8'), sha256: sha(data) }; });
  const r = buildTrace(inputs, { toleranceVnd: o.toleranceVnd });
  r.sources = inputs.map((i) => ({ type: i.type, file: i.name, sha256: i.sha256 }));
  r.lookups = (o.lookups ?? []).map((q) => { try { return traceOne(r, q, { maxDepth: o.maxDepth, maxNodes: o.maxNodes }); } catch (e) { if (e.code === 'NOT_FOUND') return { query: q, error: e.message }; throw e; } });
  return r;
}

export function sheets(r) {
  const s = r.summary;
  const tong = [
    ['File đã nạp', r.loaded.map((l) => `${TYPES[l.type].label}: ${l.file} (${l.rows} dòng)`).join('; ')],
    ['Chứng từ', s.documents], ['Liên kết', s.edges], ['Tham chiếu tới chứng từ ngoài file', s.external_refs],
    ['Nhóm chứng từ liên thông', s.groups], ['Nhóm đủ và khớp', s.complete_groups],
    ['Lỗi', s.errors], ['Cảnh báo', s.warnings], ['Thông tin', s.infos],
    ...r.rules.filter((x) => !x.ran).map((x) => ['Quy tắc chưa chạy', `${x.id} ${x.title} — thiếu ${x.missing.join(', ')}`]),
    ['Duyệt', 'Danh sách để kế toán xem lại; skill không sửa, không nối, không hạch toán chứng từ nào trong phần mềm'],
  ].map(([a, b]) => ({ 'Mục': a, 'Giá trị': b }));
  const byKey = new Map(r.nodes.map((n) => [n.key, n]));
  const sheetsOut = [
    { name: 'Tong hop', columns: ['Mục', 'Giá trị'], rows: tong },
    { name: 'Chuoi', columns: ['Nhóm', 'Chuỗi', 'Tình trạng', 'Số chứng từ', 'Chuỗi chứng từ'], rows: r.groups.map((g) => ({ 'Nhóm': g.id, 'Chuỗi': FLOW_LABEL[g.flow], 'Tình trạng': g.clean ? 'Đủ và khớp' : 'Cần xem', 'Số chứng từ': g.docs.length, 'Chuỗi chứng từ': g.chain })), numeric: ['Số chứng từ'] },
    { name: 'Lien ket thieu', columns: ['Mức', 'Quy tắc', 'Nhóm', 'Loại', 'Số chứng từ', 'Ngày', 'Đối tượng', 'Số tiền', 'Nội dung', 'Việc cần làm', 'Người xử lý', 'Kết luận', 'Đã xử lý'],
      rows: r.findings.map((f) => ({ 'Mức': LV[f.level], 'Quy tắc': f.rule, 'Nhóm': f.group, 'Loại': TYPES[f.type].label, 'Số chứng từ': f.number, 'Ngày': f.date ?? '', 'Đối tượng': f.party, 'Số tiền': plain(f.amount === null ? null : fmtRaw(f.amount)), 'Nội dung': f.title, 'Việc cần làm': f.action, 'Người xử lý': '', 'Kết luận': '', 'Đã xử lý': '' })),
      numeric: ['Số tiền'], dates: ['Ngày'] },
    { name: 'Lech', columns: ['Mức', 'Mã', 'Nhóm', 'Nội dung', 'Chênh lệch', 'Chứng từ trong nhóm', 'Người xử lý', 'Kết luận', 'Đã xử lý'],
      rows: r.diffs.map((d) => ({ 'Mức': LV[d.level], 'Mã': d.code, 'Nhóm': d.group, 'Nội dung': d.message, 'Chênh lệch': d.diff === undefined ? '' : plain(fmtRaw(d.diff)), 'Chứng từ trong nhóm': d.docs, 'Người xử lý': '', 'Kết luận': '', 'Đã xử lý': '' })),
      numeric: ['Chênh lệch'] },
    { name: 'Chung tu', columns: ['Nhóm', 'Loại', 'Số chứng từ', 'Ngày', 'MST', 'Đối tượng', 'Tiền hàng', 'Số tiền', 'Chứng từ trước', 'Chứng từ sau'],
      rows: r.nodes.filter((n) => n.type).map((n) => ({ 'Nhóm': n.group, 'Loại': n.label, 'Số chứng từ': n.number, 'Ngày': n.date ?? '', 'MST': n.tax, 'Đối tượng': n.party, 'Tiền hàng': plain(n.net), 'Số tiền': plain(n.total),
        'Chứng từ trước': r.edges.filter((e) => e.to === n.key).map((e) => byKey.get(e.from).number).join('; '), 'Chứng từ sau': r.edges.filter((e) => e.from === n.key).map((e) => byKey.get(e.to).number).join('; ') })),
      numeric: ['Tiền hàng', 'Số tiền'], dates: ['Ngày'] },
    { name: 'Lien ket', columns: ['Từ (loại)', 'Từ số', 'Đến (loại)', 'Đến số', 'Vai trò'], rows: r.edges.map((e) => { const a = byKey.get(e.from); const b = byKey.get(e.to); return { 'Từ (loại)': a.label, 'Từ số': a.number, 'Đến (loại)': b.label, 'Đến số': b.number, 'Vai trò': e.role }; }) },
  ];
  if (r.lookups?.length) {
    sheetsOut.push({ name: 'Tra cuu', columns: ['Tra số', 'Khoảng cách', 'Loại', 'Số chứng từ', 'Ngày', 'Số tiền', 'Nhóm', 'Ghi chú'],
      rows: r.lookups.flatMap((l) => (l.error ? [{ 'Tra số': l.query, 'Ghi chú': l.error }] : l.nodes.map((n) => ({ 'Tra số': l.query, 'Khoảng cách': n.distance, 'Loại': n.label, 'Số chứng từ': n.number, 'Ngày': n.date ?? '', 'Số tiền': plain(n.total ?? n.net), 'Nhóm': n.group ?? '', 'Ghi chú': l.truncated ? 'Kết quả bị cắt (độ sâu / số nút tối đa)' : '' })))),
      numeric: ['Khoảng cách', 'Số tiền'], dates: ['Ngày'] });
  }
  sheetsOut.push({ name: 'Loi', columns: ['Mức', 'Mã', 'File', 'Dòng', 'Nội dung'], rows: r.issues.map((i) => ({ 'Mức': LV[i.level], 'Mã': i.code, 'File': i.file ?? '', 'Dòng': i.line ?? '', 'Nội dung': i.message })), numeric: ['Dòng'] });
  return sheetsOut;
}
// BigInt fixed-point → plain decimal string for Excel numeric cells
const fmtRaw = (v) => str(v);

export function toJson(r) {
  return JSON.stringify(r, (k, v) => (typeof v === 'bigint' ? fmtRaw(v) : v), 2);
}

export function writeOutputs(r, outDir) {
  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, 'truy-vet-chung-tu.xlsx'), xlsx(sheets(r)));
  writeFileSync(join(outDir, 'result.json'), toJson(r));
}

const FLAGS = Object.fromEntries(Object.keys(TYPES).map((t) => [`--${t}`, t]));
const HELP = `node trace-documents.mjs ${Object.keys(FLAGS).map((f) => `[${f} file.csv]`).join(' ')} [--tra số-chứng-từ]... [--do-sau 5] [--toi-da 100] [--sai-so 0] [--out thư-mục]`;

function main(argv) {
  const a = [...argv]; let out = 'truy-vet-chung-tu'; const files = []; const o = { lookups: [] };
  while (a.length) {
    const x = a.shift();
    if (FLAGS[x]) { const p = a.shift(); if (!p) { console.error(`${x} cần đường dẫn file`); return 2; } files.push({ type: FLAGS[x], path: p }); }
    else if (x === '--tra') o.lookups.push(a.shift());
    else if (x === '--do-sau') o.maxDepth = a.shift();
    else if (x === '--toi-da') o.maxNodes = a.shift();
    else if (x === '--sai-so') o.toleranceVnd = a.shift();
    else if (x === '--out') out = a.shift();
    else if (x === '-h' || x === '--help') { console.log(HELP); return 0; }
    else { console.error(`Không hiểu tham số "${x}"\n${HELP}`); return 2; }
  }
  if (!files.length) { console.error(`Cần ít nhất một danh sách chứng từ\n${HELP}`); return 2; }
  if (o.toleranceVnd !== undefined && !/^\d+$/.test(o.toleranceVnd)) { console.error('--sai-so cần số đồng không âm, ví dụ 0'); return 2; }
  for (const [k, v] of [['--do-sau', o.maxDepth], ['--toi-da', o.maxNodes]]) if (v !== undefined && !/^\d+$/.test(v)) { console.error(`${k} cần số nguyên dương`); return 2; }
  let r;
  try { r = run(files, o); } catch (e) { if (e.code === 'ENOENT') { console.error(`Không mở được file: ${e.path}`); return 2; } if (e.code) { console.error(e.message); return 2; } throw e; }
  writeOutputs(r, out);
  const s = r.summary;
  console.log(`Truy vết ${s.documents} chứng từ, ${s.edges} liên kết, ${s.groups} nhóm (${s.complete_groups} đủ và khớp): ${s.errors} lỗi, ${s.warnings} cảnh báo, ${s.infos} thông tin.`);
  for (const f of r.findings.filter((x) => x.level === 'error')) console.log(`  ${f.rule} ${f.title}: ${f.detail}`);
  for (const d of r.diffs.filter((x) => x.level === 'error')) console.log(`  ${d.code} ${d.group}: ${d.message}`);
  for (const x of r.rules.filter((y) => !y.ran)) console.log(`  Chưa chạy ${x.id} (${x.title}): thiếu ${x.missing.join(', ')}`);
  for (const l of r.lookups) console.log(l.error ? `  Tra ${l.query}: ${l.error}` : `  Tra ${l.query}: ${l.nodes.length} chứng từ liên quan${l.truncated ? ' (bị cắt)' : ''} — ${l.nodes.map((n) => n.number).join(', ')}`);
  console.log(`Kết quả: ${resolve(out, 'truy-vet-chung-tu.xlsx')} — danh sách để kế toán xem lại, không sửa dữ liệu nào.`);
  return 0;
}

if (process.argv[1]?.endsWith('trace-documents.mjs')) process.exitCode = main(process.argv.slice(2));
