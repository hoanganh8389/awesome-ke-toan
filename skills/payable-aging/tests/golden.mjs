// Golden cases. Sample (DỮ LIỆU MẪU) worked by hand, as of 30/11/2026, terms table: NCC01 30 days:
//   NCC01: opening 5.000.000 + A101 10.000.000 (due 04/11) + A102 6.000.000 (no due → 15/11 + 30 = 15/12); paid 8.000.000
//   (no invoice named) → FIFO: opening 5.000.000, A101 3.000.000 → A101 7.000.000 overdue 26 days, A102 6.000.000 due in
//   15 days. Balance 13.000.000.
//   NCC02: B201 20.000.000 due 31/08 → 91 days; B202 4.000.000 paid by PC002 named → 0; B203 3.000.000 due 02/12 → in 2 days.
//   Balance 23.000.000. NCC03: advance 15.000.000 − invoice 9.000.000 → advance 6.000.000, balance −6.000.000.
//   NCC04: D401 2.500.000, no due, no terms → aged from invoice date (29 days); D402 dated 02/12 excluded.
//   Totals: open 38.500.000, advance 6.000.000, net 32.500.000 (= TK 331 given), overdue 29.500.000; not due 9.000.000 =
//   3.000.000 within 7 days + 6.000.000 in 8–30 days. "Tổng cộng" line skipped.
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFileSync, readdirSync, mkdtempSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { age, parseTerms } from '../scripts/aging.mjs';
import { sheets } from '../scripts/payable-aging.mjs';
import { ageLedger, SIDES } from '../scripts/_lib/aging.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const dir = join(root, 'examples', 'input');
const LEDGER = join(dir, 'so-chi-tiet-331-mau.csv');
const TERMS = join(root, 'examples', 'dieu-khoan-ncc.csv');
export const fixtures = [LEDGER, TERMS];
const R = age(readFileSync(LEDGER, 'utf8'), { asOf: '2026-11-30', termsByParty: parseTerms(readFileSync(TERMS, 'utf8')), controlBalance: '32500000' });
const codes = (r) => r.issues.map((i) => [i.severity, i.code, i.line]);
const thrown = (f) => { try { f(); return 'không lỗi'; } catch (e) { return e.code; } };
const cli = join(root, 'scripts', 'payable-aging.mjs');
const treeSha = (d) => readdirSync(d).sort().map((n) => `${n}:${createHash('sha256').update(readFileSync(join(d, n))).digest('hex')}`).join('|');

export const cases = [
  { id: 'PA-01', title: 'Mẫu: 4 nhà cung cấp, còn phải trả 38.500.000, ứng trước 6.000.000, ròng 32.500.000 khớp TK 331; quá hạn 29.500.000; chưa đến hạn 9.000.000 = 3.000.000 trong 7 ngày + 6.000.000 trong 8–30 ngày', critical: true, run: () => R, checks: [
    ['tổng', (r) => r.summary, { suppliers: 4, suppliers_with_overdue: 3, open_invoices_total: '38500000', advance_total: '6000000', net_payable: '32500000', overdue_total: '29500000', rows_rejected: 0, complete: true }],
    ['nhóm tuổi', (r) => r.totals_by_bucket, { 'chua-den-han': '9000000', 'qua-han-1-30': '9500000', 'qua-han-31-60': '0', 'qua-han-61-90': '0', 'qua-han-91-180': '20000000', 'qua-han-181-365': '0', 'qua-han-tren-365': '0', 'khong-ro-tuoi': '0' }],
    ['sắp đến hạn', (r) => r.totals_due_next, { 'den-han-trong-7-ngay': '3000000', 'den-han-8-30-ngay': '6000000', 'den-han-sau-30-ngay': '0' }],
    ['đối chiếu, bất biến', (r) => [r.control, r.invariants, r.schema, r.approval_status], [{ ledger_331: '32500000', aging_net: '32500000', difference: '0', matched: true }, { buckets_equal_balance: true, due_next_equal_not_due: true }, 'awesome-ke-toan/payable-aging-result@1', 'not-required: read-only, nothing posted, nothing paid']],
  ] },
  { id: 'PA-02', title: 'Theo nhà cung cấp: số dư (PS Có tăng nợ, PS Nợ giảm nợ), quá hạn, quá hạn lâu nhất, sắp đến hạn, điều khoản; sắp xếp theo quá hạn giảm dần; ứng trước tách riêng', critical: true, run: () => R.suppliers, checks: [
    ['ncc', (ss) => ss.map((c) => [c.supplier_code, c.balance, c.open_invoices, c.advance, c.overdue, c.max_days_past_due, c.due_next['den-han-trong-7-ngay'], c.due_next['den-han-8-30-ngay'], c.terms_days]), [
      ['NCC02', '23000000', '23000000', '0', '20000000', 91, '3000000', '0', null], ['NCC01', '13000000', '13000000', '0', '7000000', 26, '0', '6000000', 30],
      ['NCC04', '2500000', '2500000', '0', '2500000', 29, '0', '0', null], ['NCC03', '-6000000', '0', '6000000', '0', null, '0', '0', null]]],
  ] },
  { id: 'PA-03', title: 'Từng hóa đơn còn nợ: hạn theo hóa đơn / theo điều khoản nhà cung cấp / theo ngày hóa đơn; số dư đầu kỳ trả trước (FIFO); khoản trả ghi hóa đơn thì trừ đúng hóa đơn đó', critical: true, run: () => R.details, checks: [
    ['chi tiết', (ds) => ds.map((d) => [d.supplier_code, d.doc, d.due, d.basis, d.days_past_due, d.bucket, d.open, d.applied.map((a) => `${a.by}:${a.amount}:${a.rule}`)]), [
      ['NCC01', 'A102', '2026-12-15', 'ngay-hoa-don+30', -15, 'chua-den-han', '6000000', []], ['NCC01', 'A101', '2026-11-04', 'han-thanh-toan', 26, 'qua-han-1-30', '7000000', ['PC001:3000000:fifo']],
      ['NCC02', 'B203', '2026-12-02', 'han-thanh-toan', -2, 'chua-den-han', '3000000', []], ['NCC02', 'B201', '2026-08-31', 'han-thanh-toan', 91, 'qua-han-91-180', '20000000', []],
      ['NCC04', 'D401', '2026-11-01', 'ngay-hoa-don', 29, 'qua-han-1-30', '2500000', []]]],
  ] },
  { id: 'PA-04', title: 'Vấn đề và giả định: dòng "Tổng cộng" bỏ qua, ứng trước, điều khoản của nhà cung cấp không có trong sổ, hóa đơn không hạn, dòng sau ngày tính; FIFO và điều khoản được nêu là giả định', critical: true, run: () => R, checks: [
    ['vấn đề', (r) => codes(r), [['info', 'TOTAL_ROW', 14], ['info', 'SUPPLIER_ADVANCE', null], ['info', 'TERMS_PARTY_UNKNOWN', null], ['warning', 'NO_DUE_DATE', null], ['info', 'AFTER_AS_OF', null]]],
    ['giả định', (r) => r.assumptions, ['Khoản trả không ghi rõ hóa đơn được trừ vào hóa đơn cũ nhất trước (FIFO). Nếu thực tế đã trả cho hóa đơn khác, tuổi nợ sẽ khác — thêm cột "HĐ áp dụng" để chỉ định.', 'Hóa đơn không có hạn thanh toán: hạn = ngày hóa đơn + số ngày theo bảng điều khoản từng nhà cung cấp (1 hóa đơn)']],
  ] },
  { id: 'PA-05', title: 'Biên sắp đến hạn: đến hạn hôm nay và sau 7 ngày → "trong 7 ngày"; 8 và 30 ngày → "8–30"; 31 ngày → "sau 30"; quá hạn 1 ngày không tính vào sắp đến hạn; danh sách hóa đơn còn nợ (Số tiền − Đã trả), dòng trả thừa là ứng trước', critical: true, run: () => age('Mã NCC,Số HĐ,Ngày HĐ,Hạn TT,Số tiền,Đã trả\nN1,H0,01/11/2026,01/12/2026,1,0\nN1,H7,01/11/2026,08/12/2026,2,0\nN1,H8,01/11/2026,09/12/2026,4,0\nN1,H30,01/11/2026,31/12/2026,8,0\nN1,H31,01/11/2026,01/01/2027,16,6\nN1,HQ,01/11/2026,30/11/2026,32,0\nN1,HP,01/11/2026,30/11/2026,64,64\nN2,UT,20/11/2026,,0,5\n', { asOf: '2026-12-01' }), checks: [
    ['sắp đến hạn', (r) => [r.totals_due_next, r.totals_by_bucket['chua-den-han'], r.totals_by_bucket['qua-han-1-30'], r.input_mode], [{ 'den-han-trong-7-ngay': '3', 'den-han-8-30-ngay': '12', 'den-han-sau-30-ngay': '10' }, '25', '32', 'hoa-don-con-no']],
    ['trả thừa → ứng trước', (r) => [r.summary.advance_total, r.summary.net_payable, r.suppliers.find((c) => c.supplier_code === 'N2').balance], ['5', '52', '-5']],
  ] },
  { id: 'PA-06', title: 'Thứ tự lấy hạn: hạn ghi trên hóa đơn > điều khoản của nhà cung cấp (khớp theo tên đã bỏ dấu khi không có mã) > số ngày chung --han-no', critical: true, run: () => age('Tên nhà cung cấp,Số HĐ,Ngày HĐ,Hạn TT,Còn nợ\nCông ty X,X1,01/11/2026,,100\nCông ty Y,Y1,01/11/2026,,200\nCông ty X,X2,01/11/2026,05/11/2026,300\n', { asOf: '2026-11-30', termsDays: 20, termsByParty: parseTerms('Tên nhà cung cấp,Số ngày\ncông ty x,10\n') }), checks: [
    ['hạn', (r) => r.details.map((d) => [d.doc, d.due, d.basis, d.days_past_due]), [['X1', '2026-11-11', 'ngay-hoa-don+10', 19], ['X2', '2026-11-05', 'han-thanh-toan', 25], ['Y1', '2026-11-21', 'ngay-hoa-don+20', 9]]],
    ['điều khoản, vấn đề', (r) => [r.suppliers.map((c) => [c.supplier_name, c.terms_days]), codes(r), r.assumptions.length], [[['Công ty X', 10], ['Công ty Y', null]], [], 2]],
  ] },
  { id: 'PA-07', title: 'Bảng điều khoản: thiếu cột (kể cả file chỉ có tiêu đề), số ngày không phải số nguyên 0–3650, trùng nhà cung cấp → dừng; dòng không có nhà cung cấp bỏ qua; 0 ngày hợp lệ', critical: true, run: () => ({
    ok: parseTerms('Mã NCC,Số ngày\nA,0\n,5\nB,45\n'),
    errs: ['Mã NCC,Ghi chú\nA,1\n', 'Mã NCC,Ghi chú\n', 'Mã NCC,Số ngày\nA,30 ngày\n', 'Mã NCC,Số ngày\nA,-5\n', 'Mã NCC,Số ngày\nA,4000\n', 'Mã NCC,Số ngày\nA,10\nA,20\n'].map((t) => thrown(() => parseTerms(t))),
  }), checks: [
    ['đọc', ({ ok }) => ok, { A: 0, B: 45 }],
    ['dừng', ({ errs }) => errs, ['BAD_TERMS_FILE', 'BAD_TERMS_FILE', 'BAD_TERMS_FILE', 'BAD_TERMS_FILE', 'BAD_TERMS_FILE', 'BAD_TERMS_FILE']],
  ] },
  { id: 'PA-08', title: 'Chiều sổ: phải trả lấy PS Có là tăng nợ; PS Có âm (trả lại hàng) là giảm nợ, PS Nợ âm là tăng nợ; trừ hóa đơn cũ nhất theo ngày, không theo thứ tự dòng; cùng file đọc theo phía phải thu cho số dư ngược dấu', critical: true, run: () => {
    const t = 'Mã NCC,Mã KH,Ngày CT,Số CT,PS Nợ,PS Có\nN1,N1,03/11/2026,R1,-10,0\nN1,N1,01/11/2026,I1,0,100\nN1,N1,02/11/2026,TL1,0,-30\n';
    return { p: age(t, { asOf: '2026-11-30' }), r: ageLedger(t, { asOf: '2026-11-30' }, SIDES.receivable) };
  }, checks: [
    ['phải trả', ({ p }) => [p.suppliers[0].balance, p.details.map((d) => [d.doc, d.open, d.days_past_due]), codes(p)], ['80', [['R1', '10', 27], ['I1', '70', 29]], [['warning', 'NO_DUE_DATE', null]]]],
    ['phải thu', ({ r }) => [r.customers[0].balance, r.customers[0].advance, r.summary.net_receivable], ['-80', '80', '-80']],
  ] },
  { id: 'PA-09', title: 'Dòng cộng: "Tổng cộng" / "Cộng" không có ngày thì bỏ qua; dòng có ngày (mã TONG) vẫn tính; "Tổng Công ty …" thiếu ngày là lỗi ngày, không phải dòng cộng', critical: true, run: () => age('Mã NCC,Tên nhà cung cấp,Ngày CT,Số CT,PS Nợ,PS Có\nN1,Tổng Công ty X,01/11/2026,I1,0,100\n,Tổng cộng,,,0,100\nCộng,,,,0,100\nTONG,Tổng kho miền Nam,02/11/2026,T1,0,7\n,Tổng Công ty Y,,Y1,0,1\n', { asOf: '2026-11-30', termsDays: 60 }), checks: [
    ['dòng cộng', (r) => [codes(r), r.summary.suppliers, r.suppliers.map((c) => c.supplier_name).sort(), r.summary.complete, r.summary.net_payable], [[['info', 'TOTAL_ROW', 3], ['info', 'TOTAL_ROW', 4], ['error', 'BAD_DATE', 6]], 2, ['Tổng Công ty X', 'Tổng kho miền Nam'], false, '107']],
  ] },
  { id: 'PA-10', title: 'Dừng / lỗi: thiếu ngày tính, số ngày hạn sai, không có cột nhà cung cấp, số dư 331 không đọc được; lệch số dư 331 → lỗi', critical: true, run: () => ({
    stops: [
      thrown(() => age('Mã NCC,Ngày CT,PS Nợ,PS Có\nA,01/11/2026,0,1\n', {})),
      thrown(() => age('Mã NCC,Ngày CT,PS Nợ,PS Có\nA,01/11/2026,0,1\n', { asOf: '2026-11-30', termsDays: 'x' })),
      thrown(() => age('Mã KH,Ngày CT,PS Nợ,PS Có\nA,01/11/2026,0,1\n', { asOf: '2026-11-30' })),
      thrown(() => age('Mã NCC,Ngày CT,PS Nợ,PS Có\nA,01/11/2026,0,1\n', { asOf: '2026-11-30', controlBalance: 'abc' })),
    ],
    mis: age('Mã NCC,Ngày CT,Số CT,PS Nợ,PS Có\nA,01/11/2026,I1,0,100\n', { asOf: '2026-11-30', controlBalance: '90', termsDays: 60 }),
  }), checks: [
    ['dừng', ({ stops }) => stops, ['AS_OF_REQUIRED', 'BAD_TERMS', 'COLUMN_NOT_FOUND', 'BAD_CONTROL']],
    ['lệch 331', ({ mis }) => [mis.control, codes(mis), mis.issues[0].message], [{ ledger_331: '90', aging_net: '100', difference: '10', matched: false }, [['error', 'CONTROL_MISMATCH', null]], 'Tổng công nợ theo nhà cung cấp (100) khác số dư TK 331 (90) 10 — tìm nhà cung cấp/dòng thiếu trước khi dùng báo cáo']],
  ] },
  { id: 'PA-11', title: 'CLI: Excel 5 sheet (có lịch trả theo hạn); --out trong thư mục đầu vào, tham số lạ, thiếu file, thiếu bảng điều khoản → exit 2; không sửa đầu vào', critical: true, run: () => {
    const before = treeSha(dir);
    const out = mkdtempSync(join(tmpdir(), 'pa-'));
    const base = [cli, LEDGER, '--ngay', '30/11/2026', '--dieu-khoan', TERMS, '--so-du-331', '32500000'];
    const a = spawnSync(process.execPath, [...base, '--out', join(out, 'kq')], { encoding: 'utf8' });
    const inside = spawnSync(process.execPath, [...base, '--out', join(dir, 'kq')], { encoding: 'utf8' });
    const odd = spawnSync(process.execPath, [...base, '--la', '--out', join(out, 'k2')], { encoding: 'utf8' });
    const none = spawnSync(process.execPath, [cli, '--ngay', '30/11/2026'], { encoding: 'utf8' });
    const noTerms = spawnSync(process.execPath, [cli, LEDGER, '--ngay', '30/11/2026', '--dieu-khoan', join(out, 'khong-co.csv'), '--out', join(out, 'k3')], { encoding: 'utf8' });
    return { a, inside, odd, none, noTerms, same: treeSha(dir) === before, kq: existsSync(join(dir, 'kq')), files: readdirSync(join(out, 'kq')).sort(), json: JSON.parse(readFileSync(join(out, 'kq', 'result.json'), 'utf8')), sh: sheets(R) };
  }, checks: [
    ['exit', ({ a, inside, odd, none, noTerms }) => [a.status, inside.status, odd.status, none.status, noTerms.status], [0, 2, 2, 2, 2]],
    ['file', ({ files }) => files, ['chi-tiet.csv', 'lich-tra.csv', 'loi.csv', 'result.json', 'theo-ncc.csv', 'tuoi-no-phai-tra.xlsx']],
    ['sheet', ({ sh }) => sh.map((x) => `${x.name}:${x.rows.length}`), ['Tong hop:25', 'Theo NCC:4', 'Lich tra:2', 'Chi tiet:5', 'Loi:5']],
    ['lịch trả', ({ sh }) => sh[2].rows.map((x) => [x['Hạn'], x['Còn (ngày)'], x['Chứng từ'], x['Còn phải trả']]), [['2026-12-02', 2, 'B203', '3000000'], ['2026-12-15', 15, 'A102', '6000000']]],
    ['json', ({ json }) => [json.summary.net_payable, json.sources.map((s) => s.file)], ['32500000', ['so-chi-tiet-331-mau.csv', 'dieu-khoan-ncc.csv']]],
    ['không sửa', ({ same, kq }) => [same, kq], [true, false]],
  ] },
];
