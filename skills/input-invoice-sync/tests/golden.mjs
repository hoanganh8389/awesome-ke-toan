// Golden cases. Company MST 0000000009; sync date 05/12/2026. Register before: 4 invoices (101, 55, 7 booked; 12 not).
// Batch = portal list (11 rows) + 2 XML (101 again; 130 adjusting 101). Worked by hand:
//   added 4: 61 (thay thế), 130 (điều chỉnh, liên quan 101), 301 (mới; 2 dòng giống nhau → 1), 40 (đã hủy)
//   changed 2: 101 mới → bị điều chỉnh (đã hạch toán → cảnh báo), 55 mới → bị thay thế (đã hạch toán → lỗi)
//   conflict 1: 12 sổ 2.200.000 / lô 2.420.000 (giữ sổ); unchanged 1: 7
//   skipped 3: 9 (MST người mua 0000000077), dòng 12 thiếu MST người bán, bản lặp của 301
//   not yet booked 4: 12 (25 ngày), 61 (20), 130 (15), 301 (10); booked but replaced 1: 55
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';
import { syncInvoices, classify, STATUS, COLS } from '../scripts/sync.mjs';
import { sheets } from '../scripts/sync-invoices.mjs';
import { xlsx } from '../scripts/_lib/xlsx.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const dir = join(here, '..', 'examples', 'input');
const REG = join(dir, 'so-hoa-don-mua-vao.csv');
const NAMES = ['lo-cong-thue-11-2026.csv', 'lo-xml/hd-101.xml', 'lo-xml/hd-130-dieu-chinh.xml'];
export const fixtures = [REG, ...NAMES.map((n) => join(dir, n))];
const batch = (names = NAMES) => names.map((n) => ({ name: n, data: readFileSync(join(dir, n)) }));
const SHAS = Object.fromEntries(NAMES.map((n) => [n, `sha-${n}`]));
const O = { ownTax: '0000000009', runDate: '05/12/2026', shas: SHAS };
const main = () => syncInvoices({ register: readFileSync(REG, 'utf8'), batches: batch() }, O);
const codes = (xs) => xs.map((x) => x.code);
const thrown = (f) => { try { f(); return 'không lỗi'; } catch (e) { return e.code; } };
const csv = (name, text) => ({ name, data: Buffer.from(text, 'utf8') });
const H = 'Ký hiệu mẫu số,Ký hiệu hóa đơn,Số hóa đơn,Ngày lập,MST người bán,Tên người bán,MST người mua,Tổng tiền thanh toán,Trạng thái hóa đơn\n';
const RH = 'MST người bán,Ký hiệu mẫu số,Ký hiệu hóa đơn,Số hóa đơn,Ngày lập,Tổng tiền thanh toán,Trạng thái,Số chứng từ\n';
const row = (r, n) => r.register.rows.find((x) => String(x['Số hóa đơn']) === String(n));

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
  { id: 'IS-01', title: 'Lô mẫu: thêm 4, đổi trạng thái 2, xung đột 1, bỏ qua 3, không đổi 1; sổ 4 → 8 dòng', critical: true, run: main, checks: [
    ['tổng', (r) => r.summary, { register_before: 4, register_after: 8, batch_rows: 13, batch_invoices: 8, added: 4, changed: 2, conflicts: 1, skipped: 3, unchanged: 1, unbooked: 4, needs_fix: 1 }],
    ['thêm', (r) => r.added.map((a) => [a.invoice, a.status, a.total, a.related]), [
      ['0000000002 1C26TBB/61', 'thay-the', '3520000', null],
      ['0000000001 1C26TAA/130', 'dieu-chinh', '550000', '0000000001|1|C26TAA|101'],
      ['0000000005 1C26TEE/301', 'moi', '1650000', null],
      ['0000000007 1C26TGG/40', 'da-huy', '990000', null]]],
  ] },
  { id: 'IS-02', title: 'Trạng thái đi tiến; hóa đơn đã hạch toán bị thay thế là lỗi, bị điều chỉnh là cảnh báo', critical: true, run: main, checks: [
    ['đổi', (r) => r.changed.map((c) => [c.invoice, c.from, c.to, c.severity, c.voucher]), [
      ['0000000001 1C26TAA/101', 'moi', 'bi-dieu-chinh', 'warning', 'PN-1101'],
      ['0000000002 1C26TBB/55', 'moi', 'bi-thay-the', 'error', 'PN-1102']]],
    ['ghi sổ', (r) => [row(r, 55)['Trạng thái'], row(r, 55)['Lịch sử']], ['Đã bị thay thế', '05/12/2026 Hóa đơn mới → Đã bị thay thế (lo-cong-thue-11-2026.csv)']],
    ['cần điều chỉnh sổ', (r) => r.needs_fix.map((n) => [n.invoice, n.voucher]), [['0000000002 1C26TBB/55', 'PN-1102']]],
  ] },
  { id: 'IS-03', title: 'Số tiền khác sổ: giữ số trong sổ, báo xung đột, không tự sửa', critical: true, run: main, checks: [
    ['xung đột', (r) => r.conflicts.map((c) => [c.code, c.invoice, c.register, c.incoming]), [['AMOUNT_CONFLICT', '0000000003 1C26TCC/12', '2200000', '2420000']]],
    ['sổ giữ nguyên', (r) => row(r, 12)['Tổng tiền thanh toán'], '2200000'],
  ] },
  { id: 'IS-04', title: 'Bỏ qua: hóa đơn của công ty khác, dòng thiếu MST người bán; dòng lặp trong lô nhận một lần', critical: true, run: main, checks: [
    ['bỏ qua', (r) => r.skipped.map((s) => [s.code, s.severity]), [['NOT_OUR_INVOICE', 'error'], ['KEY_INCOMPLETE', 'error'], ['DUPLICATE_IN_BATCH', 'info']]],
    ['301 một dòng', (r) => r.register.rows.filter((x) => String(x['Số hóa đơn']) === '301').length, 1],
  ] },
  { id: 'IS-05', title: 'Chạy lại cùng lô: sổ giống hệt từng byte, không thêm / đổi gì, nhận ra lô đã đồng bộ', critical: true, run: () => {
    const r1 = main();
    const r2 = syncInvoices({ register: r1.register.csv, batches: batch(), log: r1.log.csv }, O);
    const r3 = syncInvoices({ register: r1.register.csv, batches: batch(), log: r1.log.csv }, { ...O, runDate: '06/12/2026' });
    return { r1, r2, r3 };
  }, checks: [
    ['giống hệt', ({ r1, r2 }) => r2.register.csv === r1.register.csv, true],
    ['không đổi', ({ r2 }) => [r2.summary.added, r2.summary.changed, r2.summary.unchanged, codes(r2.conflicts)], [0, 0, 7, ['AMOUNT_CONFLICT']]],
    ['đã đồng bộ', ({ r2 }) => r2.issues.filter((i) => i.code === 'BATCH_ALREADY_SYNCED').length, 3],
    // ngày khác: chỉ cột "Lần cuối thấy" đổi
    ['ngày khác', ({ r1, r3 }) => { const a = r1.register.rows; const b = r3.register.rows; return b.every((x, i) => r1.register.columns.every((c) => c === 'Lần cuối thấy' || (x[c] ?? '') === (a[i][c] ?? ''))) && b.every((x) => x['Lần cuối thấy'] === '06/12/2026'); }, true],
    ['nhật ký', ({ r2 }) => r2.log.rows.length, 6],
  ] },
  { id: 'IS-06', title: 'Cột của người dùng (số chứng từ, ghi chú, cột tự thêm "Bộ phận") không bị ghi', critical: true, run: main, checks: [
    ['bất biến', (r) => r.invariants, { rows_only_added: true, user_columns_untouched: true }],
    ['giá trị', (r) => [row(r, 101)['Số chứng từ'], row(r, 12)['Ghi chú'], row(r, 12)['Bộ phận'], row(r, 55)['Ngày hạch toán']], ['PN-1101', 'chờ đối chiếu cước', 'Bán hàng', '09/11/2026']],
    ['cột', (r) => r.register.columns.at(-1), 'Bộ phận'],
  ] },
  { id: 'IS-07', title: 'Hóa đơn chưa hạch toán xếp theo số ngày, không gồm hóa đơn đã hủy', critical: false, run: main, checks: [
    ['chưa hạch toán', (r) => r.unbooked.map((u) => [u.invoice, u.age_days]), [['0000000003 1C26TCC/12', 25], ['0000000002 1C26TBB/61', 20], ['0000000001 1C26TAA/130', 15], ['0000000005 1C26TEE/301', 10]]],
  ] },
  { id: 'IS-08', title: 'Chỉ có XML: hóa đơn điều chỉnh được nối với hóa đơn gốc; gốc chưa cập nhật trạng thái thì nhắc tải lại từ cổng', critical: true, run: () => syncInvoices({ register: readFileSync(REG, 'utf8'), batches: batch(NAMES.slice(1)) }, O), checks: [
    ['thêm', (r) => r.added.map((a) => [a.invoice, a.related]), [['0000000001 1C26TAA/130', '0000000001|1|C26TAA|101']]],
    ['nhắc', (r) => r.related.map((x) => [x.code, x.related]), [['RELATED_NOT_UPDATED', '0000000001|1|C26TAA|101']]],
    ['gốc giữ', (r) => row(r, 101)['Trạng thái'], 'Hóa đơn mới'],
  ] },
  { id: 'IS-09', title: 'Lần đầu (chưa có sổ), chưa nhập MST công ty: lập sổ từ lô, cảnh báo không lọc được', critical: false, run: () => syncInvoices({ batches: batch(NAMES.slice(0, 1)) }, { runDate: '05/12/2026' }), checks: [
    ['tổng', (r) => [r.summary.register_before, r.summary.added, r.register.columns], [0, 9, COLS]],
    ['cảnh báo', (r) => codes(r.issues), ['OWN_TAX_MISSING']],
  ] },
  { id: 'IS-10', title: 'Lô cũ hơn sổ giữ sổ; hai trạng thái cuối khác nhau là xung đột', critical: true, run: () => syncInvoices({
    register: `${RH}0000000001,1,C26TAA,1,01/11/2026,100,Đã bị thay thế,\n0000000001,1,C26TAA,2,01/11/2026,200,Đã hủy,\n`,
    batches: [csv('lo.csv', `${H}1,C26TAA,1,01/11/2026,0000000001,A,0000000009,100,Hóa đơn mới\n1,C26TAA,2,01/11/2026,0000000001,A,0000000009,200,Hóa đơn đã bị thay thế\n`)] }, O), checks: [
    ['lô cũ', (r) => r.issues.filter((i) => i.code === 'STATUS_OLDER_IN_BATCH').length, 1],
    ['xung đột', (r) => r.conflicts.map((c) => [c.code, c.register, c.incoming]), [['STATUS_CONFLICT', 'Đã hủy', 'Đã bị thay thế']]],
    ['sổ giữ', (r) => r.register.rows.map((x) => x['Trạng thái']), ['Đã bị thay thế', 'Đã hủy']],
  ] },
  { id: 'IS-11', title: 'Hai file trong lô ghi số tiền khác nhau cho một hóa đơn: không nhận, báo xung đột', critical: true, run: () => syncInvoices({ batches: [
    csv('a.csv', `${H}1,C26TAA,5,01/11/2026,0000000001,A,0000000009,1000,\n`), csv('b.csv', `${H}1,C26TAA,5,01/11/2026,0000000001,A,0000000009,1100,\n`)] }, O), checks: [
    ['kết quả', (r) => [r.summary.added, codes(r.conflicts), r.log.rows.map((l) => l['Xung đột'])], [0, ['BATCH_AMOUNT_CONFLICT'], [1, 1]]],
  ] },
  { id: 'IS-12', title: 'Sổ bị Excel bỏ số 0 đầu MST: bù lại, vẫn khớp (không thêm trùng)', critical: true, run: () => syncInvoices({
    register: readFileSync(REG, 'utf8').replace(/\n0000000001,/g, '\n1,').replace(/\n0000000002,/g, '\n2,'), batches: batch() }, O), checks: [
    ['khớp', (r) => [r.summary.added, r.summary.changed, r.summary.register_after], [4, 2, 8]],
    ['báo + sửa ô', (r) => [codes(r.issues), row(r, 101)['MST người bán']], [['TAX_CODE_PADDED'], '0000000001']],
  ] },
  { id: 'IS-13', title: 'Người bán là chính công ty; sổ có hai dòng cùng hóa đơn: không cập nhật', critical: false, run: () => syncInvoices({
    register: `${RH}0000000001,1,C26TAA,3,01/11/2026,300,Hóa đơn mới,\n0000000001,1,C26TAA,3,01/11/2026,300,Hóa đơn mới,\n`,
    batches: [csv('lo.csv', `${H}1,C26TAA,3,01/11/2026,0000000001,A,0000000009,300,Hóa đơn đã bị hủy\n1,C26TXX,8,02/11/2026,0000000009,Chính mình,0000000001,500,\n`)] }, O), checks: [
    ['mã', (r) => [codes(r.skipped), codes(r.conflicts), r.issues.filter((i) => i.code === 'REGISTER_DUPLICATE').length], [['NOT_INPUT_INVOICE'], ['REGISTER_DUPLICATE'], 1]],
    ['sổ giữ', (r) => r.register.rows.map((x) => x['Trạng thái']), ['Hóa đơn mới', 'Hóa đơn mới']],
  ] },
  { id: 'IS-14', title: 'Thiếu lô / ngày sai / sổ thiếu cột: dừng với mã lỗi rõ', critical: true, run: () => [
    thrown(() => syncInvoices({ batches: [] }, O)), thrown(() => syncInvoices({ batches: batch() }, { ...O, runDate: '31/02/2026' })),
    thrown(() => syncInvoices({ register: 'Tên,Ghi chú\na,b\n', batches: batch() }, O)),
  ], checks: [
    ['mã lỗi', (r) => r, ['NO_DATA', 'USAGE', 'COLUMN_NOT_FOUND']],
  ] },
  { id: 'IS-15', title: 'Nhãn trạng thái ghi vào sổ đọc lại ra đúng trạng thái; chữ trên cổng được nhận', critical: true, run: () => ({
    round: Object.keys(STATUS).map((k) => classify(STATUS[k]) === k),
    portal: ['Hóa đơn mới', 'Hóa đơn thay thế', 'Hóa đơn điều chỉnh', 'Hóa đơn đã bị thay thế', 'Hóa đơn đã bị điều chỉnh', 'Hóa đơn đã bị hủy', '', 'Đã cấp mã'].map((s) => classify(s)),
  }), checks: [
    ['vòng', (r) => r.round.every(Boolean), true],
    ['cổng', (r) => r.portal, ['moi', 'thay-the', 'dieu-chinh', 'bi-thay-the', 'bi-dieu-chinh', 'da-huy', 'moi', 'moi']],
  ] },
  { id: 'IS-16', title: 'File Excel: 8 sheet, xung đột có cột người xử lý, ngày là ngày thật', critical: false, run: () => { const sh = sheets(main()); return { sh, buf: xlsx(sh) }; }, checks: [
    ['sheet', ({ sh }) => sh.map((s) => s.name), ['Tong hop', 'Them moi', 'Doi trang thai', 'Xung dot', 'Bo qua', 'Chua hach toan', 'Can dieu chinh so', 'Loi']],
    ['dòng', ({ sh }) => [sh[1].rows.length, sh[3].columns.includes('Người xử lý'), sh[5].rows.length, sh[6].rows.length], [4, true, 4, 1]],
    ['ngày', ({ buf }) => /<c r="C2"[^>]*s="\d+"[^>]*><v>\d{5}<\/v>/.test(unzipEntry(buf, 'xl/worksheets/sheet2.xml')), true],
  ] },
];
