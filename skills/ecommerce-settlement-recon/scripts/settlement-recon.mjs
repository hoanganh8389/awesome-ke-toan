#!/usr/bin/env node
// Usage: node settlement-recon.mjs --san Shopee=thu-nhap.csv [--san TikTok=statement.csv]... [--don don-hang.csv]
//          [--rut rut-tien.csv] [--vi vi-san.csv] [--sao-ke sao-ke-chuan.csv] [--den-ngay dd/mm/yyyy] [--cua-so 3] [--out thư-mục]
// Writes doi-soat-tien-san.xlsx and result.json. Read-only: nothing is booked, nothing is sent to a marketplace or bank.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, resolve, sep, basename, dirname } from 'node:path';
import { createHash } from 'node:crypto';
import { reconcile } from './settle.mjs';
import { xlsx } from './_lib/xlsx.mjs';
import { vn, str, dec } from './_lib/decimal.mjs';
import { parseDate } from './_lib/vndate.mjs';

const LV = { error: 'Lỗi', warning: 'Cảnh báo', info: 'Thông tin' };
const sha = (b) => createHash('sha256').update(b).digest('hex');
const usage = (m) => Object.assign(new Error(m), { code: 'USAGE' });
const v = (x) => (x === null || x === undefined ? '' : vn(x));

export function run(o) {
  const read = (p, what) => { if (!existsSync(p)) throw usage(`Không thấy ${what} ${p}`); const b = readFileSync(p); sources.push({ file: basename(p), sha256: sha(b) }); return b.toString('utf8'); };
  const sources = [];
  const reports = o.reports.map(({ channel, path }) => ({ channel, name: basename(path), text: read(path, 'báo cáo sàn') }));
  const r = reconcile({ reports, ownText: o.own && read(o.own, 'file đơn hàng'), payoutText: o.payouts && read(o.payouts, 'file rút tiền'), walletText: o.wallet && read(o.wallet, 'file ví sàn'), bankText: o.bank && read(o.bank, 'sao kê') }, { cutoff: o.cutoff, windowDays: o.windowDays });
  r.sources = sources;
  return r;
}

export function sheets(r) {
  const s = r.summary;
  const tong = [
    ['Tính tới ngày', r.cutoff ?? ''], ['Kênh / đơn được trả', `${s.channels} / ${s.orders_settled}`], ['Tổng tiền sàn trả', vn(dec(s.settlement_total))],
    ['Đơn chưa được trả (tiền còn ở sàn)', `${s.unsettled_orders} đơn, ${vn(dec(s.unsettled_amount))}`],
    ['Rút tiền: số lần / khớp sao kê', `${s.payouts} / ${s.payouts_matched}`], ['Lỗi / cảnh báo / thông tin', `${s.errors} / ${s.warnings} / ${s.infos}`],
    ['Kiểm tra chưa chạy', s.checks_not_run.join(', ') || '—'], ['Lưu ý', r.note],
  ].map(([a, b]) => ({ 'Mục': a, 'Giá trị': b }));
  return [
    { name: 'Tong hop', columns: ['Mục', 'Giá trị'], rows: tong },
    { name: 'Kenh', columns: ['Kênh', 'Số đơn', 'Doanh thu', 'Giảm giá shop', 'Hoàn tiền', 'Phí', 'Thuế sàn khấu trừ', 'Tiền sàn trả', 'Đã rút', 'Ví đầu kỳ', 'Ví cuối kỳ (tính)', 'Ví cuối kỳ (sàn ghi)', 'Đơn chưa được trả', 'Giá trị đơn chưa được trả'],
      rows: r.channels.map((c) => ({ 'Kênh': c.channel, 'Số đơn': c.orders, 'Doanh thu': v(c.gross), 'Giảm giá shop': v(c.discount), 'Hoàn tiền': v(c.refund), 'Phí': v(c.fee), 'Thuế sàn khấu trừ': v(c.tax), 'Tiền sàn trả': v(c.settlement), 'Đã rút': v(c.payouts), 'Ví đầu kỳ': v(c.opening), 'Ví cuối kỳ (tính)': v(c.closing_computed), 'Ví cuối kỳ (sàn ghi)': v(c.closing_stated), 'Đơn chưa được trả': c.unsettled_orders, 'Giá trị đơn chưa được trả': v(c.unsettled_amount) })), numeric: ['Số đơn', 'Đơn chưa được trả'] },
    { name: 'Don', columns: ['Kênh', 'Mã đơn', 'Ngày', 'Doanh thu', 'Giảm giá shop', 'Hoàn tiền', 'Loại hoàn', 'Phí', 'Thuế', 'Tiền sàn trả', 'Tính theo công thức', 'Lệch', 'File', 'Dòng'],
      rows: r.orders.map((o) => ({ 'Kênh': o.channel, 'Mã đơn': o.order, 'Ngày': o.date ?? '', 'Doanh thu': v(o.gross), 'Giảm giá shop': v(o.discount), 'Hoàn tiền': v(o.refund), 'Loại hoàn': o.refund_kind, 'Phí': v(o.fee), 'Thuế': v(o.tax), 'Tiền sàn trả': v(o.settlement), 'Tính theo công thức': v(o.expected), 'Lệch': o.diff === 0n ? '' : v(o.diff), 'File': o.file, 'Dòng': o.lines.join(', ') })) },
    { name: 'Chua duoc tra', columns: ['Kênh', 'Mã đơn', 'Ngày đặt', 'Trạng thái', 'Giá trị đơn', 'Số ngày'], rows: r.unsettled.map((o) => ({ 'Kênh': o.channel, 'Mã đơn': o.order, 'Ngày đặt': o.date ?? '', 'Trạng thái': o.status, 'Giá trị đơn': v(o.amount), 'Số ngày': o.age ?? '' })), numeric: ['Số ngày'] },
    { name: 'Phi', columns: ['Kênh', 'Loại', 'Cột trong báo cáo', 'Tháng', 'Số tiền', 'Số đơn'], rows: r.fees.map((f) => ({ 'Kênh': f.channel, 'Loại': f.kind, 'Cột trong báo cáo': f.column, 'Tháng': f.month, 'Số tiền': v(f.amount), 'Số đơn': f.orders })), numeric: ['Số đơn'] },
    { name: 'Rut tien', columns: ['Kênh', 'Ngày rút', 'Mã giao dịch', 'Số tiền', 'Ngày tiền về', 'Dòng sao kê', 'Nội dung sao kê'], rows: r.payouts.map((p) => ({ 'Kênh': p.channel, 'Ngày rút': p.date ?? '', 'Mã giao dịch': p.ref, 'Số tiền': v(p.amount), 'Ngày tiền về': p.bank?.date ?? 'CHƯA THẤY', 'Dòng sao kê': p.bank?.line ?? '', 'Nội dung sao kê': p.bank?.description ?? '' })) },
    { name: 'Van de', columns: ['Mức', 'Mã', 'Đối tượng', 'Nội dung', 'Việc cần làm', 'Người xử lý', 'Đã xử lý'], rows: r.issues.map((f) => ({ 'Mức': LV[f.level], 'Mã': f.code, 'Đối tượng': f.ref, 'Nội dung': f.message, 'Việc cần làm': f.action, 'Người xử lý': '', 'Đã xử lý': '' })) },
    { name: 'Kiem tra', columns: ['Mã', 'Kiểm tra', 'Đã chạy', 'Vì sao chưa chạy'], rows: r.checks.map((c) => ({ 'Mã': c.id, 'Kiểm tra': c.title, 'Đã chạy': c.ran ? 'có' : 'CHƯA', 'Vì sao chưa chạy': c.why })) },
  ];
}

const json = (r) => JSON.stringify(r, (k, x) => (typeof x === 'bigint' ? str(x) : k === 'bank' && x && !Array.isArray(x) ? { line: x.line, date: x.date } : k === 'payout' && x ? { line: x.line, ref: x.ref } : x), 2);

export function writeOutputs(r, out) {
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, 'doi-soat-tien-san.xlsx'), xlsx(sheets(r)));
  writeFileSync(join(out, 'result.json'), json(r));
}

const HELP = 'node settlement-recon.mjs --san Kênh=báo-cáo.csv [--san ...] [--don đơn.csv] [--rut rút-tiền.csv] [--vi ví-sàn.csv] [--sao-ke sao-kê.csv] [--den-ngay dd/mm/yyyy] [--cua-so 3] [--out thư-mục]';

function main(argv) {
  const a = [...argv]; let out = 'doi-soat-tien-san'; const o = { reports: [] };
  while (a.length) {
    const x = a.shift();
    if (x === '--san') { const s = a.shift() ?? ''; const i = s.indexOf('='); const path = i > 0 ? s.slice(i + 1) : s; o.reports.push({ channel: i > 0 ? s.slice(0, i).trim() : basename(path).replace(/\.[^.]+$/, ''), path }); }
    else if (x === '--don') o.own = a.shift();
    else if (x === '--rut') o.payouts = a.shift();
    else if (x === '--vi') o.wallet = a.shift();
    else if (x === '--sao-ke') o.bank = a.shift();
    else if (x === '--den-ngay') { const d = parseDate(a.shift()); if (!d) { console.error('--den-ngay: dd/mm/yyyy'); return 2; } o.cutoff = d.iso; }
    else if (x === '--cua-so') o.windowDays = Number(a.shift());
    else if (x === '--out') out = a.shift();
    else if (x === '-h' || x === '--help') { console.log(HELP); return 0; }
    else { console.error(`Không hiểu tham số "${x}"\n${HELP}`); return 2; }
  }
  if (!o.reports.length) { console.error(`Cần ít nhất một báo cáo sàn (--san)\n${HELP}`); return 2; }
  const inputs = [...o.reports.map((r) => r.path), o.own, o.payouts, o.wallet, o.bank].filter(Boolean).map((p) => resolve(dirname(p)));
  if (inputs.some((d) => resolve(out) === d || resolve(out).startsWith(d + sep))) { console.error('--out không được nằm trong thư mục chứa file đầu vào'); return 2; }
  let r;
  try { r = run(o); } catch (e) { if (['USAGE', 'NO_DATA', 'MISSING_COLUMN'].includes(e.code)) { console.error(e.message); return 2; } throw e; }
  writeOutputs(r, out);
  const s = r.summary;
  console.log(`${s.channels} kênh, ${s.orders_settled} đơn được trả, tổng tiền sàn trả ${vn(r.orders.reduce((t, x) => t + x.settlement, 0n))}. Tính tới ${r.cutoff ?? '?'}: ${s.unsettled_orders} đơn chưa được trả.`);
  for (const c of r.channels) console.log(`  ${c.channel}: sàn trả ${vn(c.settlement)}, phí ${vn(c.fee)}, thuế ${vn(c.tax)}, đã rút ${vn(c.payouts)}${c.closing_computed !== null ? `, ví cuối kỳ tính ${vn(c.closing_computed)}` : ''}`);
  console.log(`  ${s.errors} lỗi, ${s.warnings} cảnh báo.${s.checks_not_run.length ? ` Chưa chạy: ${s.checks_not_run.join(', ')}.` : ''}`);
  for (const f of r.issues.filter((x) => x.level === 'error')) console.log(`  ${f.message}`);
  console.log(`Kết quả: ${resolve(out, 'doi-soat-tien-san.xlsx')}`);
  return 0;
}

if (process.argv[1]?.endsWith('settlement-recon.mjs')) process.exitCode = main(process.argv.slice(2));
