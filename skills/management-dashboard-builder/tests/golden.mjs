// Golden cases. Sample: 2 stores, 3 days, worked by hand.
// Q1: sold 240k+50k (HD001) + 250k (HD002) + 120k (HD003) + 200k (HD005, credit) = 860k; HD004 cancelled (excluded);
//     return TH001 −120k (cash, cost −60k) → net 740k; cost 120+25+150+60+100−60 = 395k → profit 345k (46,62%).
//     Cash 290−120 = 170k, transfer 250k, card 120k → must collect now 540k; received 170+250+118 = 538k → gap −2k (card).
// Q3: 135k + 480k + 90k (no cost) + 140k (cost 160k, below cost) = 845k; profit on costed lines 15+180−20 = 175k over 755k (23,18%).
// Chain: 1,585k net, 8 orders, AOV 1,705k/8 = 213,125; profit 520k / 1,495k = 34,78%; returns 120/1,705 = 7,04%; cancel 1/9 = 11,11%.
// Days: 01/11 540+135 = 675k; 02/11 120+570 = 690k; 03/11 (−120+200)+140 = 220k.
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';
import { buildDashboard } from '../scripts/kpi.mjs';
import { renderHtml, vnd } from '../scripts/render-html.mjs';
import { sheets } from '../scripts/build-dashboard.mjs';
import { xlsx } from '../scripts/_lib/xlsx.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const dir = join(here, '..', 'examples', 'input');
const SALES = join(dir, 'ban-hang-pos-mau.csv');
const PAY = join(dir, 'tien-ve-mau.csv');
export const fixtures = [SALES, PAY];
const rd = (f) => readFileSync(f, 'utf8');
const main = (opts = {}, pay = true) => buildDashboard({ sales: [{ name: 'ban-hang-pos-mau', text: rd(SALES) }], paymentsText: pay ? rd(PAY) : null }, opts);
const store = (r, s) => r.by_store.find((x) => x.store === s);
const pick = (o, keys) => Object.fromEntries(keys.map((k) => [k, o[k]]));
const codes = (r) => r.issues.map((i) => i.code);
const thrown = (f) => { try { f(); return 'không lỗi'; } catch (e) { return e.code; } };
const K = ['DT_GOP', 'TRA_HANG', 'DT_THUAN', 'SO_DON', 'GTTB_DON', 'LAI_GOP', 'BIEN_LAI_GOP', 'LAI_GOP_DU', 'TY_LE_TRA', 'DON_HUY', 'TY_LE_HUY', 'PHAI_THU_NGAY', 'TIEN_VE', 'LECH_TIEN', 'CHUA_THU'];
const one = (text, opts = {}, pay = null) => buildDashboard({ sales: [{ name: 'Shop', text }], paymentsText: pay }, opts);
const H = 'Ngày,Mã đơn,Mã hàng,Số lượng,Doanh thu,Giá vốn,Trạng thái,Hình thức thanh toán\n';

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
  { id: 'MD-01', title: 'Cả chuỗi: doanh thu thuần, đơn, lãi gộp (chưa đủ), trả hàng, hủy, tiền về, lệch', critical: true, run: () => main(), checks: [
    ['chuỗi', (r) => pick(r.chain, K), { DT_GOP: '1705000', TRA_HANG: '120000', DT_THUAN: '1585000', SO_DON: 8, GTTB_DON: '213125', LAI_GOP: '520000', BIEN_LAI_GOP: '34.78', LAI_GOP_DU: false, TY_LE_TRA: '7.04', DON_HUY: 1, TY_LE_HUY: '11.11', PHAI_THU_NGAY: '1385000', TIEN_VE: '1383000', LECH_TIEN: '-2000', CHUA_THU: '200000' }],
    ['kỳ', (r) => r.period, { from: '2026-11-01', to: '2026-11-03', days: 3 }],
  ] },
  { id: 'MD-02', title: 'Theo cửa hàng: Q1 trừ phiếu trả cả doanh thu lẫn giá vốn; Q3 dòng thiếu giá vốn không coi là 0', critical: true, run: () => main(), checks: [
    ['Q1', (r) => pick(store(r, 'Cửa hàng Q1'), K), { DT_GOP: '860000', TRA_HANG: '120000', DT_THUAN: '740000', SO_DON: 4, GTTB_DON: '215000', LAI_GOP: '345000', BIEN_LAI_GOP: '46.62', LAI_GOP_DU: true, TY_LE_TRA: '13.95', DON_HUY: 1, TY_LE_HUY: '20', PHAI_THU_NGAY: '540000', TIEN_VE: '538000', LECH_TIEN: '-2000', CHUA_THU: '200000' }],
    ['Q3', (r) => pick(store(r, 'Cửa hàng Q3'), ['DT_THUAN', 'SO_DON', 'GTTB_DON', 'LAI_GOP', 'BIEN_LAI_GOP', 'LAI_GOP_DU', 'LECH_TIEN']), { DT_THUAN: '845000', SO_DON: 4, GTTB_DON: '211250', LAI_GOP: '175000', BIEN_LAI_GOP: '23.18', LAI_GOP_DU: false, LECH_TIEN: '0' }],
  ] },
  { id: 'MD-03', title: 'Lệch tiền theo từng hình thức: chỉ thẻ thiếu 2.000 (phiếu trả tiền mặt đã trừ khỏi tiền mặt phải nộp)', critical: true, run: () => main(), checks: [
    ['Q1', (r) => store(r, 'Cửa hàng Q1').lech_theo_hinh_thuc, [
      { method: 'Chuyển khoản', expected: '250000', received: '250000', gap: '0' },
      { method: 'Thẻ', expected: '120000', received: '118000', gap: '-2000' },
      { method: 'Tiền mặt', expected: '170000', received: '170000', gap: '0' }]],
  ] },
  { id: 'MD-04', title: 'Theo ngày và theo mặt hàng cộng lại đúng bằng cả chuỗi', critical: true, run: () => main(), checks: [
    ['ngày', (r) => r.by_day.map((d) => [d.date, d['Cửa hàng Q1'], d['Cửa hàng Q3'], d.total]), [['2026-11-01', '540000', '135000', '675000'], ['2026-11-02', '120000', '570000', '690000'], ['2026-11-03', '80000', '140000', '220000']]],
    ['mặt hàng', (r) => r.by_sku.map((x) => [x.sku, x.qty, x.net, x.profit, x.complete]), [['SP04', '3', '730000', '280000', true], ['SP03', '7', '275000', '-5000', true], ['SP02', '5', '250000', '125000', true], ['SP01', '2', '240000', '120000', true], ['SP05', '1', '90000', null, false]]],
    ['bất biến', (r) => r.invariants, { stores_sum_to_chain: true, days_sum_to_chain: true, skus_sum_to_chain: true }],
  ] },
  { id: 'MD-05', title: 'Cảnh báo: thiếu tiền nghiêm trọng đứng đầu, bán dưới giá vốn, trả hàng / hủy vượt ngưỡng, thiếu giá vốn', critical: true, run: () => main(), checks: [
    ['cảnh báo', (r) => r.alerts.map((a) => [a.level, a.store, a.kpi]), [['critical', 'Cửa hàng Q1', 'LECH_TIEN'], ['serious', 'Cửa hàng Q3', 'LAI_GOP'], ['warning', 'Cửa hàng Q1', 'TY_LE_TRA'], ['warning', 'Cửa hàng Q1', 'DON_HUY'], ['warning', 'Cửa hàng Q3', 'LAI_GOP']]],
    ['lời', (r) => r.alerts[0].message, 'Cửa hàng Q1 · Thẻ: tiền về 118.000, phải thu 120.000 — thiếu 2.000'],
  ] },
  { id: 'MD-06', title: 'Ngưỡng do người dùng đặt: trả hàng 15%, hủy 25%, sai số tiền 2.000 → chỉ còn cảnh báo giá vốn', critical: false, run: () => main({ returnPct: '15', cancelPct: '25', toleranceVnd: '2000' }), checks: [
    ['cảnh báo', (r) => r.alerts.map((a) => [a.level, a.kpi]), [['serious', 'LAI_GOP'], ['warning', 'LAI_GOP']]],
    ['ngưỡng', (r) => r.thresholds, { return_pct: '15', cancel_pct: '25', cash_tolerance: '2000' }],
  ] },
  { id: 'MD-07', title: 'Không có file tiền về: tiền về / lệch để trống, không đoán; ghi giả định', critical: true, run: () => main({}, false), checks: [
    ['chuỗi', (r) => [r.chain.TIEN_VE, r.chain.LECH_TIEN, r.chain.PHAI_THU_NGAY], [null, null, '1385000']],
    ['không cảnh báo lệch', (r) => r.alerts.some((a) => a.kpi === 'LECH_TIEN'), false],
    ['giả định', (r) => r.assumptions.includes('Chưa có file tiền về: không tính lệch tiền'), true],
  ] },
  { id: 'MD-08', title: 'File không có cột giá vốn: lãi gộp null (không phải 0), báo NO_COST_COLUMN', critical: true, run: () => one('Ngày,Mã đơn,Doanh thu\n01/11/2026,A1,100.000\n02/11/2026,A2,50.000\n'), checks: [
    ['lãi gộp', (r) => [r.chain.DT_THUAN, r.chain.LAI_GOP, r.chain.BIEN_LAI_GOP, r.chain.LAI_GOP_DU], ['150000', null, null, false]],
    ['mã', (r) => codes(r).slice(0, 2), ['NO_COST_COLUMN', 'NO_METHOD_COLUMN']],
    ['cửa hàng = tên file', (r) => r.stores, ['Shop']],
  ] },
  { id: 'MD-09', title: 'Trả hàng nhận theo số âm khi không có trạng thái; cột giảm giá chỉ trừ khi người dùng yêu cầu', critical: true, run: () => {
    const t = 'Ngày,Mã đơn,Mã hàng,Số lượng,Doanh thu,Giảm giá,Giá vốn,Hình thức thanh toán\n01/11/2026,A1,X,2,200000,20000,100000,Tiền mặt\n02/11/2026,R1,X,-1,-90000,,-50000,Tiền mặt\n';
    return { asked: one(t, { subtractDiscount: true }), plain: one(t) };
  }, checks: [
    // có --tru-giam-gia: bán 200.000 − giảm 20.000 = 180.000; trả 90.000 → thuần 90.000; giá vốn 100.000 − 50.000 → lãi 40.000
    ['trừ giảm giá', ({ asked }) => pick(asked.chain, ['DT_GOP', 'TRA_HANG', 'DT_THUAN', 'SO_DON', 'LAI_GOP', 'PHAI_THU_NGAY']), { DT_GOP: '180000', TRA_HANG: '90000', DT_THUAN: '90000', SO_DON: 1, LAI_GOP: '40000', PHAI_THU_NGAY: '90000' }],
    // mặc định: doanh thu coi là số đã trừ giảm giá → không trừ lần hai, và ghi giả định
    ['mặc định', ({ plain }) => [plain.chain.DT_GOP, plain.chain.DT_THUAN, plain.assumptions.some((a) => a.includes('--tru-giam-gia'))], ['200000', '110000', true]],
  ] },
  { id: 'MD-10', title: 'Nhiều file không có cột cửa hàng: mỗi file là một cửa hàng; tiền về không có cột hình thức so tổng', critical: false, run: () => buildDashboard({ sales: [
    { name: 'Kho A', text: `${H}01/11/2026,A1,X,1,100000,60000,,Tiền mặt\n01/11/2026,A2,X,1,50000,30000,,Công nợ\n` },
    { name: 'Kho B', text: `${H}01/11/2026,B1,Y,1,70000,40000,,Thẻ\n` },
  ], paymentsText: 'Cửa hàng,Số tiền\nKho A,100000\nKho B,65000\n' }), checks: [
    ['cửa hàng', (r) => r.by_store.map((s) => [s.store, s.DT_THUAN, s.PHAI_THU_NGAY, s.CHUA_THU, s.TIEN_VE, s.LECH_TIEN]), [['Kho A', '150000', '100000', '50000', '100000', '0'], ['Kho B', '70000', '70000', '0', '65000', '-5000']]],
    ['so tổng', (r) => r.by_store[1].lech_theo_hinh_thuc.map((g) => g.method), ['Tất cả hình thức thu ngay']],
  ] },
  { id: 'MD-11', title: 'Hình thức thanh toán lạ không tính vào phải thu ngay; tiền về sai cửa hàng / thiếu cửa hàng được báo', critical: false, run: () => buildDashboard({ sales: [
    { name: 'S', text: `Cửa hàng,${H}`.replace('\n', '\n') + 'A,01/11/2026,A1,X,1,100000,60000,,Voucher\nB,01/11/2026,B1,X,1,100000,60000,,Tiền mặt\n' },
  ], paymentsText: 'Cửa hàng,Hình thức,Số tiền\nC,Tiền mặt,5000\n,Tiền mặt,100000\nB,Tiền mặt,100000\n' }), checks: [
    ['mã', (r) => codes(r), ['PAYMENT_NO_STORE', 'UNKNOWN_METHOD', 'PAYMENT_UNKNOWN_STORE']],
    ['A phải thu ngay', (r) => store(r, 'A').PHAI_THU_NGAY, '0'],
  ] },
  { id: 'MD-15', title: 'Nhận hình thức thanh toán theo nguyên từ: "Other" không bị hiểu là "thẻ"', critical: true, run: () => one(`${H}01/11/2026,A1,X,1,100,,,Thẻ tín dụng\n01/11/2026,A2,X,1,200,,,Ví MoMo\n01/11/2026,A3,X,1,400,,,Other\n01/11/2026,A4,X,1,800,,,COD\n`), checks: [
    // phải thu ngay = thẻ 100 + ví 200; COD 800 chưa thu; Other 400 không nhận ra
    ['phân loại', (r) => [r.chain.PHAI_THU_NGAY, r.chain.CHUA_THU, r.issues.filter((i) => i.code === 'UNKNOWN_METHOD').map((i) => i.message)], ['300', '800', ['Hình thức thanh toán "Other" không nhận ra — không tính vào tiền phải thu ngay']]],
  ] },
  { id: 'MD-12', title: 'Thiếu cột bắt buộc / không có dòng / ngày sai: dừng hoặc báo rõ', critical: true, run: () => [
    thrown(() => one('Mã đơn,Doanh thu\nA1,100\n')), thrown(() => one('Ngày,Doanh thu\n')), thrown(() => buildDashboard({ sales: [] })),
    codes(one('Ngày,Doanh thu\n32/13/2026,100\n01/11/2026,50\n')),
  ], checks: [
    ['mã lỗi', (r) => r, ['COLUMN_NOT_FOUND', 'NO_DATA', 'NO_DATA', ['BAD_DATE', 'NO_COST_COLUMN', 'NO_METHOD_COLUMN']]],
  ] },
  { id: 'MD-13', title: 'HTML tự chứa: không tải gì từ ngoài, số định dạng Việt Nam, tên cửa hàng được thoát ký tự', critical: true, run: () => {
    const r = one(`Cửa hàng,${H}`.replace('\n', '\n') + '<img src=x onerror=alert(1)>,01/11/2026,A1,X,1,1234567,1000000,,Tiền mặt\n');
    return { html: renderHtml(main()), evil: renderHtml(r) };
  }, checks: [
    ['không tài nguyên ngoài', ({ html }) => /(src|href)=["']?(https?:)?\/\//i.test(html) || /<script[^>]+src/i.test(html) || /@import|url\(/i.test(html), false],
    ['số', ({ html }) => ['1.585.000 đ', '−2.000 đ', '34,78%', 'Thiếu tiền', 'Nghiêm trọng'].every((s) => html.includes(s)), true],
    ['thoát ký tự', ({ evil }) => [evil.includes('<img src=x'), evil.includes('&lt;img src=x onerror=alert(1)&gt;')], [false, true]],
    ['định dạng', () => [vnd('1585000'), vnd('-2000'), vnd('34.78'), vnd(null)], ['1.585.000', '−2.000', '34,78', '—']],
  ] },
  { id: 'MD-14', title: 'File Excel: 7 sheet, dòng cả chuỗi, lệch tiền theo hình thức, cảnh báo có cột người xử lý', critical: false, run: () => { const sh = sheets(main()); return { sh, buf: xlsx(sh) }; }, checks: [
    ['sheet', ({ sh }) => sh.map((s) => s.name), ['Theo cua hang', 'Theo ngay', 'Theo mat hang', 'Lech tien', 'Canh bao', 'Dinh nghia KPI', 'Loi']],
    ['dòng', ({ sh }) => [sh[0].rows.length, sh[0].rows[2]['Cửa hàng'], sh[3].rows.length, sh[4].columns.includes('Người xử lý'), sh[5].rows.length], [3, 'Cả chuỗi', 5, true, 13]],
    ['trong file', ({ buf }) => unzipEntry(buf, 'xl/worksheets/sheet1.xml').includes('Cả chuỗi'), true],
    // ngày phải là ISO để bộ ghi xlsx đổi thành ngày thật của Excel (đã có lần ra chữ dd/mm/yyyy)
    ['ngày là ngày', ({ sh, buf }) => [sh[1].rows[0]['Ngày'], /<c r="A2"[^>]*s="\d+"[^>]*><v>46327<\/v>/.test(unzipEntry(buf, 'xl/worksheets/sheet2.xml'))], ['2026-11-01', true]],
  ] },
];
