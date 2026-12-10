// ecommerce-profit-analyzer core: real profit per SKU × channel from the order lines each channel exports
// (marketplace income report, POS sales), a unit-cost list and optional channel-level costs (ads, packaging…).
// Read-only. No fee schedule is built in: every fee comes from the user's own files.
import { parseCsv, toRecords, pickColumn, fold } from './_lib/csv.mjs';
import { parseAmount, add, sub, mul, div, round, str, abs, ZERO, dec } from './_lib/decimal.mjs';

export const SCHEMA = 'awesome-ke-toan/ecommerce-profit-result@1';
const HUNDRED = dec('100');

export const ALIASES = {
  order: ['Mã đơn hàng', 'Mã đơn', 'Số đơn', 'ID đơn hàng', 'Order ID', 'Order No'],
  date: ['Ngày hoàn thành', 'Ngày đặt hàng', 'Ngày bán', 'Ngày', 'Order date', 'Created time'],
  sku: ['SKU phân loại hàng', 'Mã SKU', 'SKU', 'Seller SKU', 'Mã hàng', 'Mã sản phẩm'],
  name: ['Tên sản phẩm', 'Tên hàng', 'Product name'],
  qty: ['Số lượng', 'SL', 'Quantity'],
  gross: ['Doanh thu trước giảm giá', 'Tổng tiền hàng', 'Thành tiền', 'Doanh thu', 'Giá bán', 'Gross sales', 'Subtotal before discount'],
  discount: ['Mã giảm giá của Shop', 'Giảm giá người bán', 'Giảm giá của shop', 'Giảm giá', 'Chiết khấu', 'Seller discount'],
  refund: ['Hoàn tiền', 'Số tiền hoàn', 'Tiền hoàn', 'Refund', 'Refund amount'],
  return_qty: ['Số lượng trả', 'SL trả', 'Số lượng hoàn', 'SL hoàn', 'Returned quantity'],
  settlement: ['Tiền sàn trả', 'Số tiền quyết toán', 'Tổng tiền quyết toán', 'Thực nhận', 'Số tiền thực nhận', 'Settlement amount'],
};
const COST_ALIASES = { code: ['Mã hàng', 'Mã SKU', 'SKU', 'Mã sản phẩm', 'Mã chuẩn'], name: ['Tên hàng', 'Tên sản phẩm'], cost: ['Giá vốn', 'Giá vốn đơn vị', 'Đơn giá vốn', 'Giá nhập', 'Unit cost'] };
const CC_ALIASES = { channel: ['Kênh', 'Kênh bán', 'Channel'], item: ['Khoản mục', 'Nội dung', 'Diễn giải', 'Item'], amount: ['Số tiền', 'Chi phí', 'Amount'], sku: ['Mã SKU', 'Mã hàng', 'SKU'] };
const ALL_CHANNELS = new Set(['', 'tat ca', 'chung', 'all']);
const isFee = (f) => /^phi\b/.test(f) || /\bfee\b/.test(f) || /commission|hoa hong/.test(f);
const isTax = (f) => /^thue\b/.test(f) || /\b(tax|vat)\b/.test(f);

const err = (code, message) => Object.assign(new Error(message), { code });

function table(text) {
  const { header, records } = toRecords(parseCsv(String(text).replace(/^﻿/, '')));
  return { header, records };
}

function makeReader(issues, notes) {
  return (raw, where) => {
    if (!String(raw ?? '').trim()) return null;
    const r = parseAmount(raw);
    if (r.assumption) notes.add(r.assumption);
    if (r.error || r.value === null) { issues.push({ code: 'BAD_NUMBER', severity: 'error', message: `${where}: không đọc được số "${raw}" — coi như trống` }); return null; }
    return r.value;
  };
}

/** Split `total` (scaled decimal, whole đồng) over weights; rounding remainder goes to the last share. */
export function allocate(total, weights) {
  const W = add(...weights);
  const n = weights.length;
  if (!n) return [];
  const shares = weights.map((w) => (W === 0n ? round(div(total, dec(String(n))), 0) : round(div(mul(total, w), W), 0)));
  shares[n - 1] = sub(total, add(...shares.slice(0, -1)));
  return shares;
}

function readMapping(text, issues) {
  const map = new Map();
  if (!text) return map;
  const { header, records } = table(text);
  const c = { channel: pickColumn(header, ['Kênh']), code: pickColumn(header, ['Mã kênh']), master: pickColumn(header, ['Mã chuẩn']), status: pickColumn(header, ['Trạng thái']) };
  if (!c.channel || !c.code || !c.master || !c.status) { issues.push({ code: 'MAPPING_COLUMNS', severity: 'error', message: 'File ánh xạ cần cột Kênh, Mã kênh, Mã chuẩn, Trạng thái (anh-xa.csv của sku-normalizer) — không dùng ánh xạ' }); return map; }
  for (const r of records) {
    if (fold(r[c.status]) !== 'da duyet' || !r[c.master]) continue;
    map.set(`${fold(r[c.channel])}|${r[c.code].trim()}`, r[c.master].trim());
  }
  return map;
}

function readCosts(text, issues, num) {
  const { header, records } = table(text);
  const c = Object.fromEntries(Object.entries(COST_ALIASES).map(([k, a]) => [k, pickColumn(header, a)]));
  if (!c.code || !c.cost) throw err('COLUMN_NOT_FOUND', `File giá vốn cần cột mã hàng và giá vốn — thấy: ${header.join(', ')}`);
  const costs = new Map();
  for (const r of records) {
    const code = r[c.code]?.trim();
    if (!code) continue;
    const v = num(r[c.cost], `Giá vốn dòng ${r._line} (${code})`);
    if (v === null) continue;
    const k = code.toUpperCase();
    if (costs.has(k) && costs.get(k).cost !== v) { issues.push({ code: 'COST_CONFLICT', severity: 'error', message: `Mã ${code} có hai giá vốn khác nhau (${str(costs.get(k).cost)} và ${str(v)}) — dùng giá đầu tiên` }); continue; }
    costs.set(k, { cost: v, name: c.name ? r[c.name] : '' });
  }
  return costs;
}

/** Sign convention of an amount column: the dominant sign means "cost / deduction". */
function signOf(values, column, channel, issues) {
  const nz = values.filter((v) => v !== null && v !== 0n);
  const neg = nz.filter((v) => v < 0n).length;
  const s = neg > nz.length - neg ? -1n : 1n;
  if (neg && neg !== nz.length) issues.push({ code: 'SIGN_MIXED', severity: 'warning', message: `${channel} · cột "${column}": có cả số âm và số dương — số ngược dấu được hiểu là khoản hoàn lại (giảm chi phí)` });
  return s;
}

function readChannel(ch, ctx, opts) {
  const { issues, num, mapping } = ctx;
  const { header, records } = table(ch.text);
  const col = Object.fromEntries(Object.entries(ALIASES).map(([k, a]) => [k, pickColumn(header, a)]));
  const miss = ['sku', 'qty', 'gross'].filter((k) => !col[k]);
  if (miss.length) throw err('COLUMN_NOT_FOUND', `Kênh ${ch.name}: thiếu cột ${miss.join(', ')} (mã SKU, số lượng, doanh thu) — thấy: ${header.join(', ')}`);
  const used = new Set(Object.values(col).filter(Boolean));
  const feeCols = header.filter((h) => !used.has(h) && isFee(fold(h)));
  const taxCols = header.filter((h) => !used.has(h) && !feeCols.includes(h) && isTax(fold(h)));
  for (const h of header) {
    if (used.has(h) || feeCols.includes(h) || taxCols.includes(h)) continue;
    const vals = records.map((r) => r[h]).filter((v) => v);
    if (vals.length && vals.every((v) => parseAmount(v).value !== null)) issues.push({ code: 'UNMAPPED_COLUMN', severity: 'warning', message: `${ch.name} · cột số "${h}" không nhận ra (không phải doanh thu, giảm giá, hoàn tiền, phí, thuế) — KHÔNG tính vào lãi; nếu là phí, đổi tên cột bắt đầu bằng "Phí"` });
  }

  // raw numbers
  const rows = records.filter((r) => r[col.sku]?.trim()).map((r) => {
    const where = `${ch.name} dòng ${r._line}`;
    const g = (k) => (col[k] ? num(r[col[k]], where) : null);
    return { line: r._line, order: col.order ? r[col.order]?.trim() || `(dòng ${r._line})` : `(dòng ${r._line})`, date: col.date ? r[col.date] : '', code: r[col.sku].trim(), name: col.name ? r[col.name] : '',
      qty: g('qty') ?? ZERO, gross: g('gross') ?? ZERO, discount: g('discount'), refund: g('refund'), return_qty: g('return_qty'), settlement: g('settlement'),
      fees: Object.fromEntries(feeCols.map((h) => [h, num(r[h], where)])), taxes: Object.fromEntries(taxCols.map((h) => [h, num(r[h], where)])) };
  });
  const sgn = {};
  for (const k of ['discount', 'refund', 'return_qty']) if (col[k]) sgn[k] = signOf(rows.map((x) => x[k]), col[k], ch.name, issues);
  for (const h of feeCols) sgn[h] = signOf(rows.map((x) => x.fees[h]), h, ch.name, issues);
  for (const h of taxCols) sgn[h] = signOf(rows.map((x) => x.taxes[h]), h, ch.name, issues);
  const pos = (v, s) => (v === null ? ZERO : v * s);

  // order grouping, order-level columns
  const orders = new Map();
  for (const x of rows) (orders.get(x.order) ?? orders.set(x.order, []).get(x.order)).push(x);
  const orderCols = [...feeCols.map((h) => ['fees', h]), ...taxCols.map((h) => ['taxes', h]), ...(col.settlement ? [['settlement', col.settlement]] : [])];
  const pick = (x, [grp, h]) => (grp === 'settlement' ? x.settlement : x[grp][h]);
  if (!opts.orderLevelFees) {
    for (const oc of orderCols) {
      const multi = [...orders.values()].filter((ls) => ls.length > 1);
      if (multi.length && multi.every((ls) => ls.every((x) => pick(x, oc) !== null && pick(x, oc) !== 0n && pick(x, oc) === pick(ls[0], oc)))) {
        issues.push({ code: 'ORDER_VALUE_REPEATED', severity: 'warning', message: `${ch.name} · cột "${oc[1]}": đơn nhiều dòng ghi cùng một số trên mọi dòng — có thể là số của cả đơn bị lặp, cộng trùng. Nếu đúng vậy, chạy lại với --phi-theo-don` });
      }
    }
  }

  const lines = [];
  for (const [order, ls] of orders) {
    const nets = ls.map((x) => sub(sub(x.gross, pos(x.discount, sgn.discount ?? 1n)), pos(x.refund, sgn.refund ?? 1n)));
    const perLine = ls.map(() => ({ fees: {}, taxes: {}, settlement: null }));
    for (const oc of orderCols) {
      const [grp, h] = oc;
      const s = grp === 'settlement' ? 1n : sgn[h];
      if (opts.orderLevelFees) {
        const vals = ls.map((x) => pick(x, oc)).filter((v) => v !== null);
        if (new Set(vals.map(String)).size > 1) issues.push({ code: 'ORDER_VALUE_CONFLICT', severity: 'error', message: `${ch.name} · đơn ${order} · cột "${h}": các dòng ghi số khác nhau (${vals.map((v) => str(v)).join(', ')}) — dùng số đầu tiên` });
        const shares = vals.length ? allocate(vals[0] * s, nets.some((n) => n !== 0n) ? nets : ls.map(() => dec('1'))) : ls.map(() => null);
        shares.forEach((v, i) => { if (grp === 'settlement') perLine[i].settlement = v; else perLine[i][grp][h] = v ?? ZERO; });
      } else {
        ls.forEach((x, i) => { const v = pick(x, oc); if (grp === 'settlement') perLine[i].settlement = v; else perLine[i][grp][h] = pos(v, s); });
      }
    }
    ls.forEach((x, i) => {
      const fee_by = perLine[i].fees; const tax_by = perLine[i].taxes;
      const masterCode = mapping.get(`${fold(ch.name)}|${x.code}`) ?? x.code;
      lines.push({ channel: ch.name, order, line: x.line, date: x.date, code: masterCode, channel_code: x.code, name: x.name,
        qty: x.qty, return_qty: pos(x.return_qty, sgn.return_qty ?? 1n), gross: x.gross, discount: pos(x.discount, sgn.discount ?? 1n), refund: pos(x.refund, sgn.refund ?? 1n), net: nets[i],
        fee_by, fees: add(...Object.values(fee_by)), tax_by, tax: add(...Object.values(tax_by)), settlement: perLine[i].settlement });
    });
  }
  return { lines, feeCols, taxCols, hasSettlement: Boolean(col.settlement), orderCount: orders.size };
}

/**
 * channels: [{ name, text }] — order lines per channel. costsText: unit-cost CSV.
 * channelCostsText: optional CSV (Kênh, Khoản mục, Số tiền, [Mã SKU]). mappingText: optional anh-xa.csv (sku-normalizer).
 * opts: { orderLevelFees: false, allocateBy: 'doanh-thu' | 'so-luong', toleranceVnd: '1' }
 */
export function analyze({ channels, costsText, channelCostsText = null, mappingText = null }, opts = {}) {
  if (!channels?.length) throw err('NO_CHANNEL', 'Cần ít nhất một file đơn hàng của một kênh');
  if (!costsText) throw err('NO_COST_FILE', 'Cần file giá vốn (Mã hàng, Giá vốn) — không có giá vốn thì không tính được lãi');
  const issues = []; const notes = new Set();
  const num = makeReader(issues, notes);
  const allocateBy = opts.allocateBy ?? 'doanh-thu';
  if (!['doanh-thu', 'so-luong'].includes(allocateBy)) throw err('USAGE', `Cách phân bổ "${allocateBy}" không hợp lệ (doanh-thu | so-luong)`);
  const tol = dec(String(opts.toleranceVnd ?? '1'));
  const mapping = readMapping(mappingText, issues);
  const costs = readCosts(costsText, issues, num);
  const names = channels.map((c) => c.name);
  if (new Set(names.map(fold)).size !== names.length) throw err('USAGE', 'Tên kênh bị trùng');

  const read = channels.map((ch) => ({ ch, ...readChannel(ch, { issues, num, mapping }, opts) }));
  const lines = read.flatMap((r) => r.lines);

  // cost of goods per line
  const missingCost = new Set();
  for (const l of lines) {
    l.net_qty = sub(l.qty, l.return_qty);
    const c = costs.get(l.code.toUpperCase());
    if (!c) { l.cogs = null; missingCost.add(l.code); continue; }
    l.cogs = round(mul(l.net_qty, c.cost), 0);
  }
  for (const code of missingCost) issues.push({ code: 'NO_COST', severity: 'error', message: `Mã ${code}: không có trong file giá vốn — lãi của mã này chưa tính được (không coi giá vốn là 0)` });

  // settlement check per order
  for (const r of read) {
    if (!r.hasSettlement) continue;
    const byOrder = new Map();
    for (const l of r.lines) (byOrder.get(l.order) ?? byOrder.set(l.order, []).get(l.order)).push(l);
    for (const [order, ls] of byOrder) {
      const given = ls.filter((l) => l.settlement !== null);
      if (!given.length) continue;
      const actual = add(...given.map((l) => l.settlement));
      const expected = sub(sub(add(...ls.map((l) => l.net)), add(...ls.map((l) => l.fees))), add(...ls.map((l) => l.tax)));
      const d = sub(actual, expected);
      if (abs(d) > tol) issues.push({ code: 'SETTLEMENT_MISMATCH', severity: 'warning', message: `${r.ch.name} · đơn ${order}: tiền sàn trả ${str(actual)} ≠ doanh thu thuần − phí − thuế = ${str(expected)} (lệch ${str(d)}) — có khoản chưa nằm trong cột phí / thuế đã nhận` });
    }
  }

  // cells SKU × channel
  const cells = new Map();
  for (const l of lines) {
    const k = `${l.channel}|${l.code}`;
    const c = cells.get(k) ?? cells.set(k, { channel: l.channel, code: l.code, name: costs.get(l.code.toUpperCase())?.name || l.name, orders: new Set(), qty: ZERO, return_qty: ZERO, net_qty: ZERO, gross: ZERO, discount: ZERO, refund: ZERO, net: ZERO, fees: ZERO, tax: ZERO, cogs: ZERO, cogs_known: true, alloc: ZERO, alloc_items: [] }).get(k);
    c.orders.add(l.order);
    for (const f of ['qty', 'return_qty', 'net_qty', 'gross', 'discount', 'refund', 'net', 'fees', 'tax']) c[f] = add(c[f], l[f]);
    if (l.cogs === null) c.cogs_known = false; else c.cogs = add(c.cogs, l.cogs);
  }
  const cellList = [...cells.values()];

  // channel-level costs
  const ccRows = [];
  let ccTotal = ZERO; let ccUnallocated = ZERO;
  if (channelCostsText) {
    const { header, records } = table(channelCostsText);
    const c = Object.fromEntries(Object.entries(CC_ALIASES).map(([k, a]) => [k, pickColumn(header, a)]));
    if (!c.amount) throw err('COLUMN_NOT_FOUND', `File chi phí kênh cần cột Số tiền — thấy: ${header.join(', ')}`);
    for (const r of records) {
      const amt = num(r[c.amount], `Chi phí kênh dòng ${r._line}`);
      if (amt === null || amt === 0n) continue;
      const a = abs(amt); ccTotal = add(ccTotal, a);
      const chRaw = c.channel ? (r[c.channel] ?? '').trim() : '';
      const sku = c.sku ? (r[c.sku] ?? '').trim() : '';
      const item = c.item ? r[c.item] : `dòng ${r._line}`;
      const chName = ALL_CHANNELS.has(fold(chRaw)) ? null : names.find((n) => fold(n) === fold(chRaw));
      if (chName === undefined) { ccUnallocated = add(ccUnallocated, a); issues.push({ code: 'COST_CHANNEL_UNKNOWN', severity: 'error', message: `Chi phí "${item}" (${str(a)}): kênh "${chRaw}" không có trong các file đơn hàng — chưa phân bổ` }); ccRows.push({ item, channel: chRaw, sku, amount: a, basis: 'chưa phân bổ', targets: 0 }); continue; }
      const targets = cellList.filter((x) => (chName === null || x.channel === chName) && (!sku || x.code.toUpperCase() === sku.toUpperCase()));
      if (!targets.length) { ccUnallocated = add(ccUnallocated, a); issues.push({ code: 'COST_TARGET_MISSING', severity: 'error', message: `Chi phí "${item}" (${str(a)}): không có dòng bán nào cho ${sku ? `mã ${sku}` : ''}${chName ? ` kênh ${chName}` : ''} — chưa phân bổ` }); ccRows.push({ item, channel: chRaw, sku, amount: a, basis: 'chưa phân bổ', targets: 0 }); continue; }
      let w = targets.map((x) => (allocateBy === 'so-luong' ? x.net_qty : x.net));
      let basis = targets.length === 1 ? 'trực tiếp' : allocateBy === 'so-luong' ? 'theo số lượng thuần' : 'theo doanh thu thuần';
      if (targets.length > 1 && add(...w) === 0n) { w = targets.map(() => dec('1')); basis = 'chia đều (cơ sở phân bổ bằng 0)'; issues.push({ code: 'ALLOCATION_EQUAL', severity: 'warning', message: `Chi phí "${item}": cơ sở phân bổ bằng 0 — chia đều cho ${targets.length} mã` }); }
      allocate(a, w).forEach((s, i) => { targets[i].alloc = add(targets[i].alloc, s); targets[i].alloc_items.push(`${item} ${str(s)}`); });
      ccRows.push({ item, channel: chName ?? 'Tất cả kênh', sku, amount: a, basis, targets: targets.length });
    }
  }

  // profit
  const pct = (p, n) => (p === null || n === 0n ? null : str(round(div(mul(p, HUNDRED), n), 2)));
  for (const c of cellList) {
    c.gross_profit = c.cogs_known ? sub(sub(c.net, c.fees), c.cogs) : null;
    c.profit = c.gross_profit === null ? null : sub(c.gross_profit, c.alloc);
  }
  const sumCells = (cs, f) => add(...cs.map((c) => c[f] ?? ZERO));
  const chSummary = (name, cs) => {
    const known = cs.filter((c) => c.cogs_known);
    return { channel: name, skus: cs.length, net: str(sumCells(cs, 'net')), gross: str(sumCells(cs, 'gross')), discount: str(sumCells(cs, 'discount')), refund: str(sumCells(cs, 'refund')), fees: str(sumCells(cs, 'fees')), tax_withheld: str(sumCells(cs, 'tax')), cogs_known: str(sumCells(known, 'cogs')), allocated_costs: str(sumCells(cs, 'alloc')),
      gross_profit_known: str(sumCells(known, 'gross_profit')), profit_known: str(sumCells(known, 'profit')), skus_without_cost: cs.length - known.length, complete: known.length === cs.length,
      margin_known_pct: pct(sumCells(known, 'profit'), sumCells(known, 'net')) };
  };
  const byChannel = names.map((n) => chSummary(n, cellList.filter((c) => c.channel === n)));
  const feeBreakdown = read.map((r) => ({ channel: r.ch.name, fees: [...r.feeCols.map((h) => ({ column: h, amount: str(add(...r.lines.map((l) => l.fee_by[h] ?? ZERO))) })), ...r.taxCols.map((h) => ({ column: h, amount: str(add(...r.lines.map((l) => l.tax_by[h] ?? ZERO))), tax: true }))] }));

  // orders (before channel costs)
  const ordMap = new Map();
  for (const l of lines) {
    const k = `${l.channel}|${l.order}`;
    const o = ordMap.get(k) ?? ordMap.set(k, { channel: l.channel, order: l.order, date: l.date, skus: [], net: ZERO, fees: ZERO, tax: ZERO, cogs: ZERO, known: true }).get(k);
    o.skus.push(l.code); o.net = add(o.net, l.net); o.fees = add(o.fees, l.fees); o.tax = add(o.tax, l.tax);
    if (l.cogs === null) o.known = false; else o.cogs = add(o.cogs, l.cogs);
  }
  const orders = [...ordMap.values()].map((o) => ({ ...o, profit: o.known ? sub(sub(o.net, o.fees), o.cogs) : null }));
  const lossOrders = orders.filter((o) => o.profit !== null && o.profit < 0n).sort((a, b) => (a.profit < b.profit ? -1 : 1));

  const totalNet = add(...lines.map((l) => l.net));
  const sev = { error: 0, warning: 1, info: 2 };
  const pubCell = (c) => ({ channel: c.channel, code: c.code, name: c.name, orders: c.orders.size, qty: str(c.qty), return_qty: str(c.return_qty), net_qty: str(c.net_qty), gross: str(c.gross), discount: str(c.discount), refund: str(c.refund), net: str(c.net), fees: str(c.fees), tax_withheld: str(c.tax), cogs: c.cogs_known ? str(c.cogs) : null, gross_profit: c.gross_profit === null ? null : str(c.gross_profit), allocated_costs: str(c.alloc), allocated_detail: c.alloc_items, profit: c.profit === null ? null : str(c.profit), margin_pct: pct(c.profit, c.net), profit_per_unit: c.profit === null || c.net_qty === 0n ? null : str(round(div(c.profit, c.net_qty), 0)) });
  const order = (a, b) => (names.indexOf(a.channel) - names.indexOf(b.channel)) || (a.code < b.code ? -1 : a.code > b.code ? 1 : 0);
  const all = chSummary('Tất cả kênh', cellList);
  return {
    schema: SCHEMA,
    skill: 'ecommerce-profit-analyzer',
    summary: { ...all, channels: names.length, orders: orders.length, loss_orders: lossOrders.length, channel_costs_total: str(ccTotal), channel_costs_unallocated: str(ccUnallocated), allocate_by: allocateBy, order_level_fees: Boolean(opts.orderLevelFees) },
    by_channel: byChannel,
    skus: cellList.sort(order).map(pubCell),
    loss_skus: cellList.filter((c) => c.profit !== null && c.profit < 0n).sort((a, b) => (a.profit < b.profit ? -1 : 1)).map((c) => `${c.channel}|${c.code}|${str(c.profit)}`),
    fee_breakdown: feeBreakdown,
    channel_costs: ccRows.map((r) => ({ ...r, amount: str(r.amount) })),
    loss_orders: lossOrders.map((o) => ({ channel: o.channel, order: o.order, date: o.date, skus: [...new Set(o.skus)].join(', '), net: str(o.net), fees: str(o.fees), cogs: str(o.cogs), profit: str(o.profit) })),
    invariants: {
      cells_sum_to_lines: sumCells(cellList, 'net') === totalNet && sumCells(cellList, 'fees') === add(...lines.map((l) => l.fees)),
      channel_costs_fully_accounted: add(sumCells(cellList, 'alloc'), ccUnallocated) === ccTotal,
    },
    method: [
      'Doanh thu thuần = doanh thu trước giảm giá − giảm giá người bán − hoàn tiền',
      'Phí sàn = tổng các cột có tên bắt đầu bằng "Phí" (hoặc chứa fee / commission / hoa hồng) trong file của kênh — không dùng biểu phí dựng sẵn',
      'Lãi gộp = doanh thu thuần − phí sàn − giá vốn; Lãi = lãi gộp − chi phí kênh được phân bổ',
      'Giá vốn = (số lượng bán − số lượng trả) × giá vốn đơn vị trong file giá vốn',
      'Mã thiếu giá vốn: lãi để trống, không coi giá vốn là 0; tổng lãi chỉ cộng các mã đủ giá vốn và ghi rõ chưa đầy đủ',
      'Đơn lỗ: tính trước chi phí kênh (quảng cáo, đóng gói chung…)',
    ],
    assumptions: [
      `Chi phí kênh không ghi mã hàng được phân bổ ${allocateBy === 'so-luong' ? 'theo số lượng thuần' : 'theo doanh thu thuần'} — là giả định, ảnh hưởng lãi từng mã`,
      'Hàng trả coi như đã nhập lại kho (giá vốn hoàn lại); hàng trả hỏng / mất cần ghi nhận riêng',
      'Giảm giá, hoàn tiền, phí, thuế: lấy theo dấu chiếm đa số của từng cột (file sàn thường ghi số âm)',
      'Số tiền dùng như trong file, không tách thuế GTGT',
      'Thuế sàn khấu trừ thay (nếu có cột thuế) tách riêng, không trừ vào lãi',
      ...(opts.orderLevelFees ? ['Người dùng xác nhận phí / thuế / tiền sàn trả là số của cả đơn (--phi-theo-don): lấy một lần mỗi đơn, chia cho các dòng theo doanh thu thuần'] : []),
      ...(mapping.size ? [`Dùng ${mapping.size} ánh xạ mã kênh → mã chuẩn đã duyệt`] : []),
      ...(notes.size ? [`Cách đọc số: ${[...notes][0]}${notes.size > 1 ? ` (và ${notes.size - 1} số khác đọc cùng cách)` : ''}`] : []),
    ],
    approval_status: 'not-required: read-only; quyết định giá, ngừng bán hay cắt quảng cáo là của người dùng',
    issues: issues.sort((a, b) => sev[a.severity] - sev[b.severity]),
  };
}
