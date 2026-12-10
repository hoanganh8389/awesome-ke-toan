#!/usr/bin/env node
// Usage: node reconcile-bank.mjs <sao-ke.csv> <so-tien-gui.csv> [--config cau-hinh.json] [--out folder]
// config: { windowDays, bankOpening, bankClosing, bookOpening, bookClosing, mapping: { bank: {...}, book: {...} } }
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { reconcile } from './reconcile.mjs';
import { toCsv } from './_lib/csv.mjs';

export function writeOutputs(r, out) {
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, 'result.json'), JSON.stringify(r, null, 2));
  writeFileSync(join(out, 'matches.csv'), toCsv(r.matches.map((m) => ({ ...m, bank_ids: m.bank_ids.join(' '), book_ids: m.book_ids.join(' ') }))));
  writeFileSync(join(out, 'exceptions.csv'), toCsv([
    ...r.ambiguous.map((a) => ({ side: 'both', id: a.group_id, date: '', amount: a.amount, description: `${a.bank_ids.join(' ')} ↔ ${a.book_ids.join(' ')}`, reference: '', category: 'ambiguous', suggestion: a.reason })),
    ...r.exceptions,
  ], ['side', 'id', 'date', 'amount', 'description', 'reference', 'category', 'suggestion']));
}

function main(argv) {
  const a = [...argv]; let out = 'ket-qua-doi-soat'; let cfg = {}; const files = [];
  while (a.length) { const x = a.shift(); if (x === '--out') out = a.shift(); else if (x === '--config') cfg = JSON.parse(readFileSync(a.shift(), 'utf8')); else files.push(x); }
  if (files.length !== 2) { console.error('Cần 2 file: <sao-ke.csv> <so-tien-gui.csv>'); return 2; }
  const r = reconcile(readFileSync(files[0], 'utf8'), readFileSync(files[1], 'utf8'), cfg);
  writeOutputs(r, out);
  const s = r.summary;
  console.log(`Sao kê ${s.bank.total} dòng: khớp ${s.bank.matched}, chưa xác định ${s.bank.ambiguous}, lệch ${s.bank.unmatched}. Sổ ${s.book.total} dòng: khớp ${s.book.matched}, chưa xác định ${s.book.ambiguous}, lệch ${s.book.unmatched}.`);
  if (r.reconciliation_statement) console.log(`Chênh lệch cuối kỳ ${r.reconciliation_statement.difference}; chưa giải thích ${r.reconciliation_statement.unexplained}.`);
  console.log(`Lỗi/cảnh báo: ${r.issues.length}. Kết quả: ${resolve(out)}`);
  return 0;
}
if (process.argv[1]?.endsWith('reconcile-bank.mjs')) process.exitCode = main(process.argv.slice(2));
