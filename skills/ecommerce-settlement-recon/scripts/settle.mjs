// ecommerce-settlement-recon core: marketplace income / settlement reports per order → check each order's settlement
// (gross − shop discount − refund − fees − tax), compare with the shop's own order list (missing, unsettled = money
// still held by the marketplace, cancelled but paid, refunded but booked as completed), fees by type × month, wallet
// roll (opening + settlements − withdrawals = closing) and withdrawals ↔ bank credits.
// Read-only. No fee schedule, no tax rate: every amount comes from the user's files.
import { parseCsv, toRecords, pickColumn, fold } from './_lib/csv.mjs';
import { parseAmount, add, sub, abs, cmp, str, vn, ZERO } from './_lib/decimal.mjs';
import { parseDate } from './_lib/vndate.mjs';
import { MARKET_ALIASES, isFee, isTax, signOf } from './_lib/marketplace.mjs';
import { BANK_ALIASES } from './_lib/bank-statement.mjs';

export const SCHEMA = 'awesome-ke-toan/ecommerce-settlement-recon-result@1';
const err = (code, message) => Object.assign(new Error(message), { code });
const T = (s) => String(s ?? '').trim();

const SETTLE = { ...MARKET_ALIASES, date: ['Ngày quyết toán', 'Ngày thanh toán', 'Ngày tiền về ví', 'Settlement date', 'Payout date', ...MARKET_ALIASES.date] };
const OWN = { order: MARKET_ALIASES.order, channel: ['Kênh', 'Kênh bán', 'Sàn', 'Channel'], date: ['Ngày đặt', 'Ngày đặt hàng', 'Ngày tạo', 'Ngày', 'Order date'], status: ['Trạng thái', 'Trạng thái đơn', 'Status'], amount: ['Tiền hàng sau giảm giá', 'Tiền hàng sau giảm giá của shop', 'Doanh thu thuần', 'Thành tiền sau giảm', 'Giá trị đơn'] };
const PAYOUT = { channel: ['Kênh', 'Sàn', 'Channel'], date: ['Ngày', 'Ngày rút', 'Ngày yêu cầu', 'Date'], ref: ['Mã giao dịch', 'Mã rút tiền', 'Số tham chiếu', 'Reference'], amount: ['Số tiền', 'Số tiền rút', 'Amount'] };
const WALLET = { channel: ['Kênh', 'Sàn', 'Channel'], opening: ['Số dư đầu kỳ', 'Số dư ví đầu kỳ', 'Opening balance'], closing: ['Số dư cuối kỳ', 'Số dư ví cuối kỳ', 'Closing balance'] };
const CANCELLED = /\bhuy\b|\bcancel/;
const RETURNED = /\btra hang\b|\bhoan tien\b|\bhoan hang\b|\breturn|\brefund/;

function table(text, name, aliases, required) {
  const { header, records } = toRecords(parseCsv(String(text).replace(/^﻿/, '')));
  const col = Object.fromEntries(Object.entries(aliases).map(([k, a]) => [k, pickColumn(header, a)]));
  const miss = required.filter((k) => !col[k]);
  if (miss.length) throw err('MISSING_COLUMN', `${name}: thiếu cột ${miss.map((k) => `"${aliases[k][0]}"`).join(', ')} (thấy: ${header.join(', ')})`);
  return { header, records, col };
}

/** One settlement report → orders { order, date, gross, discount, refund, return_qty, fees{}, taxes{}, settlement }. */
function readSettlement({ channel, name, text }, issues) {
  const { header, records, col } = table(text, name, SETTLE, ['order', 'settlement']);
  const num = (raw, where) => { if (!T(raw)) return null; const p = parseAmount(raw); if (p.value === null) { issues.push({ level: 'error', code: 'BAD_NUMBER', ref: where, message: `${where}: không đọc được số "${raw}"`, action: 'Sửa trong file' }); } return p.value; };
  const used = new Set(Object.values(col).filter(Boolean));
  const feeCols = header.filter((h) => !used.has(h) && isFee(fold(h)));
  const taxCols = header.filter((h) => !used.has(h) && !feeCols.includes(h) && isTax(fold(h)));
  for (const h of header) {
    if (used.has(h) || feeCols.includes(h) || taxCols.includes(h)) continue;
    const vals = records.map((r) => r[h]).filter(Boolean);
    if (vals.length && vals.every((v) => parseAmount(v).value !== null)) issues.push({ level: 'warning', code: 'UNMAPPED_COLUMN', ref: `${channel} · ${h}`, message: `${name}: cột số "${h}" không nhận ra (không phải doanh thu, giảm giá, hoàn tiền, phí, thuế) — không tính vào công thức tiền sàn trả`, action: 'Nếu là phí, đổi tên cột bắt đầu bằng "Phí"; nếu là thuế, bắt đầu bằng "Thuế"' });
  }
  const rows = records.filter((r) => T(r[col.order])).map((r) => {
    const where = `${name}:${r._line}`; const g = (k) => (col[k] ? num(r[col[k]], where) : null);
    return { line: r._line, order: T(r[col.order]), date: col.date ? parseDate(r[col.date])?.iso ?? null : null, gross: g('gross'), discount: g('discount'), refund: g('refund'), return_qty: g('return_qty'), settlement: g('settlement'),
      fees: Object.fromEntries(feeCols.map((h) => [h, num(r[h], where)])), taxes: Object.fromEntries(taxCols.map((h) => [h, num(r[h], where)])) };
  });
  // the dominant sign of a deduction column means "deduction" (Shopee-style files write them negative, others positive)
  const sgn = {}; const sIssues = [];
  for (const k of ['discount', 'refund', 'return_qty']) if (col[k]) sgn[k] = signOf(rows.map((x) => x[k]), col[k], channel, sIssues);
  for (const h of [...feeCols, ...taxCols]) sgn[h] = signOf(rows.map((x) => (h in x.fees ? x.fees[h] : x.taxes[h])), h, channel, sIssues);
  for (const x of sIssues) issues.push({ level: 'warning', code: x.code, ref: channel, message: x.message, action: 'Kiểm các dòng ngược dấu' });
  const pos = (v, s) => (v === null || v === undefined ? ZERO : v * s);
  const orders = new Map();
  for (const x of rows) {
    const o = orders.get(x.order) ?? { channel, file: name, order: x.order, lines: [], date: null, gross: ZERO, discount: ZERO, refund: ZERO, return_qty: ZERO, settlement: ZERO, fees: {}, taxes: {} };
    o.lines.push(x.line); if (x.date && (!o.date || x.date > o.date)) o.date = x.date;
    o.gross = add(o.gross, x.gross ?? ZERO); o.discount = add(o.discount, pos(x.discount, sgn.discount ?? 1n)); o.refund = add(o.refund, pos(x.refund, sgn.refund ?? 1n));
    o.return_qty = add(o.return_qty, pos(x.return_qty, sgn.return_qty ?? 1n)); o.settlement = add(o.settlement, x.settlement ?? ZERO);
    for (const h of feeCols) o.fees[h] = add(o.fees[h] ?? ZERO, pos(x.fees[h], sgn[h]));
    for (const h of taxCols) o.taxes[h] = add(o.taxes[h] ?? ZERO, pos(x.taxes[h], sgn[h]));
    orders.set(x.order, o);
  }
  for (const o of orders.values()) {
    o.net = sub(o.gross, o.discount);
    o.fee = add(...Object.values(o.fees)); o.tax = add(...Object.values(o.taxes));
    o.expected = sub(sub(sub(o.net, o.refund), o.fee), o.tax);
    o.diff = sub(o.settlement, o.expected);
    if (o.diff !== ZERO) issues.push({ level: 'error', code: 'SETTLEMENT_FORMULA', ref: `${channel}:${o.order}`, message: `${channel} đơn ${o.order}: tiền sàn trả ${vn(o.settlement)} ≠ doanh thu ${vn(o.gross)} − giảm giá shop ${vn(o.discount)} − hoàn ${vn(o.refund)} − phí ${vn(o.fee)} − thuế ${vn(o.tax)} = ${vn(o.expected)} (lệch ${vn(o.diff)})${o.lines.length > 1 ? ' — nếu tiền sàn trả là số của cả đơn lặp trên mọi dòng thì bị cộng trùng' : ''}`, action: 'Tìm khoản chưa có trong cột phí / thuế, hoặc hỏi sàn' });
    o.refund_kind = o.settlement < 0n && o.gross === ZERO ? 'trừ lại sau khi đã quyết toán' : o.refund === ZERO ? '' : o.return_qty > 0n ? (cmp(o.refund, o.net) >= 0 ? 'trả hàng, hoàn đủ' : 'trả hàng, hoàn một phần') : 'hoàn tiền không trả hàng';
  }
  return { orders: [...orders.values()], feeCols, taxCols };
}

const money = (raw, where, issues) => { if (!T(raw)) return null; const p = parseAmount(raw); if (p.value === null) issues.push({ level: 'error', code: 'BAD_NUMBER', ref: where, message: `${where}: không đọc được số "${raw}"`, action: 'Sửa trong file' }); return p.value; };

/**
 * reports: [{ channel, name, text }]; ownText, payoutText, walletText, bankText: optional CSV.
 * opts: { cutoff: 'yyyy-mm-dd', windowDays: 3 }
 */
export function reconcile({ reports, ownText = null, payoutText = null, walletText = null, bankText = null }, opts = {}) {
  if (!reports?.length) throw err('NO_DATA', 'Cần ít nhất một báo cáo thu nhập / quyết toán của sàn');
  const windowDays = opts.windowDays ?? 3;
  if (!Number.isInteger(windowDays) || windowDays < 0) throw err('USAGE', '--cua-so: số ngày nguyên ≥ 0');
  const issues = []; const add_ = (level, code, ref, message, action) => issues.push({ level, code, ref, message, action });
  const checks = []; const run = (id, title, ran, why = '') => checks.push({ id, title, ran, why });

  // settlements
  const all = []; const feeCols = new Map();
  for (const r of reports) {
    const s = readSettlement(r, issues);
    for (const o of s.orders) all.push(o);
    feeCols.set(r.channel, [...new Set([...(feeCols.get(r.channel) ?? []), ...s.feeCols, ...s.taxCols])]);
  }
  run('S1', 'Tiền sàn trả từng đơn = doanh thu − giảm giá shop − hoàn − phí − thuế', true);
  const byOrder = new Map();
  for (const o of all) (byOrder.get(o.order) ?? byOrder.set(o.order, []).get(o.order)).push(o);
  for (const [order, list] of byOrder) {
    const files = [...new Set(list.map((o) => o.file))];
    if (list.length > 1 && list.filter((o) => o.settlement > 0n).length > 1) add_('error', 'DUP_SETTLEMENT', `${list[0].channel}:${order}`, `Đơn ${order} được trả tiền ${list.filter((o) => o.settlement > 0n).length} lần (${files.join(', ')}): ${list.map((o) => vn(o.settlement)).join(' + ')}`, 'Kiểm có phải tải trùng báo cáo hay sàn trả trùng');
  }

  // own order list
  const cutoffs = all.map((o) => o.date).filter(Boolean);
  let own = null;
  if (ownText) {
    const { records, col } = table(ownText, 'đơn hàng', OWN, ['order']);
    own = records.filter((r) => T(r[col.order])).map((r) => ({ order: T(r[col.order]), channel: col.channel ? T(r[col.channel]) : '', date: col.date ? parseDate(r[col.date])?.iso ?? null : null, status: col.status ? T(r[col.status]) : '', amount: col.amount ? money(r[col.amount], `đơn hàng:${r._line}`, issues) : null, line: r._line }));
    cutoffs.push(...own.map((o) => o.date).filter(Boolean));
  }
  const cutoff = opts.cutoff ?? cutoffs.sort().at(-1) ?? null;
  const unsettled = [];
  if (own) {
    const ownBy = new Map(own.map((o) => [o.order, o]));
    for (const o of own) {
      const f = fold(o.status); const paid = byOrder.get(o.order);
      if (!paid) {
        if (!CANCELLED.test(f) && !RETURNED.test(f)) {
          const age = o.date && cutoff ? parseDate(cutoff).day - parseDate(o.date).day : null;
          unsettled.push({ ...o, age });
          add_('info', 'UNSETTLED', `${o.channel || '?'}:${o.order}`, `Đơn ${o.order} (${o.channel || 'không rõ kênh'}, ${o.date ?? '?'}, ${o.amount === null ? '?' : vn(o.amount)}) chưa có trong báo cáo của sàn${age === null ? '' : ` — ${age} ngày tính tới ${cutoff}`}`, 'Tiền còn ở sàn: theo dõi tới khi sàn trả');
        }
        continue;
      }
      const sum = add(...paid.map((p) => p.settlement)); const p0 = paid.find((p) => p.gross > 0n);
      if (CANCELLED.test(f) && sum > 0n) add_('warning', 'CANCELLED_BUT_SETTLED', `${paid[0].channel}:${o.order}`, `Đơn ${o.order}: sổ ghi "${o.status}" nhưng sàn đã trả ${vn(sum)}`, 'Kiểm trạng thái đơn; nếu đơn đã giao thì ghi doanh thu');
      if (paid.some((p) => p.refund > 0n) && !RETURNED.test(f) && !CANCELLED.test(f)) add_('warning', 'REFUND_NOT_IN_BOOKS', `${paid[0].channel}:${o.order}`, `Đơn ${o.order}: sổ ghi "${o.status || 'không rõ'}" nhưng sàn đã hoàn ${vn(add(...paid.map((p) => p.refund)))} (${paid.map((p) => p.refund_kind).filter(Boolean).join(', ')})`, 'Ghi giảm doanh thu / nhập lại kho theo chứng từ hoàn');
      if (o.amount !== null && p0 && cmp(o.amount, p0.net) !== 0) add_('warning', 'AMOUNT_DIFF', `${p0.channel}:${o.order}`, `Đơn ${o.order}: sổ ${vn(o.amount)} ≠ sàn ${vn(p0.net)} (doanh thu ${vn(p0.gross)} − giảm giá shop ${vn(p0.discount)}), lệch ${vn(sub(o.amount, p0.net))}`, 'Kiểm giá / giảm giá trên đơn');
    }
    for (const [order, list] of byOrder) if (!ownBy.has(order)) add_('warning', 'NOT_IN_BOOKS', `${list[0].channel}:${order}`, `Đơn ${order}: sàn trả ${vn(add(...list.map((p) => p.settlement)))} nhưng không có trong danh sách đơn của shop`, 'Ghi doanh thu nếu đơn có thật; kiểm bộ lọc khi xuất danh sách đơn');
    run('S2', 'Đối chiếu danh sách đơn của shop: thiếu, chưa được trả, hủy mà được trả, hoàn mà sổ chưa ghi, lệch tiền', true);
  } else run('S2', 'Đối chiếu danh sách đơn của shop', false, 'không có file đơn hàng (--don)');

  // payouts, wallet
  const channels = [...new Set(reports.map((r) => r.channel))];
  let payouts = [];
  if (payoutText) {
    const { records, col } = table(payoutText, 'rút tiền', PAYOUT, ['date', 'amount']);
    payouts = records.map((r) => ({ channel: col.channel ? T(r[col.channel]) : (channels.length === 1 ? channels[0] : ''), date: parseDate(r[col.date])?.iso ?? null, ref: col.ref ? T(r[col.ref]) : '', amount: money(r[col.amount], `rút tiền:${r._line}`, issues), line: r._line, bank: null }))
      .filter((p) => p.amount !== null);
    for (const p of payouts) {
      if (!p.date) add_('error', 'BAD_DATE', `rút tiền:${p.line}`, `rút tiền dòng ${p.line}: ngày không đọc được`, 'Sửa ngày');
      if (p.amount < 0n) p.amount = -p.amount; // some exports write withdrawals negative
      if (!channels.some((c) => fold(c) === fold(p.channel))) add_('warning', 'PAYOUT_CHANNEL', `rút tiền:${p.line}`, `rút tiền dòng ${p.line}: kênh "${p.channel}" không có báo cáo sàn nào`, 'Sửa tên kênh cho khớp tên đã đặt cho báo cáo');
    }
  }
  const summary = channels.map((ch) => {
    const os = all.filter((o) => o.channel === ch);
    const ps = payouts.filter((p) => fold(p.channel) === fold(ch));
    const un = unsettled.filter((o) => fold(o.channel) === fold(ch));
    return { channel: ch, orders: new Set(os.map((o) => o.order)).size, gross: add(...os.map((o) => o.gross)), discount: add(...os.map((o) => o.discount)), refund: add(...os.map((o) => o.refund)), fee: add(...os.map((o) => o.fee)), tax: add(...os.map((o) => o.tax)), settlement: add(...os.map((o) => o.settlement)),
      payouts: add(...ps.map((p) => p.amount)), opening: null, closing_stated: null, closing_computed: null, unsettled_orders: un.length, unsettled_amount: add(...un.map((o) => o.amount ?? ZERO)) };
  });
  if (walletText) {
    const { records, col } = table(walletText, 'ví sàn', WALLET, ['channel', 'opening']);
    for (const r of records) {
      const s = summary.find((x) => fold(x.channel) === fold(r[col.channel]));
      if (!s) { add_('warning', 'WALLET_CHANNEL', `ví sàn:${r._line}`, `ví sàn dòng ${r._line}: kênh "${r[col.channel]}" không có báo cáo sàn nào`, 'Sửa tên kênh'); continue; }
      s.opening = money(r[col.opening], `ví sàn:${r._line}`, issues);
      s.closing_stated = col.closing ? money(r[col.closing], `ví sàn:${r._line}`, issues) : null;
    }
  }
  for (const s of summary) {
    if (s.opening === null) continue;
    s.closing_computed = sub(add(s.opening, s.settlement), s.payouts);
    if (s.closing_stated !== null && cmp(s.closing_computed, s.closing_stated) !== 0) add_('error', 'WALLET_MISMATCH', s.channel, `Ví ${s.channel}: đầu kỳ ${vn(s.opening)} + sàn trả ${vn(s.settlement)} − rút ${vn(s.payouts)} = ${vn(s.closing_computed)} ≠ số dư cuối kỳ ${vn(s.closing_stated)} (lệch ${vn(sub(s.closing_stated, s.closing_computed))})`, 'Thiếu báo cáo / thiếu lần rút tiền, hoặc có khoản sàn trừ ngoài đơn');
  }
  run('S3', 'Ví sàn: đầu kỳ + sàn trả − rút = cuối kỳ', Boolean(walletText) && Boolean(payoutText), !walletText ? 'không có file ví sàn (--vi)' : !payoutText ? 'không có file rút tiền (--rut)' : '');

  // withdrawals ↔ bank credits
  let bankRows = [];
  if (bankText) {
    const { records, col } = table(bankText, 'sao kê', { date: BANK_ALIASES.date, description: BANK_ALIASES.description, reference: BANK_ALIASES.reference, in: BANK_ALIASES.in, signed: BANK_ALIASES.signed }, ['date']);
    if (!col.in && !col.signed) throw err('MISSING_COLUMN', 'sao kê: thiếu cột "Ghi có" (dùng file sao-ke-chuan của bank-statement-reader)');
    bankRows = records.map((r) => ({ line: r._line, date: parseDate(r[col.date])?.iso ?? null, reference: col.reference ? T(r[col.reference]) : '', description: col.description ? T(r[col.description]) : '', amount: money(col.in ? r[col.in] : r[col.signed], `sao kê:${r._line}`, issues), payout: null }))
      .filter((b) => b.amount !== null && b.amount > 0n && b.date);
  }
  if (payoutText && bankText) {
    const dayOf = (iso) => parseDate(iso).day;
    for (const p of [...payouts].filter((x) => x.date).sort((a, b) => a.date.localeCompare(b.date))) {
      const cands = bankRows.filter((b) => !b.payout && cmp(b.amount, p.amount) === 0 && dayOf(b.date) >= dayOf(p.date) && dayOf(b.date) - dayOf(p.date) <= windowDays);
      const strong = cands.filter((b) => (p.ref && fold(b.description + ' ' + b.reference).includes(fold(p.ref))) || fold(b.description).includes(fold(p.channel)));
      const pick = cands.length === 1 ? cands[0] : strong.length === 1 ? strong[0] : null;
      if (pick) { pick.payout = p; p.bank = pick; continue; }
      if (cands.length > 1) add_('warning', 'PAYOUT_AMBIGUOUS', `rút tiền:${p.line}`, `Rút ${p.channel} ${p.ref || ''} ${p.date} ${vn(p.amount)}: ${cands.length} khoản tiền về cùng số tiền (${cands.map((b) => `sao kê:${b.line}`).join(', ')}) — không tự chọn`, 'Chọn tay theo nội dung chuyển khoản');
      else add_('error', 'PAYOUT_NOT_IN_BANK', `rút tiền:${p.line}`, `Rút ${p.channel} ${p.ref || ''} ${p.date} ${vn(p.amount)}: không thấy tiền về tài khoản trong ${windowDays} ngày`, 'Kiểm sao kê (tài khoản nhận, kỳ sao kê) hoặc hỏi sàn');
    }
    for (const b of bankRows) if (!b.payout && channels.some((c) => fold(b.description).includes(fold(c)))) add_('warning', 'BANK_UNEXPLAINED', `sao kê:${b.line}`, `Sao kê dòng ${b.line} ${b.date} ${vn(b.amount)} "${b.description}" có tên sàn nhưng không khớp lần rút tiền nào`, 'Kiểm là tiền gì (hoàn phí, bồi thường, rút tiền thiếu trong file)');
    run('S4', `Mỗi lần rút tiền có khoản tiền về cùng số tiền trong ${windowDays} ngày`, true);
  } else run('S4', 'Rút tiền ↔ sao kê', false, !payoutText ? 'không có file rút tiền (--rut)' : 'không có sao kê (--sao-ke)');

  // fees by channel × column × month
  const fees = [];
  for (const o of all) for (const [kind, m] of [['phí', o.fees], ['thuế', o.taxes]]) for (const [h, v] of Object.entries(m)) {
    if (v === ZERO) continue;
    const month = o.date ? o.date.slice(0, 7) : '(không rõ)';
    const f = fees.find((x) => x.channel === o.channel && x.column === h && x.month === month) ?? fees[fees.push({ channel: o.channel, kind, column: h, month, amount: ZERO, orders: 0 }) - 1];
    f.amount = add(f.amount, v); f.orders++;
  }

  const n = (lv) => issues.filter((i) => i.level === lv).length;
  return {
    schema: SCHEMA, cutoff, window_days: windowDays,
    summary: { channels: channels.length, orders_settled: byOrder.size, settlement_total: str(add(...all.map((o) => o.settlement))), unsettled_orders: unsettled.length, unsettled_amount: str(add(...unsettled.map((o) => o.amount ?? ZERO))), payouts: payouts.length, payouts_matched: payouts.filter((p) => p.bank).length, errors: n('error'), warnings: n('warning'), infos: n('info'), checks_not_run: checks.filter((c) => !c.ran).map((c) => c.id) },
    channels: summary, orders: all, unsettled, payouts, bank: bankRows, fees, issues, checks,
    note: 'Chỉ đọc và đối chiếu. Không có biểu phí hay thuế suất dựng sẵn; không hạch toán; "loại hoàn" chỉ là phân loại theo số trong báo cáo.',
  };
}
