// cod-reconciliation core: carrier COD reconciliation reports (one row per waybill) → check each waybill's net
// (COD + compensation − fees − tax), group into transfer sessions and match each session to a bank credit, compare
// with the shop's own COD order list (COD collected short, delivered but not yet reconciled, return fee on a delivered
// parcel, returned but COD collected, lost without compensation, status disagreements), fees by carrier × column × month.
// Read-only. No carrier price list: every amount comes from the user's files.
import { parseCsv, toRecords, pickColumn, fold } from './_lib/csv.mjs';
import { parseAmount, add, sub, cmp, str, vn, ZERO } from './_lib/decimal.mjs';
import { parseDate } from './_lib/vndate.mjs';
import { isFee, isTax, signOf } from './_lib/marketplace.mjs';
import { BANK_ALIASES } from './_lib/bank-statement.mjs';

export const SCHEMA = 'awesome-ke-toan/cod-reconciliation-result@1';
const err = (code, message) => Object.assign(new Error(message), { code });
const T = (s) => String(s ?? '').trim();

const ORDER = ['Mã đơn shop', 'Mã đơn khách hàng', 'Mã đơn hàng', 'Mã đơn', 'Số đơn', 'Order ID', 'Mã tham chiếu'];
const TRACKING = ['Mã vận đơn', 'Mã vận chuyển', 'Mã đơn vận chuyển', 'Mã vận đơn hãng', 'Waybill', 'Tracking number', 'Tracking'];
export const ALIASES = {
  carrier: {
    tracking: TRACKING, order: ORDER,
    session: ['Mã phiên', 'Phiên đối soát', 'Mã đối soát', 'Mã phiên đối soát', 'Kỳ đối soát', 'Session'],
    date: ['Ngày đối soát', 'Ngày chuyển tiền', 'Ngày thanh toán', 'Ngày giao thành công', 'Ngày giao', 'Ngày', 'Date'],
    status: ['Trạng thái', 'Trạng thái đơn', 'Trạng thái vận đơn', 'Status'],
    cod: ['Tiền thu hộ', 'Tiền COD', 'COD', 'Thu hộ', 'Số tiền thu hộ', 'COD amount'],
    compensation: ['Bồi thường', 'Tiền bồi thường', 'Compensation'],
    net: ['Thực nhận', 'Tiền chuyển trả', 'Số tiền chuyển', 'Tiền shop nhận', 'Số tiền thanh toán', 'Net amount'],
  },
  own: {
    order: ORDER, tracking: TRACKING,
    carrier: ['Hãng', 'Hãng vận chuyển', 'Đơn vị vận chuyển', 'Nhà vận chuyển', 'Carrier'],
    date: ['Ngày gửi', 'Ngày gửi hàng', 'Ngày tạo', 'Ngày đặt', 'Ngày', 'Date'],
    status: ['Trạng thái', 'Trạng thái đơn', 'Trạng thái giao', 'Status'],
    cod: ['Tiền thu hộ', 'Tiền COD', 'COD', 'Thu hộ', 'Số tiền thu hộ'],
  },
};

const CANCELLED = /\bhuy\b|\bcancel/;
const RETURNED = /\bhoan hang\b|\bchuyen hoan\b|\bda hoan\b|\bhoan ve\b|\bhoan tra\b|\btra hang\b|\breturn/;
const LOST = /\bthat lac\b|\bmat hang\b|\bhu hong\b|\blost\b|\bdamage/;
const DELIVERED = /\bgiao thanh cong\b|\bda giao\b|\bdelivered\b|\bhoan thanh\b|\bthanh cong\b/;
/** delivered | returned | lost | cancelled | transit | '' (no status). "Hoàn thành" means completed, not returned. */
export function statusOf(s) {
  const f = fold(s);
  if (!f) return '';
  if (CANCELLED.test(f)) return 'cancelled';
  if (RETURNED.test(f)) return 'returned';
  if (LOST.test(f)) return 'lost';
  if (DELIVERED.test(f)) return 'delivered';
  return 'transit';
}
const RETURN_FEE = (f) => /\bhoan\b|\breturn/.test(f);

function table(text, name, aliases, required) {
  const { header, records } = toRecords(parseCsv(String(text).replace(/^﻿/, '')));
  const col = Object.fromEntries(Object.entries(aliases).map(([k, a]) => [k, pickColumn(header, a)]));
  const miss = required.filter((k) => !col[k]);
  if (miss.length) throw err('MISSING_COLUMN', `${name}: thiếu cột ${miss.map((k) => `"${aliases[k][0]}"`).join(', ')} (thấy: ${header.join(', ')})`);
  return { header, records, col };
}
const money = (raw, where, issues) => { if (!T(raw)) return null; const p = parseAmount(raw); if (p.value === null) issues.push({ level: 'error', code: 'BAD_NUMBER', ref: where, message: `${where}: không đọc được số "${raw}"`, action: 'Sửa trong file' }); return p.value; };

/** One carrier report → waybills { carrier, file, session, tracking, order, date, status, cod, compensation, fees{}, taxes{}, net }. */
function readCarrier({ carrier, name, text }, issues) {
  const { header, records, col } = table(text, name, ALIASES.carrier, ['tracking', 'cod', 'net']);
  const used = new Set(Object.values(col).filter(Boolean));
  const feeCols = header.filter((h) => !used.has(h) && isFee(fold(h)));
  const taxCols = header.filter((h) => !used.has(h) && !feeCols.includes(h) && isTax(fold(h)));
  for (const h of header) {
    if (used.has(h) || feeCols.includes(h) || taxCols.includes(h)) continue;
    const vals = records.map((r) => r[h]).filter(Boolean);
    if (vals.length && vals.every((v) => parseAmount(v).value !== null)) issues.push({ level: 'warning', code: 'UNMAPPED_COLUMN', ref: `${carrier} · ${h}`, message: `${name}: cột số "${h}" không nhận ra (không phải tiền thu hộ, bồi thường, phí, thuế, thực nhận) — không tính vào công thức thực nhận`, action: 'Nếu là phí, đổi tên cột bắt đầu bằng "Phí"; nếu là thuế, bắt đầu bằng "Thuế"' });
  }
  const rows = records.filter((r) => T(r[col.tracking])).map((r) => {
    const where = `${name}:${r._line}`; const g = (k) => (col[k] ? money(r[col[k]], where, issues) : null);
    const d = col.date && T(r[col.date]) ? parseDate(r[col.date]) : null;
    if (col.date && T(r[col.date]) && !d) issues.push({ level: 'error', code: 'BAD_DATE', ref: where, message: `${where}: ngày không đọc được "${r[col.date]}"`, action: 'Sửa ngày' });
    return { line: r._line, tracking: T(r[col.tracking]), order: col.order ? T(r[col.order]) : '', session: col.session ? T(r[col.session]) : '', date: d?.iso ?? null, status: col.status ? T(r[col.status]) : '',
      cod: g('cod'), compensation: g('compensation'), net: g('net'),
      fees: Object.fromEntries(feeCols.map((h) => [h, money(r[h], where, issues)])), taxes: Object.fromEntries(taxCols.map((h) => [h, money(r[h], where, issues)])) };
  });
  // dominant sign of a fee / tax column = deduction (some carriers write fees negative, others positive)
  const sgn = {}; const sIssues = [];
  for (const h of [...feeCols, ...taxCols]) sgn[h] = signOf(rows.map((x) => (h in x.fees ? x.fees[h] : x.taxes[h])), h, carrier, sIssues);
  for (const x of sIssues) issues.push({ level: 'warning', code: x.code, ref: carrier, message: x.message, action: 'Kiểm các dòng ngược dấu' });
  const pos = (v, s) => (v === null || v === undefined ? ZERO : v * s);
  const bills = new Map();
  for (const x of rows) {
    const sessionKey = x.session || x.date || name;
    const key = `${sessionKey}\u0000${x.tracking}`;
    const b = bills.get(key) ?? { carrier, file: name, session: sessionKey, tracking: x.tracking, order: '', lines: [], date: null, status: '', cod: ZERO, compensation: ZERO, net: ZERO, fees: {}, taxes: {} };
    b.lines.push(x.line); if (x.date && (!b.date || x.date > b.date)) b.date = x.date;
    if (x.order) b.order = x.order; if (x.status) b.status = x.status;
    b.cod = add(b.cod, x.cod ?? ZERO); b.compensation = add(b.compensation, x.compensation ?? ZERO); b.net = add(b.net, x.net ?? ZERO);
    for (const h of feeCols) b.fees[h] = add(b.fees[h] ?? ZERO, pos(x.fees[h], sgn[h]));
    for (const h of taxCols) b.taxes[h] = add(b.taxes[h] ?? ZERO, pos(x.taxes[h], sgn[h]));
    bills.set(key, b);
  }
  for (const b of bills.values()) {
    b.state = statusOf(b.status);
    b.fee = add(...Object.values(b.fees)); b.tax = add(...Object.values(b.taxes));
    b.return_fee = add(...Object.entries(b.fees).filter(([h]) => RETURN_FEE(fold(h))).map(([, v]) => v));
    b.expected = sub(sub(add(b.cod, b.compensation), b.fee), b.tax);
    b.diff = sub(b.net, b.expected);
    const ref = `${carrier}:${b.tracking}`;
    if (b.diff !== ZERO) issues.push({ level: 'error', code: 'NET_FORMULA', ref, message: `${carrier} vận đơn ${b.tracking}: thực nhận ${vn(b.net)} ≠ thu hộ ${vn(b.cod)}${b.compensation !== ZERO ? ` + bồi thường ${vn(b.compensation)}` : ''} − phí ${vn(b.fee)}${b.tax !== ZERO ? ` − thuế ${vn(b.tax)}` : ''} = ${vn(b.expected)} (lệch ${vn(b.diff)})`, action: 'Tìm khoản hãng trừ chưa có cột, hoặc khiếu nại hãng' });
    if (b.return_fee > 0n && b.state === 'delivered') issues.push({ level: 'warning', code: 'RETURN_FEE_ON_DELIVERED', ref, message: `${carrier} vận đơn ${b.tracking}: trạng thái "${b.status}" nhưng bị trừ phí hoàn ${vn(b.return_fee)}`, action: 'Khiếu nại hãng nếu đơn không chuyển hoàn' });
    if (b.cod > 0n && (b.state === 'returned' || b.state === 'lost' || b.state === 'cancelled')) issues.push({ level: 'warning', code: 'COD_ON_RETURN', ref, message: `${carrier} vận đơn ${b.tracking}: trạng thái "${b.status}" nhưng hãng ghi đã thu hộ ${vn(b.cod)}`, action: 'Hỏi hãng: giao một phần hay ghi sai trạng thái' });
    if (b.state === 'lost' && b.compensation === ZERO) issues.push({ level: 'warning', code: 'LOST_PARCEL', ref, message: `${carrier} vận đơn ${b.tracking}: "${b.status}", chưa có bồi thường trong phiên này`, action: 'Lập hồ sơ đòi bồi thường hãng' });
  }
  return { bills: [...bills.values()], feeCols, taxCols };
}

/**
 * reports: [{ carrier, name, text }]; ownText, bankText: optional CSV.
 * opts: { cutoff: 'yyyy-mm-dd', windowDays: 3 }
 */
export function reconcile({ reports, ownText = null, bankText = null }, opts = {}) {
  if (!reports?.length) throw err('NO_DATA', 'Cần ít nhất một bảng đối soát COD của hãng vận chuyển');
  const windowDays = opts.windowDays ?? 3;
  if (!Number.isInteger(windowDays) || windowDays < 0) throw err('USAGE', '--cua-so: số ngày nguyên ≥ 0');
  const issues = []; const add_ = (level, code, ref, message, action) => issues.push({ level, code, ref, message, action });
  const checks = []; const run = (id, title, ran, why = '') => checks.push({ id, title, ran, why });

  const bills = [];
  for (const r of reports) for (const b of readCarrier(r, issues).bills) bills.push(b);
  run('C1', 'Thực nhận từng vận đơn = thu hộ + bồi thường − phí − thuế', true);
  run('C2', 'Trạng thái ↔ tiền: phí hoàn trên đơn đã giao, đơn hoàn / thất lạc mà vẫn thu hộ, thất lạc chưa bồi thường', bills.some((b) => b.status), 'bảng đối soát không có cột trạng thái');
  const carriers = [...new Set(reports.map((r) => r.carrier))];
  const byTracking = new Map();
  for (const b of bills) (byTracking.get(fold(b.tracking)) ?? byTracking.set(fold(b.tracking), []).get(fold(b.tracking))).push(b);
  for (const list of byTracking.values()) {
    const paid = list.filter((b) => b.cod > 0n);
    if (paid.length > 1) add_('error', 'DUP_COD', `${paid[0].carrier}:${paid[0].tracking}`, `Vận đơn ${paid[0].tracking}: tiền thu hộ được đối soát ${paid.length} lần (${paid.map((b) => `phiên ${b.session}: ${vn(b.cod)}`).join('; ')})`, 'Kiểm có phải tải trùng bảng đối soát hay hãng trả trùng');
  }

  // shop's own COD order list
  const cutoffs = bills.map((b) => b.date).filter(Boolean);
  let own = null;
  if (ownText) {
    const { records, col } = table(ownText, 'đơn COD', ALIASES.own, []);
    if (!col.order && !col.tracking) throw err('MISSING_COLUMN', 'đơn COD: thiếu cột "Mã vận đơn" hoặc "Mã đơn"');
    own = records.filter((r) => T(col.tracking ? r[col.tracking] : '') || T(col.order ? r[col.order] : '')).map((r) => ({
      order: col.order ? T(r[col.order]) : '', tracking: col.tracking ? T(r[col.tracking]) : '', carrier: col.carrier ? T(r[col.carrier]) : (carriers.length === 1 ? carriers[0] : ''),
      date: col.date ? parseDate(r[col.date])?.iso ?? null : null, status: col.status ? T(r[col.status]) : '', cod: col.cod ? money(r[col.cod], `đơn COD:${r._line}`, issues) : null, line: r._line }));
    cutoffs.push(...own.map((o) => o.date).filter(Boolean));
  }
  const cutoff = opts.cutoff ?? [...cutoffs].sort().at(-1) ?? null;
  const pending = [];
  if (own) {
    const byOrder = new Map();
    for (const b of bills) if (b.order) (byOrder.get(fold(b.order)) ?? byOrder.set(fold(b.order), []).get(fold(b.order))).push(b);
    const seen = new Set();
    for (const o of own) {
      const list = (o.tracking ? byTracking.get(fold(o.tracking)) : null) ?? (o.order ? byOrder.get(fold(o.order)) : null);
      const ref = `${o.carrier || '?'}:${o.tracking || o.order}`; const label = o.tracking ? `vận đơn ${o.tracking}${o.order ? ` (đơn ${o.order})` : ''}` : `đơn ${o.order}`;
      const st = statusOf(o.status);
      if (!list) {
        if (o.cod === null || o.cod <= 0n || st === 'returned' || st === 'cancelled') continue;
        const age = o.date && cutoff ? parseDate(cutoff).day - parseDate(o.date).day : null;
        const kind = st === 'delivered' ? 'NOT_REMITTED' : st === 'lost' ? 'LOST_PARCEL' : 'IN_TRANSIT';
        pending.push({ ...o, state: st, kind, age });
        const tail = `${age === null ? '' : ` — ${age} ngày tính tới ${cutoff}`}`;
        if (kind === 'NOT_REMITTED') add_('warning', kind, ref, `${o.carrier || 'Không rõ hãng'} ${label}: sổ ghi "${o.status}", thu hộ ${vn(o.cod)}, chưa có trong bảng đối soát nào${tail}`, 'Hỏi hãng lịch đối soát; quá hạn thì khiếu nại');
        else if (kind === 'LOST_PARCEL') add_('warning', kind, ref, `${o.carrier || 'Không rõ hãng'} ${label}: sổ ghi "${o.status}", chưa có trong bảng đối soát nào${tail}`, 'Lập hồ sơ đòi bồi thường hãng');
        else add_('info', kind, ref, `${o.carrier || 'Không rõ hãng'} ${label}: sổ ghi "${o.status || 'không rõ'}", thu hộ ${vn(o.cod)}, chưa đối soát${tail}`, 'Theo dõi tới khi giao xong và được đối soát');
        continue;
      }
      for (const b of list) seen.add(b);
      const got = add(...list.map((b) => b.cod)); const bst = list.map((b) => b.state).find(Boolean) ?? '';
      const delivered = list.some((b) => b.cod > 0n || b.state === 'delivered');
      if (o.cod !== null && delivered && list.filter((b) => b.cod > 0n).length < 2 && cmp(got, o.cod) !== 0) add_('error', 'COD_DIFF', ref, `${list[0].carrier} ${label}: hãng ghi thu hộ ${vn(got)}, sổ ${vn(o.cod)} (${got < o.cod ? 'thiếu' : 'thừa'} ${vn(got < o.cod ? sub(o.cod, got) : sub(got, o.cod))})`, 'Khiếu nại hãng hoặc sửa số thu hộ trong sổ');
      const pair = new Set([st, bst]);
      if (st && bst && st !== bst && pair.has('delivered') && (pair.has('returned') || pair.has('lost') || pair.has('cancelled'))) add_('warning', 'STATUS_DIFF', ref, `${list[0].carrier} ${label}: sổ ghi "${o.status}", hãng ghi "${list.find((b) => b.state === bst).status}"`, 'Xác minh với hãng; sửa trạng thái đơn và doanh thu cho đúng');
    }
    for (const b of bills) if (!seen.has(b)) add_('warning', 'NOT_IN_BOOKS', `${b.carrier}:${b.tracking}`, `${b.carrier} vận đơn ${b.tracking}${b.order ? ` (đơn ${b.order})` : ''}: có trong bảng đối soát (thu hộ ${vn(b.cod)}, thực nhận ${vn(b.net)}) nhưng không có trong danh sách đơn của shop`, 'Ghi đơn nếu có thật; kiểm bộ lọc khi xuất danh sách');
    run('C3', 'Đối chiếu danh sách đơn COD của shop: thu thiếu / thừa, đã giao mà chưa đối soát, lệch trạng thái, đơn lạ', true);
  } else run('C3', 'Đối chiếu danh sách đơn COD của shop', false, 'không có file đơn COD (--don)');

  // transfer sessions ↔ bank credits
  const sessions = [];
  for (const b of bills) {
    const s = sessions.find((x) => x.carrier === b.carrier && x.file === b.file && x.session === b.session) ?? sessions[sessions.push({ carrier: b.carrier, file: b.file, session: b.session, date: null, waybills: 0, cod: ZERO, fee: ZERO, tax: ZERO, compensation: ZERO, net: ZERO, bank: null, state: '' }) - 1];
    s.waybills++; s.cod = add(s.cod, b.cod); s.fee = add(s.fee, b.fee); s.tax = add(s.tax, b.tax); s.compensation = add(s.compensation, b.compensation); s.net = add(s.net, b.net);
    if (b.date && (!s.date || b.date > s.date)) s.date = b.date;
  }
  let bankRows = [];
  if (bankText) {
    const { records, col } = table(bankText, 'sao kê', { date: BANK_ALIASES.date, description: BANK_ALIASES.description, reference: BANK_ALIASES.reference, in: BANK_ALIASES.in, signed: BANK_ALIASES.signed }, ['date']);
    if (!col.in && !col.signed) throw err('MISSING_COLUMN', 'sao kê: thiếu cột "Ghi có" (dùng file sao-ke-chuan của bank-statement-reader)');
    bankRows = records.map((r) => ({ line: r._line, date: parseDate(r[col.date])?.iso ?? null, reference: col.reference ? T(r[col.reference]) : '', description: col.description ? T(r[col.description]) : '', amount: money(col.in ? r[col.in] : r[col.signed], `sao kê:${r._line}`, issues), session: null }))
      .filter((b) => b.amount !== null && b.amount > 0n && b.date);
    const dayOf = (iso) => parseDate(iso).day;
    for (const s of [...sessions].sort((a, b) => (a.date ?? '').localeCompare(b.date ?? ''))) {
      const ref = `${s.carrier}:phiên ${s.session}`; const when = s.session === s.date ? `phiên ${s.session}` : `phiên ${s.session} (${s.date})`;
      if (s.net <= 0n) { s.state = 'không có tiền về'; add_('info', 'SESSION_NOT_POSITIVE', ref, `${s.carrier} phiên ${s.session}: thực nhận ${vn(s.net)} — hãng không chuyển tiền; khoản âm thường được trừ vào phiên sau`, 'Theo dõi khoản hãng trừ ở phiên sau'); continue; }
      if (!s.date) { s.state = 'không rõ ngày'; add_('warning', 'SESSION_NO_DATE', ref, `${s.carrier} phiên ${s.session}: không có ngày — không khớp được với sao kê`, 'Thêm cột ngày đối soát'); continue; }
      const cands = bankRows.filter((b) => !b.session && cmp(b.amount, s.net) === 0 && dayOf(b.date) >= dayOf(s.date) && dayOf(b.date) - dayOf(s.date) <= windowDays);
      const strong = cands.filter((b) => fold(b.description + ' ' + b.reference).includes(fold(s.carrier)) || fold(b.description + ' ' + b.reference).includes(fold(s.session)));
      const pick = cands.length === 1 ? cands[0] : strong.length === 1 ? strong[0] : null;
      if (pick) { pick.session = s; s.bank = pick; s.state = 'đã về'; continue; }
      if (cands.length > 1) { s.state = 'nhiều khoản khớp'; add_('warning', 'SESSION_AMBIGUOUS', ref, `${s.carrier} ${when} ${vn(s.net)}: ${cands.length} khoản tiền về cùng số tiền (${cands.map((b) => `sao kê:${b.line}`).join(', ')}) — không tự chọn`, 'Chọn tay theo nội dung chuyển khoản'); }
      else { s.state = 'CHƯA THẤY'; add_('error', 'SESSION_NOT_IN_BANK', ref, `${s.carrier} ${when} ${vn(s.net)}: không thấy tiền về tài khoản trong ${windowDays} ngày`, 'Kiểm sao kê (tài khoản nhận, kỳ) hoặc khiếu nại hãng'); }
    }
    for (const b of bankRows) if (!b.session && carriers.some((c) => fold(b.description).includes(fold(c)))) add_('warning', 'BANK_UNEXPLAINED', `sao kê:${b.line}`, `Sao kê dòng ${b.line} ${b.date} ${vn(b.amount)} "${b.description}" có tên hãng nhưng không khớp phiên đối soát nào`, 'Kiểm là tiền gì (bồi thường, phiên thiếu trong file)');
    run('C4', `Mỗi phiên đối soát có khoản tiền về cùng số tiền trong ${windowDays} ngày`, true);
  } else run('C4', 'Phiên đối soát ↔ sao kê', false, 'không có sao kê (--sao-ke)');

  const summary = carriers.map((c) => {
    const bs = bills.filter((b) => b.carrier === c); const ss = sessions.filter((s) => s.carrier === c);
    const pd = pending.filter((o) => fold(o.carrier) === fold(c));
    return { carrier: c, waybills: bs.length, delivered: bs.filter((b) => b.state === 'delivered').length, returned: bs.filter((b) => b.state === 'returned').length, lost: bs.filter((b) => b.state === 'lost').length,
      cod: add(...bs.map((b) => b.cod)), compensation: add(...bs.map((b) => b.compensation)), fee: add(...bs.map((b) => b.fee)), tax: add(...bs.map((b) => b.tax)), net: add(...bs.map((b) => b.net)),
      sessions: ss.length, received: add(...ss.filter((s) => s.bank).map((s) => s.net)), not_received: bankText ? add(...ss.filter((s) => !s.bank && s.net > 0n).map((s) => s.net)) : null,
      not_remitted: add(...pd.filter((o) => o.kind === 'NOT_REMITTED').map((o) => o.cod)), in_transit: add(...pd.filter((o) => o.kind === 'IN_TRANSIT').map((o) => o.cod)) };
  });

  // fees by carrier × column × month
  const fees = [];
  for (const b of bills) for (const [kind, m] of [['phí', b.fees], ['thuế', b.taxes]]) for (const [h, v] of Object.entries(m)) {
    if (v === ZERO) continue;
    const month = b.date ? b.date.slice(0, 7) : '(không rõ)';
    const f = fees.find((x) => x.carrier === b.carrier && x.column === h && x.month === month) ?? fees[fees.push({ carrier: b.carrier, kind, column: h, month, amount: ZERO, waybills: 0 }) - 1];
    f.amount = add(f.amount, v); f.waybills++;
  }

  const n = (lv) => issues.filter((i) => i.level === lv).length;
  return {
    schema: SCHEMA, cutoff, window_days: windowDays,
    summary: { carriers: carriers.length, waybills: bills.length, cod_total: str(add(...bills.map((b) => b.cod))), net_total: str(add(...bills.map((b) => b.net))), sessions: sessions.length, sessions_matched: sessions.filter((s) => s.bank).length,
      not_remitted: pending.filter((o) => o.kind === 'NOT_REMITTED').length, not_remitted_amount: str(add(...pending.filter((o) => o.kind === 'NOT_REMITTED').map((o) => o.cod))),
      in_transit: pending.filter((o) => o.kind === 'IN_TRANSIT').length, errors: n('error'), warnings: n('warning'), infos: n('info'), checks_not_run: checks.filter((c) => !c.ran).map((c) => c.id) },
    carriers: summary, waybills: bills, sessions, pending, bank: bankRows, fees, issues, checks,
    note: 'Chỉ đọc và đối chiếu. Không có bảng giá cước của hãng; không hạch toán; trạng thái đơn chỉ đọc theo chữ trong file.',
  };
}
