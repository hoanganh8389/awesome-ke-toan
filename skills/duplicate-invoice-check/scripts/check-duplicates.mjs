#!/usr/bin/env node
// Usage: node check-duplicates.mjs --a <file|folder|.zip>... [--b <file|folder|.zip>...] [--ten-a "Cổng thuế"] [--ten-b "Sổ mua hàng"] [--out folder]
// A list can be CSV (exported from the tax portal, the invoicing software or the accounting software) or e-invoice XML / ZIP.
// Writes kiem-tra-trung.xlsx (+ phat-hien.csv, doi-chieu.csv, result.json). Read-only. Exit 0 when the run completed, 2 on usage error.
import { readFileSync, writeFileSync, statSync, readdirSync, mkdirSync } from 'node:fs';
import { join, basename, resolve, relative } from 'node:path';
import { check } from './dupcheck.mjs';
import { toCsv } from './_lib/csv.mjs';
import { xlsx } from './_lib/xlsx.mjs';

export function loadItems(paths) {
  const items = [];
  const walk = (dir, base) => { for (const f of readdirSync(dir).sort()) { const p = join(dir, f); if (statSync(p).isDirectory()) walk(p, base); else items.push({ name: relative(base, p).replace(/\\/g, '/'), data: readFileSync(p) }); } };
  for (const p of paths) { if (statSync(p).isDirectory()) walk(p, p); else items.push({ name: basename(p), data: readFileSync(p) }); }
  return items;
}

const SEV = { error: 'Lỗi', warning: 'Cảnh báo', info: 'Thông tin' };
const STATUS = { khop: 'Khớp', 'lech-tien': 'Lệch tiền', 'huy-van-ghi': 'Đã hủy / bị thay thế ở A nhưng có ở B', 'chi-co-o-a': 'Chỉ có ở A', 'chi-co-o-b': 'Chỉ có ở B' };

export function sheets(r) {
  const A = r.lists.a.name; const B = r.lists.b?.name;
  const tong = [
    [`Danh sách A`, `${A}: ${r.lists.a.rows} dòng, ${r.lists.a.duplicate_copies} bản trùng`],
    ...(B ? [[`Danh sách B`, `${B}: ${r.lists.b.rows} dòng, ${r.lists.b.duplicate_copies} bản trùng`]] : []),
    ['Nhóm trùng chắc chắn', r.summary.duplicate_groups], ['Nghi trùng', r.summary.suspected], ['Lỗi cần xử lý', r.summary.errors],
    ...(r.reconciliation ? [
      ...Object.entries(r.reconciliation.status_count).map(([k, v]) => [`— ${STATUS[k]}`, v]),
      [`Tổng tiền A (${A}, không tính bản trùng)`, r.reconciliation.total_a], [`Tổng tiền B (${B}, không tính bản trùng)`, r.reconciliation.total_b],
      ['Chênh lệch A − B', r.reconciliation.difference], ['   do hóa đơn chỉ có ở A', r.reconciliation.only_in_a], ['   do hóa đơn chỉ có ở B (trừ)', r.reconciliation.only_in_b],
      ['   do lệch tiền ở hóa đơn có cả hai bên', r.reconciliation.amount_differences_in_matched], ['Chưa giải thích được', r.reconciliation.unexplained],
    ] : []),
    ...r.assumptions.map((a) => ['Ghi chú', a]),
  ].map(([a, b]) => ({ 'Mục': a, 'Giá trị': b }));
  const ph = [...r.issues.map((i) => ({ 'Mức': SEV[i.severity], 'Mã': i.code, 'Danh sách': '', 'Hóa đơn / khóa': '', 'Dòng': i.file ?? '', 'Nội dung': i.message })),
    ...r.findings.map((f) => ({ 'Mức': SEV[f.severity], 'Mã': f.code, 'Danh sách': f.side === 'a' ? A : f.side === 'b' ? B : `${A} ↔ ${B}`, 'Hóa đơn / khóa': f.key, 'Dòng': f.refs.join(' | '), 'Nội dung': f.message }))];
  const cols = ['Trạng thái', 'MST người bán', 'Mẫu số', 'Ký hiệu', 'Số', 'Ngày', `Tiền (${A})`, ...(B ? [`Tiền (${B})`] : []), `Dòng ${A}`, ...(B ? [`Dòng ${B}`, 'Gợi ý gần khớp'] : [])];
  const pairs = (r.pairs ?? r.rows_a.filter((x) => !x.copy_of).map((x) => ({ status: null, a: x, b: null }))).map((p) => {
    const x = p.a ?? p.b;
    return { 'Trạng thái': p.status ? STATUS[p.status] : '', 'MST người bán': x.seller_tax, 'Mẫu số': x.form, 'Ký hiệu': x.series, 'Số': x.number, 'Ngày': x.date, [`Tiền (${A})`]: p.a?.total, ...(B ? { [`Tiền (${B})`]: p.b?.total } : {}), [`Dòng ${A}`]: p.a?.ref, ...(B ? { [`Dòng ${B}`]: p.b?.ref, 'Gợi ý gần khớp': (p.suggestion ?? []).join(', ') } : {}) };
  });
  return [
    { name: 'Tong hop', columns: ['Mục', 'Giá trị'], rows: tong },
    { name: 'Phat hien', columns: ['Mức', 'Mã', 'Danh sách', 'Hóa đơn / khóa', 'Dòng', 'Nội dung'], rows: ph },
    { name: B ? 'Doi chieu' : 'Danh sach', columns: cols, rows: pairs, numeric: [`Tiền (${A})`, `Tiền (${B})`], dates: ['Ngày'] },
  ];
}

export function writeOutputs(r, outDir) {
  mkdirSync(outDir, { recursive: true });
  const sh = sheets(r);
  writeFileSync(join(outDir, 'kiem-tra-trung.xlsx'), xlsx(sh));
  writeFileSync(join(outDir, 'phat-hien.csv'), toCsv(sh[1].rows, sh[1].columns));
  writeFileSync(join(outDir, 'doi-chieu.csv'), toCsv(sh[2].rows, sh[2].columns));
  writeFileSync(join(outDir, 'result.json'), JSON.stringify(r, null, 2));
}

const HELP = 'node check-duplicates.mjs --a <file|thư-mục|.zip>... [--b <file|thư-mục|.zip>...] [--ten-a "Cổng thuế"] [--ten-b "Sổ mua hàng"] [--out thư-mục] [--tolerance 1]';

function main(argv) {
  const a = []; const b = []; let cur = null; let out = 'ket-qua-kiem-tra-trung'; const opts = {};
  const args = [...argv];
  while (args.length) {
    const x = args.shift();
    if (x === '--a') cur = a; else if (x === '--b') cur = b;
    else if (x === '--ten-a') opts.nameA = args.shift(); else if (x === '--ten-b') opts.nameB = args.shift();
    else if (x === '--out') out = args.shift(); else if (x === '--tolerance') opts.toleranceVnd = args.shift();
    else if (x === '-h' || x === '--help') { console.log(HELP); return 0; }
    else if (cur) cur.push(x); else a.push(x);
  }
  if (!a.length) { console.error(`Cần danh sách A (--a)\n${HELP}`); return 2; }
  const r = check(loadItems(a), b.length ? loadItems(b) : null, opts);
  writeOutputs(r, out);
  const s = r.summary;
  console.log(`Trùng chắc chắn: ${s.duplicate_groups} nhóm · nghi trùng: ${s.suspected} · lỗi cần xử lý: ${s.errors}.`);
  if (r.reconciliation) { const c = r.reconciliation.status_count; console.log(`Đối chiếu ${r.lists.a.name} ↔ ${r.lists.b.name}: khớp ${c.khop}, lệch tiền ${c['lech-tien']}, hủy mà vẫn có ở B ${c['huy-van-ghi']}, chỉ ở A ${c['chi-co-o-a']}, chỉ ở B ${c['chi-co-o-b']}; chưa giải thích ${r.reconciliation.unexplained}.`); }
  console.log(`Kết quả: ${resolve(out, 'kiem-tra-trung.xlsx')}`);
  return 0;
}

if (process.argv[1]?.endsWith('check-duplicates.mjs')) process.exitCode = main(process.argv.slice(2));
