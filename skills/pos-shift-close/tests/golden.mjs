// Golden cases. Samples (DỮ LIỆU MẪU) worked by hand, 28/11/2026:
//   CH Quận 1 · Ca 1: cash 150.000 + 100.000 + 80.000 − 50.000 (return) = 280.000 (HD008 cancelled, not counted); transfer
//   320.000 + 150.000 (VietQR part of HD003) + 200.000 = 670.000; card 500.000 → 1.450.000, 7 bills. Expected cash
//   1.000.000 + 280.000 = 1.280.000, counted 1.480.000 → +200.000 = HD006 transfer that never reached the bank.
//   CH Quận 1 · Ca 2: cash 200.000 + 120.000 = 320.000; transfer 260.000 (bill total 250.000); card 300.000; MoMo 75.000;
//   gift voucher 100.000; "Grab" 50.000 unknown → 1.105.000. Expected 1.000.000 + 320.000 − 30.000 = 1.290.000, counted
//   1.170.000 → −120.000 = bank credit "CK mua hang" 120.000 matched to no bill. HD017 VietQR 180.000 cancelled.
//   CH Thủ Đức · Cả ngày: cash 630.000, card 600.000, transfer 350.000 (two 350.000 credits, no bill number) → 1.580.000.
//   Expected 500.000 + 630.000 = 1.130.000, counted 1.110.000 (−20.000, reason given); deposit 600.000 ≠ 1.110.000 −
//   500.000. Card terminal: Q1 500.000 + 300.000 (90.000 void) = POS; Thủ Đức 750.000 vs POS 600.000.
//   Totals 4.135.000: cash 1.230.000, transfer 1.280.000, card 1.400.000, wallet 75.000, voucher 100.000, other 50.000.
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFileSync, readdirSync, mkdtempSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { closeShifts, groupOf } from '../scripts/shift.mjs';
import { sheets } from '../scripts/shift-close.mjs';
import { str } from '../scripts/_lib/decimal.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const dir = join(root, 'examples', 'input');
const F = (n) => join(dir, n);
export const fixtures = readdirSync(dir).map(F);
const rd = (n) => readFileSync(F(n), 'utf8');
const R = closeShifts({ posText: rd('pos-giao-dich-28-11-2026.csv'), countText: rd('dem-tien-28-11-2026.csv'), bankText: rd('sao-ke-chuan-0000000002.csv'), cardText: rd('may-the-28-11-2026.csv') });
const codes = (r) => r.issues.map((i) => [i.level, i.code, i.ref]);
const B = 'Ngày giao dịch,Số tham chiếu,Nội dung,Ghi nợ,Ghi có\n';
const thrown = (f) => { try { f(); return 'không lỗi'; } catch (e) { return e.code; } };
const cli = join(root, 'scripts', 'shift-close.mjs');
const treeSha = (d) => readdirSync(d).sort().map((n) => `${n}:${createHash('sha256').update(readFileSync(join(d, n))).digest('hex')}`).join('|');
const ALL = ['--pos', F('pos-giao-dich-28-11-2026.csv'), '--dem', F('dem-tien-28-11-2026.csv'), '--sao-ke', F('sao-ke-chuan-0000000002.csv'), '--the', F('may-the-28-11-2026.csv')];

export const cases = [
  { id: 'SC-01', title: 'Mẫu: 2 cửa hàng, 3 ca, 18 hóa đơn, tổng thu 4.135.000 chia theo nhóm phương thức; 5 lần chuyển khoản, 3 thấy tiền về; 3 lỗi, 8 cảnh báo', critical: true, run: () => R.summary, checks: [
    ['tổng', (s) => [s.stores, s.shifts, s.bills, s.total, s.cash, s.transfer, s.card, s.wallet, s.voucher, s.on_account, s.other, s.cancelled, s.transfers, s.transfers_matched, s.errors, s.warnings, s.infos, s.checks_not_run],
      [2, 3, 18, '4135000', '1230000', '1280000', '1400000', '75000', '100000', '0', '50000', 2, 5, 3, 3, 8, 2, []]],
  ] },
  { id: 'SC-02', title: 'Từng ca: tiền theo nhóm (trả hàng trừ vào tiền mặt, dòng hủy không tính, hóa đơn trả hai phương thức tách đúng); tiền mặt phải có = đầu ca + tiền mặt bán + thu khác − chi khác; chênh lệch', critical: true, run: () => R.shifts, checks: [
    ['ca', (ss) => ss.map((s) => [s.store, s.shift, s.cashiers, s.bills, str(s.by.cash), str(s.by.transfer), str(s.by.card), str(s.by.wallet), str(s.by.voucher), str(s.by.other), str(s.total), str(s.count.expected), str(s.count.counted), str(s.count.diff)]), [
      ['CH Quận 1', 'Ca 1', ['An'], 7, '280000', '670000', '500000', '0', '0', '0', '1450000', '1280000', '1480000', '200000'],
      ['CH Quận 1', 'Ca 2', ['Bình'], 7, '320000', '260000', '300000', '75000', '100000', '50000', '1105000', '1290000', '1170000', '-120000'],
      ['CH Thủ Đức', 'Cả ngày', ['Chi'], 4, '630000', '350000', '600000', '0', '0', '0', '1580000', '1130000', '1110000', '-20000']]],
    ['phương thức trên POS', (ss) => ss[0].methods.map((m) => [m.method, m.group, str(m.amount), m.payments]), [['Tiền mặt', 'cash', '280000', 4], ['Chuyển khoản', 'transfer', '520000', 2], ['VietQR', 'transfer', '150000', 1], ['Thẻ', 'card', '500000', 1]]],
  ] },
  { id: 'SC-03', title: 'Vấn đề: phương thức lạ, tổng lần trả ≠ hóa đơn, hủy mà đã nhận QR, thừa / thiếu tiền mặt (có / không lý do), nộp quỹ lệch, đếm ca không có POS, chuyển khoản không về / nhiều khoản khớp, nghi ghi sai phương thức (hai chiều), thẻ lệch máy', critical: true, run: () => R.issues, checks: [
    ['mã', (is) => is.map((i) => [i.level, i.code, i.ref]), [
      ['warning', 'UNKNOWN_METHOD', 'POS:17'], ['error', 'TENDER_SUM', 'CH Quận 1:HD014'], ['info', 'CANCELLED_PAID', 'POS:18'],
      ['warning', 'CASH_DIFF', 'CH Quận 1 · 2026-11-28 · Ca 1'], ['warning', 'CASH_DIFF', 'CH Quận 1 · 2026-11-28 · Ca 2'], ['info', 'CASH_DIFF_EXPLAINED', 'CH Thủ Đức · 2026-11-28 · Cả ngày'],
      ['warning', 'DEPOSIT_DIFF', 'CH Thủ Đức · 2026-11-28 · Cả ngày'], ['warning', 'COUNT_WITHOUT_SALES', 'đếm tiền:5'],
      ['error', 'TRANSFER_NOT_IN_BANK', 'POS:8'], ['warning', 'TRANSFER_AMBIGUOUS', 'POS:21'],
      ['warning', 'METHOD_SWAP_SUSPECT', 'CH Quận 1 · 2026-11-28 · Ca 1'], ['warning', 'METHOD_SWAP_SUSPECT', 'CH Quận 1 · 2026-11-28 · Ca 2'], ['error', 'CARD_DIFF', 'CH Thủ Đức · 2026-11-28']]],
    ['lời', (is) => [is[4].message, is[5].message, is[6].message, is[10].message, is[11].message], [
      'CH Quận 1 · 2026-11-28 · Ca 2: tiền đếm 1.170.000 ≠ đầu ca 1.000.000 + tiền mặt bán 320.000 − chi khác 30.000 = 1.290.000 (thiếu 120.000), chưa có lý do',
      'CH Thủ Đức · 2026-11-28 · Cả ngày: tiền đếm 1.110.000 ≠ đầu ca 500.000 + tiền mặt bán 630.000 = 1.130.000 (thiếu 20.000) — lý do: Thối nhầm cho khách',
      'CH Thủ Đức · 2026-11-28 · Cả ngày: nộp quỹ 600.000 ≠ tiền đếm 1.110.000 − để lại két 500.000 = 610.000 (lệch -10.000)',
      'CH Quận 1 · 2026-11-28 · Ca 1: thừa tiền mặt 200.000 đúng bằng Chuyển khoản hóa đơn HD006 chưa thấy về tài khoản — có thể khách trả tiền mặt mà thu ngân ghi Chuyển khoản',
      'CH Quận 1 · 2026-11-28 · Ca 2: thiếu tiền mặt 120.000 đúng bằng khoản tiền về chưa gắn hóa đơn nào (sao kê:4 "CK mua hang") — có thể khách chuyển khoản mà thu ngân ghi tiền mặt']],
  ] },
  { id: 'SC-04', title: 'Chuyển khoản ↔ sao kê theo hóa đơn; thẻ POS ↔ máy thẻ theo cửa hàng × ngày (dòng hủy trên máy thẻ không tính)', critical: true, run: () => R, checks: [
    ['chuyển khoản', (r) => r.payments.filter((p) => p.group === 'transfer').map((p) => [p.bill, str(p.amount), p.match, p.bank?.line ?? null]), [['HD002', '320000', 'đã về', 2], ['HD003', '150000', 'đã về', 3], ['HD006', '200000', 'CHƯA THẤY', null], ['HD014', '260000', 'đã về', 5], ['HD103', '350000', 'nhiều khoản khớp', null]]],
    ['thẻ', (r) => r.card.map((c) => [c.store, c.date, str(c.pos), str(c.terminal), str(c.diff)]), [['CH Quận 1', '2026-11-28', '800000', '800000', '0'], ['CH Thủ Đức', '2026-11-28', '600000', '750000', '150000']]],
  ] },
  { id: 'SC-05', title: 'Nhóm phương thức: tiền mặt / chuyển khoản / QR / thẻ / ví / phiếu quà tặng / công nợ; tên lạ là "khác", không bao giờ thành tiền mặt', critical: true,
    run: () => ['Tiền mặt', 'TM', 'Cash', 'Chuyển khoản', 'CK', 'VietQR', 'VNPAY-QR', 'Napas', 'Thẻ', 'Quẹt thẻ Visa', 'ATM', 'Ví MoMo', 'ZaloPay', 'Ví VNPay', 'Phiếu quà tặng', 'Thẻ quà tặng', 'Voucher', 'Công nợ', 'Ghi nợ', 'Grab', ''].map(groupOf), checks: [
    ['nhóm', (g) => g, ['cash', 'cash', 'cash', 'transfer', 'transfer', 'transfer', 'transfer', 'transfer', 'card', 'card', 'card', 'wallet', 'wallet', 'wallet', 'voucher', 'voucher', 'voucher', 'on_account', 'on_account', 'other', 'other']],
  ] },
  { id: 'SC-06', title: 'Chuyển khoản ↔ sao kê: trong 1 ngày thì khớp, 2 ngày thì không, tiền về trước ngày bán không tính; hai khoản cùng số tiền chọn theo số hóa đơn; trả lại (âm) không đối chiếu; --cua-so 0; cột tiền có dấu bỏ dòng âm', critical: true, run: () => {
    const pos = 'Số hóa đơn,Thời gian,Phương thức thanh toán,Số tiền\nB1,10/11/2026 09:00,CK,500\nB2,10/11/2026,CK,600\nB3,10/11/2026,CK,700\nB4,10/11/2026,CK,800\nB5,10/11/2026,CK,-100\n';
    const bank = B + '11/11/2026,F1,X,,500\n12/11/2026,F2,X,,600\n09/11/2026,F3,X,,700\n10/11/2026,F4,CK,,800\n10/11/2026,F5,TT B4,,800\n';
    return { a: closeShifts({ posText: pos, bankText: bank }), z: closeShifts({ posText: pos, bankText: bank }, { windowDays: 0 }),
      s: closeShifts({ posText: 'Số hóa đơn,Thời gian,Phương thức thanh toán,Số tiền\nS1,10/11/2026,QR,300\n', bankText: 'Ngày giao dịch,Nội dung,Số tiền\n10/11/2026,a,300\n10/11/2026,b,-300\n' }) };
  }, checks: [
    ['biên', ({ a }) => [a.payments.map((p) => p.bank?.line ?? null), codes(a), a.summary.transfers, a.summary.checks_not_run], [[2, null, null, 6, null], [['error', 'TRANSFER_NOT_IN_BANK', 'POS:3'], ['error', 'TRANSFER_NOT_IN_BANK', 'POS:4']], 4, ['K1', 'K2', 'K4']]],
    ['cửa sổ 0', ({ z }) => [z.payments[0].bank, z.window_days], [null, 0]],
    ['có dấu', ({ s }) => [s.payments[0].bank?.line, s.bank.length, codes(s)], [2, 1, []]],
  ] },
  { id: 'SC-07', title: 'Đếm tiền: ca cùng tên khác ngày là hai ca; thiếu tiền đầu ca tính 0; khớp thì không báo; dòng đếm trùng → lỗi; ca có tiền mặt mà không đếm → cảnh báo, ca chỉ có thẻ thì không; không có cột để lại két thì không kiểm nộp quỹ', critical: true, run: () => closeShifts({
    posText: 'Cửa hàng,Ca,Thời gian,Phương thức,Số tiền\nA,Ca 1,01/11/2026 08:00,Tiền mặt,100\nA,Ca 1,02/11/2026 08:00,Tiền mặt,200\nA,Ca 1,02/11/2026 09:00,Tiền mặt,-50\nA,Ca 2,02/11/2026 15:00,Tiền mặt,70\nA,Ca 3,02/11/2026 18:00,Thẻ,90\n',
    countText: 'Cửa hàng,Ngày,Ca,Tiền đầu ca,Thu khác,Tiền mặt đếm được,Nộp quỹ\nA,01/11/2026,Ca 1,,20,120,999\nA,02/11/2026,Ca 1,10,,160,0\nA,02/11/2026,Ca 1,10,,160,0\n',
  }), checks: [
    ['vấn đề', (r) => codes(r), [['error', 'DUP_COUNT', 'đếm tiền:4'], ['warning', 'NO_COUNT', 'A · 2026-11-02 · Ca 2']]],
    ['ca', (r) => r.shifts.map((s) => [s.shift, s.date, s.count ? str(s.count.expected) : null, s.count ? str(s.count.diff) : null]), [['Ca 1', '2026-11-01', '120', '0'], ['Ca 1', '2026-11-02', '160', '0'], ['Ca 2', '2026-11-02', null, null], ['Ca 3', '2026-11-02', null, null]]],
  ] },
  { id: 'SC-08', title: 'Nghi ghi sai phương thức chỉ khi số tiền bằng đúng chênh lệch; khoản tiền về đang nằm trong nhóm "nhiều khoản khớp", ngoài cửa sổ ngày hoặc đã gắn hóa đơn thì không dùng', critical: true, run: () => {
    const pos = 'Ca,Số hóa đơn,Thời gian,Phương thức,Số tiền\nC1,H1,10/11/2026,Tiền mặt,100\nC1,H2,10/11/2026,CK,300\nC2,H3,10/11/2026,Tiền mặt,100\nC2,H4,10/11/2026,CK,40\n';
    const count = 'Ngày,Ca,Tiền đầu ca,Tiền mặt đếm được\n10/11/2026,C1,0,350\n10/11/2026,C2,0,60\n';
    return { a: closeShifts({ posText: pos, countText: count, bankText: B + '10/11/2026,F1,a,,40\n10/11/2026,F2,b,,40\n12/11/2026,F3,c,,40\n' }),
      m: closeShifts({ posText: pos, countText: count, bankText: B + '10/11/2026,F1,a,,40\n' }) };
  }, checks: [
    ['không gợi ý', ({ a }) => codes(a), [['warning', 'CASH_DIFF', 'cửa hàng · 2026-11-10 · C1'], ['warning', 'CASH_DIFF', 'cửa hàng · 2026-11-10 · C2'], ['error', 'TRANSFER_NOT_IN_BANK', 'POS:3'], ['warning', 'TRANSFER_AMBIGUOUS', 'POS:5']]],
    ['đã gắn hóa đơn', ({ m }) => codes(m).map((c) => c[1]), ['CASH_DIFF', 'CASH_DIFF', 'TRANSFER_NOT_IN_BANK']],
  ] },
  { id: 'SC-09', title: 'Thẻ: máy thẻ không có cột cửa hàng → so tổng theo ngày; dòng Void không tính; ngày chỉ có ở một bên vẫn báo', critical: true, run: () => closeShifts({
    posText: 'Cửa hàng,Thời gian,Phương thức,Số tiền\nA,01/11/2026,Thẻ,100\nB,01/11/2026,Visa,50\nA,02/11/2026,Thẻ,30\n',
    cardText: 'Ngày,Số tiền,Trạng thái\n01/11/2026,150,OK\n01/11/2026,20,Void\n03/11/2026,40,OK\n',
  }), checks: [
    ['thẻ', (r) => r.card.map((c) => [c.store, c.date, str(c.pos), str(c.terminal), str(c.diff)]), [['', '2026-11-01', '150', '150', '0'], ['', '2026-11-02', '30', '0', '-30'], ['', '2026-11-03', '0', '40', '40']]],
    ['vấn đề', (r) => codes(r), [['error', 'CARD_DIFF', 'tất cả · 2026-11-02'], ['error', 'CARD_DIFF', 'tất cả · 2026-11-03']]],
  ] },
  { id: 'SC-10', title: 'Thiếu cột / thiếu dữ liệu / tham số sai → dừng; ngày và số không đọc được → lỗi, dòng đó không tính', critical: true, run: () => ({
    noMethod: thrown(() => closeShifts({ posText: 'Thời gian,Số tiền\n01/11/2026,1\n' })),
    none: thrown(() => closeShifts({})),
    win: thrown(() => closeShifts({ posText: 'Thời gian,Phương thức,Số tiền\n01/11/2026,TM,1\n' }, { windowDays: 1.5 })),
    bankCol: thrown(() => closeShifts({ posText: 'Thời gian,Phương thức,Số tiền\n01/11/2026,TM,1\n', bankText: 'Ngày giao dịch,Nội dung\n01/11/2026,a\n' })),
    countCol: thrown(() => closeShifts({ posText: 'Thời gian,Phương thức,Số tiền\n01/11/2026,TM,1\n', countText: 'Ngày,Tiền đầu ca\n01/11/2026,0\n' })),
    bad: closeShifts({ posText: 'Thời gian,Phương thức,Số tiền\n3x/11/2026,Tiền mặt,100\n01/11/2026,Tiền mặt,1o0\n01/11/2026,Tiền mặt,5\n' }),
  }), checks: [
    ['dừng', ({ noMethod, none, win, bankCol, countCol }) => [noMethod, none, win, bankCol, countCol], ['MISSING_COLUMN', 'NO_DATA', 'USAGE', 'MISSING_COLUMN', 'MISSING_COLUMN']],
    ['lỗi', ({ bad }) => [codes(bad), bad.summary.total], [[['error', 'BAD_DATE', 'POS:2'], ['error', 'BAD_NUMBER', 'POS:3']], '5']],
  ] },
  { id: 'SC-11', title: 'CLI: Excel 7 sheet; JSON không có BigInt, không vòng tham chiếu; --out trong thư mục đầu vào, thiếu --pos, tham số lạ → exit 2; chỉ có POS vẫn chạy; không sửa đầu vào', critical: true, run: () => {
    const before = treeSha(dir);
    const out = mkdtempSync(join(tmpdir(), 'sc-'));
    const a = spawnSync(process.execPath, [cli, ...ALL, '--out', join(out, 'kq')], { encoding: 'utf8' });
    const inside = spawnSync(process.execPath, [cli, ...ALL, '--out', join(dir, 'kq')], { encoding: 'utf8' });
    const none = spawnSync(process.execPath, [cli, '--dem', F('dem-tien-28-11-2026.csv')], { encoding: 'utf8' });
    const odd = spawnSync(process.execPath, [cli, ...ALL, '--la'], { encoding: 'utf8' });
    const plain = spawnSync(process.execPath, [cli, '--pos', F('pos-giao-dich-28-11-2026.csv'), '--out', join(out, 'k3')], { encoding: 'utf8' });
    return { a, inside, none, odd, plain, same: treeSha(dir) === before, kq: existsSync(join(dir, 'kq')), json: JSON.parse(readFileSync(join(out, 'kq', 'result.json'), 'utf8')), j3: JSON.parse(readFileSync(join(out, 'k3', 'result.json'), 'utf8')), sh: sheets(R) };
  }, checks: [
    ['exit', ({ a, inside, none, odd, plain }) => [a.status, inside.status, none.status, odd.status, plain.status], [0, 2, 2, 2, 0]],
    ['sheet', ({ sh }) => sh.map((x) => `${x.name}:${x.rows.length}`), ['Tong hop:14', 'Ca:3', 'Phuong thuc:13', 'Chuyen khoan:5', 'The:2', 'Van de:13', 'Kiem tra:4']],
    ['json', ({ json, j3 }) => [json.schema, json.summary.total, json.shifts[0].by.cash, json.payments[1].bank, json.bank[0].payment, json.sources.length, j3.summary.checks_not_run], ['awesome-ke-toan/pos-shift-close-result@1', '4135000', '280000', { line: 2, date: '2026-11-28' }, { line: 3, bill: 'HD002' }, 4, ['K2', 'K3', 'K4']]],
    ['không sửa', ({ same, kq }) => [same, kq], [true, false]],
  ] },
];
