#!/usr/bin/env node
// Usage: node build-giftbox.mjs <ton-kho.csv> <cong-thuc.json> [--out folder]
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { run } from './giftbox.mjs';
import { toCsv } from './_lib/csv.mjs';

export function writeOutputs(r, out) {
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, 'result.json'), JSON.stringify(r, null, 2));
  writeFileSync(join(out, 'tong-hop.csv'), toCsv(r.summary.map((s) => ({ ...s, bottleneck: s.bottleneck.join(' ') }))));
  writeFileSync(join(out, 'dinh-muc.csv'), toCsv(r.boxes.flatMap((b) => b.components.map((c) => ({ box: b.code, ...c })))));
  writeFileSync(join(out, 'thieu-hang.csv'), toCsv(r.boxes.flatMap((b) => b.shortages.map((s) => ({ box: b.code, ...s }))), ['box', 'sku', 'need', 'available', 'short', 'unit', 'buy_in_stock_unit', 'stock_unit', 'est_cost']));
}

function main(argv) {
  const a = [...argv]; let out = 'ket-qua-gio-qua'; const files = [];
  while (a.length) { const x = a.shift(); if (x === '--out') out = a.shift(); else files.push(x); }
  if (files.length !== 2) { console.error('Cần 2 file: <ton-kho.csv> <cong-thuc.json>'); return 2; }
  const r = run(readFileSync(files[0], 'utf8'), JSON.parse(readFileSync(files[1], 'utf8')));
  writeOutputs(r, out);
  for (const s of r.summary) console.log(`${s.code}: giá vốn ${s.cost_per_box ?? 'chưa đủ dữ liệu'} đ/bộ, làm tối đa ${s.max_buildable} bộ (nút thắt ${s.bottleneck.join(', ')})${s.price_incl_vat ? `, giá đề xuất ${s.price_incl_vat} đ (biên ${s.margin_percent}%)` : ''}${s.errors ? `, ${s.errors} lỗi` : ''}`);
  console.log(`Kết quả: ${resolve(out)}`);
  return 0;
}
if (process.argv[1]?.endsWith('build-giftbox.mjs')) process.exitCode = main(process.argv.slice(2));
