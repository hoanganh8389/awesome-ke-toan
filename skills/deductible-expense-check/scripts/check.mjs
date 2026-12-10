// deductible-expense-check core: a per-line evidence checklist for the period's expenses, against CONDITIONS THE
// USER / AN EXPERT SUPPLIES (dieu-kien.csv). The skill carries no condition, threshold, cap or legal source of its own:
// a rule row is applied only when it names its source and who confirmed it. Output states facts ("thiếu hóa đơn",
// "trả tiền mặt từ ngưỡng bạn khai") and never says an expense IS or IS NOT deductible.
import { parseCsv, toRecords, pickColumn, fold } from './_lib/csv.mjs';
import { parseAmount, add, sub, str, ZERO } from './_lib/decimal.mjs';
import { parseDate } from './_lib/vndate.mjs';

export const SCHEMA = 'awesome-ke-toan/deductible-expense-check-result@1';

export const STATUS = {
  'du-ho-so': 'Đủ hồ sơ theo điều kiện đã khai',
  'thieu-ho-so': 'Thiếu hồ sơ',
  'ban-khai-khong-duoc-tru': 'Nhóm bạn khai là không được trừ',
  'chua-xet-duoc': 'Chưa xét được',
};

/** Condition checks. Each runs only when the confirmed rule of the line's group asks for it. */
export const CHECKS = [
  { id: 'D1', title: 'Có hóa đơn', action: 'Xin hóa đơn của người bán, hoặc chứng từ thay thế mà quy tắc chấp nhận' },
  { id: 'D2', title: 'Có hợp đồng', action: 'Bổ sung số hợp đồng / thỏa thuận' },
  { id: 'D3', title: 'Thanh toán không dùng tiền mặt từ ngưỡng đã khai', action: 'Bổ sung chứng từ thanh toán qua ngân hàng; trả tiền mặt thì người xác nhận quy tắc xem lại' },
  { id: 'D4', title: 'Không vượt mức tối đa trong kỳ đã khai', action: 'Phần vượt mức: kế toán trưởng / chuyên gia quyết định cách xử lý' },
];

const RULE_COLS = {
  group: ['Nhóm chi phí', 'Nhóm'],
  needInvoice: ['Cần hóa đơn'], needContract: ['Cần hợp đồng'],
  cashThreshold: ['Thanh toán không dùng tiền mặt từ', 'Ngưỡng thanh toán không dùng tiền mặt'], thresholdBase: ['Ngưỡng tính trên'],
  cap: ['Mức tối đa trong kỳ (chưa thuế)', 'Mức tối đa trong kỳ', 'Mức tối đa'],
  excluded: ['Không được trừ'],
  source: ['Nguồn', 'Căn cứ', 'Văn bản'], confirmedBy: ['Người xác nhận'], confirmedAt: ['Ngày xác nhận'],
};
const LINE_COLS = {
  date: ['Ngày', 'Ngày hạch toán', 'Ngày chứng từ'], voucher: ['Số chứng từ', 'Số CT'], desc: ['Diễn giải', 'Nội dung'],
  group: ['Nhóm chi phí', 'Nhóm', 'Khoản mục'], net: ['Tiền chưa thuế', 'Số tiền', 'Tiền hàng', 'Giá trị'], vat: ['Thuế GTGT', 'Tiền thuế'],
  series: ['Ký hiệu hóa đơn', 'Ký hiệu'], number: ['Số hóa đơn', 'Số HĐ'], seller: ['MST người bán', 'MST'],
  method: ['Hình thức thanh toán', 'HTTT', 'Thanh toán'], payDoc: ['Chứng từ thanh toán', 'Số UNC', 'Chứng từ ngân hàng'], contract: ['Số hợp đồng', 'Hợp đồng'],
};

const err = (code, message) => Object.assign(new Error(message), { code });
const T = (s) => String(s ?? '').trim();
const yn = (s) => { const f = fold(s); return f === '' ? null : /^(co|c|yes|y|x|1)$/.test(f) ? true : /^(khong|k|no|n|0)$/.test(f) ? false : undefined; };
const isCash = (m) => { const f = fold(m); return /\b(tien mat|cash)\b|^tm$/.test(f) && !/\b(ck|chuyen khoan|the|transfer)\b/.test(f); };
export const fmt = (v) => { if (v === null || v === undefined) return '—'; const s = str(v); const n = s.startsWith('-'); return (n ? '−' : '') + (n ? s.slice(1) : s).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); };
const read = (text, cols, file) => {
  const { header, records } = toRecords(parseCsv(String(text).replace(/^﻿/, '')));
  const col = Object.fromEntries(Object.entries(cols).map(([k, a]) => [k, pickColumn(header, a)]));
  return { col, rows: records.map((r, i) => ({ line: i + 2, get: (k) => (col[k] ? T(r[col[k]]) : '') })).filter((r) => Object.keys(col).some((k) => r.get(k))), file, header };
};

/** Parse the user's rule file. Unconfirmed or malformed rows are reported and NOT applied. */
export function readRules(text) {
  const t = read(text, RULE_COLS, 'dieu-kien.csv');
  for (const k of ['group', 'source', 'confirmedBy']) if (!t.col[k]) throw err('MISSING_COLUMN', `dieu-kien.csv: thiếu cột ${RULE_COLS[k][0]} (thấy: ${t.header.join(', ')})`);
  const rules = new Map(); const problems = [];
  for (const r of t.rows) {
    const group = r.get('group'); const key = fold(group);
    const bad = (code, msg) => problems.push({ code, level: code === 'RULE_UNCONFIRMED' ? 'warning' : 'error', group, line: r.line, message: `dieu-kien.csv dòng ${r.line} (${group}): ${msg} — quy tắc KHÔNG được áp dụng` });
    if (!group) continue;
    if (rules.has(key)) { bad('RULE_DUP', 'nhóm khai hai lần'); rules.get(key).invalid = true; continue; }
    const rule = { group, key, line: r.line, source: r.get('source'), confirmedBy: r.get('confirmedBy'), confirmedAt: r.get('confirmedAt') };
    rules.set(key, rule);
    if (!rule.source || !rule.confirmedBy) { rule.invalid = true; bad('RULE_UNCONFIRMED', 'chưa ghi Nguồn và Người xác nhận'); continue; }
    const flags = {};
    for (const k of ['needInvoice', 'needContract', 'excluded']) { const v = yn(r.get(k)); if (v === undefined) { rule.invalid = true; bad('RULE_BAD', `cột ${RULE_COLS[k][0]} "${r.get(k)}" phải là Có / Không / trống`); } flags[k] = v === true; }
    const money = (k) => { const raw = r.get(k); if (!raw) return null; const p = parseAmount(raw); if (p.error || p.value === null || p.value === undefined || p.value < ZERO) { rule.invalid = true; bad('RULE_BAD', `${RULE_COLS[k][0]} "${raw}" không đọc được`); return null; } return p.value; };
    const threshold = money('cashThreshold'); const cap = money('cap');
    const base = fold(r.get('thresholdBase'));
    let thresholdBase = null;
    if (threshold !== null) {
      if (/tong thanh toan|gom thue|ca thue/.test(base)) thresholdBase = 'total';
      else if (/chua thue|truoc thue/.test(base)) thresholdBase = 'net';
      else { rule.invalid = true; bad('RULE_BAD', 'có ngưỡng tiền mặt nhưng cột Ngưỡng tính trên chưa ghi "tổng thanh toán" hoặc "chưa thuế" (skill không tự chọn)'); }
    }
    Object.assign(rule, flags, { threshold, thresholdBase, cap });
  }
  return { rules, problems };
}

/**
 * expensesText: CSV of the period's expenses. rulesText: dieu-kien.csv.
 * opts: { from: 'dd/mm/yyyy', to: 'dd/mm/yyyy' } — optional period filter on Ngày.
 */
export function checkExpenses(expensesText, rulesText, opts = {}) {
  if (!expensesText) throw err('NO_DATA', 'Cần file chi phí của kỳ');
  if (!rulesText) throw err('NO_RULES', 'Cần dieu-kien.csv: điều kiện do kế toán trưởng / chuyên gia khai, có Nguồn và Người xác nhận. Skill không có điều kiện dựng sẵn.');
  const { rules, problems } = readRules(rulesText);
  const t = read(expensesText, LINE_COLS, 'chi phí');
  for (const k of ['group', 'net']) if (!t.col[k]) throw err('MISSING_COLUMN', `File chi phí: thiếu cột ${LINE_COLS[k][0]} (thấy: ${t.header.join(', ')})`);
  const pd = (s, name) => { if (!s) return null; const d = parseDate(s); if (!d) throw err('USAGE', `${name} "${s}" không phải ngày dd/mm/yyyy`); return d.day; };
  const from = pd(opts.from, 'Từ ngày'); const to = pd(opts.to, 'Đến ngày');
  if (from !== null && to !== null && from > to) throw err('USAGE', 'Từ ngày sau Đến ngày');

  const issues = []; const lines = []; let outOfPeriod = 0; let outAmount = ZERO;
  for (const r of t.rows) {
    const net = parseAmount(r.get('net')); const vat = parseAmount(r.get('vat'));
    if (net.error || net.value === null || net.value === undefined) { issues.push({ code: 'BAD_AMOUNT', level: 'error', line: r.line, message: `Dòng ${r.line}: số tiền "${r.get('net')}" không đọc được — bỏ qua dòng` }); continue; }
    if (vat.error) { issues.push({ code: 'BAD_AMOUNT', level: 'error', line: r.line, message: `Dòng ${r.line}: thuế GTGT "${r.get('vat')}" không đọc được — bỏ qua dòng` }); continue; }
    const d = parseDate(r.get('date'));
    if (r.get('date') && !d) issues.push({ code: 'BAD_DATE', level: 'warning', line: r.line, message: `Dòng ${r.line}: ngày "${r.get('date')}" không đọc được` });
    if ((from !== null || to !== null) && (!d || (from !== null && d.day < from) || (to !== null && d.day > to))) { outOfPeriod++; outAmount = add(outAmount, net.value); continue; }
    const invoice = r.get('number') ? `${r.get('seller') || '?'}|${r.get('series')}|${r.get('number')}` : null;
    lines.push({ line: r.line, date: d?.iso ?? null, voucher: r.get('voucher'), desc: r.get('desc'), group: r.get('group'), net: net.value, vat: vat.value ?? ZERO, total: add(net.value, vat.value ?? ZERO),
      invoice, invoiceLabel: r.get('number') ? `${r.get('series')}/${r.get('number')}` : '', method: r.get('method'), payDoc: r.get('payDoc'), contract: r.get('contract') });
  }
  // invoice totals for the cash threshold: all lines carrying the same invoice (seller + series + number)
  const invTotals = new Map();
  for (const l of lines) if (l.invoice) { const x = invTotals.get(l.invoice) ?? { net: ZERO, total: ZERO, lines: 0 }; invTotals.set(l.invoice, { net: add(x.net, l.net), total: add(x.total, l.total), lines: x.lines + 1 }); }

  const findings = [];
  for (const l of lines) {
    const rule = rules.get(fold(l.group));
    l.checks = [];
    if (!l.group) { l.status = 'chua-xet-duoc'; l.reason = 'Dòng chưa ghi nhóm chi phí'; continue; }
    if (!rule) { l.status = 'chua-xet-duoc'; l.reason = `Nhóm "${l.group}" chưa có trong dieu-kien.csv`; continue; }
    if (rule.invalid) { l.status = 'chua-xet-duoc'; l.reason = `Quy tắc nhóm "${l.group}" chưa được áp dụng (xem lỗi quy tắc)`; continue; }
    l.source = rule.source;
    if (rule.excluded) { l.status = 'ban-khai-khong-duoc-tru'; l.reason = `Theo dieu-kien.csv (nguồn: ${rule.source})`; continue; }
    const miss = [];
    if (rule.needInvoice) { const ok = Boolean(l.invoice); l.checks.push({ id: 'D1', ok }); if (!ok) miss.push(['D1', 'không có số hóa đơn']); }
    if (rule.needContract) { const ok = Boolean(l.contract); l.checks.push({ id: 'D2', ok }); if (!ok) miss.push(['D2', 'không có số hợp đồng']); }
    if (rule.threshold !== null) {
      const it = l.invoice ? invTotals.get(l.invoice) : null;
      const amt = it ? it[rule.thresholdBase] : l[rule.thresholdBase];
      if (amt >= rule.threshold) {
        const cash = isCash(l.method); const unknown = !l.method;
        const ok = !cash && !unknown && Boolean(l.payDoc);
        l.checks.push({ id: 'D3', ok });
        if (!ok) miss.push(['D3', `${it && it.lines > 1 ? `hóa đơn ${l.invoiceLabel} gộp ${it.lines} dòng ` : ''}${rule.thresholdBase === 'total' ? 'tổng thanh toán' : 'tiền chưa thuế'} ${fmt(amt)} từ ngưỡng ${fmt(rule.threshold)}, ${cash ? 'trả tiền mặt' : unknown ? 'chưa ghi hình thức thanh toán' : 'chưa có chứng từ thanh toán'}`]);
      } else l.checks.push({ id: 'D3', ok: true, na: true });
    }
    l.status = miss.length ? 'thieu-ho-so' : 'du-ho-so';
    l.reason = miss.map((m) => m[1]).join('; ');
    for (const [id, msg] of miss) findings.push({ check: id, level: 'warning', group: l.group, voucher: l.voucher, line: l.line, date: l.date, amount: l.net, message: `${l.voucher || `dòng ${l.line}`} ${l.desc}: ${msg}`, action: CHECKS.find((c) => c.id === id).action, source: rule.source });
  }
  // caps per group over the period
  const groups = new Map();
  for (const l of lines) { const k = fold(l.group) || '(trống)'; const g = groups.get(k) ?? { group: l.group || '(trống)', lines: 0, net: ZERO, byStatus: {} }; g.lines++; g.net = add(g.net, l.net); g.byStatus[l.status] = add(g.byStatus[l.status] ?? ZERO, l.net); groups.set(k, g); }
  for (const g of groups.values()) {
    const rule = rules.get(fold(g.group));
    if (rule && !rule.invalid && !rule.excluded && rule.cap !== null && g.net > rule.cap) {
      g.over = sub(g.net, rule.cap);
      findings.push({ check: 'D4', level: 'warning', group: g.group, voucher: '', line: null, date: null, amount: g.over, message: `Nhóm ${g.group}: tổng ${fmt(g.net)} vượt mức tối đa đã khai ${fmt(rule.cap)} — vượt ${fmt(g.over)}`, action: CHECKS[3].action, source: rule.source });
    }
  }
  for (const l of lines.filter((x) => x.status === 'chua-xet-duoc')) findings.push({ check: 'D0', level: 'info', group: l.group, voucher: l.voucher, line: l.line, date: l.date, amount: l.net, message: `${l.voucher || `dòng ${l.line}`} ${l.desc}: ${l.reason}`, action: 'Kế toán trưởng / chuyên gia khai quy tắc cho nhóm (có Nguồn, Người xác nhận) rồi chạy lại', source: '' });

  const sumBy = (st) => lines.filter((l) => l.status === st).reduce((a, l) => add(a, l.net), ZERO);
  const total = lines.reduce((a, l) => add(a, l.net), ZERO);
  const byStatus = Object.fromEntries(Object.keys(STATUS).map((s) => [s, { lines: lines.filter((l) => l.status === s).length, amount: str(sumBy(s)) }]));
  const lvOrder = { error: 0, warning: 1, info: 2 };
  findings.sort((a, b) => lvOrder[a.level] - lvOrder[b.level] || a.check.localeCompare(b.check) || (a.line ?? 0) - (b.line ?? 0));
  return {
    schema: SCHEMA,
    period: { from: opts.from || null, to: opts.to || null },
    summary: { lines: lines.length, amount: str(total), out_of_period_lines: outOfPeriod, out_of_period_amount: str(outAmount), by_status: byStatus,
      rules_applied: [...rules.values()].filter((r) => !r.invalid).length, rules_rejected: [...rules.values()].filter((r) => r.invalid).length, over_cap: str([...groups.values()].reduce((a, g) => add(a, g.over ?? ZERO), ZERO)) },
    invariants: { statuses_sum_to_total: Object.keys(STATUS).reduce((a, s) => add(a, sumBy(s)), ZERO) === total, every_line_has_status: lines.every((l) => STATUS[l.status]) },
    rules: [...rules.values()].map((r) => ({ group: r.group, applied: !r.invalid, needInvoice: r.needInvoice ?? null, needContract: r.needContract ?? null, threshold: r.threshold == null ? null : str(r.threshold), thresholdBase: r.thresholdBase ?? null, cap: r.cap == null ? null : str(r.cap), excluded: r.excluded ?? null, source: r.source, confirmedBy: r.confirmedBy, confirmedAt: r.confirmedAt })),
    rule_problems: problems,
    groups: [...groups.values()].map((g) => ({ group: g.group, lines: g.lines, amount: str(g.net), over_cap: g.over ? str(g.over) : null, by_status: Object.fromEntries(Object.entries(g.byStatus).map(([k, v]) => [k, str(v)])) })),
    lines: lines.map((l) => ({ line: l.line, date: l.date, voucher: l.voucher, desc: l.desc, group: l.group, net: str(l.net), vat: str(l.vat), total: str(l.total), invoice: l.invoiceLabel, method: l.method, payDoc: l.payDoc, contract: l.contract, status: l.status, status_vi: STATUS[l.status], reason: l.reason, source: l.source ?? '', checks: l.checks })),
    findings: findings.map((f) => ({ ...f, amount: f.amount === null ? null : str(f.amount) })),
    issues,
    disclaimer: 'Đây là danh sách kiểm hồ sơ theo điều kiện bạn / chuyên gia khai trong dieu-kien.csv, không phải kết luận chi phí được trừ hay không được trừ.',
  };
}
