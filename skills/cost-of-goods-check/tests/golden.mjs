// Golden cases. Expected values were computed by hand from the synthetic ledger before running.
// HH01: opening 10 × 50,000; in 20 × 55,000 and 10 × 60,000; out 15 then 20.
//   bình quân cuối kỳ 2,200,000 / 40 = 55,000 → 825,000 + 1,100,000
//   bình quân tức thời 1,600,000 / 30 → 800,000; then 1,400,000 / 25 = 56,000 → 1,120,000
//   FIFO 10 × 50,000 + 5 × 55,000 = 775,000; 15 × 55,000 + 5 × 60,000 = 1,125,000
// HH02: in 3 for 100,000, out 1 + 2 → 33,333 + 66,667 (last issue takes the rest); booked 66,666 leaves 1 đồng.
// HH03: opening 5 × 300,000, in 5 × 3,100,000 (gõ nhầm ×10), out 6: bình quân 10,200,000; FIFO 1,500,000 + 3,100,000.
// HH04: out 4 before any stock, in 10 × 40,000, out 3 booked 150,000 (50,000 / gói).
// Bình quân cuối kỳ: ghi sổ 12,374,999; tính lại 12,505,000; chênh −130,001.
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';
import { checkCosts, allowedGap } from '../scripts/costcheck.mjs';
import { sheets } from '../scripts/check-cogs.mjs';
import { xlsx } from '../scripts/_lib/xlsx.mjs';
import { dec, str } from '../scripts/_lib/decimal.mjs';

const dir = join(dirname(fileURLToPath(import.meta.url)), '..', 'examples', 'input');
const LEDGER = join(dir, 'so-chi-tiet-vthh-mau.csv');
export const fixtures = [LEDGER];
const ledger = () => readFileSync(LEDGER, 'utf8');
const run = (method, extra = {}) => checkCosts(ledger(), { method, ...extra });
const item = (r, code) => r.items.find((i) => i.code === code);
const doc = (r, d) => { const l = r.issue_lines.find((x) => x.doc === d); return `${l.expected}|${l.difference}|${l.status}`; };
const codes = (r) => r.issues.map((i) => i.code);
const thrown = (f) => { try { f(); return 'không lỗi'; } catch (e) { return e.code; } };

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
  { id: 'CG-01', title: 'Bình quân cuối kỳ: giá xuất tính lại từng phiếu, tổng chênh lệch đúng phép tính tay', critical: true, run: () => run('binh-quan-cuoi-ky'), checks: [
    ['phiếu', (r) => ['PX01', 'PX02', 'PX03', 'PX04', 'PX05', 'PX06', 'PX07'].map((d) => doc(r, d)), ['825000|0|khop', '1100000|0|khop', '33333|0|khop', '66667|-1|khop', '10200000|0|khop', '160000|-160000|lech', '120000|30000|lech']],
    ['tổng', (r) => [r.summary.cogs_booked_all, r.summary.cogs_expected, r.summary.cogs_difference, r.summary.complete], ['12374999', '12505000', '-130001', true]],
    ['đơn giá kỳ HH01', (r) => item(r, 'HH01').period_unit_cost, '55000'],
    ['bất biến', (r) => r.invariants, { no_residue_when_empty: true, lines_sum_to_items: true }],
  ] },
  { id: 'CG-02', title: 'Bình quân tức thời: đơn giá mới sau mỗi lần nhập; tồn âm thì không tính lại mã đó', critical: true, run: () => run('binh-quan-tuc-thoi'), checks: [
    ['HH01', (r) => [doc(r, 'PX01'), doc(r, 'PX02'), item(r, 'HH01').close_expected], ['800000|25000|lech', '1120000|-20000|lech', '280000']],
    ['HH04 không tính được', (r) => [item(r, 'HH04').status, doc(r, 'PX07'), codes(r).includes('NOT_RECOMPUTABLE')], ['khong-tinh-duoc', 'null|null|khong-tinh-duoc', true]],
    ['báo chưa đầy đủ', (r) => [r.summary.complete, r.summary.cogs_expected, r.summary.cogs_booked_all], [false, '12220000', '12374999']],
  ] },
  { id: 'CG-03', title: 'FIFO: lấy từ lô cũ nhất; lô bị gõ nhầm giá cho chênh lệch lớn', critical: true, run: () => run('fifo'), checks: [
    ['HH01', (r) => [doc(r, 'PX01'), doc(r, 'PX02'), item(r, 'HH01').close_expected], ['775000|50000|lech', '1125000|-25000|lech', '300000']],
    ['HH03', (r) => doc(r, 'PX05'), '4600000|5600000|lech'],
  ] },
  { id: 'CG-04', title: 'Ngoại lệ không phụ thuộc phương pháp: giá trị treo, giá nhập nhảy, xuất trước nhập, xuất giá 0, đơn giá xuất ngoài khoảng', critical: true, run: () => run('binh-quan-cuoi-ky'), checks: [
    ['HH02 treo 1 đồng', (r) => [item(r, 'HH02').close_qty, item(r, 'HH02').close_booked, item(r, 'HH02').close_expected, item(r, 'HH02').flags], ['0', '1', '0', ['RESIDUAL_VALUE']]],
    ['HH03', (r) => item(r, 'HH03').flags, ['PRICE_JUMP']],
    ['HH04', (r) => item(r, 'HH04').flags.sort(), ['ISSUE_COST_MISMATCH', 'ISSUE_PRICE_OUT_OF_RANGE', 'NEGATIVE_AT_TIME', 'ZERO_COST_ISSUE']],
    ['ngày trong câu báo', (r) => r.issues.find((i) => i.code === 'NEGATIVE_AT_TIME').message.includes('06/11/2026'), true],
    ['dòng Cộng bỏ qua', (r) => r.summary.items, 4],
  ] },
  { id: 'CG-05', title: 'Có cột Kho: mỗi mã × kho tính riêng', critical: false, run: () => checkCosts('Mã hàng,Kho,Ngày CT,Số CT,SL nhập,Tiền nhập,SL xuất,Tiền xuất\nA,K1,01/11/2026,N1,10,100.000,,\nA,K2,01/11/2026,N2,10,200.000,,\nA,K1,05/11/2026,X1,,,5,50.000\nA,K2,05/11/2026,X2,,,5,100.000\n', { method: 'binh-quan-cuoi-ky' }), checks: [
    ['theo kho', (r) => r.items.map((i) => `${i.warehouse}|${i.period_unit_cost}|${i.status}`), ['K1|10000|khop', 'K2|20000|khop']],
    ['ghi chú', (r) => r.summary.by_warehouse, true],
  ] },
  { id: 'CG-06', title: 'Tồn đầu ở cột riêng; nhập không giá trị được cảnh báo; lần xuất hết tồn lấy toàn bộ giá trị', critical: true,
    run: () => checkCosts('Mã hàng,Ngày CT,Số CT,Diễn giải,SL tồn đầu,Giá trị tồn đầu,SL nhập,Tiền nhập,SL xuất,Tiền xuất\nB,,,,4,200.000,,,,\nB,02/11/2026,N1,Hàng tặng kèm,,,2,0,,\nB,03/11/2026,X1,Xuất bán,,,,,6,200.000\n', { method: 'binh-quan-cuoi-ky' }), checks: [
    ['B', (r) => [r.items[0].open_qty, r.items[0].out_expected, r.items[0].close_expected, r.items[0].status], ['4', '200000', '0', 'khop']],
    ['cảnh báo', (r) => codes(r), ['INBOUND_NO_VALUE']],
  ] },
  { id: 'CG-07', title: 'Cùng ngày: theo thứ tự dòng (xuất trước nhập là tồn âm); ngày sai bị loại và mã ghi chưa đầy đủ', critical: true,
    run: () => checkCosts('Mã hàng,Ngày CT,Số CT,SL nhập,Tiền nhập,SL xuất,Tiền xuất\nD,01/11/2026,X1,,,1,10.000\nD,01/11/2026,N1,1,10.000,,\nE,31/11/2026,N2,1,5.000,,\n', { method: 'binh-quan-cuoi-ky' }), checks: [
    ['D tồn âm', (r) => r.items.find((i) => i.code === 'D').flags, ['NEGATIVE_AT_TIME']],
    ['E ngày sai', (r) => [codes(r).includes('BAD_DATE'), r.items.find((i) => i.code === 'E').status], [true, 'khong-tinh-duoc']],
  ] },
  { id: 'CG-08', title: 'Ngưỡng làm tròn: ½ đồng × số lượng, tối thiểu 1 đồng', critical: true, run: () => [allowedGap(dec('1')), allowedGap(dec('10')), allowedGap(dec('0.5'))].map((v) => str(v)), checks: [
    ['ngưỡng', (r) => r, ['1', '5', '1']],
  ] },
  { id: 'CG-09', title: 'Ngưỡng nhảy giá do người dùng đặt', critical: false, run: () => run('binh-quan-cuoi-ky', { priceJumpPct: '1000' }), checks: [
    ['không còn cảnh báo', (r) => codes(r).includes('PRICE_JUMP'), false],
  ] },
  { id: 'CG-10', title: 'Thiếu phương pháp / sai phương pháp / thiếu cột: dừng với mã lỗi rõ, không tự chọn phương pháp', critical: true, run: () => [
    thrown(() => checkCosts(ledger(), {})), thrown(() => checkCosts(ledger(), { method: 'lifo' })), thrown(() => checkCosts('Mã hàng,Ngày CT\nA,01/11/2026\n', { method: 'fifo' })),
  ], checks: [
    ['mã lỗi', (r) => r, ['METHOD_REQUIRED', 'METHOD_REQUIRED', 'COLUMN_NOT_FOUND']],
  ] },
  { id: 'CG-11', title: 'File Excel: các sheet, ngày là ô ngày, chênh lệch là số', critical: false, run: () => { const sh = sheets(run('binh-quan-cuoi-ky')); return { sh, buf: xlsx(sh) }; }, checks: [
    ['sheet', ({ sh }) => sh.map((s) => s.name), ['Tong hop', 'Theo ma hang', 'Phieu xuat', 'Loi']],
    ['ô số chênh lệch HH04', ({ buf }) => /<v>-130000<\/v>/.test(unzipEntry(buf, 'xl/worksheets/sheet2.xml')), true],
    ['ô ngày', ({ buf }) => /<c r="B2" s="2"><v>\d+<\/v>/.test(unzipEntry(buf, 'xl/worksheets/sheet3.xml')), true],
  ] },
];
