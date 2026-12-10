// management-dashboard-builder core: KPIs for a retail chain (per store, per day, per SKU) computed from POS
// sales exports and money actually received, each KPI with a written definition. Read-only.
import { parseCsv, toRecords, pickColumn, fold } from './_lib/csv.mjs';
import { parseAmount, add, sub, mul, div, round, str, abs, ZERO, dec } from './_lib/decimal.mjs';
import { parseDate } from './_lib/vndate.mjs';

export const SCHEMA = 'awesome-ke-toan/management-dashboard-result@1';
const HUNDRED = dec('100');

/** KPI dictionary: every number on the dashboard is defined here, in the user's words. */
export const KPI = [
  { id: 'DT_GOP', name: 'Doanh thu bán', unit: 'đ', formula: 'Σ doanh thu các dòng bán', handling: 'Không tính đơn hủy và phiếu trả hàng' },
  { id: 'TRA_HANG', name: 'Hàng bị trả', unit: 'đ', formula: 'Σ |doanh thu| các dòng trả hàng', handling: 'Dòng trả: trạng thái "trả hàng" hoặc số lượng / doanh thu âm' },
  { id: 'DT_THUAN', name: 'Doanh thu thuần', unit: 'đ', formula: 'Doanh thu bán − hàng bị trả', handling: 'Số tiền như trong file POS, coi là đã trừ giảm giá (cột Giảm giá chỉ bị trừ khi chạy với --tru-giam-gia); không tách thuế GTGT' },
  { id: 'SO_DON', name: 'Số đơn', unit: 'đơn', formula: 'Số mã đơn bán khác nhau', handling: 'Không đếm đơn hủy và phiếu trả' },
  { id: 'GTTB_DON', name: 'Giá trị trung bình đơn', unit: 'đ', formula: 'Doanh thu bán ÷ số đơn', handling: 'Làm tròn tới đồng' },
  { id: 'LAI_GOP', name: 'Lãi gộp', unit: 'đ', formula: 'Σ (doanh thu − giá vốn) của các dòng có giá vốn', handling: 'Dòng thiếu giá vốn không tính và báo "chưa đủ" — không coi giá vốn là 0' },
  { id: 'BIEN_LAI_GOP', name: 'Biên lãi gộp', unit: '%', formula: 'Lãi gộp ÷ doanh thu thuần của các dòng có giá vốn × 100', handling: 'Làm tròn 2 chữ số' },
  { id: 'TY_LE_TRA', name: 'Tỷ lệ trả hàng', unit: '%', formula: 'Hàng bị trả ÷ doanh thu bán × 100', handling: 'Cảnh báo khi vượt ngưỡng (mặc định 5%)' },
  { id: 'DON_HUY', name: 'Đơn hủy', unit: 'đơn', formula: 'Số mã đơn có trạng thái hủy', handling: 'Tỷ lệ hủy = đơn hủy ÷ (đơn bán + đơn hủy); cảnh báo khi vượt ngưỡng (mặc định 5%)' },
  { id: 'PHAI_THU_NGAY', name: 'Tiền phải thu ngay', unit: 'đ', formula: 'Doanh thu thuần của các hình thức thu ngay (tiền mặt, chuyển khoản, thẻ, ví, QR)', handling: 'Tiền trả lại khách khi trả hàng trừ vào hình thức của phiếu trả' },
  { id: 'TIEN_VE', name: 'Tiền về', unit: 'đ', formula: 'Σ tiền thực nhận trong file tiền về (tiền mặt nộp quỹ, tiền về tài khoản)', handling: 'Chỉ có khi người dùng đưa file tiền về' },
  { id: 'LECH_TIEN', name: 'Lệch tiền', unit: 'đ', formula: 'Tiền về − tiền phải thu ngay, theo cửa hàng × hình thức', handling: 'Âm = thiếu tiền (cảnh báo nghiêm trọng); dương = thừa; phí cà thẻ chưa ghi cũng làm âm' },
  { id: 'CHUA_THU', name: 'Bán chịu / COD chưa thu', unit: 'đ', formula: 'Doanh thu thuần của hình thức công nợ / COD', handling: 'Không phải tiền đã về' },
];
const IMMEDIATE = ['tien mat', 'chuyen khoan', 'the', 'vi', 'qr', 'vietqr', 'vi dien tu', 'quet ma', 'pos', 'momo', 'zalopay', 'vnpay', 'cash', 'card', 'transfer'];
const CREDIT = ['cong no', 'ban chiu', 'cod', 'tra sau', 'ghi no'];
const SALES = {
  store: ['Cửa hàng', 'Chi nhánh', 'Điểm bán', 'Store'],
  date: ['Thời gian', 'Ngày bán', 'Ngày', 'Ngày chứng từ', 'Ngày tạo'],
  order: ['Mã đơn', 'Mã hóa đơn', 'Mã đơn hàng', 'Số HĐ', 'Số hóa đơn'],
  sku: ['Mã hàng', 'Mã SKU', 'SKU', 'Mã sản phẩm'],
  name: ['Tên hàng', 'Tên sản phẩm'],
  qty: ['Số lượng', 'SL'],
  revenue: ['Doanh thu', 'Thành tiền', 'Tiền hàng'],
  discount: ['Giảm giá', 'Chiết khấu'],
  cost: ['Giá vốn', 'Tiền vốn', 'Giá vốn hàng bán'],
  status: ['Trạng thái', 'Loại', 'Loại chứng từ'],
  method: ['Hình thức thanh toán', 'Phương thức thanh toán', 'Hình thức TT', 'Thanh toán'],
};
const PAY = { store: SALES.store, date: ['Ngày', 'Ngày nộp', 'Ngày về'], method: ['Hình thức', 'Hình thức thanh toán', 'Hình thức TT'], amount: ['Số tiền', 'Tiền về', 'Số tiền thực nhận'] };
/** 1585000n → "1.585.000" for messages */
const fmt = (v) => { const s = str(v); const neg = s.startsWith('-'); return (neg ? '−' : '') + (neg ? s.slice(1) : s).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); };
const err = (code, message) => Object.assign(new Error(message), { code });
const pct = (a, b) => (b === null || a === null || b === 0n ? null : str(round(div(mul(a, HUNDRED), b), 2)));
// whole-word match on the folded text, so "Other" is not "the" (thẻ) and "Voucher" stays unknown
const hasWord = (f, w) => ` ${f.replace(/[^a-z0-9]+/g, ' ')} `.includes(` ${w} `);
const methodKind = (m) => { const f = fold(m); if (!f) return 'khong-ro'; if (CREDIT.some((x) => hasWord(f, x))) return 'chua-thu'; if (IMMEDIATE.some((x) => hasWord(f, x))) return 'thu-ngay'; return 'khong-ro'; };
const methodName = (m) => (String(m ?? '').trim() || '(không ghi)');

function table(text, aliases, label) {
  const { header, records } = toRecords(parseCsv(String(text).replace(/^﻿/, '')));
  return { header, records, col: Object.fromEntries(Object.entries(aliases).map(([k, a]) => [k, pickColumn(header, a)])), label };
}

/**
 * sales: [{ name, text }] — POS exports (store column wins; otherwise the given name is the store).
 * paymentsText: optional CSV of money received. opts: { returnPct: 5, cancelPct: 5, toleranceVnd: 0, title }
 */
export function buildDashboard({ sales, paymentsText = null }, opts = {}) {
  if (!sales?.length) throw err('NO_DATA', 'Cần ít nhất một file bán hàng');
  const issues = []; const notes = new Set();
  const num = (raw, where) => {
    if (!String(raw ?? '').trim()) return null;
    const p = parseAmount(raw);
    if (p.assumption) notes.add(p.assumption);
    if (p.error || p.value === null) { issues.push({ code: 'BAD_NUMBER', severity: 'error', message: `${where}: không đọc được số "${raw}"` }); return undefined; }
    return p.value;
  };
  const th = { ret: dec(String(opts.returnPct ?? '5')), cancel: dec(String(opts.cancelPct ?? '5')), tol: dec(String(opts.toleranceVnd ?? '0')) };

  // ---- sales lines
  const lines = []; const cancelled = new Map(); const discountFiles = []; // cancelled: store → Set(order)
  for (const f of sales) {
    const t = table(f.text, SALES, f.name);
    const miss = ['date', 'revenue'].filter((k) => !t.col[k]);
    if (miss.length) throw err('COLUMN_NOT_FOUND', `File bán hàng ${f.name}: thiếu cột ${miss.join(', ')} (Ngày / Thời gian, Doanh thu / Thành tiền) — thấy: ${t.header.join(', ')}`);
    if (t.col.discount) discountFiles.push(f.name);
    if (!t.col.cost) issues.push({ code: 'NO_COST_COLUMN', severity: 'warning', message: `File ${f.name}: không có cột Giá vốn — lãi gộp không tính được cho file này` });
    if (!t.col.method) issues.push({ code: 'NO_METHOD_COLUMN', severity: 'warning', message: `File ${f.name}: không có cột Hình thức thanh toán — không tính được tiền phải thu ngay / lệch tiền` });
    for (const r of t.records) {
      const where = `${f.name} dòng ${r._line}`;
      const store = (t.col.store ? r[t.col.store]?.trim() : '') || f.name;
      const d = parseDate(String(r[t.col.date] ?? '').trim().split(/[ T]/)[0]);
      const rev = num(r[t.col.revenue], where);
      if (!d) { if (String(r[t.col.date] ?? '').trim() || rev) issues.push({ code: 'BAD_DATE', severity: 'error', message: `${where}: ngày "${r[t.col.date] ?? ''}" không đọc được — bỏ dòng` }); continue; }
      if (rev === undefined || rev === null) continue;
      const disc = t.col.discount ? num(r[t.col.discount], where) : null;
      const qty = t.col.qty ? num(r[t.col.qty], where) : null;
      const cost = t.col.cost ? num(r[t.col.cost], where) : null;
      if (disc === undefined || qty === undefined || cost === undefined) continue;
      const st = fold(t.col.status ? r[t.col.status] : '');
      const order = (t.col.order ? r[t.col.order]?.trim() : '') || `(dòng ${r._line})`;
      if (/huy|cancel/.test(st)) { (cancelled.get(store) ?? cancelled.set(store, new Set()).get(store)).add(order); continue; }
      // Discount is taken off only on request: most POS exports already show revenue after discount.
      const off = opts.subtractDiscount && disc ? abs(disc) : ZERO;
      const amount = rev < 0n ? add(rev, off) : sub(rev, off);
      const isReturn = /tra hang|tra lai|return/.test(st) || amount < 0n || (qty !== null && qty < 0n);
      lines.push({ store, day: d.day, date: d.iso, order, sku: t.col.sku ? r[t.col.sku]?.trim() || '(không mã)' : '(không mã)', name: t.col.name ? r[t.col.name] : '',
        qty: qty === null ? null : abs(qty), amount: abs(amount), cost: cost === null ? null : abs(cost), costColumn: Boolean(t.col.cost), isReturn, method: methodName(t.col.method ? r[t.col.method] : ''), line: r._line, file: f.name });
    }
  }
  if (!lines.length) throw err('NO_DATA', 'Không có dòng bán hàng nào đọc được');
  for (const l of lines) if (l.cost === null && !l.isReturn && l.costColumn) issues.push({ code: 'NO_COST', severity: 'warning', message: `${l.file} dòng ${l.line} (${l.store} · ${l.sku}): thiếu giá vốn — dòng này không tính vào lãi gộp` });
  const unknownMethods = [...new Set(lines.filter((l) => methodKind(l.method) === 'khong-ro' && l.method !== '(không ghi)').map((l) => l.method))];
  for (const m of unknownMethods) issues.push({ code: 'UNKNOWN_METHOD', severity: 'warning', message: `Hình thức thanh toán "${m}" không nhận ra — không tính vào tiền phải thu ngay` });

  // ---- aggregation helpers
  const agg = (ls) => {
    const sold = ls.filter((l) => !l.isReturn); const ret = ls.filter((l) => l.isReturn);
    const gross = add(...sold.map((l) => l.amount)); const returns = add(...ret.map((l) => l.amount)); const net = sub(gross, returns);
    const sign = (l) => (l.isReturn ? -1n : 1n);
    const withCost = ls.filter((l) => l.cost !== null);
    const netKnown = add(...withCost.map((l) => l.amount * sign(l)));
    const profit = sub(netKnown, add(...withCost.map((l) => l.cost * sign(l))));
    const orders = new Set(sold.map((l) => l.order)).size;
    const missingCost = ls.filter((l) => l.cost === null && !l.isReturn).length;
    const by = (kind) => add(...ls.filter((l) => methodKind(l.method) === kind).map((l) => l.amount * sign(l)));
    return { gross, returns, net, orders, aov: orders ? round(div(gross, dec(String(orders))), 0) : null, profit: withCost.length ? profit : null, netKnown, missingCost,
      margin: withCost.length ? pct(profit, netKnown) : null, returnPct: pct(returns, gross), immediate: by('thu-ngay'), credit: by('chua-thu') };
  };
  const stores = [...new Set(lines.map((l) => l.store))].sort((a, b) => a.localeCompare(b, 'vi'));
  const days = [...new Set(lines.map((l) => l.date))].sort();

  // ---- payments
  let pay = null;
  if (paymentsText) {
    const t = table(paymentsText, PAY, 'tiền về');
    if (!t.col.amount) throw err('COLUMN_NOT_FOUND', `File tiền về cần cột Số tiền — thấy: ${t.header.join(', ')}`);
    pay = [];
    for (const r of t.records) {
      const v = num(r[t.col.amount], `Tiền về dòng ${r._line}`);
      if (v === undefined || v === null) continue;
      const store = (t.col.store ? r[t.col.store]?.trim() : '') || (stores.length === 1 ? stores[0] : '');
      if (!store) { issues.push({ code: 'PAYMENT_NO_STORE', severity: 'error', message: `Tiền về dòng ${r._line}: không ghi cửa hàng — không gán được` }); continue; }
      if (!stores.includes(store)) issues.push({ code: 'PAYMENT_UNKNOWN_STORE', severity: 'warning', message: `Tiền về dòng ${r._line}: cửa hàng "${store}" không có trong file bán hàng` });
      pay.push({ store, method: methodName(t.col.method ? r[t.col.method] : ''), amount: v, hasMethod: Boolean(t.col.method) });
    }
  }

  // ---- per store
  const storeRows = stores.map((s) => {
    const ls = lines.filter((l) => l.store === s); const a = agg(ls);
    const cancel = cancelled.get(s)?.size ?? 0;
    let received = null; let gaps = [];
    if (pay) {
      const ps = pay.filter((p) => p.store === s);
      received = add(...ps.map((p) => p.amount));
      const byMethod = pay.some((p) => p.hasMethod);
      const keys = byMethod ? [...new Set([...ls.filter((l) => methodKind(l.method) === 'thu-ngay').map((l) => fold(l.method)), ...ps.map((p) => fold(p.method))])].sort() : ['(tổng)'];
      gaps = keys.map((k) => {
        const exp = byMethod ? add(...ls.filter((l) => fold(l.method) === k && methodKind(l.method) === 'thu-ngay').map((l) => (l.isReturn ? -l.amount : l.amount))) : a.immediate;
        const got = byMethod ? add(...ps.filter((p) => fold(p.method) === k).map((p) => p.amount)) : received;
        const label = byMethod ? (ls.find((l) => fold(l.method) === k)?.method ?? ps.find((p) => fold(p.method) === k)?.method ?? k) : 'Tất cả hình thức thu ngay';
        return { method: label, expected: exp, received: got, gap: sub(got, exp) };
      });
    }
    const gap = pay ? add(...gaps.map((g) => g.gap)) : null;
    return { store: s, ...a, cancelled: cancel, cancelPct: pct(dec(String(cancel)), dec(String(a.orders + cancel))), received, gap, gaps };
  });
  const all = agg(lines);
  const allCancel = storeRows.reduce((n, r) => n + r.cancelled, 0);
  const chain = { store: 'Cả chuỗi', ...all, cancelled: allCancel, cancelPct: pct(dec(String(allCancel)), dec(String(all.orders + allCancel))), received: pay ? add(...storeRows.map((r) => r.received)) : null, gap: pay ? add(...storeRows.map((r) => r.gap)) : null, gaps: [] };

  // ---- per day and per SKU
  const dayRows = days.map((d) => ({ date: d, ...Object.fromEntries(stores.map((s) => [s, agg(lines.filter((l) => l.date === d && l.store === s)).net])), total: agg(lines.filter((l) => l.date === d)).net }));
  const skus = [...new Set(lines.map((l) => l.sku))];
  const skuRows = skus.map((k) => { const ls = lines.filter((l) => l.sku === k); const a = agg(ls); return { sku: k, name: ls.find((l) => l.name)?.name ?? '', qty: add(...ls.map((l) => (l.qty ?? ZERO) * (l.isReturn ? -1n : 1n))), net: a.net, profit: a.profit, margin: a.margin, missingCost: a.missingCost }; })
    .sort((a, b) => (a.net === b.net ? (a.sku < b.sku ? -1 : 1) : a.net > b.net ? -1 : 1));

  // ---- alerts
  const alerts = [];
  for (const r of storeRows) {
    if (r.gap !== null) for (const g of r.gaps) if (abs(g.gap) > th.tol) alerts.push({ level: g.gap < 0n ? 'critical' : 'warning', store: r.store, kpi: 'LECH_TIEN', message: `${r.store} · ${g.method}: tiền về ${fmt(g.received)}, phải thu ${fmt(g.expected)} — ${g.gap < 0n ? 'thiếu' : 'thừa'} ${fmt(abs(g.gap))}` });
    if (r.returnPct !== null && dec(r.returnPct) > th.ret) alerts.push({ level: 'warning', store: r.store, kpi: 'TY_LE_TRA', message: `${r.store}: tỷ lệ trả hàng ${r.returnPct.replace('.', ',')}% (ngưỡng ${str(th.ret).replace('.', ',')}%)` });
    if (r.cancelPct !== null && dec(r.cancelPct) > th.cancel) alerts.push({ level: 'warning', store: r.store, kpi: 'DON_HUY', message: `${r.store}: ${r.cancelled} đơn hủy, tỷ lệ ${r.cancelPct.replace('.', ',')}% (ngưỡng ${str(th.cancel).replace('.', ',')}%)` });
    if (r.profit !== null && r.profit < 0n) alerts.push({ level: 'critical', store: r.store, kpi: 'LAI_GOP', message: `${r.store}: lãi gộp âm ${fmt(r.profit)}` });
    if (r.missingCost) alerts.push({ level: 'warning', store: r.store, kpi: 'LAI_GOP', message: `${r.store}: ${r.missingCost} dòng thiếu giá vốn — lãi gộp chưa đủ` });
  }
  for (const l of lines) if (!l.isReturn && l.cost !== null && l.cost > l.amount) alerts.push({ level: 'serious', store: l.store, kpi: 'LAI_GOP', message: `${l.store} · ${l.date.split('-').reverse().join('/')} · đơn ${l.order} · ${l.sku}: bán ${fmt(l.amount)} dưới giá vốn ${fmt(l.cost)}` });
  const rank = { critical: 0, serious: 1, warning: 2 };
  alerts.sort((a, b) => rank[a.level] - rank[b.level]);

  const pubAgg = (r) => ({ store: r.store, DT_GOP: str(r.gross), TRA_HANG: str(r.returns), DT_THUAN: str(r.net), SO_DON: r.orders, GTTB_DON: r.aov === null ? null : str(r.aov), LAI_GOP: r.profit === null ? null : str(r.profit), BIEN_LAI_GOP: r.margin, LAI_GOP_DU: r.missingCost === 0, TY_LE_TRA: r.returnPct, DON_HUY: r.cancelled, TY_LE_HUY: r.cancelPct, PHAI_THU_NGAY: str(r.immediate), TIEN_VE: r.received === null ? null : str(r.received), LECH_TIEN: r.gap === null ? null : str(r.gap), CHUA_THU: str(r.credit),
    lech_theo_hinh_thuc: r.gaps.map((g) => ({ method: g.method, expected: str(g.expected), received: str(g.received), gap: str(g.gap) })) });
  const sev = { error: 0, warning: 1, info: 2 };
  return {
    schema: SCHEMA,
    skill: 'management-dashboard-builder',
    title: opts.title || 'Báo cáo quản trị bán lẻ',
    period: { from: days[0], to: days[days.length - 1], days: days.length },
    stores,
    chain: pubAgg(chain),
    by_store: storeRows.map(pubAgg),
    by_day: dayRows.map((d) => ({ date: d.date, total: str(d.total), ...Object.fromEntries(stores.map((s) => [s, str(d[s])])) })),
    by_sku: skuRows.map((x) => ({ sku: x.sku, name: x.name, qty: str(x.qty), net: str(x.net), profit: x.profit === null ? null : str(x.profit), margin: x.margin, complete: x.missingCost === 0 })),
    alerts,
    kpi_definitions: KPI,
    thresholds: { return_pct: str(th.ret), cancel_pct: str(th.cancel), cash_tolerance: str(th.tol) },
    invariants: {
      stores_sum_to_chain: add(...storeRows.map((r) => r.net)) === all.net && storeRows.reduce((n, r) => n + r.orders, 0) === all.orders,
      days_sum_to_chain: add(...dayRows.map((d) => d.total)) === all.net,
      skus_sum_to_chain: add(...skuRows.map((x) => x.net)) === all.net,
    },
    assumptions: [
      'Doanh thu là số tiền trong file POS; không tách thuế GTGT; không gồm phí sàn (xem #050 cho kênh TMĐT)',
      'Đơn hủy không tính doanh thu; phiếu trả hàng trừ doanh thu và giá vốn',
      ...(pay ? [] : ['Chưa có file tiền về: không tính lệch tiền']),
      ...(discountFiles.length ? [opts.subtractDiscount
        ? `Cột Giảm giá (${discountFiles.join(', ')}) đã được trừ khỏi cột doanh thu theo yêu cầu`
        : `File ${discountFiles.join(', ')} có cột Giảm giá: coi cột doanh thu là số đã trừ giảm giá; nếu chưa trừ, chạy lại với --tru-giam-gia`] : []),
      ...(notes.size ? [`Cách đọc số: ${[...notes][0]}${notes.size > 1 ? ` (và ${notes.size - 1} số khác đọc cùng cách)` : ''}`] : []),
    ],
    approval_status: 'not-required: read-only; báo cáo quản trị, không phải báo cáo tài chính',
    issues: issues.sort((a, b) => sev[a.severity] - sev[b.severity]),
  };
}
