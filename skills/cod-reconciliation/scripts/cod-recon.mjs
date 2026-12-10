#!/usr/bin/env node
// Usage: node cod-recon.mjs --hang GHN=doi-soat.csv [--hang GHTK=doi-soat.csv]... [--don don-cod.csv]
//          [--sao-ke sao-ke-chuan.csv] [--den-ngay dd/mm/yyyy] [--cua-so 3] [--out thư-mục]
// Writes doi-soat-cod.xlsx and result.json. Read-only: nothing is booked, nothing is sent to a carrier or bank.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, resolve, sep, basename, dirname } from 'node:path';
import { createHash } from 'node:crypto';
import { reconcile } from './cod.mjs';
import { xlsx } from './_lib/xlsx.mjs';
import { vn, str, dec } from './_lib/decimal.mjs';
import { parseDate } from './_lib/vndate.mjs';

const LV = { error: 'Lỗi', warning: 'Cảnh báo', info: 'Thông tin' };
const ST = { delivered: 'đã giao', returned: 'hoàn', lost: 'thất lạc / hỏng', cancelled: 'hủy', transit: 'đang giao / khác', '': '' };
const KIND = { NOT_REMITTED: 'đã giao, chưa đối soát', IN_TRANSIT: 'chưa giao xong', LOST_PARCEL: 'thất lạc' };
const sha = (b) => createHash('sha256').update(b).digest('hex');
const usage = (m) => Object.assign(new Error(m), { code: 'USAGE' });
const v = (x) => (x === null || x === undefined ? '' : vn(x));

export function run(o) {
  const sources = [];
  const read = (p, what) => { if (!existsSync(p)) throw usage(`Không thấy ${what} ${p}`); const b = readFileSync(p); sources.push({ file: basename(p), sha256: sha(b) }); return b.toString('utf8'); };
  const reports = o.reports.map(({ carrier, path }) => ({ carrier, name: basename(path), text: read(path, 'bảng đối soát') }));
  const r = reconcile({ reports, ownText: o.own && read(o.own, 'file đơn COD'), bankText: o.bank && read(o.bank, 'sao kê') }, { cutoff: o.cutoff, windowDays: o.windowDays });
  r.sources = sources;
  return r;
}

export function sheets(r) {
  const s = r.summary;
  const tong = [
    ['Tính tới ngày', r.cutoff ?? ''], ['Hãng / vận đơn', `${s.carriers} / ${s.waybills}`], ['Tổng thu hộ', vn(dec(s.cod_total))], ['Tổng thực nhận', vn(dec(s.net_total))],
    ['Phiên đối soát / đã thấy tiền về', `${s.sessions} / ${s.sessions_matched}`],
    ['Đơn đã giao chưa đối soát', `${s.not_remitted} đơn, ${vn(dec(s.not_remitted_amount))}`], ['Đơn chưa giao xong', s.in_transit],
    ['Lỗi / cảnh báo / thông tin', `${s.errors} / ${s.warnings} / ${s.infos}`], ['Kiểm tra chưa chạy', s.checks_not_run.join(', ') || '—'], ['Lưu ý', r.note],
  ].map(([a, b]) => ({ 'Mục': a, 'Giá trị': b }));
  return [
    { name: 'Tong hop', columns: ['Mục', 'Giá trị'], rows: tong },
    { name: 'Hang', columns: ['Hãng', 'Vận đơn', 'Đã giao', 'Hoàn', 'Thất lạc', 'Thu hộ', 'Bồi thường', 'Phí', 'Thuế', 'Thực nhận', 'Phiên', 'Đã về tài khoản', 'Chưa thấy về', 'Đã giao chưa đối soát', 'Đang giao'],
      rows: r.carriers.map((c) => ({ 'Hãng': c.carrier, 'Vận đơn': c.waybills, 'Đã giao': c.delivered, 'Hoàn': c.returned, 'Thất lạc': c.lost, 'Thu hộ': v(c.cod), 'Bồi thường': v(c.compensation), 'Phí': v(c.fee), 'Thuế': v(c.tax), 'Thực nhận': v(c.net), 'Phiên': c.sessions, 'Đã về tài khoản': v(c.received), 'Chưa thấy về': v(c.not_received), 'Đã giao chưa đối soát': v(c.not_remitted), 'Đang giao': v(c.in_transit) })),
      numeric: ['Vận đơn', 'Đã giao', 'Hoàn', 'Thất lạc', 'Phiên'] },
    { name: 'Van don', columns: ['Hãng', 'Phiên', 'Mã vận đơn', 'Mã đơn', 'Ngày', 'Trạng thái', 'Nhóm', 'Thu hộ', 'Bồi thường', 'Phí', 'Trong đó phí hoàn', 'Thuế', 'Thực nhận', 'Tính theo công thức', 'Lệch', 'File', 'Dòng'],
      rows: r.waybills.map((b) => ({ 'Hãng': b.carrier, 'Phiên': b.session, 'Mã vận đơn': b.tracking, 'Mã đơn': b.order, 'Ngày': b.date ?? '', 'Trạng thái': b.status, 'Nhóm': ST[b.state], 'Thu hộ': v(b.cod), 'Bồi thường': v(b.compensation), 'Phí': v(b.fee), 'Trong đó phí hoàn': b.return_fee === 0n ? '' : v(b.return_fee), 'Thuế': v(b.tax), 'Thực nhận': v(b.net), 'Tính theo công thức': v(b.expected), 'Lệch': b.diff === 0n ? '' : v(b.diff), 'File': b.file, 'Dòng': b.lines.join(', ') })) },
    { name: 'Phien', columns: ['Hãng', 'Phiên', 'Ngày', 'Vận đơn', 'Thu hộ', 'Bồi thường', 'Phí', 'Thuế', 'Thực nhận', 'Tiền về', 'Ngày tiền về', 'Dòng sao kê', 'Nội dung sao kê'],
      rows: r.sessions.map((x) => ({ 'Hãng': x.carrier, 'Phiên': x.session, 'Ngày': x.date ?? '', 'Vận đơn': x.waybills, 'Thu hộ': v(x.cod), 'Bồi thường': v(x.compensation), 'Phí': v(x.fee), 'Thuế': v(x.tax), 'Thực nhận': v(x.net), 'Tiền về': x.state || (r.checks.find((c) => c.id === 'C4')?.ran ? '' : 'chưa kiểm'), 'Ngày tiền về': x.bank?.date ?? '', 'Dòng sao kê': x.bank?.line ?? '', 'Nội dung sao kê': x.bank?.description ?? '' })),
      numeric: ['Vận đơn'] },
    { name: 'Chua doi soat', columns: ['Hãng', 'Mã vận đơn', 'Mã đơn', 'Ngày gửi', 'Trạng thái trong sổ', 'Loại', 'Thu hộ', 'Số ngày'],
      rows: r.pending.map((o) => ({ 'Hãng': o.carrier, 'Mã vận đơn': o.tracking, 'Mã đơn': o.order, 'Ngày gửi': o.date ?? '', 'Trạng thái trong sổ': o.status, 'Loại': KIND[o.kind], 'Thu hộ': v(o.cod), 'Số ngày': o.age ?? '' })), numeric: ['Số ngày'] },
    { name: 'Phi', columns: ['Hãng', 'Loại', 'Cột trong bảng đối soát', 'Tháng', 'Số tiền', 'Số vận đơn'], rows: r.fees.map((f) => ({ 'Hãng': f.carrier, 'Loại': f.kind, 'Cột trong bảng đối soát': f.column, 'Tháng': f.month, 'Số tiền': v(f.amount), 'Số vận đơn': f.waybills })), numeric: ['Số vận đơn'] },
    { name: 'Van de', columns: ['Mức', 'Mã', 'Đối tượng', 'Nội dung', 'Việc cần làm', 'Người xử lý', 'Đã xử lý'], rows: r.issues.map((f) => ({ 'Mức': LV[f.level], 'Mã': f.code, 'Đối tượng': f.ref, 'Nội dung': f.message, 'Việc cần làm': f.action, 'Người xử lý': '', 'Đã xử lý': '' })) },
    { name: 'Kiem tra', columns: ['Mã', 'Kiểm tra', 'Đã chạy', 'Vì sao chưa chạy'], rows: r.checks.map((c) => ({ 'Mã': c.id, 'Kiểm tra': c.title, 'Đã chạy': c.ran ? 'có' : 'CHƯA', 'Vì sao chưa chạy': c.ran ? '' : c.why })) },
  ];
}

const json = (r) => JSON.stringify(r, (k, x) => (typeof x === 'bigint' ? str(x) : k === 'bank' && x && !Array.isArray(x) ? { line: x.line, date: x.date } : k === 'session' && x && typeof x === 'object' ? { carrier: x.carrier, session: x.session } : x), 2);

export function writeOutputs(r, out) {
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, 'doi-soat-cod.xlsx'), xlsx(sheets(r)));
  writeFileSync(join(out, 'result.json'), json(r));
}

const HELP = 'node cod-recon.mjs --hang Hãng=bảng-đối-soát.csv [--hang ...] [--don đơn-cod.csv] [--sao-ke sao-kê.csv] [--den-ngay dd/mm/yyyy] [--cua-so 3] [--out thư-mục]';

function main(argv) {
  const a = [...argv]; let out = 'doi-soat-cod'; const o = { reports: [] };
  while (a.length) {
    const x = a.shift();
    if (x === '--hang') { const s = a.shift() ?? ''; const i = s.indexOf('='); const path = i > 0 ? s.slice(i + 1) : s; o.reports.push({ carrier: i > 0 ? s.slice(0, i).trim() : basename(path).replace(/\.[^.]+$/, ''), path }); }
    else if (x === '--don') o.own = a.shift();
    else if (x === '--sao-ke') o.bank = a.shift();
    else if (x === '--den-ngay') { const d = parseDate(a.shift()); if (!d) { console.error('--den-ngay: dd/mm/yyyy'); return 2; } o.cutoff = d.iso; }
    else if (x === '--cua-so') o.windowDays = Number(a.shift());
    else if (x === '--out') out = a.shift();
    else if (x === '-h' || x === '--help') { console.log(HELP); return 0; }
    else { console.error(`Không hiểu tham số "${x}"\n${HELP}`); return 2; }
  }
  if (!o.reports.length) { console.error(`Cần ít nhất một bảng đối soát của hãng (--hang)\n${HELP}`); return 2; }
  const inputs = [...o.reports.map((r) => r.path), o.own, o.bank].filter(Boolean).map((p) => resolve(dirname(p)));
  if (inputs.some((d) => resolve(out) === d || resolve(out).startsWith(d + sep))) { console.error('--out không được nằm trong thư mục chứa file đầu vào'); return 2; }
  let r;
  try { r = run(o); } catch (e) { if (['USAGE', 'NO_DATA', 'MISSING_COLUMN'].includes(e.code)) { console.error(e.message); return 2; } throw e; }
  writeOutputs(r, out);
  const s = r.summary;
  console.log(`${s.carriers} hãng, ${s.waybills} vận đơn, thu hộ ${vn(dec(s.cod_total))}, thực nhận ${vn(dec(s.net_total))}; ${s.sessions} phiên, ${s.sessions_matched} phiên đã thấy tiền về.`);
  for (const c of r.carriers) console.log(`  ${c.carrier}: thu hộ ${vn(c.cod)}, phí ${vn(c.fee)}${c.tax ? `, thuế ${vn(c.tax)}` : ''}${c.compensation ? `, bồi thường ${vn(c.compensation)}` : ''}, thực nhận ${vn(c.net)}${c.not_received !== null ? `, chưa thấy về ${vn(c.not_received)}` : ''}`);
  console.log(`  Tính tới ${r.cutoff ?? '?'}: ${s.not_remitted} đơn đã giao chưa đối soát (${vn(dec(s.not_remitted_amount))}), ${s.in_transit} đơn chưa giao xong. ${s.errors} lỗi, ${s.warnings} cảnh báo.${s.checks_not_run.length ? ` Chưa chạy: ${s.checks_not_run.join(', ')}.` : ''}`);
  for (const f of r.issues.filter((x) => x.level === 'error')) console.log(`  ${f.message}`);
  console.log(`Kết quả: ${resolve(out, 'doi-soat-cod.xlsx')}`);
  return 0;
}

if (process.argv[1]?.endsWith('cod-recon.mjs')) process.exitCode = main(process.argv.slice(2));
