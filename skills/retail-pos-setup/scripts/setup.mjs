// retail-pos-setup core: check a shop's setup sheets (branches / warehouses, items, unit conversions, price lists,
// opening stock, payment methods, cash-in / cash-out reasons, document numbering) and build a DRAFT configuration in
// the input shape of open-ketoan's setup actions. It never calls those actions: a person reviews the draft, signs
// the approval sheet and loads it. No draft is produced while a blocking error remains.
// No tax rate, account chart or legal rule of its own: tax codes and accounts are the user's.
import { parseCsv, toRecords, pickColumn, fold } from './_lib/csv.mjs';
import { parseAmount, add, sub, mul, div, round, str, cmp, ZERO, dec } from './_lib/decimal.mjs';
import { checkBarcode } from './_lib/barcode.mjs';

export const SCHEMA = 'awesome-ke-toan/retail-pos-setup-result@1';
const ONE = dec('1');
const HUNDRED = dec('100');

/** The eight setup areas, the file each one reads and whether the shop can open without it. */
export const AREAS = [
  { id: 'cua-hang', file: 'cua-hang.csv', title: 'Chi nhánh, kho, bảng giá áp dụng', required: true },
  { id: 'hang-hoa', file: 'hang-hoa.csv', title: 'Danh mục hàng hóa', required: true },
  { id: 'don-vi', file: 'don-vi-quy-doi.csv', title: 'Đơn vị quy đổi (thùng, lốc…)', required: false },
  { id: 'bang-gia', file: 'bang-gia.csv', title: 'Bảng giá bán', required: true },
  { id: 'ton-dau', file: 'ton-dau.csv', title: 'Tồn kho đầu kỳ', required: false },
  { id: 'thanh-toan', file: 'thanh-toan.csv', title: 'Hình thức thanh toán', required: true },
  { id: 'thu-chi', file: 'ly-do-thu-chi.csv', title: 'Lý do thu / chi', required: false },
  { id: 'so-chung-tu', file: 'so-chung-tu.csv', title: 'Đánh số chứng từ', required: false },
];

export const COLS = {
  'cua-hang': { branch: ['Mã chi nhánh', 'Chi nhánh', 'Mã cửa hàng'], branchName: ['Tên chi nhánh', 'Tên cửa hàng'], wh: ['Mã kho', 'Kho'], whName: ['Tên kho'], list: ['Bảng giá', 'Mã bảng giá'] },
  'hang-hoa': { sku: ['Mã hàng', 'Mã hàng hóa', 'SKU', 'Mã SP'], name: ['Tên hàng', 'Tên hàng hóa', 'Tên sản phẩm'], unit: ['ĐVT', 'Đơn vị tính', 'Đơn vị'], barcode: ['Mã vạch', 'Barcode', 'EAN', 'GTIN'], group: ['Nhóm hàng', 'Mã nhóm'], tax: ['Mã thuế bán ra', 'Mã thuế', 'Thuế bán ra'], active: ['Đang bán', 'Trạng thái', 'Hoạt động'] },
  'don-vi': { sku: ['Mã hàng', 'SKU'], unit: ['ĐVT', 'Đơn vị tính', 'Đơn vị quy đổi'], ratio: ['Tỷ lệ', 'Tỷ lệ quy đổi', 'Quy đổi'] },
  'bang-gia': { list: ['Mã bảng giá', 'Bảng giá'], sku: ['Mã hàng', 'SKU'], unit: ['ĐVT', 'Đơn vị tính'], price: ['Giá bán', 'Giá', 'Đơn giá'] },
  'ton-dau': { wh: ['Mã kho', 'Kho'], sku: ['Mã hàng', 'SKU'], unit: ['ĐVT', 'Đơn vị tính'], qty: ['Số lượng', 'SL', 'Tồn'], cost: ['Đơn giá vốn', 'Giá vốn', 'Đơn giá'] },
  'thanh-toan': { code: ['Mã', 'Mã hình thức'], name: ['Tên hình thức', 'Tên', 'Hình thức'], account: ['Tài khoản', 'TK', 'Tài khoản kế toán'], bank: ['Tài khoản ngân hàng', 'TK ngân hàng', 'Mã tài khoản ngân hàng'], receivable: ['Ghi nợ', 'Bán nợ', 'Công nợ'] },
  'thu-chi': { code: ['Mã', 'Mã lý do'], name: ['Tên', 'Tên lý do', 'Lý do'], type: ['Loại', 'Thu / chi', 'Thu/chi'], account: ['Tài khoản đối ứng', 'TK đối ứng', 'Tài khoản'] },
  'so-chung-tu': { type: ['Loại chứng từ', 'Chứng từ'], prefix: ['Tiền tố', 'Ký hiệu', 'Prefix'], digits: ['Số chữ số', 'Độ dài'], start: ['Số bắt đầu', 'Bắt đầu từ'] },
};
const REQUIRED_COLS = { 'cua-hang': ['branch'], 'hang-hoa': ['sku', 'name', 'unit'], 'don-vi': ['sku', 'unit', 'ratio'], 'bang-gia': ['list', 'sku', 'unit', 'price'], 'ton-dau': ['wh', 'sku', 'unit', 'qty'], 'thanh-toan': ['code', 'name', 'account'], 'thu-chi': ['code', 'name', 'type', 'account'], 'so-chung-tu': ['type', 'prefix'] };

/** Document types a retail shop numbers. Matched by folded name. */
export const RETAIL_DOCS = [
  { id: 'ban-hang', title: 'Đơn bán / hóa đơn bán lẻ', match: /\b(ban hang|don ban|ban le|hoa don ban)\b/ },
  { id: 'tra-hang', title: 'Trả hàng', match: /\btra hang\b/ },
  { id: 'thu', title: 'Phiếu thu', match: /\bphieu thu\b/ },
  { id: 'chi', title: 'Phiếu chi', match: /\bphieu chi\b/ },
  { id: 'nhap', title: 'Phiếu nhập kho', match: /\b(phieu nhap|nhap kho|nhap hang)\b/ },
  { id: 'chuyen-kho', title: 'Chuyển kho', match: /\bchuyen kho\b/ },
  { id: 'kiem-ke', title: 'Kiểm kê', match: /\bkiem ke\b/ },
];
const BANKISH = /\b(chuyen khoan|ck|qr|vietqr|the|ngan hang|bank|pos|vi dien tu)\b/;

const err = (code, message) => Object.assign(new Error(message), { code });
const T = (s) => String(s ?? '').trim();
const up = (s) => T(s).toUpperCase();
const yes = (s) => { const f = fold(s); return f === '' ? null : /^(co|c|yes|y|1|x|dang ban|hoat dong|true)$/.test(f) ? true : /^(khong|k|no|n|0|ngung|ngung ban|false)$/.test(f) ? false : undefined; };
export const fmt = (v) => { if (v === null || v === undefined) return '—'; const s = str(v); const n = s.startsWith('-'); const [i, f] = (n ? s.slice(1) : s).split('.'); return (n ? '−' : '') + i.replace(/\B(?=(\d{3})+(?!\d))/g, '.') + (f ? ',' + f : ''); };
const pct = (v) => fmt(round(v, 2));

function table(area, text) {
  const { header, records } = toRecords(parseCsv(String(text).replace(/^﻿/, '')));
  const col = Object.fromEntries(Object.entries(COLS[area]).map(([k, a]) => [k, pickColumn(header, a)]));
  const miss = REQUIRED_COLS[area].filter((k) => !col[k]);
  if (miss.length) throw err('MISSING_COLUMN', `${AREAS.find((a) => a.id === area).file}: thiếu cột ${miss.map((k) => COLS[area][k][0]).join(', ')} (thấy: ${header.join(', ')})`);
  return records.map((r, i) => ({ line: i + 2, get: (k) => (col[k] ? T(r[col[k]]) : '') })).filter((r) => Object.keys(col).some((k) => r.get(k)));
}

/**
 * files: { 'cua-hang': text, 'hang-hoa': text, ... , current: { 'bang-gia': text } }
 * opts: { companyList, stockLedgerBalance (string amount), today }
 */
export function checkSetup(files, opts = {}) {
  for (const a of AREAS.filter((x) => x.required)) if (!files[a.id]) throw err('MISSING_FILE', `Thiếu ${a.file} (${a.title})`);
  const findings = [];
  const add_ = (level, area, code, key, message, action) => findings.push({ level, area, code, key, message, action });
  const amount = (area, line, raw, what) => {
    if (!raw) return null;
    const p = parseAmount(raw, { integerCurrency: true });
    if (p.error || p.value === null || p.value === undefined) { add_('error', area, 'BAD_NUMBER', `${area}:${line}`, `${AREAS.find((a) => a.id === area).file} dòng ${line}: ${what} "${raw}" không đọc được`, 'Sửa số'); return undefined; }
    return p.value;
  };

  // ---- items
  const items = new Map();
  const badItems = new Set();
  for (const r of table('hang-hoa', files['hang-hoa'])) {
    const sku = up(r.get('sku'));
    if (!sku) { add_('error', 'hang-hoa', 'ITEM_NO_CODE', `hang-hoa:${r.line}`, `hang-hoa.csv dòng ${r.line}: thiếu mã hàng`, 'Điền mã hàng'); continue; }
    if (items.has(sku)) { const p = items.get(sku); add_('error', 'hang-hoa', 'ITEM_DUP', sku, `Mã hàng ${sku} lặp ở dòng ${p.line} ("${p.name}") và ${r.line} ("${r.get('name')}") — chỉ dùng dòng đầu`, 'Đặt mã riêng cho mặt hàng thứ hai'); continue; }
    const active = yes(r.get('active'));
    const it = { sku, line: r.line, name: r.get('name'), unit: r.get('unit'), barcode: r.get('barcode').replace(/\s/g, ''), group: r.get('group'), tax: r.get('tax'), active: active !== false, units: new Map() };
    items.set(sku, it);
    if (active === undefined) add_('warning', 'hang-hoa', 'ITEM_ACTIVE_UNKNOWN', sku, `${sku}: cột Đang bán "${r.get('active')}" không hiểu — coi là đang bán`, 'Ghi Có / Không');
    if (!it.name) { add_('error', 'hang-hoa', 'ITEM_NO_NAME', sku, `${sku}: thiếu tên hàng`, 'Điền tên hàng'); badItems.add(sku); }
    if (!it.unit) { add_('error', 'hang-hoa', 'ITEM_NO_UNIT', sku, `${sku} ${it.name}: thiếu đơn vị tính cơ bản`, 'Điền đơn vị bán lẻ nhỏ nhất (hộp, gói, chai…)'); badItems.add(sku); }
    else it.units.set(fold(it.unit), { unit: it.unit, ratio: ONE, base: true });
    const bc = checkBarcode(it.barcode);
    if (it.barcode && bc) add_('warning', 'hang-hoa', 'BARCODE_CHECK', sku, `${sku}: ${bc}`, 'Quét lại mã vạch trên bao bì');
    if (!it.tax && it.active) add_('warning', 'hang-hoa', 'ITEM_NO_TAX_CODE', sku, `${sku} ${it.name}: chưa có mã thuế bán ra`, 'Kế toán chọn mã thuế trong phần mềm; skill không đề xuất thuế suất');
  }
  const byBarcode = new Map();
  for (const it of items.values()) if (it.barcode) { if (!byBarcode.has(it.barcode)) byBarcode.set(it.barcode, []); byBarcode.get(it.barcode).push(it.sku); }
  for (const [bc, skus] of byBarcode) if (skus.length > 1) { add_('error', 'hang-hoa', 'BARCODE_DUP', bc, `Mã vạch ${bc} gắn ${skus.length} mặt hàng: ${skus.join(', ')} — máy quét sẽ chọn sai hàng`, 'Kiểm tra bao bì; mỗi mã vạch một mặt hàng'); skus.forEach((s) => badItems.add(s)); }

  // ---- unit conversions
  if (files['don-vi']) {
    for (const r of table('don-vi', files['don-vi'])) {
      const sku = up(r.get('sku')); const unit = r.get('unit'); const it = items.get(sku);
      if (!it) { add_('error', 'don-vi', 'UNIT_UNKNOWN_ITEM', `${sku}/${unit}`, `don-vi-quy-doi.csv dòng ${r.line}: mã hàng ${sku} không có trong danh mục`, 'Thêm mặt hàng hoặc xóa dòng'); continue; }
      const ratio = amount('don-vi', r.line, r.get('ratio'), 'tỷ lệ');
      if (ratio === undefined) continue;
      if (ratio === null || ratio <= ZERO) { add_('error', 'don-vi', 'UNIT_BAD_RATIO', `${sku}/${unit}`, `${sku} ${unit}: tỷ lệ quy đổi "${r.get('ratio')}" phải lớn hơn 0`, 'Ghi số đơn vị cơ bản trong một đơn vị này (thùng 24 chai → 24)'); continue; }
      const k = fold(unit);
      if (it.units.has(k)) { add_('error', 'don-vi', 'UNIT_DUP', `${sku}/${unit}`, `${sku}: đơn vị ${unit} khai hai lần (hoặc trùng đơn vị cơ bản)`, 'Giữ một dòng'); continue; }
      it.units.set(k, { unit, ratio, base: false });
    }
  }

  // ---- branches / warehouses
  const branches = new Map(); const whs = new Map();
  for (const r of table('cua-hang', files['cua-hang'])) {
    const code = up(r.get('branch'));
    if (!code) continue;
    if (branches.has(code)) { add_('error', 'cua-hang', 'BRANCH_DUP', code, `Chi nhánh ${code} khai hai lần`, 'Giữ một dòng'); continue; }
    const b = { code, line: r.line, name: r.get('branchName'), wh: up(r.get('wh')), whName: r.get('whName'), list: up(r.get('list')) };
    branches.set(code, b);
    if (b.wh) { if (whs.has(b.wh)) add_('error', 'cua-hang', 'WAREHOUSE_DUP', b.wh, `Kho ${b.wh} gắn cho cả ${whs.get(b.wh).branch} và ${code}`, 'Mỗi chi nhánh một kho riêng, hoặc ghi rõ kho dùng chung trong phần mềm'); else whs.set(b.wh, { code: b.wh, name: b.whName, branch: code }); }
    if (!b.list) add_('error', 'cua-hang', 'BRANCH_NO_PRICE_LIST', code, `Chi nhánh ${code} ${b.name} chưa có bảng giá — bán hàng sẽ không có giá`, 'Chọn bảng giá cho chi nhánh');
  }

  // ---- prices
  const lists = new Map();
  const priceRows = [];
  for (const r of table('bang-gia', files['bang-gia'])) {
    const list = up(r.get('list')); const sku = up(r.get('sku')); const unit = r.get('unit');
    if (!lists.has(list)) lists.set(list, new Map());
    const it = items.get(sku);
    if (!it) { add_('error', 'bang-gia', 'PRICE_UNKNOWN_ITEM', `${list}/${sku}`, `${list}: mã hàng ${sku} không có trong danh mục`, 'Thêm mặt hàng hoặc xóa dòng giá'); continue; }
    const u = it.units.get(fold(unit));
    if (!u) { add_('error', 'bang-gia', 'PRICE_UNKNOWN_UNIT', `${list}/${sku}/${unit}`, `${list} ${sku}: đơn vị "${unit}" chưa khai cho mặt hàng (có: ${[...it.units.values()].map((x) => x.unit).join(', ') || 'không'})`, 'Khai đơn vị quy đổi hoặc sửa đơn vị'); continue; }
    const price = amount('bang-gia', r.line, r.get('price'), 'giá');
    if (price === undefined) continue;
    if (price === null || price < ZERO) { add_('error', 'bang-gia', 'PRICE_BAD', `${list}/${sku}/${unit}`, `${list} ${sku} ${unit}: giá trống hoặc âm`, 'Điền giá'); continue; }
    const k = `${sku}|${fold(unit)}`;
    const prev = lists.get(list).get(k);
    if (prev) { if (prev.price === price) add_('warning', 'bang-gia', 'PRICE_DUP', `${list}/${sku}/${unit}`, `${list} ${sku} ${unit}: dòng giá lặp (cùng giá) — đếm một lần`, 'Xóa dòng lặp'); else add_('error', 'bang-gia', 'PRICE_DUP', `${list}/${sku}/${unit}`, `${list} ${sku} ${unit}: hai giá khác nhau ${fmt(prev.price)} và ${fmt(price)} — chỉ dùng dòng đầu`, 'Chọn một giá'); continue; }
    const row = { list, sku, unit: u.unit, ratio: u.ratio, base: u.base, price, line: r.line };
    lists.get(list).set(k, row);
    priceRows.push(row);
    if (price === ZERO) add_('warning', 'bang-gia', 'PRICE_ZERO', `${list}/${sku}/${unit}`, `${list} ${sku} ${it.name}: giá 0 — bán ra không thu tiền`, 'Điền giá thật, hoặc ghi rõ là hàng tặng trong phần mềm');
    if (!it.active) add_('info', 'bang-gia', 'PRICE_INACTIVE', `${list}/${sku}`, `${list} ${sku} ${it.name}: mặt hàng đang ngừng bán nhưng có giá`, 'Bỏ giá hoặc bật lại mặt hàng');
  }
  for (const b of branches.values()) if (b.list && !lists.has(b.list)) add_('error', 'cua-hang', 'BRANCH_UNKNOWN_PRICE_LIST', b.code, `Chi nhánh ${b.code} dùng bảng giá ${b.list} nhưng bang-gia.csv không có bảng giá này`, 'Thêm giá cho bảng giá hoặc sửa mã');
  const usedLists = new Set([...branches.values()].map((b) => b.list).filter(Boolean));
  if (opts.companyList) usedLists.add(up(opts.companyList));
  for (const l of lists.keys()) if (!usedLists.has(l)) add_('info', 'bang-gia', 'PRICE_LIST_UNASSIGNED', l, `Bảng giá ${l} chưa gắn chi nhánh nào — sẽ không được dùng`, 'Gắn chi nhánh, hoặc để lại nếu là bảng giá khuyến mại chưa chạy');
  if (opts.companyList && !lists.has(up(opts.companyList))) add_('error', 'bang-gia', 'COMPANY_LIST_UNKNOWN', up(opts.companyList), `Bảng giá chung ${up(opts.companyList)} không có trong bang-gia.csv`, 'Sửa --bang-gia-chung');

  // pack price vs loose price, inside one list
  for (const row of priceRows) {
    if (row.base) continue;
    const loose = lists.get(row.list).get(`${row.sku}|${fold(items.get(row.sku).unit)}`);
    if (!loose) continue;
    const asLoose = mul(loose.price, row.ratio);
    if (row.price > asLoose) add_('warning', 'bang-gia', 'PACK_ABOVE_LOOSE', `${row.list}/${row.sku}/${row.unit}`, `${row.list} ${row.sku}: 1 ${row.unit} giá ${fmt(row.price)} cao hơn mua lẻ ${fmt(row.ratio)} ${items.get(row.sku).unit} × ${fmt(loose.price)} = ${fmt(asLoose)}`, 'Kiểm tra giá thùng / lốc');
  }

  // ---- opening stock
  const stock = []; const costBase = new Map();
  if (files['ton-dau']) {
    for (const r of table('ton-dau', files['ton-dau'])) {
      const wh = up(r.get('wh')); const sku = up(r.get('sku')); const unit = r.get('unit');
      const key = `${wh}/${sku}`;
      if (!whs.has(wh)) { add_('error', 'ton-dau', 'STOCK_UNKNOWN_WH', key, `ton-dau.csv dòng ${r.line}: kho ${wh} không có trong cua-hang.csv`, 'Sửa mã kho'); continue; }
      const it = items.get(sku);
      if (!it) { add_('error', 'ton-dau', 'STOCK_UNKNOWN_ITEM', key, `ton-dau.csv dòng ${r.line}: mã hàng ${sku} không có trong danh mục`, 'Thêm mặt hàng hoặc sửa mã'); continue; }
      const u = it.units.get(fold(unit));
      if (!u) { add_('error', 'ton-dau', 'STOCK_UNKNOWN_UNIT', key, `${key}: đơn vị "${unit}" chưa khai cho mặt hàng`, 'Khai đơn vị quy đổi hoặc sửa đơn vị'); continue; }
      const p = parseAmount(r.get('qty'), { integerCurrency: false });
      if (p.error || p.value === null || p.value === undefined) { add_('error', 'ton-dau', 'BAD_NUMBER', key, `ton-dau.csv dòng ${r.line}: số lượng "${r.get('qty')}" không đọc được`, 'Sửa số'); continue; }
      const qty = p.value;
      if (qty < ZERO) { add_('error', 'ton-dau', 'STOCK_NEGATIVE', key, `${key} ${it.name}: tồn đầu âm ${fmt(qty)} ${u.unit}`, 'Kiểm kê lại; tồn đầu không được âm'); continue; }
      const cost = amount('ton-dau', r.line, r.get('cost'), 'đơn giá vốn');
      if (cost === undefined) continue;
      const baseQty = mul(qty, u.ratio);
      const value = cost === null ? null : round(mul(qty, cost), 0);
      if (cost === null) add_('warning', 'ton-dau', 'STOCK_NO_COST', key, `${key} ${it.name}: ${fmt(qty)} ${u.unit} chưa có đơn giá vốn — giá trị tồn chưa tính`, 'Điền đơn giá vốn (theo hóa đơn mua / sổ kho)');
      stock.push({ wh, sku, name: it.name, unit: u.unit, qty, baseUnit: it.unit, baseQty, cost, value });
      if (cost !== null && baseQty > ZERO) { const c = costBase.get(sku) ?? { q: ZERO, v: ZERO }; costBase.set(sku, { q: add(c.q, baseQty), v: add(c.v, mul(qty, cost)) }); }
    }
  }
  for (const row of priceRows) {
    const c = costBase.get(row.sku);
    if (!c || row.price === ZERO) continue;
    const unitCost = round(mul(div(c.v, c.q), row.ratio), 0);
    if (row.price < unitCost) add_('warning', 'bang-gia', 'PRICE_BELOW_COST', `${row.list}/${row.sku}/${row.unit}`, `${row.list} ${row.sku} ${items.get(row.sku).name}: giá ${fmt(row.price)}/${row.unit} thấp hơn giá vốn tồn đầu ${fmt(unitCost)}/${row.unit}`, 'Kiểm tra giá bán hoặc giá vốn; bán dưới vốn phải có người duyệt');
  }
  const byWh = new Map();
  for (const s of stock) { const w = byWh.get(s.wh) ?? { wh: s.wh, lines: 0, value: ZERO, noCost: 0 }; w.lines++; if (s.value === null) w.noCost++; else w.value = add(w.value, s.value); byWh.set(s.wh, w); }
  const stockTotal = [...byWh.values()].reduce((a, w) => add(a, w.value), ZERO);
  const noCost = stock.filter((s) => s.value === null).length;
  let ledger = null;
  if (opts.stockLedgerBalance !== undefined && opts.stockLedgerBalance !== null && opts.stockLedgerBalance !== '') {
    const p = parseAmount(opts.stockLedgerBalance);
    if (p.error || p.value === null || p.value === undefined) throw err('USAGE', `Số dư tài khoản kho "${opts.stockLedgerBalance}" không đọc được`);
    ledger = p.value;
    const d = sub(stockTotal, ledger);
    if (noCost) add_('warning', 'ton-dau', 'STOCK_VS_LEDGER_INCOMPLETE', 'so-du-kho', `Chưa so được đủ giá trị tồn đầu với số dư tài khoản kho ${fmt(ledger)}: ${noCost} dòng chưa có giá vốn (đã tính ${fmt(stockTotal)})`, 'Điền giá vốn rồi chạy lại');
    else if (d !== ZERO) add_('error', 'ton-dau', 'STOCK_VS_LEDGER', 'so-du-kho', `Giá trị tồn đầu ${fmt(stockTotal)} khác số dư tài khoản kho ${fmt(ledger)} (lệch ${fmt(d)})`, 'Tìm dòng tồn lệch giá trước khi nhập số dư đầu kỳ');
  }

  // active items: some price somewhere, and in every branch list
  for (const it of items.values()) {
    if (!it.active || badItems.has(it.sku)) continue;
    if (!priceRows.some((p) => p.sku === it.sku)) add_('error', 'bang-gia', 'ITEM_NO_PRICE', it.sku, `${it.sku} ${it.name}: đang bán nhưng không có giá ở bảng giá nào`, 'Thêm giá, hoặc đánh dấu ngừng bán');
  }
  for (const l of [...usedLists].filter((x) => lists.has(x))) {
    const missing = [...items.values()].filter((it) => it.active && !badItems.has(it.sku) && priceRows.some((p) => p.sku === it.sku) && ![...lists.get(l).values()].some((p) => p.sku === it.sku)).map((it) => it.sku);
    if (missing.length) add_('warning', 'bang-gia', 'LIST_MISSING_ITEMS', l, `Bảng giá ${l} (${[...branches.values()].filter((b) => b.list === l).map((b) => b.code).join(', ') || 'bảng giá chung'}) chưa có giá ${missing.length} mặt hàng đang bán: ${missing.join(', ')}`, 'Thêm giá; nếu phần mềm lấy giá từ bảng giá chung khi thiếu thì ghi nhận và bỏ qua');
  }

  // ---- payment methods
  const pays = [];
  if (files['thanh-toan']) {
    const seen = new Map();
    for (const r of table('thanh-toan', files['thanh-toan'])) {
      const code = up(r.get('code')); const name = r.get('name'); const acc = r.get('account').replace(/\s/g, ''); const bank = r.get('bank');
      if (seen.has(code)) { add_('error', 'thanh-toan', 'PAY_DUP', code, `Hình thức ${code} khai hai lần ("${seen.get(code)}", "${name}")`, 'Đặt mã riêng'); continue; }
      seen.set(code, name);
      if (!acc) { add_('error', 'thanh-toan', 'PAY_NO_ACCOUNT', code, `${code} ${name}: chưa có tài khoản kế toán`, 'Kế toán chọn tài khoản'); continue; }
      if (!/^\d{3,}$/.test(acc)) { add_('error', 'thanh-toan', 'PAY_BAD_ACCOUNT', code, `${code} ${name}: tài khoản "${acc}" không phải số tài khoản (ít nhất 3 chữ số)`, 'Sửa tài khoản'); continue; }
      const rec = yes(r.get('receivable'));
      if (BANKISH.test(fold(`${code} ${name}`)) && !bank && rec !== true) add_('warning', 'thanh-toan', 'PAY_BANK_NO_BANK_ACCOUNT', code, `${code} ${name}: thu qua ngân hàng nhưng chưa chọn tài khoản ngân hàng nhận tiền`, 'Chọn tài khoản ngân hàng để đối soát sao kê');
      pays.push({ code, name, accountCode: acc, bankAccountCode: bank || null, isReceivable: rec === true, isActive: true });
    }
    if (!pays.some((p) => /\btien mat\b/.test(fold(p.name)))) add_('warning', 'thanh-toan', 'PAY_NO_CASH', 'thanh-toan', 'Không có hình thức tiền mặt hợp lệ', 'Thêm hình thức tiền mặt nếu cửa hàng thu tiền mặt');
  }

  // ---- reasons
  const reasons = [];
  if (files['thu-chi']) {
    const seen = new Set();
    for (const r of table('thu-chi', files['thu-chi'])) {
      const code = up(r.get('code')); const name = r.get('name'); const tf = fold(r.get('type')); const acc = r.get('account').replace(/\s/g, '');
      if (seen.has(code)) { add_('error', 'thu-chi', 'REASON_DUP', code, `Lý do ${code} khai hai lần`, 'Đặt mã riêng'); continue; }
      seen.add(code);
      const kind = /^thu\b/.test(tf) ? 'thu' : /^chi\b/.test(tf) ? 'chi' : null;
      if (!kind) { add_('error', 'thu-chi', 'REASON_BAD_TYPE', code, `${code} ${name}: loại "${r.get('type')}" phải là Thu hoặc Chi`, 'Tách thành một lý do chi và một lý do thu, hoặc dùng chứng từ chuyển tiền'); continue; }
      if (!acc) { add_('error', 'thu-chi', 'REASON_NO_ACCOUNT', code, `${code} ${name}: chưa có tài khoản đối ứng`, 'Kế toán chọn tài khoản'); continue; }
      if (!/^\d{3,}$/.test(acc)) { add_('error', 'thu-chi', 'REASON_BAD_ACCOUNT', code, `${code} ${name}: tài khoản "${acc}" không phải số tài khoản`, 'Sửa tài khoản'); continue; }
      reasons.push({ code, name, kind, accountCode: acc });
    }
  }

  // ---- numbering
  const seqs = [];
  if (files['so-chung-tu']) {
    const byPrefix = new Map(); const declared = [];
    for (const r of table('so-chung-tu', files['so-chung-tu'])) {
      const type = r.get('type'); const prefix = up(r.get('prefix')); declared.push(fold(type));
      const digits = r.get('digits') || '6'; const start = r.get('start') || '1';
      if (!/^\d+$/.test(digits) || +digits < 1 || +digits > 12 || !/^\d+$/.test(start) || +start < 1) { add_('error', 'so-chung-tu', 'SEQ_BAD', type, `${type}: số chữ số "${digits}" / số bắt đầu "${start}" không hợp lệ`, 'Số chữ số 1–12, số bắt đầu ≥ 1'); continue; }
      if (!prefix) { add_('error', 'so-chung-tu', 'SEQ_NO_PREFIX', type, `${type}: thiếu tiền tố`, 'Đặt tiền tố riêng cho loại chứng từ'); continue; }
      if (byPrefix.has(prefix)) { add_('error', 'so-chung-tu', 'SEQ_DUP_PREFIX', prefix, `Tiền tố ${prefix} dùng cho cả "${byPrefix.get(prefix)}" và "${type}" — hai loại chứng từ sẽ trùng số`, 'Đặt tiền tố khác'); continue; }
      byPrefix.set(prefix, type);
      const doc = RETAIL_DOCS.find((d) => d.match.test(fold(type)));
      seqs.push({ type, docType: doc?.id ?? null, prefix, digits: +digits, start: +start, sample: `${prefix}${String(start).padStart(+digits, '0')}` });
    }
    for (const d of RETAIL_DOCS) if (!declared.some((t) => d.match.test(t))) add_('warning', 'so-chung-tu', 'SEQ_MISSING', d.id, `Chưa đặt cách đánh số cho ${d.title}`, 'Thêm dòng đánh số, hoặc ghi nhận là cửa hàng không dùng chứng từ này');
  }

  // ---- diff with current price list
  const changes = [];
  if (files.current?.['bang-gia']) {
    const cur = new Map();
    for (const r of table('bang-gia', files.current['bang-gia'])) { const p = parseAmount(r.get('price')); if (p.value === null || p.value === undefined) continue; cur.set(`${up(r.get('list'))}|${up(r.get('sku'))}|${fold(r.get('unit'))}`, { list: up(r.get('list')), sku: up(r.get('sku')), unit: r.get('unit'), price: p.value }); }
    for (const row of priceRows) {
      const c = cur.get(`${row.list}|${row.sku}|${fold(row.unit)}`);
      if (!c) changes.push({ kind: 'moi', list: row.list, sku: row.sku, unit: row.unit, old: null, new: row.price, diff: null, pct: null });
      else if (c.price !== row.price) { const d = sub(row.price, c.price); changes.push({ kind: 'doi-gia', list: row.list, sku: row.sku, unit: row.unit, old: c.price, new: row.price, diff: d, pct: c.price === ZERO ? null : round(div(mul(d, HUNDRED), c.price), 2) }); }
    }
    for (const [k, c] of cur) if (!priceRows.some((p) => `${p.list}|${p.sku}|${fold(p.unit)}` === k)) {
      changes.push({ kind: 'khong-co-trong-ban-moi', list: c.list, sku: c.sku, unit: c.unit, old: c.price, new: null, diff: null, pct: null });
      add_('info', 'doi-chieu', 'PRICE_NOT_IN_NEW', `${c.list}/${c.sku}/${c.unit}`, `${c.list} ${c.sku} ${c.unit} giá ${fmt(c.price)} đang có nhưng bản mới không có — giữ nguyên, skill không đề xuất xóa`, 'Nếu muốn bỏ giá, người có quyền xóa trong phần mềm');
    }
  }

  // ---- summary + draft
  const lv = { error: 0, warning: 1, info: 2 };
  const areaOrder = Object.fromEntries([...AREAS.map((a) => a.id), 'doi-chieu'].map((a, i) => [a, i]));
  findings.sort((a, b) => lv[a.level] - lv[b.level] || areaOrder[a.area] - areaOrder[b.area] || a.code.localeCompare(b.code) || String(a.key).localeCompare(String(b.key)));
  const count = (l) => findings.filter((f) => f.level === l).length;
  const checklist = AREAS.map((a) => {
    const fs = findings.filter((f) => f.area === a.id);
    return { id: a.id, title: a.title, file: a.file, required: a.required, provided: Boolean(files[a.id]),
      status: !files[a.id] ? (a.required ? 'thieu-bat-buoc' : 'chua-thiet-lap') : fs.some((f) => f.level === 'error') ? 'co-loi' : fs.some((f) => f.level === 'warning') ? 'can-xem' : 'dat',
      errors: fs.filter((f) => f.level === 'error').length, warnings: fs.filter((f) => f.level === 'warning').length };
  });
  const errors = count('error');
  const draft = errors ? null : buildDraft({ items, branches, whs, lists, priceRows, pays, reasons, seqs, stock, companyList: opts.companyList ? up(opts.companyList) : null });
  return {
    schema: SCHEMA,
    status: errors ? 'chua-du-dieu-kien' : 'du-thao-cho-duyet',
    summary: {
      branches: branches.size, warehouses: whs.size, items: items.size, active_items: [...items.values()].filter((i) => i.active).length,
      price_lists: lists.size, prices: priceRows.length, stock_lines: stock.length, stock_value: str(stockTotal), stock_lines_without_cost: noCost,
      stock_ledger_balance: ledger === null ? null : str(ledger),
      payment_methods: pays.length, reasons: reasons.length, numbering: seqs.length,
      price_changes: changes.filter((c) => c.kind === 'doi-gia').length, new_prices: changes.filter((c) => c.kind === 'moi').length,
      errors, warnings: count('warning'), infos: count('info'),
    },
    checklist,
    findings,
    stock_by_warehouse: [...byWh.values()].map((w) => ({ wh: w.wh, branch: whs.get(w.wh)?.branch ?? null, lines: w.lines, value: str(w.value), lines_without_cost: w.noCost })),
    stock: stock.map((s) => ({ ...s, qty: str(s.qty), baseQty: str(s.baseQty), cost: s.cost === null ? null : str(s.cost), value: s.value === null ? null : str(s.value) })),
    price_changes: changes.map((c) => ({ ...c, old: c.old === null ? null : str(c.old), new: c.new === null ? null : str(c.new), diff: c.diff === null ? null : str(c.diff), pct: c.pct === null ? null : str(c.pct), pct_vi: c.pct === null ? null : pct(c.pct) })),
    draft,
    approval: { required: true, approved_by: null, approved_at: null, note: 'Người có quyền xem bản dự thảo, ký sheet Duyet rồi tự nạp vào phần mềm. Skill không gọi API ghi nào.' },
  };
}

/** Draft in the input shape of open-ketoan setup actions (amounts as decimal strings: the API coerces them). */
function buildDraft({ items, branches, whs, lists, priceRows, pays, reasons, seqs, stock, companyList }) {
  const opt = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== '' && v !== null && v !== undefined));
  return {
    'catalog-import': {
      target: 'open-ketoan core.catalog.import (POST /api/v1/catalog/import)',
      body: {
        products: [...items.values()].map((it) => opt({ sku: it.sku, name: it.name, unit: it.unit, barcode: it.barcode, groupCode: it.group, taxOutCode: it.tax, isActive: it.active,
          units: [...it.units.values()].map((u) => ({ unit: u.unit, ratio: str(u.ratio), ...(u.base ? { isDefault: true } : {}) })) })),
        priceLists: [...lists.keys()].map((code) => opt({ code, name: code, isCompany: code === companyList ? true : undefined })),
        branches: [...branches.values()].map((b) => ({ branchCode: b.code, priceListCode: b.list })),
        prices: priceRows.map((p) => ({ sku: p.sku, priceListCode: p.list, unit: p.unit, price: str(p.price), ...(p.base ? { isDefaultUnit: true } : {}) })),
      },
    },
    'payment-methods': { target: 'open-ketoan core.payment-method.upsert (PUT /api/v1/posting/payment-methods/:code), mỗi phần tử một lần gọi', body: pays },
    'chi-nhanh-kho': { target: 'open-ketoan core.branch.create / core.warehouse.create — mỗi phần tử một lần gọi; kiểm tra trước chi nhánh / kho đã có', body: { branches: [...branches.values()].map((b) => opt({ code: b.code, name: b.name })), warehouses: [...whs.values()].map((w) => opt({ code: w.code, name: w.name, branchCode: w.branch })) } },
    'ly-do-thu-chi': { target: 'open-ketoan core.posting-reason.upsert — đối chiếu tên trường với phần mềm trước khi nạp', body: reasons },
    'so-chung-tu': { target: 'Chưa tìm thấy cổng đánh số chứng từ trong open-ketoan (OKG-020): cài tay theo bảng', body: seqs },
    'ton-dau': { target: 'Chưa tìm thấy cổng nạp tồn kho đầu kỳ trong open-ketoan (OKG-020): nhập bằng phiếu nhập đầu kỳ / màn hình của phần mềm', body: stock.map((s) => ({ warehouseCode: s.wh, sku: s.sku, unit: s.unit, quantity: str(s.qty), unitCost: s.cost === null ? null : str(s.cost), value: s.value === null ? null : str(s.value) })) },
  };
}
