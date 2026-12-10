// Golden cases. Sample shop, year 2026. dieu-kien.csv is a SAMPLE rule file: thresholds 15.000.000 and the cap
// 10.000.000 are sample values typed by a sample chief accountant, not rules; "Nguồn" says "MẪU".
// Worked by hand (net amounts):
//   đủ hồ sơ      PC-001 30.000.000 · PC-002 2.000.000 · PC-003 6.000.000 · PC-020 7.000.000 · PC-006 1.200.000 = 46.200.000
//   thiếu hồ sơ   PC-014 30.000.000 (33.000.000 cash ≥ 15.000.000) · PC-021 5.000.000 (no contract) · PC-004 3.000.000 (no invoice)
//                 PC-010 8.000.000 + PC-011 6.000.000 (invoice 1C26TBB/77 = 8.800.000 + 6.600.000 = 15.400.000 cash) = 52.000.000
//   khai không được trừ  PC-005 500.000
//   chưa xét được PC-007 800.000 (rule unconfirmed) · PC-008 400.000 (threshold without base) · PC-009 1.500.000 (no rule) · PC-012 300.000 (no group) = 3.000.000
//   Quảng cáo 6.000.000 + 7.000.000 = 13.000.000 > cap 10.000.000 → over 3.000.000. PC-099 (10/12/2025) out of 2026.
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFileSync, mkdtempSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { inflateRawSync } from 'node:zlib';
import { checkExpenses } from '../scripts/check.mjs';
import { sheets, periodOf, TEMPLATE_COLUMNS, TEMPLATE_GROUPS } from '../scripts/check-deductible.mjs';
import { xlsx } from '../scripts/_lib/xlsx.mjs';
import { toCsv } from '../scripts/_lib/csv.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const dir = join(root, 'examples', 'input');
const F = { exp: join(dir, 'chi-phi-2026.csv'), rules: join(dir, 'dieu-kien.csv') };
export const fixtures = Object.values(F);
const EXP = readFileSync(F.exp, 'utf8'); const RULES = readFileSync(F.rules, 'utf8');
const Y2026 = { from: '01/01/2026', to: '31/12/2026' };
const all = (exp = EXP, rules = RULES, opts = Y2026) => checkExpenses(exp, rules, opts);
const RH = 'Nhóm chi phí,Cần hóa đơn,Cần hợp đồng,Thanh toán không dùng tiền mặt từ,Ngưỡng tính trên,Mức tối đa trong kỳ (chưa thuế),Không được trừ,Nguồn,Người xác nhận,Ngày xác nhận\n';
const EH = 'Ngày,Số chứng từ,Diễn giải,Nhóm chi phí,Tiền chưa thuế,Thuế GTGT,Ký hiệu hóa đơn,Số hóa đơn,MST người bán,Hình thức thanh toán,Chứng từ thanh toán,Số hợp đồng\n';
const OK = 'MẪU,KTT Mẫu,01/12/2026';
const thrown = (f) => { try { f(); return 'không lỗi'; } catch (e) { return e.code; } };
const sha = (p) => createHash('sha256').update(readFileSync(p)).digest('hex');
const cli = join(root, 'scripts', 'check-deductible.mjs');
const st = (r) => r.lines.map((l) => [l.voucher, l.status]);

function unzipEntry(b, wanted) {
  let p = 0;
  while (b.readUInt32LE(p) === 0x04034b50) {
    const cs = b.readUInt32LE(p + 18); const nl = b.readUInt16LE(p + 26); const xl = b.readUInt16LE(p + 28);
    const name = b.toString('utf8', p + 30, p + 30 + nl); const s = p + 30 + nl + xl;
    if (name === wanted) return inflateRawSync(b.subarray(s, s + cs)).toString('utf8');
    p = s + cs;
  }
  return null;
}

export const cases = [
  { id: 'DE-01', title: 'Năm 2026: 15 dòng 101.700.000 chia đúng 4 tình trạng; tổng các tình trạng bằng tổng chi phí', critical: true, run: () => all(), checks: [
    ['tình trạng', (r) => Object.fromEntries(Object.entries(r.summary.by_status).map(([k, v]) => [k, [v.lines, v.amount]])), { 'du-ho-so': [5, '46200000'], 'thieu-ho-so': [5, '52000000'], 'ban-khai-khong-duoc-tru': [1, '500000'], 'chua-xet-duoc': [4, '3000000'] }],
    ['tổng / ngoài kỳ / vượt mức', (r) => [r.summary.amount, r.summary.out_of_period_lines, r.summary.out_of_period_amount, r.summary.over_cap], ['101700000', 1, '2000000', '3000000']],
    ['bất biến', (r) => r.invariants, { statuses_sum_to_total: true, every_line_has_status: true }],
  ] },
  { id: 'DE-02', title: 'Từng dòng: đúng tình trạng', critical: true, run: () => st(all()), checks: [
    ['dòng', (r) => r, [['PC-001', 'du-ho-so'], ['PC-014', 'thieu-ho-so'], ['PC-021', 'thieu-ho-so'], ['PC-002', 'du-ho-so'], ['PC-003', 'du-ho-so'], ['PC-020', 'du-ho-so'], ['PC-004', 'thieu-ho-so'], ['PC-010', 'thieu-ho-so'], ['PC-011', 'thieu-ho-so'], ['PC-005', 'ban-khai-khong-duoc-tru'], ['PC-006', 'du-ho-so'], ['PC-007', 'chua-xet-duoc'], ['PC-008', 'chua-xet-duoc'], ['PC-009', 'chua-xet-duoc'], ['PC-012', 'chua-xet-duoc']]],
  ] },
  { id: 'DE-03', title: 'Thiếu hồ sơ: đúng điều kiện thiếu (D1 hóa đơn, D2 hợp đồng, D3 tiền mặt từ ngưỡng, D4 vượt mức)', critical: true, run: () => all().findings.filter((f) => f.level === 'warning').map((f) => [f.check, f.voucher, f.amount]), checks: [
    ['cần bổ sung', (r) => r, [['D1', 'PC-004', '3000000'], ['D2', 'PC-021', '5000000'], ['D3', 'PC-014', '30000000'], ['D3', 'PC-010', '8000000'], ['D3', 'PC-011', '6000000'], ['D4', '', '3000000']]],
  ] },
  { id: 'DE-04', title: 'Ngưỡng tính theo cả hóa đơn (gộp các dòng cùng hóa đơn); "chưa thuế" thì 14.000.000 dưới ngưỡng', critical: true, run: () => ({
    total: all().lines.find((l) => l.voucher === 'PC-010').reason,
    net: st(all(EXP, RULES.replace('Tiếp khách,Có,Không,15.000.000,tổng thanh toán', 'Tiếp khách,Có,Không,15.000.000,chưa thuế'))).filter(([v]) => v === 'PC-010' || v === 'PC-011'),
  }), checks: [
    ['gộp', (r) => r.total.includes('gộp 2 dòng tổng thanh toán 15.400.000'), true],
    ['chưa thuế', (r) => r.net, [['PC-010', 'du-ho-so'], ['PC-011', 'du-ho-so']]],
  ] },
  { id: 'DE-05', title: 'Quy tắc thiếu Nguồn / Người xác nhận, thiếu "Ngưỡng tính trên", trùng nhóm, giá trị lạ: KHÔNG áp dụng, dòng của nhóm thành "chưa xét được"', critical: true, run: () => {
    const r = all(EXP, `${RH}Thuê mặt bằng,Có,Có,15.000.000,tổng thanh toán,,Không,${OK}\nThuê mặt bằng,Có,Không,,,,Không,${OK}\nĐiện nước,Có lẽ,Không,,,,Không,${OK}\n`);
    return { probs: r.rule_problems.map((p) => [p.code, p.group]), base: all().rule_problems.map((p) => [p.code, p.level]), lines: st(r).filter(([v]) => ['PC-001', 'PC-002'].includes(v)) };
  }, checks: [
    ['bộ mẫu', (r) => r.base, [['RULE_UNCONFIRMED', 'warning'], ['RULE_BAD', 'error']]],
    ['trùng / giá trị lạ', (r) => r.probs, [['RULE_DUP', 'Thuê mặt bằng'], ['RULE_BAD', 'Điện nước']]],
    ['dòng', (r) => r.lines, [['PC-001', 'chua-xet-duoc'], ['PC-002', 'chua-xet-duoc']]],
  ] },
  { id: 'DE-06', title: 'Không có điều kiện dựng sẵn: thiếu dieu-kien.csv thì dừng; mẫu trống thì mọi dòng "chưa xét được"', critical: true, run: () => ({
    none: thrown(() => checkExpenses(EXP, '')),
    tpl: all(EXP, toCsv(TEMPLATE_GROUPS.map((g) => Object.fromEntries(TEMPLATE_COLUMNS.map((c) => [c, c === 'Nhóm chi phí' ? g : '']))), TEMPLATE_COLUMNS)),
  }), checks: [
    ['không có quy tắc', (r) => r.none, 'NO_RULES'],
    ['mẫu trống', (r) => [r.tpl.summary.by_status['chua-xet-duoc'].lines, r.tpl.summary.rules_applied, r.tpl.findings.filter((f) => f.level === 'warning').length], [15, 0, 0]],
  ] },
  { id: 'DE-07', title: 'Kỳ: dòng ngoài kỳ không xét; --ky năm / tháng / quý; khoảng ngày sai bị từ chối', critical: false, run: () => ({
    p: [periodOf('2026'), periodOf('02/2026'), periodOf('Q1/2026'), periodOf('13/2026')],
    q1: all(EXP, RULES, periodOf('Q1/2026')).summary,
    bad: thrown(() => all(EXP, RULES, { from: '31/12/2026', to: '01/01/2026' })),
  }), checks: [
    ['kỳ', (r) => r.p, [{ from: '01/01/2026', to: '31/12/2026' }, { from: '01/02/2026', to: '28/02/2026' }, { from: '01/01/2026', to: '31/03/2026' }, null]],
    ['quý 1', (r) => [r.q1.lines, r.q1.out_of_period_lines], [15, 1]],
    ['sai', (r) => r.bad, 'USAGE'],
  ] },
  { id: 'DE-08', title: 'Chuyển khoản nhưng thiếu chứng từ thanh toán, hoặc chưa ghi hình thức: vẫn thiếu hồ sơ', critical: true, run: () => all(`${EH}01/04/2026,X1,Thuê,Thuê mặt bằng,20.000.000,,1C26TAA,40,0000000001,Chuyển khoản,,HĐ-1\n01/04/2026,X2,Thuê,Thuê mặt bằng,20.000.000,,1C26TAA,41,0000000001,,,HĐ-1\n01/04/2026,X3,Thuê,Thuê mặt bằng,20.000.000,,1C26TAA,42,0000000001,CK,UNC-9,HĐ-1\n`).lines.map((l) => [l.voucher, l.status, l.reason]), checks: [
    ['dòng', (r) => r, [['X1', 'thieu-ho-so', 'tổng thanh toán 20.000.000 từ ngưỡng 15.000.000, chưa có chứng từ thanh toán'], ['X2', 'thieu-ho-so', 'tổng thanh toán 20.000.000 từ ngưỡng 15.000.000, chưa ghi hình thức thanh toán'], ['X3', 'du-ho-so', '']]],
  ] },
  { id: 'DE-09', title: 'Không kết luận thay người: lời nhắn không nói "được trừ"; nhóm "không được trừ" ghi rõ là bạn khai, kèm nguồn của bạn', critical: true, run: () => { const r = all(); return {
    words: [...r.findings.map((f) => f.message), ...r.lines.filter((l) => l.status !== 'ban-khai-khong-duoc-tru').map((l) => l.reason)].filter((m) => /được trừ/i.test(m)),
    excluded: r.lines.find((l) => l.voucher === 'PC-005'),
  }; }, checks: [
    ['không có "được trừ"', (r) => r.words, []],
    ['bạn khai', (r) => [r.excluded.status_vi, r.excluded.reason], ['Nhóm bạn khai là không được trừ', 'Theo dieu-kien.csv (nguồn: MẪU — chuyên gia ghi văn bản thật ở đây)']],
  ] },
  { id: 'DE-10', title: 'Không có điều luật, thuế suất, ngưỡng theo luật hay hạn trong skill (luật AGENTS.md)', critical: true, run: () => {
    const files = ['SKILL.md', 'README.vi.md', 'PROMPT.md', 'references/method.md', 'scripts/check.mjs', 'scripts/check-deductible.mjs'];
    const bad = /\b(Điều|Khoản)\s+\d+|(Nghị định|Thông tư|Luật|Quyết định)\s+(số\s+)?\d+|\b(NĐ|TT|QĐ)[- ]?\d+\/\d{4}|20\.000\.000|20 triệu|\b\d{1,2}\s?%|hạn nộp (là|chậm nhất)/i;
    return files.map((f) => [f, bad.exec(readFileSync(join(root, f), 'utf8'))?.[0] ?? null]).filter(([, m]) => m);
  }, checks: [
    ['không có', (r) => r, []],
  ] },
  { id: 'DE-11', title: 'Mức tối đa cộng bằng số thập phân chính xác (0,1 + 0,2 không vượt 0,3)', critical: false, run: () => all(`${EH}01/04/2026,A,a,Quảng cáo,"0,1",,1C26TQQ,1,0000000006,CK,U1,\n02/04/2026,B,b,Quảng cáo,"0,2",,1C26TQQ,2,0000000006,CK,U2,\n`, `${RH}Quảng cáo,Có,Không,,,"0,3",Không,${OK}\n`), checks: [
    ['không vượt', (r) => [r.summary.over_cap, r.findings.length], ['0', 0]],
  ] },
  { id: 'DE-12', title: 'File Excel: 6 sheet; Chi tiet có cột Kết luận của kế toán trưởng; Quy tac ghi rõ quy tắc không áp dụng', critical: false, run: () => { const sh = sheets(all()); return { sh, b: xlsx(sh) }; }, checks: [
    ['sheet', ({ sh }) => sh.map((s) => s.name), ['Tong hop', 'Theo nhom', 'Chi tiet', 'Can bo sung', 'Quy tac', 'Loi']],
    ['dòng', ({ sh }) => [sh[1].rows.length, sh[2].rows.length, sh[3].rows.length, sh[4].rows.length, sh[5].rows.length, sh[2].columns.includes('Kết luận của kế toán trưởng')], [10, 15, 10, 8, 2, true]],
    ['không áp dụng', ({ sh }) => sh[4].rows.filter((x) => x['Áp dụng'] === 'KHÔNG').map((x) => x['Nhóm chi phí']), ['Văn phòng phẩm', 'Vận chuyển']],
    ['trong file', ({ b }) => unzipEntry(b, 'xl/worksheets/sheet4.xml').includes('1C26TBB/77'), true],
  ] },
  { id: 'DE-13', title: 'CLI: chạy đủ exit 0; thiếu --dieu-kien exit 2; mẫu trống không ghi đè; không sửa file đầu vào', critical: true, run: () => {
    const before = fixtures.map(sha);
    const out = mkdtempSync(join(tmpdir(), 'de-'));
    const ok = spawnSync(process.execPath, [cli, F.exp, '--dieu-kien', F.rules, '--ky', '2026', '--out', out], { encoding: 'utf8' });
    const noRules = spawnSync(process.execPath, [cli, F.exp], { encoding: 'utf8' });
    const tpl = spawnSync(process.execPath, [cli, '--mau-dieu-kien', F.rules], { encoding: 'utf8' });
    const both = spawnSync(process.execPath, [cli, F.exp, '--dieu-kien', F.rules, '--ky', '2026', '--tu', '01/01/2026'], { encoding: 'utf8' });
    return { codes: [ok.status, noRules.status, tpl.status, both.status], files: ['kiem-ho-so-chi-phi.xlsx', 'result.json'].map((f) => existsSync(join(out, f))), same: fixtures.map(sha).every((h, i) => h === before[i]) };
  }, checks: [
    ['exit', (r) => r.codes, [0, 2, 2, 2]],
    ['file', (r) => r.files, [true, true]],
    ['đầu vào không đổi', (r) => r.same, true],
  ] },
];
