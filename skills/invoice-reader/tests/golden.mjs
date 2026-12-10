// Golden cases. Expected values were computed by hand from the synthetic fixtures, not copied from script output.
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { run, workbook } from '../scripts/read-invoice.mjs';
import { inflateRawSync } from 'node:zlib';

// Read one entry from a ZIP buffer (test helper; local headers only).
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
import { readInvoiceXml } from '../scripts/invoice.mjs';

// Synthetic invoice in the 2.1.1 message version, with an element the skill does not know (TTKhac) that must be ignored.
const V211 = '<HDon><DLHDon><TTChung><PBan>2.1.1</PBan><KHMSHDon>1</KHMSHDon><KHHDon>C26TXY</KHHDon><SHDon>5</SHDon><NLap>2026-12-01</NLap><DVTTe>VND</DVTTe></TTChung>' +
  '<NDHDon><NBan><Ten>Mẫu E</Ten><MST>0000000005</MST></NBan><NMua><Ten>Mẫu</Ten></NMua><DSHHDVu><HHDVu><TChat>5</TChat><STT>1</STT><THHDVu>Hàng đặc trưng mẫu</THHDVu><SLuong>2</SLuong><DGia>50000</DGia><ThTien>100000</ThTien><TSuat>KCT</TSuat><TTKhac><TTin><TTruong>x</TTruong></TTin></TTKhac></HHDVu></DSHHDVu>' +
  '<TToan><THTTLTSuat><LTSuat><TSuat>KCT</TSuat><ThTien>100000</ThTien><TThue>0</TThue></LTSuat></THTTLTSuat><TgTCThue>100000</TgTCThue><TgTThue>0</TgTThue><TgTTTBSo>100000</TgTTTBSo></TToan></NDHDon></DLHDon><MCCQT>00MAUTHU0000000000000000000000006</MCCQT></HDon>';

const dir = join(dirname(fileURLToPath(import.meta.url)), '..', 'examples', 'input');
const f = (n) => join(dir, n);
const one = (name) => run([f(name)]).invoices[0];
const codes = (inv) => inv.issues.map((i) => i.code).sort();

export const fixtures = ['01-hop-le-10pct.xml', '02-nhieu-thue-suat-chiet-khau.xml', '03-sai-tong-tien.xml', '04-trung-voi-01.xml', '05-xml-hong.xml', '06-doctype-tan-cong.xml', '07-thieu-truong.xml', '08-dieu-chinh.xml', '09-ai-trich-tu-pdf.json', '10-ngoai-te-thieu-ty-gia.xml'].map(f);

export const cases = [
  { id: 'IR-01', title: 'Hóa đơn hợp lệ 10%: đọc đủ trường, không lỗi', critical: true, run: () => one('01-hop-le-10pct.xml'), checks: [
    ['key', (r) => r.key, '0000000001|1|C26TAA|101'],
    ['ngày lập', (r) => r.invoice.issue_date, '2026-11-05'],
    ['số dòng', (r) => r.lines.length, 2],
    ['tổng chưa thuế', (r) => r.totals.total_before_tax, '16500000'],
    ['tổng thuế', (r) => r.totals.total_vat, '1650000'],
    ['tổng thanh toán', (r) => r.totals.total_payable, '18150000'],
    ['không lỗi', (r) => r.issues.filter((i) => i.severity === 'error').length, 0],
  ] },
  { id: 'IR-02', title: 'Nhiều thuế suất, hàng khuyến mại, chiết khấu thương mại, bọc TDiep', critical: true, run: () => one('02-nhieu-thue-suat-chiet-khau.xml'), checks: [
    ['MST chi nhánh 10-3', (r) => r.seller.tax_code, '0000000003-001'],
    ['2 thuế suất', (r) => r.totals.by_rate.map((x) => x.rate).join(','), '8%,10%'],
    ['dòng KM nature 2', (r) => r.lines[2].nature_label, 'khuyen-mai'],
    ['dòng CKTM nature 3', (r) => r.lines[3].nature_label, 'chiet-khau-thuong-mai'],
    ['không lỗi', (r) => r.issues.filter((i) => i.severity !== 'info').length, 0],
  ] },
  { id: 'IR-03', title: 'Sai thành tiền dòng và tổng thanh toán bị phát hiện', critical: true, run: () => one('03-sai-tong-tien.xml'), checks: [
    ['mã lỗi', (r) => codes(r).join(','), 'GRAND_TOTAL_MISMATCH,LINES_TOTAL_MISMATCH,LINE_AMOUNT_MISMATCH'],
  ] },
  { id: 'IR-04', title: 'Trùng hóa đơn: bản sau bị đánh dấu, tổng không cộng hai lần', critical: true, run: () => run([f('01-hop-le-10pct.xml'), f('04-trung-voi-01.xml')]), checks: [
    ['1 cặp trùng', (r) => r.duplicates.length, 1],
    ['bản sau có lỗi trùng', (r) => codes(r.invoices[1]).join(','), 'DUPLICATE_EXACT'],
    ['bản đầu không lỗi', (r) => r.invoices[0].issues.length, 0],
    ['tổng sạch chỉ 1 lần', (r) => r.summary.total_payable_clean_by_currency.VND, '18150000'],
  ] },
  { id: 'IR-05', title: 'XML hỏng: báo lỗi, không dừng cả lô', critical: true, run: () => run([f('05-xml-hong.xml'), f('01-hop-le-10pct.xml')]), checks: [
    ['lỗi đọc', (r) => r.invoices[0].issues[0].code, 'XML_UNREADABLE'],
    ['file sau vẫn đọc', (r) => r.invoices[1].key, '0000000001|1|C26TAA|101'],
  ] },
  { id: 'IR-06', title: 'An toàn: DOCTYPE/ENTITY bị từ chối, không mở rộng thực thể', critical: true, run: () => one('06-doctype-tan-cong.xml'), checks: [
    ['từ chối', (r) => r.issues[0].code, 'XML_UNSAFE_REFUSED'],
    ['không có dữ liệu', (r) => r.invoice, null],
  ] },
  { id: 'IR-07', title: 'Thiếu MST người bán và số hóa đơn: báo thiếu, không tự điền', critical: true, run: () => one('07-thieu-truong.xml'), checks: [
    ['mã lỗi', (r) => r.issues.filter((i) => i.code === 'MISSING_FIELD').map((i) => i.field).sort().join(','), 'invoice.number,seller.tax_code'],
    ['MST null', (r) => r.seller.tax_code, null],
  ] },
  { id: 'IR-08', title: 'Hóa đơn điều chỉnh: cảnh báo, tách khỏi tổng', critical: true, run: () => run([f('01-hop-le-10pct.xml'), f('08-dieu-chinh.xml')]), checks: [
    ['cảnh báo', (r) => codes(r.invoices[1]).join(','), 'ADJUSTMENT_OR_REPLACEMENT'],
    ['liên kết HĐ gốc', (r) => r.invoices[1].invoice.related_invoice.number, '101'],
    ['tổng không gồm điều chỉnh', (r) => r.summary.total_payable_clean_by_currency.VND, '18150000'],
  ] },
  { id: 'IR-09', title: 'Dữ liệu AI trích từ PDF: kiểm tra số học, ghi trường không đọc được', critical: false, run: () => one('09-ai-trich-tu-pdf.json'), checks: [
    ['nguồn', (r) => r.source.format, 'ai-extraction'],
    ['trường không đọc được', (r) => codes(r).join(','), 'UNREADABLE_FIELD'],
    ['tổng', (r) => r.totals.total_payable, '2700000'],
  ] },
  { id: 'IR-10', title: 'Ngoại tệ thiếu tỷ giá, số thập phân chính xác', critical: true, run: () => one('10-ngoai-te-thieu-ty-gia.xml'), checks: [
    ['cảnh báo tỷ giá', (r) => codes(r).join(','), 'FX_RATE_MISSING'],
    ['tổng USD', (r) => r.totals.total_payable, '280.5'],
    ['đơn giá thập phân', (r) => r.lines[0].unit_price, '25.5'],
  ] },
  { id: 'IR-11', title: 'Định dạng QĐ 1233 (PBan 2.1.1): TChat=5 hàng đặc trưng, thuế suất KCT, thẻ lạ được bỏ qua', critical: true, run: () => readInvoiceXml(V211, { file: 'inline-2.1.1.xml' })[0], checks: [
    ['phiên bản', (r) => r.invoice.spec_version, '2.1.1'],
    ['dòng TChat 5', (r) => r.lines[0].nature_label, 'hang-hoa-dac-trung'],
    ['không lỗi/cảnh báo', (r) => r.issues.filter((i) => i.severity !== 'info').length, 0],
    ['KCT không tính thuế', (r) => r.totals.total_vat, '0'],
  ] },
  { id: 'IR-12', title: 'Excel: MST giữ số 0 đầu (chuỗi), số tiền là số, không có công thức', critical: true, run: () => unzipEntry(workbook(run([f('01-hop-le-10pct.xml')])), 'xl/worksheets/sheet1.xml'), checks: [
    ['MST là chuỗi', (x) => x.includes('<t xml:space="preserve">0000000001</t>'), true],
    ['tổng là số', (x) => x.includes('<v>18150000</v>'), true],
    ['không công thức', (x) => x.includes('<f>'), false],
  ] },
];
