// Golden cases. Expected values were computed by hand from the synthetic ledger (dates counted on a
// calendar), not copied from script output. As-of date for the fixture: 30/11/2026.
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';
import { age } from '../scripts/aging.mjs';
import { sheets } from '../scripts/receivable-aging.mjs';
import { xlsx } from '../scripts/_lib/xlsx.mjs';

const dir = join(dirname(fileURLToPath(import.meta.url)), '..', 'examples', 'input');
const LEDGER = join(dir, 'so-chi-tiet-131-mau.csv');
export const fixtures = [LEDGER];
const ledger = () => readFileSync(LEDGER, 'utf8');
const main = () => age(ledger(), { asOf: '30/11/2026', controlBalance: '43.000.000' });
const H = 'Mã KH,Tên khách hàng,Ngày CT,Số CT,Diễn giải,Hạn TT,PS Nợ,PS Có,HĐ áp dụng\n';
const nonzero = (b) => Object.fromEntries(Object.entries(b).filter(([, v]) => v !== '0'));
const det = (r, code) => r.details.filter((d) => d.customer_code === code).map((d) => `${d.doc}|${d.days_past_due}|${d.bucket}|${d.open}`);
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
  // KH01 29,300,000 · KH02 8,800,000 · KH03 6,600,000 · KH04 −1,700,000 (trả trước). Mở: 44,700,000; ròng 43,000,000.
  { id: 'RA-01', title: 'Sổ 131 mẫu: tổng theo nhóm tuổi, trả trước, công nợ ròng khớp số dư 131', critical: true, run: main, checks: [
    ['nhóm tuổi', (r) => nonzero(r.totals_by_bucket), { 'chua-den-han': '3300000', 'qua-han-1-30': '26000000', 'qua-han-31-60': '2200000', 'qua-han-61-90': '8800000', 'qua-han-tren-365': '4400000' }],
    ['tổng', (r) => [r.summary.open_invoices_total, r.summary.advance_total, r.summary.net_receivable, r.summary.overdue_total], ['44700000', '1700000', '43000000', '41400000']],
    ['đối chiếu 131', (r) => r.control.matched, true],
    ['bất biến', (r) => r.invariants.buckets_equal_balance, true],
    ['dòng sau ngày tính bị loại, dòng cộng bỏ qua', (r) => ['AFTER_AS_OF', 'MISSING_CUSTOMER'].every((c) => codes(r).includes(c)), true],
  ] },
  // KH01: thu 12,000,000 trừ số dư đầu kỳ 5,000,000 rồi HD0101 7,000,000 → HD0101 còn 4,000,000.
  // Hạn 04/11 → 26 ngày; HD0102 hạn 19/11 → 11 ngày; HD0103 hạn 15/12 → −15.
  { id: 'RA-02', title: 'FIFO: tiền thu không ghi hóa đơn trừ số dư đầu kỳ rồi hóa đơn cũ nhất; số ngày quá hạn đúng lịch', critical: true, run: main, checks: [
    ['KH01', (r) => det(r, 'KH01'), ['HD0103|-15|chua-den-han|3300000', 'HD0102|11|qua-han-1-30|22000000', 'HD0101|26|qua-han-1-30|4000000']],
    ['giả định FIFO được ghi', (r) => r.assumptions.some((a) => a.includes('FIFO')), true],
  ] },
  // KH02: PT0102 ghi "HĐ áp dụng" HD0202 → HD0202 hết nợ; HD0201 hạn 11/09 → 80 ngày (19 + 31 + 30).
  // Bỏ cột chỉ định → FIFO trừ HD0201: HD0201 còn 2,200,000 (80 ngày), HD0202 6,600,000 (hạn 03/10 → 58 ngày).
  { id: 'RA-03', title: 'Khoản thu chỉ định hóa đơn được tôn trọng; không chỉ định thì FIFO cho kết quả khác', critical: true, run: () => [main(), age(ledger().replace('6.600.000,HD0202', '6.600.000,'), { asOf: '30/11/2026' })], checks: [
    ['chỉ định', ([r]) => det(r, 'KH02'), ['HD0201|80|qua-han-61-90|8800000']],
    ['FIFO', ([, r]) => det(r, 'KH02'), ['HD0202|58|qua-han-31-60|6600000', 'HD0201|80|qua-han-61-90|2200000']],
  ] },
  // KH04: đặt cọc 5,000,000 trước khi có HD0401 3,300,000 → HĐ hết nợ, trả trước 1,700,000, không vào nhóm tuổi.
  { id: 'RA-04', title: 'Khách trả trước: tách riêng, không bù vào nhóm tuổi', critical: true, run: main, checks: [
    ['KH04', (r) => { const c = r.customers.find((x) => x.customer_code === 'KH04'); return [c.balance, c.advance, c.overdue, nonzero(c.buckets)]; }, ['-1700000', '1700000', '0', {}]],
    ['thông tin', (r) => codes(r).includes('CUSTOMER_ADVANCE'), true],
  ] },
  { id: 'RA-05', title: 'Số dư 131 người dùng nhập lệch tổng công nợ: báo lỗi với số chênh', critical: true, run: () => age(ledger(), { asOf: '30/11/2026', controlBalance: '43.100.000' }), checks: [
    ['lệch', (r) => [r.control.matched, r.control.difference], [false, '-100000']],
    ['lỗi', (r) => r.issues.find((i) => i.code === 'CONTROL_MISMATCH')?.severity, 'error'],
  ] },
  // KH03 không có hạn. --han-no 30: HD0301 hạn 31/03/2025 → 609 ngày; HD0302 hạn 14/11/2026 → 16 ngày.
  { id: 'RA-06', title: 'Không có hạn thanh toán: mặc định tính từ ngày hóa đơn (có cảnh báo); có --han-no thì cộng số ngày', critical: true, run: () => [main(), age(ledger(), { asOf: '30/11/2026', termsDays: 30 })], checks: [
    ['mặc định', ([r]) => det(r, 'KH03'), ['HD0302|46|qua-han-31-60|2200000', 'HD0301|639|qua-han-tren-365|4400000']],
    ['cảnh báo', ([r]) => codes(r).includes('NO_DUE_DATE'), true],
    ['--han-no 30', ([, r]) => det(r, 'KH03'), ['HD0302|16|qua-han-1-30|2200000', 'HD0301|609|qua-han-tren-365|4400000']],
    ['không cảnh báo khi có hạn chung', ([, r]) => codes(r).includes('NO_DUE_DATE'), false],
  ] },
  { id: 'RA-07', title: 'Số dư đầu kỳ chưa thu hết, không có chi tiết: "không rõ tuổi", không tính là quá hạn', critical: true,
    run: () => age(H + 'KH09,Khách Mẫu 9,,,Số dư đầu kỳ,,5.000.000,,\nKH09,Khách Mẫu 9,10/11/2026,PT9,Thu,,,1.000.000,\n', { asOf: '30/11/2026' }), checks: [
      ['nhóm', (r) => nonzero(r.totals_by_bucket), { 'khong-ro-tuoi': '4000000' }],
      ['quá hạn', (r) => r.summary.overdue_total, '0'],
      ['cảnh báo', (r) => codes(r).includes('OPENING_UNKNOWN_AGE'), true],
    ] },
  { id: 'RA-08', title: 'Dòng ngày không tồn tại (31/11): báo lỗi, loại dòng, báo cáo đánh dấu chưa đầy đủ', critical: true,
    run: () => age(H + 'KH05,Khách Mẫu 5,31/11/2026,HD0501,x,,1.000.000,,\nKH05,Khách Mẫu 5,10/11/2026,HD0502,x,10/12/2026,2.000.000,,\n', { asOf: '30/11/2026' }), checks: [
      ['lỗi', (r) => r.issues.filter((i) => i.severity === 'error').map((i) => i.code), ['BAD_DATE']],
      ['đầy đủ', (r) => [r.summary.complete, r.summary.rows_rejected, r.summary.open_invoices_total], [false, 1, '2000000']],
    ] },
  // HD1 hạn 01/12 → −1; HD2 hạn 01/10 → 60; HD4 hạn 15/11 → 15, giảm 1,000,000 do giấy báo có (số âm).
  { id: 'RA-09', title: 'File danh sách hóa đơn còn nợ (Số tiền / Đã thu), có dòng số âm', critical: true,
    run: () => age('Mã KH,Tên KH,Số HĐ,Ngày HĐ,Hạn TT,Số tiền,Đã thu\nKH01,A,HD1,01/11/2026,01/12/2026,10.000.000,4.000.000\nKH01,A,HD2,01/09/2026,01/10/2026,5.000.000,0\nKH02,B,HD4,01/11/2026,15/11/2026,3.000.000,\nKH02,B,CN1,20/11/2026,,-1.000.000,\n', { asOf: '30/11/2026' }), checks: [
      ['dạng', (r) => r.input_mode, 'hoa-don-con-no'],
      ['nhóm', (r) => nonzero(r.totals_by_bucket), { 'chua-den-han': '6000000', 'qua-han-1-30': '2000000', 'qua-han-31-60': '5000000' }],
      ['ròng', (r) => r.summary.net_receivable, '13000000'],
    ] },
  { id: 'RA-10', title: 'Thiếu ngày tính hoặc file không nhận ra: dừng với mã rõ', critical: true,
    run: () => [thrown(() => age(ledger(), {})), thrown(() => age('A,B\n1,2\n', { asOf: '30/11/2026' })), thrown(() => age(ledger(), { asOf: '30/11/2026', termsDays: -5 }))], checks: [
      ['mã', (x) => x, ['AS_OF_REQUIRED', 'COLUMN_NOT_FOUND', 'BAD_TERMS']],
    ] },
  // HD hạn 01/11 → 29 ngày; PS Nợ âm 200,000 là giảm nợ.
  { id: 'RA-11', title: 'PS Nợ âm (giảm giá ghi âm) được coi là giảm nợ', critical: true,
    run: () => age(H + 'KH06,Khách Mẫu 6,02/10/2026,HD0601,x,01/11/2026,1.000.000,,\nKH06,Khách Mẫu 6,05/11/2026,GG01,Giảm giá,,-200.000,,\n', { asOf: '30/11/2026' }), checks: [
      ['còn', (r) => det(r, 'KH06'), ['HD0601|29|qua-han-1-30|800000']],
      ['bất biến', (r) => r.invariants.buckets_equal_balance, true],
    ] },
  { id: 'RA-12', title: 'Số chứng từ lặp và khoản thu chỉ định hóa đơn không có: cảnh báo, vẫn tính', critical: false,
    run: () => age(H + 'KH07,Khách 7,01/11/2026,HD1,x,01/12/2026,1.000.000,,\nKH07,Khách 7,02/11/2026,HD1,x,02/12/2026,1.000.000,,\nKH07,Khách 7,03/11/2026,PT1,x,,,500.000,HD9\n', { asOf: '30/11/2026' }), checks: [
      ['cảnh báo', (r) => ['DUPLICATE_DOC', 'APPLY_TO_NOT_FOUND'].every((c) => codes(r).includes(c)), true],
      ['ròng', (r) => r.summary.net_receivable, '1500000'],
    ] },
  { id: 'RA-13', title: 'File Excel: số dư âm là số, ngày là ô ngày, có sheet Theo khach', critical: true, run: () => xlsx(sheets(main())), checks: [
    ['sheet', (b) => [...unzipEntry(b, 'xl/workbook.xml').matchAll(/name="([^"]+)"/g)].map((m) => m[1]), ['Tong hop', 'Theo khach', 'Chi tiet', 'Loi']],
    ['số dư âm KH04', (b) => unzipEntry(b, 'xl/worksheets/sheet2.xml').includes('<v>-1700000</v>'), true],
    ['ngày', (b) => /<c r="D2" s="2"><v>\d+<\/v><\/c>/.test(unzipEntry(b, 'xl/worksheets/sheet3.xml')), true],
  ] },
  { id: 'RA-14', title: 'Dòng "Tổng cộng" / "Cộng" không có ngày ở cột khách được bỏ qua (info TOTAL_ROW), báo cáo vẫn đầy đủ', critical: true,
    run: () => age(H + 'KH1,Khách 1,01/11/2026,HD1,Bán hàng,15/11/2026,100,0,\n,Tổng cộng,,,,,100,0,\nCộng,,,,,,100,0,\n', { asOf: '30/11/2026' }), checks: [
    ['dòng cộng', (r) => [codes(r), r.summary.customers, r.summary.net_receivable, r.summary.complete], [['TOTAL_ROW', 'TOTAL_ROW'], 1, '100', true]],
  ] },
];
