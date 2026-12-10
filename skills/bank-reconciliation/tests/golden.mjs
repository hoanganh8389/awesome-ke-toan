// Golden cases. Expected values computed by hand when the synthetic fixtures were designed.
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { reconcile } from '../scripts/reconcile.mjs';

const dir = join(dirname(fileURLToPath(import.meta.url)), '..', 'examples', 'input');
export const fixtures = ['sao-ke-mau.csv', 'so-tien-gui-mau.csv', 'cau-hinh.json'].map((n) => join(dir, n));
const bank = () => readFileSync(fixtures[0], 'utf8');
const book = () => readFileSync(fixtures[1], 'utf8');
const cfg = { windowDays: 3, bankOpening: '50000000', bookOpening: '50000000' };
const main = () => reconcile(bank(), book(), cfg);
const pair = (r, b) => r.matches.find((m) => m.bank_ids.includes(b));

export const cases = [
  { id: 'BR-01', title: 'Khớp theo số chứng từ trong nội dung chuyển khoản', critical: true, run: main, checks: [
    ['FT002 ↔ PC0012 high', (r) => `${pair(r, 'bank-L3')?.book_ids}|${pair(r, 'bank-L3')?.confidence}`, 'book-L3|high'],
  ] },
  { id: 'BR-02', title: 'Khớp số tiền + ngày (lệch 1 ngày)', critical: true, run: main, checks: [
    ['lương', (r) => `${pair(r, 'bank-L8')?.book_ids}|${pair(r, 'bank-L8')?.confidence}`, 'book-L8|medium'],
  ] },
  { id: 'BR-03', title: '1 giao dịch ngân hàng = 2 phiếu thu (1:n), không lẫn tổ hợp có hàng mơ hồ', critical: true, run: main, checks: [
    ['FT003 ↔ BC002+BC003', (r) => `${pair(r, 'bank-L4')?.type}|${pair(r, 'bank-L4')?.book_ids}`, '1:2|book-L4,book-L5'],
  ] },
  { id: 'BR-04', title: 'Hai khoản bằng tiền cùng ngày: để người chọn, không tự ghép', critical: true, run: main, checks: [
    ['1 nhóm mơ hồ 2x2', (r) => r.ambiguous.map((a) => `${a.bank_ids}|${a.book_ids}`).join(';'), 'bank-L5,bank-L6|book-L6,book-L7'],
  ] },
  { id: 'BR-05', title: 'Phí, lãi, khoản lệch ngày, khoản chưa báo nợ thành ngoại lệ đúng loại', critical: true, run: main, checks: [
    ['ngoại lệ', (r) => r.exceptions.map((e) => `${e.id}:${e.category}`).join(','), 'bank-L7:bank_fee_not_booked,bank-L9:bank_not_in_book,bank-L10:interest_not_booked,book-L9:book_not_in_bank,book-L10:book_not_in_bank'],
    ['gợi ý lệch ngày', (r) => /book-L9 \(2026-11-20\)/.test(r.exceptions.find((e) => e.id === 'bank-L9').suggestion), true],
  ] },
  { id: 'BR-06', title: 'Bất biến: mỗi giao dịch đúng một nhóm; số dư sao kê khớp từng dòng', critical: true, run: main, checks: [
    ['đếm một lần', (r) => r.summary.every_transaction_counted_once, true],
    ['không lỗi', (r) => r.issues.length, 0],
    ['cuối kỳ NH', (r) => r.balances.bank.closing, '61502250'],
    ['cuối kỳ sổ', (r) => r.balances.book.closing, '54510000'],
  ] },
  { id: 'BR-07', title: 'Bảng đối chiếu: chênh lệch 6.992.250 giải thích hết', critical: true, run: main, checks: [
    ['chênh lệch', (r) => r.reconciliation_statement.difference, '6992250'],
    ['chưa giải thích', (r) => r.reconciliation_statement.unexplained, '0'],
  ] },
  { id: 'BR-08', title: 'Sao kê sai số dư một dòng bị phát hiện', critical: true, run: () => reconcile(bank().replace('66.310.000', '66.300.000'), book(), cfg), checks: [
    ['lỗi số dư', (r) => r.issues.filter((i) => i.code === 'BALANCE_ROW_MISMATCH').map((i) => i.id).join(','), 'bank-L4'],
  ] },
  { id: 'BR-12', title: 'Sao kê thiếu một dòng giao dịch: báo đúng một lần tại chỗ hở', critical: true, run: () => reconcile(bank().split(/\r?\n/).filter((l) => !l.includes('FT004')).join('\n'), book(), cfg), checks: [
    ['một lỗi số dư', (r) => r.issues.filter((i) => i.code === 'BALANCE_ROW_MISMATCH').map((i) => i.id).join(','), 'bank-L5'],
  ] },
  { id: 'BR-09', title: 'Sổ dùng cột PS Nợ/PS Có: Nợ TK 112 = tiền vào', critical: true, run: () => reconcile(bank(), book().replace('Thu,Chi', 'PS Nợ,PS Có'), cfg), checks: [
    ['kết quả như cột Thu/Chi', (r) => `${r.summary.book.matched}|${r.reconciliation_statement.unexplained}`, '5|0'],
  ] },
  { id: 'BR-10', title: 'Sao kê một cột số tiền có dấu', critical: false, run: () => reconcile('Ngày,Nội dung,Số tiền\n02/11/2026,KH A,18150000\n03/11/2026,TT PC0012,-6840000\n', book(), {}), checks: [
    ['khớp 2', (r) => r.summary.bank.matched, 2],
  ] },
  { id: 'BR-11', title: 'Thiếu cột số tiền: dừng với lỗi rõ', critical: true, run: () => reconcile('Ngày,Nội dung\n02/11/2026,x\n', book(), {}), checks: [
    ['lỗi cột', (r) => r.issues.some((i) => i.code === 'COLUMN_NOT_FOUND'), true],
  ] },
];
