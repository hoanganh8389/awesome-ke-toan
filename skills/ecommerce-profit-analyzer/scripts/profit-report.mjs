#!/usr/bin/env node
// Usage: node profit-report.mjs --kenh Shopee=thu-nhap.csv [--kenh "Cửa hàng"=ban-le.csv]... --gia-von gia-von.csv
//        [--chi-phi chi-phi-kenh.csv] [--da-duyet anh-xa.csv] [--phi-theo-don] [--phan-bo doanh-thu|so-luong] [--out folder]
// Writes lai-theo-kenh.xlsx (+ theo-sku.csv, don-lo.csv, loi.csv, result.json). Read-only on inputs.
// Exit 0 when the run completed (even with issues), 2 on usage error.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, resolve, basename } from 'node:path';
import { createHash } from 'node:crypto';
import { analyze } from './profit.mjs';
import { toCsv } from './_lib/csv.mjs';
import { xlsx } from './_lib/xlsx.mjs';

const SEV = { error: 'Lỗi', warning: 'Cảnh báo', info: 'Thông tin' };
const sha = (buf) => createHash('sha256').update(buf).digest('hex');
const CHUA = 'chưa tính (thiếu giá vốn)';

export function run({ channels, costs, channelCosts = null, mapping = null }, opts = {}) {
  const read = (f) => { const b = readFileSync(f); return { text: b.toString('utf8'), src: { file: basename(f), sha256: sha(b) } }; };
  const ch = channels.map((c) => ({ name: c.name, ...read(c.file) }));
  const co = read(costs); const cc = channelCosts ? read(channelCosts) : null; const mp = mapping ? read(mapping) : null;
  const r = analyze({ channels: ch.map((c) => ({ name: c.name, text: c.text })), costsText: co.text, channelCostsText: cc?.text ?? null, mappingText: mp?.text ?? null }, opts);
  r.sources = { channels: ch.map((c) => ({ channel: c.name, ...c.src })), costs: co.src, channel_costs: cc?.src ?? null, mapping: mp?.src ?? null };
  return r;
}

export function sheets(r) {
  const s = r.summary;
  const tong = [
    ['Số kênh', s.channels], ['Số đơn', s.orders], ['Doanh thu thuần', s.net], ['Phí sàn', s.fees], ['Thuế sàn khấu trừ (tách riêng)', s.tax_withheld],
    ['Giá vốn (mã đủ giá vốn)', s.cogs_known], ['Lãi gộp (mã đủ giá vốn)', s.gross_profit_known], ['Chi phí kênh đã phân bổ', s.allocated_costs],
    ['Lãi sau chi phí kênh (mã đủ giá vốn)', s.profit_known], ['Biên lãi (%)', s.margin_known_pct],
    ['Đầy đủ', s.complete ? 'Có' : `KHÔNG — ${s.skus_without_cost} dòng SKU × kênh thiếu giá vốn, xem sheet Loi`],
    ['Chi phí kênh chưa phân bổ', s.channel_costs_unallocated], ['Số đơn lỗ (trước chi phí kênh)', s.loss_orders],
    ...r.loss_skus.map((x) => { const [c, k, p] = x.split('|'); return ['SKU lỗ', `${k} trên ${c}: ${p}`]; }),
    ...r.assumptions.map((a) => ['Giả định', a]),
  ].map(([a, b]) => ({ 'Mục': a, 'Giá trị': b }));
  const kCols = ['Kênh', 'Số SKU', 'Doanh thu trước giảm giá', 'Giảm giá', 'Hoàn tiền', 'Doanh thu thuần', 'Phí sàn', 'Thuế sàn khấu trừ', 'Giá vốn', 'Lãi gộp', 'Chi phí kênh phân bổ', 'Lãi sau chi phí kênh', 'Biên lãi (%)', 'Đầy đủ'];
  const kRows = [...r.by_channel, s].map((c) => ({ 'Kênh': c.channel, 'Số SKU': c.skus, 'Doanh thu trước giảm giá': c.gross, 'Giảm giá': c.discount, 'Hoàn tiền': c.refund, 'Doanh thu thuần': c.net, 'Phí sàn': c.fees, 'Thuế sàn khấu trừ': c.tax_withheld, 'Giá vốn': c.cogs_known, 'Lãi gộp': c.gross_profit_known, 'Chi phí kênh phân bổ': c.allocated_costs, 'Lãi sau chi phí kênh': c.profit_known, 'Biên lãi (%)': c.margin_known_pct, 'Đầy đủ': c.complete ? 'Có' : `Không — ${c.skus_without_cost} SKU thiếu giá vốn` }));
  const sCols = ['Kênh', 'Mã hàng', 'Tên hàng', 'Số đơn', 'SL bán', 'SL trả', 'SL thuần', 'Doanh thu thuần', 'Phí sàn', 'Giá vốn', 'Lãi gộp', 'Chi phí kênh phân bổ', 'Lãi', 'Biên lãi (%)', 'Lãi / đơn vị', 'Chi tiết phân bổ'];
  const sRows = r.skus.map((x) => ({ 'Kênh': x.channel, 'Mã hàng': x.code, 'Tên hàng': x.name, 'Số đơn': x.orders, 'SL bán': x.qty, 'SL trả': x.return_qty, 'SL thuần': x.net_qty, 'Doanh thu thuần': x.net, 'Phí sàn': x.fees, 'Giá vốn': x.cogs ?? CHUA, 'Lãi gộp': x.gross_profit ?? CHUA, 'Chi phí kênh phân bổ': x.allocated_costs, 'Lãi': x.profit ?? CHUA, 'Biên lãi (%)': x.margin_pct, 'Lãi / đơn vị': x.profit_per_unit, 'Chi tiết phân bổ': x.allocated_detail.join('; ') }));
  const dCols = ['Kênh', 'Mã đơn', 'Ngày', 'Mã hàng', 'Doanh thu thuần', 'Phí sàn', 'Giá vốn', 'Lãi (trước chi phí kênh)'];
  const dRows = r.loss_orders.map((o) => ({ 'Kênh': o.channel, 'Mã đơn': o.order, 'Ngày': o.date, 'Mã hàng': o.skus, 'Doanh thu thuần': o.net, 'Phí sàn': o.fees, 'Giá vốn': o.cogs, 'Lãi (trước chi phí kênh)': o.profit }));
  const fRows = r.fee_breakdown.flatMap((c) => c.fees.map((f) => ({ 'Kênh': c.channel, 'Cột trong file': f.column, 'Loại': f.tax ? 'Thuế (tách riêng)' : 'Phí sàn', 'Số tiền': f.amount })));
  const cRows = r.channel_costs.map((c) => ({ 'Khoản mục': c.item, 'Kênh': c.channel, 'Mã hàng': c.sku, 'Số tiền': c.amount, 'Cách phân bổ': c.basis, 'Số dòng SKU nhận': c.targets }));
  const loi = r.issues.map((i) => ({ 'Mức': SEV[i.severity], 'Mã': i.code, 'Nội dung': i.message }));
  return [
    { name: 'Tong hop', columns: ['Mục', 'Giá trị'], rows: tong },
    { name: 'Theo kenh', columns: kCols, rows: kRows, numeric: kCols.slice(1, 13) },
    { name: 'Theo SKU', columns: sCols, rows: sRows, numeric: sCols.slice(3, 15) },
    { name: 'Don lo', columns: dCols, rows: dRows, numeric: dCols.slice(4), dates: ['Ngày'] },
    { name: 'Phi san', columns: ['Kênh', 'Cột trong file', 'Loại', 'Số tiền'], rows: fRows, numeric: ['Số tiền'] },
    { name: 'Chi phi kenh', columns: ['Khoản mục', 'Kênh', 'Mã hàng', 'Số tiền', 'Cách phân bổ', 'Số dòng SKU nhận'], rows: cRows, numeric: ['Số tiền', 'Số dòng SKU nhận'] },
    { name: 'Loi', columns: ['Mức', 'Mã', 'Nội dung'], rows: loi },
  ];
}

export function writeOutputs(r, outDir) {
  mkdirSync(outDir, { recursive: true });
  const sh = sheets(r);
  writeFileSync(join(outDir, 'lai-theo-kenh.xlsx'), xlsx(sh));
  for (const [name, file] of [['Theo SKU', 'theo-sku.csv'], ['Don lo', 'don-lo.csv'], ['Loi', 'loi.csv']]) {
    const s = sh.find((x) => x.name === name); writeFileSync(join(outDir, file), toCsv(s.rows, s.columns));
  }
  writeFileSync(join(outDir, 'result.json'), JSON.stringify(r, null, 2));
}

const HELP = 'node profit-report.mjs --kenh <tên>=<file.csv> [--kenh ...] --gia-von gia-von.csv [--chi-phi chi-phi-kenh.csv] [--da-duyet anh-xa.csv] [--phi-theo-don] [--phan-bo doanh-thu|so-luong] [--out thư-mục]';

function main(argv) {
  const a = [...argv]; let out = 'ket-qua-lai-theo-kenh'; const files = { channels: [] }; const opts = {};
  while (a.length) {
    const x = a.shift();
    if (x === '--kenh') { const v = a.shift() ?? ''; const i = v.indexOf('='); if (i < 1) { console.error(`--kenh cần dạng Tên=file.csv (nhận "${v}")\n${HELP}`); return 2; } files.channels.push({ name: v.slice(0, i).trim(), file: v.slice(i + 1) }); }
    else if (x === '--gia-von') files.costs = a.shift();
    else if (x === '--chi-phi') files.channelCosts = a.shift();
    else if (x === '--da-duyet') files.mapping = a.shift();
    else if (x === '--phi-theo-don') opts.orderLevelFees = true;
    else if (x === '--phan-bo') opts.allocateBy = a.shift();
    else if (x === '--out') out = a.shift();
    else if (x === '-h' || x === '--help') { console.log(HELP); return 0; }
    else { console.error(`Không hiểu tham số "${x}"\n${HELP}`); return 2; }
  }
  if (!files.channels.length || !files.costs) { console.error(`Cần ít nhất một --kenh và --gia-von\n${HELP}`); return 2; }
  let r;
  try { r = run(files, opts); } catch (e) { if (e.code && e.code !== 'ENOENT') { console.error(e.message); return 2; } if (e.code === 'ENOENT') { console.error(`Không mở được file: ${e.path}`); return 2; } throw e; }
  writeOutputs(r, out);
  for (const c of r.by_channel) console.log(`${c.channel}: doanh thu thuần ${c.net}, phí sàn ${c.fees}, lãi sau chi phí kênh ${c.profit_known}${c.complete ? '' : ` (chưa đủ: ${c.skus_without_cost} SKU thiếu giá vốn)`}`);
  console.log(`Tổng: lãi ${r.summary.profit_known} trên doanh thu thuần ${r.summary.net}; ${r.loss_skus.length} SKU lỗ, ${r.summary.loss_orders} đơn lỗ.`);
  const errs = r.issues.filter((i) => i.severity === 'error').length;
  if (errs) console.log(`CẢNH BÁO: ${errs} lỗi — xem sheet Loi trước khi dùng số liệu.`);
  console.log(`Kết quả: ${resolve(out, 'lai-theo-kenh.xlsx')}`);
  return 0;
}

if (process.argv[1]?.endsWith('profit-report.mjs')) process.exitCode = main(process.argv.slice(2));
