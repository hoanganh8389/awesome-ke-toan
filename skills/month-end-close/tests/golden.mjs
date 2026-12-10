// Golden cases. Trial balance 11/2026 was built by hand to tie to the results the other skills produce on their own
// examples: TK 112 closing 54,510,000 = bank-reconciliation book closing; TK 131 net 43,000,000 = receivable-aging
// control; TK 152 900,000 and 156 28,350,000 = ledger figures used in inventory-reconciliation.
// Totals: opening 186,000,000; movements 717,240,000; closing 202,400,000 (each Nợ = Có).
// Deliberate blockers: 642 left 1,200,000; opening 152 / 156 differ from October by −50,000 / +50,000;
// stock book vs ledger 156 −50,000 and a negative stock item; 2 issue vouchers off; 3 invoice errors.
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFileSync, readdirSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';
import { closeBoard } from '../scripts/close.mjs';
import { sheets } from '../scripts/close-month.mjs';
import { xlsx } from '../scripts/_lib/xlsx.mjs';
import { reconcileStock } from '../../inventory-reconciliation/scripts/stockrecon.mjs';
import { age } from '../../receivable-aging/scripts/aging.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const dir = join(here, '..', 'examples', 'input');
const TB = join(dir, 'bang-can-doi-phat-sinh-11-2026.csv');
const PRIOR = join(dir, 'bang-can-doi-phat-sinh-10-2026.csv');
const CONF = join(dir, 'xac-nhan-mau.csv');
const RES = join(dir, 'ket-qua');
const resultFiles = readdirSync(RES).sort().map((f) => join(RES, f));
export const fixtures = [TB, PRIOR, CONF, ...resultFiles];
const rd = (f) => readFileSync(f, 'utf8');
const results = () => resultFiles.map((f) => ({ name: f.split(/[\\/]/).pop(), json: rd(f) }));
const main = (extra = {}) => closeBoard(rd(TB), { priorTbText: rd(PRIOR), results: results(), confirmationsText: rd(CONF), period: '11/2026', ...extra });
const st = (r) => Object.fromEntries(r.items.map((i) => [i.id, i.status]));
const item = (r, id) => r.items.find((i) => i.id === id);
const codes = (r) => r.issues.map((i) => i.code);
const thrown = (f) => { try { f(); return 'không lỗi'; } catch (e) { return e.code; } };
// A clean, balanced small trial balance: 111 10 → 15; 411 Có 10; sale 5 closed through 911 to 421.
const H = 'Số hiệu TK,Tên tài khoản,Dư Nợ đầu kỳ,Dư Có đầu kỳ,PS Nợ,PS Có,Dư Nợ cuối kỳ,Dư Có cuối kỳ\n';
const CLEAN = `${H}111,Tiền mặt,10,,5,,15,\n411,Vốn,,10,,,,10\n421,Lợi nhuận,,,,5,,5\n511,Doanh thu,,,5,5,,\n911,Kết quả,,,5,5,,\n`;
const CLEAN_PRIOR = 'Số hiệu TK,Dư Nợ cuối kỳ,Dư Có cuối kỳ\n111,10,\n411,,10\n';
const ALL_CONF = 'Mã mục,Trạng thái,Người xác nhận,Ngày\n' + ['M01', 'M02', 'M03', 'M04', 'M05', 'M06'].map((m) => `${m},đã xong,Kế toán trưởng (mẫu),30/11/2026`).join('\n') + '\n' + ['K08', 'K09', 'K10', 'K11', 'K12'].map((k) => `${k},không áp dụng,Kế toán trưởng (mẫu),30/11/2026`).join('\n') + '\n';

function unzipEntry(buf, wanted) {
  let p = 0;
  while (buf.readUInt32LE(p) === 0x04034b50) {
    const cs = buf.readUInt32LE(p + 18); const nl = buf.readUInt16LE(p + 26); const xl = buf.readUInt16LE(p + 28);
    const name = buf.toString('utf8', p + 30, p + 30 + nl); const s = p + 30 + nl + xl;
    if (name === wanted) return inflateRawSync(buf.subarray(s, s + cs)).toString('utf8');
    p = s + cs;
  }
  return null;
}

export const cases = [
  { id: 'ME-01', title: 'Tháng mẫu: trạng thái từng mục và kết luận "chưa thể khóa sổ" với đúng 5 vướng mắc', critical: true, run: () => main(), checks: [
    ['trạng thái', (r) => st(r), { K01: 'dat', K02: 'dat', K03: 'chua-dat', K04: 'dat', K05: 'dat', K06: 'chua-dat', K07: 'can-xem', K08: 'dat', K09: 'chua-dat', K10: 'chua-dat', K11: 'dat', K12: 'chua-dat', M01: 'da-xac-nhan', M02: 'can-xac-nhan', M03: 'da-xac-nhan', M04: 'khong-ap-dung', M05: 'can-xem', M06: 'can-xac-nhan' }],
    ['kết luận', (r) => [r.readiness, r.blockers.map((b) => b.slice(0, 3))], ['chua-the-khoa', ['K03', 'K06', 'K09', 'K10', 'K12']]],
    ['tổng', (r) => r.summary.totals, { open: { no: '186000000', co: '186000000' }, movement: { no: '717240000', co: '717240000' }, close: { no: '202400000', co: '202400000' } }],
  ] },
  { id: 'ME-02', title: 'Số dư đầu kỳ so với kỳ trước ở cấp tài khoản tổng hợp (kỳ trước chỉ có TK con 1121 không báo nhầm)', critical: true, run: () => main(), checks: [
    ['K03', (r) => item(r, 'K03').findings, ['TK 152: đầu kỳ này 1000000, cuối kỳ trước 1050000 (lệch -50000)', 'TK 156: đầu kỳ này 25000000, cuối kỳ trước 24950000 (lệch 50000)']],
  ] },
  { id: 'ME-03', title: 'Kết chuyển chưa hết, thuế GTGT chưa khấu trừ, số liệu đối chiếu khớp bảng cân đối', critical: true, run: () => main(), checks: [
    ['K06', (r) => item(r, 'K06').findings, ['TK 642 Chi phí quản lý kinh doanh: còn Nợ 1200000']],
    ['K07', (r) => item(r, 'K07').findings[0].includes('chưa khấu trừ 2000000'), true],
    ['K08 ngân hàng khớp 112', (r) => item(r, 'K08').evidence, '1 bảng đối chiếu; số dư sổ 54510000; TK 112 54510000'],
    ['K11 tuổi nợ khớp 131 (Nợ 44.700.000 − Có 1.700.000)', (r) => [item(r, 'K11').status, item(r, 'K11').evidence], ['dat', 'TK 131 trên bảng cân đối 43000000']],
    ['K09 kho', (r) => item(r, 'K09').findings.map((f) => f.split(': ')[1].slice(0, 12)), ['TK 156 sổ kh', 'chênh lệch k', 'sổ kho có mã']],
  ] },
  { id: 'ME-04', title: 'Bảng không cân và số dư một tài khoản cộng dồn sai: chưa đạt', critical: true,
    run: () => closeBoard(`${H}111,Tiền mặt,10,,5,,16,\n411,Vốn,,10,,5,,15\n`), checks: [
    ['K01', (r) => [item(r, 'K01').status, item(r, 'K01').findings], ['chua-dat', ['Số dư cuối kỳ lệch 1']]],
    ['K02', (r) => item(r, 'K02').findings, ['TK 111: tính ra 15, bảng ghi 16 (Nợ − Có)']],
  ] },
  { id: 'ME-05', title: 'Dư sai bên: tiền mặt dư Có, hao mòn dư Nợ (chỉ xét tài khoản chi tiết nhất)', critical: true,
    run: () => closeBoard(`${H}111,Tiền mặt,,,,3,,3\n1111,Tiền mặt VND,,,,3,,3\n214,Hao mòn,,,2,,2,\n411,Vốn,,,1,,1,\n`), checks: [
    ['K04', (r) => item(r, 'K04').findings, ['TK 1111 Tiền mặt VND: Tiền mặt dư Có (âm quỹ) 3']],
    ['K05', (r) => item(r, 'K05').findings, ['TK 214 Hao mòn: Hao mòn TSCĐ dư Nợ 2']],
  ] },
  { id: 'ME-06', title: 'Không có kỳ trước, không có kết quả đối chiếu, không có xác nhận: "chưa đủ thông tin", không coi là đạt', critical: true, run: () => closeBoard(CLEAN), checks: [
    ['kết luận', (r) => r.readiness, 'chua-du-thong-tin'],
    ['chưa có dữ liệu', (r) => r.items.filter((i) => i.status === 'chua-co-du-lieu').map((i) => i.id), ['K03', 'K08', 'K09', 'K10', 'K11', 'K12']],
    ['cần xác nhận', (r) => r.summary['can-xac-nhan'], 6],
  ] },
  { id: 'ME-07', title: 'Đủ xác nhận có tên người và "không áp dụng" cho mục đối chiếu không có: đủ điều kiện; mục tự động không xác nhận tay được', critical: true,
    run: () => [closeBoard(CLEAN, { priorTbText: CLEAN_PRIOR, confirmationsText: ALL_CONF, period: '11/2026' }), closeBoard(CLEAN, { priorTbText: CLEAN_PRIOR, confirmationsText: `${ALL_CONF}K06,đã xong,Ai đó,30/11/2026\nM02,xong rồi,Ai đó,30/11/2026\n`, period: '11/2026' })], checks: [
    ['đủ điều kiện', ([r]) => [r.readiness, r.summary['khong-ap-dung'], r.summary['da-xac-nhan']], ['du-dieu-kien', 5, 6]],
    ['bỏ qua xác nhận sai', ([, r]) => codes(r).sort(), ['CONFIRMATION_IGNORED', 'CONFIRMATION_STATUS']],
  ] },
  { id: 'ME-08', title: 'Kết quả đối chiếu khác kỳ, ngày tính tuổi nợ không phải cuối kỳ, số dư không khớp bảng cân đối: cần xem', critical: true,
    run: () => closeBoard(CLEAN, { results: results().filter((x) => /ngan-hang|tuoi-no/.test(x.name)), period: '10/2026' }), checks: [
    ['K08', (r) => [item(r, 'K08').status, item(r, 'K08').findings.filter((f) => /không nằm trong kỳ|≠ TK 112/.test(f)).length], ['can-xem', 2]],
    ['K11', (r) => [item(r, 'K11').status, item(r, 'K11').findings.filter((f) => /không phải ngày cuối kỳ|≠ bảng cân đối/.test(f)).length], ['can-xem', 2]],
  ] },
  { id: 'ME-09', title: 'File kết quả không đọc được / không phải của skill dùng cho khóa sổ: báo, bỏ qua', critical: false,
    run: () => closeBoard(CLEAN, { results: [{ name: 'hong.json', json: '{' }, { name: 'khac.json', json: '{"schema":"awesome-ke-toan/invoice-to-excel-result@1"}' }] }), checks: [
    ['lỗi', (r) => codes(r).sort(), ['RESULT_UNKNOWN', 'RESULT_UNREADABLE']],
  ] },
  { id: 'ME-10', title: 'Thiếu cột bảng cân đối / kỳ sai dạng: dừng với mã lỗi rõ', critical: true, run: () => [
    thrown(() => closeBoard('Số hiệu TK,PS Nợ\n111,1\n')), thrown(() => closeBoard(CLEAN, { period: '13/2026' })),
  ], checks: [
    ['mã lỗi', (r) => r, ['COLUMN_NOT_FOUND', 'USAGE']],
  ] },
  { id: 'ME-11', title: 'Kết quả mẫu của skill khác vẫn khớp khi chạy lại skill đó (phát hiện đổi định dạng kết quả)', critical: true, run: () => {
    const inv = join(here, '..', '..', 'inventory-reconciliation', 'examples', 'input');
    const fresh = reconcileStock({ book: rd(join(inv, 'bao-cao-ton-kho-mau.csv')), count: rd(join(inv, 'phieu-kiem-ke-mau.csv')), gl: rd(join(inv, 'so-du-tai-khoan-mau.csv')) });
    const ra = join(here, '..', '..', 'receivable-aging', 'examples', 'input', 'so-chi-tiet-131-mau.csv');
    const aging = age(rd(ra), { asOf: '30/11/2026', controlBalance: '43000000' });
    const stored = (n) => JSON.parse(rd(join(RES, n)));
    return { fresh, aging, inv: stored('doi-chieu-kho.json'), no: stored('tuoi-no.json') };
  }, checks: [
    ['kho', ({ fresh, inv }) => JSON.stringify([fresh.schema, fresh.stock_book_vs_gl, fresh.summary]) === JSON.stringify([inv.schema, inv.stock_book_vs_gl, inv.summary]), true],
    ['tuổi nợ', ({ aging, no }) => JSON.stringify([aging.schema, aging.control, aging.as_of]) === JSON.stringify([no.schema, no.control, no.as_of]), true],
  ] },
  { id: 'ME-12', title: 'File Excel: danh mục khóa sổ, bảng vướng mắc có cột người xử lý', critical: false, run: () => { const sh = sheets(main()); return { sh, buf: xlsx(sh) }; }, checks: [
    ['sheet', ({ sh }) => sh.map((s) => s.name), ['Tong hop', 'Danh muc khoa so', 'Vuong mac', 'Loi']],
    // dòng vướng mắc = phát hiện của mục chưa đạt / cần xem: K03 2 + K06 1 + K07 1 + K09 3 + K10 2 + K12 1 + M05 1 = 11
    ['vướng mắc', ({ sh }) => [sh[2].rows.length, sh[2].columns.includes('Người xử lý')], [11, true]],
    ['kết luận trong file', ({ buf }) => unzipEntry(buf, 'xl/worksheets/sheet1.xml').includes('Chưa thể khóa sổ'), true],
  ] },
];
