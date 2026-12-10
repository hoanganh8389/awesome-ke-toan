// Golden cases. Sample grocery chain, 3 branches, every name "(DỮ LIỆU MẪU)", tax codes THUE-A are sample codes (no rate).
// examples/input is placed so each row raises one finding, worked by hand:
//   19 errors: CN03 no price list · SP002 duplicate code · SP006 no unit · barcode 8930000000019 on SP001 + SP005 ·
//     SP008 active with no price · SP009 conversion for unknown item · SP003 "lốc" ratio 0 · BG-CTY SP003 "két" unit unknown ·
//     BG-CTY SP099 unknown item · BG-Q3 SP003 chai two prices · K02 SP002 −5 · K09 unknown warehouse · SP010 unknown item ·
//     payment THE no account · payment TM twice · reason C02 no account · X01 type "Chuyển" · C01 twice · prefix PT twice
//   10 warnings: SP004 barcode check digit · SP004 no tax code · SP004 price 0 · BG-CTY SP001 thùng 390.000 > 48 × 8.000 ·
//     SP005 52.000 < cost 55.000 · BG-KM SP001 7.000 < cost 7.500 (360.000 / 48) · BG-Q3 missing SP004 ·
//     K02 SP003 no cost · QR without bank account · no numbering for Kiểm kê
//   3 info: SP007 inactive with price · BG-KM not assigned · BG-CTY SP011 in current list, not in new one
// Opening stock: K01 = 10 thùng × 360.000 + 200 × 3.500 + 120 × 3.200 + 20 × 55.000 = 5.784.000; K02 = 96 × 7.500 = 720.000.
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFileSync, writeFileSync, mkdtempSync, mkdirSync, existsSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { inflateRawSync } from 'node:zlib';
import { checkSetup, AREAS } from '../scripts/setup.mjs';
import { run, sheets } from '../scripts/retail-setup.mjs';
import { xlsx } from '../scripts/_lib/xlsx.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const dir = join(root, 'examples', 'input');
export const fixtures = [...AREAS.map((a) => join(dir, a.file)), join(dir, 'hien-tai', 'bang-gia.csv')];
const read = (f) => readFileSync(join(dir, f), 'utf8');
const full = (opts = {}) => checkSetup({ ...Object.fromEntries(AREAS.map((a) => [a.id, read(a.file)])), current: { 'bang-gia': read('hien-tai/bang-gia.csv') } }, opts);
const sha = (p) => createHash('sha256').update(readFileSync(p)).digest('hex');
const thrown = (f) => { try { f(); return 'không lỗi'; } catch (e) { return e.code; } };
const cli = join(root, 'scripts', 'retail-setup.mjs');
const lvl = (r, l) => r.findings.filter((f) => f.level === l).map((f) => [f.code, f.key]);

// A clean setup: no error, no warning.
export const CLEAN = {
  'cua-hang': 'Mã chi nhánh,Tên chi nhánh,Mã kho,Tên kho,Bảng giá\nCN01,Cửa hàng Mẫu 1,K01,Kho 1,BG-CTY\nCN02,Cửa hàng Mẫu 2,K02,Kho 2,BG-Q3\n',
  'hang-hoa': 'Mã hàng,Tên hàng,ĐVT,Mã vạch,Nhóm hàng,Mã thuế bán ra,Đang bán\nSP001,Sữa Mẫu,hộp,8930000000019,SUA,THUE-A,Có\nSP002,Mì Mẫu,gói,8930000000026,MI,THUE-A,Có\nSP003,Nước Mẫu,chai,8930000000033,NUOC,THUE-A,Có\n',
  'don-vi': 'Mã hàng,ĐVT,Tỷ lệ\nSP001,thùng,48\n',
  'bang-gia': 'Mã bảng giá,Mã hàng,ĐVT,Giá bán\nBG-CTY,SP001,hộp,8.000\nBG-CTY,SP001,thùng,380.000\nBG-CTY,SP002,gói,4.500\nBG-CTY,SP003,chai,5.000\nBG-Q3,SP001,hộp,8.500\nBG-Q3,SP002,gói,4.500\nBG-Q3,SP003,chai,5.500\n',
  'ton-dau': 'Mã kho,Mã hàng,ĐVT,Số lượng,Đơn giá vốn\nK01,SP001,thùng,10,360.000\nK01,SP002,gói,200,3.500\nK02,SP003,chai,48,3.200\n',
  'thanh-toan': 'Mã,Tên hình thức,Tài khoản,Tài khoản ngân hàng,Ghi nợ\nTM,Tiền mặt,1111,,Không\nCK,Chuyển khoản,1121,NH-MAU-01,Không\nNO,Ghi nợ khách,131,,Có\n',
  'thu-chi': 'Mã,Tên,Loại,Tài khoản đối ứng\nT01,Thu khác,Thu,7111\nC01,Chi tiền điện,Chi,6427\n',
  'so-chung-tu': 'Loại chứng từ,Tiền tố,Số chữ số,Số bắt đầu\nĐơn bán hàng,BL,6,1\nTrả hàng,TH,6,1\nPhiếu thu,PT,6,1\nPhiếu chi,PC,6,1\nPhiếu nhập kho,PN,6,1\nChuyển kho,CK,6,1\nKiểm kê,KK,6,1\n',
};
const writeDir = (files) => { const d = mkdtempSync(join(tmpdir(), 'rp-in-')); for (const a of AREAS) if (files[a.id]) writeFileSync(join(d, a.file), files[a.id]); return d; };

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
  { id: 'RP-01', title: 'Bộ mẫu: 19 lỗi, 10 cảnh báo, 3 thông tin; chưa đủ điều kiện nên KHÔNG có bản dự thảo', critical: true, run: () => full(), checks: [
    ['đếm', (r) => [r.summary.errors, r.summary.warnings, r.summary.infos], [19, 10, 3]],
    ['tình trạng', (r) => [r.status, r.draft], ['chua-du-dieu-kien', null]],
    ['danh mục kiểm tra', (r) => r.checklist.map((c) => [c.id, c.status, c.errors]), [['cua-hang', 'co-loi', 1], ['hang-hoa', 'co-loi', 3], ['don-vi', 'co-loi', 2], ['bang-gia', 'co-loi', 4], ['ton-dau', 'co-loi', 3], ['thanh-toan', 'co-loi', 2], ['thu-chi', 'co-loi', 3], ['so-chung-tu', 'co-loi', 1]]],
  ] },
  { id: 'RP-02', title: 'Lỗi chặn: đúng mã, đúng đối tượng', critical: true, run: () => lvl(full(), 'error'), checks: [
    ['lỗi', (r) => r, [
      ['BRANCH_NO_PRICE_LIST', 'CN03'], ['BARCODE_DUP', '8930000000019'], ['ITEM_DUP', 'SP002'], ['ITEM_NO_UNIT', 'SP006'],
      ['UNIT_BAD_RATIO', 'SP003/lốc'], ['UNIT_UNKNOWN_ITEM', 'SP009/thùng'],
      ['ITEM_NO_PRICE', 'SP008'], ['PRICE_DUP', 'BG-Q3/SP003/chai'], ['PRICE_UNKNOWN_ITEM', 'BG-CTY/SP099'], ['PRICE_UNKNOWN_UNIT', 'BG-CTY/SP003/két'],
      ['STOCK_NEGATIVE', 'K02/SP002'], ['STOCK_UNKNOWN_ITEM', 'K02/SP010'], ['STOCK_UNKNOWN_WH', 'K09/SP001'],
      ['PAY_DUP', 'TM'], ['PAY_NO_ACCOUNT', 'THE'], ['REASON_BAD_TYPE', 'X01'], ['REASON_DUP', 'C01'], ['REASON_NO_ACCOUNT', 'C02'], ['SEQ_DUP_PREFIX', 'PT'],
    ]],
  ] },
  { id: 'RP-03', title: 'Cảnh báo bán lẻ: mã vạch sai số kiểm tra, giá 0, thùng đắt hơn lẻ, bán dưới vốn (quy đổi đơn vị), bảng giá chi nhánh thiếu hàng', critical: true, run: () => lvl(full(), 'warning'), checks: [
    ['cảnh báo', (r) => r, [
      ['BARCODE_CHECK', 'SP004'], ['ITEM_NO_TAX_CODE', 'SP004'],
      ['LIST_MISSING_ITEMS', 'BG-Q3'], ['PACK_ABOVE_LOOSE', 'BG-CTY/SP001/thùng'], ['PRICE_BELOW_COST', 'BG-CTY/SP005/chai'], ['PRICE_BELOW_COST', 'BG-KM/SP001/hộp'], ['PRICE_ZERO', 'BG-CTY/SP004/gói'],
      ['STOCK_NO_COST', 'K02/SP003'], ['PAY_BANK_NO_BANK_ACCOUNT', 'QR'], ['SEQ_MISSING', 'kiem-ke'],
    ]],
  ] },
  { id: 'RP-04', title: 'So với bảng giá đang dùng: đổi giá có %; giá không còn trong bản mới giữ nguyên, không đề xuất xóa', critical: true, run: () => full(), checks: [
    ['đổi giá', (r) => r.price_changes.filter((c) => c.kind === 'doi-gia').map((c) => [c.list, c.sku, c.old, c.new, c.diff, c.pct_vi]), [['BG-CTY', 'SP001', '7500', '8000', '500', '6,67']]],
    ['không có trong bản mới', (r) => [r.price_changes.filter((c) => c.kind === 'khong-co-trong-ban-moi').map((c) => c.sku), lvl(r, 'info').map((x) => x[0])], [['SP011'], ['PRICE_INACTIVE', 'PRICE_LIST_UNASSIGNED', 'PRICE_NOT_IN_NEW']]],
    ['giá mới', (r) => r.summary.new_prices, 8],
  ] },
  { id: 'RP-05', title: 'Tồn đầu: quy đổi thùng → hộp, giá trị theo kho bằng số thập phân chính xác, dòng lỗi không cộng', critical: true, run: () => full(), checks: [
    ['theo kho', (r) => r.stock_by_warehouse.map((w) => [w.wh, w.value, w.lines_without_cost]), [['K01', '5784000', 0], ['K02', '720000', 1]]],
    ['quy đổi', (r) => r.stock.filter((s) => s.sku === 'SP001' && s.wh === 'K01').map((s) => [s.qty, s.unit, s.baseQty, s.baseUnit]), [['10', 'thùng', '480', 'hộp']]],
    ['tổng', (r) => r.summary.stock_value, '6504000'],
  ] },
  { id: 'RP-06', title: 'Số dư tài khoản kho: khớp không báo; lệch là lỗi; còn dòng chưa có giá vốn thì chỉ cảnh báo chưa so được', critical: true, run: () => ({
    eq: checkSetup(CLEAN, { stockLedgerBalance: '4.453.600' }), ne: checkSetup(CLEAN, { stockLedgerBalance: '4.500.000' }), inc: full({ stockLedgerBalance: '6.504.000' }),
  }), checks: [
    ['khớp', ({ eq }) => eq.findings.length, 0],
    ['lệch', ({ ne }) => ne.findings.map((f) => [f.code, f.level]), [['STOCK_VS_LEDGER', 'error']]],
    ['chưa đủ giá vốn', ({ inc }) => inc.findings.filter((f) => f.key === 'so-du-kho').map((f) => [f.code, f.level]), [['STOCK_VS_LEDGER_INCOMPLETE', 'warning']]],
  ] },
  { id: 'RP-07', title: 'Bộ sạch: bản dự thảo đúng dạng đầu vào core.catalog.import của open-ketoan, tiền là chuỗi thập phân', critical: true, run: () => checkSetup(CLEAN, { companyList: 'BG-CTY' }), checks: [
    ['tình trạng', (r) => [r.status, r.summary.errors, r.summary.warnings, r.approval.required, r.approval.approved_by], ['du-thao-cho-duyet', 0, 0, true, null]],
    ['khóa', (r) => Object.keys(r.draft['catalog-import'].body), ['products', 'priceLists', 'branches', 'prices']],
    ['mặt hàng có đơn vị quy đổi', (r) => r.draft['catalog-import'].body.products[0], { sku: 'SP001', name: 'Sữa Mẫu', unit: 'hộp', barcode: '8930000000019', groupCode: 'SUA', taxOutCode: 'THUE-A', isActive: true, units: [{ unit: 'hộp', ratio: '1', isDefault: true }, { unit: 'thùng', ratio: '48' }] }],
    ['giá', (r) => r.draft['catalog-import'].body.prices.slice(0, 2), [{ sku: 'SP001', priceListCode: 'BG-CTY', unit: 'hộp', price: '8000', isDefaultUnit: true }, { sku: 'SP001', priceListCode: 'BG-CTY', unit: 'thùng', price: '380000' }]],
    ['bảng giá chung', (r) => r.draft['catalog-import'].body.priceLists, [{ code: 'BG-CTY', name: 'BG-CTY', isCompany: true }, { code: 'BG-Q3', name: 'BG-Q3' }]],
    ['hình thức thanh toán', (r) => r.draft['payment-methods'].body.map((p) => [p.code, p.accountCode, p.bankAccountCode, p.isReceivable]), [['TM', '1111', null, false], ['CK', '1121', 'NH-MAU-01', false], ['NO', '131', null, true]]],
    ['không có số thực trong dự thảo', (r) => /"(price|ratio|quantity|unitCost|value)": \d/.test(JSON.stringify(r.draft)), false],
  ] },
  { id: 'RP-08', title: 'Thiếu file bắt buộc / thiếu cột: dừng rõ; file tùy chọn không có thì ghi "chưa thiết lập", không báo lỗi', critical: true, run: () => {
    const { 'ton-dau': _t, 'thu-chi': _r, 'so-chung-tu': _s, 'don-vi': _d, ...min } = CLEAN;
    return { codes: [thrown(() => checkSetup({ 'hang-hoa': CLEAN['hang-hoa'] })), thrown(() => checkSetup({ ...CLEAN, 'bang-gia': 'Mã hàng,Giá\nSP001,1\n' }))], min: checkSetup({ ...min, 'bang-gia': 'Mã bảng giá,Mã hàng,ĐVT,Giá bán\nBG-CTY,SP001,hộp,8.000\nBG-CTY,SP002,gói,4.500\nBG-CTY,SP003,chai,5.000\nBG-Q3,SP001,hộp,8.500\nBG-Q3,SP002,gói,4.500\nBG-Q3,SP003,chai,5.500\n' }) };
  }, checks: [
    ['mã', (r) => r.codes, ['MISSING_FILE', 'MISSING_COLUMN']],
    ['tối thiểu', (r) => [r.min.summary.errors, r.min.checklist.filter((c) => c.status === 'chua-thiet-lap').map((c) => c.id), r.min.status], [0, ['don-vi', 'ton-dau', 'thu-chi', 'so-chung-tu'], 'du-thao-cho-duyet']],
  ] },
  { id: 'RP-09', title: 'CLI: có lỗi thì không ghi dự thảo và XÓA bản dự thảo cũ trong thư mục kết quả; bộ sạch ghi dự thảo kèm sha256; --out trùng đầu vào bị từ chối', critical: true, run: () => {
    const out = mkdtempSync(join(tmpdir(), 'rp-out-'));
    const clean = spawnSync(process.execPath, [cli, writeDir(CLEAN), '--out', out], { encoding: 'utf8' });
    const afterClean = existsSync(join(out, 'ban-du-thao')) ? readdirSync(join(out, 'ban-du-thao')).sort() : [];
    const readme = JSON.parse(readFileSync(join(out, 'ban-du-thao', 'README.json'), 'utf8'));
    const shaOk = readme.approval.files.every((f) => sha(join(out, f.file)) === f.sha256);
    writeFileSync(join(out, 'ban-du-thao', 'ghi-chu-cua-toi.txt'), 'giữ lại');
    const bad = spawnSync(process.execPath, [cli, dir, '--out', out], { encoding: 'utf8' });
    const afterBad = readdirSync(join(out, 'ban-du-thao')).sort();
    const same = spawnSync(process.execPath, [cli, dir, '--out', dir], { encoding: 'utf8' });
    return { codes: [clean.status, bad.status, same.status], afterClean, shaOk, afterBad, msg: /Đã xóa bản dự thảo cũ/.test(bad.stdout) };
  }, checks: [
    ['exit', (r) => r.codes, [0, 0, 2]],
    ['dự thảo', (r) => r.afterClean, ['README.json', 'catalog-import.json', 'chi-nhanh-kho.json', 'ly-do-thu-chi.json', 'payment-methods.json', 'so-chung-tu.json', 'ton-dau.json']],
    ['sha256', (r) => r.shaOk, true],
    ['chạy lại có lỗi: chỉ còn file của người dùng', (r) => [r.afterBad, r.msg], [['ghi-chu-cua-toi.txt'], true]],
  ] },
  { id: 'RP-10', title: 'Đánh số chứng từ: tiền tố trùng là lỗi; loại bị từ chối không bị báo "chưa đặt" lần nữa; thiếu loại bán lẻ là cảnh báo', critical: false, run: () => checkSetup({ ...CLEAN, 'so-chung-tu': 'Loại chứng từ,Tiền tố,Số chữ số,Số bắt đầu\nĐơn bán hàng,BL,6,1\nTrả hàng,BL,6,1\nPhiếu thu,PT,0,1\n' }), checks: [
    ['mã', (r) => r.findings.filter((f) => f.area === 'so-chung-tu').map((f) => [f.code, f.key]), [['SEQ_BAD', 'Phiếu thu'], ['SEQ_DUP_PREFIX', 'BL'], ['SEQ_MISSING', 'chi'], ['SEQ_MISSING', 'chuyen-kho'], ['SEQ_MISSING', 'kiem-ke'], ['SEQ_MISSING', 'nhap']]],
  ] },
  { id: 'RP-11', title: 'Mã thuế là của người dùng: thiếu thì nhắc kế toán chọn, skill không đề xuất thuế suất; không có điều luật / thuế suất / ngưỡng trong skill', critical: true, run: () => {
    const files = ['SKILL.md', 'README.vi.md', 'PROMPT.md', 'references/method.md', 'scripts/setup.mjs', 'scripts/retail-setup.mjs'];
    const bad = /\b(Điều|Khoản)\s+\d+|(Nghị định|Thông tư|Luật|Quyết định)\s+(số\s+)?\d+|\b(NĐ|TT|QĐ)[- ]?\d+\/\d{4}|\b\d{1,2}\s?%\s*(VAT|GTGT|thuế)|thuế suất\s+\d/i;
    const r = full();
    return { law: files.map((f) => [f, bad.exec(readFileSync(join(root, f), 'utf8'))?.[0] ?? null]).filter(([, m]) => m), tax: r.findings.find((f) => f.code === 'ITEM_NO_TAX_CODE').action, noAction: r.findings.filter((f) => !f.action).length };
  }, checks: [
    ['không có luật / thuế suất', (r) => r.law, []],
    ['nhắc chọn mã thuế', (r) => /không đề xuất thuế suất/.test(r.tax), true],
    ['mọi mục có việc cần làm', (r) => r.noAction, 0],
  ] },
  { id: 'RP-12', title: 'File Excel: 6 sheet; sheet Duyet có cột Người duyệt / Ngày duyệt; Can sua có cột Người sửa', critical: false, run: () => { const r = run(dir, { current: join(dir, 'hien-tai') }); const sh = sheets(r); return { r, sh, b: xlsx(sh), clean: sheets(checkSetup(CLEAN)) }; }, checks: [
    ['sheet', ({ sh }) => sh.map((s) => s.name), ['Tong hop', 'Danh muc kiem tra', 'Can sua', 'Ton dau', 'Thay doi gia', 'Duyet']],
    ['dòng', ({ sh }) => [sh[1].rows.length, sh[2].rows.length, sh[3].rows.length, sh[4].rows.length, sh[2].columns.includes('Người sửa')], [8, 32, 8, 10, true]],
    ['duyệt khi sạch', ({ clean }) => [clean[5].rows.length, clean[5].columns.includes('Người duyệt'), clean[5].rows[0]['Số dòng']], [6, true, 14]],
    ['trong file', ({ b }) => unzipEntry(b, 'xl/worksheets/sheet3.xml').includes('8930000000019'), true],
    ['nguồn có sha256', ({ r }) => r.sources.length, 9],
  ] },
  { id: 'RP-14', title: 'Bán dưới vốn theo đơn vị quy đổi: thùng 350.000 < 48 hộp × vốn 7.500 = 360.000', critical: true, run: () => checkSetup({ ...CLEAN, 'bang-gia': CLEAN['bang-gia'].replace('BG-CTY,SP001,thùng,380.000', 'BG-CTY,SP001,thùng,350.000') }), checks: [
    ['cảnh báo', (r) => r.findings.map((f) => [f.code, f.key]), [['PRICE_BELOW_COST', 'BG-CTY/SP001/thùng']]],
    ['nội dung', (r) => r.findings[0].message.includes('360.000/thùng'), true],
  ] },
  { id: 'RP-13', title: 'Chỉ đọc: file đầu vào không đổi sau khi chạy', critical: true, run: () => {
    const before = fixtures.map(sha);
    spawnSync(process.execPath, [cli, dir, '--hien-tai', join(dir, 'hien-tai'), '--out', mkdtempSync(join(tmpdir(), 'rp-'))], { encoding: 'utf8' });
    return fixtures.map(sha).every((h, i) => h === before[i]);
  }, checks: [
    ['không đổi', (r) => r, true],
  ] },
];
