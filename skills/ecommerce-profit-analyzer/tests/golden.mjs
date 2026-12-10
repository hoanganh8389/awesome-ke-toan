// Golden cases. Expected values were computed by hand from the synthetic files before running.
// Shopee: net 580,000; fees 56,800; tax withheld 8,700; O5 settlement 104,600 vs 105,600 expected (−1,000).
// TikTok: net 270,000; fees 42,300. Cửa hàng: net 1,000,000. Channel costs 290,000 (Shopee ads 58,000 and
// TikTok ads 27,000 by net revenue; packaging 20,000 straight to SP04; software 185,000 = 10% of every cell's net).
// Profit after channel costs: Shopee −19,200 (SP05 has no cost), TikTok −16,300, Cửa hàng 275,000; total 239,500.
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';
import { analyze, allocate } from '../scripts/profit.mjs';
import { sheets } from '../scripts/profit-report.mjs';
import { xlsx } from '../scripts/_lib/xlsx.mjs';
import { dec, str } from '../scripts/_lib/decimal.mjs';

const dir = join(dirname(fileURLToPath(import.meta.url)), '..', 'examples', 'input');
const F = (f) => join(dir, f);
const SHOPEE = F('shopee-thu-nhap-mau.csv'); const TIKTOK = F('tiktok-don-hang-mau.csv'); const POS = F('cua-hang-mau.csv');
const COSTS = F('gia-von-mau.csv'); const CC = F('chi-phi-kenh-mau.csv');
export const fixtures = [SHOPEE, TIKTOK, POS, COSTS, CC];
const rd = (f) => readFileSync(f, 'utf8');
const CH = () => [{ name: 'Shopee', text: rd(SHOPEE) }, { name: 'TikTok', text: rd(TIKTOK) }, { name: 'Cửa hàng', text: rd(POS) }];
const main = (opts = {}, extraCc = '') => analyze({ channels: CH(), costsText: rd(COSTS), channelCostsText: rd(CC) + extraCc }, opts);
const cell = (r, ch, code) => r.skus.find((x) => x.channel === ch && x.code === code);
const ch = (r, name) => r.by_channel.find((x) => x.channel === name);
const codes = (r) => r.issues.map((i) => i.code);
const thrown = (f) => { try { f(); return 'không lỗi'; } catch (e) { return e.code; } };
const COST_AB = 'Mã hàng,Giá vốn\nA,100.000\nB,50.000\n';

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
  { id: 'EP-01', title: 'Ba kênh mẫu: doanh thu thuần, phí sàn, lãi theo kênh và tổng đúng phép tính tay', critical: true, run: () => main(), checks: [
    ['theo kênh', (r) => r.by_channel.map((c) => `${c.channel}|${c.net}|${c.fees}|${c.gross_profit_known}|${c.allocated_costs}|${c.profit_known}|${c.complete}`), ['Shopee|580000|56800|72800|116000|-19200|false', 'TikTok|270000|42300|37700|54000|-16300|true', 'Cửa hàng|1000000|0|395000|120000|275000|true']],
    ['tổng', (r) => [r.summary.net, r.summary.profit_known, r.summary.channel_costs_total, r.summary.channel_costs_unallocated], ['1850000', '239500', '290000', '0']],
    ['bất biến', (r) => r.invariants, { cells_sum_to_lines: true, channel_costs_fully_accounted: true }],
  ] },
  { id: 'EP-02', title: 'Lãi từng SKU × kênh; SKU lỗ trên cả hai sàn được chỉ ra', critical: true, run: () => main(), checks: [
    ['Shopee SP01', (r) => { const c = cell(r, 'Shopee', 'SP01'); return [c.net_qty, c.net, c.fees, c.cogs, c.allocated_costs, c.profit, c.margin_pct, c.profit_per_unit]; }, ['2', '180000', '21800', '120000', '36000', '2200', '1.22', '1100']],
    ['Cửa hàng SP04', (r) => { const c = cell(r, 'Cửa hàng', 'SP04'); return [c.allocated_costs, c.profit]; }, ['70000', '130000']],
    ['SKU lỗ', (r) => r.loss_skus, ['Shopee|SP03|-36600', 'TikTok|SP03|-31200']],
  ] },
  { id: 'EP-03', title: 'Thiếu giá vốn: lãi để trống, không coi giá vốn là 0, kênh ghi chưa đầy đủ', critical: true, run: () => main(), checks: [
    ['SP05', (r) => { const c = cell(r, 'Shopee', 'SP05'); return [c.cogs, c.gross_profit, c.profit, c.margin_pct]; }, [null, null, null, null]],
    ['lỗi', (r) => codes(r).includes('NO_COST'), true],
    ['tổng ghi chưa đủ', (r) => [r.summary.complete, r.summary.skus_without_cost], [false, 1]],
  ] },
  { id: 'EP-04', title: 'Hàng trả: hoàn tiền trừ doanh thu, số lượng trả không tính giá vốn; phí không hoàn vẫn tính; đơn lỗ liệt kê', critical: true, run: () => main(), checks: [
    ['đơn lỗ', (r) => r.loss_orders.map((o) => `${o.order}|${o.profit}`), ['T3|-15200', 'O5|-12600', 'O3|-2000']],
    ['Shopee SP01 bán 3 trả 1', (r) => { const c = cell(r, 'Shopee', 'SP01'); return [c.qty, c.return_qty, c.refund]; }, ['3', '1', '90000']],
  ] },
  { id: 'EP-05', title: 'Tiền sàn trả lệch doanh thu thuần − phí − thuế: cảnh báo đúng đơn, đúng số lệch; thuế sàn tách riêng', critical: true, run: () => main(), checks: [
    ['cảnh báo', (r) => r.issues.filter((i) => i.code === 'SETTLEMENT_MISMATCH').map((i) => i.message.includes('đơn O5') && i.message.includes('lệch -1000')), [true]],
    ['thuế tách riêng', (r) => [ch(r, 'Shopee').tax_withheld, r.fee_breakdown[0].fees.filter((f) => f.tax).map((f) => f.column)], ['8700', ['Thuế sàn khấu trừ']]],
    ['phí theo cột (dấu dương ở TikTok)', (r) => r.fee_breakdown[1].fees.map((f) => `${f.column}|${f.amount}`), ['Platform commission fee|16200', 'Transaction fee|8100', 'Affiliate commission|18000']],
  ] },
  { id: 'EP-06', title: 'Phí / tiền sàn trả của cả đơn lặp trên mọi dòng: mặc định cảnh báo; --phi-theo-don lấy một lần và chia theo doanh thu', critical: true,
    run: () => { const t = 'Mã đơn hàng,SKU,Số lượng,Doanh thu,Phí cố định,Tiền sàn trả\nX1,A,1,300.000,-30.000,370.000\nX1,B,1,100.000,-30.000,370.000\n'; return [analyze({ channels: [{ name: 'Sàn', text: t }], costsText: COST_AB }), analyze({ channels: [{ name: 'Sàn', text: t }], costsText: COST_AB }, { orderLevelFees: true })]; }, checks: [
    ['mặc định', ([r]) => [codes(r).filter((c) => c === 'ORDER_VALUE_REPEATED').length, codes(r).includes('SETTLEMENT_MISMATCH'), r.summary.fees], [2, true, '60000']],
    ['theo đơn', ([, r]) => [r.skus.map((x) => `${x.code}|${x.fees}|${x.profit}`), codes(r)], [['A|22500|177500', 'B|7500|42500'], []]],
  ] },
  { id: 'EP-07', title: '--phi-theo-don mà các dòng cùng đơn ghi phí khác nhau: lỗi', critical: false,
    run: () => analyze({ channels: [{ name: 'Sàn', text: 'Mã đơn,SKU,Số lượng,Doanh thu,Phí dịch vụ\nX1,A,1,300.000,-30.000\nX1,B,1,100.000,-20.000\n' }], costsText: COST_AB }, { orderLevelFees: true }), checks: [
    ['lỗi', (r) => codes(r), ['ORDER_VALUE_CONFLICT']],
  ] },
  { id: 'EP-08', title: 'Phân bổ làm tròn tới đồng, phần dư vào dòng cuối, tổng không đổi', critical: true, run: () => allocate(dec('100'), [dec('1'), dec('1'), dec('1')]).map((v) => str(v)), checks: [
    ['33/33/34', (r) => r, ['33', '33', '34']],
  ] },
  { id: 'EP-09', title: 'Mã kênh khác mã chuẩn: dùng ánh xạ đã duyệt của sku-normalizer; dòng chưa duyệt không dùng', critical: true,
    run: () => analyze({ channels: [{ name: 'TikTok', text: 'Order ID,Seller SKU,Quantity,Gross sales\nT9,BQ-500,2,240000\nT10,KD-500,1,50000\n' }], costsText: rd(COSTS),
      mappingText: 'Kênh,Mã kênh,Mã chuẩn,Trạng thái\nTikTok,BQ-500,SP01,đã duyệt\nTikTok,KD-500,SP03,chờ duyệt\n' }), checks: [
    ['ánh xạ', (r) => r.skus.map((x) => `${x.code}|${x.cogs}|${x.profit}`), ['KD-500|null|null', 'SP01|120000|120000']],
    ['thiếu giá vốn mã chưa duyệt', (r) => r.issues.some((i) => i.code === 'NO_COST' && i.message.includes('KD-500')), true],
  ] },
  { id: 'EP-10', title: 'Cột số không nhận ra: cảnh báo, không tính vào lãi; phí có cả âm và dương: số ngược dấu là hoàn phí', critical: true,
    run: () => analyze({ channels: [{ name: 'Sàn', text: 'Mã đơn,SKU,Số lượng,Doanh thu,Phí thanh toán,Trợ giá Shopee\nY1,A,1,100.000,-5.000,10.000\nY2,A,1,100.000,-5.000,0\nY3,A,1,100.000,1.000,0\n' }], costsText: 'Mã hàng,Giá vốn\nA,60.000\n' }), checks: [
    ['lãi', (r) => [r.skus[0].fees, r.skus[0].profit], ['9000', '111000']],
    ['cảnh báo', (r) => codes(r).sort(), ['SIGN_MIXED', 'UNMAPPED_COLUMN']],
  ] },
  { id: 'EP-11', title: 'Phân bổ theo số lượng thuần (--phan-bo so-luong)', critical: false, run: () => main({ allocateBy: 'so-luong' }), checks: [
    ['Shopee SP02', (r) => cell(r, 'Shopee', 'SP02').allocated_costs, '52800'],
    ['tổng không đổi', (r) => [r.summary.allocated_costs, r.invariants.channel_costs_fully_accounted], ['290000', true]],
  ] },
  { id: 'EP-12', title: 'Chi phí ghi cho kênh không có file: lỗi, chưa phân bổ, tổng vẫn khớp', critical: true, run: () => main({}, 'Lazada,Quảng cáo Lazada,10.000,,\n'), checks: [
    ['chưa phân bổ', (r) => [r.summary.channel_costs_total, r.summary.channel_costs_unallocated, r.summary.profit_known], ['300000', '10000', '239500']],
    ['lỗi', (r) => codes(r).includes('COST_CHANNEL_UNKNOWN'), true],
    ['bất biến', (r) => r.invariants.channel_costs_fully_accounted, true],
  ] },
  { id: 'EP-13', title: 'Thiếu file giá vốn / thiếu cột / tên kênh trùng: dừng với mã lỗi rõ', critical: true, run: () => [
    thrown(() => analyze({ channels: CH(), costsText: '' })),
    thrown(() => analyze({ channels: [{ name: 'Sàn', text: 'Mã đơn,Tên\nA,B\n' }], costsText: COST_AB })),
    thrown(() => analyze({ channels: [{ name: 'Shopee', text: rd(SHOPEE) }, { name: 'shopee', text: rd(SHOPEE) }], costsText: COST_AB })),
  ], checks: [
    ['mã lỗi', (r) => r, ['NO_COST_FILE', 'COLUMN_NOT_FOUND', 'USAGE']],
  ] },
  { id: 'EP-14', title: 'File Excel: các sheet; mã thiếu giá vốn ghi "chưa tính"; lãi là ô số', critical: false, run: () => { const sh = sheets(main()); return { sh, buf: xlsx(sh) }; }, checks: [
    ['sheet', ({ sh }) => sh.map((s) => s.name), ['Tong hop', 'Theo kenh', 'Theo SKU', 'Don lo', 'Phi san', 'Chi phi kenh', 'Loi']],
    ['SP05', ({ sh }) => sh[2].rows.find((x) => x['Mã hàng'] === 'SP05')['Lãi'], 'chưa tính (thiếu giá vốn)'],
    ['ô số', ({ buf }) => /<c r="M2"[^>]*><v>2200<\/v>/.test(unzipEntry(buf, 'xl/worksheets/sheet3.xml')), true],
  ] },
];
