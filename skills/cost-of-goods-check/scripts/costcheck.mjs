// cost-of-goods-check core: recompute issue costs (giá xuất kho) from a stock ledger (sổ chi tiết vật tư hàng hóa)
// with the costing method the business has chosen, compare with the booked values and list exceptions.
// Read-only. Never re-costs the books, never proposes an entry, never chooses the method for the user.
import { parseCsv, toRecords, pickColumn, fold } from './_lib/csv.mjs';
import { parseAmount, add, sub, mul, div, round, str, abs, ZERO, dec } from './_lib/decimal.mjs';
import { parseDate } from './_lib/vndate.mjs';

export const SCHEMA = 'awesome-ke-toan/cost-of-goods-check-result@1';
export const METHODS = {
  'binh-quan-cuoi-ky': 'Bình quân gia quyền cuối kỳ',
  'binh-quan-tuc-thoi': 'Bình quân gia quyền tức thời (sau mỗi lần nhập)',
  fifo: 'Nhập trước, xuất trước (FIFO)',
};
export const ALIASES = {
  code: ['Mã hàng', 'Mã vật tư', 'Mã hàng hóa', 'Mã SP', 'SKU'],
  name: ['Tên hàng', 'Tên vật tư', 'Tên hàng hóa'],
  unit: ['ĐVT', 'Đơn vị tính'],
  warehouse: ['Kho', 'Mã kho'],
  date: ['Ngày CT', 'Ngày chứng từ', 'Ngày hạch toán', 'Ngày'],
  doc: ['Số CT', 'Số chứng từ', 'Số phiếu'],
  desc: ['Diễn giải', 'Nội dung'],
  in_qty: ['SL nhập', 'Số lượng nhập', 'Nhập SL'],
  in_val: ['Tiền nhập', 'Giá trị nhập', 'Thành tiền nhập', 'Nhập thành tiền'],
  out_qty: ['SL xuất', 'Số lượng xuất', 'Xuất SL'],
  out_val: ['Tiền xuất', 'Giá trị xuất', 'Thành tiền xuất', 'Xuất thành tiền'],
  open_qty: ['SL tồn đầu', 'Tồn đầu SL', 'Số lượng tồn đầu'],
  open_val: ['Giá trị tồn đầu', 'Tồn đầu thành tiền', 'Tiền tồn đầu'],
};
const HALF = dec('0.5'); const ONE = dec('1');
const isOpening = (desc) => /^(ton dau|so du dau|dau ky)/.test(fold(desc));
const isTotal = (desc) => /^(cong|tong cong|tong)\b/.test(fold(desc));
const dmy = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
const err = (code, message) => Object.assign(new Error(message), { code });

/** Allowed gap between booked and recomputed issue value: unit price rounded to whole đồng (½ đồng × quantity), at least 1 đồng. */
export const allowedGap = (qty) => { const h = mul(abs(qty), HALF); return h > ONE ? h : ONE; };

function readLedger(text, issues, notes) {
  const { header, records } = toRecords(parseCsv(String(text).replace(/^﻿/, '')));
  const col = Object.fromEntries(Object.entries(ALIASES).map(([k, a]) => [k, pickColumn(header, a)]));
  const miss = ['code', 'date', 'in_qty', 'in_val', 'out_qty', 'out_val'].filter((k) => !col[k]);
  if (miss.length) throw err('COLUMN_NOT_FOUND', `Sổ chi tiết vật tư hàng hóa thiếu cột: ${miss.join(', ')} — cần Mã hàng, Ngày CT, SL nhập, Tiền nhập, SL xuất, Tiền xuất. Thấy: ${header.join(', ')}`);
  const num = (raw, where) => {
    if (!String(raw ?? '').trim()) return ZERO;
    const r = parseAmount(raw);
    if (r.assumption) notes.add(r.assumption);
    if (r.error || r.value === null) { issues.push({ code: 'BAD_NUMBER', severity: 'error', message: `${where}: không đọc được số "${raw}" — bỏ dòng` }); return null; }
    return r.value;
  };
  const items = new Map();
  for (const r of records) {
    const code = r[col.code]?.trim();
    const desc = col.desc ? r[col.desc] : '';
    if (!code || isTotal(desc)) continue;
    const wh = col.warehouse ? (r[col.warehouse] ?? '').trim() : '';
    const key = wh ? `${code}@${wh}` : code;
    const it = items.get(key) ?? items.set(key, { key, code, warehouse: wh, name: col.name ? r[col.name] : '', unit: col.unit ? r[col.unit] : '', open_qty: ZERO, open_val: ZERO, lines: [] }).get(key);
    const where = `Dòng ${r._line} (${code}${r[col.doc] ? ` ${r[col.doc]}` : ''})`;
    const v = { in_qty: num(r[col.in_qty], where), in_val: num(r[col.in_val], where), out_qty: num(r[col.out_qty], where), out_val: num(r[col.out_val], where) };
    if (Object.values(v).includes(null)) continue;
    const oq = col.open_qty ? num(r[col.open_qty], where) : ZERO; const ov = col.open_val ? num(r[col.open_val], where) : ZERO;
    if (oq === null || ov === null) continue;
    if (isOpening(desc) || oq !== 0n || ov !== 0n) {
      it.open_qty = add(it.open_qty, oq !== 0n || ov !== 0n ? oq : v.in_qty);
      it.open_val = add(it.open_val, oq !== 0n || ov !== 0n ? ov : v.in_val);
      continue;
    }
    const d = parseDate(r[col.date]);
    if (!d) { issues.push({ code: 'BAD_DATE', severity: 'error', message: `${where}: ngày "${r[col.date] ?? ''}" không đọc được — bỏ dòng, kết quả mã này chưa đầy đủ` }); it.incomplete = true; continue; }
    if (v.in_qty < 0n || v.out_qty < 0n) { issues.push({ code: 'NEGATIVE_QUANTITY_LINE', severity: 'warning', message: `${where}: số lượng âm trên dòng nhập / xuất — kiểm tra chứng từ điều chỉnh; vẫn tính theo số ghi` }); }
    it.lines.push({ line: r._line, day: d.day, date: d.iso, doc: col.doc ? r[col.doc] : '', desc, ...v });
  }
  for (const it of items.values()) it.lines.sort((a, b) => a.day - b.day || a.line - b.line); // stable: same day keeps file order
  return { items: [...items.values()].sort((a, b) => (a.key < b.key ? -1 : 1)), byWarehouse: Boolean(col.warehouse) };
}

/** Recompute expected issue values. Returns Map(line → expected | null) and the reason when not computable. */
function recompute(it, method) {
  const exp = new Map();
  const outs = it.lines.filter((l) => l.out_qty !== 0n);
  if (method === 'binh-quan-cuoi-ky') {
    const q = add(it.open_qty, ...it.lines.map((l) => l.in_qty));
    const v = add(it.open_val, ...it.lines.map((l) => l.in_val));
    if (q <= 0n) return { exp, reason: 'không có số lượng tồn đầu + nhập trong kỳ để tính đơn giá bình quân' };
    const unit = div(v, q);
    for (const l of outs) exp.set(l.line, round(mul(l.out_qty, unit), 0));
    const outQ = add(...outs.map((l) => l.out_qty));
    if (outs.length && outQ === q) { const last = outs[outs.length - 1]; exp.set(last.line, sub(v, add(...outs.slice(0, -1).map((l) => exp.get(l.line))))); }
    return { exp, unit };
  }
  if (method === 'binh-quan-tuc-thoi') {
    let q = it.open_qty; let v = it.open_val;
    for (const l of it.lines) {
      q = add(q, l.in_qty); v = add(v, l.in_val);
      if (l.out_qty === 0n) continue;
      if (l.out_qty > q || q <= 0n) return { exp, reason: `xuất ${str(l.out_qty)} khi chỉ còn ${str(q)} (chứng từ ${l.doc || `dòng ${l.line}`}) — xử lý tồn âm trước khi tính lại` };
      const e = l.out_qty === q ? v : round(mul(l.out_qty, div(v, q)), 0);
      exp.set(l.line, e); q = sub(q, l.out_qty); v = sub(v, e);
    }
    return { exp };
  }
  // fifo
  const layers = it.open_qty > 0n ? [{ qty: it.open_qty, val: it.open_val }] : [];
  for (const l of it.lines) {
    if (l.in_qty > 0n) layers.push({ qty: l.in_qty, val: l.in_val });
    if (l.out_qty === 0n) continue;
    const have = add(...layers.map((x) => x.qty));
    if (l.out_qty > have) return { exp, reason: `xuất ${str(l.out_qty)} khi chỉ còn ${str(have)} (chứng từ ${l.doc || `dòng ${l.line}`}) — xử lý tồn âm trước khi tính lại` };
    let need = l.out_qty; let e = ZERO;
    while (need > 0n) {
      const x = layers[0];
      const take = need < x.qty ? need : x.qty;
      const v = take === x.qty ? x.val : round(mul(take, div(x.val, x.qty)), 0);
      e = add(e, v); x.qty = sub(x.qty, take); x.val = sub(x.val, v); need = sub(need, take);
      if (x.qty === 0n) layers.shift();
    }
    exp.set(l.line, e);
  }
  return { exp };
}

/**
 * text: stock ledger CSV. opts: { method (required), priceJumpPct: 30 }
 */
export function checkCosts(text, opts = {}) {
  const method = opts.method;
  if (!METHODS[method]) throw err('METHOD_REQUIRED', `Cần phương pháp tính giá xuất đơn vị đã chọn: ${Object.keys(METHODS).join(' | ')} — skill không tự chọn`);
  const th = dec(String(opts.priceJumpPct ?? '30'));
  const issues = []; const notes = new Set();
  const { items, byWarehouse } = readLedger(text, issues, notes);
  if (!items.length) throw err('NO_DATA', 'Không có dòng hàng nào đọc được');
  const factor = add(ONE, div(th, dec('100')));
  const out = []; const lines = [];
  for (const it of items) {
    const flags = new Set();
    const tag = `${it.code}${it.warehouse ? ` (kho ${it.warehouse})` : ''}`;
    // method-independent checks on the booked figures
    let q = it.open_qty; let negDone = false;
    const prices = it.open_qty > 0n && it.open_val > 0n ? [div(it.open_val, it.open_qty)] : [];
    let ref = prices[0] ?? null;
    for (const l of it.lines) {
      if (l.in_qty > 0n) {
        if (l.in_val === 0n) { flags.add('INBOUND_NO_VALUE'); issues.push({ code: 'INBOUND_NO_VALUE', severity: 'warning', message: `${tag} · ${l.doc || `dòng ${l.line}`}: nhập ${str(l.in_qty)} không có giá trị — hàng tặng / khuyến mại hay thiếu giá? Kéo đơn giá bình quân xuống` }); prices.push(ZERO); }
        else {
          const p = div(l.in_val, l.in_qty);
          if (ref !== null && (p > mul(ref, factor) || mul(p, factor) < ref)) { flags.add('PRICE_JUMP'); issues.push({ code: 'PRICE_JUMP', severity: 'warning', message: `${tag} · ${l.doc || `dòng ${l.line}`}: đơn giá nhập ${str(round(p, 0))} so với lần trước ${str(round(ref, 0))} lệch quá ${str(th)}% — kiểm tra đơn vị tính / gõ nhầm` }); }
          prices.push(p); ref = p;
        }
      }
      q = add(q, l.in_qty);
      if (l.out_qty > 0n) {
        if (l.out_val === 0n) { flags.add('ZERO_COST_ISSUE'); issues.push({ code: 'ZERO_COST_ISSUE', severity: 'warning', message: `${tag} · ${l.doc || `dòng ${l.line}`}: xuất ${str(l.out_qty)} giá trị 0 — chưa chạy tính giá xuất?` }); }
        else if (prices.length) {
          const u = div(l.out_val, l.out_qty);
          const lo = prices.reduce((a, b) => (b < a ? b : a)); const hi = prices.reduce((a, b) => (b > a ? b : a));
          if (u < sub(lo, HALF) || u > add(hi, HALF)) { flags.add('ISSUE_PRICE_OUT_OF_RANGE'); issues.push({ code: 'ISSUE_PRICE_OUT_OF_RANGE', severity: 'error', message: `${tag} · ${l.doc || `dòng ${l.line}`}: đơn giá xuất ${str(round(u, 0))} nằm ngoài khoảng giá tồn đầu / nhập ${str(round(lo, 0))}–${str(round(hi, 0))} — không phương pháp bình quân hay FIFO nào cho ra giá này` }); }
        }
      }
      q = sub(q, l.out_qty);
      if (q < 0n && !negDone) { negDone = true; flags.add('NEGATIVE_AT_TIME'); issues.push({ code: 'NEGATIVE_AT_TIME', severity: 'error', message: `${tag} · ${l.doc || `dòng ${l.line}`} ngày ${dmy(l.date)}: tồn âm ${str(q)} sau chứng từ này — xuất trước khi nhập (sai ngày chứng từ?)` }); }
    }
    const inQ = add(...it.lines.map((l) => l.in_qty)); const inV = add(...it.lines.map((l) => l.in_val));
    const outQ = add(...it.lines.map((l) => l.out_qty)); const outV = add(...it.lines.map((l) => l.out_val));
    const closeQ = sub(add(it.open_qty, inQ), outQ); const closeV = sub(add(it.open_val, inV), outV);
    if (closeQ === 0n && closeV !== 0n) { flags.add('RESIDUAL_VALUE'); issues.push({ code: 'RESIDUAL_VALUE', severity: 'warning', message: `${tag}: tồn cuối số lượng 0 nhưng giá trị ${str(closeV)} theo sổ — giá trị treo, thường do làm tròn giá xuất` }); }
    if (closeQ > 0n && closeV <= 0n) { flags.add('VALUE_SIGN_MISMATCH'); issues.push({ code: 'VALUE_SIGN_MISMATCH', severity: 'warning', message: `${tag}: tồn cuối ${str(closeQ)} nhưng giá trị ${str(closeV)}` }); }

    // recompute under the chosen method
    const { exp, unit, reason } = recompute(it, method);
    const computable = !reason && !it.incomplete;
    if (reason) { flags.add('NOT_RECOMPUTABLE'); issues.push({ code: 'NOT_RECOMPUTABLE', severity: 'error', message: `${tag}: không tính lại được theo ${METHODS[method].toLowerCase()} — ${reason}` }); }
    let expOut = ZERO; let mism = 0;
    for (const l of it.lines.filter((x) => x.out_qty !== 0n)) {
      const e = computable ? exp.get(l.line) ?? null : null;
      const d = e === null ? null : sub(l.out_val, e);
      const allowed = allowedGap(l.out_qty);
      const bad = d !== null && abs(d) > allowed;
      if (e !== null) expOut = add(expOut, e);
      if (bad) { mism++; flags.add('ISSUE_COST_MISMATCH'); issues.push({ code: 'ISSUE_COST_MISMATCH', severity: 'error', message: `${tag} · ${l.doc || `dòng ${l.line}`}: giá xuất ghi ${str(l.out_val)}, tính lại ${str(e)} (lệch ${str(d)})` }); }
      lines.push({ code: it.code, warehouse: it.warehouse || null, name: it.name, date: l.date, doc: l.doc, desc: l.desc, qty: str(l.out_qty), booked: str(l.out_val), booked_unit: l.out_qty === 0n ? null : str(round(div(l.out_val, l.out_qty), 2)),
        expected: e === null ? null : str(e), expected_unit: e === null ? null : str(round(div(e, l.out_qty), 2)), difference: d === null ? null : str(d), allowed: str(allowed), status: e === null ? 'khong-tinh-duoc' : bad ? 'lech' : 'khop' });
    }
    out.push({ code: it.code, warehouse: it.warehouse || null, name: it.name, unit: it.unit, open_qty: str(it.open_qty), open_val: str(it.open_val), in_qty: str(inQ), in_val: str(inV), out_qty: str(outQ),
      out_booked: str(outV), out_expected: computable ? str(expOut) : null, difference: computable ? str(sub(outV, expOut)) : null,
      close_qty: str(closeQ), close_booked: str(closeV), close_expected: computable ? str(sub(add(it.open_val, inV), expOut)) : null,
      period_unit_cost: unit !== undefined && computable ? str(round(unit, 2)) : null, mismatched_lines: mism,
      status: !computable ? 'khong-tinh-duoc' : mism ? 'lech' : 'khop', flags: [...flags] });
  }
  const comp = out.filter((i) => i.status !== 'khong-tinh-duoc');
  const sum = (xs, f) => add(...xs.map((x) => dec(x[f])));
  const sev = { error: 0, warning: 1, info: 2 };
  return {
    schema: SCHEMA,
    skill: 'cost-of-goods-check',
    method, method_label: METHODS[method],
    summary: {
      items: out.length, items_ok: out.filter((i) => i.status === 'khop' && !i.flags.length).length,
      items_mismatched: out.filter((i) => i.status === 'lech').length, items_not_recomputable: out.length - comp.length,
      issue_lines: lines.length, mismatched_lines: lines.filter((l) => l.status === 'lech').length,
      cogs_booked_all: str(sum(out, 'out_booked')),
      cogs_booked_recomputed_items: str(sum(comp, 'out_booked')), cogs_expected: str(sum(comp, 'out_expected')), cogs_difference: str(sub(sum(comp, 'out_booked'), sum(comp, 'out_expected'))),
      complete: comp.length === out.length, by_warehouse: byWarehouse,
    },
    items: out,
    issue_lines: lines,
    invariants: {
      no_residue_when_empty: comp.every((i) => i.close_qty !== '0' || i.close_expected === '0'),
      lines_sum_to_items: comp.every((i) => sum(lines.filter((l) => l.code === i.code && l.warehouse === i.warehouse), 'expected') === dec(i.out_expected)),
    },
    method_notes: [
      `Phương pháp người dùng khai: ${METHODS[method]}. Skill không chọn hay đổi phương pháp — phương pháp do đơn vị đăng ký trong chính sách kế toán và áp dụng nhất quán`,
      'Giá xuất tính lại làm tròn tới đồng; lần xuất làm hết tồn lấy toàn bộ giá trị còn lại (không để giá trị treo)',
      'Chênh lệch nhỏ hơn ½ đồng × số lượng (tối thiểu 1 đồng) coi là do làm tròn đơn giá, không báo lệch',
      'Thứ tự trong ngày: theo thứ tự dòng trong file',
      ...(byWarehouse ? ['Có cột Kho: tính riêng từng mã × kho'] : []),
    ],
    assumptions: [
      'Chứng từ nhập lại hàng bán bị trả / xuất trả nhà cung cấp được tính như dòng nhập / xuất thường — phần mềm có thể định giá khác',
      ...(notes.size ? [`Cách đọc số: ${[...notes][0]}${notes.size > 1 ? ` (và ${notes.size - 1} số khác đọc cùng cách)` : ''}`] : []),
    ],
    approval_status: 'not-required: read-only; tính lại giá xuất trên sổ và điều chỉnh do kế toán thực hiện trong phần mềm sau khi được duyệt',
    issues: issues.sort((a, b) => sev[a.severity] - sev[b.severity]),
  };
}
