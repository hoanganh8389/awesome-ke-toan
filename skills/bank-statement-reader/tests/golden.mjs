// Golden cases. Samples (DỮ LIỆU MẪU, invented bank / accounts 00000000xx), worked by hand:
//   dot-1.xlsx  0000000001 VND 01–15/11, opening 50.000.000; in 18.150.000 + 5.000.000 + 1.500.000 + 1.500.000 + 2.345
//               + 45.000.000 (typed as text) = 71.152.345; out 6.840.000 + 11.000 + 12.000.000 = 18.851.000;
//               closing 50.000.000 + 71.152.345 − 18.851.000 = 102.301.345 = footer / "Số dư cuối kỳ".
//   dot-2.xlsx  same account 13–30/11, opening 57.299.000 (= balance after FT007 on 12/11, so no gap); FT008, FT009 repeat
//               dot-1 → removed; new in 7.700.000, out 3.300.000 + 11.000 + 20.000.000 = 23.311.000; printed balance after
//               FT011 106.710.345 ≠ 110.001.345 − 3.300.000 = 106.701.345 (next row agrees with 106.701.345 → one typo).
//   Merged: 13 rows; in 71.152.345 + 7.700.000 = 78.852.345; out 18.851.000 + 23.311.000 = 42.162.000;
//           50.000.000 + 78.852.345 − 42.162.000 = 86.690.345 = dot-2 closing.
//   usd.csv     0000000002 USD, opening 1.250,00; in 1.000,50 + 0,12 = 1.000,62; out 200,25 + 5,00 = 205,25;
//               computed closing 2.045,37 ≠ stated 2.045,73 (digits swapped).
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFileSync, readdirSync, mkdtempSync, existsSync, writeFileSync, mkdirSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readStatements, rowsOf, parseStatement } from '../scripts/statement.mjs';
import { xlsx } from '../scripts/_lib/xlsx.mjs';
import { sheets } from '../scripts/read-statements.mjs';
import { parseAmount, str } from '../scripts/_lib/decimal.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const dir = join(root, 'examples', 'input');
const MAP = join(root, 'examples', 'tai-khoan.csv');
export const fixtures = [...readdirSync(dir).map((n) => join(dir, n)), MAP];
const inputs = readdirSync(dir).sort().map((n) => ({ name: n, buf: readFileSync(join(dir, n)) }));
const R = readStatements(inputs, { mappingText: readFileSync(MAP, 'utf8') });
const acc = (r, a) => r._accounts.find((x) => x.account === a);
const codes = (r) => r.findings.map((f) => [f.level, f.code, f.ref]);
const csv = (name, text) => ({ name, buf: Buffer.from(text, 'utf8') });
const H = 'Ngày,Số tham chiếu,Nội dung,Ghi nợ,Ghi có,Số dư\n';
const st = (acct, period, opening, rows, cur = 'VND') => `Số tài khoản,${acct}\nLoại tiền,${cur}\nTừ ngày ${period}\nSố dư đầu kỳ,${opening}\n${H}${rows}`;
const A = st('0000000005', '01/11/2026 đến ngày 10/11/2026', '10.000.000', '02/11/2026,R1,a,,1.000.000,11.000.000\n08/11/2026,R2,b,500.000,,10.500.000\n');
const G = (rows) => ({ sheet: 'S', rows: rows.map((r) => r.map((x) => (x && typeof x === 'object' ? x : { v: String(x ?? ''), t: 's' }))) });
const N = (v) => ({ v, t: 'n' });
const thrown = (f) => { try { f(); return 'không lỗi'; } catch (e) { return e.code; } };
const cli = join(root, 'scripts', 'read-statements.mjs');
const treeSha = (d) => readdirSync(d).sort().map((n) => `${n}:${createHash('sha256').update(readFileSync(join(d, n))).digest('hex')}`).join('|');

export const cases = [
  { id: 'SR-01', title: 'Mẫu: 3 file → 2 tài khoản, 17 giao dịch, bỏ 2 dòng trùng kỳ; 2 lỗi, 1 thông tin', critical: true, run: () => R.summary, checks: [
    ['tổng', (s) => [s.files, s.files_read, s.accounts, s.transactions, s.duplicates_removed, s.errors, s.warnings, s.infos], [3, 3, 2, 17, 2, 2, 0, 1]],
  ] },
  { id: 'SR-02', title: 'Đọc phần đầu sao kê: số tài khoản (giữ số 0), chủ TK, loại tiền, kỳ, số dư đầu / cuối — nhãn ô riêng, "Nhãn: giá trị" một ô, tiếng Anh; dòng tổng', critical: true, run: () => R.files, checks: [
    ['file', (f) => f.map((x) => [x.source, x.header_row, x.account, x.holder, x.currency, `${x.period.from}..${x.period.to}`, x.opening, x.closing, x.transactions]), [
      ['sao-ke-11-2026-dot-1.xlsx', 9, '0000000001', 'CÔNG TY MẪU A', 'VND', '2026-11-01..2026-11-15', '50000000', '102301345', 9],
      ['sao-ke-11-2026-dot-2.xlsx', 9, '0000000001', 'CÔNG TY MẪU A', 'VND', '2026-11-13..2026-11-30', '57299000', '86690345', 6],
      ['sao-ke-usd-11-2026.csv', 7, '0000000002', 'CONG TY MAU A', 'USD', '2026-11-01..2026-11-30', '1250', '2045.73', 4]]],
    ['dòng tổng', (f) => f[0].footer, { line: 20, in: '71152345', out: '18851000' }],
    ['cột', (f) => f[1].columns, { date: 'Thời gian giao dịch', description: 'Diễn giải', reference: 'Số giao dịch', signed: 'Số tiền', balance: 'Số dư' }],
  ] },
  { id: 'SR-03', title: 'Gộp hai file cùng tài khoản: bỏ đúng 2 dòng trùng kỳ, giữ hai giao dịch cùng ngày cùng tiền khác tham chiếu; đầu + vào − ra = cuối', critical: true, run: () => acc(R, '0000000001'), checks: [
    ['số', (a) => [str(a.opening), str(a.sum_in), str(a.sum_out), str(a.closing), a.balanced, a.duplicates_removed, a.ledger_account], ['50000000', '78852345', '42162000', '86690345', true, 2, '1121']],
    ['thứ tự', (a) => a.tx.map((t) => t.reference).join(' '), 'FT001 FT002 FT003 FT004 FT005 FT006 FT007 FT008 FT009 FT010 FT011 FT012 FT013'],
    ['dòng nối, số dạng chữ, dấu +/-', (a) => [a.tx[2].description, str(a.tx[8].amount), str(a.tx[10].amount), a.tx[9].date], ['KH B chuyen tien coc don hang thang 12', '45000000', '-3300000', '2026-11-18']],
    ['gợi ý', (a) => a.tx.filter((t) => t.hint).map((t) => `${t.reference}:${t.hint}`), ['FT006:phí ngân hàng', 'FT008:lãi tiền gửi', 'FT012:phí ngân hàng']],
  ] },
  { id: 'SR-04', title: 'Lỗi: số dư in sai một dòng (báo một lần), số dư cuối khai sai; số tiền trong lời nhắn theo cách viết Việt Nam', critical: true, run: () => R.findings, checks: [
    ['khớp', () => R._accounts.map((a) => a.balanced), [true, false]],
    ['mã', (f) => f.map((x) => [x.level, x.code, x.ref]), [['error', 'BALANCE_ROW_MISMATCH', 'sao-ke-11-2026-dot-2.xlsx:13'], ['error', 'CLOSING_MISMATCH', 'sao-ke-usd-11-2026.csv'], ['info', 'ACCOUNT_UNMAPPED', '0000000002']]],
    ['lời', (f) => f.slice(0, 2).map((x) => x.message), ['sao-ke-11-2026-dot-2.xlsx:13: số dư theo tính toán 106.701.345 khác số dư trên sao kê 106.710.345', 'sao-ke-usd-11-2026.csv: Đầu kỳ 1.250,00 + vào 1.000,62 − ra 205,25 = 2.045,37 khác cuối kỳ khai báo 2.045,73']],
  ] },
  { id: 'SR-05', title: 'Sao kê chuẩn: cột bank-reconciliation đọc, Ghi nợ = tiền ra; USD giữ 2 số lẻ; đọc lại bằng parseAmount ra đúng số', critical: true, run: () => ({ v: rowsOf(acc(R, '0000000001')), u: rowsOf(acc(R, '0000000002')) }), checks: [
    ['VND', ({ v }) => [v[1]['Ngày giao dịch'], v[1]['Ghi nợ'], v[1]['Ghi có'], v[1]['Số dư'], v[12]['Tệp nguồn'], v[12]['Dòng nguồn']], ['03/11/2026', '6.840.000', '', '61.310.000', 'sao-ke-11-2026-dot-2.xlsx', 15]],
    ['USD', ({ u }) => u.map((x) => [x['Ghi nợ'], x['Ghi có'], x['Số dư'], x['Gợi ý loại']]), [['', '1.000,50', '2.250,50', ''], ['200,25', '', '2.050,25', ''], ['5,00', '', '2.045,25', 'phí ngân hàng'], ['', '0,12', '2.045,37', 'lãi tiền gửi']]],
    ['đọc lại', ({ u }) => u.map((x) => str(parseAmount(x['Số dư']).value)), ['2250.5', '2050.25', '2045.25', '2045.37']],
  ] },
  { id: 'SR-06', title: 'Hai file trùng kỳ nhưng khác nhau: giao dịch mới trong kỳ đã có, giao dịch file trước thiếu ở file sau', critical: true, run: () => readStatements([csv('a.csv', A), csv('b.csv', st('0000000005', '05/11/2026 đến ngày 20/11/2026', '11.000.000', '07/11/2026,R9,x,,100,11.000.100\n15/11/2026,R3,c,,2.000.000,13.000.100\n'))]), checks: [
    ['mã', (r) => codes(r), [['error', 'OVERLAP_NEW_ROW', 'b.csv:6'], ['error', 'OVERLAP_MISSING', 'a.csv:7']]],
    ['không tự bỏ', (r) => [r.summary.transactions, r.summary.duplicates_removed], [4, 0]],
  ] },
  { id: 'SR-07', title: 'Hai file nối nhau: số dư đầu file sau khác số dư cuối file trước → thiếu giao dịch; khớp nhưng cách ngày → chỉ thông tin', critical: true, run: () => ({
    gap: readStatements([csv('c.csv', st('0000000005', '15/11/2026 đến ngày 30/11/2026', '10.400.000', '16/11/2026,R4,d,,600.000,11.000.000\n')), csv('a.csv', A)]),
    ok: readStatements([csv('a.csv', A), csv('d.csv', st('0000000005', '15/11/2026 đến ngày 30/11/2026', '10.500.000', '16/11/2026,R4,d,,600.000,11.100.000\n'))]),
  }), checks: [
    ['thiếu', ({ gap }) => codes(gap), [['error', 'BALANCE_GAP', 'c.csv'], ['info', 'PERIOD_GAP', 'c.csv']]],
    ['lời', ({ gap }) => gap.findings[0].message, 'c.csv: số dư đầu 10.400.000 ≠ số dư 10.500.000 trước ngày 2026-11-15 theo file trước — thiếu giao dịch giữa hai file'],
    ['khớp', ({ ok }) => [codes(ok), ok._accounts[0].files, ok._accounts[0].balanced, str(ok._accounts[0].closing)], [[['info', 'PERIOD_GAP', 'd.csv']], ['a.csv', 'd.csv'], true, '11100000']],
  ] },
  { id: 'SR-08', title: 'Từng file: dòng tổng lệch, ngoài kỳ, trùng tham chiếu (giữ cả hai), có cả nợ và có, ngày sai, tiền sai, dòng không tiền', critical: true, run: () => readStatements([csv('e.csv', st('0000000003', '01/12/2026 đến ngày 31/12/2026', '1.000.000',
    '02/12/2026,X1,a,,100.000,1.100.000\n03/12/2026,X1,b,50.000,,1.050.000\n05/01/2027,X2,c,,10.000,1.060.000\n31/12/2026,X3,d,1.000,2.000,\n32/12/2026,X4,e,,5,\n30/12/2026,X5,f,,abc,\n30/12/2026,X6,g,,,\nTổng cộng,,,50.000,120.000,\n'))]), checks: [
    ['mã', (r) => codes(r), [['error', 'BOTH_IN_AND_OUT', 'e.csv:9'], ['error', 'BAD_DATE', 'e.csv:10'], ['error', 'BAD_AMOUNT', 'e.csv:11'], ['info', 'ZERO_AMOUNT', 'e.csv:12'], ['error', 'FOOTER_MISMATCH', 'e.csv:13'], ['warning', 'OUT_OF_PERIOD', 'e.csv:8'], ['warning', 'DUP_REF_IN_FILE', 'e.csv:7']]],
    ['giữ', (r) => [r.summary.transactions, r.findings[4].message], [3, 'e.csv: dòng tổng ghi có 120.000 ≠ cộng các giao dịch 110.000']],
  ] },
  { id: 'SR-09', title: 'Không đoán: thiếu loại tiền / số tài khoản → cảnh báo, gộp riêng; hai loại tiền một tài khoản → lỗi; không thấy tiêu đề; .xls / .pdf từ chối', critical: true, run: () => ({
    bare: readStatements([csv('g.csv', `${H}01/11/2026,Q1,a,,1.000,\n`), csv('h.csv', `${H}02/11/2026,Q2,b,,2.000,\n`)]),
    conflict: readStatements([csv('a.csv', A), csv('u.csv', st('0000000005', '11/11/2026 đến ngày 20/11/2026', '10.500.000', '12/11/2026,R5,e,,1,10.500.001\n', 'USD'))]),
    nohead: readStatements([csv('x.csv', 'Mã,Tên\n1,2\n'), { name: 'y.xls', buf: Buffer.from('x') }, { name: 'z.pdf', buf: Buffer.from('x') }]),
    none: thrown(() => readStatements([])),
  }), checks: [
    ['thiếu', ({ bare }) => [codes(bare).map((c) => c[1]), bare._accounts.map((a) => a.account), bare._accounts[0].balanced], [['CURRENCY_UNKNOWN', 'ACCOUNT_UNKNOWN', 'CURRENCY_UNKNOWN', 'ACCOUNT_UNKNOWN'], ['(không rõ — g.csv)', '(không rõ — h.csv)'], null]],
    ['khác tiền', ({ conflict }) => codes(conflict).map((c) => c[1]), ['CURRENCY_CONFLICT']],
    ['không đọc', ({ nohead }) => [codes(nohead), nohead.summary.files_read, nohead.summary.accounts], [[['error', 'UNSUPPORTED', 'y.xls'], ['error', 'UNSUPPORTED', 'z.pdf'], ['error', 'HEADER_NOT_FOUND', 'x.csv']], 0, 0]],
    ['rỗng', ({ none }) => none, 'NO_DATA'],
  ] },
  { id: 'SR-10', title: 'Không có số tham chiếu: trùng theo ngày + tiền + số dư sau giao dịch (nội dung có thể khác chữ); không có số dư thì theo nội dung; hoàn phí không phải phí', critical: true, run: () => ({
    bal: readStatements([
      csv('a.csv', st('0000000006', '01/11/2026 đến ngày 10/11/2026', '0', '05/11/2026,,Nop tien,,1.000,1.000\n06/11/2026,,Hoan phi SMS,,1.000,2.000\n')),
      csv('b.csv', st('0000000006', '06/11/2026 đến ngày 20/11/2026', '1.000', '06/11/2026,,HOÀN PHÍ SMS T10 (CN1),,1.000,2.000\n06/11/2026,,Hoan phi SMS,,1.000,3.000\n'))]),
    nobal: readStatements([
      csv('x.csv', 'Số tài khoản,0000000008\nLoại tiền,VND\nNgày,Nội dung,Ghi có\n01/11/2026,Nop tien,1.000\n'),
      csv('y.csv', 'Số tài khoản,0000000008\nLoại tiền,VND\nNgày,Nội dung,Ghi có\n01/11/2026,Nop tien quay 2,1.000\n01/11/2026,Nop tien,1.000\n')]),
    amt: readStatements([ // same day, same balance after, opposite amounts: two transactions
      csv('p.csv', st('0000000010', '01/11/2026 đến ngày 06/11/2026', '1.000', '06/11/2026,,Thu,,1.000,2.000\n')),
      csv('q.csv', st('0000000010', '06/11/2026 đến ngày 10/11/2026', '3.000', '06/11/2026,,Chi,1.000,,2.000\n'))]),
  }), checks: [
    ['khác tiền không trùng', ({ amt }) => [amt.summary.duplicates_removed, amt.summary.transactions], [0, 2]],
    ['nội dung', ({ nobal }) => nobal._accounts[0].tx.map((t) => t.description), ['Nop tien', 'Nop tien quay 2']],
    ['có số dư', ({ bal }) => [bal.summary.duplicates_removed, bal.summary.transactions, codes(bal)], [1, 3, [['error', 'OVERLAP_NEW_ROW', 'b.csv:7']]]],
    ['không số dư', ({ nobal }) => [nobal.summary.duplicates_removed, nobal.summary.transactions, codes(nobal).map((c) => c[1])], [1, 2, ['OVERLAP_NEW_ROW']]],
    ['hoàn phí', ({ bal }) => bal._accounts[0].tx.map((t) => t.hint).join('|'), '||'],
  ] },
  { id: 'SR-11', title: 'Bảng tài khoản kế toán: gắn TK theo số tài khoản; thiếu cột → dừng', critical: true, run: () => ({
    bad: thrown(() => readStatements(inputs, { mappingText: 'STK\n0000000001\n' })),
    none: readStatements(inputs).findings.filter((f) => f.code === 'ACCOUNT_UNMAPPED').length,
  }), checks: [
    ['gắn', () => R.accounts.map((a) => [a.account, a.ledger_account]), [['0000000001', '1121'], ['0000000002', null]]],
    ['dừng / không bảng thì không báo', ({ bad, none }) => [bad, none], ['MISSING_COLUMN', 0]],
  ] },
  { id: 'SR-12', title: 'CLI: Excel 4 sheet, một CSV mỗi tài khoản, file cũ của lần trước bị xóa; --out trong thư mục đầu vào / thiếu đầu vào → exit 2; không sửa đầu vào', critical: true, run: () => {
    const before = treeSha(dir);
    const out = mkdtempSync(join(tmpdir(), 'sr-'));
    const a = spawnSync(process.execPath, [cli, dir, '--tai-khoan', MAP, '--out', join(out, 'kq')], { encoding: 'utf8' });
    const first = readdirSync(join(out, 'kq', 'sao-ke-chuan')).sort();
    const one = join(out, 'mot'); mkdirSync(one); copyFileSync(join(dir, 'sao-ke-usd-11-2026.csv'), join(one, 'usd.csv'));
    const b = spawnSync(process.execPath, [cli, one, '--out', join(out, 'kq')], { encoding: 'utf8' });
    const inside = spawnSync(process.execPath, [cli, dir, '--out', join(dir, 'kq')], { encoding: 'utf8' });
    const none = spawnSync(process.execPath, [cli], { encoding: 'utf8' });
    const missing = spawnSync(process.execPath, [cli, join(out, 'khong-co')], { encoding: 'utf8' });
    return { a, b, inside, none, missing, first, second: readdirSync(join(out, 'kq', 'sao-ke-chuan')), same: treeSha(dir) === before, kq: existsSync(join(dir, 'kq')), sh: sheets(R), json: JSON.parse(readFileSync(join(out, 'kq', 'result.json'), 'utf8')) };
  }, checks: [
    ['exit', ({ a, b, inside, none, missing }) => [a.status, b.status, inside.status, none.status, missing.status], [0, 0, 2, 2, 2]],
    ['file', ({ first, second }) => [first, second], [['0000000001.csv', '0000000002.csv'], ['0000000002.csv']]],
    ['sheet', ({ sh }) => sh.map((x) => `${x.name}:${x.rows.length}`), ['Tong hop:2', 'Giao dich:17', 'Van de:3', 'Tep:3']],
    ['json', ({ json }) => [json.schema, '_accounts' in json, json.sources.length], ['awesome-ke-toan/bank-statement-reader-result@1', false, 1]],
    ['không sửa', ({ same, kq }) => [same, kq], [true, false]],
  ] },
  { id: 'SR-13', title: 'Bố cục khó: dòng "Ngày" ở phần đầu không phải tiêu đề, nhãn một ngày không phải kỳ, số TK có dấu cách, ô số 3 số lẻ, cột Số tiền thừa, một dòng trống giữa bảng, hai dòng trống kết thúc bảng, ngoại tệ "1,250" mơ hồ', critical: true, run: () => parseStatement(G([
    ['NGÂN HÀNG MẪU — DỮ LIỆU MẪU'], ['Ngày', '01/12/2026'], ['Thời gian in: 05/12/2026'], ['Số tài khoản: 0000 0000 07'], ['Loại tiền: USD'],
    ['Kỳ sao kê: từ ngày 01/12/2026 đến ngày 31/12/2026'], ['Số dư đầu kỳ: 100.00'],
    ['Ngày', 'Nội dung', 'Ghi nợ', 'Ghi có', 'Số tiền', 'Số dư'],
    [{ v: '2026-12-02', t: 'd' }, 'Thu', '', N('12.345'), N('12.345'), N('112.345')],
    [],
    [{ v: '2026-12-03', t: 'd' }, 'Chi', '1,250', '', '', ''],
    [{ v: '2026-12-04', t: 'd' }, 'Chi', N('2.345'), '', N('-2.345'), N('110')],
    [], [], ['Người lập biểu', 'Kế toán'],
  ]), 'g'), checks: [
    ['đầu', (p) => [p.header_row, p.account, p.currency, p.period, str(p.opening)], [8, '0000000007', 'USD', { from: '2026-12-01', to: '2026-12-31' }, '100']],
    ['giao dịch', (p) => p.tx.map((t) => [t.line, str(t.amount)]), [[9, '12.345'], [12, '-2.345']]],
    ['vấn đề', (p) => p.findings.map((f) => [f.code, f.ref, f.message]), [['BAD_AMOUNT', 'g:11', 'g dòng 11: "1,250" không rõ là 1250 hay 1,25 — sao kê ngoại tệ cần ghi đủ số lẻ (vd 1,250.00)']]],
  ] },
  { id: 'SR-14', title: 'Số dư lệch thật (thiếu giao dịch) báo một lần, không báo mọi dòng sau; file xlsx nhiều sheet chỉ đọc sheet có bảng', critical: true, run: () => ({
    jump: readStatements([csv('j.csv', st('0000000009', '01/12/2026 đến ngày 31/12/2026', '1.000.000', '02/12/2026,J1,a,,100,1.000.100\n03/12/2026,J2,b,,100,1.000.300\n04/12/2026,J3,c,,100,1.000.400\n'))]),
    multi: readStatements([{ name: 'm.xlsx', buf: xlsx([{ name: 'Ghi chu', columns: ['Ghi chú'], rows: [{ 'Ghi chú': 'DỮ LIỆU MẪU' }] }, { name: 'Sao ke', columns: ['Ngày giao dịch', 'Nội dung', 'Ghi có', 'Số dư'], rows: [{ 'Ngày giao dịch': '02/12/2026', 'Nội dung': 'a', 'Ghi có': '1000', 'Số dư': '1000' }], numeric: ['Ghi có', 'Số dư'] }]) }]),
  }), checks: [
    ['một lần', ({ jump }) => codes(jump), [['error', 'BALANCE_ROW_MISMATCH', 'j.csv:7']]],
    ['sheet', ({ multi }) => [multi.files.map((f) => f.source), multi.findings.map((f) => f.code), multi.summary.transactions], [['m.xlsx#Sao ke'], ['CURRENCY_UNKNOWN', 'ACCOUNT_UNKNOWN'], 1]],
  ] },
];
