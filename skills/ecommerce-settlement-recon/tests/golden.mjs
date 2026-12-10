// Golden cases. Samples (DỮ LIỆU MẪU) worked by hand:
//   Shopee (fees written negative): S1 two lines 157.500 + 90.500 = 248.000; S2 144.800; S3 returned 100.000 − 10.000 − 90.000
//   − 2.000 = −2.000; S4 108.600; S5 250.000 − 25.000 − 50.000 − 13.500 − 5.000 − 2.500 = 154.000 but file says 145.000 (the
//   −9.000 sits in an unrecognised column "Điều chỉnh"); S6 72.400. Total 716.800. Fees: cố định 51.900, thanh toán 20.200,
//   dịch vụ 5.000; thuế 12.100. Withdrawn 392.800 + 250.000 = 642.800; wallet 0 + 716.800 − 642.800 = 74.000 = stated.
//   TikTok (positive): T1 79.350, T2 80.550, T3 63.600, T4 refund after payout −50.000 → 173.500. Fees 16.200 + 8.100 + 18.000,
//   tax 4.200. Wallet 60.000 + 173.500 − 223.500 = 10.000 ≠ stated 15.000.
//   Own list: S4 115.000 vs 120.000; S6 missing; S7 (25/11) and T5 (29/11) not paid = 200.000 still at the marketplace;
//   S8 cancelled, not paid (fine); T3 cancelled but paid; S5, T4 refunded but booked "Hoàn thành".
//   Bank: W-S1 → 12/11, W-T1 → 22/11, W-S2 → 27/11 (each within 3 days); 28/11 "SHOPEE HOAN PHI" 15.000 unexplained.
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFileSync, readdirSync, mkdtempSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { reconcile } from '../scripts/settle.mjs';
import { sheets } from '../scripts/settlement-recon.mjs';
import { str } from '../scripts/_lib/decimal.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const dir = join(root, 'examples', 'input');
const F = (n) => join(dir, n);
export const fixtures = readdirSync(dir).map(F);
const rd = (n) => readFileSync(F(n), 'utf8');
const SAMPLE = { reports: [{ channel: 'Shopee', name: 'shopee-thu-nhap-11-2026.csv', text: rd('shopee-thu-nhap-11-2026.csv') }, { channel: 'TikTok', name: 'tiktok-statement-11-2026.csv', text: rd('tiktok-statement-11-2026.csv') }],
  ownText: rd('don-hang-11-2026.csv'), payoutText: rd('rut-tien-11-2026.csv'), walletText: rd('vi-san-11-2026.csv'), bankText: rd('sao-ke-chuan-0000000001.csv') };
const R = reconcile(SAMPLE, { cutoff: '2026-11-30' });
const codes = (r) => r.issues.map((i) => [i.level, i.code, i.ref]);
const H = 'Mã đơn hàng,Ngày hoàn thành,Doanh thu trước giảm giá,Hoàn tiền,Phí cố định,Tiền sàn trả\n';
const rep = (channel, name, rows) => ({ channel, name, text: H + rows });
const thrown = (f) => { try { f(); return 'không lỗi'; } catch (e) { return e.code; } };
const cli = join(root, 'scripts', 'settlement-recon.mjs');
const treeSha = (d) => readdirSync(d).sort().map((n) => `${n}:${createHash('sha256').update(readFileSync(join(d, n))).digest('hex')}`).join('|');
const ALL = ['--san', `Shopee=${F('shopee-thu-nhap-11-2026.csv')}`, '--san', `TikTok=${F('tiktok-statement-11-2026.csv')}`, '--don', F('don-hang-11-2026.csv'), '--rut', F('rut-tien-11-2026.csv'), '--vi', F('vi-san-11-2026.csv'), '--sao-ke', F('sao-ke-chuan-0000000001.csv'), '--den-ngay', '30/11/2026'];

export const cases = [
  { id: 'ES-01', title: 'Mẫu: 2 kênh, 10 đơn được trả 890.300; 2 đơn chưa được trả 200.000; 3 lần rút đều thấy tiền về; 2 lỗi, 7 cảnh báo', critical: true, run: () => R.summary, checks: [
    ['tổng', (s) => [s.channels, s.orders_settled, s.settlement_total, s.unsettled_orders, s.unsettled_amount, s.payouts, s.payouts_matched, s.errors, s.warnings, s.infos, s.checks_not_run], [2, 10, '890300', 2, '200000', 3, 3, 2, 7, 2, []]],
  ] },
  { id: 'ES-02', title: 'Từng đơn: tiền sàn trả = doanh thu − giảm giá shop − hoàn − phí − thuế, dấu âm (Shopee) và dương (TikTok) như nhau; đơn nhiều dòng cộng lại; loại hoàn', critical: true, run: () => R.orders, checks: [
    ['đơn', (os) => os.map((o) => [o.order, str(o.gross), str(o.discount), str(o.refund), str(o.fee), str(o.tax), str(o.settlement), str(o.diff), o.refund_kind]), [
      ['S1', '300000', '20000', '0', '27800', '4200', '248000', '0', ''], ['S2', '160000', '0', '0', '12800', '2400', '144800', '0', ''],
      ['S3', '100000', '10000', '90000', '2000', '0', '-2000', '0', 'trả hàng, hoàn đủ'], ['S4', '120000', '0', '0', '9600', '1800', '108600', '0', ''],
      ['S5', '250000', '25000', '50000', '18500', '2500', '145000', '-9000', 'hoàn tiền không trả hàng'], ['S6', '80000', '0', '0', '6400', '1200', '72400', '0', ''],
      ['T1', '110000', '10000', '0', '19000', '1650', '79350', '0', ''], ['T2', '90000', '0', '0', '8100', '1350', '80550', '0', ''],
      ['T3', '90000', '10000', '0', '15200', '1200', '63600', '0', ''], ['T4', '0', '0', '50000', '0', '0', '-50000', '0', 'trừ lại sau khi đã quyết toán']]],
  ] },
  { id: 'ES-03', title: 'Vấn đề: cột lạ không tính, đơn lệch công thức, lệch tiền với sổ, hoàn mà sổ ghi hoàn thành, hủy mà được trả, đơn sàn trả nhưng sổ không có, ví lệch, tiền về không rõ', critical: true, run: () => R.issues, checks: [
    ['mã', (is) => is.map((i) => [i.level, i.code, i.ref]), [
      ['warning', 'UNMAPPED_COLUMN', 'Shopee · Điều chỉnh'], ['error', 'SETTLEMENT_FORMULA', 'Shopee:S5'], ['warning', 'AMOUNT_DIFF', 'Shopee:S4'], ['warning', 'REFUND_NOT_IN_BOOKS', 'Shopee:S5'],
      ['info', 'UNSETTLED', 'Shopee:S7'], ['warning', 'CANCELLED_BUT_SETTLED', 'TikTok:T3'], ['warning', 'REFUND_NOT_IN_BOOKS', 'TikTok:T4'], ['info', 'UNSETTLED', 'TikTok:T5'],
      ['warning', 'NOT_IN_BOOKS', 'Shopee:S6'], ['error', 'WALLET_MISMATCH', 'TikTok'], ['warning', 'BANK_UNEXPLAINED', 'sao kê:7']]],
    ['lời', (is) => [is[1].message, is[4].message, is[9].message], [
      'Shopee đơn S5: tiền sàn trả 145.000 ≠ doanh thu 250.000 − giảm giá shop 25.000 − hoàn 50.000 − phí 18.500 − thuế 2.500 = 154.000 (lệch -9.000)',
      'Đơn S7 (Shopee, 2026-11-25, 130.000) chưa có trong báo cáo của sàn — 5 ngày tính tới 2026-11-30',
      'Ví TikTok: đầu kỳ 60.000 + sàn trả 173.500 − rút 223.500 = 10.000 ≠ số dư cuối kỳ 15.000 (lệch 5.000)']],
  ] },
  { id: 'ES-04', title: 'Phí và thuế sàn khấu trừ theo kênh × cột × tháng (lấy đúng tên cột trong báo cáo, không biểu phí dựng sẵn)', critical: true, run: () => R.fees, checks: [
    ['phí', (fs) => fs.map((f) => [f.channel, f.kind, f.column, f.month, str(f.amount), f.orders]), [
      ['Shopee', 'phí', 'Phí cố định', '2026-11', '51900', 5], ['Shopee', 'phí', 'Phí thanh toán', '2026-11', '20200', 6], ['Shopee', 'phí', 'Phí dịch vụ', '2026-11', '5000', 1], ['Shopee', 'thuế', 'Thuế sàn khấu trừ', '2026-11', '12100', 5],
      ['TikTok', 'phí', 'Platform commission fee', '2026-11', '16200', 3], ['TikTok', 'phí', 'Transaction fee', '2026-11', '8100', 3], ['TikTok', 'phí', 'Affiliate commission', '2026-11', '18000', 2], ['TikTok', 'thuế', 'Tax withheld', '2026-11', '4200', 3]]],
  ] },
  { id: 'ES-05', title: 'Kênh: tổng tiền, đã rút, ví đầu + trả − rút = cuối (tính và sàn ghi), đơn chưa được trả theo kênh', critical: true, run: () => R.channels, checks: [
    ['kênh', (cs) => cs.map((c) => [c.channel, c.orders, str(c.settlement), str(c.fee), str(c.tax), str(c.payouts), str(c.opening), str(c.closing_computed), str(c.closing_stated), c.unsettled_orders, str(c.unsettled_amount)]), [
      ['Shopee', 6, '716800', '77100', '12100', '642800', '0', '74000', '74000', 1, '130000'], ['TikTok', 4, '173500', '42300', '4200', '223500', '60000', '10000', '15000', 1, '70000']]],
    ['khớp ngân hàng', () => R.payouts.map((p) => [p.ref, p.bank?.line, p.bank?.date]), [['W-S1', 3, '2026-11-12'], ['W-S2', 6, '2026-11-27'], ['W-T1', 4, '2026-11-22']]],
  ] },
  { id: 'ES-06', title: 'Rút tiền ↔ sao kê: đúng 3 ngày thì khớp, 4 ngày thì không; tiền về trước ngày rút không tính; hai khoản cùng số tiền thì chọn theo mã giao dịch, không có mã thì không tự chọn', critical: true, run: () => {
    const B = 'Ngày giao dịch,Số tham chiếu,Nội dung,Ghi nợ,Ghi có\n';
    const go = (payouts, bank) => reconcile({ reports: [rep('Shopee', 's.csv', 'A1,01/11/2026,100,,-10,90\n')], payoutText: 'Kênh,Ngày,Mã giao dịch,Số tiền\n' + payouts, bankText: B + bank });
    return {
      edge: go('Shopee,10/11/2026,W1,500\nShopee,10/11/2026,W2,600\nShopee,10/11/2026,W3,700\n', '13/11/2026,F1,SHOPEE,,500\n14/11/2026,F2,SHOPEE,,600\n09/11/2026,F3,SHOPEE,,700\n'),
      pick: go('Shopee,10/11/2026,W9,800\n', '11/11/2026,F4,CK den,,800\n11/11/2026,F5,RUT W9,,800\n'),
      amb: go('Shopee,10/11/2026,,900\n', '11/11/2026,F6,SHOPEE A,,900\n12/11/2026,F7,SHOPEE B,,900\n'),
      // withdrawals written negative; bank with one signed column: the −500 debit is not an incoming transfer
      neg: reconcile({ reports: [rep('Shopee', 's.csv', 'A1,01/11/2026,100,,-10,90\n')], payoutText: 'Kênh,Ngày,Số tiền\nShopee,10/11/2026,-300\n', bankText: 'Ngày giao dịch,Nội dung,Số tiền\n11/11/2026,SHOPEE RUT,300\n12/11/2026,SHOPEE PHI,-500\n' }),
    };
  }, checks: [
    ['biên', ({ edge }) => [edge.payouts.map((p) => p.bank?.line ?? null), codes(edge)], [[2, null, null], [['error', 'PAYOUT_NOT_IN_BANK', 'rút tiền:3'], ['error', 'PAYOUT_NOT_IN_BANK', 'rút tiền:4'], ['warning', 'BANK_UNEXPLAINED', 'sao kê:3'], ['warning', 'BANK_UNEXPLAINED', 'sao kê:4']]]],
    ['chọn theo mã', ({ pick }) => [pick.payouts[0].bank?.line, codes(pick)], [3, []]],
    ['số âm', ({ neg }) => [str(neg.payouts[0].amount), neg.payouts[0].bank?.line, codes(neg)], ['300', 2, []]],
    ['không tự chọn', ({ amb }) => [amb.payouts[0].bank, codes(amb).map((c) => c[1])], [null, ['PAYOUT_AMBIGUOUS', 'BANK_UNEXPLAINED', 'BANK_UNEXPLAINED']]],
  ] },
  { id: 'ES-07', title: 'Một đơn được trả hai lần ở hai báo cáo → lỗi; khoản trừ lại (âm) không tính là trả trùng; tiền sàn trả lặp trên mọi dòng của đơn → lệch công thức kèm gợi ý', critical: true, run: () => ({
    dup: reconcile({ reports: [rep('Shopee', 'a.csv', 'A1,01/11/2026,100,,-10,90\n'), rep('Shopee', 'b.csv', 'A1,08/11/2026,100,,-10,90\nA2,08/11/2026,50,,-5,45\n'), rep('Shopee', 'c.csv', 'A2,20/11/2026,0,-45,0,-45\n')] }),
    rep: reconcile({ reports: [rep('Shopee', 'r.csv', 'A3,01/11/2026,100,,-10,140\nA3,01/11/2026,50,,-5,140\n')] }),
  }), checks: [
    ['trùng', ({ dup }) => codes(dup), [['error', 'DUP_SETTLEMENT', 'Shopee:A1']]],
    ['lặp', ({ rep: r }) => [codes(r), r.issues[0].message.endsWith('thì bị cộng trùng')], [[['error', 'SETTLEMENT_FORMULA', 'Shopee:A3']], true]],
  ] },
  { id: 'ES-08', title: 'Dấu: cột phí có ô trống vẫn xác định đúng dấu; cột có cả âm và dương → cảnh báo, số ngược dấu là hoàn phí', critical: true, run: () => ({
    blank: reconcile({ reports: [{ channel: 'Lazada', name: 'l.csv', text: 'Mã đơn hàng,Doanh thu trước giảm giá,Phí cố định,Phí xử lý,Tiền sàn trả\nL1,100,,-5,95\nL2,100,,-5,95\nL3,100,-10,-5,85\n' }] }),
    mixed: reconcile({ reports: [rep('Shopee', 'm.csv', 'B1,01/11/2026,100,,-10,90\nB2,01/11/2026,100,,-10,90\nB3,01/11/2026,100,,4,104\n')] }),
  }), checks: [
    ['trống', ({ blank }) => [blank.orders.map((o) => str(o.fee)), codes(blank)], [['5', '5', '15'], []]],
    ['âm dương', ({ mixed }) => [mixed.orders.map((o) => str(o.fee)), codes(mixed).map((c) => c[1])], [['10', '10', '-4'], ['SIGN_MIXED']]],
  ] },
  { id: 'ES-09', title: 'Trạng thái đơn: "Hoàn thành" không phải hoàn tiền; đơn hủy / trả hàng chưa được trả thì không báo; không so tiền với khoản trừ lại; mặc định tính tới ngày muộn nhất', critical: true, run: () => reconcile({
    reports: [rep('Shopee', 's.csv', 'C1,05/11/2026,100,,-10,90\nC4,06/11/2026,0,-30,0,-30\nC2,07/11/2026,0,,-5,-5\nC6,30/11/2026,50,,-5,45\nC6,01/12/2026,20,,-2,18\n')],
    ownText: 'Mã đơn,Kênh,Ngày đặt,Trạng thái,Tiền hàng sau giảm giá\nC1,Shopee,01/11/2026,Hoàn thành,100\nC2,Shopee,02/11/2026,Đã hủy,50\nC3,Shopee,03/11/2026,Trả hàng,60\nC4,Shopee,04/11/2026,Trả hàng,30\nC5,Shopee,10/11/2026,Đang giao,70\n',
  }), checks: [
    ['vấn đề (đơn hủy bị trừ phí không phải "hủy mà được trả")', (r) => codes(r), [['info', 'UNSETTLED', 'Shopee:C5'], ['warning', 'NOT_IN_BOOKS', 'Shopee:C6']]],
    ['ngày', (r) => [r.cutoff, r.unsettled[0].age, r.summary.checks_not_run], ['2026-12-01', 21, ['S3', 'S4']]],
    ['đơn nhiều ngày lấy ngày muộn nhất', (r) => [r.orders.find((o) => o.order === 'C6').date, r.fees.filter((f) => f.month === '2026-12').length], ['2026-12-01', 1]],
  ] },
  { id: 'ES-10', title: 'Thiếu cột / thiếu dữ liệu / tham số sai → dừng; ví và rút tiền ghi kênh không có báo cáo → cảnh báo; số không đọc được → lỗi', critical: true, run: () => ({
    noOrder: thrown(() => reconcile({ reports: [{ channel: 'X', name: 'x.csv', text: 'Ngày,Tiền sàn trả\n01/11/2026,1\n' }] })),
    none: thrown(() => reconcile({ reports: [] })),
    win: thrown(() => reconcile({ reports: [rep('Shopee', 's.csv', 'A1,01/11/2026,100,,-10,90\n')] }, { windowDays: -1 })),
    bankCol: thrown(() => reconcile({ reports: [rep('Shopee', 's.csv', 'A1,01/11/2026,100,,-10,90\n')], bankText: 'Ngày giao dịch,Nội dung\n01/11/2026,a\n' })),
    names: reconcile({ reports: [rep('Shopee', 's.csv', 'A1,01/11/2026,100,,-10,9x\n')], payoutText: 'Kênh,Ngày,Số tiền\nLazada,02/11/2026,90\n', walletText: 'Kênh,Số dư đầu kỳ\nTiki,0\n' }),
  }), checks: [
    ['dừng', ({ noOrder, none, win, bankCol }) => [noOrder, none, win, bankCol], ['MISSING_COLUMN', 'NO_DATA', 'USAGE', 'MISSING_COLUMN']],
    ['cảnh báo', ({ names }) => codes(names), [['error', 'BAD_NUMBER', 's.csv:2'], ['error', 'SETTLEMENT_FORMULA', 'Shopee:A1'], ['warning', 'PAYOUT_CHANNEL', 'rút tiền:2'], ['warning', 'WALLET_CHANNEL', 'ví sàn:2']]],
  ] },
  { id: 'ES-11', title: 'CLI: Excel 8 sheet; JSON không có BigInt; --out trong thư mục đầu vào, thiếu --san, tham số lạ, ngày sai → exit 2; không sửa đầu vào', critical: true, run: () => {
    const before = treeSha(dir);
    const out = mkdtempSync(join(tmpdir(), 'es-'));
    const a = spawnSync(process.execPath, [cli, ...ALL, '--out', join(out, 'kq')], { encoding: 'utf8' });
    const inside = spawnSync(process.execPath, [cli, ...ALL, '--out', join(dir, 'kq')], { encoding: 'utf8' });
    const none = spawnSync(process.execPath, [cli, '--don', F('don-hang-11-2026.csv')], { encoding: 'utf8' });
    const odd = spawnSync(process.execPath, [cli, ...ALL, '--la'], { encoding: 'utf8' });
    const day = spawnSync(process.execPath, [cli, ...ALL.slice(0, 2), '--den-ngay', '31/02/2026', '--out', join(out, 'k2')], { encoding: 'utf8' });
    const plain = spawnSync(process.execPath, [cli, '--san', F('tiktok-statement-11-2026.csv'), '--out', join(out, 'k3')], { encoding: 'utf8' });
    return { a, inside, none, odd, day, plain, same: treeSha(dir) === before, kq: existsSync(join(dir, 'kq')), json: JSON.parse(readFileSync(join(out, 'kq', 'result.json'), 'utf8')), j3: JSON.parse(readFileSync(join(out, 'k3', 'result.json'), 'utf8')), sh: sheets(R) };
  }, checks: [
    ['exit', ({ a, inside, none, odd, day, plain }) => [a.status, inside.status, none.status, odd.status, day.status, plain.status], [0, 2, 2, 2, 2, 0]],
    ['sheet', ({ sh }) => sh.map((x) => `${x.name}:${x.rows.length}`), ['Tong hop:8', 'Kenh:2', 'Don:10', 'Chua duoc tra:2', 'Phi:8', 'Rut tien:3', 'Van de:11', 'Kiem tra:4']],
    ['json', ({ json, j3 }) => [json.schema, json.summary.settlement_total, json.orders[0].settlement, json.payouts[0].bank, json.sources.length, j3.channels[0].channel], ['awesome-ke-toan/ecommerce-settlement-recon-result@1', '890300', '248000', { line: 3, date: '2026-11-12' }, 6, 'tiktok-statement-11-2026']],
    ['không sửa', ({ same, kq }) => [same, kq], [true, false]],
  ] },
];
