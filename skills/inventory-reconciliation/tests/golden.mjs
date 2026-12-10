// Golden cases. Expected values were computed by hand from the synthetic files before running:
// HH001 −2 × 12,000,000/120 = −200,000 · HH004 +1 × 300,000 · HH007 +5 × 80,000 = +400,000
// HH008 −2 × 1,000,000/30 = −66,666.67 → −66,667 · VT001 −0.5 × 45,000 = −22,500.
// Thiếu −289,167; thừa +700,000; ròng +410,833. Sổ kho TK 156 = 28,300,000 vs sổ cái 28,350,000 (lệch −50,000).
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';
import { reconcileStock } from '../scripts/stockrecon.mjs';
import { sheets } from '../scripts/reconcile-stock.mjs';
import { xlsx } from '../scripts/_lib/xlsx.mjs';

const dir = join(dirname(fileURLToPath(import.meta.url)), '..', 'examples', 'input');
const BOOK = join(dir, 'bao-cao-ton-kho-mau.csv');
const COUNT = join(dir, 'phieu-kiem-ke-mau.csv');
const GL = join(dir, 'so-du-tai-khoan-mau.csv');
export const fixtures = [BOOK, COUNT, GL];
const rd = (f) => readFileSync(f, 'utf8');
const main = (opts = {}) => reconcileStock({ book: rd(BOOK), count: rd(COUNT), gl: rd(GL) }, opts);
const row = (r, code) => { const x = r.rows.find((y) => y.code === code); return x && `${x.status}|${x.diff_qty}|${x.diff_value}`; };
const codes = (r) => r.issues.map((i) => i.code);
const thrown = (f) => { try { f(); return 'không lỗi'; } catch (e) { return e.code; } };
const BH = 'Mã hàng,Tên hàng,ĐVT,TK kho,SL tồn cuối,Giá trị tồn cuối\n';
const CH = 'Mã hàng,Tên hàng,ĐVT,SL thực tế\n';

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
  { id: 'KK-01', title: 'File mẫu: trạng thái từng mã, giá trị thừa / thiếu / ròng đúng phép tính tay', critical: true, run: () => main(), checks: [
    ['trạng thái', (r) => r.summary.by_status, { khop: 3, thua: 2, thieu: 3, 'chua-kiem': 1, 'co-thuc-te-khong-co-so': 1, 'khac-dvt': 0 }],
    ['giá trị', (r) => [r.summary.shortage_value, r.summary.surplus_value, r.summary.net_difference_value, r.summary.unvalued_differences], ['-289167', '700000', '410833', 1]],
    ['từng mã', (r) => ['HH001', 'HH002', 'HH004', 'HH008', 'VT001'].map((c) => row(r, c)), ['thieu|-2|-200000', 'khop|0|0', 'thua|1|300000', 'thieu|-2|-66667', 'thieu|-0.5|-22500']],
    ['bất biến', (r) => r.invariants.every_item_one_status, true],
  ] },
  { id: 'KK-02', title: 'Nhiều dòng kiểm cùng mã (kho + quầy) được cộng; "19,5" đọc là 19.5', critical: true, run: () => main(), checks: [
    ['HH001 = 100 + 18', (r) => r.rows.find((x) => x.code === 'HH001').count_qty, '118'],
    ['VT001', (r) => r.rows.find((x) => x.code === 'VT001').count_qty, '19.5'],
  ] },
  { id: 'KK-03', title: 'Mã không có trong phiếu kiểm là "chưa kiểm", không bị coi là 0', critical: true, run: () => main(), checks: [
    ['HH010', (r) => row(r, 'HH010'), 'chua-kiem|null|null'],
    ['không vào giá trị thiếu', (r) => r.summary.shortage_value, '-289167'],
  ] },
  { id: 'KK-04', title: 'Người dùng xác nhận kiểm hết: mã thiếu trên phiếu coi là 0 và ghi giả định', critical: true, run: () => main({ countedOnlyComplete: true }), checks: [
    ['HH010', (r) => row(r, 'HH010'), 'thieu|-12|-600000'],
    ['thiếu', (r) => r.summary.shortage_value, '-889167'],
    ['giả định', (r) => r.assumptions.some((a) => a.includes('kiểm toàn bộ')), true],
    ['cờ', (r) => r.rows.find((x) => x.code === 'HH010').flags, ['ASSUMED_ZERO']],
  ] },
  { id: 'KK-05', title: 'Hàng đếm được nhưng không có trên sổ: báo, không tự định giá', critical: true, run: () => main(), checks: [
    ['HH009', (r) => row(r, 'HH009'), 'co-thuc-te-khong-co-so|10|null'],
    ['cảnh báo', (r) => codes(r).includes('COUNTED_NOT_IN_BOOK'), true],
  ] },
  { id: 'KK-06', title: 'Sổ kho âm và giá trị treo trên số lượng 0 được báo', critical: true, run: () => main(), checks: [
    ['HH007 âm', (r) => [row(r, 'HH007'), r.rows.find((x) => x.code === 'HH007').flags], ['thua|5|400000', ['NEGATIVE_STOCK']]],
    ['HH006 treo', (r) => [row(r, 'HH006'), r.rows.find((x) => x.code === 'HH006').flags], ['khop|0|0', ['VALUE_WITHOUT_QTY']]],
    ['lỗi đứng đầu', (r) => r.issues[0].severity, 'error'],
  ] },
  { id: 'KK-07', title: 'Sổ kho ↔ sổ cái: TK 152 khớp, TK 156 lệch −50.000', critical: true, run: () => main(), checks: [
    ['đối chiếu', (r) => r.stock_book_vs_gl.map((g) => `${g.account}|${g.stock_book}|${g.general_ledger}|${g.difference}|${g.matched}`), ['152|900000|900000|0|true', '156|28300000|28350000|-50000|false']],
    ['lỗi', (r) => codes(r).includes('BOOK_GL_MISMATCH'), true],
  ] },
  { id: 'KK-08', title: 'Số dư nhập tay dạng đối tượng; thiếu TK thì cảnh báo, không coi là khớp', critical: false, run: () => reconcileStock({ book: rd(BOOK), count: rd(COUNT), gl: { 156: '28.300.000' } }), checks: [
    ['156 khớp', (r) => r.stock_book_vs_gl.find((g) => g.account === '156').matched, true],
    ['152 thiếu', (r) => [r.stock_book_vs_gl.find((g) => g.account === '152').general_ledger, codes(r).includes('GL_ACCOUNT_MISSING')], [null, true]],
  ] },
  { id: 'KK-09', title: 'Khác ĐVT giữa phiếu kiểm và sổ kho: không so, báo lỗi', critical: true, run: () => reconcileStock({ book: `${BH}A1,Bia,Thùng,156,10,2.400.000\n`, count: `${CH}A1,Bia,Lon,240\n` }), checks: [
    ['A1', (r) => row(r, 'A1'), 'khac-dvt|null|null'],
    ['lỗi', (r) => codes(r), ['UNIT_MISMATCH']],
  ] },
  { id: 'KK-10', title: '"1.200" đọc là 1.200 đơn vị và ghi giả định cách đọc số; ô trống là chưa kiểm', critical: true, run: () => reconcileStock({ book: `${BH}A1,Ống hút,Cái,156,1.200,600.000\nA2,Ly,Cái,156,5,50.000\n`, count: `${CH}A1,Ống hút,Cái,1.150\nA2,Ly,Cái,\n` }), checks: [
    ['A1', (r) => row(r, 'A1'), 'thieu|-50|-25000'],
    ['A2', (r) => row(r, 'A2'), 'chua-kiem|null|null'],
    ['giả định', (r) => r.assumptions.some((a) => a.includes('"1.200" được hiểu là 1200')), true],
    ['ô trống', (r) => codes(r).includes('COUNT_BLANK'), true],
  ] },
  { id: 'KK-11', title: 'Số âm giữ dấu trong câu giả định; mã lặp trên sổ kho bị báo', critical: false, run: () => reconcileStock({ book: `${BH}A1,Mứt,Hộp,156,-5,-400.000\nA1,Mứt,Hộp,156,2,160.000\n`, count: `${CH}A1,Mứt,Hộp,0\n` }), checks: [
    ['dấu âm', (r) => r.assumptions.some((a) => a.includes('được hiểu là -400000')), true],
    ['mã lặp, cộng dồn', (r) => [codes(r).includes('DUPLICATE_BOOK_LINE'), r.rows[0].book_qty, r.rows[0].book_value], [true, '-3', '-240000']],
  ] },
  { id: 'KK-12', title: 'Thiếu cột bắt buộc: dừng với mã lỗi rõ ràng', critical: true, run: () => thrown(() => reconcileStock({ book: 'Mã hàng,Tên\nA,B\n', count: CH })), checks: [
    ['mã lỗi', (r) => r, 'COLUMN_NOT_FOUND'],
  ] },
  { id: 'KK-13', title: 'File Excel: các sheet, mã khớp nhưng có cờ vẫn nằm trong sheet Chênh lệch, số là số', critical: false, run: () => { const sh = sheets(main()); return { sh, buf: xlsx(sh) }; }, checks: [
    ['sheet', ({ sh }) => sh.map((s) => s.name), ['Tong hop', 'Chenh lech', 'Tat ca ma', 'So kho - so cai', 'Loi']],
    ['dòng chênh lệch', ({ sh }) => sh[1].rows.map((x) => x['Mã hàng']), ['HH001', 'HH004', 'HH006', 'HH007', 'HH008', 'HH009', 'HH010', 'VT001']],
    ['ô số', ({ buf }) => /<c r="J2" s="\d+"( t="n")?><v>-200000<\/v>/.test(unzipEntry(buf, 'xl/worksheets/sheet2.xml')), true],
  ] },
];
