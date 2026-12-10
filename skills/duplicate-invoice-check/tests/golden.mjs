// Golden cases. Expected values computed by hand from the synthetic lists, not copied from script output.
// A (tax-portal style list): 7 invoices. B (purchase book): 8 rows, one entered twice.
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';
import { check } from '../scripts/dupcheck.mjs';
import { sheets } from '../scripts/check-duplicates.mjs';
import { xlsx } from '../scripts/_lib/xlsx.mjs';
import { zip } from '../scripts/_lib/zip.mjs';

const dir = join(dirname(fileURLToPath(import.meta.url)), '..', 'examples', 'input');
const FA = join(dir, 'ds-hoa-don-mua-vao-mau.csv');
const FB = join(dir, 'so-mua-hang-mau.csv');
export const fixtures = [FA, FB];
const item = (f) => [{ name: f.split(/[\\/]/).pop(), data: readFileSync(f) }];
const csv = (name, text) => [{ name, data: Buffer.from(text, 'utf8') }];
const main = () => check(item(FA), item(FB), { nameA: 'Cổng thuế', nameB: 'Sổ mua hàng' });
const find = (r, code) => r.findings.filter((f) => f.code === code).map((f) => f.refs.join(','));
const pair = (r, key) => r.pairs.find((p) => p.key === key);

function xml({ seller, series, no, total }) {
  const vat = total / 11; const pre = total - vat;
  return `<HDon><DLHDon><TTChung><PBan>2.1.0</PBan><KHMSHDon>1</KHMSHDon><KHHDon>${series}</KHHDon><SHDon>${no}</SHDon><NLap>2026-11-03</NLap><DVTTe>VND</DVTTe></TTChung><NDHDon><NBan><Ten>Bán</Ten><MST>${seller}</MST></NBan><NMua><Ten>Mua</Ten><MST>0000000099</MST></NMua><DSHHDVu><HHDVu><TChat>1</TChat><STT>1</STT><THHDVu>x</THHDVu><SLuong>1</SLuong><DGia>${pre}</DGia><ThTien>${pre}</ThTien><TSuat>10%</TSuat></HHDVu></DSHHDVu><TToan><THTTLTSuat><LTSuat><TSuat>10%</TSuat><ThTien>${pre}</ThTien><TThue>${vat}</TThue></LTSuat></THTTLTSuat><TgTCThue>${pre}</TgTCThue><TgTThue>${vat}</TgTThue><TgTTTBSo>${total}</TgTTTBSo></TToan></NDHDon></DLHDon><MCCQT>00X</MCCQT></HDon>`;
}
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
  // Khớp: 101, 202, 105. Lệch tiền: HH/41. Hủy mà vẫn ghi: FF/7. Chỉ A: EE/88, GG/300. Chỉ B: GC/300 (gõ sai ký hiệu), JJ/55.
  { id: 'DC-01', title: 'Cổng thuế ↔ sổ mua hàng: mỗi hóa đơn một trạng thái', critical: true, run: main, checks: [
    ['trạng thái', (r) => r.reconciliation.status_count, { khop: 3, 'lech-tien': 1, 'huy-van-ghi': 1, 'chi-co-o-a': 2, 'chi-co-o-b': 2 }],
    ['số dòng', (r) => [r.lists.a.rows, r.lists.b.rows, r.lists.b.duplicate_copies], [7, 8, 1]],
    ['mỗi dòng đếm một lần', (r) => r.invariants.every_row_counted_once, true],
  ] },
  // A = 1,650,000 + 1,290,000 + 165,000 + 2,200,000 + 540,000 + 3,300,000 + 1,100,000 = 10,245,000
  // B (bỏ bản trùng) = 1,650,000 + 1,290,000 + 165,000 + 540,000 + 3,300,000 + 1,110,000 + 770,000 = 8,825,000
  // A − B = 1,420,000 = chỉ A 5,500,000 − chỉ B 4,070,000 + lệch (1,100,000 − 1,110,000 = −10,000)
  { id: 'DC-02', title: 'Chênh lệch tổng tiền hai danh sách được giải thích hết', critical: true, run: main, checks: [
    ['đối chiếu', (r) => { const x = r.reconciliation; return [x.total_a, x.total_b, x.difference, x.only_in_a, x.only_in_b, x.amount_differences_in_matched, x.unexplained]; }, ['10245000', '8825000', '1420000', '5500000', '4070000', '-10000', '0']],
  ] },
  { id: 'DC-03', title: 'Nhập trùng trong sổ dù số viết "0000101" và "101": phát hiện, giữ dòng đầu, không xóa', critical: true, run: main, checks: [
    ['trùng', (r) => find(r, 'DUPLICATE_EXACT'), ['so-mua-hang-mau.csv:2,so-mua-hang-mau.csv:3']],
    ['dòng sau đánh dấu', (r) => r.rows_b.filter((x) => x.copy_of).map((x) => `${x.ref}→${x.copy_of}`), ['so-mua-hang-mau.csv:3→so-mua-hang-mau.csv:2']],
    ['ký hiệu ghép được tách', (r) => r.assumptions, ['8 dòng có ký hiệu ghép mẫu số (ví dụ "1C26TAA" được tách thành mẫu số 1 + ký hiệu C26TAA) — đã tách để so khớp']],
  ] },
  { id: 'DC-04', title: 'Hóa đơn đã hủy trên cổng mà vẫn có trong sổ: lỗi', critical: true, run: main, checks: [
    ['lỗi', (r) => find(r, 'BOOKED_CANCELLED'), ['ds-hoa-don-mua-vao-mau.csv:6,so-mua-hang-mau.csv:6']],
  ] },
  { id: 'DC-05', title: 'Cùng hóa đơn, khác số tiền: lỗi có số lệch', critical: true, run: main, checks: [
    ['lỗi', (r) => r.findings.find((f) => f.code === 'AMOUNT_MISMATCH').message.includes('lệch 10000'), true],
    ['trạng thái', (r) => pair(r, '0000000026|1|C26THH|41').status, 'lech-tien'],
  ] },
  { id: 'DC-06', title: 'Gõ sai ký hiệu (GG ↔ GC): hai bên đều "chỉ có ở", kèm gợi ý gần khớp, không tự ghép', critical: true, run: main, checks: [
    ['gợi ý A', (r) => pair(r, '0000000025|1|C26TGG|300').suggestion, ['so-mua-hang-mau.csv:7']],
    ['gợi ý B', (r) => pair(r, '0000000025|1|C26TGC|300').suggestion, ['ds-hoa-don-mua-vao-mau.csv:7']],
    ['vẫn là chỉ có ở', (r) => [pair(r, '0000000025|1|C26TGG|300').status, pair(r, '0000000025|1|C26TGC|300').status], ['chi-co-o-a', 'chi-co-o-b']],
  ] },
  { id: 'DC-07', title: 'Một danh sách: trùng khóa khác tiền, nghi trùng khác ký hiệu, hai hóa đơn cho một đơn hàng', critical: true,
    run: () => check(csv('ban-ra.csv', 'Ký hiệu,Số HĐ,MST người bán,Tổng thanh toán,Mã đơn hàng,Trạng thái\n1C26TAA,1,0000000099,100.000,DH1,\n1C26TAA,1,0000000099,120.000,DH2,\n1C26TAA,7,0000000099,330.000,DH3,\n1C26TBB,7,0000000099,330.000,DH4,\n1C26TAA,8,0000000099,500.000,SHOPEE-99,\n1C26TCC,3,0000000099,500.000,SHOPEE-99,\n')), checks: [
      ['trùng khóa khác tiền', (r) => find(r, 'DUPLICATE_KEY_AMOUNT_DIFFERS'), ['ban-ra.csv:2,ban-ra.csv:3']],
      ['nghi trùng ký hiệu', (r) => find(r, 'DUPLICATE_SUSPECTED'), ['ban-ra.csv:4,ban-ra.csv:5']],
      ['một đơn hai hóa đơn', (r) => find(r, 'DUPLICATE_ORDER_REF'), ['ban-ra.csv:6,ban-ra.csv:7']],
    ] },
  { id: 'DC-08', title: 'Danh sách A là ZIP hóa đơn XML (có bản tải lại; file trong ZIP đọc theo thứ tự tên), B là sổ CSV', critical: true,
    run: () => check([{ name: 'hd.zip', data: zip([{ name: 'a.xml', data: xml({ seller: '0000000021', series: 'C26TAA', no: 101, total: 1650000 }) }, { name: 'a-tai-lai.xml', data: xml({ seller: '0000000021', series: 'C26TAA', no: 101, total: 1650000 }) }, { name: 'b.xml', data: xml({ seller: '0000000022', series: 'C26TBB', no: 202, total: 1100000 }) }]) }],
      csv('so.csv', 'Ký hiệu HĐ,Số HĐ,MST NCC,Tổng thanh toán\n1C26TAA,0101,0000000021,1.650.000\n')), checks: [
      ['trùng trong ZIP', (r) => find(r, 'DUPLICATE_EXACT'), ['hd.zip!a-tai-lai.xml,hd.zip!a.xml']],
      ['đối chiếu', (r) => r.reconciliation.status_count, { khop: 1, 'lech-tien': 0, 'huy-van-ghi': 0, 'chi-co-o-a': 1, 'chi-co-o-b': 0 }],
    ] },
  { id: 'DC-09', title: 'Thiếu cột số / ký hiệu: lỗi rõ; thiếu cột MST: cảnh báo khóa yếu', critical: true,
    run: () => [check(csv('x.csv', 'Ngày,Số tiền\n01/11/2026,1\n')), check(csv('y.csv', 'Ký hiệu,Số HĐ\nC26TAA,1\n'))], checks: [
      ['thiếu cột', ([x]) => x.issues.map((i) => i.code), ['COLUMN_NOT_FOUND']],
      ['thiếu MST', ([, y]) => y.issues.map((i) => i.code), ['NO_SELLER_TAX_CODE']],
    ] },
  { id: 'DC-10', title: 'Tên người bán có chuỗi giống công thức Excel không làm sai việc phát hiện trùng', critical: false,
    run: () => sheets(check(csv('z.csv', 'Ký hiệu,Số HĐ,MST người bán,Tên người bán\nC26TAA,1,0000000021,=HYPERLINK("x")\nC26TAA,1,0000000021,=HYPERLINK("x")\n'))), checks: [
      ['vẫn phát hiện trùng', (s) => s[1].rows.some((x) => x['Mã'] === 'DUPLICATE_EXACT'), true],
    ] },
  { id: 'DC-11', title: 'File Excel: 3 sheet, tiền là số, MST giữ số 0', critical: true, run: () => xlsx(sheets(main())), checks: [
    ['sheet', (b) => [...unzipEntry(b, 'xl/workbook.xml').matchAll(/name="([^"]+)"/g)].map((m) => m[1]), ['Tong hop', 'Phat hien', 'Doi chieu']],
    ['MST chữ', (b) => unzipEntry(b, 'xl/worksheets/sheet3.xml').includes('<t xml:space="preserve">0000000021</t>'), true],
    ['tiền số', (b) => /<c r="G2" s="3"><v>1650000<\/v><\/c>/.test(unzipEntry(b, 'xl/worksheets/sheet3.xml')), true],
  ] },
];
