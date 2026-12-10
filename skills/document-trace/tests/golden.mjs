// Golden cases. Sample shop, 11/2026, every MST 00000000xx, every name "(DỮ LIỆU MẪU)". Worked by hand:
// Purchase groups
//   M01 DMH-01 20.000.000 → PN-01 12.000.000 + PN-02 8.000.000 → 1C26TAA/101 net 20.000.000 total 22.000.000 → UNC-01 22.000.000: clean
//       (PN-02 is listed twice, identical rows → DUP_DOC warning, counted once)
//   M02 DMH-02 5.000.000 → PN-03 5.500.000: nhập vượt đơn 500.000 (warning) · PN-03 no invoice (P1 warning)
//   M03 DMH-03 2.000.000 → UNC-02 2.000.000: paid before invoice (P4b warning) · not received (P5 info) · paid = order → no diff
//   M04 PN-04 3.000.000 → 1C26TCC/12 net 3.300.000 total 3.630.000 → PC-01 4.000.000:
//       invoice net − receipt = 300.000 (warning) · paid − invoice total = 370.000 (error)
//   M05 PN-05 → DMH-99 not in files (REF_NOT_FOUND warning, external node) · PN-05 no invoice (P1 warning)
//   M06 PN-06 (MST 0000000008) → 1C26TGG/40 (MST 0000000007): PARTY_MISMATCH error · unpaid (P3 info)
//   M07 1C26TDD/7 alone: no receipt (P2 info) · unpaid (P3 info)
//   M08 PC-02 1.500.000 alone: payment with no source (P4 error)
// Sales groups
//   B09 DB-001 1.100.000 + DB-002 550.000 → PX-001 (cost, not compared) → 1C26TMM/1 1.650.000 → PT-001 1.650.000: clean
//   B10 DB-003 2.200.000 → 1C26TMM/2 2.200.000 → TT-002 2.000.000 dated 01/11, before the invoice (02/11):
//       còn phải thu 200.000 (info) · DATE_ORDER (info)
//   B11 DB-004 no invoice (S1 warning) · B12 PX-002 no order, no invoice (S2 warning) · B13 PT-003 no source (S4 warning)
// Totals: 3 errors (P4, CHI_VS_HOADON, PARTY_MISMATCH), 10 warnings (P1×2, P4b, S1, S2, S4, NHAP_VS_DON, HOADON_VS_NHAP,
// DUP_DOC, REF_NOT_FOUND), 6 info (P2, P3×2, P5, THU_VS_HOADON, DATE_ORDER).
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFileSync, mkdtempSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { inflateRawSync } from 'node:zlib';
import { buildTrace, traceOne, RULES } from '../scripts/trace.mjs';
import { run, sheets } from '../scripts/trace-documents.mjs';
import { xlsx } from '../scripts/_lib/xlsx.mjs';
import { str } from '../scripts/_lib/decimal.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const dir = join(root, 'examples', 'input');
const F = { 'don-mua': 'don-mua.csv', 'phieu-nhap': 'phieu-nhap.csv', 'hd-mua': 'hoa-don-mua.csv', chi: 'chi-tien.csv', 'don-ban': 'don-ban.csv', 'phieu-xuat': 'phieu-xuat.csv', 'hd-ban': 'hoa-don-ban.csv', thu: 'thu-tien.csv' };
export const fixtures = Object.values(F).map((f) => join(dir, f));
const rd = (f) => readFileSync(join(dir, f), 'utf8');
const inputs = (types = Object.keys(F)) => types.map((type) => ({ type, name: F[type], text: rd(F[type]) }));
const all = (opts) => buildTrace(inputs(), opts);
const H = 'Số chứng từ,Ngày,MST,Đối tượng,Tiền hàng,Số tiền,Tham chiếu\n';
const thrown = (f) => { try { f(); return 'không lỗi'; } catch (e) { return e.code; } };
const sha = (p) => createHash('sha256').update(readFileSync(p)).digest('hex');
const cli = join(root, 'scripts', 'trace-documents.mjs');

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
  { id: 'DT-01', title: 'Đủ 8 danh sách: 28 chứng từ, 16 liên kết, 13 nhóm (2 đủ và khớp); 3 lỗi, 10 cảnh báo, 6 thông tin', critical: true, run: () => all(), checks: [
    ['tổng', (r) => r.summary, { documents: 28, edges: 16, external_refs: 1, groups: 13, complete_groups: 2, errors: 3, warnings: 10, infos: 6 }],
    ['bất biến', (r) => r.invariants, { every_doc_in_one_group: true, edges_point_upstream: true, group_sizes_sum_to_docs: true }],
    ['mọi quy tắc đã chạy', (r) => r.rules.filter((x) => !x.ran).length, 0],
  ] },
  { id: 'DT-02', title: 'Chuỗi chứng từ dựng đúng theo tham chiếu, mỗi nhóm một dòng', critical: true, run: () => all().groups.map((g) => [g.id, g.chain, g.clean]), checks: [
    ['nhóm', (r) => r, [
      ['M01', 'DMH-01 → PN-01 + PN-02 → 1C26TAA/101 → UNC-01', true], ['M02', 'DMH-02 → PN-03', false], ['M03', 'DMH-03 → UNC-02', false],
      ['M04', 'PN-04 → 1C26TCC/12 → PC-01', false], ['M05', 'PN-05', false], ['M06', 'PN-06 → 1C26TGG/40', false], ['M07', '1C26TDD/7', false], ['M08', 'PC-02', false],
      ['B09', 'DB-001 + DB-002 → PX-001 → 1C26TMM/1 → PT-001', true], ['B10', 'DB-003 → 1C26TMM/2 → TT-002', false], ['B11', 'DB-004', false], ['B12', 'PX-002', false], ['B13', 'PT-003', false],
    ]],
  ] },
  { id: 'DT-03', title: 'Liên kết thiếu: đúng quy tắc, đúng chứng từ, đúng mức', critical: true, run: () => all().findings.map((f) => [f.level, f.rule, f.number]), checks: [
    ['liên kết thiếu', (r) => r, [
      ['error', 'P4', 'PC-02'],
      ['warning', 'P1', 'PN-03'], ['warning', 'P1', 'PN-05'], ['warning', 'P4b', 'UNC-02'], ['warning', 'S1', 'DB-004'], ['warning', 'S2', 'PX-002'], ['warning', 'S4', 'PT-003'],
      ['info', 'P2', '1C26TDD/7'], ['info', 'P3', '1C26TDD/7'], ['info', 'P3', '1C26TGG/40'], ['info', 'P5', 'DMH-03'],
    ]],
  ] },
  { id: 'DT-04', title: 'So số tiền dọc chuỗi theo nhóm (nhiều–nhiều), tính bằng số thập phân chính xác', critical: true, run: () => all().diffs.filter((d) => d.diff !== undefined).map((d) => [d.level, d.code, d.group, str(d.diff)]), checks: [
    ['lệch', (r) => r, [['error', 'CHI_VS_HOADON', 'M04', '370000'], ['warning', 'NHAP_VS_DON', 'M02', '500000'], ['warning', 'HOADON_VS_NHAP', 'M04', '300000'], ['info', 'THU_VS_HOADON', 'B10', '-200000']]],
  ] },
  { id: 'DT-05', title: 'Khác đối tượng trong một nhóm là lỗi; chứng từ sau có ngày sớm hơn chứng từ trước là thông tin', critical: true, run: () => all().diffs.filter((d) => d.diff === undefined).map((d) => [d.level, d.code, d.group, d.docs]), checks: [
    ['đối tượng + ngày', (r) => r, [['error', 'PARTY_MISMATCH', 'M06', 'PN-06, 1C26TGG/40'], ['info', 'DATE_ORDER', 'B10', '1C26TMM/2, TT-002']]],
  ] },
  { id: 'DT-06', title: 'Trùng số chứng từ: dòng giống hệt đếm một lần (cảnh báo); khác nội dung là lỗi và chỉ dùng dòng đầu', critical: true, run: () => ({
    same: all(),
    diff: buildTrace([{ type: 'phieu-nhap', name: 'pn.csv', text: `${H}PN-1,01/11/2026,0000000001,A,,100,\nPN-1,01/11/2026,0000000001,A,,900,\n` }, { type: 'hd-mua', name: 'hd.csv', text: `${H}X/1,02/11/2026,0000000001,A,100,110,PN-1\n` }]),
  }), checks: [
    ['giống hệt', ({ same }) => same.issues.filter((i) => i.code === 'DUP_DOC').map((i) => [i.level, i.key]), [['warning', 'phieu-nhap:PN-02']]],
    ['M01 vẫn khớp (PN-02 không cộng hai lần)', ({ same }) => same.groups.find((g) => g.id === 'M01').clean, true],
    ['khác nội dung', ({ diff }) => [diff.issues.filter((i) => i.code === 'DUP_DOC').map((i) => i.level), diff.diffs.length], [['error'], 0]],
  ] },
  { id: 'DT-07', title: 'Tham chiếu: ngoài file thành nút ngoài; trỏ sai chiều không nối; trùng số ở hai bước nối bước gần nhất', critical: true, run: () => {
    const wrong = buildTrace([{ type: 'hd-mua', name: 'hd.csv', text: `${H}X/1,02/11/2026,1,A,100,110,UNC-9\n` }, { type: 'chi', name: 'chi.csv', text: `${H}UNC-9,03/11/2026,1,A,,110,X/1\n` }, { type: 'thu', name: 'thu.csv', text: `${H}T-1,03/11/2026,1,A,,110,X/1\n` }]);
    const amb = buildTrace([{ type: 'don-ban', name: 'db.csv', text: `${H}K1,01/11/2026,,Khách lẻ,,100,\n` }, { type: 'hd-ban', name: 'hb.csv', text: `${H}K1,01/11/2026,,Khách lẻ,,100,K1\n` }, { type: 'thu', name: 't.csv', text: `${H}T1,01/11/2026,,Khách lẻ,,100,K1\n` }]);
    return { full: all(), wrong, amb };
  }, checks: [
    ['ngoài file', ({ full }) => [full.nodes.filter((n) => n.visibility === 'external').map((n) => n.number), full.edges.filter((e) => e.from.startsWith('ngoai:')).map((e) => e.to)], [['DMH-99'], ['phieu-nhap:PN-05']]],
    ['sai chiều / khác chuỗi', ({ wrong }) => [wrong.issues.filter((i) => i.code === 'REF_WRONG_TYPE').map((i) => i.key), wrong.edges.map((e) => `${e.from}>${e.to}`)], [['hd-mua:X/1', 'thu:T-1'], ['hd-mua:X/1>chi:UNC-9']]],
    ['trùng số hai bước', ({ amb }) => [amb.edges.map((e) => `${e.from}>${e.to}`), amb.issues.filter((i) => i.code === 'AMBIGUOUS_REF').map((i) => i.level)], [['don-ban:K1>hd-ban:K1', 'hd-ban:K1>thu:T1'], ['info']]],
  ] },
  { id: 'DT-08', title: 'Thiếu loại danh sách: quy tắc cần nó không chạy và được nêu rõ, không báo sai', critical: true, run: () => buildTrace(inputs(['phieu-nhap', 'chi'])), checks: [
    ['không báo P1 khi không có hóa đơn mua vào', (r) => r.findings.filter((f) => f.rule === 'P1').length, 0],
    ['quy tắc chưa chạy', (r) => r.rules.filter((x) => !x.ran).map((x) => x.id), ['P1', 'P2', 'P3', 'P5', 'S1', 'S2', 'S3', 'S4']],
    ['nêu thiếu gì', (r) => r.rules.find((x) => x.id === 'P1').missing, ['Hóa đơn mua vào']],
    ['chi chỉ có tham chiếu ngoài file vẫn là P4', (r) => r.findings.filter((f) => f.rule === 'P4').map((f) => f.number), ['PC-01', 'PC-02', 'UNC-01', 'UNC-02']],
  ] },
  { id: 'DT-09', title: 'Tra một chứng từ hai chiều (như core.trace.lookup): độ sâu, số nút tối đa, cờ bị cắt', critical: true, run: () => { const r = all(); return {
    one: traceOne(r, 'PN-02'), byKey: traceOne(r, 'hd-mua:1C26TAA/101'), d1: traceOne(r, 'PN-02', { maxDepth: 1 }), n2: traceOne(r, 'PN-02', { maxNodes: 2 }), miss: thrown(() => traceOne(r, 'XX-1')),
  }; }, checks: [
    ['khoảng cách', ({ one }) => one.nodes.map((n) => [n.number, n.distance]), [['PN-02', 0], ['DMH-01', 1], ['1C26TAA/101', 1], ['UNC-01', 2], ['PN-01', 2]]],
    ['không bị cắt', ({ one }) => one.truncated, false],
    ['tra theo khóa', ({ byKey }) => byKey.nodes.length, 5],
    ['độ sâu 1', ({ d1 }) => [d1.nodes.length, d1.truncated], [3, true]],
    ['tối đa 2 nút', ({ n2 }) => [n2.nodes.length, n2.truncated], [2, true]],
    ['không có', ({ miss }) => miss, 'NOT_FOUND'],
  ] },
  { id: 'DT-10', title: 'Sai số cho phép: chênh lệch không vượt sai số thì không báo', critical: false, run: () => all({ toleranceVnd: '500000' }), checks: [
    ['không còn lệch tiền', (r) => r.diffs.filter((d) => d.diff !== undefined).length, 0],
    ['vẫn báo khác đối tượng', (r) => r.diffs.filter((d) => d.code === 'PARTY_MISMATCH').length, 1],
  ] },
  { id: 'DT-11', title: 'Tiền lẻ cộng chính xác (0,1 + 0,2 = 0,3), không dùng số thực', critical: true, run: () => buildTrace([
    { type: 'phieu-nhap', name: 'pn.csv', text: `${H}N1,01/11/2026,1,A,,"0,1",\nN2,01/11/2026,1,A,,"0,2",\n` },
    { type: 'hd-mua', name: 'hd.csv', text: `${H}X/1,02/11/2026,1,A,"0,3","0,33",N1;N2\n` },
  ]), checks: [
    ['không lệch', (r) => r.diffs.length, 0],
  ] },
  { id: 'DT-12', title: 'Đầu vào sai: dừng với mã lỗi rõ; dòng lỗi được ghi lại', critical: true, run: () => ({
    codes: [thrown(() => buildTrace([])), thrown(() => buildTrace([{ type: 'chi', name: 'x.csv', text: 'A,B\n1,2\n' }])), thrown(() => buildTrace([{ type: 'phieu-chi', name: 'x.csv', text: H }]))],
    rows: buildTrace([{ type: 'chi', name: 'c.csv', text: `${H}C1,32/11/2026,1,A,,abc,\n,,,,,,\n,01/11/2026,1,A,,5,\n` }]).issues.map((i) => i.code),
  }), checks: [
    ['mã', ({ codes }) => codes, ['NO_INPUT', 'MISSING_COLUMN', 'BAD_TYPE']],
    ['dòng lỗi', ({ rows }) => rows, ['BAD_DATE', 'BAD_AMOUNT', 'NO_NUMBER']],
  ] },
  { id: 'DT-13', title: 'File Excel: 8 sheet khi có tra cứu; liên kết thiếu và chênh lệch có cột Người xử lý / Kết luận', critical: false, run: () => { const r = run(Object.entries(F).map(([type, f]) => ({ type, path: join(dir, f) })), { lookups: ['PN-02'] }); const sh = sheets(r); return { r, sh, b: xlsx(sh) }; }, checks: [
    ['sheet', ({ sh }) => sh.map((s) => s.name), ['Tong hop', 'Chuoi', 'Lien ket thieu', 'Lech', 'Chung tu', 'Lien ket', 'Tra cuu', 'Loi']],
    ['dòng', ({ sh }) => [sh[1].rows.length, sh[2].rows.length, sh[3].rows.length, sh[4].rows.length, sh[5].rows.length, sh[6].rows.length, sh[2].columns.includes('Kết luận'), sh[3].columns.includes('Người xử lý')], [13, 11, 6, 28, 17, 5, true, true]],
    ['trong file', ({ b }) => unzipEntry(b, 'xl/worksheets/sheet3.xml').includes('PC-02'), true],
    ['nguồn có sha256', ({ r }) => r.sources.map((s) => s.sha256 === sha(join(dir, s.file))), Object.keys(F).map(() => true)],
  ] },
  { id: 'DT-14', title: 'CLI: chạy đủ thì exit 0 và ghi xlsx + result.json; tham số sai exit 2; không sửa file đầu vào', critical: true, run: () => {
    const before = fixtures.map(sha);
    const out = mkdtempSync(join(tmpdir(), 'dt-'));
    const args = Object.entries(F).flatMap(([t, f]) => [`--${t}`, join(dir, f)]);
    const ok = spawnSync(process.execPath, [cli, ...args, '--tra', 'PN-02', '--out', out], { encoding: 'utf8' });
    const none = spawnSync(process.execPath, [cli], { encoding: 'utf8' });
    const bad = spawnSync(process.execPath, [cli, '--chi', join(dir, F.chi), '--sai-so', 'mười'], { encoding: 'utf8' });
    const json = JSON.parse(readFileSync(join(out, 'result.json'), 'utf8'));
    return { codes: [ok.status, none.status, bad.status], files: ['truy-vet-chung-tu.xlsx', 'result.json'].map((f) => existsSync(join(out, f))), amount: json.diffs[0].diff, same: fixtures.map(sha).every((h, i) => h === before[i]) };
  }, checks: [
    ['exit', (r) => r.codes, [0, 2, 2]],
    ['file', (r) => r.files, [true, true]],
    ['số tiền trong JSON là chuỗi chính xác', (r) => r.amount, '370000'],
    ['đầu vào không đổi', (r) => r.same, true],
  ] },
  { id: 'DT-15', title: 'Mỗi quy tắc có việc cần làm; skill không chứa điều luật, thuế suất, hạn hay ngưỡng (luật AGENTS.md)', critical: true, run: () => {
    const files = ['SKILL.md', 'README.vi.md', 'PROMPT.md', 'references/method.md', 'scripts/trace.mjs', 'scripts/trace-documents.mjs'];
    const bad = /\b(Điều|Khoản)\s+\d+|(Nghị định|Thông tư|Luật|Quyết định)\s+(số\s+)?\d+|\b(NĐ|TT|QĐ)[- ]?\d+\/\d{4}|20\.000\.000|20 triệu|hạn nộp (là|chậm nhất)/i;
    return { law: files.map((f) => [f, bad.exec(readFileSync(join(root, f), 'utf8'))?.[0] ?? null]).filter(([, m]) => m), noAction: RULES.filter((r) => !r.action).map((r) => r.id) };
  }, checks: [
    ['không có luật', (r) => r.law, []],
    ['có việc cần làm', (r) => r.noAction, []],
  ] },
];
