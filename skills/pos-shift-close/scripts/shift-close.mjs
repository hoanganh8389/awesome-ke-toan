#!/usr/bin/env node
// Usage: node shift-close.mjs --pos giao-dich.csv [--dem dem-tien.csv] [--sao-ke sao-ke-chuan.csv] [--the may-the.csv]
//          [--cua-so 1] [--out thư-mục]
// Writes chot-ca.xlsx and result.json. Read-only: nothing is posted, the POS is not changed.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, resolve, sep, basename, dirname } from 'node:path';
import { createHash } from 'node:crypto';
import { closeShifts, GROUPS } from './shift.mjs';
import { xlsx } from './_lib/xlsx.mjs';
import { vn, str, dec } from './_lib/decimal.mjs';

const LV = { error: 'Lỗi', warning: 'Cảnh báo', info: 'Thông tin' };
const sha = (b) => createHash('sha256').update(b).digest('hex');
const usage = (m) => Object.assign(new Error(m), { code: 'USAGE' });
const v = (x) => (x === null || x === undefined ? '' : vn(x));
const G = Object.keys(GROUPS);
const GCOL = Object.fromEntries(G.map((g) => [g, GROUPS[g][0].toUpperCase() + GROUPS[g].slice(1)]));

export function run(o) {
  const sources = [];
  const read = (p, what) => { if (!existsSync(p)) throw usage(`Không thấy ${what} ${p}`); const b = readFileSync(p); sources.push({ file: basename(p), sha256: sha(b) }); return b.toString('utf8'); };
  const r = closeShifts({ posText: read(o.pos, 'file POS'), countText: o.count && read(o.count, 'file đếm tiền'), bankText: o.bank && read(o.bank, 'sao kê'), cardText: o.card && read(o.card, 'báo cáo máy thẻ') }, { windowDays: o.windowDays });
  r.sources = sources;
  return r;
}

export function sheets(r) {
  const s = r.summary;
  const tong = [
    ['Cửa hàng / ca / hóa đơn', `${s.stores} / ${s.shifts} / ${s.bills}`], ['Tổng tiền thu', vn(dec(s.total))],
    ...G.filter((g) => g !== 'other' || s.other !== '0').map((g) => [`  ${GCOL[g]}`, vn(dec(s[g]))]),
    ['Dòng hủy (không tính)', s.cancelled], ['Chuyển khoản / QR: số lần / thấy tiền về', `${s.transfers} / ${s.transfers_matched}`],
    ['Lỗi / cảnh báo / thông tin', `${s.errors} / ${s.warnings} / ${s.infos}`], ['Kiểm tra chưa chạy', s.checks_not_run.join(', ') || '—'], ['Lưu ý', r.note],
  ].map(([a, b]) => ({ 'Mục': a, 'Giá trị': b }));
  const caCols = ['Cửa hàng', 'Ngày', 'Ca', 'Thu ngân', 'Hóa đơn', ...G.map((g) => GCOL[g]), 'Tổng', 'Đầu ca', 'Thu khác', 'Chi khác', 'Tiền mặt phải có', 'Tiền mặt đếm', 'Chênh lệch', 'Lý do', 'Nộp quỹ', 'Để lại két'];
  return [
    { name: 'Tong hop', columns: ['Mục', 'Giá trị'], rows: tong },
    { name: 'Ca', columns: caCols, numeric: ['Hóa đơn'], rows: r.shifts.map((x) => ({ 'Cửa hàng': x.store, 'Ngày': x.date, 'Ca': x.shift || 'cả ngày', 'Thu ngân': x.cashiers.join(', '), 'Hóa đơn': x.bills, ...Object.fromEntries(G.map((g) => [GCOL[g], v(x.by[g])])), 'Tổng': v(x.total),
      'Đầu ca': v(x.count?.opening), 'Thu khác': v(x.count?.pay_in), 'Chi khác': v(x.count?.pay_out), 'Tiền mặt phải có': v(x.count?.expected), 'Tiền mặt đếm': x.count ? v(x.count.counted) : 'CHƯA ĐẾM', 'Chênh lệch': x.count && x.count.diff !== 0n ? v(x.count.diff) : '', 'Lý do': x.count?.reason ?? '', 'Nộp quỹ': v(x.count?.deposit), 'Để lại két': v(x.count?.float) })) },
    { name: 'Phuong thuc', columns: ['Cửa hàng', 'Ngày', 'Ca', 'Phương thức trên POS', 'Nhóm', 'Số tiền', 'Số lần'], numeric: ['Số lần'], rows: r.shifts.flatMap((x) => x.methods.map((m) => ({ 'Cửa hàng': x.store, 'Ngày': x.date, 'Ca': x.shift || 'cả ngày', 'Phương thức trên POS': m.method, 'Nhóm': GROUPS[m.group], 'Số tiền': v(m.amount), 'Số lần': m.payments }))) },
    { name: 'Chuyen khoan', columns: ['Cửa hàng', 'Ngày', 'Ca', 'Hóa đơn', 'Phương thức', 'Số tiền', 'Tiền về', 'Ngày tiền về', 'Dòng sao kê', 'Nội dung sao kê'], rows: r.payments.filter((p) => p.group === 'transfer').map((p) => ({ 'Cửa hàng': p.store, 'Ngày': p.date, 'Ca': p.shift || 'cả ngày', 'Hóa đơn': p.bill, 'Phương thức': p.method, 'Số tiền': v(p.amount), 'Tiền về': p.match || (r.checks.find((c) => c.id === 'K3').ran ? 'không đối chiếu' : 'chưa kiểm'), 'Ngày tiền về': p.bank?.date ?? '', 'Dòng sao kê': p.bank?.line ?? '', 'Nội dung sao kê': p.bank?.description ?? '' })) },
    { name: 'The', columns: ['Cửa hàng', 'Ngày', 'Thẻ trên POS', 'Máy thẻ', 'Lệch'], rows: r.card.map((c) => ({ 'Cửa hàng': c.store || '(mọi cửa hàng)', 'Ngày': c.date, 'Thẻ trên POS': v(c.pos), 'Máy thẻ': v(c.terminal), 'Lệch': c.diff === 0n ? '' : v(c.diff) })) },
    { name: 'Van de', columns: ['Mức', 'Mã', 'Đối tượng', 'Nội dung', 'Việc cần làm', 'Người xử lý', 'Đã xử lý'], rows: r.issues.map((f) => ({ 'Mức': LV[f.level], 'Mã': f.code, 'Đối tượng': f.ref, 'Nội dung': f.message, 'Việc cần làm': f.action, 'Người xử lý': '', 'Đã xử lý': '' })) },
    { name: 'Kiem tra', columns: ['Mã', 'Kiểm tra', 'Đã chạy', 'Vì sao chưa chạy'], rows: r.checks.map((c) => ({ 'Mã': c.id, 'Kiểm tra': c.title, 'Đã chạy': c.ran ? 'có' : 'CHƯA', 'Vì sao chưa chạy': c.ran ? '' : c.why })) },
  ];
}

const json = (r) => JSON.stringify(r, (k, x) => (typeof x === 'bigint' ? str(x) : k === 'bank' && x && !Array.isArray(x) ? { line: x.line, date: x.date } : k === 'payment' && x ? { line: x.line, bill: x.bill } : x), 2);

export function writeOutputs(r, out) {
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, 'chot-ca.xlsx'), xlsx(sheets(r)));
  writeFileSync(join(out, 'result.json'), json(r));
}

const HELP = 'node shift-close.mjs --pos giao-dịch.csv [--dem đếm-tiền.csv] [--sao-ke sao-kê.csv] [--the máy-thẻ.csv] [--cua-so 1] [--out thư-mục]';

function main(argv) {
  const a = [...argv]; let out = 'chot-ca'; const o = {};
  while (a.length) {
    const x = a.shift();
    if (x === '--pos') o.pos = a.shift();
    else if (x === '--dem') o.count = a.shift();
    else if (x === '--sao-ke') o.bank = a.shift();
    else if (x === '--the') o.card = a.shift();
    else if (x === '--cua-so') o.windowDays = Number(a.shift());
    else if (x === '--out') out = a.shift();
    else if (x === '-h' || x === '--help') { console.log(HELP); return 0; }
    else { console.error(`Không hiểu tham số "${x}"\n${HELP}`); return 2; }
  }
  if (!o.pos) { console.error(`Cần file giao dịch POS (--pos)\n${HELP}`); return 2; }
  const inputs = [o.pos, o.count, o.bank, o.card].filter(Boolean).map((p) => resolve(dirname(p)));
  if (inputs.some((d) => resolve(out) === d || resolve(out).startsWith(d + sep))) { console.error('--out không được nằm trong thư mục chứa file đầu vào'); return 2; }
  let r;
  try { r = run(o); } catch (e) { if (['USAGE', 'NO_DATA', 'MISSING_COLUMN'].includes(e.code)) { console.error(e.message); return 2; } throw e; }
  writeOutputs(r, out);
  const s = r.summary;
  console.log(`${s.stores} cửa hàng, ${s.shifts} ca, ${s.bills} hóa đơn, tổng thu ${vn(dec(s.total))}: tiền mặt ${vn(dec(s.cash))}, chuyển khoản / QR ${vn(dec(s.transfer))}, thẻ ${vn(dec(s.card))}${s.wallet !== '0' ? `, ví ${vn(dec(s.wallet))}` : ''}${s.voucher !== '0' ? `, phiếu quà tặng ${vn(dec(s.voucher))}` : ''}${s.on_account !== '0' ? `, công nợ ${vn(dec(s.on_account))}` : ''}${s.other !== '0' ? `, không nhận ra ${vn(dec(s.other))}` : ''}.`);
  for (const x of r.shifts) if (x.count) console.log(`  ${x.store || 'cửa hàng'} · ${x.date} · ${x.shift || 'cả ngày'}: tiền mặt phải có ${vn(x.count.expected)}, đếm ${vn(x.count.counted)}${x.count.diff !== 0n ? `, lệch ${vn(x.count.diff)}` : ', khớp'}`);
  console.log(`  ${s.errors} lỗi, ${s.warnings} cảnh báo.${s.checks_not_run.length ? ` Chưa chạy: ${s.checks_not_run.join(', ')}.` : ''}`);
  for (const f of r.issues.filter((x) => x.level === 'error')) console.log(`  ${f.message}`);
  console.log(`Kết quả: ${resolve(out, 'chot-ca.xlsx')}`);
  return 0;
}

if (process.argv[1]?.endsWith('shift-close.mjs')) process.exitCode = main(process.argv.slice(2));
