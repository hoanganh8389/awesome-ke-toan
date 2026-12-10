// inventory-reconciliation core: physical count ↔ stock book (sổ kho / báo cáo tồn) ↔ general-ledger balances.
// Read-only. Never adjusts stock, never proposes or posts an entry; values of differences are estimates
// at the book's average cost and are labelled as such.
import { parseCsv, toRecords, pickColumn, fold } from './_lib/csv.mjs';
import { parseAmount, add, sub, mul, div, round, str, cmp, abs, ZERO, dec } from './_lib/decimal.mjs';

export const SCHEMA = 'awesome-ke-toan/inventory-reconciliation-result@1';

const COMMON = {
  code: ['Mã hàng', 'Mã hàng hóa', 'Mã vật tư', 'Mã SP', 'SKU', 'Item code'],
  name: ['Tên hàng', 'Tên hàng hóa', 'Tên vật tư', 'Tên sản phẩm', 'Item name'],
  unit: ['ĐVT', 'Đơn vị tính', 'Đơn vị', 'Unit'],
  warehouse: ['Kho', 'Mã kho', 'Warehouse'],
};
export const ALIASES = {
  book: { ...COMMON, account: ['TK kho', 'Tài khoản', 'TK', 'Account'], qty: ['SL tồn cuối', 'Số lượng tồn cuối', 'Tồn cuối kỳ', 'SL tồn', 'Số lượng tồn', 'Tồn cuối', 'Closing qty'], value: ['Giá trị tồn cuối', 'Thành tiền tồn cuối', 'Giá trị tồn', 'Thành tiền', 'Closing value'] },
  count: { ...COMMON, qty: ['SL thực tế', 'Số lượng thực tế', 'SL kiểm kê', 'Số lượng kiểm kê', 'Thực tế', 'Counted qty'] },
  gl: { account: ['Tài khoản', 'Số hiệu tài khoản', 'TK', 'Account'], balance: ['Số dư cuối kỳ', 'Dư Nợ cuối kỳ', 'Số dư Nợ cuối kỳ', 'Số dư', 'Closing balance'] },
};

function readTable(text, kind, issues, file) {
  const { header, records } = toRecords(parseCsv(text.replace(/^\uFEFF/, '')));
  const col = Object.fromEntries(Object.entries(ALIASES[kind]).map(([k, a]) => [k, pickColumn(header, a)]));
  return { col, records, header, file };
}
// Vietnamese files: '.' groups thousands, ',' is the decimal mark ('1.200' = 1200, '19,5' = 19.5); the reading is reported.
const NOTES = new Set();
const num = (raw, where, issues, { allowEmpty = false } = {}) => {
  if (allowEmpty && !String(raw ?? '').trim()) return null;
  const r = parseAmount(raw);
  if (r.assumption) NOTES.add(r.assumption);
  if (r.error || r.value === null) { issues.push({ code: 'BAD_NUMBER', severity: 'error', message: `${where}: không đọc được số "${raw ?? ''}"` }); return undefined; }
  return r.value;
};
const keyOf = (code, wh) => `${String(code).trim()}${wh ? `@${String(wh).trim()}` : ''}`;

/**
 * book, count: CSV text. gl: CSV text or { '156': '28350000', ... } or null. mapping: Map(countCode → bookCode) optional.
 * opts: { countedOnlyComplete: false (true = mã không có trong phiếu kiểm coi là đếm được 0) }
 */
export function reconcileStock({ book, count, gl = null, mapping = null }, opts = {}) {
  const issues = [];
  NOTES.clear();
  const B = readTable(book, 'book', issues, 'sổ kho');
  const C = readTable(count, 'count', issues, 'kiểm kê');
  for (const [t, need] of [[B, ['code', 'qty', 'value']], [C, ['code', 'qty']]]) {
    const miss = need.filter((k) => !t.col[k]);
    if (miss.length) throw Object.assign(new Error(`File ${t.file}: thiếu cột ${miss.join(', ')} — thấy: ${t.header.join(', ')}`), { code: 'COLUMN_NOT_FOUND' });
  }
  const useWh = Boolean(B.col.warehouse && C.col.warehouse);

  // Stock book lines
  const items = new Map();
  for (const r of B.records) {
    const code = String(r[B.col.code] ?? '').trim();
    if (!code) continue;
    const where = `Sổ kho dòng ${r._line} (${code})`;
    const qty = num(r[B.col.qty], where, issues); const value = num(r[B.col.value], where, issues);
    if (qty === undefined || value === undefined) continue;
    const k = keyOf(code, useWh ? r[B.col.warehouse] : '');
    if (items.has(k)) { issues.push({ code: 'DUPLICATE_BOOK_LINE', severity: 'error', message: `${where}: mã ${k} lặp trong sổ kho — cộng dồn, kiểm tra file xuất` }); const it = items.get(k); it.book_qty = add(it.book_qty, qty); it.book_value = add(it.book_value, value); continue; }
    items.set(k, { key: k, code, name: B.col.name ? r[B.col.name] : '', unit: B.col.unit ? String(r[B.col.unit] ?? '').trim() : '', warehouse: useWh ? r[B.col.warehouse] : '', account: B.col.account ? String(r[B.col.account] ?? '').trim() : '', book_qty: qty, book_value: value, count_qty: null, count_unit: '', flags: [], line: r._line });
  }
  // Count lines (aggregated: several count sheets / locations for one code are added up)
  const counted = new Map();
  for (const r of C.records) {
    let code = String(r[C.col.code] ?? '').trim();
    if (!code) continue;
    if (mapping?.has(code)) code = mapping.get(code);
    const where = `Phiếu kiểm dòng ${r._line} (${code})`;
    const qty = num(r[C.col.qty], where, issues, { allowEmpty: true });
    if (qty === undefined) continue;
    if (qty === null) { issues.push({ code: 'COUNT_BLANK', severity: 'warning', message: `${where}: ô số lượng thực tế để trống — coi là chưa kiểm, không phải 0` }); continue; }
    const k = keyOf(code, useWh ? r[C.col.warehouse] : '');
    const unit = C.col.unit ? String(r[C.col.unit] ?? '').trim() : '';
    const c = counted.get(k) ?? counted.set(k, { qty: ZERO, unit, name: C.col.name ? r[C.col.name] : '', lines: [] }).get(k);
    if (unit && c.unit && fold(unit) !== fold(c.unit)) issues.push({ code: 'COUNT_UNIT_INCONSISTENT', severity: 'error', message: `${where}: ĐVT "${unit}" khác dòng kiểm trước "${c.unit}" của cùng mã` });
    c.qty = add(c.qty, qty); c.lines.push(r._line);
  }
  for (const [k, c] of counted) {
    const it = items.get(k);
    if (!it) { items.set(k, { key: k, code: k.split('@')[0], name: c.name, unit: c.unit, warehouse: k.split('@')[1] ?? '', account: '', book_qty: null, book_value: null, count_qty: c.qty, count_unit: c.unit, flags: ['COUNTED_NOT_IN_BOOK'], line: null }); continue; }
    it.count_qty = c.qty; it.count_unit = c.unit;
  }

  // Compare
  const rows = [];
  let shortage = ZERO; let surplus = ZERO; let unvalued = 0;
  for (const it of [...items.values()].sort((a, b) => (a.key < b.key ? -1 : 1))) {
    const r = { ...it, diff_qty: null, unit_cost: null, diff_value: null, status: null };
    if (it.book_qty !== null) {
      if (it.book_qty < 0n) { r.flags.push('NEGATIVE_STOCK'); issues.push({ code: 'NEGATIVE_STOCK', severity: 'error', message: `${it.code}: sổ kho âm ${str(it.book_qty)} — xuất trước khi nhập hoặc thiếu chứng từ nhập; xử lý trước khi kết luận chênh lệch` }); }
      if (it.book_qty === 0n && it.book_value !== 0n) { r.flags.push('VALUE_WITHOUT_QTY'); issues.push({ code: 'VALUE_WITHOUT_QTY', severity: 'warning', message: `${it.code}: số lượng tồn 0 nhưng giá trị ${str(it.book_value)} — giá trị treo, kiểm tra tính giá xuất` }); }
      if (it.book_qty !== 0n && sign(it.book_qty) !== sign(it.book_value)) { r.flags.push('VALUE_SIGN_MISMATCH'); issues.push({ code: 'VALUE_SIGN_MISMATCH', severity: 'warning', message: `${it.code}: số lượng ${str(it.book_qty)} và giá trị ${str(it.book_value)} khác dấu` }); }
    }
    if (it.count_qty === null) {
      if (opts.countedOnlyComplete && it.book_qty !== null) { r.count_qty = ZERO; r.flags.push('ASSUMED_ZERO'); }
      else { r.status = 'chua-kiem'; rows.push(r); continue; }
    }
    if (it.book_qty === null) { r.status = 'co-thuc-te-khong-co-so'; r.diff_qty = r.count_qty; unvalued++; issues.push({ code: 'COUNTED_NOT_IN_BOOK', severity: 'warning', message: `${it.code}: đếm được ${str(r.count_qty)} ${it.unit} nhưng không có trên sổ kho — không định giá được (thiếu giá vốn)` }); rows.push(r); continue; }
    if (it.count_unit && it.unit && fold(it.count_unit) !== fold(it.unit)) {
      r.status = 'khac-dvt'; r.flags.push('UNIT_MISMATCH'); issues.push({ code: 'UNIT_MISMATCH', severity: 'error', message: `${it.code}: phiếu kiểm đếm theo "${it.count_unit}", sổ kho theo "${it.unit}" — không so được, quy đổi trước` }); rows.push(r); continue;
    }
    r.diff_qty = sub(r.count_qty, it.book_qty);
    if (it.book_qty !== 0n) {
      r.unit_cost = div(it.book_value, it.book_qty);
      // value of the difference = diff × book value / book qty, rounded to whole đồng at the end
      r.diff_value = round(div(mul(r.diff_qty, it.book_value), it.book_qty), 0);
    } else if (r.diff_qty !== 0n) { unvalued++; r.flags.push('NO_UNIT_COST'); issues.push({ code: 'NO_UNIT_COST', severity: 'warning', message: `${it.code}: sổ tồn 0 nên không có giá bình quân để định giá chênh lệch ${str(r.diff_qty)}` }); }
    else r.diff_value = ZERO;
    r.status = r.diff_qty === 0n ? 'khop' : r.diff_qty > 0n ? 'thua' : 'thieu';
    if (r.diff_value !== null) { if (r.diff_value > 0n) surplus = add(surplus, r.diff_value); else shortage = add(shortage, r.diff_value); }
    rows.push(r);
  }

  // Stock book ↔ general ledger
  const byAcc = new Map();
  for (const it of items.values()) if (it.book_value !== null) byAcc.set(it.account || '(không ghi TK)', add(byAcc.get(it.account || '(không ghi TK)') ?? ZERO, it.book_value));
  let glCheck = null;
  if (gl) {
    let glMap = new Map();
    if (typeof gl === 'string') {
      const G = readTable(gl, 'gl', issues, 'số dư tài khoản');
      if (!G.col.account || !G.col.balance) throw Object.assign(new Error('File số dư tài khoản cần cột Tài khoản và Số dư cuối kỳ'), { code: 'COLUMN_NOT_FOUND' });
      for (const r of G.records) { const a = String(r[G.col.account] ?? '').trim(); const v = num(r[G.col.balance], `Số dư TK ${a}`, issues); if (a && v !== undefined) glMap.set(a, v); }
    } else glMap = new Map(Object.entries(gl).map(([a, v]) => [a, parseAmount(v).value]));
    const accounts = [...new Set([...byAcc.keys()].filter((a) => a !== '(không ghi TK)'))].sort();
    if (byAcc.has('(không ghi TK)') && accounts.length) issues.push({ code: 'BOOK_LINE_NO_ACCOUNT', severity: 'warning', message: 'Một số dòng sổ kho không ghi tài khoản — không đối chiếu được với sổ cái' });
    if (!accounts.length && glMap.size === 1) accounts.push([...glMap.keys()][0]), byAcc.set([...glMap.keys()][0], byAcc.get('(không ghi TK)') ?? ZERO);
    glCheck = accounts.map((a) => {
      const g = glMap.get(a) ?? glMap.get(a.slice(0, 3)) ?? null;
      const b = byAcc.get(a) ?? ZERO;
      const d = g === null ? null : sub(b, g);
      if (g === null) issues.push({ code: 'GL_ACCOUNT_MISSING', severity: 'warning', message: `Không có số dư sổ cái cho TK ${a}` });
      else if (d !== 0n) issues.push({ code: 'BOOK_GL_MISMATCH', severity: 'error', message: `TK ${a}: tổng giá trị sổ kho ${str(b)} khác số dư sổ cái ${str(g)} (lệch ${str(d)})` });
      return { account: a, stock_book: str(b), general_ledger: g === null ? null : str(g), difference: d === null ? null : str(d), matched: d === 0n };
    });
  }

  const st = (s) => rows.filter((r) => r.status === s).length;
  const pub = (r) => ({ code: r.code, name: r.name, unit: r.unit, warehouse: r.warehouse || null, account: r.account || null, book_qty: r.book_qty === null ? null : str(r.book_qty), book_value: r.book_value === null ? null : str(r.book_value), count_qty: r.count_qty === null ? null : str(r.count_qty), count_unit: r.count_unit || null, diff_qty: r.diff_qty === null ? null : str(r.diff_qty), unit_cost: r.unit_cost === null ? null : str(round(r.unit_cost, 2)), diff_value: r.diff_value === null ? null : str(r.diff_value), status: r.status, flags: r.flags });
  const sev = { error: 0, warning: 1, info: 2 };
  return {
    schema: SCHEMA,
    skill: 'inventory-reconciliation',
    summary: {
      items: rows.length,
      by_status: { khop: st('khop'), thua: st('thua'), thieu: st('thieu'), 'chua-kiem': st('chua-kiem'), 'co-thuc-te-khong-co-so': st('co-thuc-te-khong-co-so'), 'khac-dvt': st('khac-dvt') },
      surplus_value: str(surplus), shortage_value: str(shortage), net_difference_value: str(add(surplus, shortage)),
      unvalued_differences: unvalued,
      by_warehouse: useWh,
    },
    stock_book_vs_gl: glCheck,
    invariants: { every_item_one_status: rows.every((r) => r.status) && new Set(rows.map((r) => r.key)).size === rows.length },
    method: [
      'Chênh lệch số lượng = thực tế − sổ kho; giá trị chênh lệch = chênh lệch × giá trị tồn ÷ số lượng tồn trên sổ (giá bình quân của tồn cuối), làm tròn tới đồng ở bước cuối',
      'Mã không có trong phiếu kiểm là "chưa kiểm", không coi là 0 (trừ khi người dùng xác nhận kiểm toàn bộ)',
      'Nhiều dòng kiểm cùng mã (nhiều vị trí) được cộng lại',
      'Không đề xuất bút toán xử lý thừa / thiếu: theo chế độ kế toán và quyết định xử lý của đơn vị',
    ],
    assumptions: [
      'Giá trị chênh lệch là ước tính theo giá bình quân tồn trên sổ, không phải giá xuất thực tế',
      ...[...NOTES].slice(0, 5).map((n) => `Cách đọc số: ${n}`),
      ...(opts.countedOnlyComplete ? ['Người dùng xác nhận đã kiểm toàn bộ: mã không có trong phiếu kiểm được coi là thực tế 0'] : []),
    ],
    approval_status: 'not-required: read-only; xử lý chênh lệch cần biên bản và người có thẩm quyền duyệt',
    rows: rows.map(pub),
    issues: issues.sort((a, b) => sev[a.severity] - sev[b.severity]),
  };
}
const sign = (v) => (v > 0n ? 1 : v < 0n ? -1 : 0);
