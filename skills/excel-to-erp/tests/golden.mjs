// Golden cases. examples/input/so-cua-hang-2026.xlsx was written by Microsoft Excel (examples/make-sample.ps1), DỮ LIỆU MẪU.
// Worked by hand from the workbook:
//   9 sheets: 8 tables + "Ghi chú" (notes, no header row). 37 data rows: Hàng hóa 6, Khách hàng 4, Nhà cung cấp 3,
//   Bán hàng 7 (line 9 "Tổng cộng" is a subtotal row, not data), Nhập hàng 5, Thu chi 5, Tồn kho 5, Cài đặt 2 (hidden).
//   Errors: Hàng hóa SP005 twice (lines 8, 9); Bán hàng line 7 sells SP099, not in Hàng hóa.
//   Warnings: D7 "45.000" text; A6 "15/03/2026" text; NCC MST C4 "00000000" (8 digits); Thu chi[Đối tượng] holds KH and NCC
//   codes; subtotal row; hidden sheet.
//   Thành tiền = 60.000 + 22.500 + 768.000 + 180.000 + 135.000 + 100.000 + 64.000 = 1.329.500 = SUM row G9 (khớp).
//   Thu chi Số tiền = 82.500 + 768.000 + 780.000 + 1.200.000 + 950.000 = 3.780.500.
//   Apps: Bán hàng {Hàng hóa, Khách hàng, Bán hàng}; Kho và mua hàng {Nhà cung cấp, Nhập hàng, Tồn kho}; Kế toán {Thu chi}.
//   Cross-app: Nhập hàng, Tồn kho → Hàng hóa; Tồn kho[Xuất] SUMIFS Bán hàng; Thu chi → Khách hàng + Nhà cung cấp.
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFileSync, readdirSync, mkdtempSync, existsSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { inflateRawSync } from 'node:zlib';
import { buildModel, tablesFromWorkbook, tablesFromCsv, ROUTING_SCHEMA, KITS } from '../scripts/model.mjs';
import { run, sheets, questionsMd } from '../scripts/excel-to-erp.mjs';
import { readXlsx, isDateFormat, serialToIso, cellRef, colName } from '../scripts/_lib/xlsx-read.mjs';
import { zip } from '../scripts/_lib/zip.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const dir = join(root, 'examples', 'input');
const XLSX = join(dir, 'so-cua-hang-2026.xlsx');
export const fixtures = [XLSX];
const R = run(XLSX);
const cli = join(root, 'scripts', 'excel-to-erp.mjs');
const sha = (p) => createHash('sha256').update(readFileSync(p)).digest('hex');
const thrown = (f) => { try { f(); return 'không lỗi'; } catch (e) { return e.code; } };
const T = (name) => R.model.find((t) => t.name === name);
// in-memory sheets: s('x') text, n('5') number, f('5', 'A1*2') formula with cached value
const s = (v) => ({ t: 's', v, f: null }); const n = (v) => ({ t: 'n', v: String(v), f: null }); const f = (v, fx) => ({ t: 'n', v: String(v), f: fx });
const refd = (rows) => rows.map((r, i) => r.map((c, j) => (c ? { ...c, ref: `${colName(j + 1)}${i + 1}` } : null)));
const wb = (...sh) => buildModel(tablesFromWorkbook({ sheets: sh.map(([name, rows, hidden = false]) => ({ name, rows: refd(rows), hidden, merges: [] })) }));
const csv = (...files) => buildModel(tablesFromCsv(files.map(([name, text]) => ({ name, rows: text.trim().split('\n').map((l) => l.split(',')) }))));
const codes = (r) => r.findings.map((x) => [x.level, x.code, x.ref]);

/** Validates against excel-to-anything contracts/routing-plan.schema.json (@53faae58) plus its split rules. */
function validatePlan(p) {
  const out = [];
  const keys = (o, allowed) => Object.keys(o).filter((k) => !allowed.includes(k));
  if (p.schema !== ROUTING_SCHEMA) out.push('schema');
  if (keys(p, ['schema', 'note', 'apps']).length) out.push('extra top keys');
  const owner = new Map();
  for (const a of p.apps ?? []) {
    if (keys(a, ['name', 'kit', 'tables', 'forms', 'publishes', 'consumes']).length) out.push(`extra keys ${a.name}`);
    if (typeof a.name !== 'string' || !Array.isArray(a.tables)) out.push(`required ${a.name}`);
    if (a.kit && !KITS.includes(a.kit)) out.push(`kit ${a.kit}`);
    for (const t of a.tables) { if (owner.has(t)) out.push(`two owners ${t}`); owner.set(t, a.name); }
    for (const e of a.publishes ?? []) { if (!/^[a-z][a-z0-9-]*(\.[a-z][a-z0-9-]*)+$/.test(e.event) || !e.when || keys(e, ['event', 'when']).length) out.push(`publish ${e.event}`); }
    for (const c of a.consumes ?? []) {
      if (!c.event || !c.from || !c.does || keys(c, ['event', 'from', 'does']).length) out.push(`consume ${c.event}`);
      const from = p.apps.find((x) => x.name === c.from);
      if (!from || !(from.publishes ?? []).some((e) => e.event === c.event)) out.push(`consumes unpublished ${c.event}`);
    }
  }
  return out;
}

function tinyXlsx({ sheetXml, styles = '', shared = '', date1904 = false }) {
  const files = [
    { name: '[Content_Types].xml', data: '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>' },
    { name: 'xl/workbook.xml', data: `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">${date1904 ? '<workbookPr date1904="1"/>' : ''}<sheets><sheet name="S" sheetId="1" r:id="rId1"/></sheets></workbook>` },
    { name: 'xl/_rels/workbook.xml.rels', data: '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Target="/xl/worksheets/sheet1.xml"/></Relationships>' },
    { name: 'xl/worksheets/sheet1.xml', data: `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${sheetXml}</sheetData></worksheet>` },
  ];
  if (styles) files.push({ name: 'xl/styles.xml', data: styles });
  if (shared) files.push({ name: 'xl/sharedStrings.xml', data: shared });
  return zip(files.map((x) => ({ name: x.name, data: Buffer.from(x.data, 'utf8') })));
}

function unzipEntry(b, wanted) {
  let p = 0;
  while (b.readUInt32LE(p) === 0x04034b50) {
    const cs = b.readUInt32LE(p + 18); const nl = b.readUInt16LE(p + 26); const xl = b.readUInt16LE(p + 28);
    const name = b.toString('utf8', p + 30, p + 30 + nl); const st = p + 30 + nl + xl;
    if (name === wanted) return inflateRawSync(b.subarray(st, st + cs)).toString('utf8');
    p = st + cs;
  }
  return null;
}

export const cases = [
  { id: 'EE-01', title: 'File mẫu: 9 sheet, 8 bảng, 37 dòng, 6 liên kết, 4 cột công thức, 3 ứng dụng; 2 lỗi, 6 cảnh báo; 10 câu hỏi (6 cao)', critical: true, run: () => R.summary, checks: [
    ['bảng', (x) => [x.sheets, x.tables, x.not_tables, x.rows, x.references, x.computed_columns], [9, 8, 1, 37, 6, 4]],
    ['ứng dụng / câu hỏi', (x) => [x.apps, x.unrouted, x.questions, x.questions_high], [3, 1, 10, 6]],
    ['mức', (x) => [x.errors, x.warnings, x.infos, x.ready_for_e2a], [2, 6, 4, false]],
  ] },
  { id: 'EE-02', title: 'Từng bảng: đúng loại, ứng dụng, số dòng (dòng tiêu đề sau tiêu đề gộp, bỏ dòng cộng), khóa, chứng từ nhiều dòng, bảng tính ra', critical: true, run: () => R.model.map((t) => [t.name, t.role, t.app, t.rows, t.header_line, t.columns.filter((c) => c.key).map((c) => c.name).join(''), t.document_lines, t.derived]), checks: [
    ['bảng', (x) => x, [
      ['Hàng hóa', 'hang-hoa', 'Bán hàng', 6, 3, '', false, false], ['Khách hàng', 'khach-hang', 'Bán hàng', 4, 1, 'Mã KH', false, false],
      ['Nhà cung cấp', 'nha-cung-cap', 'Kho và mua hàng', 3, 1, 'Mã NCC', false, false], ['Bán hàng', 'ban-hang', 'Bán hàng', 7, 1, '', true, false],
      ['Nhập hàng', 'mua-hang', 'Kho và mua hàng', 5, 1, '', true, false], ['Thu chi', 'thu-chi', 'Kế toán', 5, 1, 'Số phiếu', false, false],
      ['Tồn kho', 'ton-kho', 'Kho và mua hàng', 5, 1, 'Mã hàng', false, true], ['Cài đặt', 'cai-dat', null, 2, 1, '', false, false]]],
    ['cột nửa chữ nửa số là chữ', () => T('Cài đặt').columns.map((c) => c.kind), ['chu', 'chu']],
  ] },
  { id: 'EE-03', title: 'Vấn đề: mã trùng, mã không có trong danh mục (lỗi); số / ngày lưu dạng chữ, MST sai dạng, cột trỏ nhiều bảng, dòng cộng, sheet ẩn', critical: true, run: () => codes(R), checks: [
    ['vấn đề', (x) => x, [
      ['error', 'DUP_KEY', 'Hàng hóa[Mã hàng]'], ['error', 'REF_ORPHAN', 'Bán hàng[Mã hàng]'],
      ['warning', 'DATE_AS_TEXT', 'Bán hàng!A6'], ['warning', 'HIDDEN_SHEET', 'Cài đặt'], ['warning', 'MST_FORMAT', 'Nhà cung cấp!C4'], ['warning', 'NUMBER_AS_TEXT', 'Hàng hóa!D7'], ['warning', 'POLY_REF', 'Thu chi[Đối tượng]'], ['warning', 'SUBTOTAL_ROW', 'Bán hàng!9'],
      ['info', 'DERIVED_TABLE', 'Tồn kho'], ['info', 'DOC_LINES', 'Bán hàng[Số HĐ]'], ['info', 'DOC_LINES', 'Nhập hàng[Số phiếu]'], ['info', 'NOT_TABLE', 'Ghi chú']]],
    ['chi tiết', (x) => [R.findings[0].message.includes('SP005 (dòng 8, 9)'), R.findings[1].message.includes('SP099') && R.findings[1].message.includes('dòng 7')], [true, true]],
  ] },
  { id: 'EE-04', title: 'Liên kết: tìm theo giá trị (không theo tên cột); cột Đối tượng trỏ hai bảng; mã lạ là mồ côi', critical: true, run: () => R.references.map((r) => [r.from, r.column, r.to.join('+'), r.poly, r.orphans.join(',')]), checks: [
    ['liên kết', (x) => x, [['Bán hàng', 'Mã KH', 'Khách hàng', false, ''], ['Bán hàng', 'Mã hàng', 'Hàng hóa', false, 'SP099'], ['Nhập hàng', 'Mã NCC', 'Nhà cung cấp', false, ''], ['Nhập hàng', 'Mã hàng', 'Hàng hóa', false, ''], ['Thu chi', 'Đối tượng', 'Khách hàng+Nhà cung cấp', true, ''], ['Tồn kho', 'Mã hàng', 'Hàng hóa', false, '']]],
  ] },
  { id: 'EE-05', title: 'Cột công thức đọc theo tên cột (kể cả SUMIFS sang sheet khác); giá trị lưu sẵn không tính lại', critical: true, run: () => R.model.flatMap((t) => t.columns.filter((c) => c.computed).map((c) => `${t.name}[${c.name}] = ${c.rule}`)), checks: [
    ['công thức', (x) => x, ['Bán hàng[Thành tiền] = [Số lượng]*[Đơn giá]', 'Tồn kho[Nhập] = SUMIFS(Nhập hàng[Số lượng],Nhập hàng[Mã hàng],[Mã hàng])', 'Tồn kho[Xuất] = SUMIFS(Bán hàng[Số lượng],Bán hàng[Mã hàng],[Mã hàng])', 'Tồn kho[Tồn cuối] = [Tồn đầu]+[Nhập]-[Xuất]']],
  ] },
  { id: 'EE-06', title: 'routing-plan.json đúng schema excel_to_anything_routing_plan@1: mỗi bảng một chủ, chỉ nhận sự kiện có người phát', critical: true, run: () => R.routing_plan, checks: [
    ['hợp lệ', (p) => validatePlan(p), []],
    ['ứng dụng', (p) => p.apps.map((a) => [a.name, a.kit, a.tables.join(', ')]), [['Bán hàng', 'opensilk-erp-kit', 'Hàng hóa, Khách hàng, Bán hàng'], ['Kho và mua hàng', 'opensilk-erp-kit', 'Nhà cung cấp, Nhập hàng, Tồn kho'], ['Kế toán', 'opensilk-accounting-kit', 'Thu chi']]],
    ['sự kiện', (p) => p.apps.map((a) => [(a.publishes ?? []).map((e) => e.event).join(' '), (a.consumes ?? []).map((c) => `${c.event}<${c.from}`).join(' ')]), [
      ['catalog.item.changed partner.customer.changed sales.invoice.issued', ''], ['partner.supplier.changed', 'catalog.item.changed<Bán hàng sales.invoice.issued<Bán hàng'], ['', 'partner.customer.changed<Bán hàng partner.supplier.changed<Kho và mua hàng']]],
    ['chưa xếp ghi trong note', (p) => p.note.includes('Chưa xếp: Cài đặt') && p.note.startsWith('DỰ THẢO'), true],
  ] },
  { id: 'EE-07', title: 'Câu hỏi: giá vốn, thuế, số dư đầu, phân quyền để người dùng trả lời; skill không chọn phương pháp, không điền thuế suất / tài khoản', critical: true, run: () => R.questions, checks: [
    ['thứ tự', (q) => q.map((x) => `${x.id}:${x.level}:${x.about}`), ['Q1:cao:Hàng hóa[Mã hàng]', 'Q2:cao:Bán hàng[Mã hàng]', 'Q3:cao:Thu chi[Đối tượng]', 'Q4:cao:giá vốn', 'Q5:cao:thuế GTGT', 'Q6:cao:Tồn kho', 'Q7:vua:Bán hàng', 'Q8:vua:Nhập hàng', 'Q9:vua:Cài đặt', 'Q10:vua:phân quyền']],
    ['không tự quyết', (q) => [q[3].text.includes('Skill không chọn'), q[4].text.includes('Skill không điền thuế suất'), q.some((x) => /\d+\s*%/.test(x.text)), q[5].text.includes('Tồn đầu')], [true, true, false, true]],
    ['có cột tài khoản thì hỏi', () => wb(['Sổ', [[s('Ngày'), s('TK Nợ'), s('Số tiền')], [s('01/03/2026'), s('X1'), n(5)]]]).questions.some((x) => x.about === 'tài khoản'), true],
  ] },
  { id: 'EE-08', title: 'Tổng để đối chiếu khi chuyển dữ liệu (số chính xác); dòng cộng lệch thì báo LỆCH; sai số dấu phẩy động của Excel (0.30000000000000004) vẫn là khớp', critical: true, run: () => ({
    totals: R.model.flatMap((t) => t.totals.map((x) => [t.name, x.column, x.rows, x.sum])),
    bad: wb(['Bán', [[s('Số HĐ'), s('Thành tiền')], [s('H1'), n('0.1')], [s('H2'), n('0.2')], [s('Tổng cộng'), f('0.4', 'SUM(B2:B3)')]]]),
    good: wb(['Bán', [[s('Số HĐ'), s('Thành tiền')], [s('H1'), n('0.1')], [s('H2'), n('0.2')], [s('Cộng'), f('0.30000000000000004', 'SUM(B2:B3)')]]]),
  }), checks: [
    ['tổng', ({ totals }) => totals, [['Bán hàng', 'Thành tiền', 7, '1329500'], ['Thu chi', 'Số tiền', 5, '3780500']]],
    ['dòng cộng mẫu khớp', () => R.findings.find((x) => x.code === 'SUBTOTAL_ROW').message.includes('khớp tổng Thành tiền 1329500'), true],
    ['lệch / khớp', ({ bad, good }) => [bad.model[0].totals[0].sum, bad.findings.find((x) => x.code === 'SUBTOTAL_ROW').message.includes('LỆCH'), good.findings.find((x) => x.code === 'SUBTOTAL_ROW').message.includes('khớp')], ['0.3', true, true]],
  ] },
  { id: 'EE-09', title: 'Bộ đọc .xlsx: kiểu ngày theo định dạng ô, mốc 1900 / 1904, chuỗi dùng chung có định dạng, chuỗi trong ô, đúng sai, số giữ nguyên chữ Excel ghi', critical: true, run: () => {
    const styles = '<styleSheet><numFmts><numFmt numFmtId="164" formatCode="dd/mm/yyyy"/><numFmt numFmtId="165" formatCode="#,##0 &quot;d&quot;"/></numFmts><cellXfs><xf numFmtId="0"/><xf numFmtId="164"/><xf numFmtId="165"/><xf numFmtId="14"/></cellXfs></styleSheet>';
    const shared = '<sst><si><t>Mã</t></si><si><r><t>Tên </t></r><r><t>hàng</t></r><rPh><t>x</t></rPh></si></sst>';
    const sheetXml = '<row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="C1" t="inlineStr"><is><t>Ghi chú</t></is></c></row>'
      + '<row r="2"><c r="A2" s="1"><v>46083</v></c><c r="B2" s="2"><v>46083</v></c><c r="C2" t="b"><v>1</v></c><c r="D2"><v>0.30000000000000004</v></c><c r="E2" s="3"><v>60</v></c><c r="F2" s="3"><v>61.5</v></c><c r="AB2" t="e"><f>1/0</f><v>#DIV/0!</v></c></row>';
    const a = readXlsx(tinyXlsx({ sheetXml, styles, shared }));
    const b = readXlsx(tinyXlsx({ sheetXml: '<row r="1"><c r="A1" s="1"><v>0</v></c></row>', styles, date1904: true }));
    return { a, b };
  }, checks: [
    ['ô', ({ a }) => a.sheets[0].rows.map((r) => r.filter(Boolean).map((c) => `${c.ref}:${c.t}:${c.v}${c.f ? `{${c.f}}` : ''}`)), [['A1:s:Mã', 'B1:s:Tên hàng', 'C1:s:Ghi chú'], ['A2:d:2026-03-02', 'B2:n:46083', 'C2:b:TRUE', 'D2:n:0.30000000000000004', 'E2:d:1900-03-01', 'F2:d:1900-03-01T12:00', 'AB2:e:#DIV/0!{1/0}']]],
    ['1904', ({ b }) => [b.date1904, b.sheets[0].rows[0][0].v], [true, '1904-01-01']],
    ['định dạng', () => ['dd/mm/yyyy', '#,##0', '"d"0', '[Red]0.00', 'h:mm', 'mmm-yy', 'mm:ss'].map((c) => isDateFormat(164, c)), [true, false, false, false, true, true, false]],
    ['ô / cột', () => [cellRef('AB12'), colName(28), colName(1), serialToIso(1), cellRef('1A')], [{ row: 12, col: 28 }, 'AB', 'A', '1900-01-01', null]],
    ['không phải xlsx', () => [thrown(() => readXlsx(Buffer.from('xin chao'))), thrown(() => readXlsx(zip([{ name: 'word/document.xml', data: Buffer.from('<w/>') }])))], ['NOT_XLSX', 'NOT_XLSX']],
  ] },
  { id: 'EE-10', title: 'Thư mục CSV: mỗi file một bảng; số / ngày đọc từ chữ, không báo "số lưu dạng chữ"; liên kết và mồ côi vẫn tìm', critical: true, run: () => csv(['hang-hoa', 'Mã hàng,Tên hàng,Giá bán\nA1,Áo,100.000\nA2,Quần,200.000'], ['ban-hang', 'Ngày,Số HĐ,Mã hàng,Số lượng,Thành tiền\n01/03/2026,H1,A1,2,200.000\n02/03/2026,H2,A3,1,150.000']), checks: [
    ['kiểu', (r) => r.model.map((t) => t.columns.map((c) => c.kind).join(' ')), ['ma chu tien', 'ngay ma ma so-luong tien']],
    ['vấn đề', (r) => codes(r).map((c) => c[1]), ['REF_ORPHAN']],
    ['tổng', (r) => r.model[1].totals[0].sum, '350000'],
  ] },
  { id: 'EE-11', title: 'Sheet lạ: hai vùng dữ liệu, cột công thức có ô gõ tay, sheet trống, không có bảng nào → dừng; macro / liên kết ngoài → báo không hỗ trợ', critical: true, run: () => ({
    r: wb(['Bán', [[s('Số HĐ'), s('SL'), s('Đơn giá'), s('Thành tiền')], [s('H1'), n(2), n(5), f(10, 'B2*C2')], [s('H2'), n(1), n(5), f(5, 'B3*C3')], [s('H3'), n(1), n(5), n(7)], [], [], [s('Bảng phụ'), s('x')], [s('a'), s('b')]]], ['Trống', []]),
    none: thrown(() => wb(['Ghi chú', [[s('chỉ một ô')]]])),
    feat: buildModel(tablesFromWorkbook({ sheets: [{ name: 'A', rows: refd([[s('Mã'), s('Tên')], [s('1'), s('x')]]), merges: [] }] }), { features: { macros: true, external_links: 2, pivot_tables: 1, queries: true } }),
  }), checks: [
    ['vấn đề', ({ r }) => codes(r), [['warning', 'FORMULA_OVERWRITTEN', 'Bán!D4'], ['warning', 'MULTI_REGION', 'Bán'], ['info', 'NOT_TABLE', 'Trống']]],
    ['vùng đầu', ({ r }) => [r.model[0].rows, r.model[0].regions, r.model[0].columns[3].rule], [3, 2, '[SL]*[Đơn giá]']],
    ['không bảng', ({ none }) => none, 'NO_TABLE'],
    ['không hỗ trợ', ({ feat }) => feat.findings.filter((x) => x.code === 'UNSUPPORTED').map((x) => x.ref), ['external-links', 'macro', 'queries', 'pivot']],
  ] },
  { id: 'EE-12', title: 'Excel ra: 6 sheet; cau-hoi.md có đủ câu hỏi, ô trả lời để trống, lệnh bước sau', critical: true, run: () => ({ sh: sheets(R), md: questionsMd(R) }), checks: [
    ['sheet', ({ sh }) => sh.map((x) => `${x.name}:${x.rows.length}`), ['Tong hop:10', 'Bang:8', 'Cot:39', 'Ung dung:3', 'Van de:12', 'Cau hoi:10']],
    ['ô trả lời', ({ sh }) => sh[5].rows.every((r) => r['Trả lời'] === '' && r['Người trả lời'] === ''), true],
    ['md', ({ md }) => [R.questions.every((q) => md.includes(`**${q.id}**`)), md.includes('--routing routing-plan.json'), (md.match(/Trả lời: …/g) ?? []).length], [true, true, 10]],
  ] },
  { id: 'EE-13', title: 'CLI: chạy exit 0, ghi 4 tệp, routing-plan.json bằng kết quả; .xls / thiếu file / --out trong thư mục CSV → exit 2; không sửa file Excel', critical: true, run: () => {
    const before = sha(XLSX);
    const out = mkdtempSync(join(tmpdir(), 'ee-'));
    const ok = spawnSync(process.execPath, [cli, XLSX, '--out', out], { encoding: 'utf8' });
    const xls = join(out, 'cu.xls'); writeFileSync(xls, 'x');
    const old = spawnSync(process.execPath, [cli, xls], { encoding: 'utf8' });
    const missing = spawnSync(process.execPath, [cli, join(out, 'khong-co.xlsx')], { encoding: 'utf8' });
    const cdir = join(out, 'csv'); mkdirSync(cdir); writeFileSync(join(cdir, 'a.csv'), 'Mã,Tên\n1,x\n');
    const inside = spawnSync(process.execPath, [cli, cdir, '--out', join(cdir, 'kq')], { encoding: 'utf8' });
    return { ok, old, missing, inside, out, same: sha(XLSX) === before, b: readFileSync(join(out, 'excel-sang-ung-dung.xlsx')) };
  }, checks: [
    ['exit', ({ ok, old, missing, inside }) => [ok.status, old.status, missing.status, inside.status], [0, 2, 2, 2]],
    ['tệp', ({ out }) => ['excel-sang-ung-dung.xlsx', 'routing-plan.json', 'cau-hoi.md', 'result.json'].map((x) => existsSync(join(out, x))), [true, true, true, true]],
    ['plan = result', ({ out }) => JSON.stringify(JSON.parse(readFileSync(join(out, 'routing-plan.json'), 'utf8'))) === JSON.stringify(R.routing_plan), true],
    ['nguồn', ({ out }) => { const r = JSON.parse(readFileSync(join(out, 'result.json'), 'utf8')); return [r.source.name, r.source.sha256 === sha(XLSX)]; }, ['so-cua-hang-2026.xlsx', true]],
    ['trong file', ({ b }) => unzipEntry(b, 'xl/worksheets/sheet5.xml').includes('REF_ORPHAN'), true],
    ['không sửa', ({ same }) => same, true],
  ] },
];
