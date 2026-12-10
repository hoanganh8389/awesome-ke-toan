// pos-shift-close core: POS payments per bill (or per shift) → totals per store × date × shift × payment method; cash
// expected (opening + cash sales − cash refunds + pay-in − pay-out) vs counted, deposit vs counted − float; transfer / QR
// payments ↔ bank credits per bill; card payments ↔ card terminal report per store × day; hints when a cash difference
// equals a transfer that is missing in the bank (or an unexplained bank credit) — the usual "wrong payment method" slip.
// Read-only. No posting, nothing sent anywhere. Method groups follow open-kiot bizcity_retail_settlement@1 (draft).
import { parseCsv, toRecords, pickColumn, fold } from './_lib/csv.mjs';
import { parseAmount, add, sub, cmp, str, vn, ZERO } from './_lib/decimal.mjs';
import { parseDate } from './_lib/vndate.mjs';
import { BANK_ALIASES } from './_lib/bank-statement.mjs';

export const SCHEMA = 'awesome-ke-toan/pos-shift-close-result@1';
const err = (code, message) => Object.assign(new Error(message), { code });
const T = (s) => String(s ?? '').trim();

const STORE = ['Cửa hàng', 'Chi nhánh', 'Điểm bán', 'Tên điểm bán', 'Store', 'Branch'];
const SHIFT = ['Ca', 'Ca bán', 'Mã ca', 'Ca làm việc', 'Shift'];
const CASHIER = ['Thu ngân', 'Nhân viên', 'Nhân viên thu ngân', 'Người bán', 'Cashier'];
export const ALIASES = {
  pos: {
    store: STORE, shift: SHIFT, cashier: CASHIER,
    bill: ['Số hóa đơn', 'Mã hóa đơn', 'Số HĐ', 'Mã HĐ', 'Mã đơn', 'Số phiếu', 'Bill', 'Receipt'],
    date: ['Thời gian', 'Ngày giờ', 'Thời gian bán', 'Ngày bán', 'Ngày', 'Ngày tạo', 'Date', 'Time'],
    method: ['Phương thức thanh toán', 'Phương thức', 'Hình thức thanh toán', 'Hình thức', 'PTTT', 'Payment method', 'Method'],
    amount: ['Số tiền', 'Số tiền thanh toán', 'Tiền thanh toán', 'Khách trả', 'Amount'],
    bill_total: ['Tổng tiền hóa đơn', 'Tổng hóa đơn', 'Phải thu', 'Khách cần trả', 'Tổng cộng', 'Total'],
    status: ['Trạng thái', 'Trạng thái hóa đơn', 'Status'],
  },
  count: {
    store: STORE, shift: SHIFT, cashier: CASHIER,
    date: ['Ngày', 'Ngày chốt', 'Ngày bán', 'Date'],
    opening: ['Tiền đầu ca', 'Quỹ đầu ca', 'Tiền lẻ đầu ca', 'Opening cash'],
    counted: ['Tiền mặt đếm được', 'Tiền đếm', 'Thực đếm', 'Tiền mặt thực tế', 'Tiền mặt cuối ca', 'Counted cash'],
    pay_in: ['Thu khác', 'Nộp thêm vào két', 'Pay in'],
    pay_out: ['Chi khác', 'Chi từ két', 'Chi tiền mặt', 'Pay out'],
    deposit: ['Nộp quỹ', 'Tiền nộp', 'Đã nộp', 'Nộp thủ quỹ', 'Deposit'],
    float: ['Để lại két', 'Tiền để lại', 'Giữ lại két', 'Float'],
    reason: ['Lý do chênh lệch', 'Lý do', 'Giải trình', 'Reason'],
  },
  card: {
    store: [...STORE, 'Merchant'],
    date: ['Ngày giao dịch', 'Thời gian giao dịch', 'Ngày', 'Thời gian', 'Transaction date', 'Date'],
    amount: ['Số tiền giao dịch', 'Số tiền', 'Amount'],
    status: ['Trạng thái', 'Status'],
  },
};

export const GROUPS = { cash: 'tiền mặt', transfer: 'chuyển khoản / QR', card: 'thẻ', wallet: 'ví điện tử', voucher: 'phiếu quà tặng', on_account: 'công nợ', other: 'khác (không nhận ra)' };
/** Payment method label → group. Unknown labels are 'other', never cash. */
export function groupOf(label) {
  const f = fold(label);
  if (/voucher|phieu qua|qua tang|\bgift|coupon/.test(f)) return 'voucher';
  if (/cong no|ghi no|tra sau|\bcredit\b|on account/.test(f)) return 'on_account';
  if (/momo|zalopay|zalo pay|shopeepay|\bvi\b|wallet/.test(f)) return 'wallet';
  if (/\bthe\b|\bcard\b|visa|master|\batm\b/.test(f)) return 'card';
  if (/chuyen khoan|\bck\b|transfer|\bqr\b|vietqr|vnpay|napas/.test(f)) return 'transfer';
  if (/^tien mat$|^tm$|^cash$|\btien mat\b/.test(f)) return 'cash';
  return 'other';
}
const VOID = /\bhuy\b|\bcancel|\bvoid\b|reversal|dao giao dich/;

function table(text, name, aliases, required) {
  const { header, records } = toRecords(parseCsv(String(text).replace(/^﻿/, '')));
  const col = Object.fromEntries(Object.entries(aliases).map(([k, a]) => [k, pickColumn(header, a)]));
  const miss = required.filter((k) => !col[k]);
  if (miss.length) throw err('MISSING_COLUMN', `${name}: thiếu cột ${miss.map((k) => `"${aliases[k][0]}"`).join(', ')} (thấy: ${header.join(', ')})`);
  return { header, records, col };
}
const money = (raw, where, issues) => { if (!T(raw)) return null; const p = parseAmount(raw); if (p.value === null) issues.push({ level: 'error', code: 'BAD_NUMBER', ref: where, message: `${where}: không đọc được số "${raw}"`, action: 'Sửa trong file' }); return p.value; };
const keyOf = (store, date, shift) => `${fold(store)}|${date}|${fold(shift)}`;
const nameOf = (s) => `${s.store || 'cửa hàng'} · ${s.date} · ${s.shift || 'cả ngày'}`;

/**
 * posText: POS payments CSV (required); countText, bankText, cardText: optional CSV.
 * opts: { windowDays: 1 }
 */
export function closeShifts({ posText, countText = null, bankText = null, cardText = null }, opts = {}) {
  if (!posText) throw err('NO_DATA', 'Cần file giao dịch / báo cáo ca của POS');
  const windowDays = opts.windowDays ?? 1;
  if (!Number.isInteger(windowDays) || windowDays < 0) throw err('USAGE', '--cua-so: số ngày nguyên ≥ 0');
  const issues = []; const add_ = (level, code, ref, message, action) => issues.push({ level, code, ref, message, action });
  const checks = []; const run = (id, title, ran, why = '') => checks.push({ id, title, ran, why });

  // POS payments
  const { records, col } = table(posText, 'POS', ALIASES.pos, ['date', 'method', 'amount']);
  const payments = []; const cancelled = [];
  for (const r of records) {
    const where = `POS:${r._line}`;
    const amount = money(r[col.amount], where, issues);
    if (amount === null) continue;
    const d = parseDate(r[col.date]);
    if (!d) { add_('error', 'BAD_DATE', where, `${where}: ngày không đọc được "${r[col.date]}"`, 'Sửa ngày'); continue; }
    const p = { line: r._line, store: col.store ? T(r[col.store]) : '', shift: col.shift ? T(r[col.shift]) : '', cashier: col.cashier ? T(r[col.cashier]) : '', bill: col.bill ? T(r[col.bill]) : '', date: d.iso, day: d.day,
      time: T(r[col.date]), method: T(r[col.method]), group: groupOf(r[col.method]), amount, bill_total: col.bill_total ? money(r[col.bill_total], where, issues) : null, status: col.status ? T(r[col.status]) : '', bank: null, match: '' };
    (VOID.test(fold(p.status)) ? cancelled : payments).push(p);
  }
  const shifts = new Map();
  const shiftOf = (p) => { const k = keyOf(p.store, p.date, p.shift); return shifts.get(k) ?? shifts.set(k, { key: k, store: p.store, date: p.date, shift: p.shift, cashiers: new Set(), bills: new Set(), by: Object.fromEntries(Object.keys(GROUPS).map((g) => [g, ZERO])), methods: new Map(), total: ZERO, count: null }).get(k); };
  for (const p of payments) {
    const s = shiftOf(p);
    if (p.cashier) s.cashiers.add(p.cashier); if (p.bill) s.bills.add(p.bill);
    s.by[p.group] = add(s.by[p.group], p.amount); s.total = add(s.total, p.amount);
    const m = s.methods.get(fold(p.method)) ?? s.methods.set(fold(p.method), { method: p.method, group: p.group, amount: ZERO, payments: 0 }).get(fold(p.method));
    m.amount = add(m.amount, p.amount); m.payments++;
  }
  const unknown = new Map();
  for (const p of payments) if (p.group === 'other') (unknown.get(fold(p.method)) ?? unknown.set(fold(p.method), []).get(fold(p.method))).push(p);
  for (const list of unknown.values()) add_('warning', 'UNKNOWN_METHOD', `POS:${list[0].line}`, `Phương thức "${list[0].method}" không nhận ra (${list.length} lần, ${vn(add(...list.map((p) => p.amount)))}) — không tính vào tiền mặt, chuyển khoản hay thẻ`, 'Đổi tên phương thức cho rõ (vd "Ví ...", "Chuyển khoản ...") hoặc kiểm tiền thật nhận ở đâu');
  if (col.bill_total && col.bill) {
    const bills = new Map();
    for (const p of payments) if (p.bill) (bills.get(fold(p.store) + '|' + fold(p.bill)) ?? bills.set(fold(p.store) + '|' + fold(p.bill), []).get(fold(p.store) + '|' + fold(p.bill))).push(p);
    for (const list of bills.values()) {
      const total = list.find((p) => p.bill_total !== null)?.bill_total ?? null; const paid = add(...list.map((p) => p.amount));
      if (total !== null && cmp(total, paid) !== 0) add_('error', 'TENDER_SUM', `${list[0].store}:${list[0].bill}`, `Hóa đơn ${list[0].bill} (${list[0].store || 'cửa hàng'}): các lần trả ${list.map((p) => `${p.method} ${vn(p.amount)}`).join(' + ')} = ${vn(paid)} ≠ tổng hóa đơn ${vn(total)} (lệch ${vn(sub(paid, total))})`, 'Kiểm thu ngân nhập số tiền / phương thức; sửa trên POS');
    }
    run('K1', 'Tổng các lần trả của mỗi hóa đơn = tổng tiền hóa đơn', true);
  } else run('K1', 'Tổng các lần trả của mỗi hóa đơn = tổng tiền hóa đơn', false, 'file POS không có cột số hóa đơn và tổng tiền hóa đơn');
  for (const p of cancelled) if (p.group === 'transfer' || p.group === 'card' || p.group === 'wallet') add_('info', 'CANCELLED_PAID', `POS:${p.line}`, `Hóa đơn ${p.bill || `dòng ${p.line}`} "${p.status}" nhưng có ${p.method} ${vn(p.amount)} — tiền có thể đã về tài khoản / máy thẻ`, 'Kiểm đã hoàn tiền cho khách chưa; nếu chưa thì theo dõi');

  // cash count
  if (countText) {
    const c = table(countText, 'đếm tiền', ALIASES.count, ['date', 'counted']);
    for (const r of c.records) {
      const where = `đếm tiền:${r._line}`; const g = (k) => (c.col[k] ? money(r[c.col[k]], where, issues) : null);
      const d = parseDate(r[c.col.date]);
      if (!d) { add_('error', 'BAD_DATE', where, `${where}: ngày không đọc được "${r[c.col.date]}"`, 'Sửa ngày'); continue; }
      const row = { line: r._line, store: c.col.store ? T(r[c.col.store]) : '', date: d.iso, shift: c.col.shift ? T(r[c.col.shift]) : '', cashier: c.col.cashier ? T(r[c.col.cashier]) : '', opening: g('opening'), counted: g('counted'), pay_in: g('pay_in'), pay_out: g('pay_out'), deposit: g('deposit'), float: g('float'), reason: c.col.reason ? T(r[c.col.reason]) : '' };
      if (row.counted === null) continue;
      const s = shifts.get(keyOf(row.store, row.date, row.shift));
      if (!s) { add_('warning', 'COUNT_WITHOUT_SALES', where, `Đếm tiền ${nameOf(row)}: không có giao dịch POS nào của ca này`, 'Kiểm tên cửa hàng / ca / ngày cho khớp file POS, hoặc thiếu dữ liệu POS'); continue; }
      if (s.count) { add_('error', 'DUP_COUNT', where, `Đếm tiền ${nameOf(s)}: ca đã có dòng đếm (đếm tiền:${s.count.line})`, 'Giữ một dòng đếm cho mỗi ca'); continue; }
      s.count = row;
      row.expected = sub(add(add(row.opening ?? ZERO, s.by.cash), row.pay_in ?? ZERO), row.pay_out ?? ZERO);
      row.diff = sub(row.counted, row.expected);
      const parts = `đầu ca ${vn(row.opening ?? ZERO)} + tiền mặt bán ${vn(s.by.cash)}${row.pay_in ? ` + thu khác ${vn(row.pay_in)}` : ''}${row.pay_out ? ` − chi khác ${vn(row.pay_out)}` : ''} = ${vn(row.expected)}`;
      if (row.diff !== ZERO) {
        if (row.reason) add_('info', 'CASH_DIFF_EXPLAINED', nameOf(s), `${nameOf(s)}: tiền đếm ${vn(row.counted)} ≠ ${parts} (${row.diff > 0n ? 'thừa' : 'thiếu'} ${vn(row.diff > 0n ? row.diff : -row.diff)}) — lý do: ${row.reason}`, 'Người duyệt xem lý do; ghi nhận chênh lệch theo quy định của cửa hàng');
        else add_('warning', 'CASH_DIFF', nameOf(s), `${nameOf(s)}: tiền đếm ${vn(row.counted)} ≠ ${parts} (${row.diff > 0n ? 'thừa' : 'thiếu'} ${vn(row.diff > 0n ? row.diff : -row.diff)}), chưa có lý do`, 'Đếm lại; kiểm hóa đơn ghi sai phương thức; ghi lý do');
      }
      if (row.deposit !== null && row.float !== null) {
        const exp = sub(row.counted, row.float);
        if (cmp(exp, row.deposit) !== 0) add_('warning', 'DEPOSIT_DIFF', nameOf(s), `${nameOf(s)}: nộp quỹ ${vn(row.deposit)} ≠ tiền đếm ${vn(row.counted)} − để lại két ${vn(row.float)} = ${vn(exp)} (lệch ${vn(sub(row.deposit, exp))})`, 'Kiểm phiếu nộp tiền / số để lại két');
      }
    }
    for (const s of shifts.values()) if (!s.count && s.by.cash !== ZERO) add_('warning', 'NO_COUNT', nameOf(s), `${nameOf(s)}: có tiền mặt bán ${vn(s.by.cash)} nhưng không có dòng đếm tiền`, 'Bổ sung số đếm cuối ca');
    run('K2', 'Tiền mặt đếm = đầu ca + tiền mặt bán (trừ trả hàng) + thu khác − chi khác; nộp quỹ = đếm − để lại két', true);
  } else run('K2', 'Tiền mặt đếm ↔ tiền mặt phải có', false, 'không có file đếm tiền (--dem)');

  // transfer / QR ↔ bank credits
  let bankRows = [];
  if (bankText) {
    const b = table(bankText, 'sao kê', { date: BANK_ALIASES.date, description: BANK_ALIASES.description, reference: BANK_ALIASES.reference, in: BANK_ALIASES.in, signed: BANK_ALIASES.signed }, ['date']);
    if (!b.col.in && !b.col.signed) throw err('MISSING_COLUMN', 'sao kê: thiếu cột "Ghi có" (dùng file sao-ke-chuan của bank-statement-reader)');
    bankRows = b.records.map((r) => { const d = parseDate(r[b.col.date]); return { line: r._line, date: d?.iso ?? null, day: d?.day ?? null, reference: b.col.reference ? T(r[b.col.reference]) : '', description: b.col.description ? T(r[b.col.description]) : '', amount: money(b.col.in ? r[b.col.in] : r[b.col.signed], `sao kê:${r._line}`, issues), payment: null, candidate: false }; })
      .filter((x) => x.amount !== null && x.amount > 0n && x.date);
    const transfers = payments.filter((p) => p.group === 'transfer' && p.amount > 0n).sort((a, c) => a.day - c.day || a.time.localeCompare(c.time) || a.line - c.line);
    for (const p of transfers) {
      const cands = bankRows.filter((x) => !x.payment && cmp(x.amount, p.amount) === 0 && x.day >= p.day && x.day - p.day <= windowDays);
      const strong = p.bill ? cands.filter((x) => fold(x.description + ' ' + x.reference).includes(fold(p.bill))) : [];
      const pick = cands.length === 1 ? cands[0] : strong.length === 1 ? strong[0] : null;
      if (pick) { pick.payment = p; p.bank = pick; p.match = 'đã về'; continue; }
      if (cands.length > 1) { p.match = 'nhiều khoản khớp'; for (const x of cands) x.candidate = true; add_('warning', 'TRANSFER_AMBIGUOUS', `POS:${p.line}`, `${p.method} ${vn(p.amount)} hóa đơn ${p.bill || `dòng ${p.line}`} (${nameOf(shiftOf(p))}): ${cands.length} khoản tiền về cùng số tiền (${cands.map((x) => `sao kê:${x.line}`).join(', ')}) — không tự chọn`, 'Chọn tay theo nội dung chuyển khoản'); }
      else { p.match = 'CHƯA THẤY'; add_('error', 'TRANSFER_NOT_IN_BANK', `POS:${p.line}`, `${p.method} ${vn(p.amount)} hóa đơn ${p.bill || `dòng ${p.line}`} (${nameOf(shiftOf(p))}): không thấy tiền về tài khoản trong ${windowDays} ngày`, 'Kiểm khách trả bằng gì (tiền mặt?), QR có vào tài khoản khác (cá nhân) không'); }
    }
    run('K3', `Mỗi lần trả chuyển khoản / QR có khoản tiền về cùng số tiền trong ${windowDays} ngày`, true);
  } else run('K3', 'Chuyển khoản / QR ↔ sao kê', false, 'không có sao kê (--sao-ke)');

  // wrong payment method hints: a cash difference equal to a missing transfer or to an unexplained bank credit
  if (countText && bankText) {
    for (const s of shifts.values()) {
      const d = s.count?.diff;
      if (!d || d === ZERO) continue;
      if (d > 0n) {
        for (const p of payments.filter((x) => shiftOf(x) === s && x.group === 'transfer' && x.match === 'CHƯA THẤY' && cmp(x.amount, d) === 0))
          add_('warning', 'METHOD_SWAP_SUSPECT', nameOf(s), `${nameOf(s)}: thừa tiền mặt ${vn(d)} đúng bằng ${p.method} hóa đơn ${p.bill || `dòng ${p.line}`} chưa thấy về tài khoản — có thể khách trả tiền mặt mà thu ngân ghi ${p.method}`, 'Hỏi thu ngân; nếu đúng thì sửa phương thức trên POS (và hóa đơn nếu đã in sai)');
      } else {
        const day = parseDate(s.date).day;
        const credits = bankRows.filter((x) => !x.payment && !x.candidate && cmp(x.amount, -d) === 0 && x.day >= day && x.day - day <= windowDays);
        if (credits.length) add_('warning', 'METHOD_SWAP_SUSPECT', nameOf(s), `${nameOf(s)}: thiếu tiền mặt ${vn(-d)} đúng bằng khoản tiền về chưa gắn hóa đơn nào (${credits.map((x) => `sao kê:${x.line} "${x.description}"`).join(', ')}) — có thể khách chuyển khoản mà thu ngân ghi tiền mặt`, 'Hỏi thu ngân; nếu đúng thì sửa phương thức trên POS');
      }
    }
  }

  // card payments ↔ card terminal report per store × day
  const cardDays = [];
  if (cardText) {
    const c = table(cardText, 'máy thẻ', ALIASES.card, ['date', 'amount']);
    const term = new Map();
    for (const r of c.records) {
      const where = `máy thẻ:${r._line}`;
      if (c.col.status && VOID.test(fold(r[c.col.status]))) continue;
      const amount = money(r[c.col.amount], where, issues); if (amount === null) continue;
      const d = parseDate(r[c.col.date]); if (!d) { add_('error', 'BAD_DATE', where, `${where}: ngày không đọc được "${r[c.col.date]}"`, 'Sửa ngày'); continue; }
      const store = c.col.store ? T(r[c.col.store]) : '';
      const k = `${fold(store)}|${d.iso}`; const t = term.get(k) ?? term.set(k, { store, date: d.iso, amount: ZERO, rows: 0 }).get(k); t.amount = add(t.amount, amount); t.rows++;
    }
    const byStore = Boolean(c.col.store);
    const pos = new Map();
    for (const p of payments) if (p.group === 'card') {
      const k = `${byStore ? fold(p.store) : ''}|${p.date}`; const t = pos.get(k) ?? pos.set(k, { store: byStore ? p.store : '', date: p.date, amount: ZERO, payments: 0 }).get(k); t.amount = add(t.amount, p.amount); t.payments++;
    }
    for (const k of [...new Set([...pos.keys(), ...term.keys()])].sort()) {
      const a = pos.get(k); const t = term.get(k);
      const row = { store: a?.store ?? t.store, date: a?.date ?? t.date, pos: a?.amount ?? ZERO, terminal: t?.amount ?? ZERO };
      row.diff = sub(row.terminal, row.pos); cardDays.push(row);
      if (row.diff !== ZERO) add_('error', 'CARD_DIFF', `${row.store || 'tất cả'} · ${row.date}`, `Thẻ ${row.store || '(mọi cửa hàng)'} ngày ${row.date}: máy thẻ ${vn(row.terminal)} ≠ POS ${vn(row.pos)} (lệch ${vn(row.diff)})`, 'Kiểm hóa đơn quẹt thẻ ghi sai phương thức, quẹt hai lần, hoặc hủy trên POS mà không hủy trên máy thẻ');
    }
    run('K4', 'Tiền thẻ trên POS = báo cáo máy thẻ theo cửa hàng × ngày', true);
  } else run('K4', 'Thẻ ↔ báo cáo máy thẻ', false, 'không có báo cáo máy thẻ (--the)');

  const list = [...shifts.values()].map((s) => ({ store: s.store, date: s.date, shift: s.shift, cashiers: [...s.cashiers], bills: s.bills.size, by: s.by, total: s.total, methods: [...s.methods.values()], count: s.count }));
  const n = (lv) => issues.filter((i) => i.level === lv).length;
  const sumBy = (g) => str(add(...list.map((s) => s.by[g])));
  return {
    schema: SCHEMA, window_days: windowDays,
    summary: { stores: new Set(list.map((s) => fold(s.store))).size, shifts: list.length, bills: list.reduce((t, s) => t + s.bills, 0), total: str(add(...list.map((s) => s.total))), ...Object.fromEntries(Object.keys(GROUPS).map((g) => [g, sumBy(g)])),
      cancelled: cancelled.length, transfers: payments.filter((p) => p.group === 'transfer' && p.amount > 0n).length, transfers_matched: payments.filter((p) => p.bank).length,
      errors: n('error'), warnings: n('warning'), infos: n('info'), checks_not_run: checks.filter((c) => !c.ran).map((c) => c.id) },
    shifts: list, payments, cancelled, bank: bankRows, card: cardDays, issues, checks,
    note: 'Chỉ đọc và đối chiếu. Không ghi sổ, không sửa POS; "nghi ghi sai phương thức" chỉ là gợi ý khi số tiền bằng nhau — cần hỏi thu ngân.',
  };
}
