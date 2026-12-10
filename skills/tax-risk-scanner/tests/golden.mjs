// Golden cases. Sample period 11/2026, company MST 0000000009, cash threshold 15.000.000 = a SAMPLE value typed by the
// user (not a rule). Every book row is placed to raise one sign, worked by hand:
//   error  R02 88 (not on portal 05–25/11) · R04 55 (booked, replaced) · R05 12 (2.200.000 vs 2.420.000)
//          R06 seller 0000000010 "ngừng hoạt động" · R10 input VAT return 5.880.000 vs book 5.980.000 · R12 101 under PN-1101 + PN-1107
//   warning R01 PC-1105 no invoice · R03 61, 301 on portal not booked · R07 88 19.800.000 cash · R08 PN-1103 80.000 vs 800.000 × 8% = 64.000
//          R11 02/11 POS 2.750.000 vs invoices 2.200.000
//   info   R09 290 dated 28/10 booked 03/11
// Book input VAT = 1.650.000 + 300.000 + 80.000 + 1.800.000 + 200.000 + 1.650.000 + 100.000 + 200.000 = 5.980.000.
// Output side: return 4.500.000 + 450.000 = 4.950.000 = invoices 1.100.000 + 2.200.000 + 1.650.000 → no sign.
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFileSync, readdirSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';
import { scan, CHECKS } from '../scripts/scan.mjs';
import { sheets } from '../scripts/scan-tax-risk.mjs';
import { xlsx } from '../scripts/_lib/xlsx.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const dir = join(root, 'examples', 'input');
const F = { book: 'so-mua-vao-11-2026.csv', portal: 'hoa-don-mua-vao-cong-11-2026.csv', sales: 'hoa-don-ban-ra-11-2026.csv', revenue: 'doanh-thu-pos-11-2026.csv', statuses: 'trang-thai-mst-ncc.csv', taxReturn: 'to-khai-11-2026.csv' };
export const fixtures = Object.values(F).map((f) => join(dir, f));
const rd = (f) => readFileSync(join(dir, f), 'utf8');
const buf = (f) => [{ name: f, data: readFileSync(join(dir, f)) }];
const OPTS = { period: '11/2026', ownTax: '0000000009', cashThreshold: '15.000.000' };
const all = (over = {}, opts = OPTS) => scan({ book: rd(F.book), portal: buf(F.portal), sales: buf(F.sales), revenue: rd(F.revenue), statuses: rd(F.statuses), taxReturn: rd(F.taxReturn), ...over }, opts);
const ids = (r) => r.findings.map((f) => [f.check, f.level]);
const of = (r, id) => r.findings.filter((f) => f.check === id);
const thrown = (f) => { try { f(); return 'không lỗi'; } catch (e) { return e.code; } };
const BH = 'Ngày hạch toán,Số chứng từ,Diễn giải,Tiền hàng,Thuế suất,Thuế GTGT,Tổng thanh toán,Ký hiệu mẫu số,Ký hiệu hóa đơn,Số hóa đơn,Ngày hóa đơn,MST người bán,Hình thức thanh toán\n';

function unzipEntry(b, wanted) {
  let p = 0;
  while (b.readUInt32LE(p) === 0x04034b50) {
    const cs = b.readUInt32LE(p + 18); const nl = b.readUInt16LE(p + 26); const xl = b.readUInt16LE(p + 28);
    const name = b.toString('utf8', p + 30, p + 30 + nl); const s = p + 30 + nl + xl;
    if (name === wanted) return inflateRawSync(b.subarray(s, s + cs)).toString('utf8');
    p = s + cs;
  }
  return null;
}

export const cases = [
  { id: 'TR-01', title: 'Đủ dữ liệu: 13 dấu hiệu (6 lỗi, 6 cảnh báo, 1 thông tin), 12/12 kiểm tra đã chạy', critical: true, run: () => all(), checks: [
    ['tổng', (r) => [r.summary.findings, r.summary.by_level, r.summary.checks_ran], [13, { error: 6, warning: 6, info: 1 }, 12]],
    ['dấu hiệu', ids, [['R02', 'error'], ['R04', 'error'], ['R05', 'error'], ['R06', 'error'], ['R10', 'error'], ['R12', 'error'], ['R01', 'warning'], ['R03', 'warning'], ['R03', 'warning'], ['R07', 'warning'], ['R08', 'warning'], ['R11', 'warning'], ['R09', 'info']]],
  ] },
  { id: 'TR-02', title: 'Số trong từng dấu hiệu đúng như tính tay', critical: true, run: () => all(), checks: [
    ['R05', (r) => [of(r, 'R05')[0].amount, of(r, 'R05')[0].portal_amount], ['2200000', '2420000']],
    ['R08', (r) => of(r, 'R08')[0].message, 'PN-1103: thuế 80.000 đ, tiền hàng 800.000 × 8% = 64.000 đ (lệch 16.000)'],
    ['R10', (r) => of(r, 'R10').map((f) => f.amount), ['-100000']],
    ['R11', (r) => of(r, 'R11').map((f) => [f.ref, f.amount]), [['02/11/2026', '550000']]],
    ['R12', (r) => [of(r, 'R12')[0].voucher, of(r, 'R12')[0].vat], ['PN-1101, PN-1107', '3300000']],
    ['R03', (r) => of(r, 'R03').map((f) => f.invoice), ['0000000002 1C26TBB/61', '0000000005 1C26TEE/301']],
  ] },
  { id: 'TR-03', title: 'Chỉ có sổ: chỉ 4 kiểm tra chạy, các kiểm tra khác ghi rõ thiếu gì (không coi là "không có rủi ro")', critical: true, run: () => scan({ book: rd(F.book) }, { period: '11/2026' }), checks: [
    ['đã chạy', (r) => r.checks.filter((c) => c.ran).map((c) => c.id), ['R01', 'R08', 'R09', 'R12']],
    ['thiếu', (r) => r.checks.find((c) => c.id === 'R11').missing, ['doanh thu bán hàng (POS)', 'danh sách hóa đơn bán ra']],
    ['dấu hiệu', (r) => ids(r).map((x) => x[0]), ['R12', 'R01', 'R08', 'R09']],
  ] },
  { id: 'TR-04', title: 'Không có ngưỡng thì R07 không chạy; ngưỡng do người dùng nhập, bằng ngưỡng thì báo', critical: true, run: () => ({
    none: all({}, { ...OPTS, cashThreshold: undefined }), equal: all({}, { ...OPTS, cashThreshold: '19800000' }), above: all({}, { ...OPTS, cashThreshold: '19800001' }) }), checks: [
    ['không ngưỡng', ({ none }) => [none.checks.find((c) => c.id === 'R07').ran, of(none, 'R07').length], [false, 0]],
    ['bằng / trên', ({ equal, above }) => [of(equal, 'R07').length, of(above, 'R07').length], [1, 0]],
  ] },
  { id: 'TR-05', title: 'Hình thức thanh toán: "Tiền mặt", "TM" là tiền mặt; "TM/CK", "Chuyển khoản" không phải', critical: false, run: () => scan({ book: `${BH}01/11/2026,A,x,10,,,100,1,C26TAA,1,01/11/2026,0000000001,Tiền mặt\n01/11/2026,B,x,10,,,100,1,C26TAA,2,01/11/2026,0000000001,TM\n01/11/2026,C,x,10,,,100,1,C26TAA,3,01/11/2026,0000000001,TM/CK\n01/11/2026,D,x,10,,,100,1,C26TAA,4,01/11/2026,0000000001,Chuyển khoản\n` }, { cashThreshold: '100' }), checks: [
    ['R07', (r) => of(r, 'R07').map((f) => f.voucher), ['A', 'B']],
  ] },
  { id: 'TR-06', title: 'Một hóa đơn tách nhiều dòng cùng chứng từ không bị coi là hạch toán trùng', critical: true, run: () => scan({ book: `${BH}01/11/2026,PN-1,hàng A,100,10%,10,110,1,C26TAA,5,01/11/2026,0000000001,CK\n01/11/2026,PN-1,hàng B,200,10%,20,220,1,C26TAA,5,01/11/2026,0000000001,CK\n02/11/2026,PN-2,hàng A,100,10%,10,110,1,C26TAA,6,02/11/2026,0000000001,CK\n02/11/2026,PN-3,hàng A,100,10%,10,110,1,C26TAA,6,02/11/2026,0000000001,CK\n` }), checks: [
    ['R12', (r) => of(r, 'R12').map((f) => [f.invoice, f.voucher]), [['0000000001 1C26TAA/6', 'PN-2, PN-3']]],
  ] },
  { id: 'TR-07', title: 'R02 chỉ xét hóa đơn trong khoảng ngày của danh sách cổng (hóa đơn tháng 10 không bị báo "không có trên cổng")', critical: true, run: () => all(), checks: [
    ['290 không ở R02', (r) => of(r, 'R02').some((f) => f.invoice.includes('/290')), false],
    ['R02', (r) => of(r, 'R02').map((f) => f.invoice), ['0000000008 1C26TKK/88']],
  ] },
  { id: 'TR-08', title: 'R06: chỉ trạng thái rủi ro của người bán có trong sổ; "đang hoạt động" không báo', critical: true, run: () => all({ statuses: `${rd(F.statuses)}0000000099,Không có trong sổ,Ngừng hoạt động,mẫu,01/12/2026\n` }), checks: [
    ['R06', (r) => of(r, 'R06').map((f) => [f.invoice, f.vat]), [['0000000010 1C26TLL/12', '200000']]],
  ] },
  { id: 'TR-09', title: 'Tờ khai: phần đầu ra khớp hóa đơn thì không báo; khai doanh thu khác thì báo', critical: true, run: () => ({ ok: all(), bad: all({ taxReturn: 'Chỉ tiêu,Số tiền\nDoanh thu bán ra chịu thuế,5.000.000\nThuế GTGT đầu ra,500.000\n' }) }), checks: [
    ['khớp', ({ ok }) => of(ok, 'R10').length, 1],
    ['lệch', ({ bad }) => of(bad, 'R10').map((f) => f.amount), ['550000']],
  ] },
  { id: 'TR-10', title: 'Hóa đơn bán ra nhiều hơn doanh thu trong ngày: chỉ là thông tin', critical: false, run: () => all({ revenue: 'Ngày,Doanh thu\n01/11/2026,1.000.000\n02/11/2026,2.200.000\n03/11/2026,1.650.000\n' }), checks: [
    ['R11', (r) => of(r, 'R11').map((f) => [f.level, f.amount]), [['info', '-100000']]],
  ] },
  { id: 'TR-11', title: 'Lọc theo kỳ: dòng hạch toán ngoài kỳ không được xét', critical: false, run: () => scan({ book: `${BH}01/11/2026,PN-1,x,100,,,100,,,,,,CK\n01/12/2026,PN-2,y,100,,,100,,,,,,CK\n` }, { period: '11/2026' }), checks: [
    ['dòng', (r) => [r.summary.book_rows, of(r, 'R01').map((f) => f.voucher)], [1, ['PN-1']]],
  ] },
  { id: 'TR-12', title: 'Không có điều luật, văn bản, thuế suất mặc định hay ngưỡng theo luật trong skill (luật AGENTS.md)', critical: true, run: () => {
    const files = ['SKILL.md', 'README.vi.md', 'PROMPT.md', 'references/method.md', 'scripts/scan.mjs', 'scripts/scan-tax-risk.mjs'];
    const bad = /\b(Điều|Khoản)\s+\d+|(Nghị định|Thông tư|Luật|Quyết định)\s+(số\s+)?\d+|\b(NĐ|TT|QĐ)[- ]?\d+\/\d{4}|20\.000\.000|20 triệu|hạn nộp (là|chậm nhất)/i;
    return files.map((f) => [f, bad.exec(readFileSync(join(root, f), 'utf8'))?.[0] ?? null]).filter(([, m]) => m);
  }, checks: [
    ['không có', (r) => r, []],
  ] },
  { id: 'TR-13', title: 'Thiếu sổ / kỳ sai / thiếu cột / ngưỡng sai: dừng với mã lỗi rõ', critical: true, run: () => [
    thrown(() => scan({})), thrown(() => scan({ book: rd(F.book) }, { period: '2026-11' })), thrown(() => scan({ book: 'A,B\n1,2\n' })),
    thrown(() => scan({ book: rd(F.book) }, { cashThreshold: 'nhiều' })), thrown(() => scan({ book: rd(F.book), statuses: 'Tên\nx\n' })),
  ], checks: [
    ['mã', (r) => r, ['NO_DATA', 'USAGE', 'COLUMN_NOT_FOUND', 'USAGE', 'COLUMN_NOT_FOUND']],
  ] },
  { id: 'TR-14', title: 'File Excel: 4 sheet; dấu hiệu có cột Người xử lý / Kết luận; bảng 12 kiểm tra', critical: false, run: () => { const sh = sheets(all()); return { sh, b: xlsx(sh) }; }, checks: [
    ['sheet', ({ sh }) => sh.map((s) => s.name), ['Tong hop', 'Kiem tra', 'Dau hieu', 'Loi']],
    ['dòng', ({ sh }) => [sh[1].rows.length, sh[2].rows.length, sh[2].columns.includes('Kết luận')], [CHECKS.length, 13, true]],
    ['trong file', ({ b }) => unzipEntry(b, 'xl/worksheets/sheet3.xml').includes('ngừng hoạt động'), true],
  ] },
];
