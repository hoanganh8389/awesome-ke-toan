// Aging core shared by receivable-aging (#054, TK 131) and payable-aging (#055, TK 331).
// Canonical copy: lib/aging.mjs. Ledger (sổ chi tiết công nợ) or open-invoice list → aging by party.
// Read-only. Money in BigInt (lib/decimal). Payments are applied to the invoice the row names (column "HĐ áp dụng"),
// otherwise oldest invoice first (FIFO) — reported as an assumption.
import { parseCsv, toRecords, pickColumn, fold } from './csv.mjs';
import { parseAmount, add, sub, str, cmp, ZERO, dec } from './decimal.mjs';
import { parseDate, dayIso } from './vndate.mjs';

const COMMON = {
  date: ['Ngày CT', 'Ngày chứng từ', 'Ngày hạch toán', 'Ngày HĐ', 'Ngày hóa đơn', 'Ngày', 'Date', 'Invoice date'],
  doc: ['Số CT', 'Số chứng từ', 'Số HĐ', 'Số hóa đơn', 'Chứng từ', 'Doc no', 'Invoice no', 'Invoice number'],
  desc: ['Diễn giải', 'Nội dung', 'Description'],
  due: ['Hạn TT', 'Hạn thanh toán', 'Ngày đến hạn', 'Hạn nợ', 'Due date'],
  debit: ['PS Nợ', 'Phát sinh Nợ', 'Nợ', 'Debit'],
  credit: ['PS Có', 'Phát sinh Có', 'Có', 'Credit'],
  apply_to: ['HĐ áp dụng', 'Hóa đơn áp dụng', 'Thanh toán cho HĐ', 'Chứng từ đối trừ', 'Số HĐ đối trừ', 'Applies to'],
  amount: ['Số tiền', 'Giá trị hóa đơn', 'Giá trị', 'Tổng tiền', 'Tổng thanh toán', 'Amount'],
};

/** Wording and column names per side. Receivable strings are those of receivable-aging v0.1.0, unchanged. */
export const SIDES = {
  receivable: {
    skill: 'receivable-aging', schema: 'awesome-ke-toan/receivable-aging-result@1', increase: 'debit', account: '131',
    aliases: {
      customer_code: ['Mã KH', 'Mã khách hàng', 'Mã khách', 'Mã đối tượng', 'Mã ĐT', 'Customer code', 'Customer ID'],
      customer_name: ['Tên KH', 'Tên khách hàng', 'Tên khách', 'Tên đối tượng', 'Khách hàng', 'Customer', 'Customer name'],
      ...COMMON,
      paid: ['Đã thu', 'Đã thanh toán', 'Số đã thu', 'Paid'],
      balance: ['Còn nợ', 'Còn phải thu', 'Số còn lại', 'Outstanding', 'Balance'],
    },
    codeKey: 'customer_code', nameKey: 'customer_name', listKey: 'customers', withOverdueKey: 'customers_with_overdue', netKey: 'net_receivable', ledgerKey: 'ledger_131',
    party: 'khách', Party: 'Khách', partyNoun: 'khách',
    noPartyColumn: 'Không thấy cột khách hàng (Mã KH / Tên khách hàng)', missingCode: 'MISSING_CUSTOMER', missingParty: 'không có mã/tên khách',
    applyNotFound: (line, doc, who) => `Dòng ${line}: khoản thu ghi cho HĐ ${doc} nhưng không thấy HĐ này của khách ${who} — trừ theo hóa đơn cũ nhất`,
    fifo: 'Khoản thu không ghi rõ hóa đơn được trừ vào hóa đơn cũ nhất trước (FIFO). Nếu thực tế khách trả cho hóa đơn khác, tuổi nợ sẽ khác — thêm cột "HĐ áp dụng" để chỉ định.',
    noPaid: 'Không có cột "Đã thu": coi toàn bộ số tiền hóa đơn là còn nợ',
    advanceCode: 'CUSTOMER_ADVANCE', advance: (who, amt) => `Khách ${who}: trả thừa / trả trước ${amt} — không trừ vào nhóm tuổi; xem xét cấn trừ hoặc trình bày là người mua trả tiền trước`,
    openingUnknown: (n) => `${n} khách còn số dư đầu kỳ chưa thu hết mà không có chi tiết hóa đơn — xếp "không rõ tuổi"; bổ sung danh sách hóa đơn đầu kỳ để tính đúng`,
    badControl: (v) => `Số dư TK 131 không đọc được: ${v}`,
    mismatch: (net, ledger, diff) => `Tổng công nợ theo khách (${net}) khác số dư TK 131 (${ledger}) ${diff} — tìm khách/dòng thiếu trước khi dùng báo cáo`,
    method: ['Tuổi nợ = ngày tính − hạn thanh toán (số ngày quá hạn); không có hạn thì theo ghi chú trong assumptions', 'Khoản thu có cột "HĐ áp dụng" trừ đúng hóa đơn đó; còn lại trừ hóa đơn cũ nhất trước (FIFO)', 'Khách trả thừa / trả trước tách riêng, không bù vào nhóm tuổi của khách khác'],
    approval: 'not-required: read-only, nothing posted, no provision booked',
    upcoming: false,
  },
  payable: {
    skill: 'payable-aging', schema: 'awesome-ke-toan/payable-aging-result@1', increase: 'credit', account: '331',
    aliases: {
      supplier_code: ['Mã NCC', 'Mã nhà cung cấp', 'Mã người bán', 'Mã đối tượng', 'Mã ĐT', 'Supplier code', 'Vendor code', 'Vendor ID'],
      supplier_name: ['Tên NCC', 'Tên nhà cung cấp', 'Nhà cung cấp', 'Tên người bán', 'Người bán', 'Tên đối tượng', 'Supplier', 'Supplier name', 'Vendor', 'Vendor name'],
      ...COMMON,
      paid: ['Đã trả', 'Đã thanh toán', 'Số đã trả', 'Paid'],
      balance: ['Còn nợ', 'Còn phải trả', 'Số còn lại', 'Outstanding', 'Balance'],
    },
    codeKey: 'supplier_code', nameKey: 'supplier_name', listKey: 'suppliers', withOverdueKey: 'suppliers_with_overdue', netKey: 'net_payable', ledgerKey: 'ledger_331',
    party: 'nhà cung cấp', Party: 'Nhà cung cấp', partyNoun: 'nhà cung cấp',
    noPartyColumn: 'Không thấy cột nhà cung cấp (Mã NCC / Tên nhà cung cấp)', missingCode: 'MISSING_SUPPLIER', missingParty: 'không có mã/tên nhà cung cấp',
    applyNotFound: (line, doc, who) => `Dòng ${line}: khoản trả ghi cho HĐ ${doc} nhưng không thấy HĐ này của nhà cung cấp ${who} — trừ theo hóa đơn cũ nhất`,
    fifo: 'Khoản trả không ghi rõ hóa đơn được trừ vào hóa đơn cũ nhất trước (FIFO). Nếu thực tế đã trả cho hóa đơn khác, tuổi nợ sẽ khác — thêm cột "HĐ áp dụng" để chỉ định.',
    noPaid: 'Không có cột "Đã trả": coi toàn bộ số tiền hóa đơn là còn nợ',
    advanceCode: 'SUPPLIER_ADVANCE', advance: (who, amt) => `Nhà cung cấp ${who}: đã ứng trước / trả thừa ${amt} — không trừ vào nhóm tuổi; xem xét cấn trừ khi nhận hóa đơn hoặc trình bày là trả trước cho người bán`,
    openingUnknown: (n) => `${n} nhà cung cấp còn số dư đầu kỳ chưa trả hết mà không có chi tiết hóa đơn — xếp "không rõ tuổi"; bổ sung danh sách hóa đơn đầu kỳ để tính đúng`,
    badControl: (v) => `Số dư TK 331 không đọc được: ${v}`,
    mismatch: (net, ledger, diff) => `Tổng công nợ theo nhà cung cấp (${net}) khác số dư TK 331 (${ledger}) ${diff} — tìm nhà cung cấp/dòng thiếu trước khi dùng báo cáo`,
    method: ['Tuổi nợ = ngày tính − hạn thanh toán (số ngày quá hạn); không có hạn thì theo ghi chú trong assumptions', 'Khoản trả có cột "HĐ áp dụng" trừ đúng hóa đơn đó; còn lại trừ hóa đơn cũ nhất trước (FIFO)', 'Ứng trước / trả thừa cho nhà cung cấp tách riêng, không bù vào nhóm tuổi của nhà cung cấp khác', 'Phần chưa đến hạn chia theo số ngày còn lại tới hạn: trong 7 ngày, 8–30 ngày, sau 30 ngày (để lên kế hoạch tiền)'],
    approval: 'not-required: read-only, nothing posted, nothing paid',
    upcoming: true,
  },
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
/** Not-yet-due split by days until due (payables: cash planning). Day 0 = due today = "trong 7 ngày". */
export const UPCOMING = [
  { key: 'den-han-trong-7-ngay', label: 'Đến hạn trong 7 ngày', max: 7 },
  { key: 'den-han-8-30-ngay', label: 'Đến hạn sau 8–30 ngày', max: 30 },
  { key: 'den-han-sau-30-ngay', label: 'Đến hạn sau hơn 30 ngày', max: Infinity },
];
const ALL_KEYS = [...BUCKETS.map((b) => b.key), UNKNOWN.key];
export const bucketOf = (days) => (days === null ? UNKNOWN.key : BUCKETS.find((b) => days <= b.max).key);
export const upcomingOf = (daysToDue) => UPCOMING.find((b) => daysToDue <= b.max).key;

/** A ledger's own total line ("Tổng cộng", "Cộng", "Tổng", "Total") written in the party column, without a date. */
const TOTAL_ROW = /^(tong cong|cong|tong|total|grand total)$/;
const isOpening = (desc, doc) => /\b(so du dau|du dau ky|sddk|opening)\b/.test(fold(`${desc ?? ''} ${doc ?? ''}`));

/**
 * text: CSV (UTF-8) of the ledger or open-invoice list. side: SIDES.receivable | SIDES.payable.
 * opts: { asOf: 'YYYY-MM-DD' (bắt buộc), termsDays: number|null, termsByParty: { [code | folded name]: days } | null, controlBalance: string|null }
 */
export function ageLedger(text, opts, P) {
  const issues = [];
  const assumptions = [];
  const asOf = opts.asOf ? parseDate(opts.asOf) : null;
  if (!asOf) throw Object.assign(new Error('Cần ngày tính tuổi nợ (--ngay dd/mm/yyyy), ví dụ ngày cuối kỳ'), { code: 'AS_OF_REQUIRED' });
  const terms = opts.termsDays === null || opts.termsDays === undefined || opts.termsDays === '' ? null : Number(opts.termsDays);
  if (terms !== null && !(Number.isInteger(terms) && terms >= 0 && terms <= 3650)) throw Object.assign(new Error(`Số ngày hạn nợ không hợp lệ: ${opts.termsDays}`), { code: 'BAD_TERMS' });
  const termsBy = opts.termsByParty ?? null;

  const { header, records: rows } = toRecords(parseCsv(text.replace(/^﻿/, '')));
  const col = Object.fromEntries(Object.entries(P.aliases).map(([k, a]) => [k, pickColumn(header, a)]));
  const mode = col.debit && col.credit ? 'so-chi-tiet' : (col.amount || col.balance) ? 'hoa-don-con-no' : null;
  if (!mode) throw Object.assign(new Error('Không nhận ra file: cần cột PS Nợ + PS Có (sổ chi tiết) hoặc Số tiền / Còn nợ (danh sách hóa đơn còn nợ)'), { code: 'COLUMN_NOT_FOUND' });
  const codeCol = col[P.codeKey]; const nameCol = col[P.nameKey];
  if (!codeCol && !nameCol) throw Object.assign(new Error(P.noPartyColumn), { code: 'COLUMN_NOT_FOUND' });

  // 1. Rows → items (tăng nợ) and payments (giảm nợ) per party.
  const parties = new Map();
  let excludedAfter = 0; let rejected = 0;
  const money = (raw, line, field) => {
    const r = parseAmount(raw);
    if (r.error) { issues.push({ code: 'BAD_NUMBER', severity: 'error', line, field, message: `Dòng ${line}: ${r.error}` }); return undefined; }
    if (r.assumption) assumptions.push(`Dòng ${line}: ${r.assumption}`);
    return r.value ?? ZERO;
  };
  for (const r of rows) {
    const line = r._line;
    const code = codeCol ? String(r[codeCol] ?? '').trim() : '';
    const name = nameCol ? String(r[nameCol] ?? '').trim() : '';
    if (!code && !name) { if (header.some((h) => String(r[h] ?? '').trim())) issues.push({ code: P.missingCode, severity: 'info', line, message: `Dòng ${line}: ${P.missingParty} — bỏ qua (thường là dòng cộng)` }); continue; }
    const rawDate0 = col.date ? String(r[col.date] ?? '').trim() : '';
    if (!rawDate0 && TOTAL_ROW.test(fold(code || name))) { issues.push({ code: 'TOTAL_ROW', severity: 'info', line, message: `Dòng ${line}: "${code || name}" là dòng cộng — bỏ qua` }); continue; }
    const key = code || fold(name);
    const desc = col.desc ? r[col.desc] : '';
    const doc = col.doc ? String(r[col.doc] ?? '').trim() : '';
    const opening = isOpening(desc, doc);
    const rawDate = col.date ? r[col.date] : '';
    const d = parseDate(rawDate);
    if (!d && !(opening && !String(rawDate ?? '').trim())) { issues.push({ code: 'BAD_DATE', severity: 'error', line, field: col.date, message: `Dòng ${line}: ngày "${rawDate ?? ''}" không đọc được — dòng bị loại, số dư ${P.party} ${code || name} có thể sai` }); rejected++; continue; }
    if (d && d.day > asOf.day) { excludedAfter++; continue; }
    let due = null;
    if (col.due && String(r[col.due] ?? '').trim()) {
      due = parseDate(r[col.due]);
      if (!due) issues.push({ code: 'BAD_DUE_DATE', severity: 'warning', line, field: col.due, message: `Dòng ${line}: hạn thanh toán "${r[col.due]}" không đọc được — coi như không có hạn` });
    }
    const c = parties.get(key) ?? parties.set(key, { code, name, items: [], pays: [], incTotal: ZERO, decTotal: ZERO }).get(key);
    if (!c.name && name) c.name = name;
    const item = (amt) => ({ line, doc, date: d?.iso ?? null, day: d?.day ?? null, due: due?.iso ?? null, dueDay: due?.day ?? null, opening, amount: amt, open: amt, applied: [] });

    if (mode === 'so-chi-tiet') {
      const dr = money(r[col.debit], line, col.debit); const cr = money(r[col.credit], line, col.credit);
      if (dr === undefined || cr === undefined) { rejected++; continue; }
      // a negative amount on one side is a movement on the other side (credit note, reversal)
      const debit = add(dr > 0n ? dr : ZERO, cr < 0n ? -cr : ZERO);
      const credit = add(cr > 0n ? cr : ZERO, dr < 0n ? -dr : ZERO);
      const [inc, decr] = P.increase === 'debit' ? [debit, credit] : [credit, debit];
      c.incTotal = add(c.incTotal, inc); c.decTotal = add(c.decTotal, decr);
      if (inc > 0n) { if (!doc && !opening) issues.push({ code: 'MISSING_DOC', severity: 'warning', line, message: `Dòng ${line}: tăng nợ không có số chứng từ` }); c.items.push(item(inc)); }
      if (decr > 0n) c.pays.push({ line, doc, date: d?.iso ?? null, day: d?.day ?? null, amount: decr, left: decr, applyTo: col.apply_to ? String(r[col.apply_to] ?? '').trim() : '', opening });
    } else {
      let open;
      if (col.balance && String(r[col.balance] ?? '').trim()) open = money(r[col.balance], line, col.balance);
      else {
        const amt = col.amount ? money(r[col.amount], line, col.amount) : undefined;
        const paid = col.paid ? money(r[col.paid], line, col.paid) : ZERO;
        if (amt === undefined || paid === undefined) { rejected++; continue; }
        if (!col.paid) assumptions.push(P.noPaid);
        open = sub(amt, paid);
      }
      if (open === undefined) { rejected++; continue; }
      if (open > 0n) { c.incTotal = add(c.incTotal, open); c.items.push(item(open)); }
      else if (open < 0n) { c.decTotal = add(c.decTotal, -open); c.pays.push({ line, doc, date: d?.iso ?? null, day: d?.day ?? null, amount: -open, left: -open, applyTo: '', opening }); }
    }
  }

  // 2. Allocate payments: named invoice first, then oldest first.
  let fifoUsed = 0;
  for (const c of parties.values()) {
    const seen = new Map();
    for (const it of c.items) if (it.doc) { if (seen.has(it.doc)) issues.push({ code: 'DUPLICATE_DOC', severity: 'warning', line: it.line, message: `${P.Party} ${c.code || c.name}: số chứng từ ${it.doc} xuất hiện nhiều lần (dòng ${seen.get(it.doc)} và ${it.line}) — không gộp, kiểm tra` }); else seen.set(it.doc, it.line); }
    c.items.sort((a, b) => (a.opening !== b.opening ? (a.opening ? -1 : 1) : (a.day ?? -1e9) - (b.day ?? -1e9) || a.line - b.line));
    const take = (cr, it) => { const x = cmp(cr.left, it.open) <= 0 ? cr.left : it.open; it.open = sub(it.open, x); cr.left = sub(cr.left, x); if (x > 0n) it.applied.push({ by: cr.doc || `dòng ${cr.line}`, amount: str(x), rule: cr.ruleNow }); };
    for (const cr of c.pays) {
      if (!cr.applyTo) continue;
      const target = c.items.find((it) => it.doc && it.doc === cr.applyTo);
      if (!target) { issues.push({ code: 'APPLY_TO_NOT_FOUND', severity: 'warning', line: cr.line, message: P.applyNotFound(cr.line, cr.applyTo, c.code || c.name) }); continue; }
      cr.ruleNow = 'chi-dinh'; take(cr, target);
    }
    for (const cr of c.pays) {
      for (const it of c.items) { if (cr.left === 0n) break; if (it.open > 0n) { const before = cr.left; cr.ruleNow = 'fifo'; take(cr, it); if (cr.left !== before) fifoUsed++; } }
    }
    c.advance = add(ZERO, ...c.pays.map((cr) => cr.left));
  }
  if (fifoUsed) assumptions.push(P.fifo);
  if (terms !== null) assumptions.push(`Hóa đơn không có hạn thanh toán: hạn = ngày hóa đơn + ${terms} ngày (theo tham số người dùng)`);

  // 3. Age every open item.
  let noDue = 0; let unknownAge = 0; let byPartyUsed = 0;
  const details = [];
  const partyRows = [];
  const termsOf = (c) => {
    if (!termsBy) return null;
    const v = termsBy[c.code] ?? termsBy[fold(c.name)];
    return v === undefined ? null : v;
  };
  for (const c of parties.values()) {
    const b = Object.fromEntries(ALL_KEYS.map((k) => [k, ZERO]));
    const up = Object.fromEntries(UPCOMING.map((u) => [u.key, ZERO]));
    let oldest = null;
    const own = termsOf(c);
    for (const it of c.items) {
      if (it.open === 0n) continue;
      let anchor = it.dueDay; let basis = 'han-thanh-toan';
      if (anchor === null && it.day !== null && !it.opening) {
        if (own !== null) { anchor = it.day + own; basis = `ngay-hoa-don+${own}`; byPartyUsed++; }
        else if (terms !== null) { anchor = it.day + terms; basis = `ngay-hoa-don+${terms}`; } else { anchor = it.day; basis = 'ngay-hoa-don'; noDue++; }
      }
      if (it.opening && it.dueDay === null) { anchor = null; basis = 'khong-ro'; unknownAge++; }
      const days = anchor === null ? null : asOf.day - anchor;
      const k = bucketOf(days);
      b[k] = add(b[k], it.open);
      if (P.upcoming && days !== null && days <= 0) { const u = upcomingOf(-days); up[u] = add(up[u], it.open); }
      if (days !== null && days > 0) oldest = Math.max(oldest ?? 0, days);
      details.push({ [P.codeKey]: c.code, [P.nameKey]: c.name, doc: it.doc || (it.opening ? '(số dư đầu kỳ)' : `(dòng ${it.line})`), date: it.date, due: anchor === null ? null : dayIso(anchor), basis, days_past_due: days, bucket: k, amount: str(it.amount), open: str(it.open), applied: it.applied, line: it.line });
    }
    const openTotal = add(ZERO, ...Object.values(b));
    const balance = sub(c.incTotal, c.decTotal);
    const row = { [P.codeKey]: c.code, [P.nameKey]: c.name, balance: str(balance), open_invoices: str(openTotal), advance: str(c.advance), buckets: Object.fromEntries(ALL_KEYS.map((k) => [k, str(b[k])])), overdue: str(sub(openTotal, add(b['chua-den-han'], b[UNKNOWN.key]))), max_days_past_due: oldest };
    if (P.upcoming) { row.due_next = Object.fromEntries(UPCOMING.map((u) => [u.key, str(up[u.key])])); row.terms_days = own; }
    partyRows.push(row);
    if (c.advance > 0n) issues.push({ code: P.advanceCode, severity: 'info', line: null, message: P.advance(c.code || c.name, str(c.advance)) });
  }
  if (byPartyUsed) assumptions.push(`Hóa đơn không có hạn thanh toán: hạn = ngày hóa đơn + số ngày theo bảng điều khoản từng ${P.partyNoun} (${byPartyUsed} hóa đơn)`);
  if (termsBy) {
    const known = new Set([...parties.values()].flatMap((c) => [c.code, fold(c.name)]).filter(Boolean));
    for (const k of Object.keys(termsBy)) if (!known.has(k)) issues.push({ code: 'TERMS_PARTY_UNKNOWN', severity: 'info', line: null, message: `Bảng điều khoản có ${P.partyNoun} "${k}" không có trong sổ — bỏ qua` });
  }
  if (noDue) issues.push({ code: 'NO_DUE_DATE', severity: 'warning', line: null, message: `${noDue} hóa đơn còn nợ không có hạn thanh toán — tính như đến hạn ngay ngày hóa đơn. Nhập số ngày hạn nợ (--han-no) nếu có điều khoản chung` });
  if (unknownAge) issues.push({ code: 'OPENING_UNKNOWN_AGE', severity: 'warning', line: null, message: P.openingUnknown(unknownAge) });
  if (excludedAfter) issues.push({ code: 'AFTER_AS_OF', severity: 'info', line: null, message: `${excludedAfter} dòng có ngày sau ${dayIso(asOf.day)} — không tính` });

  partyRows.sort((a, b) => cmp(dec(b.overdue), dec(a.overdue)) || cmp(dec(b.balance), dec(a.balance)) || (a[P.codeKey] < b[P.codeKey] ? -1 : 1));
  const pk = (d) => d[P.codeKey] + d[P.nameKey];
  details.sort((a, b) => (pk(a) < pk(b) ? -1 : pk(a) > pk(b) ? 1 : 0) || (a.days_past_due ?? 1e9) - (b.days_past_due ?? 1e9) || a.line - b.line);

  const totals = Object.fromEntries(ALL_KEYS.map((k) => [k, str(add(ZERO, ...partyRows.map((c) => dec(c.buckets[k]))))]));
  const sumOpen = add(ZERO, ...partyRows.map((c) => dec(c.open_invoices)));
  const sumAdvance = add(ZERO, ...partyRows.map((c) => dec(c.advance)));
  const sumBalance = add(ZERO, ...partyRows.map((c) => dec(c.balance)));
  let control = null;
  if (opts.controlBalance !== null && opts.controlBalance !== undefined && String(opts.controlBalance).trim() !== '') {
    const cv = parseAmount(opts.controlBalance);
    if (cv.error || cv.value === null) throw Object.assign(new Error(P.badControl(opts.controlBalance)), { code: 'BAD_CONTROL' });
    const diff = sub(sumBalance, cv.value);
    control = { [P.ledgerKey]: str(cv.value), aging_net: str(sumBalance), difference: str(diff), matched: diff === 0n };
    if (diff !== 0n) issues.push({ code: 'CONTROL_MISMATCH', severity: 'error', line: null, message: P.mismatch(str(sumBalance), str(cv.value), str(diff)) });
  }
  const result = {
    schema: P.schema,
    skill: P.skill,
    as_of: asOf.iso,
    input_mode: mode,
    columns: Object.fromEntries(Object.entries(col).filter(([, v]) => v)),
    summary: {
      [P.listKey]: partyRows.length,
      [P.withOverdueKey]: partyRows.filter((c) => dec(c.overdue) > 0n).length,
      open_invoices_total: str(sumOpen),
      advance_total: str(sumAdvance),
      [P.netKey]: str(sumBalance),
      overdue_total: str(sub(sumOpen, add(dec(totals['chua-den-han']), dec(totals[UNKNOWN.key])))),
      rows_rejected: rejected,
      complete: rejected === 0,
    },
    buckets: BUCKETS.map((b) => ({ key: b.key, label: b.label })).concat([{ key: UNKNOWN.key, label: UNKNOWN.label }]),
    totals_by_bucket: totals,
    control,
    invariants: {
      // per party and in total: open invoices − advance = ledger balance
      buckets_equal_balance: partyRows.every((c) => sub(dec(c.open_invoices), dec(c.advance)) === dec(c.balance)) && sub(sumOpen, sumAdvance) === sumBalance,
    },
    method: P.method,
    assumptions: [...new Set(assumptions)],
    approval_status: P.approval,
    [P.listKey]: partyRows,
    details,
    issues,
  };
  if (P.upcoming) {
    result.upcoming = UPCOMING.map((u) => ({ key: u.key, label: u.label }));
    result.totals_due_next = Object.fromEntries(UPCOMING.map((u) => [u.key, str(add(ZERO, ...partyRows.map((c) => dec(c.due_next[u.key]))))]));
    if (result.invariants) result.invariants.due_next_equal_not_due = add(ZERO, ...Object.values(result.totals_due_next).map(dec)) === dec(totals['chua-den-han']);
  }
  return result;
}
