// Golden cases. Sample company folder (DỮ LIỆU MẪU) against a sample request list of 9 items.
// Worked by hand from examples/input:
//   1 Sổ cái so-cai-2026.csv → đủ · 2 bang-can-doi-so-phat-sinh-2026.csv → đủ
//   3 Tờ khai GTGT theo tháng 01–12/2026: 11 tệp, 07/2026 missing → thiếu kỳ (06 is a byte copy of 05 → DUP_CONTENT)
//   4 Hóa đơn mua vào theo quý Q1–Q4/2026: Q1, Q2, Q4 → thiếu kỳ Q3/2026
//   5 hop-dong-thue-mat-bang.txt → đủ · 6 bao-cao-tai-chinh-2025.txt năm 2025 → đủ
//   7 Bảng lương (bắt buộc): none → THIẾU · 8 Biên bản kiểm kê (không bắt buộc): none → info
//   9 Hợp đồng dịch vụ (không bắt buộc): only a 0-byte file → EMPTY_FILE error, item không có
//   ~$to-khai-tong-hop.xlsx → TEMP_FILE · khac/ghi-chu.txt → UNMATCHED
//   errors = EMPTY_FILE + ITEM_MISSING + PERIOD_MISSING ×2 = 4; warnings = DUP + TEMP + checks not run (tax-risk-scanner) = 3
//   Prior results: deductible-expense-check 0 / 6 / 4, tax-risk-scanner 4 / 4 / 1 → open (non-info) = 6 + 8 = 14
//   21 files: 19 usable, 18 in an item (ghi-chu unmatched).
import { join, dirname, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFileSync, readdirSync, mkdtempSync, existsSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { inflateRawSync } from 'node:zlib';
import { buildDossier, periodsIn, globRe } from '../scripts/dossier.mjs';
import { scan, sheets, TEMPLATE_COLUMNS } from '../scripts/prepare-inspection.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const dir = join(root, 'examples', 'input');
const F = { req: join(dir, 'danh-muc-yeu-cau.csv'), folder: join(dir, 'ho-so-cong-ty'), results: join(dir, 'ket-qua') };
const walk = (d) => readdirSync(d).flatMap((n) => (statSync(join(d, n)).isDirectory() ? walk(join(d, n)) : [join(d, n)]));
export const fixtures = [F.req, ...walk(F.folder), ...walk(F.results)];
const REQ = readFileSync(F.req, 'utf8');
const FILES = scan(F.folder);
const RESULTS = readdirSync(F.results).sort().map((n) => ({ name: n, json: readFileSync(join(F.results, n), 'utf8') }));
const all = () => buildDossier({ request: REQ, files: FILES, results: RESULTS });
const H = 'STT,Tài liệu yêu cầu,Mẫu tên file,Theo,Từ kỳ,Đến kỳ,Bắt buộc\n';
const f = (rel, size = 10, sha256 = rel) => ({ rel, size, sha256 });
const codes = (r) => r.findings.map((x) => [x.level, x.code, x.ref]);
const thrown = (fn) => { try { fn(); return 'không lỗi'; } catch (e) { return e.code; } };
const sha = (p) => createHash('sha256').update(readFileSync(p)).digest('hex');
const tree = (d) => walk(d).map((p) => `${relative(d, p).split(sep).join('/')}:${sha(p)}`).sort();
const cli = join(root, 'scripts', 'prepare-inspection.mjs');
const RES = (schema, findings, extra = {}) => ({ name: 'r.json', json: JSON.stringify({ schema, findings, ...extra }) });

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
  { id: 'TI-01', title: 'Hồ sơ mẫu: 9 mục — 4 đủ, 1 thiếu, 2 thiếu kỳ, 2 không có; 21 tệp; 4 lỗi, 3 cảnh báo; chưa sẵn sàng', critical: true, run: () => all().summary, checks: [
    ['mục', (s) => [s.items, s.required, s.complete, s.missing, s.period_gaps, s.optional_missing], [9, 7, 4, 1, 2, 2]],
    ['tệp', (s) => [s.files, s.files_in_dossier, s.empty_files, s.temp_files, s.unmatched_files], [21, 18, 1, 1, 1]],
    ['mức', (s) => [s.errors, s.warnings, s.infos, s.ready], [4, 3, 3, false]],
  ] },
  { id: 'TI-02', title: 'Từng mục: đúng tình trạng, đúng kỳ thiếu (07/2026, Q3/2026), đúng số tệp', critical: true, run: () => all().items.map((i) => [i.no, i.status, i.missing_periods.join(','), i.files.length]), checks: [
    ['mục', (r) => r, [['1', 'du', '', 1], ['2', 'du', '', 1], ['3', 'thieu-ky', '07/2026', 11], ['4', 'thieu-ky', 'Q3/2026', 3], ['5', 'du', '', 1], ['6', 'du', '', 1], ['7', 'thieu', '', 0], ['8', 'khong-co', '', 0], ['9', 'khong-co', '', 0]]],
  ] },
  { id: 'TI-03', title: 'Vấn đề của tệp: rỗng (lỗi), trùng nội dung 05 = 06, tệp tạm, tệp không thuộc mục nào', critical: true, run: () => codes(all()), checks: [
    ['vấn đề', (r) => r, [
      ['error', 'EMPTY_FILE', 'hop-dong/hop-dong-dich-vu-ve-sinh.txt'], ['error', 'ITEM_MISSING', '7'], ['error', 'PERIOD_MISSING', '3'], ['error', 'PERIOD_MISSING', '4'],
      ['warning', 'DUP_CONTENT', 'to-khai/to-khai-gtgt-2026-05.xml = to-khai/to-khai-gtgt-2026-06.xml'], ['warning', 'RESULT_CHECKS_NOT_RUN', 'ra-soat-thue-11-2026.json'], ['warning', 'TEMP_FILE', 'to-khai/~$to-khai-tong-hop.xlsx'],
      ['info', 'ITEM_OPTIONAL_MISSING', '8'], ['info', 'ITEM_OPTIONAL_MISSING', '9'], ['info', 'UNMATCHED', 'khac/ghi-chu.txt']]],
  ] },
  { id: 'TI-04', title: 'Kết quả skill trước: đếm đúng mức, kiểm tra chưa chạy R06 R07 R10 R11, 14 vấn đề còn mở (không tính info)', critical: true, run: () => all(), checks: [
    ['kết quả', (r) => r.prior.map((p) => [p.skill, p.error, p.warning, p.info, p.checks_not_run.join(' ')]), [['deductible-expense-check', 0, 6, 4, ''], ['tax-risk-scanner', 4, 4, 1, 'R06 R07 R10 R11']]],
    ['vấn đề mở', (r) => [r.open_prior_findings.length, r.open_prior_findings.filter((o) => o.level === 'error').length, r.open_prior_findings.every((o) => o.message && o.level !== 'info')], [14, 4, true]],
  ] },
  { id: 'TI-05', title: 'Đọc kỳ từ tên tệp: 2026-07, 07-2026, T07_2026, Q3-2026, 2026Q3, năm; không nhầm 13/2026 hay 12026', critical: true, run: () => ['a-2026-07.xml', 'a-07-2026.pdf', 'T07_2026.xlsx', 'b-Q3-2026.csv', 'b-2026Q3.csv', 'bctc-2025.pdf', 'x-13-2026.txt', 'so-12026.txt'].map((n) => { const p = periodsIn(n); return [[...p.months].join(' '), [...p.quarters].join(' '), [...p.years].join(' ')]; }), checks: [
    ['kỳ', (r) => r, [['2026-07', '', '2026'], ['2026-07', '', '2026'], ['2026-07', '', '2026'], ['', '2026-Q3', '2026'], ['', '2026-Q3', '2026'], ['', '', '2025'], ['', '', '2026'], ['', '', '']]],
  ] },
  { id: 'TI-06', title: 'Khớp tên: mẫu * ? không phân biệt hoa thường, mẫu có "/" khớp theo đường dẫn; không có mẫu thì khớp theo nguyên chữ của tên tài liệu (bang-luongthuong không khớp Bảng lương)', critical: true, run: () => {
    const r = buildDossier({ request: `${H}1,Sổ cái,SO-CAI*,,,,\n2,Hợp đồng,hop-dong/*,,,,\n3,Bảng lương,,,,,\n4,Phiếu ?,phieu-?.pdf,,,,\n`, files: [f('so-cai-2026.CSV'), f('hop-dong/a.pdf'), f('khac/hop-dong-b.pdf'), f('luong/Bang_Luong-T01.xlsx'), f('bang-luong-cu.txt'), f('bang-luongthuong.txt'), f('phieu-1.pdf'), f('phieu-12.pdf')] });
    return [r.items.map((i) => i.files.join(' ')), globRe('a*.xml').test('A-1.XML')];
  }, checks: [
    ['tệp từng mục', (r) => r[0], ['so-cai-2026.CSV', 'hop-dong/a.pdf', 'bang-luong-cu.txt luong/Bang_Luong-T01.xlsx', 'phieu-1.pdf']],
    ['hoa thường', (r) => r[1], true],
  ] },
  { id: 'TI-07', title: 'Bắt buộc: thiếu mục bắt buộc là lỗi, không bắt buộc là thông tin; thiếu kỳ của mục không bắt buộc là cảnh báo', critical: true, run: () => codes(buildDossier({ request: `${H}1,A,a-*,,,,có\n2,B,b-*,,,,không\n3,C,c-*,quý,Q1/2026,Q2/2026,Không\n`, files: [f('c-Q1-2026.csv')] })), checks: [
    ['mức', (r) => r, [['error', 'ITEM_MISSING', '1'], ['warning', 'PERIOD_MISSING', '3'], ['info', 'ITEM_OPTIONAL_MISSING', '2']]],
  ] },
  { id: 'TI-08', title: 'Danh mục sai: "Theo" lạ, kỳ sai định dạng, từ > đến → REQ_BAD_PERIOD (mục vẫn được kiểm có / không); thiếu cột, danh mục trống → dừng', critical: true, run: () => ({
    r: buildDossier({ request: `${H}1,A,a-*,tuần,,,\n2,B,b-*,tháng,13/2026,12/2026,\n3,C,c-*,năm,2026,2025,\n`, files: [f('a-1.pdf')] }),
    col: thrown(() => buildDossier({ request: 'STT,Tên\n1,x\n', files: [] })), empty: thrown(() => buildDossier({ request: H, files: [] })), none: thrown(() => buildDossier({ request: '', files: [] })),
  }), checks: [
    ['vấn đề', ({ r }) => r.findings.filter((x) => x.code === 'REQ_BAD_PERIOD').map((x) => x.no), ['1', '2', '3']],
    ['mục 1 vẫn đủ', ({ r }) => [r.items[0].status, r.items[0].every], ['du', null]],
    ['dừng', ({ col, empty, none }) => [col, empty, none], ['MISSING_COLUMN', 'NO_DATA', 'NO_DATA']],
  ] },
  { id: 'TI-09', title: 'Tệp tạm và tệp rỗng không tính là đã có tài liệu; tệp tạm không vào danh sách tệp', critical: true, run: () => buildDossier({ request: `${H}1,Sổ cái,so-cai*,,,,\n2,Lương,bang-luong*,,,,\n`, files: [f('~$so-cai.xlsx'), f('so-cai.lock.tmp'), f('bang-luong.xlsx', 0), f('Thumbs.db')] }), checks: [
    ['mục', (r) => r.items.map((i) => i.status), ['thieu', 'thieu']],
    ['danh sách tệp', (r) => r.manifest.map((m) => m.path), ['bang-luong.xlsx']],
    ['đếm', (r) => [r.summary.temp_files, r.summary.empty_files], [3, 1]],
  ] },
  { id: 'TI-10', title: 'Kết quả không đọc được / không phải của skill → báo, không dừng; info không tính là vấn đề mở', critical: true, run: () => buildDossier({ request: `${H}1,A,a*,,,,\n`, files: [f('a.pdf')], results: [{ name: 'x.json', json: '{bad' }, { name: 'y.json', json: '{"findings":[]}' }, RES('awesome-ke-toan/foo-result@1', [{ level: 'info', message: 'ghi chú' }, { severity: 'warning', check: 'K1', message: 'm' }], { rules: [{ id: 'K1', ran: true }, { id: 'K2', ran: false }] })] }), checks: [
    ['vấn đề', (r) => codes(r).map((c) => c[1]), ['RESULT_BAD', 'RESULT_CHECKS_NOT_RUN', 'RESULT_UNKNOWN']],
    ['mở', (r) => r.open_prior_findings.map((o) => [o.skill, o.level, o.code]), [['foo', 'warning', 'K1']]],
    ['chưa chạy', (r) => r.prior[0].checks_not_run, ['K2']],
  ] },
  { id: 'TI-11', title: 'Đủ cả: mọi mục đủ kỳ, kết quả skill không còn lỗi → sẵn sàng', critical: true, run: () => buildDossier({ request: `${H}1,Tờ khai,tk-*,tháng,11/2026,01/2027,\n2,BCTC,bctc-*,năm,2026,2026,\n`, files: [f('tk-2026-11.xml'), f('tk-12-2026.xml'), f('tk-T01-2027.xml'), f('bctc-2026.pdf')], results: [RES('awesome-ke-toan/x-result@1', [{ level: 'warning', message: 'w' }])] }), checks: [
    ['sẵn sàng', (r) => [r.summary.ready, r.summary.errors, r.summary.warnings, r.items.map((i) => i.status).join(' ')], [true, 0, 0, 'du du']],
  ] },
  { id: 'TI-12', title: 'Excel: 6 sheet đúng tên; mục lục có cột người chuẩn bị; danh sách tệp mang SHA-256 đúng tệp thật', critical: true, run: () => { const r = all(); return { r, s: sheets(r) }; }, checks: [
    ['sheet', ({ s }) => s.map((x) => `${x.name}:${x.rows.length}`), ['Tong hop:8', 'Muc luc:9', 'Can xu ly:10', 'Van de ton dong:14', 'Ket qua skill:2', 'Danh sach tep:20']],
    ['cột', ({ s }) => s[1].columns.includes('Người chuẩn bị') && s[2].columns.includes('Người xử lý'), true],
    ['sha', ({ r }) => r.manifest.find((m) => m.path === 'so-sach/so-cai-2026.csv').sha256 === sha(join(F.folder, 'so-sach', 'so-cai-2026.csv')), true],
  ] },
  { id: 'TI-13', title: 'CLI: chạy đủ exit 0, ghi xlsx + danh sách tệp + result; thiếu --thu-muc / --out trong thư mục hồ sơ exit 2; mẫu không ghi đè; không sửa thư mục hồ sơ', critical: true, run: () => {
    const before = tree(dir);
    const out = mkdtempSync(join(tmpdir(), 'ti-'));
    const ok = spawnSync(process.execPath, [cli, F.req, '--thu-muc', F.folder, '--ket-qua', F.results, '--out', out], { encoding: 'utf8' });
    const noDir = spawnSync(process.execPath, [cli, F.req, '--out', out], { encoding: 'utf8' });
    const inside = spawnSync(process.execPath, [cli, F.req, '--thu-muc', F.folder, '--out', join(F.folder, 'ket-qua')], { encoding: 'utf8' });
    const tplExisting = spawnSync(process.execPath, [cli, '--mau-danh-muc', F.req], { encoding: 'utf8' });
    const tplNew = spawnSync(process.execPath, [cli, '--mau-danh-muc', join(out, 'mau.csv')], { encoding: 'utf8' });
    const b = readFileSync(join(out, 'ho-so-kiem-tra.xlsx'));
    return { ok, noDir, inside, tplExisting, tplNew, out, b, same: JSON.stringify(tree(dir)) === JSON.stringify(before) };
  }, checks: [
    ['exit', ({ ok, noDir, inside, tplExisting, tplNew }) => [ok.status, noDir.status, inside.status, tplExisting.status, tplNew.status], [0, 2, 2, 2, 0]],
    ['tệp ra', ({ out }) => ['ho-so-kiem-tra.xlsx', 'danh-sach-tep.json', 'result.json'].map((n) => existsSync(join(out, n))), [true, true, true]],
    ['result', ({ out }) => { const r = JSON.parse(readFileSync(join(out, 'result.json'), 'utf8')); return [r.summary.errors, r.sources.results.length, r.sources.folder]; }, [4, 2, 'ho-so-cong-ty']],
    ['trong file', ({ b }) => unzipEntry(b, 'xl/worksheets/sheet2.xml').includes('07/2026'), true],
    ['mẫu', ({ out }) => readFileSync(join(out, 'mau.csv'), 'utf8').split(/\r?\n/)[0].replace(/^﻿/, ''), TEMPLATE_COLUMNS.join(',')],
    ['không sửa đầu vào', ({ same, inside }) => [same, existsSync(join(F.folder, 'ket-qua'))], [true, false]],
  ] },
];
