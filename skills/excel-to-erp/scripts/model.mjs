// excel-to-erp core: read the tables of a shop / accounting workbook (values as stored, never recalculated), infer
// columns, keys, references between sheets and computed columns, find what would break a migration, and draft the
// routing plan of excel-to-anything (excel_to_anything_routing_plan@1) plus the questions only the user can answer.
// Draft only: nothing is built, imported or sent. The next step is excel-to-anything (`e2a draft --routing`).
import { fold } from './_lib/csv.mjs';
import { parseAmount, add, str, ZERO, isDecString, dec } from './_lib/decimal.mjs';
import { parseDate } from './_lib/vndate.mjs';
import { colName } from './_lib/xlsx-read.mjs';

export const SCHEMA = 'awesome-ke-toan/excel-to-erp-result@1';
export const ROUTING_SCHEMA = 'excel_to_anything_routing_plan@1';
export const KITS = ['opensilk-agent-kit', 'opensilk-crm-kit', 'opensilk-accounting-kit', 'opensilk-erp-kit'];
const err = (code, message) => Object.assign(new Error(message), { code });

/** Roles, matched on the sheet name first, then on the headers. Order matters (first match wins). */
export const ROLES = [
  { id: 'ton-kho', label: 'Tồn kho', words: ['ton kho', 'the kho', 'nhap xuat ton'] },
  { id: 'ban-hang', label: 'Bán hàng', words: ['ban hang', 'ban ra', 'doanh thu', 'hoa don ban', 'don hang', 'ban le'] },
  { id: 'mua-hang', label: 'Mua / nhập hàng', words: ['nhap hang', 'mua hang', 'mua vao', 'nhap kho', 'phieu nhap'] },
  { id: 'thu-chi', label: 'Thu chi', words: ['thu chi', 'so quy', 'quy tien mat', 'phieu thu', 'phieu chi'] },
  { id: 'cong-no', label: 'Công nợ', words: ['cong no', 'phai thu', 'phai tra'] },
  { id: 'hang-hoa', label: 'Danh mục hàng hóa', master: true, words: ['hang hoa', 'mat hang', 'san pham', 'vat tu', 'danh muc hang'] },
  { id: 'khach-hang', label: 'Khách hàng', master: true, words: ['khach hang'] },
  { id: 'nha-cung-cap', label: 'Nhà cung cấp', master: true, words: ['nha cung cap', 'ncc'] },
  { id: 'nhan-vien', label: 'Nhân viên / lương', master: true, words: ['nhan vien', 'bang luong', 'cham cong'] },
  { id: 'cai-dat', label: 'Tham số / cài đặt', words: ['cai dat', 'tham so', 'cau hinh', 'thiet lap'] },
];
const ROLE = Object.fromEntries(ROLES.map((r) => [r.id, r]));
/** Draft apps (excel-to-anything routing): which app owns which role, and the kit it expects. */
export const APPS = [
  { name: 'Bán hàng', kit: 'opensilk-erp-kit', roles: ['ban-hang', 'hang-hoa', 'khach-hang'] },
  { name: 'Kho và mua hàng', kit: 'opensilk-erp-kit', roles: ['mua-hang', 'ton-kho', 'nha-cung-cap'] },
  { name: 'Kế toán', kit: 'opensilk-accounting-kit', roles: ['thu-chi', 'cong-no'] },
];
/** Event an owner app publishes for its role's records. Names are draft names for the routing plan, not an API. */
export const EVENTS = {
  'hang-hoa': ['catalog.item.changed', 'khi thêm / sửa mặt hàng (mã, tên, đơn vị, giá bán)'],
  'khach-hang': ['partner.customer.changed', 'khi thêm / sửa khách hàng'],
  'nha-cung-cap': ['partner.supplier.changed', 'khi thêm / sửa nhà cung cấp'],
  'ban-hang': ['sales.invoice.issued', 'khi lập hóa đơn bán (dòng hàng, số lượng, số tiền)'],
  'mua-hang': ['purchase.receipt.posted', 'khi ghi phiếu nhập (dòng hàng, số lượng, đơn giá nhập)'],
  'ton-kho': ['inventory.stock.changed', 'khi tồn kho thay đổi'],
  'thu-chi': ['cash.voucher.posted', 'khi ghi phiếu thu / chi'],
  'cong-no': ['receivable.balance.changed', 'khi công nợ thay đổi'],
};

const SUBTOTAL = /^(tong cong|tong|cong|total|sum)( |$)/;
const isMa = (h) => /^ma( |$)/.test(h) || /^so (hd|hoa don|phieu|chung tu|ct|don)( |$)/.test(h);
function headerKind(h) {
  if (/ma vach|barcode/.test(h)) return 'ma-vach';
  if (/(^| )mst( |$)|ma so thue/.test(h)) return 'mst';
  if (/dien thoai|(^| )sdt( |$)|so dt|phone/.test(h)) return 'dien-thoai';
  if (/email/.test(h)) return 'email';
  if (isMa(h)) return 'ma';
  return null;
}
const numKind = (h) => (/(gia|tien|doanh thu|chi phi|cong no|du no|thue)/.test(h) ? 'tien' : /(so luong|^sl( |$)|ton|nhap|xuat|qty)/.test(h) ? 'so-luong' : 'so');
const isTotalColumn = (h) => /(thanh tien|so tien|tong tien|doanh thu|^tien( |$)|phai thu|phai tra)/.test(h) && !/(don gia|gia ban|gia nhap)/.test(h);
const cellText = (c) => (c ? String(c.v ?? '').trim() : '');

/** Workbook from readXlsx → raw tables (one per sheet) + sheets that hold no table. */
export function tablesFromWorkbook(wb) {
  return wb.sheets.map((s) => sheetTable(s.name, s.rows, { hidden: s.hidden, merges: s.merges, source: 'xlsx', chart: s.chart }));
}
/** CSV files ([{ name, rows: string[][] }]) → raw tables. Every cell is text; numbers and dates are parsed. */
export function tablesFromCsv(files) {
  return files.map((f) => sheetTable(f.name, f.rows.map((r, i) => r.map((v, j) => (String(v ?? '').trim() === '' ? null : { ref: `${colName(j + 1)}${i + 1}`, t: 's', v: String(v), f: null }))), { source: 'csv' }));
}

function sheetTable(name, rows, { hidden = false, merges = [], source, chart = false }) {
  const filled = (r) => (r ?? []).filter((c) => cellText(c) !== '');
  const base = { name, sheet: name, hidden, source, merges };
  if (chart) return { ...base, table: false, reason: 'sheet biểu đồ' };
  let h = -1;
  for (let i = 0; i < rows.length; i++) {
    const f = filled(rows[i]);
    if (f.length >= 2 && f.every((c) => c.t === 's' && !c.f) && filled(rows[i + 1]).length >= 1) { h = i; break; }
  }
  if (h < 0) return { ...base, table: false, reason: rows.some((r) => filled(r).length) ? 'không có dòng tiêu đề (ghi chú, văn bản)' : 'sheet trống' };
  const caption = rows.slice(0, h).flatMap((r) => filled(r).map(cellText)).join(' · ');
  const columns = [];
  (rows[h] ?? []).forEach((c, j) => { if (cellText(c)) columns.push({ name: cellText(c), col: j }); });
  // the first region ends at 2 blank rows in a row; each later block after 2 blank rows counts as one more region
  const data = []; const subtotals = []; let blank = 0; let regions = 1;
  for (let i = h + 1; i < rows.length; i++) {
    const f = filled(rows[i]);
    if (!f.length) { blank++; continue; }
    if (blank >= 2) regions++;
    blank = 0;
    if (regions > 1) continue;
    const first = fold(cellText(f[0]));
    const row = { line: i + 1, cells: Object.fromEntries(columns.map((c) => [c.name, rows[i][c.col] ?? null])) };
    if (SUBTOTAL.test(first) && f[0].t === 's') subtotals.push(row); else data.push(row);
  }
  return { ...base, table: true, header_line: h + 1, caption, columns, data, subtotals, regions };
}

function translate(formula, t, bySheet) {
  // A2 / $A$2 on the same row → [Header]; 'Sheet'!E:E → Sheet[Header]
  return String(formula)
    .replace(/(?:'((?:[^']|'')+)'|([A-Za-z0-9_.]+))!\$?([A-Z]{1,3}):\$?([A-Z]{1,3})/g, (m, q, plain, c1, c2) => {
      const sh = (q ?? plain).replace(/''/g, "'"); const other = bySheet.get(sh);
      const col = other?.columns.find((c) => colName(c.col + 1) === c1);
      return col && c1 === c2 ? `${sh}[${col.name}]` : m;
    })
    .replace(/(?<![A-Za-z!'])\$?([A-Z]{1,3})\$?(\d+)(?![\d(])/g, (m, c) => { const col = t.columns.find((x) => colName(x.col + 1) === c); return col ? `[${col.name}]` : m; });
}
const sheetsIn = (formula) => [...String(formula).matchAll(/(?:'((?:[^']|'')+)'|([A-Za-z0-9_.]+))!/g)].map((m) => (m[1] ?? m[2]).replace(/''/g, "'"));

/**
 * raw: output of tablesFromWorkbook / tablesFromCsv. opts.features: readXlsx().features (xlsx only).
 * Returns { model, findings, questions, routing_plan, summary }.
 */
export function buildModel(raw, { source = {}, features = null } = {}) {
  if (!Array.isArray(raw) || !raw.length) throw err('NO_DATA', 'File không có sheet / bảng nào');
  const findings = [];
  const add_ = (level, code, ref, message, action) => findings.push({ level, code, ref, message, action });
  const tables = raw.filter((t) => t.table);
  for (const t of raw.filter((x) => !x.table)) add_('info', 'NOT_TABLE', t.name, `Sheet "${t.name}": ${t.reason} — không coi là bảng dữ liệu`, 'Nội dung ghi chú đưa vào tài liệu nghiệp vụ nếu cần');
  if (!tables.length) throw err('NO_TABLE', 'Không tìm thấy bảng nào (cần một dòng tiêu đề có từ 2 cột chữ trở lên, bên dưới có dữ liệu)');
  const bySheet = new Map(tables.map((t) => [t.sheet, t]));

  // 1. columns
  for (const t of tables) {
    const h0 = fold(t.name);
    const role = ROLES.find((r) => r.words.some((w) => ` ${h0} `.includes(` ${w} `))) ?? ROLES.find((r) => t.columns.some((c) => r.words.some((w) => ` ${fold(c.name)} `.includes(` ${w} `))));
    t.role = role?.id ?? 'khac';
    if (t.hidden) add_('warning', 'HIDDEN_SHEET', t.name, `Sheet "${t.name}" đang ẩn — có thể là tham số người dùng không thấy`, 'Hỏi người dùng sheet ẩn dùng để làm gì');
    if (t.regions > 1) add_('warning', 'MULTI_REGION', t.name, `Sheet "${t.name}": có ${t.regions} vùng dữ liệu cách nhau từ 2 dòng trống — chỉ phân tích vùng đầu`, 'Tách mỗi bảng ra một sheet, hoặc để excel-to-anything tách vùng');
    for (const col of t.columns) {
      const h = fold(col.name);
      const vals = t.data.map((r) => ({ line: r.line, c: r.cells[col.name] })).filter((x) => cellText(x.c) !== '');
      col.filled = vals.length; col.distinct = new Set(vals.map((x) => cellText(x.c))).size;
      col.formulas = vals.filter((x) => x.c.f).length;
      const hk = headerKind(h);
      const nums = vals.filter((x) => x.c.t === 'n'); const dates = vals.filter((x) => x.c.t === 'd');
      const textNums = vals.filter((x) => x.c.t === 's' && parseAmount(x.c.v).value !== null && !parseAmount(x.c.v).error);
      const textDates = vals.filter((x) => x.c.t === 's' && parseDate(x.c.v));
      if (hk) col.kind = hk;
      else if (vals.length && (dates.length + textDates.length) * 2 > vals.length && dates.length + textDates.length > 0) col.kind = 'ngay';
      else if (vals.length && (nums.length + textNums.length) * 2 > vals.length && nums.length + textNums.length > 0) col.kind = numKind(h);
      else col.kind = 'chu';
      if (col.kind === 'ngay' && t.source === 'xlsx' && textDates.length) add_('warning', 'DATE_AS_TEXT', `${t.name}!${textDates.map((x) => x.c.ref).join(',')}`, `${t.name}[${col.name}]: ${textDates.length} ô ngày gõ dạng chữ (${textDates.map((x) => `${x.c.ref} "${x.c.v}"`).join(', ')}) — Excel không coi là ngày, lọc / sắp xếp sai`, 'Sửa thành ô ngày, hoặc ghi rõ định dạng khi chuyển dữ liệu');
      if (['tien', 'so-luong', 'so'].includes(col.kind) && t.source === 'xlsx' && textNums.length) add_('warning', 'NUMBER_AS_TEXT', `${t.name}!${textNums.map((x) => x.c.ref).join(',')}`, `${t.name}[${col.name}]: ${textNums.length} ô số lưu dạng chữ (${textNums.map((x) => `${x.c.ref} "${x.c.v}"`).join(', ')}) — công thức SUM bỏ qua các ô này`, 'Sửa thành ô số trước khi chuyển dữ liệu');
      if (col.kind === 'mst') { const bad = vals.filter((x) => !/^\d{10}(-\d{3})?$/.test(cellText(x.c))); if (bad.length) add_('warning', 'MST_FORMAT', `${t.name}!${bad.map((x) => x.c.ref).join(',')}`, `${t.name}[${col.name}]: ${bad.length} MST không đủ 10 hoặc 13 chữ số (${bad.map((x) => `${x.c.ref} "${x.c.v}"`).join(', ')})`, 'Kiểm lại MST; ứng dụng sẽ từ chối MST sai dạng'); }
      if (col.formulas * 2 >= Math.max(1, vals.length) && col.formulas) {
        col.computed = true;
        const first = vals.find((x) => x.c.f);
        col.formula = first.c.f; col.rule = translate(first.c.f, t, bySheet);
        col.depends_on = [...new Set(sheetsIn(first.c.f))].filter((s) => s !== t.sheet);
        const typed = vals.filter((x) => !x.c.f);
        if (typed.length) add_('warning', 'FORMULA_OVERWRITTEN', `${t.name}!${typed.map((x) => x.c.ref).join(',')}`, `${t.name}[${col.name}]: cột tính bằng công thức nhưng ${typed.length} ô gõ số tay (${typed.map((x) => x.c.ref).join(', ')})`, 'Hỏi người dùng ô gõ tay là ngoại lệ có chủ đích hay lỗi');
      }
    }
    t.identity = t.columns.find((c) => c.kind === 'ma') ?? null;
    const others = t.columns.filter((c) => c !== t.identity);
    t.derived = others.length > 0 && others.filter((c) => c.computed && c.depends_on?.length).length * 2 >= others.length;
  }

  // 2. keys and document lines
  for (const t of tables) {
    const id = t.identity; if (!id) continue;
    const seen = new Map();
    for (const r of t.data) { const v = cellText(r.cells[id.name]); if (v) { if (!seen.has(v)) seen.set(v, []); seen.get(v).push(r.line); } }
    const dups = [...seen].filter(([, l]) => l.length > 1);
    if (id.filled === t.data.length && !dups.length) { id.key = true; continue; }
    if (ROLE[t.role]?.master) add_('error', 'DUP_KEY', `${t.name}[${id.name}]`, `${t.name}[${id.name}]: mã trùng ${dups.map(([v, l]) => `${v} (dòng ${l.join(', ')})`).join('; ')}${id.filled < t.data.length ? `; ${t.data.length - id.filled} dòng trống mã` : ''} — danh mục cần mỗi mã một dòng`, 'Người dùng chọn dòng đúng hoặc đổi mã; không tự gộp');
    else if (dups.length) { t.lines = true; add_('info', 'DOC_LINES', `${t.name}[${id.name}]`, `${t.name}: một ${id.name} có nhiều dòng (${dups.length} chứng từ) — trong ứng dụng là chứng từ + dòng chi tiết`, 'Xác nhận cột nào thuộc chứng từ, cột nào thuộc dòng'); }
  }

  // 3. references to master tables
  const masters = tables.filter((t) => ROLE[t.role]?.master && t.identity);
  const keyset = new Map(masters.map((m) => [m, new Set(m.data.map((r) => cellText(r.cells[m.identity.name])).filter(Boolean))]));
  const refs = [];
  for (const t of tables) for (const col of t.columns) {
    if (!['ma', 'chu'].includes(col.kind) || (ROLE[t.role]?.master && col === t.identity)) continue;
    const V = [...new Set(t.data.map((r) => cellText(r.cells[col.name])).filter(Boolean))];
    if (!V.length) continue;
    const hits = masters.filter((m) => m !== t).map((m) => ({ m, in: V.filter((v) => keyset.get(m).has(v)) })).filter((x) => x.in.length).sort((a, b) => b.in.length - a.in.length);
    if (!hits.length) continue;
    const best = hits[0];
    const union = new Set(hits.flatMap((x) => x.in));
    const orphans = V.filter((v) => !union.has(v));
    if (best.in.length * 2 < V.length && !(hits.length > 1 && union.size * 2 >= V.length)) continue;
    if (best.in.length < V.length && hits.length > 1 && hits[1].in.length) {
      const targets = hits.filter((x) => x.in.length);
      refs.push({ from: t.name, column: col.name, to: targets.map((x) => x.m.name), key: targets.map((x) => x.m.identity.name), poly: true, orphans });
      add_('warning', 'POLY_REF', `${t.name}[${col.name}]`, `${t.name}[${col.name}] trỏ tới nhiều bảng: ${targets.map((x) => `${x.m.name} (${x.in.join(', ')})`).join('; ')} — ứng dụng cần biết từng dòng là loại đối tượng nào`, 'Tách thành hai cột, hoặc thêm cột loại đối tượng');
    } else refs.push({ from: t.name, column: col.name, to: [best.m.name], key: [best.m.identity.name], poly: false, orphans });
    if (orphans.length) {
      const lines = t.data.filter((r) => orphans.includes(cellText(r.cells[col.name]))).map((r) => r.line);
      add_('error', 'REF_ORPHAN', `${t.name}[${col.name}]`, `${t.name}[${col.name}]: ${orphans.join(', ')} không có trong ${hits.map((x) => x.m.name).join(' / ')} (dòng ${lines.join(', ')})`, 'Thêm vào danh mục hoặc sửa mã; chuyển dữ liệu sẽ bị từ chối');
    }
  }

  // 4. derived tables, subtotal rows, totals
  for (const t of tables) {
    if (t.derived) add_('info', 'DERIVED_TABLE', t.name, `${t.name}: các cột ${t.columns.filter((c) => c.computed).map((c) => c.name).join(', ')} tính từ sheet ${[...new Set(t.columns.flatMap((c) => c.depends_on ?? []))].join(', ')} — trong ứng dụng là báo cáo, không nhập như dữ liệu`, 'Xác nhận; chỉ chuyển cột gõ tay (vd tồn đầu)');
    t.totals = [];
    for (const col of t.columns.filter((c) => c.kind === 'tien' && isTotalColumn(fold(c.name)))) {
      let sum = ZERO; let ok = true;
      for (const r of t.data) { const c = r.cells[col.name]; const s = cellText(c); if (!s) continue; const v = c.t === 'n' ? (isDecString(s) ? dec(s) : null) : parseAmount(s).value; if (v === null) ok = false; else sum = add(sum, v); }
      t.totals.push({ column: col.name, rows: t.data.length, sum: ok ? str(sum) : null });
    }
    for (const r of t.subtotals) {
      const label = Object.values(r.cells).map(cellText).find(Boolean);
      const checks = t.totals.map((tt) => ({ tt, c: r.cells[tt.column] })).filter((x) => x.c && x.tt.sum !== null);
      const bad = checks.filter((x) => { const s = cellText(x.c); return !(isDecString(s) && str(dec(s)) === x.tt.sum); });
      add_('warning', 'SUBTOTAL_ROW', `${t.name}!${r.line}`, `${t.name} dòng ${r.line} "${label}" là dòng cộng nằm trong bảng — không chuyển như một dòng dữ liệu${checks.length ? (bad.length ? `; dòng cộng LỆCH: ${bad.map((x) => `${x.tt.column} ${cellText(x.c)} ≠ ${x.tt.sum}`).join('; ')}` : `; khớp tổng ${checks.map((x) => `${x.tt.column} ${x.tt.sum}`).join(', ')}`) : ''}`, 'Trong ứng dụng tổng do báo cáo tính; bỏ dòng này khi chuyển dữ liệu');
    }
  }
  if (features) {
    if (features.macros) add_('warning', 'UNSUPPORTED', 'macro', 'File có macro (VBA) — không chạy, không đọc', 'Mô tả macro làm gì cho người lập tài liệu nghiệp vụ');
    if (features.external_links) add_('warning', 'UNSUPPORTED', 'external-links', `File liên kết tới ${features.external_links} file khác — không mở theo`, 'Đưa kèm các file đó hoặc chép giá trị');
    if (features.pivot_tables) add_('info', 'UNSUPPORTED', 'pivot', `${features.pivot_tables} PivotTable — là báo cáo, không phải dữ liệu`, 'Mô tả báo cáo cần có trong ứng dụng');
    if (features.queries) add_('warning', 'UNSUPPORTED', 'queries', 'File có Power Query / kết nối dữ liệu — không làm mới', 'Cho biết dữ liệu lấy từ đâu');
  }

  // 5. routing plan (draft)
  const appOf = (t) => APPS.find((a) => a.roles.includes(t.role)) ?? null;
  const deps = [];
  for (const r of refs) for (const to of r.to) deps.push({ from: r.from, to, via: `${r.from}[${r.column}]` });
  for (const t of tables) for (const c of t.columns) for (const s of c.depends_on ?? []) if (bySheet.has(s)) deps.push({ from: t.name, to: s, via: `${t.name}[${c.name}] = ${c.rule}` });
  const apps = APPS.map((a) => ({ name: a.name, kit: a.kit, tables: tables.filter((t) => appOf(t) === a).map((t) => t.name), publishes: [], consumes: [] })).filter((a) => a.tables.length);
  const byName = new Map(apps.map((a) => [a.name, a]));
  const tbl = new Map(tables.map((t) => [t.name, t]));
  for (const d of deps) {
    const A = appOf(tbl.get(d.from)); const B = appOf(tbl.get(d.to));
    if (!A || !B || A === B) continue;
    const ev = EVENTS[tbl.get(d.to).role]; if (!ev) continue;
    const pub = byName.get(B.name); const con = byName.get(A.name);
    if (!pub.publishes.some((p) => p.event === ev[0])) pub.publishes.push({ event: ev[0], when: ev[1] });
    const have = con.consumes.find((c) => c.event === ev[0]);
    if (have) { if (!have.does.includes(d.via)) have.does += `; ${d.via}`; } else con.consumes.push({ event: ev[0], from: B.name, does: `nhận ${d.to} qua sự kiện thay vì đọc bảng của ${B.name}: ${d.via}` });
  }
  for (const a of apps) { a.publishes.sort((x, y) => x.event.localeCompare(y.event)); a.consumes.sort((x, y) => x.event.localeCompare(y.event)); if (!a.publishes.length) delete a.publishes; if (!a.consumes.length) delete a.consumes; }
  const unrouted = tables.filter((t) => !appOf(t));
  const routing_plan = {
    schema: ROUTING_SCHEMA,
    note: `DỰ THẢO do awesome-ke-toan/excel-to-erp lập từ ${source.name ?? 'workbook'} — người dùng duyệt trước khi chạy excel-to-anything. Mỗi bảng một ứng dụng sở hữu; ứng dụng khác chỉ nhận qua sự kiện. Kế toán ghi sổ qua cổng ghi sổ của kit kế toán, không suy bút toán từ cột SUMIFS.${unrouted.length ? ` Chưa xếp: ${unrouted.map((t) => t.name).join(', ')}.` : ''}`,
    apps,
  };

  // 6. questions only the user can answer
  const questions = [];
  const q = (level, about, text) => questions.push({ id: `Q${questions.length + 1}`, level, about, text });
  for (const f of findings.filter((x) => x.code === 'DUP_KEY' || x.code === 'REF_ORPHAN')) q('cao', f.ref, `${f.message}. Dòng nào đúng / mã nào cần thêm?`);
  for (const f of findings.filter((x) => x.code === 'POLY_REF')) q('cao', f.ref, `${f.ref}: mỗi dòng là khách hàng hay nhà cung cấp? Ứng dụng cần cột loại đối tượng.`);
  const roles = new Set(tables.map((t) => t.role));
  if (roles.has('mua-hang') || roles.has('ton-kho')) q('cao', 'giá vốn', 'Giá vốn hàng xuất tính theo phương pháp nào (bình quân cuối kỳ, bình quân tức thời, nhập trước xuất trước…)? Skill không chọn; "nhập − xuất" trong Excel không phải phương pháp tính giá.');
  const taxCol = tables.flatMap((t) => t.columns.filter((c) => /thue|vat|gtgt/.test(fold(c.name))).map((c) => `${t.name}[${c.name}]`));
  if (roles.has('ban-hang')) q('cao', 'thuế GTGT', taxCol.length ? `Cột ${taxCol.join(', ')} ghi thuế — thuế suất từng mặt hàng lấy theo nguồn nào, ai xác nhận?` : 'Sổ không có cột thuế suất / tiền thuế. Thuế suất GTGT từng mặt hàng lấy từ đâu, ai xác nhận? Skill không điền thuế suất.');
  for (const t of tables.filter((x) => x.derived)) { const open = t.columns.filter((c) => !c.computed && c !== t.identity); q('cao', t.name, `${t.name} tính từ sheet khác. ${open.length ? `Cột gõ tay ${open.map((c) => c.name).join(', ')} là số dư đầu kỳ tại ngày nào?` : 'Bảng chỉ có cột tính — xác nhận không chuyển như dữ liệu.'}`); }
  for (const t of tables.filter((x) => x.lines)) q('vua', t.name, `${t.name}: cột nào thuộc chứng từ (ngày, ${t.identity.name}, đối tượng), cột nào thuộc từng dòng (mặt hàng, số lượng, đơn giá)?`);
  for (const t of unrouted) q('vua', t.name, `${t.name} (${ROLE[t.role]?.label ?? 'chưa rõ loại'}): thuộc ứng dụng nào, hay là tham số cấu hình?`);
  if (tables.some((t) => t.columns.some((c) => /(^| )tk( |$)|tai khoan/.test(fold(c.name))))) q('cao', 'tài khoản', 'Sổ có cột tài khoản kế toán — hệ thống tài khoản theo chế độ nào, ai xác nhận? Skill không gán tài khoản.');
  q('vua', 'phân quyền', `Ai được lập, duyệt, sửa, hủy ${tables.filter((t) => !ROLE[t.role]?.master && t.role !== 'cai-dat' && !t.derived).map((t) => t.name).join(', ') || 'chứng từ'}? Excel không cho biết điều này.`);

  // model
  const model = tables.map((t) => ({
    name: t.name, sheet: t.sheet, role: t.role, role_label: ROLE[t.role]?.label ?? 'Chưa rõ', hidden: t.hidden, caption: t.caption, header_line: t.header_line,
    rows: t.data.length, subtotal_rows: t.subtotals.map((r) => r.line), regions: t.regions, document_lines: !!t.lines, derived: t.derived, app: appOf(t)?.name ?? null,
    columns: t.columns.map((c) => ({ name: c.name, col: colName(c.col + 1), kind: c.kind, filled: c.filled, distinct: c.distinct, ...(c.key ? { key: true } : {}), ...(c.computed ? { computed: true, rule: c.rule, formula: c.formula } : {}), ...(refs.find((r) => r.from === t.name && r.column === c.name) ? { refers_to: refs.find((r) => r.from === t.name && r.column === c.name).to.map((n, i) => `${n}[${refs.find((r) => r.from === t.name && r.column === c.name).key[i]}]`) } : {}) })),
    totals: t.totals,
  }));
  const lv = { error: 0, warning: 1, info: 2 };
  findings.sort((a, b) => lv[a.level] - lv[b.level] || a.code.localeCompare(b.code) || String(a.ref).localeCompare(String(b.ref), 'vi'));
  const count = (l) => findings.filter((f) => f.level === l).length;
  return {
    schema: SCHEMA,
    source,
    summary: {
      sheets: raw.length, tables: tables.length, not_tables: raw.length - tables.length, rows: tables.reduce((s, t) => s + t.data.length, 0),
      references: refs.length, computed_columns: tables.reduce((s, t) => s + t.columns.filter((c) => c.computed).length, 0), apps: apps.length, unrouted: unrouted.length,
      questions: questions.length, questions_high: questions.filter((x) => x.level === 'cao').length,
      errors: count('error'), warnings: count('warning'), infos: count('info'),
      ready_for_e2a: count('error') === 0,
    },
    model, references: refs, findings, questions, routing_plan,
    next: 'Người dùng sửa lỗi, trả lời câu hỏi, duyệt routing-plan.json; sau đó: npx -y github:hoanganh8389/excel-to-anything draft <file.xlsx> --routing routing-plan.json --out .excel-to-anything',
    note: 'Dự thảo. Skill không dựng ứng dụng, không chuyển dữ liệu, không gửi file đi đâu; không chọn phương pháp giá vốn, thuế suất hay tài khoản.',
  };
}
