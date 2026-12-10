// receivable-aging core: AR ledger (sổ chi tiết công nợ TK 131) or open-invoice list → aging by customer.
// Read-only. Never writes off, never posts a provision, never contacts a customer.
// Money in BigInt (lib/decimal). Allocation of collections: specific invoice when the row says which
// one (column "HĐ áp dụng"), otherwise oldest invoice first (FIFO) — reported as an assumption.
import { parseCsv, toRecords, pickColumn, fold } from './_lib/csv.mjs';
import { parseAmount, add, sub, str, cmp, ZERO, dec } from './_lib/decimal.mjs';
import { parseDate, isoDay, dayIso } from './_lib/vndate.mjs';

export const SCHEMA = 'awesome-ke-toan/receivable-aging-result@1';

export const ALIASES = {
  customer_code: ['Mã KH', 'Mã khách hàng', 'Mã khách', 'Mã đối tượng', 'Mã ĐT', 'Customer code', 'Customer ID'],
  customer_name: ['Tên KH', 'Tên khách hàng', 'Tên khách', 'Tên đối tượng', 'Khách hàng', 'Customer', 'Customer name'],
  date: ['Ngày CT', 'Ngày chứng từ', 'Ngày hạch toán', 'Ngày HĐ', 'Ngày hóa đơn', 'Ngày', 'Date', 'Invoice date'],
  doc: ['Số CT', 'Số chứng từ', 'Số HĐ', 'Số hóa đơn', 'Chứng từ', 'Doc no', 'Invoice no', 'Invoice number'],
  desc: ['Diễn giải', 'Nội dung', 'Description'],
  due: ['Hạn TT', 'Hạn thanh toán', 'Ngày đến hạn', 'Hạn nợ', 'Due date'],
  debit: ['PS Nợ', 'Phát sinh Nợ', 'Nợ', 'Debit'],
  credit: ['PS Có', 'Phát sinh Có', 'Có', 'Credit'],
  apply_to: ['HĐ áp dụng', 'Hóa đơn áp dụng', 'Thanh toán cho HĐ', 'Chứng từ đối trừ', 'Số HĐ đối trừ', 'Applies to'],
  amount: ['Số tiền', 'Giá trị hóa đơn', 'Giá trị', 'Tổng tiền', 'Tổng thanh toán', 'Amount'],
  paid: ['Đã thu', 'Đã thanh toán', 'Số đã thu', 'Paid'],
  balance: ['Còn nợ', 'Còn phải thu', 'Số còn lại', 'Outstanding', 'Balance'],
};

/** Buckets on days past due (as-of date − due date). */
export const BUCKETS = [
  { key: 'chua-den-han', label: 'Chưa đến hạn', max: 0 },
  { key: 'qua-han-1-30', label: 'Quá hạn 1–30 ngày', max: 30 },
  { key: 'qua-han-31-60', label: 'Quá hạn 31–60 ngày', max: 60 },
  { key: 'qua-han-61-90', label: 'Quá hạn 61–90 ngày', max: 90 },
  { key: 'qua-han-91-180', label: 'Quá hạn 91–180 ngày', max: 180 },
  { key: 'qua-han-181-365', label: 'Quá hạn 181–365 ngày', max: 365 },
  { key: 'qua-han-tren-365', label: 'Quá hạn trên 365 ngày', max: Infinity },
];
export const UNKNOWN = { key: 'khong-ro-tuoi', label: 'Không rõ tuổi (số dư đầu kỳ không có chi tiết)' };
const ALL_KEYS = [...BUCKETS.map((b) => b.key), UNKNOWN.key];
export const bucketOf = (days) => (days === null ? UNKNOWN.key : BUCKETS.find((b) => days <= b.max).key);

const isOpening = (desc, doc) => /\b(so du dau|du dau ky|sddk|opening)\b/.test(fold(`${desc ?? ''} ${doc ?? ''}`));

function columns(header) {
  const col = Object.fromEntries(Object.entries(ALIASES).map(([k, a]) => [k, pickColumn(header, a)]));
  const mode = col.debit && col.credit ? 'so-chi-tiet' : (col.amount || col.balance) ? 'hoa-don-con-no' : null;
  return { col, mode };
}

/**
 * text: CSV (UTF-8) of the ledger or open-invoice list.
 * opts: { asOf: 'YYYY-MM-DD' (bắt buộc), termsDays: number|null, controlBalance: string|null, toleranceVnd: '0' }
 */
export function age(text, opts = {}) {
  const issues = [];
  const assumptions = [];
  const asOf = opts.asOf ? parseDate(opts.asOf) : null;
  if (!asOf) throw Object.assign(new Error('Cần ngày tính tuổi nợ (--ngay dd/mm/yyyy), ví dụ ngày cuối kỳ'), { code: 'AS_OF_REQUIRED' });
  const terms = opts.termsDays === null || opts.termsDays === undefined || opts.termsDays === '' ? null : Number(opts.termsDays);
  if (terms !== null && !(Number.isInteger(terms) && terms >= 0 && terms <= 3650)) throw Object.assign(new Error(`Số ngày hạn nợ không hợp lệ: ${opts.termsDays}`), { code: 'BAD_TERMS' });

  const { header, records: rows } = toRecords(parseCsv(text.replace(/^\uFEFF/, '')));
  const { col, mode } = columns(header);
  if (!mode) throw Object.assign(new Error('Không nhận ra file: cần cột PS Nợ + PS Có (sổ chi tiết) hoặc Số tiền / Còn nợ (danh sách hóa đơn còn nợ)'), { code: 'COLUMN_NOT_FOUND' });
  if (!col.customer_code && !col.customer_name) throw Object.assign(new Error('Không thấy cột khách hàng (Mã KH / Tên khách hàng)'), { code: 'COLUMN_NOT_FOUND' });

  // 1. Rows → debit items (tăng nợ) and credits (thu tiền, giảm nợ) per customer.
  const customers = new Map();
  let excludedAfter = 0; let rejected = 0;
  const money = (raw, line, field) => {
    const r = parseAmount(raw);
    if (r.error) { issues.push({ code: 'BAD_NUMBER', severity: 'error', line, field, message: `Dòng ${line}: ${r.error}` }); return undefined; }
    if (r.assumption) assumptions.push(`Dòng ${line}: ${r.assumption}`);
    return r.value ?? ZERO;
  };
  for (const r of rows) {
    const line = r._line;
    const code = col.customer_code ? String(r[col.customer_code] ?? '').trim() : '';
    const name = col.customer_name ? String(r[col.customer_name] ?? '').trim() : '';
    if (!code && !name) { if (header.some((h) => String(r[h] ?? '').trim())) issues.push({ code: 'MISSING_CUSTOMER', severity: 'info', line, message: `Dòng ${line}: không có mã/tên khách — bỏ qua (thường là dòng cộng)` }); continue; }
    const key = code || fold(name);
    const desc = col.desc ? r[col.desc] : '';
    const doc = col.doc ? String(r[col.doc] ?? '').trim() : '';
    const opening = isOpening(desc, doc);
    const rawDate = col.date ? r[col.date] : '';
    const d = parseDate(rawDate);
    if (!d && !(opening && !String(rawDate ?? '').trim())) { issues.push({ code: 'BAD_DATE', severity: 'error', line, field: col.date, message: `Dòng ${line}: ngày "${rawDate ?? ''}" không đọc được — dòng bị loại, số dư khách ${code || name} có thể sai` }); rejected++; continue; }
    if (d && d.day > asOf.day) { excludedAfter++; continue; }
    let due = null;
    if (col.due && String(r[col.due] ?? '').trim()) {
      due = parseDate(r[col.due]);
      if (!due) issues.push({ code: 'BAD_DUE_DATE', severity: 'warning', line, field: col.due, message: `Dòng ${line}: hạn thanh toán "${r[col.due]}" không đọc được — coi như không có hạn` });
    }
    const c = customers.get(key) ?? customers.set(key, { code, name, items: [], credits: [], debitTotal: ZERO, creditTotal: ZERO }).get(key);
    if (!c.name && name) c.name = name;
    const item = (amt) => ({ line, doc, date: d?.iso ?? null, day: d?.day ?? null, due: due?.iso ?? null, dueDay: due?.day ?? null, opening, amount: amt, open: amt, applied: [] });

    if (mode === 'so-chi-tiet') {
      const dr = money(r[col.debit], line, col.debit); const cr = money(r[col.credit], line, col.credit);
      if (dr === undefined || cr === undefined) { rejected++; continue; }
      // a negative debit is a reduction (credit note booked as negative); a negative credit is a reversal of a collection
      const debit = add(dr > 0n ? dr : ZERO, cr < 0n ? -cr : ZERO);
      const credit = add(cr > 0n ? cr : ZERO, dr < 0n ? -dr : ZERO);
      c.debitTotal = add(c.debitTotal, debit); c.creditTotal = add(c.creditTotal, credit);
      if (debit > 0n) { if (!doc && !opening) issues.push({ code: 'MISSING_DOC', severity: 'warning', line, message: `Dòng ${line}: tăng nợ không có số chứng từ` }); c.items.push(item(debit)); }
      if (credit > 0n) c.credits.push({ line, doc, date: d?.iso ?? null, day: d?.day ?? null, amount: credit, left: credit, applyTo: col.apply_to ? String(r[col.apply_to] ?? '').trim() : '', opening });
    } else {
      let open;
      if (col.balance && String(r[col.balance] ?? '').trim()) open = money(r[col.balance], line, col.balance);
      else {
        const amt = col.amount ? money(r[col.amount], line, col.amount) : undefined;
        const paid = col.paid ? money(r[col.paid], line, col.paid) : ZERO;
        if (amt === undefined || paid === undefined) { rejected++; continue; }
        if (!col.paid) assumptions.push('Không có cột "Đã thu": coi toàn bộ số tiền hóa đơn là còn nợ');
        open = sub(amt, paid);
      }
      if (open === undefined) { rejected++; continue; }
      if (open > 0n) { c.debitTotal = add(c.debitTotal, open); c.items.push(item(open)); }
      else if (open < 0n) { c.creditTotal = add(c.creditTotal, -open); c.credits.push({ line, doc, date: d?.iso ?? null, day: d?.day ?? null, amount: -open, left: -open, applyTo: '', opening }); }
    }
  }

  // 2. Allocate collections: named invoice first, then oldest first.
  let fifoUsed = 0;
  for (const c of customers.values()) {
    const seen = new Map();
    for (const it of c.items) if (it.doc) { if (seen.has(it.doc)) issues.push({ code: 'DUPLICATE_DOC', severity: 'warning', line: it.line, message: `Khách ${c.code || c.name}: số chứng từ ${it.doc} xuất hiện nhiều lần (dòng ${seen.get(it.doc)} và ${it.line}) — không gộp, kiểm tra` }); else seen.set(it.doc, it.line); }
    c.items.sort((a, b) => (a.opening !== b.opening ? (a.opening ? -1 : 1) : (a.day ?? -1e9) - (b.day ?? -1e9) || a.line - b.line));
    const take = (cr, it) => { const x = cmp(cr.left, it.open) <= 0 ? cr.left : it.open; it.open = sub(it.open, x); cr.left = sub(cr.left, x); if (x > 0n) it.applied.push({ by: cr.doc || `dòng ${cr.line}`, amount: str(x), rule: cr.ruleNow }); };
    for (const cr of c.credits) {
      if (!cr.applyTo) continue;
      const target = c.items.find((it) => it.doc && it.doc === cr.applyTo);
      if (!target) { issues.push({ code: 'APPLY_TO_NOT_FOUND', severity: 'warning', line: cr.line, message: `Dòng ${cr.line}: khoản thu ghi cho HĐ ${cr.applyTo} nhưng không thấy HĐ này của khách ${c.code || c.name} — trừ theo hóa đơn cũ nhất` }); continue; }
      cr.ruleNow = 'chi-dinh'; take(cr, target);
    }
    for (const cr of c.credits) {
      for (const it of c.items) { if (cr.left === 0n) break; if (it.open > 0n) { const before = cr.left; cr.ruleNow = 'fifo'; take(cr, it); if (cr.left !== before) fifoUsed++; } }
    }
    c.advance = add(ZERO, ...c.credits.map((cr) => cr.left));
  }
  if (fifoUsed) assumptions.push('Khoản thu không ghi rõ hóa đơn được trừ vào hóa đơn cũ nhất trước (FIFO). Nếu thực tế khách trả cho hóa đơn khác, tuổi nợ sẽ khác — thêm cột "HĐ áp dụng" để chỉ định.');
  if (terms !== null) assumptions.push(`Hóa đơn không có hạn thanh toán: hạn = ngày hóa đơn + ${terms} ngày (theo tham số người dùng)`);

  // 3. Age every open item.
  let noDue = 0; let unknownAge = 0;
  const details = [];
  const custRows = [];
  for (const c of customers.values()) {
    const b = Object.fromEntries(ALL_KEYS.map((k) => [k, ZERO]));
    let oldest = null;
    for (const it of c.items) {
      if (it.open === 0n) continue;
      let anchor = it.dueDay; let basis = 'han-thanh-toan';
      if (anchor === null && it.day !== null && !it.opening) {
        if (terms !== null) { anchor = it.day + terms; basis = `ngay-hoa-don+${terms}`; } else { anchor = it.day; basis = 'ngay-hoa-don'; noDue++; }
      }
      if (it.opening && it.dueDay === null) { anchor = null; basis = 'khong-ro'; unknownAge++; }
      const days = anchor === null ? null : asOf.day - anchor;
      const k = bucketOf(days);
      b[k] = add(b[k], it.open);
      if (days !== null && days > 0) oldest = Math.max(oldest ?? 0, days);
      details.push({ customer_code: c.code, customer_name: c.name, doc: it.doc || (it.opening ? '(số dư đầu kỳ)' : `(dòng ${it.line})`), date: it.date, due: anchor === null ? null : dayIso(anchor), basis, days_past_due: days, bucket: k, amount: str(it.amount), open: str(it.open), applied: it.applied, line: it.line });
    }
    const openTotal = add(ZERO, ...Object.values(b));
    const balance = sub(c.debitTotal, c.creditTotal);
    custRows.push({ customer_code: c.code, customer_name: c.name, balance: str(balance), open_invoices: str(openTotal), advance: str(c.advance), buckets: Object.fromEntries(ALL_KEYS.map((k) => [k, str(b[k])])), overdue: str(sub(openTotal, add(b['chua-den-han'], b[UNKNOWN.key]))), max_days_past_due: oldest, _check: sub(openTotal, c.advance) === balance });
    if (c.advance > 0n) issues.push({ code: 'CUSTOMER_ADVANCE', severity: 'info', line: null, message: `Khách ${c.code || c.name}: trả thừa / trả trước ${str(c.advance)} — không trừ vào nhóm tuổi; xem xét cấn trừ hoặc trình bày là người mua trả tiền trước` });
  }
  if (noDue) issues.push({ code: 'NO_DUE_DATE', severity: 'warning', line: null, message: `${noDue} hóa đơn còn nợ không có hạn thanh toán — tính như đến hạn ngay ngày hóa đơn. Nhập số ngày hạn nợ (--han-no) nếu có điều khoản chung` });
  if (unknownAge) issues.push({ code: 'OPENING_UNKNOWN_AGE', severity: 'warning', line: null, message: `${unknownAge} khách còn số dư đầu kỳ chưa thu hết mà không có chi tiết hóa đơn — xếp "không rõ tuổi"; bổ sung danh sách hóa đơn đầu kỳ để tính đúng` });
  if (excludedAfter) issues.push({ code: 'AFTER_AS_OF', severity: 'info', line: null, message: `${excludedAfter} dòng có ngày sau ${dayIso(asOf.day)} — không tính` });

  custRows.sort((a, b) => cmp(dec(b.overdue), dec(a.overdue)) || cmp(dec(b.balance), dec(a.balance)) || (a.customer_code < b.customer_code ? -1 : 1));
  details.sort((a, b) => (a.customer_code + a.customer_name < b.customer_code + b.customer_name ? -1 : a.customer_code + a.customer_name > b.customer_code + b.customer_name ? 1 : 0) || (a.days_past_due ?? 1e9) - (b.days_past_due ?? 1e9) || a.line - b.line);

  const totals = Object.fromEntries(ALL_KEYS.map((k) => [k, str(add(ZERO, ...custRows.map((c) => dec(c.buckets[k]))))]));
  const sumOpen = add(ZERO, ...custRows.map((c) => dec(c.open_invoices)));
  const sumAdvance = add(ZERO, ...custRows.map((c) => dec(c.advance)));
  const sumBalance = add(ZERO, ...custRows.map((c) => dec(c.balance)));
  let control = null;
  if (opts.controlBalance !== null && opts.controlBalance !== undefined && String(opts.controlBalance).trim() !== '') {
    const cv = parseAmount(opts.controlBalance);
    if (cv.error || cv.value === null) throw Object.assign(new Error(`Số dư TK 131 không đọc được: ${opts.controlBalance}`), { code: 'BAD_CONTROL' });
    const diff = sub(sumBalance, cv.value);
    control = { ledger_131: str(cv.value), aging_net: str(sumBalance), difference: str(diff), matched: diff === 0n };
    if (diff !== 0n) issues.push({ code: 'CONTROL_MISMATCH', severity: 'error', line: null, message: `Tổng công nợ theo khách (${str(sumBalance)}) khác số dư TK 131 (${str(cv.value)}) ${str(diff)} — tìm khách/dòng thiếu trước khi dùng báo cáo` });
  }
  for (const c of custRows) delete c._check;
  return {
    schema: SCHEMA,
    skill: 'receivable-aging',
    as_of: asOf.iso,
    input_mode: mode,
    columns: Object.fromEntries(Object.entries(col).filter(([, v]) => v)),
    summary: {
      customers: custRows.length,
      customers_with_overdue: custRows.filter((c) => dec(c.overdue) > 0n).length,
      open_invoices_total: str(sumOpen),
      advance_total: str(sumAdvance),
      net_receivable: str(sumBalance),
      overdue_total: str(sub(sumOpen, add(dec(totals['chua-den-han']), dec(totals[UNKNOWN.key])))),
      rows_rejected: rejected,
      complete: rejected === 0,
    },
    buckets: BUCKETS.map((b) => ({ key: b.key, label: b.label })).concat([{ key: UNKNOWN.key, label: UNKNOWN.label }]),
    totals_by_bucket: totals,
    control,
    invariants: {
      // per customer and in total: open invoices − advance = ledger balance (Σ Nợ − Σ Có)
      buckets_equal_balance: custRows.every((c) => sub(dec(c.open_invoices), dec(c.advance)) === dec(c.balance)) && sub(sumOpen, sumAdvance) === sumBalance,
    },
    method: [
      'Tuổi nợ = ngày tính − hạn thanh toán (số ngày quá hạn); không có hạn thì theo ghi chú trong assumptions',
      'Khoản thu có cột "HĐ áp dụng" trừ đúng hóa đơn đó; còn lại trừ hóa đơn cũ nhất trước (FIFO)',
      'Khách trả thừa / trả trước tách riêng, không bù vào nhóm tuổi của khách khác',
    ],
    assumptions: [...new Set(assumptions)],
    approval_status: 'not-required: read-only, nothing posted, no provision booked',
    customers: custRows,
    details,
    issues,
  };
}
