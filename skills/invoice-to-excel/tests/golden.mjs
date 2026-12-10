// Golden cases. Expected values were computed by hand from the synthetic fixtures (see the comment on
// each case), not copied from script output. The large batch uses a closed-form sum.
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';
import { run } from '../scripts/invoice-to-excel.mjs';
import { runBatch } from '../scripts/batch.mjs';
import { templateSheet, workbook } from '../scripts/sheets.mjs';
import { zip } from '../scripts/_lib/zip.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const dir = join(here, '..', 'examples', 'input');
const tplFile = join(here, '..', 'examples', 'mau-cot-vi-du.json');
const ME = '0000000099';
export const fixtures = [join(dir, 'hoa-don-thang-11.zip'), join(dir, 'hoa-don-12-ncc22-so230.xml'), tplFile];

const example = () => run([dir], { mst: ME, template: JSON.parse(readFileSync(tplFile, 'utf8')) });
const status = (r) => Object.entries(r.summary.by_status).filter(([, v]) => v).map(([k, v]) => `${k}:${v}`).join(',');

// Small synthetic invoice for edge cases.
function xml({ seller, buyer, series = 'C26TZZ', no = 1, date = '2026-11-10', amt = 100000, rate = 10 }) {
  const vat = amt * rate / 100;
  return `<HDon><DLHDon><TTChung><PBan>2.1.0</PBan><KHMSHDon>1</KHMSHDon><KHHDon>${series}</KHHDon><SHDon>${no}</SHDon><NLap>${date}</NLap><DVTTe>VND</DVTTe></TTChung>` +
    `<NDHDon><NBan><Ten>Bán (giả)</Ten><MST>${seller}</MST></NBan><NMua><Ten>Mua (giả)</Ten><MST>${buyer}</MST></NMua><DSHHDVu><HHDVu><TChat>1</TChat><STT>1</STT><THHDVu>Hàng mẫu</THHDVu><SLuong>1</SLuong><DGia>${amt}</DGia><ThTien>${amt}</ThTien><TSuat>${rate}%</TSuat></HHDVu></DSHHDVu>` +
    `<TToan><THTTLTSuat><LTSuat><TSuat>${rate}%</TSuat><ThTien>${amt}</ThTien><TThue>${vat}</TThue></LTSuat></THTTLTSuat><TgTCThue>${amt}</TgTCThue><TgTThue>${vat}</TgTThue><TgTTTBSo>${amt + vat}</TgTTTBSo></TToan></NDHDon></DLHDon><MCCQT>00MAU</MCCQT></HDon>`;
}
const item = (name, text) => ({ name, data: Buffer.from(text, 'utf8') });

// ZIP whose central directory lies about the uncompressed size (classic zip bomb shape).
function lyingZip() {
  const buf = zip([{ name: 'bom.xml', data: Buffer.alloc(6 * 1024 * 1024, 0x20) }]);
  const cd = buf.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02]));
  buf.writeUInt32LE(100, cd + 24); // central directory: "100 bytes"
  return buf;
}
function badCrcZip() {
  const buf = zip([{ name: 'a.xml', data: xml({ seller: '0000000021', buyer: ME }) }]);
  const cd = buf.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02]));
  buf.writeUInt32LE((buf.readUInt32LE(cd + 16) ^ 1) >>> 0, cd + 16);
  return buf;
}

// Large batch: 2,000 purchase invoices; invoice i (0-based) has pre-tax 1,000 × (i+1), 10% when i is even, 8% when odd.
// Even i: Σ(i+1) over odd numbers 1..1999 = 1,000² = 1,000,000 → ×1,100 = 1,100,000,000.
// Odd i:  Σ(i+1) over even numbers 2..2000 = 1,000 × 1,001 = 1,001,000 → ×1,080 = 1,081,080,000.  Total 2,181,080,000.
function bigBatch() {
  const entries = [];
  for (let i = 0; i < 2000; i++) entries.push({ name: `hd-${String(i).padStart(4, '0')}.xml`, data: xml({ seller: `00000001${String(i % 50).padStart(2, '0')}`, buyer: ME, no: i + 1, amt: 1000 * (i + 1), rate: i % 2 ? 8 : 10 }) });
  return [{ name: 'lo-lon.zip', data: zip(entries) }];
}

function unzipEntry(buf, wanted) {
  let p = 0;
  while (buf.readUInt32LE(p) === 0x04034b50) {
    const csize = buf.readUInt32LE(p + 18); const nlen = buf.readUInt16LE(p + 26); const xlen = buf.readUInt16LE(p + 28);
    const name = buf.toString('utf8', p + 30, p + 30 + nlen); const start = p + 30 + nlen + xlen;
    if (name === wanted) return inflateRawSync(buf.subarray(start, start + csize)).toString('utf8');
    p = start + csize;
  }
  return null;
}

export const cases = [
  // 9 invoices: P1, P2, S1, S2, P5 clean; P1 again (duplicate); P4 adjusts P1; X1 belongs to other companies; one broken XML. A .txt is skipped.
  { id: 'IE-01', title: 'Lô mẫu (ZIP + file lẻ): trạng thái từng hóa đơn và tổng sạch theo hướng', critical: true, run: () => example().result, checks: [
    ['trạng thái', status, 'sach:5,loi:1,trung:1,dieu-chinh-thay-the:1,ngoai-cong-ty:1'],
    // mua vào: 1,650,000 + 1,290,000 + 1,100,000; bán ra: 1,320,000 + 300,000
    ['tổng sạch', (r) => r.summary.total_payable_clean, { 'mua-vao|VND': '4040000', 'ban-ra|VND': '1620000' }],
    ['file bỏ qua', (r) => r.skipped.map((s) => `${s.code}:${s.file}`), ['FILE_SKIPPED:hoa-don-thang-11.zip!khac/doc-truoc.txt']],
    ['bất biến', (r) => r.invariants, { every_invoice_one_status: true, rate_table_matches_invoice_totals: true }],
  ] },
  { id: 'IE-02', title: 'Tổng theo thuế suất: tách mua vào / bán ra, KCT riêng, không cộng bản trùng và hóa đơn điều chỉnh', critical: true, run: () => example().result, checks: [
    // mua vào 10%: P1 1,500,000/150,000 + P5 1,000,000/100,000; 8%: P2 1,000,000/80,000; 5%: P2 200,000/10,000. Bán ra 10%: S1; KCT: S2.
    ['bảng thuế suất', (r) => r.by_rate.map((x) => `${x.direction}|${x.rate}|${x.invoices}|${x.taxable_amount}|${x.vat_amount}`), [
      'mua-vao|10%|2|2500000|250000', 'mua-vao|8%|1|1000000|80000', 'mua-vao|5%|1|200000|10000', 'ban-ra|10%|1|1200000|120000', 'ban-ra|KCT|1|300000|0']],
  ] },
  { id: 'IE-03', title: 'Tổng theo tháng và theo đối tác (khách lẻ không MST gom riêng)', critical: true, run: () => example().result, checks: [
    ['theo tháng', (r) => r.by_month.map((x) => `${x.direction}|${x.month}|${x.invoices}|${x.total_payable}`), ['mua-vao|2026-11|2|2940000', 'mua-vao|2026-12|1|1100000', 'ban-ra|2026-11|2|1620000']],
    ['theo đối tác', (r) => r.by_partner.map((x) => `${x.direction}|${x.tax_code}|${x.invoices}|${x.total_payable}`), ['mua-vao|0000000022|2|2390000', 'mua-vao|0000000021|1|1650000', 'ban-ra|0000000031|1|1320000', 'ban-ra|(không có MST)|1|300000']],
  ] },
  { id: 'IE-04', title: 'File .json không phải hóa đơn (mẫu cột, cấu hình) nằm lẫn trong thư mục: bỏ qua, không thành hóa đơn lỗi', critical: true,
    run: () => runBatch([item('mau-cot.json', readFileSync(tplFile, 'utf8')), item('a.xml', xml({ seller: '0000000021', buyer: ME }))], { mst: ME }), checks: [
      ['số hóa đơn', (r) => r.summary.invoices, 1],
      ['bỏ qua', (r) => r.skipped.map((s) => s.code), ['FILE_SKIPPED']],
    ] },
  { id: 'IE-05', title: 'Không nhập MST công ty: không chia hướng, cộng cả hóa đơn của công ty khác, ghi rõ trong lưu ý', critical: true, run: () => run([dir]).result, checks: [
    // 4,040,000 + 1,620,000 + X1 110,000
    ['tổng', (r) => r.summary.total_payable_clean, { 'chua-xac-dinh|VND': '5770000' }],
    ['lưu ý', (r) => /Chưa nhập MST/.test(r.summary.note), true],
  ] },
  { id: 'IE-06', title: 'MST chi nhánh (10-3 số) của công ty: tính là mua vào, có thông tin để tách nếu chi nhánh kê khai riêng', critical: true,
    run: () => runBatch([item('cn.xml', xml({ seller: '0000000021', buyer: `${ME}-001` }))], { mst: ME }), checks: [
      ['hướng', (r) => `${r.invoices[0].direction}|${r.invoices[0].status}`, 'mua-vao|sach'],
      ['thông tin', (r) => r.invoices[0].issues.map((i) => i.code), ['BRANCH_TAX_CODE']],
    ] },
  { id: 'IE-07', title: 'Hóa đơn nội bộ (bán và mua cùng MST công ty): không cộng vào mua vào hay bán ra', critical: true,
    run: () => runBatch([item('nb.xml', xml({ seller: ME, buyer: ME }))], { mst: ME }), checks: [
      ['trạng thái', (r) => r.invoices[0].status, 'noi-bo'],
      ['không có tổng', (r) => r.summary.total_payable_clean, {}],
    ] },
  { id: 'IE-08', title: 'Mẫu cột của người dùng: chỉ dòng hàng mua vào sạch, ngày dd/mm/yyyy, cột cố định, MST giữ số 0', critical: true, run: () => example().tplSheet, checks: [
    ['số dòng', (s) => s.rows.length, 4],
    ['dòng đầu', (s) => s.rows[0], { 'Ngày hóa đơn': '03/11/2026', 'Ký hiệu hóa đơn': 'C26TAA', 'Số hóa đơn': '101', 'Mã số thuế NCC': '0000000021', 'Tên nhà cung cấp': 'Công ty Mẫu Thực Phẩm 21 (giả)', 'Mã hàng': 'BANH-01', 'Tên hàng': 'Bánh quy hộp (mẫu)', 'ĐVT': 'Hộp', 'Số lượng': '10', 'Đơn giá': '150000', 'Thành tiền': '1500000', '% thuế GTGT': '10%', 'Kho': 'KHO-CHINH' }],
    ['cột số', (s) => s.numeric, ['Số lượng', 'Đơn giá', 'Thành tiền']],
  ] },
  { id: 'IE-09', title: 'Mẫu cột sai: dừng, liệt kê từng lỗi và trường dùng được', critical: true,
    run: () => { try { templateSheet(example().result, { dong: 'x', cot: [{ tieu_de: 'A', truong: 'khong_co' }, { tieu_de: 'A', gia_tri: 1 }] }); return 'không lỗi'; } catch (e) { return e; } }, checks: [
      ['mã', (e) => e.code, 'TEMPLATE_INVALID'],
      ['đủ lỗi', (e) => ['"dong" phải là', 'bị lặp', 'không có. Trường dùng được'].every((s) => e.message.includes(s)), true],
    ] },
  { id: 'IE-10', title: 'ZIP độc hại hoặc hỏng: khai sai dung lượng, sai CRC, không phải ZIP, ZIP lồng — mỗi cái một mã, lô vẫn chạy tiếp', critical: true,
    run: () => runBatch([
      { name: 'bom.zip', data: lyingZip() }, { name: 'crc.zip', data: badCrcZip() }, item('gia.zip', 'không phải zip'),
      { name: 'long.zip', data: zip([{ name: 'trong.zip', data: zip([{ name: 'x.xml', data: 'x' }]) }]) },
      item('ok.xml', xml({ seller: '0000000021', buyer: ME })),
    ], { mst: ME }), checks: [
      ['mã', (r) => r.skipped.map((s) => `${s.file}:${s.code}`), ['bom.zip!bom.xml:ZIP_ENTRY_UNREADABLE', 'crc.zip!a.xml:ZIP_ENTRY_UNREADABLE', 'gia.zip:ZIP_UNREADABLE', 'long.zip!trong.zip:NESTED_ZIP_SKIPPED']],
      ['lý do bom', (r) => /vượt giới hạn/.test(r.skipped[0].message), true],
      ['hóa đơn hợp lệ vẫn đọc', (r) => r.summary.by_status.sach, 1],
    ] },
  { id: 'IE-11', title: 'Lô lớn 2.000 hóa đơn trong một ZIP: đủ số, tổng đúng tới đồng, chạy dưới 30 giây', critical: false,
    run: () => { const t = Date.now(); const r = runBatch(bigBatch(), { mst: ME }); r.ms = Date.now() - t; return r; }, checks: [
      ['số hóa đơn sạch', (r) => r.summary.by_status.sach, 2000],
      ['tổng', (r) => r.summary.total_payable_clean, { 'mua-vao|VND': '2181080000' }],
      ['thuế suất', (r) => r.by_rate.map((x) => `${x.rate}|${x.invoices}`), ['10%|1000', '8%|1000']],
      ['đối tác', (r) => r.by_partner.length, 50],
      ['bất biến', (r) => r.invariants.rate_table_matches_invoice_totals, true],
      ['dưới 30 giây', (r) => r.ms < 30000, true],
    ] },
  { id: 'IE-12', title: 'File Excel: tiêu đề tiếng Việt, MST là chữ (giữ số 0), ngày là ô ngày thật, có sheet mẫu cột', critical: true,
    run: () => { const r = example(); return workbook(r.result, r.tplSheet); }, checks: [
      ['tên sheet', (b) => [...unzipEntry(b, 'xl/workbook.xml').matchAll(/name="([^"]+)"/g)].map((m) => m[1]), ['Tong hop', 'Theo thue suat', 'Theo thang', 'Theo doi tac', 'Bang ke', 'Dong hang', 'Loi', 'Mau nhap mua vao']],
      // Bang ke = sheet 5; row 2 = P1 (mua vào, 03/11/2026 → serial 46329). Column G = MST người bán.
      ['ngày là số ngày Excel', (b) => /<c r="C2" s="2"><v>46329<\/v><\/c>/.test(unzipEntry(b, 'xl/worksheets/sheet5.xml')), true],
      ['MST là chữ', (b) => /<c r="G2" t="inlineStr"><is><t xml:space="preserve">0000000021<\/t>/.test(unzipEntry(b, 'xl/worksheets/sheet5.xml')), true],
      ['tiêu đề', (b) => unzipEntry(b, 'xl/worksheets/sheet5.xml').includes('Tổng thanh toán'), true],
    ] },
];
