// duplicate-invoice-check core: invoice lists (CSV exports, or e-invoice XML / ZIP) → duplicates inside
// each list and, given two lists (e.g. tax portal vs purchase book), what matches, what differs and what
// is missing on either side. Read-only: never deletes a row, never picks which copy is "right".
import { parseCsv, toRecords, pickColumn, fold } from './_lib/csv.mjs';
import { parseAmount, add, sub, str, abs, cmp, ZERO, dec } from './_lib/decimal.mjs';
import { parseDate } from './_lib/vndate.mjs';
import { readDocument } from './_lib/einvoice.mjs';
import { expandInputs } from './_lib/einvoice-files.mjs';

export const SCHEMA = 'awesome-ke-toan/duplicate-invoice-check-result@1';

export const ALIASES = {
  form_no: ['Ký hiệu mẫu số', 'Mẫu số', 'Mẫu số HĐ', 'KHMSHDon', 'Form'],
  series: ['Ký hiệu hóa đơn', 'Ký hiệu HĐ', 'Ký hiệu', 'KHHDon', 'Serial', 'Series'],
  number: ['Số hóa đơn', 'Số HĐ', 'SHDon', 'Invoice number', 'Invoice no'],
  date: ['Ngày lập', 'Ngày hóa đơn', 'Ngày HĐ', 'Ngày lập hóa đơn', 'NLap', 'Invoice date', 'Ngày'],
  seller_tax: ['MST người bán', 'Mã số thuế người bán', 'MST NCC', 'MST nhà cung cấp', 'MST bên bán', 'Seller tax code'],
  seller_name: ['Tên người bán', 'Tên NCC', 'Tên nhà cung cấp', 'Người bán', 'Seller'],
  buyer_tax: ['MST người mua', 'Mã số thuế người mua', 'MST khách hàng', 'MST bên mua', 'Buyer tax code'],
  buyer_name: ['Tên người mua', 'Tên khách hàng', 'Người mua', 'Buyer'],
  total: ['Tổng tiền thanh toán', 'Tổng thanh toán', 'Tổng tiền', 'Tổng cộng', 'Total'],
  status: ['Trạng thái hóa đơn', 'Trạng thái', 'Tính chất hóa đơn', 'Loại hóa đơn', 'Status'],
  order_ref: ['Mã đơn hàng', 'Mã đơn', 'Số đơn hàng', 'Order ID', 'Order'],
  voucher: ['Số chứng từ', 'Số CT', 'Chứng từ'],
};

// Words seen in status columns. Matching is on folded text; anything unknown counts as a normal invoice.
const CANCELLED = /\b(huy|da huy|xoa bo|bi xoa bo|cancel)/;
const REPLACED = /\b(bi thay the|da bi thay the|replaced)\b/;
const ADJUST = /\b(dieu chinh|thay the|adjust|replace)/;

export const normTax = (s) => String(s ?? '').replace(/[\s.]/g, '').toUpperCase();
export const normNumber = (s) => { const t = String(s ?? '').trim().toUpperCase().replace(/\s/g, ''); return /^\d+$/.test(t) ? String(BigInt(t)) : t; };
/** Some exports glue the form number to the series ("1C26TAA"). Series under Circular 78 is 6 characters. */
export function normSeries(formRaw, seriesRaw) {
  let form = String(formRaw ?? '').trim().replace(/^0+(?=\d)/, '');
  let series = String(seriesRaw ?? '').trim().toUpperCase().replace(/\s/g, '');
  let note = null;
  const m = /^(\d)([A-Z]\d{2}[A-Z]{3})$/.exec(series);
  if (m && (!form || form === m[1])) { note = `Ký hiệu "${seriesRaw}" được tách thành mẫu số ${m[1]} + ký hiệu ${m[2]}`; form = m[1]; series = m[2]; }
  return { form, series, note };
}

function rowStatus(raw) {
  const f = fold(raw);
  if (!f) return 'binh-thuong';
  if (REPLACED.test(f)) return 'bi-thay-the';
  if (CANCELLED.test(f)) return 'da-huy';
  if (ADJUST.test(f)) return 'dieu-chinh-thay-the';
  return 'binh-thuong';
}

/** One CSV list → rows. */
function readCsvList(text, file, issues) {
  const { header, records } = toRecords(parseCsv(text.replace(/^﻿/, '')));
  const col = Object.fromEntries(Object.entries(ALIASES).map(([k, a]) => [k, pickColumn(header, a)]));
  if (!col.number || !col.series) {
    issues.push({ code: 'COLUMN_NOT_FOUND', severity: 'error', file, message: `${file}: cần ít nhất cột Số hóa đơn và Ký hiệu — thấy: ${header.join(', ')}` });
    return { rows: [], columns: col };
  }
  if (!col.seller_tax) issues.push({ code: 'NO_SELLER_TAX_CODE', severity: 'warning', file, message: `${file}: không có cột MST người bán — khóa chỉ gồm mẫu số + ký hiệu + số (dễ trùng nhầm giữa các người bán)` });
  const rows = [];
  for (const r of records) {
    if (!String(r[col.number] ?? '').trim() && !String(r[col.series] ?? '').trim()) continue;
    const s = normSeries(col.form_no ? r[col.form_no] : '', r[col.series]);
    const d = col.date ? parseDate(r[col.date]) : null;
    if (col.date && String(r[col.date] ?? '').trim() && !d) issues.push({ code: 'BAD_DATE', severity: 'warning', file, line: r._line, message: `${file} dòng ${r._line}: ngày "${r[col.date]}" không đọc được` });
    let total = null;
    if (col.total && String(r[col.total] ?? '').trim()) {
      const a = parseAmount(r[col.total]);
      if (a.error) issues.push({ code: 'BAD_NUMBER', severity: 'warning', file, line: r._line, message: `${file} dòng ${r._line}: ${a.error}` });
      else total = a.value;
    }
    rows.push({
      file, line: r._line, ref: `${file}:${r._line}`,
      seller_tax: col.seller_tax ? normTax(r[col.seller_tax]) : '', seller_name: col.seller_name ? r[col.seller_name] : '',
      buyer_tax: col.buyer_tax ? normTax(r[col.buyer_tax]) : '',
      form: s.form, series: s.series, number: normNumber(r[col.number]), raw: `${r[col.form_no] ?? ''}|${r[col.series]}|${r[col.number]}`,
      date: d?.iso ?? null, day: d?.day ?? null, total, status: rowStatus(col.status ? r[col.status] : ''), status_raw: col.status ? r[col.status] : '',
      order_ref: col.order_ref ? String(r[col.order_ref] ?? '').trim() : '', voucher: col.voucher ? r[col.voucher] : '', note: s.note,
    });
  }
  return { rows, columns: Object.fromEntries(Object.entries(col).filter(([, v]) => v)) };
}

/** XML / ZIP / JSON invoices → rows (same shape). */
function readInvoiceFiles(items, issues) {
  const { docs, skipped } = expandInputs(items);
  for (const s of skipped) issues.push({ ...s, file: s.file });
  const rows = [];
  for (const d of docs) {
    for (const inv of readDocument(d.data, { file: d.file })) {
      if (!inv.invoice) { issues.push({ code: inv.issues[0]?.code ?? 'UNREADABLE', severity: 'error', file: d.file, message: `${d.file}: ${inv.issues[0]?.message ?? 'không đọc được'}` }); continue; }
      const s = normSeries(inv.invoice.form_no, inv.invoice.series);
      rows.push({
        file: d.file, line: null, ref: d.file, seller_tax: normTax(inv.seller?.tax_code), seller_name: inv.seller?.name ?? '', buyer_tax: normTax(inv.buyer?.tax_code),
        form: s.form, series: s.series, number: normNumber(inv.invoice.number), raw: `${inv.invoice.form_no}|${inv.invoice.series}|${inv.invoice.number}`,
        date: inv.invoice.issue_date, day: inv.invoice.issue_date ? parseDate(inv.invoice.issue_date)?.day ?? null : null,
        total: inv.totals?.total_payable ? dec(inv.totals.total_payable) : null, status: inv.invoice.status_flag ? 'dieu-chinh-thay-the' : 'binh-thuong', status_raw: inv.invoice.status_flag ? `TCHDon=${inv.invoice.status_flag}` : '',
        order_ref: '', voucher: '', note: s.note,
      });
    }
  }
  return rows;
}

/** items: [{ name, data }] for one side → { rows, columns } */
export function readList(items, issues) {
  const rows = []; const columns = {};
  const xmlish = [];
  for (const it of items) {
    if (/\.csv$/i.test(it.name)) { const r = readCsvList(it.data.toString('utf8'), it.name, issues); rows.push(...r.rows); columns[it.name] = r.columns; }
    else xmlish.push(it);
  }
  if (xmlish.length) rows.push(...readInvoiceFiles(xmlish, issues));
  return { rows, columns };
}

const keyOf = (r) => [r.seller_tax, r.form, r.series, r.number].join('|');
const label = (r) => `${r.seller_tax || '?'} ${r.form}${r.series}/${r.number}`;

/** Duplicates inside one list. Marks every later copy of a key (`r.copyOf`); the first stays the representative. */
export function findDuplicates(rows, side, toleranceVnd) {
  const findings = [];
  const byKey = new Map();
  for (const r of rows) (byKey.get(keyOf(r)) ?? byKey.set(keyOf(r), []).get(keyOf(r))).push(r);
  for (const [key, group] of byKey) {
    if (group.length < 2) continue;
    const first = group[0];
    for (const r of group.slice(1)) r.copyOf = first.ref;
    const totals = new Set(group.map((r) => (r.total === null ? 'null' : String(r.total))));
    const sameAmount = totals.size === 1;
    findings.push({ code: sameAmount ? 'DUPLICATE_EXACT' : 'DUPLICATE_KEY_AMOUNT_DIFFERS', severity: 'error', side, key, refs: group.map((r) => r.ref),
      message: sameAmount ? `Hóa đơn ${label(first)} có ${group.length} dòng cùng số tiền — nhập trùng; chỉ giữ một` : `Hóa đơn ${label(first)} có ${group.length} dòng nhưng số tiền khác nhau (${group.map((r) => (r.total === null ? '?' : str(r.total))).join(' / ')}) — có thể gõ sai số hóa đơn ở một dòng` });
  }
  const reps = rows.filter((r) => !r.copyOf);
  // same seller + same number + same total, different series/form → likely the same invoice typed with another series
  const soft = new Map();
  for (const r of reps) if (r.total !== null && r.seller_tax) { const k = [r.seller_tax, r.number, String(r.total)].join('|'); (soft.get(k) ?? soft.set(k, []).get(k)).push(r); }
  for (const g of soft.values()) if (g.length > 1) findings.push({ code: 'DUPLICATE_SUSPECTED', severity: 'warning', side, key: keyOf(g[0]), refs: g.map((r) => r.ref), message: `Nghi trùng: cùng người bán, số ${g[0].number}, cùng số tiền ${str(g[0].total)} nhưng khác ký hiệu (${g.map((r) => r.form + r.series).join(' / ')}) — kiểm tra bản gốc` });
  // two different invoices for one order (e.g. the marketplace and the shop both issued)
  const byOrder = new Map();
  for (const r of reps) if (r.order_ref && r.status === 'binh-thuong') (byOrder.get(r.order_ref) ?? byOrder.set(r.order_ref, []).get(r.order_ref)).push(r);
  for (const [order, g] of byOrder) if (g.length > 1) findings.push({ code: 'DUPLICATE_ORDER_REF', severity: 'warning', side, key: order, refs: g.map((r) => r.ref), message: `Đơn hàng ${order} có ${g.length} hóa đơn khác nhau (${g.map(label).join(', ')}) — kiểm tra có phải vừa sàn xuất vừa cửa hàng xuất không` });
  return findings;
}

/** Two lists → one status per key. */
export function compareLists(a, b, toleranceVnd) {
  const tol = dec(String(toleranceVnd));
  const ra = new Map(a.filter((r) => !r.copyOf).map((r) => [keyOf(r), r]));
  const rb = new Map(b.filter((r) => !r.copyOf).map((r) => [keyOf(r), r]));
  const pairs = [];
  const findings = [];
  for (const [k, x] of ra) {
    const y = rb.get(k);
    if (!y) { pairs.push({ key: k, status: 'chi-co-o-a', a: x, b: null }); continue; }
    let status = 'khop';
    if ((x.status === 'da-huy' || x.status === 'bi-thay-the') && y.status !== x.status) {
      status = 'huy-van-ghi'; findings.push({ code: 'BOOKED_CANCELLED', severity: 'error', side: 'a-b', key: k, refs: [x.ref, y.ref], message: `Hóa đơn ${label(x)} ở danh sách A có trạng thái "${x.status_raw}" nhưng vẫn có ở danh sách B — kiểm tra, không dùng để khấu trừ / ghi nhận` });
    } else if (x.total !== null && y.total !== null && cmp(abs(sub(x.total, y.total)), tol) > 0) {
      status = 'lech-tien'; findings.push({ code: 'AMOUNT_MISMATCH', severity: 'error', side: 'a-b', key: k, refs: [x.ref, y.ref], message: `Hóa đơn ${label(x)}: A ${str(x.total)} ≠ B ${str(y.total)} (lệch ${str(sub(y.total, x.total))})` });
    }
    pairs.push({ key: k, status, a: x, b: y });
  }
  for (const [k, y] of rb) if (!ra.has(k)) pairs.push({ key: k, status: 'chi-co-o-b', a: null, b: y });
  // Suggestions for the unmatched: same seller + number (series typed differently), or same seller + date + total.
  const onlyA = pairs.filter((p) => p.status === 'chi-co-o-a');
  const onlyB = pairs.filter((p) => p.status === 'chi-co-o-b');
  for (const p of onlyA) {
    const x = p.a;
    const near = onlyB.filter((q) => q.b.seller_tax === x.seller_tax && (q.b.number === x.number || (x.total !== null && q.b.total === x.total && x.day !== null && q.b.day === x.day)));
    if (near.length) { p.suggestion = near.map((q) => q.b.ref); for (const q of near) q.suggestion = [...(q.suggestion ?? []), x.ref]; }
  }
  for (const p of onlyA) if (p.a.status !== 'da-huy' && p.a.status !== 'bi-thay-the') findings.push({ code: 'MISSING_IN_B', severity: 'warning', side: 'a-b', key: p.key, refs: [p.a.ref], message: `Hóa đơn ${label(p.a)} có ở A, không có ở B${p.suggestion ? ` — gần giống ${p.suggestion.join(', ')} (kiểm tra gõ sai ký hiệu/số)` : ''}` });
  for (const p of onlyB) findings.push({ code: 'MISSING_IN_A', severity: 'warning', side: 'a-b', key: p.key, refs: [p.b.ref], message: `Hóa đơn ${label(p.b)} có ở B, không có ở A${p.suggestion ? ` — gần giống ${p.suggestion.join(', ')} (kiểm tra gõ sai ký hiệu/số)` : ''}` });
  return { pairs, findings };
}

const sumTotals = (rows) => add(ZERO, ...rows.map((r) => r.total ?? ZERO));

/**
 * a, b: [{ name, data }] (b optional). opts: { nameA, nameB, toleranceVnd }
 */
export function check(a, b = null, { nameA = 'A', nameB = 'B', toleranceVnd = '1' } = {}) {
  const issues = [];
  const A = readList(a, issues);
  const B = b ? readList(b, issues) : null;
  const split = [...A.rows, ...(B?.rows ?? [])].filter((r) => r.note);
  const notes = split.length ? [`${split.length} dòng có ký hiệu ghép mẫu số (ví dụ ${split[0].note.replace(/^Ký hiệu /, '')}) — đã tách để so khớp`] : [];
  const findings = [...findDuplicates(A.rows, 'a', toleranceVnd), ...(B ? findDuplicates(B.rows, 'b', toleranceVnd) : [])];
  let cmpRes = null;
  if (B) { cmpRes = compareLists(A.rows, B.rows, toleranceVnd); findings.push(...cmpRes.findings); }

  const count = (rows) => ({ rows: rows.length, duplicate_copies: rows.filter((r) => r.copyOf).length, distinct_invoices: rows.filter((r) => !r.copyOf).length });
  let reconciliation = null; let invariants = { every_row_counted_once: true };
  if (cmpRes) {
    const by = (s) => cmpRes.pairs.filter((p) => p.status === s);
    const statusCount = Object.fromEntries(['khop', 'lech-tien', 'huy-van-ghi', 'chi-co-o-a', 'chi-co-o-b'].map((s) => [s, by(s).length]));
    // Totals over distinct invoices (copies excluded). A − B = only-in-A − only-in-B + Σ(A − B) over pairs found in both.
    const ta = sumTotals(A.rows.filter((r) => !r.copyOf)); const tb = sumTotals(B.rows.filter((r) => !r.copyOf));
    const onlyA = sumTotals(by('chi-co-o-a').map((p) => p.a)); const onlyB = sumTotals(by('chi-co-o-b').map((p) => p.b));
    const both = cmpRes.pairs.filter((p) => p.a && p.b);
    const pairDiff = add(ZERO, ...both.map((p) => sub(p.a.total ?? ZERO, p.b.total ?? ZERO)));
    reconciliation = { status_count: statusCount, total_a: str(ta), total_b: str(tb), difference: str(sub(ta, tb)), only_in_a: str(onlyA), only_in_b: str(onlyB), amount_differences_in_matched: str(pairDiff), unexplained: str(sub(sub(ta, tb), add(sub(onlyA, onlyB), pairDiff))) };
    const inPairsA = new Set(cmpRes.pairs.filter((p) => p.a).map((p) => p.a.ref)); const inPairsB = new Set(cmpRes.pairs.filter((p) => p.b).map((p) => p.b.ref));
    invariants = {
      every_row_counted_once: A.rows.every((r) => (r.copyOf ? !inPairsA.has(r.ref) : inPairsA.has(r.ref))) && B.rows.every((r) => (r.copyOf ? !inPairsB.has(r.ref) : inPairsB.has(r.ref))),
      difference_explained: reconciliation.unexplained === '0',
    };
  }
  const pub = (r) => r && ({ ref: r.ref, seller_tax: r.seller_tax, seller_name: r.seller_name, form: r.form, series: r.series, number: r.number, date: r.date, total: r.total === null ? null : str(r.total), status: r.status, status_raw: r.status_raw, order_ref: r.order_ref, voucher: r.voucher, copy_of: r.copyOf ?? null });
  const sev = { error: 0, warning: 1, info: 2 };
  return {
    schema: SCHEMA,
    skill: 'duplicate-invoice-check',
    lists: { a: { name: nameA, ...count(A.rows), columns: A.columns }, ...(B ? { b: { name: nameB, ...count(B.rows), columns: B.columns } } : {}) },
    summary: {
      duplicate_groups: findings.filter((f) => f.code.startsWith('DUPLICATE_') && f.severity === 'error').length,
      suspected: findings.filter((f) => f.code === 'DUPLICATE_SUSPECTED' || f.code === 'DUPLICATE_ORDER_REF').length,
      errors: findings.filter((f) => f.severity === 'error').length + issues.filter((i) => i.severity === 'error').length,
    },
    reconciliation,
    invariants,
    method: [
      'Khóa hóa đơn = MST người bán + mẫu số + ký hiệu + số (số bỏ số 0 đầu; ký hiệu dạng "1C26TAA" tách thành mẫu số 1 + C26TAA)',
      'Bản trùng: giữ dòng đầu làm đại diện, các dòng sau được đánh dấu, không xóa',
      'Gợi ý gần khớp (cùng người bán và cùng số, hoặc cùng ngày và cùng tiền) chỉ là gợi ý — không tự ghép',
    ],
    assumptions: notes,
    approval_status: 'not-required: read-only, nothing deleted or posted',
    findings: findings.sort((x, y) => sev[x.severity] - sev[y.severity] || (x.code < y.code ? -1 : x.code > y.code ? 1 : 0)),
    pairs: cmpRes ? cmpRes.pairs.map((p) => ({ key: p.key, status: p.status, a: pub(p.a), b: pub(p.b), suggestion: p.suggestion ?? null })) : null,
    rows_a: A.rows.map(pub),
    rows_b: B ? B.rows.map(pub) : null,
    issues,
  };
}
