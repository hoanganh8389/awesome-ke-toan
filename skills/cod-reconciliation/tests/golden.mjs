// Golden cases. Samples (DỮ LIỆU MẪU) worked by hand:
//   GHN (fees positive, session column): P1 GA1 300.000 − 25.000 − 3.000 = 272.000, GA2 128.000, GA3 returned −22.000 − 11.000
//   = −33.000 → 367.000. P2 GA4 delivered but charged return fee 11.000 → 167.000; GA5 180.000 − 22.000 = 158.000 but file
//   says 150.000 (−8.000); GA6 225.000 (book COD 280.000, collected 250.000) → 542.000. P3 GA7 lost −22.000 (no
//   compensation), GA8 lost −22.000 + 120.000 = 98.000, GA1 again 272.000 → 348.000. COD 1.380.000, fees 207.000 + 22.000
//   + 6.000 = 235.000, compensation 120.000, net 1.257.000.
//   GHTK (fees negative, no session column → one session per date): 05/11 364.800 + 87.000 = 451.800; 12/11 K3 "Đã hoàn"
//   but COD 120.000 → 87.000, K4 62.500 → 149.500. COD 730.000, fees 117.000, tax 11.700, net 601.300.
//   Book: D9 delivered 20/11 not reconciled (220.000), D10 in transit, KD3 booked delivered but carrier says returned, K4
//   not in the book; D3 / KD5 returned and D7 in transit need nothing.
//   Bank: P1 → 04/11, GHTK 05/11 → 06/11, P2 → 12/11; P3 nothing; GHTK 12/11 two 149.500 credits without a name → not
//   picked; 20/11 "GHN BOI THUONG" 50.000 unexplained.
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFileSync, readdirSync, mkdtempSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { reconcile, statusOf } from '../scripts/cod.mjs';
import { sheets } from '../scripts/cod-recon.mjs';
import { str } from '../scripts/_lib/decimal.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const dir = join(root, 'examples', 'input');
const F = (n) => join(dir, n);
export const fixtures = readdirSync(dir).map(F);
const rd = (n) => readFileSync(F(n), 'utf8');
const SAMPLE = { reports: [{ carrier: 'GHN', name: 'ghn-doi-soat-11-2026.csv', text: rd('ghn-doi-soat-11-2026.csv') }, { carrier: 'GHTK', name: 'ghtk-doi-soat-11-2026.csv', text: rd('ghtk-doi-soat-11-2026.csv') }],
  ownText: rd('don-cod-11-2026.csv'), bankText: rd('sao-ke-chuan-0000000001.csv') };
const R = reconcile(SAMPLE);
const codes = (r) => r.issues.map((i) => [i.level, i.code, i.ref]);
const H = 'Mã phiên,Ngày đối soát,Mã vận đơn,Trạng thái,Tiền thu hộ,Phí giao hàng,Thực nhận\n';
const rep = (name, rows, carrier = 'GHN') => ({ carrier, name, text: H + rows });
const B = 'Ngày giao dịch,Số tham chiếu,Nội dung,Ghi nợ,Ghi có\n';
const thrown = (f) => { try { f(); return 'không lỗi'; } catch (e) { return e.code; } };
const cli = join(root, 'scripts', 'cod-recon.mjs');
const treeSha = (d) => readdirSync(d).sort().map((n) => `${n}:${createHash('sha256').update(readFileSync(join(d, n))).digest('hex')}`).join('|');
const ALL = ['--hang', `GHN=${F('ghn-doi-soat-11-2026.csv')}`, '--hang', `GHTK=${F('ghtk-doi-soat-11-2026.csv')}`, '--don', F('don-cod-11-2026.csv'), '--sao-ke', F('sao-ke-chuan-0000000001.csv'), '--den-ngay', '30/11/2026'];

export const cases = [
  { id: 'CD-01', title: 'Mẫu: 2 hãng, 13 vận đơn, thu hộ 2.110.000, thực nhận 1.858.300; 5 phiên, 3 phiên thấy tiền về; 1 đơn đã giao chưa đối soát 220.000; 4 lỗi, 8 cảnh báo', critical: true, run: () => R.summary, checks: [
    ['tổng', (s) => [s.carriers, s.waybills, s.cod_total, s.net_total, s.sessions, s.sessions_matched, s.not_remitted, s.not_remitted_amount, s.in_transit, s.errors, s.warnings, s.infos, s.checks_not_run], [2, 13, '2110000', '1858300', 5, 3, 1, '220000', 1, 4, 8, 1, []]],
    ['tính tới ngày muộn nhất', () => R.cutoff, '2026-11-25'],
  ] },
  { id: 'CD-02', title: 'Từng vận đơn: thực nhận = thu hộ + bồi thường − phí − thuế, phí ghi dương (GHN) và âm (GHTK) như nhau; nhóm trạng thái; phí hoàn tách riêng', critical: true, run: () => R.waybills, checks: [
    ['vận đơn', (bs) => bs.map((b) => [b.session, b.tracking, b.state, str(b.cod), str(b.compensation), str(b.fee), str(b.return_fee), str(b.tax), str(b.net), str(b.diff)]), [
      ['P1', 'GA1', 'delivered', '300000', '0', '28000', '0', '0', '272000', '0'], ['P1', 'GA2', 'delivered', '150000', '0', '22000', '0', '0', '128000', '0'],
      ['P1', 'GA3', 'returned', '0', '0', '33000', '11000', '0', '-33000', '0'], ['P2', 'GA4', 'delivered', '200000', '0', '33000', '11000', '0', '167000', '0'],
      ['P2', 'GA5', 'delivered', '180000', '0', '22000', '0', '0', '150000', '-8000'], ['P2', 'GA6', 'delivered', '250000', '0', '25000', '0', '0', '225000', '0'],
      ['P3', 'GA7', 'lost', '0', '0', '22000', '0', '0', '-22000', '0'], ['P3', 'GA8', 'lost', '0', '120000', '22000', '0', '0', '98000', '0'],
      ['P3', 'GA1', 'delivered', '300000', '0', '28000', '0', '0', '272000', '0'],
      ['2026-11-05', 'K1', 'delivered', '400000', '0', '32000', '0', '3200', '364800', '0'], ['2026-11-05', 'K2', 'delivered', '120000', '0', '30000', '0', '3000', '87000', '0'],
      ['2026-11-12', 'K3', 'returned', '120000', '0', '30000', '0', '3000', '87000', '0'], ['2026-11-12', 'K4', 'delivered', '90000', '0', '25000', '0', '2500', '62500', '0']]],
  ] },
  { id: 'CD-03', title: 'Vấn đề: phí hoàn trên đơn đã giao, thực nhận lệch, thất lạc chưa bồi thường, hoàn mà vẫn thu hộ, đối soát trùng, thu thiếu, đã giao chưa đối soát, lệch trạng thái, đơn lạ, phiên không rõ / chưa về, tiền về không rõ', critical: true, run: () => R.issues, checks: [
    ['mã', (is) => is.map((i) => [i.level, i.code, i.ref]), [
      ['warning', 'RETURN_FEE_ON_DELIVERED', 'GHN:GA4'], ['error', 'NET_FORMULA', 'GHN:GA5'], ['warning', 'LOST_PARCEL', 'GHN:GA7'], ['warning', 'COD_ON_RETURN', 'GHTK:K3'],
      ['error', 'DUP_COD', 'GHN:GA1'], ['error', 'COD_DIFF', 'GHN:GA6'], ['warning', 'NOT_REMITTED', 'GHN:GA9'], ['info', 'IN_TRANSIT', 'GHN:GA10'],
      ['warning', 'STATUS_DIFF', 'GHTK:K3'], ['warning', 'NOT_IN_BOOKS', 'GHTK:K4'], ['warning', 'SESSION_AMBIGUOUS', 'GHTK:phiên 2026-11-12'],
      ['error', 'SESSION_NOT_IN_BANK', 'GHN:phiên P3'], ['warning', 'BANK_UNEXPLAINED', 'sao kê:8']]],
    ['lời', (is) => [is[1].message, is[5].message, is[6].message, is[10].message, is[11].message], [
      'GHN vận đơn GA5: thực nhận 150.000 ≠ thu hộ 180.000 − phí 22.000 = 158.000 (lệch -8.000)',
      'GHN vận đơn GA6 (đơn D6): hãng ghi thu hộ 250.000, sổ 280.000 (thiếu 30.000)',
      'GHN vận đơn GA9 (đơn D9): sổ ghi "Đã giao", thu hộ 220.000, chưa có trong bảng đối soát nào — 5 ngày tính tới 2026-11-25',
      'GHTK phiên 2026-11-12 149.500: 2 khoản tiền về cùng số tiền (sao kê:6, sao kê:7) — không tự chọn',
      'GHN phiên P3 (2026-11-17) 348.000: không thấy tiền về tài khoản trong 3 ngày']],
  ] },
  { id: 'CD-04', title: 'Theo hãng: thu hộ, phí, thuế, bồi thường, thực nhận, đã về / chưa thấy về, còn ở hãng; phiên ↔ sao kê; phí theo hãng × cột × tháng', critical: true, run: () => R, checks: [
    ['hãng', (r) => r.carriers.map((c) => [c.carrier, c.waybills, c.delivered, c.returned, c.lost, str(c.cod), str(c.compensation), str(c.fee), str(c.tax), str(c.net), c.sessions, str(c.received), str(c.not_received), str(c.not_remitted), str(c.in_transit)]), [
      ['GHN', 9, 6, 1, 2, '1380000', '120000', '235000', '0', '1257000', 3, '909000', '348000', '220000', '175000'],
      ['GHTK', 4, 3, 1, 0, '730000', '0', '117000', '11700', '601300', 2, '451800', '149500', '0', '0']]],
    ['phiên', (r) => r.sessions.map((s) => [s.carrier, s.session, s.waybills, str(s.net), s.state, s.bank?.line ?? null]), [
      ['GHN', 'P1', 3, '367000', 'đã về', 2], ['GHN', 'P2', 3, '542000', 'đã về', 5], ['GHN', 'P3', 3, '348000', 'CHƯA THẤY', null],
      ['GHTK', '2026-11-05', 2, '451800', 'đã về', 4], ['GHTK', '2026-11-12', 2, '149500', 'nhiều khoản khớp', null]]],
    ['phí', (r) => r.fees.map((f) => [f.carrier, f.kind, f.column, f.month, str(f.amount), f.waybills]), [
      ['GHN', 'phí', 'Phí giao hàng', '2026-11', '207000', 9], ['GHN', 'phí', 'Phí khai giá', '2026-11', '6000', 2], ['GHN', 'phí', 'Phí hoàn', '2026-11', '22000', 2],
      ['GHTK', 'phí', 'Phí vận chuyển', '2026-11', '115000', 4], ['GHTK', 'phí', 'Phí bảo hiểm', '2026-11', '2000', 1], ['GHTK', 'thuế', 'Thuế GTGT phí', '2026-11', '11700', 4]]],
  ] },
  { id: 'CD-05', title: 'Phiên ↔ sao kê: đúng 3 ngày thì khớp, 4 ngày thì không, tiền về trước ngày phiên không tính; nhiều khoản cùng số tiền chọn theo mã phiên / tên hãng, không có thì không tự chọn; phiên âm, phiên không ngày; cột tiền có dấu bỏ dòng âm', critical: true, run: () => ({
    edge: reconcile({ reports: [rep('e.csv', 'S1,10/11/2026,A1,Giao thành công,520,20,500\nS2,10/11/2026,A2,Giao thành công,620,20,600\nS3,10/11/2026,A3,Giao thành công,720,20,700\n')], bankText: B + '13/11/2026,F1,GHN,,500\n14/11/2026,F2,GHN,,600\n09/11/2026,F3,GHN,,700\n' }),
    pick: reconcile({ reports: [rep('p.csv', 'X9,10/11/2026,A1,Giao thành công,820,20,800\nZ77,10/11/2026,A2,Giao thành công,920,20,900\n')], bankText: B + '11/11/2026,F1,CK den,,800\n11/11/2026,F2,TT X9,,800\n11/11/2026,F3,KH A,,900\n11/11/2026,F4,GHN TRA COD,,900\n' }),
    amb: reconcile({ reports: [rep('a.csv', 'Q,10/11/2026,A1,Giao thành công,920,20,900\n')], bankText: B + '11/11/2026,F1,GHN A,,900\n12/11/2026,F2,GHN B,,900\n' }),
    misc: reconcile({ reports: [rep('m.csv', 'N,10/11/2026,C1,Chuyển hoàn,0,30,-30\nS5,,C2,Giao thành công,100,10,90\nM,10/11/2026,C3,Giao thành công,310,10,300\nZ,10/11/2026,C4,Chuyển hoàn,0,0,0\n')], bankText: 'Ngày giao dịch,Nội dung,Số tiền\n11/11/2026,GHN,300\n12/11/2026,GHN PHI,-300\n' }),
  }), checks: [
    ['biên', ({ edge }) => [edge.sessions.map((s) => s.bank?.line ?? null), codes(edge)], [[2, null, null], [['error', 'SESSION_NOT_IN_BANK', 'GHN:phiên S2'], ['error', 'SESSION_NOT_IN_BANK', 'GHN:phiên S3'], ['warning', 'BANK_UNEXPLAINED', 'sao kê:3'], ['warning', 'BANK_UNEXPLAINED', 'sao kê:4']]]],
    ['chọn theo mã phiên / tên hãng', ({ pick }) => [pick.sessions.map((s) => s.bank?.line), codes(pick)], [[3, 5], []]],
    ['không tự chọn', ({ amb }) => [amb.sessions[0].bank, codes(amb).map((c) => c[1])], [null, ['SESSION_AMBIGUOUS', 'BANK_UNEXPLAINED', 'BANK_UNEXPLAINED']]],
    ['âm / bằng 0 / không ngày / có dấu', ({ misc }) => [misc.sessions.map((s) => [s.session, s.state, s.bank?.line ?? null]), codes(misc), misc.bank.length, str(misc.carriers[0].not_received)], [[['N', 'không có tiền về', null], ['S5', 'không rõ ngày', null], ['M', 'đã về', 2], ['Z', 'không có tiền về', null]], [['warning', 'SESSION_NO_DATE', 'GHN:phiên S5'], ['info', 'SESSION_NOT_POSITIVE', 'GHN:phiên N'], ['info', 'SESSION_NOT_POSITIVE', 'GHN:phiên Z']], 1, '90']],
  ] },
  { id: 'CD-06', title: 'Một vận đơn có tiền thu hộ ở hai phiên → lỗi trùng; phí trừ thêm (thu hộ 0) ở phiên sau không tính là trùng; nhiều dòng cùng vận đơn trong một phiên được cộng', critical: true, run: () => reconcile({ reports: [rep('d.csv', 'S1,01/11/2026,B1,Giao thành công,100,10,90\nS1,02/11/2026,B1,Giao thành công,0,5,-5\nS2,08/11/2026,B1,Giao thành công,100,10,90\nS2,08/11/2026,B2,Chuyển hoàn,0,12,-12\nS3,15/11/2026,B2,Chuyển hoàn,0,3,-3\n')] }), checks: [
    ['trùng', (r) => codes(r), [['error', 'DUP_COD', 'GHN:B1']]],
    ['cộng dòng, ngày muộn nhất', (r) => r.waybills.map((b) => [b.session, b.tracking, b.date, str(b.cod), str(b.fee), str(b.net), b.lines]), [['S1', 'B1', '2026-11-02', '100', '15', '85', [2, 3]], ['S2', 'B1', '2026-11-08', '100', '10', '90', [4]], ['S2', 'B2', '2026-11-08', '0', '12', '-12', [5]], ['S3', 'B2', '2026-11-15', '0', '3', '-3', [6]]]],
  ] },
  { id: 'CD-07', title: 'Dấu: ô phí trống vẫn xác định dấu; cột có cả âm và dương → cảnh báo, số ngược dấu là hoàn phí; cột "Thuế" trừ riêng; cột số không nhận ra → cảnh báo, không tính', critical: true, run: () => reconcile({ reports: [{ carrier: 'GHN', name: 'x.csv', text: 'Mã vận đơn,Tiền thu hộ,Phí giao hàng,Phí COD,Thuế VAT,Điều chỉnh,Thực nhận\nA1,100,,-2,-1,0,97\nA2,100,-10,-2,-1,0,87\nA3,100,-10,1,-1,0,90\n' }] }), checks: [
    ['phí / thuế', (r) => r.waybills.map((b) => [str(b.fee), str(b.tax), str(b.diff)]), [['2', '1', '0'], ['12', '1', '0'], ['9', '1', '0']]],
    ['cảnh báo', (r) => codes(r), [['warning', 'UNMAPPED_COLUMN', 'GHN · Điều chỉnh'], ['warning', 'SIGN_MIXED', 'GHN']]],
  ] },
  { id: 'CD-08', title: 'Trạng thái: "Hoàn thành" là đã giao, "Giao thất bại - chuyển hoàn" là hoàn; phí hoàn chỉ cảnh báo khi đơn đã giao; hủy mà thu hộ; thất lạc có bồi thường thì không báo', critical: true, run: () => ({
    st: ['Giao thành công', 'Hoàn thành', 'Đang giao', 'Giao thất bại - chuyển hoàn', 'Đã hủy', 'Hư hỏng', '', 'Đã hoàn', 'Delivered', 'Return to sender', 'Đã giao'].map(statusOf),
    r: reconcile({ reports: [{ carrier: 'GHN', name: 's.csv', text: 'Mã vận đơn,Trạng thái,Tiền thu hộ,Phí chuyển hoàn,Bồi thường,Thực nhận\nR1,Giao thất bại - chuyển hoàn,0,15,0,-15\nR2,Hoàn thành,100,15,0,85\nR3,Đã hủy,50,0,0,50\nR4,Hư hỏng,0,0,40,40\nR5,Hư hỏng,0,0,0,0\n' }] }),
  }), checks: [
    ['nhóm', ({ st }) => st, ['delivered', 'delivered', 'transit', 'returned', 'cancelled', 'lost', '', 'returned', 'delivered', 'returned', 'delivered']],
    ['vấn đề', ({ r }) => [codes(r), r.waybills.map((b) => str(b.return_fee)), r.summary.checks_not_run], [[['warning', 'RETURN_FEE_ON_DELIVERED', 'GHN:R2'], ['warning', 'COD_ON_RETURN', 'GHN:R3'], ['warning', 'LOST_PARCEL', 'GHN:R5']], ['15', '15', '0', '0', '0'], ['C3', 'C4']]],
  ] },
  { id: 'CD-09', title: 'Sổ của shop: khớp theo mã đơn khi thiếu mã vận đơn; thu thừa; sổ ghi hoàn mà hãng ghi đã giao; hủy / hoàn / thu hộ 0 / trống chưa đối soát thì không báo; thất lạc chưa đối soát → đòi bồi thường; số ngày tính tới --den-ngay; thiếu cột Hãng thì lấy hãng duy nhất', critical: true, run: () => reconcile({
    reports: [{ carrier: 'GHN', name: 'g.csv', text: 'Mã vận đơn,Mã đơn,Ngày,Trạng thái,COD,Phí,Thực nhận\nV1,O1,05/11/2026,Đã giao,150,10,140\nV2,O2,05/11/2026,Đã giao,100,10,90\n' }],
    ownText: 'Mã đơn,Mã vận đơn,Ngày gửi,Trạng thái,Tiền thu hộ\nO1,,01/11/2026,Đã giao,120\nO2,V2,01/11/2026,Hoàn hàng,100\nO4,V4,02/11/2026,Đã hủy,80\nO5,V5,02/11/2026,Hoàn hàng,80\nO6,V6,03/11/2026,Thất lạc,90\nO7,V7,04/11/2026,Đã giao,0\nO8,V8,04/11/2026,Đã giao,\nO9,V9,01/11/2026,Đã giao,60\n',
  }, { cutoff: '2026-11-30' }), checks: [
    ['vấn đề', (r) => codes(r), [['error', 'COD_DIFF', 'GHN:O1'], ['warning', 'STATUS_DIFF', 'GHN:V2'], ['warning', 'LOST_PARCEL', 'GHN:V6'], ['warning', 'NOT_REMITTED', 'GHN:V9']]],
    ['lời', (r) => [r.issues[0].message, r.issues[2].message], ['GHN đơn O1: hãng ghi thu hộ 150, sổ 120 (thừa 30)', 'GHN vận đơn V6 (đơn O6): sổ ghi "Thất lạc", chưa có trong bảng đối soát nào — 27 ngày tính tới 2026-11-30']],
    ['còn ở hãng', (r) => [r.pending.map((o) => [o.order, o.kind, o.age]), str(r.carriers[0].not_remitted)], [[['O6', 'LOST_PARCEL', 27], ['O9', 'NOT_REMITTED', 29]], '60']],
  ] },
  { id: 'CD-10', title: 'Thiếu cột / thiếu dữ liệu / tham số sai → dừng; ngày và số không đọc được → lỗi', critical: true, run: () => ({
    noTracking: thrown(() => reconcile({ reports: [{ carrier: 'X', name: 'x.csv', text: 'Mã đơn,Tiền thu hộ,Thực nhận\nO1,1,1\n' }] })),
    none: thrown(() => reconcile({ reports: [] })),
    win: thrown(() => reconcile({ reports: [rep('w.csv', 'S1,01/11/2026,A1,Đã giao,100,10,90\n')] }, { windowDays: 1.5 })),
    bankCol: thrown(() => reconcile({ reports: [rep('w.csv', 'S1,01/11/2026,A1,Đã giao,100,10,90\n')], bankText: 'Ngày giao dịch,Nội dung\n01/11/2026,a\n' })),
    ownCol: thrown(() => reconcile({ reports: [rep('w.csv', 'S1,01/11/2026,A1,Đã giao,100,10,90\n')], ownText: 'Hãng,Tiền thu hộ\nGHN,1\n' })),
    bad: reconcile({ reports: [rep('b.csv', 'S1,3x/11/2026,A1,Giao thành công,1o0,10,90\n')] }),
  }), checks: [
    ['dừng', ({ noTracking, none, win, bankCol, ownCol }) => [noTracking, none, win, bankCol, ownCol], ['MISSING_COLUMN', 'NO_DATA', 'USAGE', 'MISSING_COLUMN', 'MISSING_COLUMN']],
    ['lỗi', ({ bad }) => codes(bad), [['error', 'BAD_DATE', 'b.csv:2'], ['error', 'BAD_NUMBER', 'b.csv:2'], ['error', 'NET_FORMULA', 'GHN:A1']]],
  ] },
  { id: 'CD-11', title: 'CLI: Excel 8 sheet; JSON không có BigInt, không vòng tham chiếu; --out trong thư mục đầu vào, thiếu --hang, tham số lạ, ngày sai → exit 2; tên hãng lấy từ tên file; không sửa đầu vào', critical: true, run: () => {
    const before = treeSha(dir);
    const out = mkdtempSync(join(tmpdir(), 'cd-'));
    const a = spawnSync(process.execPath, [cli, ...ALL, '--out', join(out, 'kq')], { encoding: 'utf8' });
    const inside = spawnSync(process.execPath, [cli, ...ALL, '--out', join(dir, 'kq')], { encoding: 'utf8' });
    const none = spawnSync(process.execPath, [cli, '--don', F('don-cod-11-2026.csv')], { encoding: 'utf8' });
    const odd = spawnSync(process.execPath, [cli, ...ALL, '--la'], { encoding: 'utf8' });
    const day = spawnSync(process.execPath, [cli, ...ALL.slice(0, 2), '--den-ngay', '31/02/2026', '--out', join(out, 'k2')], { encoding: 'utf8' });
    const plain = spawnSync(process.execPath, [cli, '--hang', F('ghtk-doi-soat-11-2026.csv'), '--out', join(out, 'k3')], { encoding: 'utf8' });
    return { a, inside, none, odd, day, plain, same: treeSha(dir) === before, kq: existsSync(join(dir, 'kq')), json: JSON.parse(readFileSync(join(out, 'kq', 'result.json'), 'utf8')), j3: JSON.parse(readFileSync(join(out, 'k3', 'result.json'), 'utf8')), sh: sheets(R) };
  }, checks: [
    ['exit', ({ a, inside, none, odd, day, plain }) => [a.status, inside.status, none.status, odd.status, day.status, plain.status], [0, 2, 2, 2, 2, 0]],
    ['sheet', ({ sh }) => sh.map((x) => `${x.name}:${x.rows.length}`), ['Tong hop:10', 'Hang:2', 'Van don:13', 'Phien:5', 'Chua doi soat:2', 'Phi:6', 'Van de:13', 'Kiem tra:4']],
    ['json', ({ json, j3 }) => [json.schema, json.cutoff, json.summary.net_total, json.waybills[0].net, json.sessions[0].bank, json.bank[0].session, json.sources.length, j3.carriers[0].carrier, j3.summary.checks_not_run], ['awesome-ke-toan/cod-reconciliation-result@1', '2026-11-30', '1858300', '272000', { line: 2, date: '2026-11-04' }, { carrier: 'GHN', session: 'P1' }, 4, 'ghtk-doi-soat-11-2026', ['C3', 'C4']]],
    ['không sửa', ({ same, kq }) => [same, kq], [true, false]],
  ] },
];
