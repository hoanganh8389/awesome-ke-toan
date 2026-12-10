// month-end-close core: a close-status board (bảng trạng thái khóa sổ) built from the month's trial balance
// (bảng cân đối số phát sinh), the results other awesome-ke-toan skills already produced, and the confirmations
// people give for the manual steps. Read-only: never posts closing entries, never locks a period.
import { parseCsv, toRecords, pickColumn, fold } from './_lib/csv.mjs';
import { parseAmount, add, sub, str, abs, ZERO, dec } from './_lib/decimal.mjs';
import { parseDate } from './_lib/vndate.mjs';

export const SCHEMA = 'awesome-ke-toan/month-end-close-result@1';
export const STATUS = {
  dat: 'Đạt', 'chua-dat': 'Chưa đạt — vướng mắc', 'can-xem': 'Cần xem', 'chua-co-du-lieu': 'Chưa có dữ liệu',
  'can-xac-nhan': 'Cần người xác nhận', 'da-xac-nhan': 'Đã xác nhận', 'khong-ap-dung': 'Không áp dụng',
};
const TB_ALIASES = {
  account: ['Số hiệu TK', 'Số hiệu tài khoản', 'Tài khoản', 'Mã TK', 'TK'],
  name: ['Tên tài khoản', 'Tên TK'],
  open_dr: ['Dư Nợ đầu kỳ', 'Số dư Nợ đầu kỳ', 'Nợ đầu kỳ', 'Đầu kỳ Nợ'],
  open_cr: ['Dư Có đầu kỳ', 'Số dư Có đầu kỳ', 'Có đầu kỳ', 'Đầu kỳ Có'],
  dr: ['PS Nợ', 'Phát sinh Nợ', 'Số phát sinh Nợ', 'Phát sinh trong kỳ Nợ'],
  cr: ['PS Có', 'Phát sinh Có', 'Số phát sinh Có', 'Phát sinh trong kỳ Có'],
  close_dr: ['Dư Nợ cuối kỳ', 'Số dư Nợ cuối kỳ', 'Nợ cuối kỳ', 'Cuối kỳ Nợ'],
  close_cr: ['Dư Có cuối kỳ', 'Số dư Có cuối kỳ', 'Có cuối kỳ', 'Cuối kỳ Có'],
};
// Balance-side rules common to the Vietnamese charts of accounts (TT 200, TT 133, TT 99): prefix → side that must stay empty.
export const SIDE_RULES = [
  { prefix: '111', forbid: 'co', item: 'K04', label: 'Tiền mặt dư Có (âm quỹ)' },
  { prefix: '112', forbid: 'co', item: 'K04', label: 'Tiền gửi ngân hàng dư Có' },
  ...['151', '152', '153', '154', '155', '156', '157'].map((p) => ({ prefix: p, forbid: 'co', item: 'K05', label: `Hàng tồn kho TK ${p} dư Có` })),
  { prefix: '211', forbid: 'co', item: 'K05', label: 'TSCĐ hữu hình dư Có' },
  { prefix: '213', forbid: 'co', item: 'K05', label: 'TSCĐ vô hình dư Có' },
  { prefix: '214', forbid: 'no', item: 'K05', label: 'Hao mòn TSCĐ dư Nợ' },
  { prefix: '133', forbid: 'co', item: 'K05', label: 'Thuế GTGT được khấu trừ dư Có' },
];
export const MANUAL = [
  { id: 'M01', title: 'Đối soát tiền sàn TMĐT / COD đã xong; công nợ theo sàn / hãng vận chuyển đã về đúng số' },
  { id: 'M02', title: 'Hóa đơn bán ra đã xuất đủ cho doanh thu trong kỳ (gồm hóa đơn khởi tạo từ máy tính tiền)' },
  { id: 'M03', title: 'Khấu hao TSCĐ của kỳ đã trích' },
  { id: 'M04', title: 'Chi phí trả trước đã phân bổ' },
  { id: 'M05', title: 'Lương, bảo hiểm của kỳ đã hạch toán' },
  { id: 'M06', title: 'Bút toán điều chỉnh / chênh lệch đối soát đã được người có thẩm quyền duyệt trước khi ghi sổ' },
];
const OPTIONAL_AUTO = ['K08', 'K09', 'K10', 'K11', 'K12'];
const RANK = { 'chua-dat': 0, 'can-xem': 1, 'chua-co-du-lieu': 2, 'can-xac-nhan': 3, dat: 4, 'da-xac-nhan': 4, 'khong-ap-dung': 4 };
const worst = (a, b) => (RANK[a] <= RANK[b] ? a : b);
const err = (code, message) => Object.assign(new Error(message), { code });
const dmy = (iso) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '');

function readTB(text, label, issues, notes, { closingOnly = false } = {}) {
  const { header, records } = toRecords(parseCsv(String(text).replace(/^﻿/, '')));
  const col = Object.fromEntries(Object.entries(TB_ALIASES).map(([k, a]) => [k, pickColumn(header, a)]));
  const need = closingOnly ? ['account', 'close_dr', 'close_cr'] : ['account', 'open_dr', 'open_cr', 'dr', 'cr', 'close_dr', 'close_cr'];
  const miss = need.filter((k) => !col[k]);
  if (miss.length) throw err('COLUMN_NOT_FOUND', `${label}: thiếu cột ${miss.join(', ')} — cần Số hiệu TK, Dư Nợ / Dư Có đầu kỳ, PS Nợ, PS Có, Dư Nợ / Dư Có cuối kỳ (một dòng tiêu đề). Thấy: ${header.join(', ')}`);
  const rows = [];
  for (const r of records) {
    const acc = String(r[col.account] ?? '').trim();
    if (!/^\d{3,}$/.test(acc)) continue; // skip "Tổng cộng", blank and heading rows
    const o = { account: acc, name: col.name ? r[col.name] : '', line: r._line };
    let bad = false;
    for (const k of need.slice(1)) {
      const raw = r[col[k]];
      if (!String(raw ?? '').trim()) { o[k] = ZERO; continue; }
      const p = parseAmount(raw);
      if (p.assumption) notes.add(p.assumption);
      if (p.error || p.value === null) { issues.push({ code: 'BAD_NUMBER', severity: 'error', message: `${label} dòng ${r._line} (TK ${acc}): không đọc được số "${raw}" — bỏ dòng` }); bad = true; break; }
      o[k] = p.value;
    }
    if (bad) continue;
    if (rows.some((x) => x.account === acc)) { issues.push({ code: 'DUPLICATE_ACCOUNT', severity: 'error', message: `${label}: TK ${acc} xuất hiện hai lần — dùng dòng đầu` }); continue; }
    rows.push(o);
  }
  if (!rows.length) throw err('NO_DATA', `${label}: không có dòng tài khoản nào đọc được`);
  for (const r of rows) r.leaf = !rows.some((x) => x !== r && x.account.length > r.account.length && x.account.startsWith(r.account));
  return rows;
}
const net = (r, side) => sub(r[`${side}_dr`], r[`${side}_cr`]);
const leavesUnder = (rows, prefix) => rows.filter((r) => r.leaf && r.account.startsWith(prefix));

function readResults(results, issues) {
  const by = {};
  for (const x of results ?? []) {
    let j = x.json;
    if (typeof j === 'string') { try { j = JSON.parse(j); } catch { issues.push({ code: 'RESULT_UNREADABLE', severity: 'error', message: `${x.name}: không đọc được JSON` }); continue; } }
    const kind = String(j?.schema ?? '').match(/^awesome-ke-toan\/([a-z-]+)-result@1$/)?.[1];
    if (!['bank-reconciliation', 'inventory-reconciliation', 'cost-of-goods-check', 'receivable-aging', 'duplicate-invoice-check'].includes(kind)) { issues.push({ code: 'RESULT_UNKNOWN', severity: 'warning', message: `${x.name}: không phải kết quả skill dùng được cho khóa sổ (schema "${j?.schema ?? 'không có'}") — bỏ qua` }); continue; }
    (by[kind] ??= []).push({ name: x.name, r: j });
  }
  return by;
}

/**
 * tbText: trial balance CSV of the month. opts: { priorTbText, results: [{ name, json }], confirmationsText, period: 'mm/yyyy' }
 */
export function closeBoard(tbText, opts = {}) {
  const issues = []; const notes = new Set();
  const tb = readTB(tbText, 'Bảng cân đối số phát sinh', issues, notes);
  const leaves = tb.filter((r) => r.leaf);
  let period = null;
  if (opts.period) {
    const m = String(opts.period).match(/^(\d{1,2})\/(\d{4})$/);
    if (!m || Number(m[1]) < 1 || Number(m[1]) > 12) throw err('USAGE', `Kỳ "${opts.period}" không hợp lệ — dạng mm/yyyy`);
    const y = Number(m[2]); const mo = Number(m[1]);
    const last = new Date(Date.UTC(y, mo, 0)).getUTCDate();
    period = { label: `${String(mo).padStart(2, '0')}/${y}`, from: `${y}-${String(mo).padStart(2, '0')}-01`, to: `${y}-${String(mo).padStart(2, '0')}-${String(last).padStart(2, '0')}` };
  }
  const items = [];
  const add_ = (id, title, status, evidence, findings = []) => items.push({ id, title, status, evidence, findings });

  // K01 balanced
  const tot = (f) => add(...leaves.map((r) => r[f]));
  const pairs = [['Số dư đầu kỳ', 'open_dr', 'open_cr'], ['Số phát sinh', 'dr', 'cr'], ['Số dư cuối kỳ', 'close_dr', 'close_cr']];
  const unbalanced = pairs.filter(([, a, b]) => tot(a) !== tot(b));
  add_('K01', 'Bảng cân đối số phát sinh cân (tổng Nợ = tổng Có ở đầu kỳ, phát sinh, cuối kỳ)', unbalanced.length ? 'chua-dat' : 'dat',
    pairs.map(([l, a, b]) => `${l}: Nợ ${str(tot(a))} / Có ${str(tot(b))}`).join('; '),
    unbalanced.map(([l, a, b]) => `${l} lệch ${str(sub(tot(a), tot(b)))}`));

  // K02 roll-forward per account
  const roll = tb.filter((r) => add(net(r, 'open'), sub(r.dr, r.cr)) !== net(r, 'close'));
  add_('K02', 'Số dư từng tài khoản: đầu kỳ + PS Nợ − PS Có = cuối kỳ', roll.length ? 'chua-dat' : 'dat', `${tb.length} tài khoản`,
    roll.map((r) => `TK ${r.account}: tính ra ${str(add(net(r, 'open'), sub(r.dr, r.cr)))}, bảng ghi ${str(net(r, 'close'))} (Nợ − Có)`));

  // K03 opening = prior closing
  if (opts.priorTbText) {
    const prior = readTB(opts.priorTbText, 'Bảng cân đối kỳ trước', issues, notes, { closingOnly: true });
    // compare at synthetic (3-digit) level summed from the most detailed rows, plus detail codes present as leaves in both
    const lt = tb.filter((r) => r.leaf); const lp = prior.filter((r) => r.leaf);
    const accs = [...new Set([...lt, ...lp].map((r) => r.account.slice(0, 3)).concat(lt.filter((r) => r.account.length > 3 && lp.some((x) => x.account === r.account)).map((r) => r.account)))].sort();
    const diffs = [];
    for (const a of accs) {
      const now = add(...lt.filter((r) => r.account.startsWith(a)).map((r) => net(r, 'open')));
      const before = add(...lp.filter((r) => r.account.startsWith(a)).map((r) => net(r, 'close')));
      if (now !== before) diffs.push(`TK ${a}: đầu kỳ này ${str(now)}, cuối kỳ trước ${str(before)} (lệch ${str(sub(now, before))})`);
    }
    add_('K03', 'Số dư đầu kỳ bằng số dư cuối kỳ trước', diffs.length ? 'chua-dat' : 'dat', `${accs.length} tài khoản so với kỳ trước`, diffs);
  } else add_('K03', 'Số dư đầu kỳ bằng số dư cuối kỳ trước', 'chua-co-du-lieu', 'Chưa có bảng cân đối kỳ trước (--ky-truoc)');

  // K04 / K05 balance sides
  for (const [id, title] of [['K04', 'Tiền mặt, tiền gửi không dư Có (không âm quỹ)'], ['K05', 'Hàng tồn kho, TSCĐ, thuế GTGT được khấu trừ không dư Có; hao mòn không dư Nợ']]) {
    const f = [];
    for (const rule of SIDE_RULES.filter((x) => x.item === id)) for (const r of leavesUnder(tb, rule.prefix)) if (r[`close_${rule.forbid === 'co' ? 'cr' : 'dr'}`] !== 0n) f.push(`TK ${r.account} ${r.name}: ${rule.label} ${str(r[`close_${rule.forbid === 'co' ? 'cr' : 'dr'}`])}`);
    add_(id, title, f.length ? 'chua-dat' : 'dat', f.length ? `${f.length} tài khoản dư sai bên` : 'Không có tài khoản dư sai bên', f);
  }

  // K06 class 5–9 closed
  const open59 = leaves.filter((r) => /^[5-9]/.test(r.account) && (r.close_dr !== 0n || r.close_cr !== 0n));
  add_('K06', 'Doanh thu, chi phí, xác định kết quả (loại 5–9) đã kết chuyển hết, không còn số dư', open59.length ? 'chua-dat' : 'dat',
    open59.length ? 'Còn số dư cuối kỳ ở tài khoản loại 5–9' : 'Loại 5–9 không còn số dư', open59.map((r) => `TK ${r.account} ${r.name}: còn ${r.close_dr !== 0n ? `Nợ ${str(r.close_dr)}` : `Có ${str(r.close_cr)}`}`));

  // K07 VAT offset
  const vatIn = add(...leavesUnder(tb, '133').map((r) => net(r, 'close')));
  const vatOut = sub(ZERO, add(...leavesUnder(tb, '3331').map((r) => net(r, 'close'))));
  const canOffset = vatIn > 0n && vatOut > 0n ? (vatIn < vatOut ? vatIn : vatOut) : ZERO;
  add_('K07', 'Thuế GTGT đầu vào đã khấu trừ với đầu ra của kỳ', canOffset > 0n ? 'can-xem' : 'dat',
    `TK 133 dư Nợ ${str(vatIn > 0n ? vatIn : ZERO)}; TK 3331 dư Có ${str(vatOut > 0n ? vatOut : ZERO)}`,
    canOffset > 0n ? [`Cả 133 và 3331 còn số dư — có thể chưa khấu trừ ${str(canOffset)}; kiểm tra trước khi lập tờ khai`] : []);

  // K08–K12 from other skills' results
  const R = readResults(opts.results, issues);
  const inPeriod = (iso) => !period || !iso || (iso >= period.from && iso <= period.to);
  const tbClose = (prefix) => add(...leavesUnder(tb, prefix).map((r) => net(r, 'close')));

  { // K08 bank
    const xs = R['bank-reconciliation'];
    if (!xs) add_('K08', 'Đối chiếu tiền gửi ngân hàng (bank-reconciliation)', 'chua-co-du-lieu', 'Chưa có kết quả đối chiếu ngân hàng');
    else {
      let st = 'dat'; const f = []; let bookSum = ZERO; let allBalances = true;
      for (const { name, r } of xs) {
        const s = r.reconciliation_statement;
        if (!s) { st = worst(st, 'can-xem'); allBalances = false; f.push(`${name}: chưa lập được bảng đối chiếu (thiếu số dư đầu / cuối)`); continue; }
        if (dec(s.unexplained) !== 0n) { st = worst(st, 'chua-dat'); f.push(`${name}: còn chênh lệch chưa giải thích ${s.unexplained}`); }
        if (r.exceptions?.length) f.push(`${name}: ${r.exceptions.length} khoản chỉ có ở một phía (đã giải thích; cần theo dõi / ghi sổ khoản ngân hàng đã ghi mà sổ chưa có)`);
        const p = r.summary?.period;
        if (period && p && (!inPeriod(p.from) || !inPeriod(p.to))) { st = worst(st, 'can-xem'); f.push(`${name}: kỳ đối chiếu ${dmy(p.from)}–${dmy(p.to)} không nằm trong kỳ ${period.label}`); }
        bookSum = add(bookSum, dec(s.book_closing));
      }
      if (allBalances && bookSum !== tbClose('112')) { st = worst(st, 'can-xem'); f.push(`Số dư sổ trong đối chiếu ${str(bookSum)} ≠ TK 112 trên bảng cân đối ${str(tbClose('112'))} — thiếu tài khoản ngân hàng hoặc đối chiếu trên số liệu cũ`); }
      add_('K08', 'Đối chiếu tiền gửi ngân hàng (bank-reconciliation)', st, `${xs.length} bảng đối chiếu; số dư sổ ${str(bookSum)}; TK 112 ${str(tbClose('112'))}`, f);
    }
  }
  { // K09 stock count
    const xs = R['inventory-reconciliation'];
    if (!xs) add_('K09', 'Kiểm kê kho, đối chiếu sổ kho ↔ sổ cái (inventory-reconciliation)', 'chua-co-du-lieu', 'Chưa có kết quả đối chiếu kho');
    else {
      let st = 'dat'; const f = [];
      for (const { name, r } of xs) {
        for (const g of r.stock_book_vs_gl ?? []) {
          if (g.general_ledger === null) { st = worst(st, 'can-xem'); f.push(`${name}: TK ${g.account} chưa có số dư sổ cái khi đối chiếu`); continue; }
          if (!g.matched) { st = worst(st, 'chua-dat'); f.push(`${name}: TK ${g.account} sổ kho ${g.stock_book} lệch sổ cái ${g.general_ledger} (${g.difference})`); }
          const t = tbClose(g.account);
          if (dec(g.general_ledger) !== t) { st = worst(st, 'can-xem'); f.push(`${name}: số dư sổ cái TK ${g.account} dùng khi đối chiếu (${g.general_ledger}) ≠ bảng cân đối (${str(t)})`); }
        }
        if (!r.stock_book_vs_gl) { st = worst(st, 'can-xem'); f.push(`${name}: chưa đối chiếu sổ kho với sổ cái`); }
        const s = r.summary;
        if (s.surplus_value !== '0' || s.shortage_value !== '0') { st = worst(st, 'can-xem'); f.push(`${name}: chênh lệch kiểm kê thừa ${s.surplus_value}, thiếu ${s.shortage_value} (ước tính) — cần biên bản và quyết định xử lý trước khi khóa sổ`); }
        if (r.issues?.some((i) => i.code === 'NEGATIVE_STOCK')) { st = worst(st, 'chua-dat'); f.push(`${name}: sổ kho có mã tồn âm`); }
      }
      add_('K09', 'Kiểm kê kho, đối chiếu sổ kho ↔ sổ cái (inventory-reconciliation)', st, `${xs.length} kết quả`, f);
    }
  }
  { // K10 cost of goods
    const xs = R['cost-of-goods-check'];
    if (!xs) add_('K10', 'Giá xuất kho / giá vốn theo phương pháp đơn vị chọn (cost-of-goods-check)', 'chua-co-du-lieu', 'Chưa có kết quả kiểm tra giá vốn');
    else {
      let st = 'dat'; const f = [];
      for (const { name, r } of xs) {
        const s = r.summary;
        if (s.mismatched_lines) { st = worst(st, 'chua-dat'); f.push(`${name}: ${s.mismatched_lines} phiếu xuất lệch giá tính lại (chênh ${s.cogs_difference})`); }
        if (s.items_not_recomputable) { st = worst(st, 'chua-dat'); f.push(`${name}: ${s.items_not_recomputable} mã không tính lại được (tồn âm / thiếu dữ liệu)`); }
        const resid = (r.issues ?? []).filter((i) => i.code === 'RESIDUAL_VALUE').length;
        if (resid) { st = worst(st, 'can-xem'); f.push(`${name}: ${resid} mã tồn 0 còn giá trị treo`); }
      }
      add_('K10', 'Giá xuất kho / giá vốn theo phương pháp đơn vị chọn (cost-of-goods-check)', st, xs.map(({ r }) => r.method_label).join('; '), f);
    }
  }
  { // K11 receivables
    const xs = R['receivable-aging'];
    if (!xs) add_('K11', 'Công nợ phải thu: tuổi nợ khớp số dư TK 131 (receivable-aging)', 'chua-co-du-lieu', 'Chưa có báo cáo tuổi nợ');
    else {
      let st = 'dat'; const f = []; let sum = ZERO; let all = true;
      for (const { name, r } of xs) {
        if (!r.control) { st = worst(st, 'can-xem'); all = false; f.push(`${name}: báo cáo tuổi nợ chưa đối chiếu số dư 131`); }
        else { if (!r.control.matched) { st = worst(st, 'chua-dat'); f.push(`${name}: tuổi nợ lệch số dư 131 (${r.control.difference})`); } sum = add(sum, dec(r.control.ledger_131)); }
        if (r.summary && r.summary.complete === false) { st = worst(st, 'chua-dat'); f.push(`${name}: báo cáo tuổi nợ chưa đầy đủ (dòng bị loại)`); }
        if (period && r.as_of && r.as_of !== period.to) { st = worst(st, 'can-xem'); f.push(`${name}: ngày tính tuổi nợ ${dmy(r.as_of)} không phải ngày cuối kỳ ${dmy(period.to)}`); }
      }
      if (all && sum !== tbClose('131')) { st = worst(st, 'can-xem'); f.push(`Số dư 131 trong báo cáo tuổi nợ ${str(sum)} ≠ bảng cân đối ${str(tbClose('131'))} (Nợ − Có)`); }
      add_('K11', 'Công nợ phải thu: tuổi nợ khớp số dư TK 131 (receivable-aging)', st, `TK 131 trên bảng cân đối ${str(tbClose('131'))}`, f);
    }
  }
  { // K12 invoices
    const xs = R['duplicate-invoice-check'];
    if (!xs) add_('K12', 'Hóa đơn mua vào: không trùng, không thiếu so với cổng thuế (duplicate-invoice-check)', 'chua-co-du-lieu', 'Chưa có kết quả kiểm tra hóa đơn');
    else {
      let st = 'dat'; const f = [];
      for (const { name, r } of xs) {
        const s = r.summary ?? {};
        if (s.errors) { st = worst(st, 'chua-dat'); f.push(`${name}: ${s.errors} lỗi (trùng, lệch tiền, hủy mà vẫn ghi sổ, hoặc thiếu một phía)`); }
        if (s.suspected) { st = worst(st, 'can-xem'); f.push(`${name}: ${s.suspected} trường hợp nghi trùng`); }
      }
      add_('K12', 'Hóa đơn mua vào: không trùng, không thiếu so với cổng thuế (duplicate-invoice-check)', st, `${xs.length} kết quả`, f);
    }
  }

  // Confirmations (manual items; "không áp dụng" for optional automatic checks)
  const conf = new Map();
  if (opts.confirmationsText) {
    const { header, records } = toRecords(parseCsv(String(opts.confirmationsText).replace(/^﻿/, '')));
    const c = { id: pickColumn(header, ['Mã mục', 'Mục']), status: pickColumn(header, ['Trạng thái']), who: pickColumn(header, ['Người xác nhận', 'Người duyệt']), date: pickColumn(header, ['Ngày', 'Ngày xác nhận']), note: pickColumn(header, ['Ghi chú']) };
    if (!c.id || !c.status) throw err('COLUMN_NOT_FOUND', 'File xác nhận cần cột Mã mục và Trạng thái (nên có Người xác nhận, Ngày, Ghi chú)');
    for (const r of records) {
      const id = String(r[c.id] ?? '').trim().toUpperCase();
      if (!id) continue;
      const s = fold(r[c.status]);
      const kind = s === 'da xong' || s === 'xong' || s === 'da xac nhan' ? 'xong' : s === 'khong ap dung' ? 'na' : null;
      if (!kind) { issues.push({ code: 'CONFIRMATION_STATUS', severity: 'warning', message: `Xác nhận dòng ${r._line} (${id}): trạng thái "${r[c.status]}" không hiểu — dùng "đã xong" hoặc "không áp dụng"` }); continue; }
      conf.set(id, { kind, who: c.who ? r[c.who]?.trim() : '', date: c.date ? r[c.date]?.trim() : '', note: c.note ? r[c.note]?.trim() : '', line: r._line });
    }
  }
  for (const m of MANUAL) {
    const x = conf.get(m.id);
    if (!x) { add_(m.id, m.title, 'can-xac-nhan', 'Chưa có xác nhận'); continue; }
    if (!x.who) { add_(m.id, m.title, 'can-xem', 'Có xác nhận nhưng thiếu tên người xác nhận', ['Ghi tên người xác nhận để biết ai chịu trách nhiệm']); continue; }
    if (x.date && !parseDate(x.date)) issues.push({ code: 'CONFIRMATION_DATE', severity: 'warning', message: `Xác nhận ${m.id}: ngày "${x.date}" không đọc được` });
    add_(m.id, m.title, x.kind === 'na' ? 'khong-ap-dung' : 'da-xac-nhan', `${x.who}${x.date ? ` · ${x.date}` : ''}${x.note ? ` · ${x.note}` : ''}`);
  }
  for (const [id, x] of conf) {
    const it = items.find((i) => i.id === id);
    if (!it) { issues.push({ code: 'CONFIRMATION_UNKNOWN_ITEM', severity: 'warning', message: `Xác nhận dòng ${x.line}: không có mục "${id}"` }); continue; }
    if (id.startsWith('K')) {
      if (x.kind === 'na' && OPTIONAL_AUTO.includes(id) && it.status === 'chua-co-du-lieu' && x.who) { it.status = 'khong-ap-dung'; it.evidence = `${x.who}${x.note ? ` · ${x.note}` : ''}`; }
      else issues.push({ code: 'CONFIRMATION_IGNORED', severity: 'warning', message: `Xác nhận ${id}: mục kiểm tra tự động không thể xác nhận tay${OPTIONAL_AUTO.includes(id) ? ' (chỉ ghi "không áp dụng" khi chưa có dữ liệu, kèm người xác nhận)' : ''} — bỏ qua` });
    }
  }

  const count = (s) => items.filter((i) => i.status === s).length;
  const blockers = items.filter((i) => i.status === 'chua-dat');
  const pending = items.filter((i) => ['chua-co-du-lieu', 'can-xac-nhan'].includes(i.status));
  const review = items.filter((i) => i.status === 'can-xem');
  const readiness = blockers.length ? 'chua-the-khoa' : pending.length ? 'chua-du-thong-tin' : review.length ? 'can-xem-truoc-khi-khoa' : 'du-dieu-kien';
  const READY_VI = { 'chua-the-khoa': `Chưa thể khóa sổ — ${blockers.length} vướng mắc`, 'chua-du-thong-tin': `Chưa đủ thông tin — ${pending.length} mục chưa có dữ liệu / chưa xác nhận`, 'can-xem-truoc-khi-khoa': `Có thể khóa sổ sau khi xem ${review.length} mục cần xem`, 'du-dieu-kien': 'Đủ điều kiện khóa sổ theo danh mục này' };
  const sev = { error: 0, warning: 1, info: 2 };
  return {
    schema: SCHEMA,
    skill: 'month-end-close',
    period: period?.label ?? null,
    readiness, readiness_label: READY_VI[readiness],
    summary: { items: items.length, ...Object.fromEntries(Object.keys(STATUS).map((s) => [s, count(s)])), accounts: tb.length, leaf_accounts: leaves.length,
      totals: Object.fromEntries(pairs.map(([, a, b]) => [a.replace('_dr', '').replace(/^dr$/, 'movement') || 'movement', { no: str(tot(a)), co: str(tot(b)) }])) },
    items,
    blockers: blockers.map((i) => `${i.id} ${i.title}`),
    sources_used: Object.fromEntries(Object.entries(R).map(([k, v]) => [k, v.map((x) => x.name)])),
    method: [
      'Chỉ dùng tài khoản chi tiết nhất (tài khoản không có tài khoản con trong bảng) khi cộng tổng và áp quy tắc',
      'Quy tắc dư sai bên và "loại 5–9 không còn số dư sau kết chuyển" là nguyên tắc chung của hệ thống tài khoản (TT 200, TT 133, TT 99) — đơn vị có tài khoản đặc thù cần chuyên gia xem',
      'Mục đối chiếu (ngân hàng, kho, giá vốn, công nợ, hóa đơn) đọc từ result.json của các skill tương ứng, không tính lại',
      'Mục thủ công chỉ "đã xác nhận" khi có tên người xác nhận',
    ],
    assumptions: [
      ...(notes.size ? [`Cách đọc số: ${[...notes][0]}${notes.size > 1 ? ` (và ${notes.size - 1} số khác đọc cùng cách)` : ''}`] : []),
      ...(period ? [] : ['Chưa nhập kỳ (--ky mm/yyyy): không kiểm tra kỳ của các kết quả đối chiếu']),
    ],
    approval_status: 'not-required: read-only; không ghi bút toán kết chuyển, không khóa kỳ — khóa sổ trên phần mềm do người có thẩm quyền thực hiện',
    issues: issues.sort((a, b) => sev[a.severity] - sev[b.severity]),
  };
}
