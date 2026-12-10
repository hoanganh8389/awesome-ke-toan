// tax-risk-scanner core: signs that tax records are missing or wrong, found only from the user's own data
// (purchase book, invoice lists from the tax portal, sales invoices, POS revenue, the user's supplier status list,
// the figures they put on the VAT return). It states facts and differences — never a legal conclusion, never a tax
// rate, deadline or threshold of its own: any threshold with a legal basis comes from the user / an expert.
import { parseCsv, toRecords, pickColumn, fold } from './_lib/csv.mjs';
import { parseAmount, add, sub, mul, div, round, str, abs, ZERO, dec } from './_lib/decimal.mjs';
import { parseDate } from './_lib/vndate.mjs';
import { parseRate } from './_lib/einvoice.mjs';
import { readList, normTax, normSeries, normNumber } from './_lib/invoice-list.mjs';

export const SCHEMA = 'awesome-ke-toan/tax-risk-scanner-result@1';
const HUNDRED = dec('100');

/** Every check: what it looks at, what it needs, how serious a hit is. No check cites a law. */
export const CHECKS = [
  { id: 'R01', title: 'Chi phí / mua vào không có hóa đơn', needs: ['so'], level: 'warning', action: 'Bổ sung hóa đơn hoặc chứng từ thay thế; ghi lý do nếu không có' },
  { id: 'R02', title: 'Hóa đơn trong sổ không có trên danh sách cổng', needs: ['so', 'cong'], level: 'error', action: 'Tra hóa đơn trên cổng hóa đơn điện tử; xin người bán gửi lại nếu không tồn tại' },
  { id: 'R03', title: 'Hóa đơn trên cổng chưa có trong sổ', needs: ['so', 'cong'], level: 'warning', action: 'Hạch toán, hoặc ghi lý do (không phải của công ty, đã trả lại…)' },
  { id: 'R04', title: 'Đã hạch toán hóa đơn bị hủy / bị thay thế', needs: ['so', 'cong'], level: 'error', action: 'Điều chỉnh sổ theo hóa đơn thay thế; xem lại thuế GTGT đầu vào đã kê khai' },
  { id: 'R05', title: 'Số tiền trong sổ khác cổng', needs: ['so', 'cong'], level: 'error', action: 'Đối chiếu bản gốc hóa đơn; sửa sổ hoặc xin hóa đơn điều chỉnh' },
  { id: 'R06', title: 'Người bán có trạng thái rủi ro (theo danh sách bạn cung cấp)', needs: ['so', 'mst'], level: 'error', action: 'Kế toán trưởng / chuyên gia xem hóa đơn của người bán này trước khi kê khai' },
  { id: 'R07', title: 'Thanh toán tiền mặt từ ngưỡng bạn đặt', needs: ['so', 'nguong'], level: 'warning', action: 'Kiểm tra chứng từ thanh toán; ngưỡng do kế toán trưởng / chuyên gia xác nhận' },
  { id: 'R08', title: 'Thuế GTGT không khớp tiền hàng × thuế suất', needs: ['so'], level: 'warning', action: 'Đối chiếu hóa đơn gốc; sửa lỗi nhập sổ' },
  { id: 'R09', title: 'Hóa đơn khác tháng hạch toán', needs: ['so'], level: 'info', action: 'Kiểm tra kỳ kê khai của hóa đơn này' },
  { id: 'R10', title: 'Tờ khai khác sổ / hóa đơn', needs: ['so', 'to-khai'], level: 'error', action: 'Tìm chênh lệch trước khi nộp / khai bổ sung' },
  { id: 'R11', title: 'Doanh thu bán hàng chưa có hóa đơn bán ra tương ứng', needs: ['doanh-thu', 'ban-ra'], level: 'warning', action: 'Kiểm tra hóa đơn tổng hợp cuối ngày / hóa đơn chưa lập' },
  { id: 'R12', title: 'Một hóa đơn hạch toán ở nhiều chứng từ', needs: ['so'], level: 'error', action: 'Xóa bút toán trùng hoặc giải thích (hạch toán tách dòng cùng chứng từ thì không bị báo)' },
];
const NEED_LABEL = { so: 'sổ mua vào / chi phí', cong: 'danh sách hóa đơn mua vào từ cổng', mst: 'danh sách trạng thái MST người bán', nguong: 'ngưỡng tiền mặt (--nguong-tien-mat)', 'to-khai': 'số liệu tờ khai', 'doanh-thu': 'doanh thu bán hàng (POS)', 'ban-ra': 'danh sách hóa đơn bán ra' };
const RISKY = /ngung hoat dong|ngung kinh doanh|bo tron|khong hoat dong tai dia chi|khong tim thay|dong ma so thue|cham dut hieu luc|rui ro|tam ngung/;

const BOOK = {
  post_date: ['Ngày hạch toán', 'Ngày ghi sổ', 'Ngày chứng từ'],
  voucher: ['Số chứng từ', 'Số CT', 'Chứng từ'],
  desc: ['Diễn giải', 'Nội dung'],
  account: ['TK', 'Tài khoản', 'TK Nợ'],
  net: ['Tiền hàng', 'Tiền chưa thuế', 'Giá trị chưa thuế', 'Thành tiền'],
  rate: ['Thuế suất', '% thuế', 'TS'],
  vat: ['Thuế GTGT', 'Tiền thuế', 'Tiền thuế GTGT'],
  total: ['Tổng thanh toán', 'Tổng tiền thanh toán', 'Tổng cộng', 'Tổng tiền'],
  form: ['Ký hiệu mẫu số', 'Mẫu số', 'KHMSHDon'],
  series: ['Ký hiệu hóa đơn', 'Ký hiệu HĐ', 'Ký hiệu', 'KHHDon'],
  number: ['Số hóa đơn', 'Số HĐ', 'SHDon'],
  inv_date: ['Ngày hóa đơn', 'Ngày HĐ', 'Ngày lập'],
  seller_tax: ['MST người bán', 'Mã số thuế người bán', 'MST NCC', 'MST nhà cung cấp'],
  seller_name: ['Tên người bán', 'Tên NCC', 'Tên nhà cung cấp', 'Người bán'],
  method: ['Hình thức thanh toán', 'HTTT', 'Thanh toán', 'Phương thức thanh toán'],
};
const RETURN = { input_vat: ['thue gtgt dau vao duoc khau tru', 'thue gtgt dau vao', 'gtgt dau vao duoc khau tru'], revenue: ['doanh thu ban ra chiu thue', 'doanh thu ban ra', 'doanh thu chiu thue'], output_vat: ['thue gtgt dau ra', 'thue gtgt hang hoa dich vu ban ra'] };

const err = (code, message) => Object.assign(new Error(message), { code });
const table = (text) => { const { header, records } = toRecords(parseCsv(String(text).replace(/^﻿/, ''))); return { header, records }; };
const monthOf = (iso) => (iso ? `${iso.slice(5, 7)}/${iso.slice(0, 4)}` : null);
const dmy = (iso) => (iso ? iso.split('-').reverse().join('/') : '');
const keyOf = (r) => [r.seller_tax, r.form, r.series, r.number].join('|');
const label = (r) => `${r.seller_tax || '?'} ${r.form}${r.series}/${r.number}`;
const isCash = (m) => { const f = fold(m); return /\b(tien mat|cash)\b|^tm$/.test(f) && !/\b(ck|chuyen khoan|the|transfer)\b/.test(f); };
const fmt = (v) => { if (v === null || v === undefined) return '—'; const s = str(v); const n = s.startsWith('-'); return (n ? '−' : '') + (n ? s.slice(1) : s).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); };

/**
 * inputs: { book, portal: [{name,data}], sales: [{name,data}], revenue, statuses, taxReturn } — texts / buffers; only book is required.
 * opts: { period: 'mm/yyyy', ownTax, cashThreshold, toleranceVnd: '10' }
 */
export function scan(inputs, opts = {}) {
  if (!inputs?.book) throw err('NO_DATA', 'Cần sổ mua vào / chi phí (CSV)');
  if (opts.period && !/^(0[1-9]|1[0-2])\/\d{4}$/.test(opts.period)) throw err('USAGE', `Kỳ "${opts.period}" phải dạng mm/yyyy`);
  const tol = dec(String(opts.toleranceVnd ?? '10'));
  const threshold = opts.cashThreshold === undefined || opts.cashThreshold === null || opts.cashThreshold === '' ? null : parseAmount(opts.cashThreshold).value;
  if (opts.cashThreshold && threshold === null) throw err('USAGE', `Ngưỡng tiền mặt "${opts.cashThreshold}" không đọc được`);
  const own = opts.ownTax ? normTax(opts.ownTax) : null;
  const issues = []; const findings = []; const notes = new Set();
  const num = (raw, where) => {
    if (!String(raw ?? '').trim()) return null;
    const p = parseAmount(raw);
    if (p.assumption) notes.add(p.assumption);
    if (p.error || p.value === null) { issues.push({ code: 'BAD_NUMBER', severity: 'warning', message: `${where}: không đọc được số "${raw}"` }); return null; }
    return p.value;
  };
  const inPeriod = (iso) => !opts.period || monthOf(iso) === opts.period;
  const hit = (id, f) => findings.push({ check: id, level: f.level ?? CHECKS.find((c) => c.id === id).level, ...f });

  // ---- purchase / expense book
  const bt = table(inputs.book);
  const col = Object.fromEntries(Object.entries(BOOK).map(([k, a]) => [k, pickColumn(bt.header, a)]));
  const miss = ['post_date', 'total'].filter((k) => !col[k] && !(k === 'total' && col.net));
  if (miss.length) throw err('COLUMN_NOT_FOUND', `Sổ mua vào cần cột Ngày hạch toán và Tổng thanh toán (hoặc Tiền hàng) — thấy: ${bt.header.join(', ')}`);
  const book = [];
  for (const r of bt.records) {
    const where = `Sổ dòng ${r._line}`;
    const pd = parseDate(String(r[col.post_date] ?? '').trim());
    if (!pd) { if (Object.values(r).some((v) => String(v ?? '').trim() && v !== r._line)) issues.push({ code: 'BAD_DATE', severity: 'error', message: `${where}: ngày hạch toán "${r[col.post_date] ?? ''}" không đọc được — bỏ dòng` }); continue; }
    if (!inPeriod(pd.iso)) continue;
    const net = col.net ? num(r[col.net], where) : null; const vat = col.vat ? num(r[col.vat], where) : null;
    const total = col.total ? (num(r[col.total], where) ?? add(net ?? ZERO, vat ?? ZERO)) : add(net ?? ZERO, vat ?? ZERO);
    const s = normSeries(col.form ? r[col.form] : '', col.series ? r[col.series] : '');
    const id = { seller_tax: col.seller_tax ? normTax(r[col.seller_tax]) : '', form: s.form, series: s.series, number: col.number ? normNumber(r[col.number]) : '' };
    const idate = col.inv_date ? parseDate(String(r[col.inv_date] ?? '').trim()) : null;
    book.push({ line: r._line, ref: `dòng ${r._line}`, post: pd.iso, voucher: col.voucher ? String(r[col.voucher] ?? '').trim() : '', desc: col.desc ? r[col.desc] : '', account: col.account ? r[col.account] : '',
      net, vat, total, rate: col.rate ? parseRate(r[col.rate]) : { percent: null }, ...id, hasInvoice: Boolean(id.series && id.number), inv_date: idate?.iso ?? null,
      seller_name: col.seller_name ? r[col.seller_name] : '', method: col.method ? r[col.method] : '' });
  }
  if (!book.length) throw err('NO_DATA', `Sổ không có dòng nào${opts.period ? ` trong kỳ ${opts.period}` : ''}`);
  const bookInvoices = new Map();
  for (const b of book) if (b.hasInvoice) (bookInvoices.get(keyOf(b)) ?? bookInvoices.set(keyOf(b), []).get(keyOf(b))).push(b);
  const invTotal = (rows) => add(...rows.map((b) => b.total));
  const invVat = (rows) => add(...rows.map((b) => b.vat ?? ZERO));
  const first = (rows) => rows[0];

  // R01 no invoice
  for (const b of book.filter((x) => !x.hasInvoice)) hit('R01', { ref: b.ref, voucher: b.voucher, invoice: null, amount: str(b.total), vat: b.vat === null ? null : str(b.vat), message: `${b.voucher || b.ref} ${dmy(b.post)} "${b.desc}" ${fmt(b.total)} đ: không có số / ký hiệu hóa đơn` });
  // R12 one invoice under several vouchers
  for (const [k, rows] of bookInvoices) {
    const vouchers = [...new Set(rows.map((b) => b.voucher || b.ref))];
    if (vouchers.length > 1) hit('R12', { ref: rows.map((b) => b.ref).join(', '), voucher: vouchers.join(', '), invoice: label(first(rows)), amount: str(invTotal(rows)), vat: str(invVat(rows)), message: `${label(first(rows))} hạch toán ở ${vouchers.length} chứng từ (${vouchers.join(', ')}), tổng ${fmt(invTotal(rows))} đ, thuế ${fmt(invVat(rows))} đ` });
  }
  // R08 VAT arithmetic (per book row)
  for (const b of book) {
    if (b.net === null || b.vat === null || b.rate.percent === null) continue;
    const want = round(div(mul(b.net, b.rate.percent), HUNDRED), 0);
    if (abs(sub(b.vat, want)) > tol) hit('R08', { ref: b.ref, voucher: b.voucher, invoice: b.hasInvoice ? label(b) : null, amount: str(b.total), vat: str(b.vat), message: `${b.voucher || b.ref}: thuế ${fmt(b.vat)} đ, tiền hàng ${fmt(b.net)} × ${str(b.rate.percent)}% = ${fmt(want)} đ (lệch ${fmt(sub(b.vat, want))})` });
  }
  // R09 invoice month ≠ booking month
  for (const b of book) if (b.inv_date && monthOf(b.inv_date) !== monthOf(b.post)) hit('R09', { ref: b.ref, voucher: b.voucher, invoice: label(b), amount: str(b.total), vat: b.vat === null ? null : str(b.vat), message: `${label(b)} lập ${dmy(b.inv_date)}, hạch toán ${dmy(b.post)} (${b.voucher})` });
  // R07 cash at or above the user's threshold (per invoice)
  if (threshold !== null) {
    const groups = [...bookInvoices.values(), ...book.filter((b) => !b.hasInvoice).map((b) => [b])];
    for (const rows of groups) {
      const cash = rows.filter((b) => isCash(b.method));
      if (!cash.length) continue;
      const t = invTotal(rows);
      if (t >= threshold) hit('R07', { ref: rows.map((b) => b.ref).join(', '), voucher: [...new Set(rows.map((b) => b.voucher))].join(', '), invoice: rows[0].hasInvoice ? label(rows[0]) : null, amount: str(t), vat: str(invVat(rows)), message: `${rows[0].hasInvoice ? label(rows[0]) : rows[0].voucher}: ${fmt(t)} đ trả "${cash[0].method}" — từ ngưỡng ${fmt(threshold)} đ bạn đặt` });
    }
  }

  // ---- portal list of purchase invoices
  let portal = null;
  if (inputs.portal?.length) {
    const pi = [];
    const { rows } = readList(inputs.portal, pi);
    for (const i of pi) issues.push({ ...i, message: `Danh sách cổng: ${i.message}` });
    portal = rows.filter((r) => !own || !r.buyer_tax || r.buyer_tax === own);
    const dates = portal.map((r) => r.date).filter(Boolean).sort();
    const from = dates[0]; const to = dates.at(-1);
    const pmap = new Map(portal.map((r) => [keyOf(r), r]));
    for (const [k, rows] of bookInvoices) {
      const b = first(rows); const p = pmap.get(k);
      if (!p) {
        // only invoices dated inside the list's range can be expected on it
        if (b.inv_date && from && b.inv_date >= from && b.inv_date <= to) hit('R02', { ref: rows.map((x) => x.ref).join(', '), voucher: b.voucher, invoice: label(b), amount: str(invTotal(rows)), vat: str(invVat(rows)), message: `${label(b)} ngày ${dmy(b.inv_date)} (${b.voucher}, ${fmt(invTotal(rows))} đ) không có trên danh sách cổng ${dmy(from)}–${dmy(to)}` });
        continue;
      }
      if (p.status === 'da-huy' || p.status === 'bi-thay-the') hit('R04', { ref: rows.map((x) => x.ref).join(', '), voucher: b.voucher, invoice: label(b), amount: str(invTotal(rows)), vat: str(invVat(rows)), message: `${label(b)} hạch toán ở ${b.voucher} nhưng trên cổng là "${p.status_raw}"` });
      // same invoice booked twice: compare one booking with the portal; R12 reports the duplicate
      const once = rows.filter((x) => x.voucher === b.voucher);
      if (p.total !== null && abs(sub(invTotal(once), p.total)) > tol) hit('R05', { ref: once.map((x) => x.ref).join(', '), voucher: b.voucher, invoice: label(b), amount: str(invTotal(once)), vat: str(invVat(once)), portal_amount: str(p.total), message: `${label(b)}: sổ ${fmt(invTotal(once))} đ, cổng ${fmt(p.total)} đ (lệch ${fmt(sub(invTotal(once), p.total))})` });
    }
    for (const p of portal) {
      if (bookInvoices.has(keyOf(p)) || p.status === 'da-huy' || p.status === 'bi-thay-the') continue;
      if (opts.period && p.date && monthOf(p.date) !== opts.period) continue;
      hit('R03', { ref: p.ref, voucher: '', invoice: label(p), amount: p.total === null ? null : str(p.total), vat: null, message: `${label(p)} ngày ${dmy(p.date)} ${fmt(p.total)} đ (${p.status_raw || 'Hóa đơn mới'}) chưa có trong sổ` });
    }
  }

  // ---- supplier status list
  if (inputs.statuses) {
    const st = table(inputs.statuses);
    const c = { tax: pickColumn(st.header, ['MST', 'Mã số thuế', 'MST người bán']), status: pickColumn(st.header, ['Trạng thái', 'Tình trạng', 'Trạng thái MST']), source: pickColumn(st.header, ['Nguồn']), date: pickColumn(st.header, ['Ngày tra cứu', 'Ngày']) };
    if (!c.tax || !c.status) throw err('COLUMN_NOT_FOUND', `Danh sách trạng thái MST cần cột MST và Trạng thái — thấy: ${st.header.join(', ')}`);
    for (const s of st.records) {
      const tax = normTax(s[c.tax]); const status = String(s[c.status] ?? '').trim();
      if (!tax || !RISKY.test(fold(status))) continue;
      const rows = book.filter((b) => b.seller_tax === tax);
      if (!rows.length) continue;
      hit('R06', { ref: rows.map((b) => b.ref).join(', '), voucher: [...new Set(rows.map((b) => b.voucher))].join(', '), invoice: [...new Set(rows.filter((b) => b.hasInvoice).map(label))].join(', '), amount: str(invTotal(rows)), vat: str(invVat(rows)),
        message: `${tax} ${rows[0].seller_name}: "${status}"${c.source && s[c.source] ? ` (${s[c.source]}${c.date && s[c.date] ? `, ${s[c.date]}` : ''})` : ''} — ${rows.length} dòng, ${fmt(invTotal(rows))} đ, thuế ${fmt(invVat(rows))} đ` });
    }
  }

  // ---- sales invoices + POS revenue
  let sales = null;
  if (inputs.sales?.length) {
    const si = [];
    sales = readList(inputs.sales, si).rows.filter((r) => r.status !== 'da-huy' && r.status !== 'bi-thay-the' && (!opts.period || !r.date || monthOf(r.date) === opts.period));
    for (const i of si) issues.push({ ...i, message: `Hóa đơn bán ra: ${i.message}` });
    if (own) for (const r of sales) if (r.seller_tax && r.seller_tax !== own) issues.push({ code: 'SALES_NOT_OURS', severity: 'warning', message: `Hóa đơn bán ra ${label(r)}: MST người bán ${r.seller_tax} khác MST công ty` });
  }
  let revenueByDay = null;
  if (inputs.revenue) {
    const rt = table(inputs.revenue);
    const c = { date: pickColumn(rt.header, ['Ngày', 'Ngày bán', 'Thời gian', 'Ngày chứng từ']), amount: pickColumn(rt.header, ['Doanh thu', 'Doanh thu thuần', 'Thành tiền', 'Tổng tiền']) };
    if (!c.date || !c.amount) throw err('COLUMN_NOT_FOUND', `File doanh thu cần cột Ngày và Doanh thu — thấy: ${rt.header.join(', ')}`);
    revenueByDay = new Map();
    for (const r of rt.records) {
      const d = parseDate(String(r[c.date] ?? '').trim().split(/[ T]/)[0]); const v = num(r[c.amount], `Doanh thu dòng ${r._line}`);
      if (!d || v === null || !inPeriod(d.iso)) continue;
      revenueByDay.set(d.iso, add(revenueByDay.get(d.iso) ?? ZERO, v));
    }
  }
  if (sales && revenueByDay) {
    const invByDay = new Map();
    for (const r of sales) if (r.date && r.total !== null) invByDay.set(r.date, add(invByDay.get(r.date) ?? ZERO, r.total));
    for (const day of [...new Set([...revenueByDay.keys(), ...invByDay.keys()])].sort()) {
      const rev = revenueByDay.get(day) ?? ZERO; const inv = invByDay.get(day) ?? ZERO; const gap = sub(rev, inv);
      if (gap > tol) hit('R11', { ref: dmy(day), voucher: '', invoice: null, amount: str(gap), vat: null, message: `${dmy(day)}: doanh thu ${fmt(rev)} đ, hóa đơn bán ra ${fmt(inv)} đ — chưa có hóa đơn cho ${fmt(gap)} đ` });
      else if (gap < -tol) hit('R11', { level: 'info', ref: dmy(day), voucher: '', invoice: null, amount: str(gap), vat: null, message: `${dmy(day)}: hóa đơn bán ra ${fmt(inv)} đ nhiều hơn doanh thu ${fmt(rev)} đ (${fmt(abs(gap))} đ) — kiểm tra hóa đơn lập cho ngày khác / trả hàng` });
    }
  }

  // ---- VAT return figures
  let ret = null;
  if (inputs.taxReturn) {
    const tt = table(inputs.taxReturn);
    const c = { item: pickColumn(tt.header, ['Chỉ tiêu', 'Nội dung', 'Mục']), amount: pickColumn(tt.header, ['Số tiền', 'Giá trị', 'Số liệu']) };
    if (!c.item || !c.amount) throw err('COLUMN_NOT_FOUND', `Số liệu tờ khai cần cột Chỉ tiêu và Số tiền — thấy: ${tt.header.join(', ')}`);
    ret = {};
    for (const r of tt.records) {
      const f = fold(r[c.item]).replace(/^\[?\d+\]?\s*/, '');
      const k = Object.keys(RETURN).find((x) => RETURN[x].some((a) => f === a || f.startsWith(`${a} `)));
      if (k) ret[k] = num(r[c.amount], `Tờ khai "${r[c.item]}"`);
      else if (String(r[c.item] ?? '').trim()) issues.push({ code: 'RETURN_ITEM_UNKNOWN', severity: 'info', message: `Tờ khai: chỉ tiêu "${r[c.item]}" không dùng để so` });
    }
    const bookVat = add(...book.map((b) => b.vat ?? ZERO));
    if (ret.input_vat !== undefined && ret.input_vat !== null && abs(sub(ret.input_vat, bookVat)) > tol) hit('R10', { ref: 'tờ khai', voucher: '', invoice: null, amount: str(sub(ret.input_vat, bookVat)), vat: str(sub(ret.input_vat, bookVat)), message: `Thuế GTGT đầu vào khai ${fmt(ret.input_vat)} đ, sổ ${fmt(bookVat)} đ (lệch ${fmt(sub(ret.input_vat, bookVat))}) — sổ gồm cả dòng trùng / hóa đơn khác kỳ nếu có` });
    if (sales && ret.revenue !== undefined && ret.revenue !== null) {
      const declared = add(ret.revenue, ret.output_vat ?? ZERO); const inv = add(...sales.map((r) => r.total ?? ZERO));
      if (abs(sub(declared, inv)) > tol) hit('R10', { ref: 'tờ khai', voucher: '', invoice: null, amount: str(sub(declared, inv)), vat: null, message: `Doanh thu + thuế đầu ra khai ${fmt(declared)} đ, hóa đơn bán ra ${fmt(inv)} đ (lệch ${fmt(sub(declared, inv))})` });
    }
  }

  // ---- which checks ran
  const have = { so: true, cong: Boolean(portal), mst: Boolean(inputs.statuses), nguong: threshold !== null, 'to-khai': Boolean(ret), 'doanh-thu': Boolean(revenueByDay), 'ban-ra': Boolean(sales) };
  const checks = CHECKS.map((c) => {
    const missing = c.needs.filter((n) => !have[n]);
    const f = findings.filter((x) => x.check === c.id);
    return { id: c.id, title: c.title, ran: !missing.length, missing: missing.map((n) => NEED_LABEL[n]), findings: f.length, amount: f.length ? str(add(...f.map((x) => (x.amount === null ? ZERO : abs(dec(x.amount)))))) : '0', action: c.action };
  });
  const rank = { error: 0, warning: 1, info: 2 };
  findings.sort((a, b) => rank[a.level] - rank[b.level] || a.check.localeCompare(b.check));
  findings.forEach((f, i) => { f.no = i + 1; f.action = CHECKS.find((c) => c.id === f.check).action; });
  const sev = { error: 0, warning: 1, info: 2 };
  return {
    schema: SCHEMA, skill: 'tax-risk-scanner', period: opts.period ?? null, own_tax: own,
    summary: { book_rows: book.length, book_invoices: bookInvoices.size, findings: findings.length, by_level: Object.fromEntries(['error', 'warning', 'info'].map((l) => [l, findings.filter((f) => f.level === l).length])), checks_ran: checks.filter((c) => c.ran).length, checks_total: checks.length, cash_threshold: threshold === null ? null : str(threshold) },
    checks, findings,
    assumptions: [
      'Skill chỉ nêu dấu hiệu và chênh lệch trong dữ liệu bạn đưa; không kết luận được / không được khấu trừ, không nêu thuế suất, hạn nộp hay ngưỡng theo luật',
      'Ngưỡng tiền mặt (R07) do bạn nhập; không có ngưỡng thì R07 không chạy',
      'Trạng thái MST người bán (R06) lấy từ danh sách bạn cung cấp; skill không tra cứu',
      `Sai số so sánh ${str(tol)} đ`,
      ...(notes.size ? [`Cách đọc số: ${[...notes][0]}`] : []),
    ],
    approval_status: 'not-required: chỉ đọc; mọi kết luận thuế do kế toán trưởng / chuyên gia',
    issues: issues.sort((a, b) => sev[a.severity] - sev[b.severity]),
  };
}
