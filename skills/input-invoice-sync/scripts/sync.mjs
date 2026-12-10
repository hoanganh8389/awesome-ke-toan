// input-invoice-sync core: merge a new batch of purchase invoices (tax-portal list CSV, or e-invoice XML / ZIP) into
// the company's purchase-invoice register (a CSV the user keeps). Safe to re-run: the same batch changes nothing.
// Never overwrites the user's own columns, never deletes a row, never decides an amount conflict.
import { parseCsv, toRecords, pickColumn, fold, toCsv } from './_lib/csv.mjs';
import { str, dec } from './_lib/decimal.mjs';
import { parseDate } from './_lib/vndate.mjs';
import { readList, readCsvList, normTax, normSeries, normNumber } from './_lib/invoice-list.mjs';

export const SCHEMA = 'awesome-ke-toan/input-invoice-sync-result@1';

/** Register columns, in order. The user may add columns of their own; they are kept as they are. */
export const COLS = ['MST người bán', 'Tên người bán', 'MST người mua', 'Ký hiệu mẫu số', 'Ký hiệu hóa đơn', 'Số hóa đơn', 'Ngày lập', 'Tổng tiền thanh toán', 'Trạng thái', 'HĐ liên quan', 'Số chứng từ', 'Ngày hạch toán', 'Ghi chú', 'Lần đầu thấy', 'Lần cuối thấy', 'Nguồn', 'Lịch sử'];
/** Columns only the user fills: the skill never writes them. */
export const USER_COLS = ['Số chứng từ', 'Ngày hạch toán', 'Ghi chú'];
export const LOG_COLS = ['Ngày đồng bộ', 'File', 'SHA-256', 'Số dòng đọc được', 'Thêm mới', 'Đổi trạng thái', 'Xung đột', 'Bỏ qua'];

export const STATUS = { moi: 'Hóa đơn mới', 'thay-the': 'Hóa đơn thay thế', 'dieu-chinh': 'Hóa đơn điều chỉnh', 'bi-dieu-chinh': 'Đã bị điều chỉnh', 'bi-thay-the': 'Đã bị thay thế', 'da-huy': 'Đã hủy' };
// later in an invoice's life = higher rank; the portal only moves an invoice forward
const RANK = { moi: 0, 'thay-the': 0, 'dieu-chinh': 0, 'bi-dieu-chinh': 1, 'bi-thay-the': 2, 'da-huy': 2 };
const OPEN = new Set(['moi', 'thay-the', 'dieu-chinh']);

/** Status text (tax-portal column, this register, or TCHDon from XML) → code. */
export function classify(raw, kind = null) {
  const f = fold(raw);
  if (/\bbi thay the\b/.test(f)) return 'bi-thay-the';
  if (/\bbi dieu chinh\b/.test(f)) return 'bi-dieu-chinh';
  if (/\b(huy|xoa bo|cancel)/.test(f)) return 'da-huy';
  if (/\bthay the\b/.test(f) || kind === 'thay-the') return 'thay-the';
  if (/\bdieu chinh\b/.test(f) || kind === 'dieu-chinh') return 'dieu-chinh';
  return 'moi';
}

const err = (code, message) => Object.assign(new Error(message), { code });
const keyOf = (r) => [r.seller_tax, r.form, r.series, r.number].join('|');
const label = (r) => `${r.seller_tax || '?'} ${r.form}${r.series}/${r.number}`;
const dmy = (iso) => (iso ? iso.split('-').reverse().join('/') : '');
const tot = (v) => (v === null || v === undefined ? null : str(v));

/** Read the register: parsed rows (for keys) joined with the raw records (to keep every cell). */
function readRegister(text, issues) {
  const clean = String(text).replace(/^﻿/, '');
  const { header, records } = toRecords(parseCsv(clean));
  const bad = [];
  const parsed = readCsvList(clean, 'sổ', bad);
  if (bad.some((i) => i.code === 'COLUMN_NOT_FOUND')) throw err('COLUMN_NOT_FOUND', `Sổ hóa đơn mua vào cần cột MST người bán, Ký hiệu hóa đơn, Số hóa đơn — thấy: ${header.join(', ')}`);
  for (const i of bad) if (i.code !== 'NO_SELLER_TAX_CODE') issues.push({ ...i, message: `Sổ: ${i.message}` });
  // Excel drops leading zeros when the register is opened and saved: "0000000001" → "1". Put them back (MST has 10 digits).
  const padded = parsed.rows.filter((r) => /^\d{1,9}$/.test(r.seller_tax));
  for (const r of padded) r.seller_tax = r.seller_tax.padStart(10, '0');
  if (padded.length) issues.push({ code: 'TAX_CODE_PADDED', severity: 'warning', message: `Sổ: ${padded.length} MST người bán ngắn hơn 10 số (dòng ${padded.slice(0, 5).map((r) => r.line).join(', ')}${padded.length > 5 ? '…' : ''}) — có thể Excel đã bỏ số 0 đầu; đã bù số 0 để so khớp. Mở sổ bằng Data › From Text, cột MST dạng Text` });
  const byLine = new Map(parsed.rows.map((r) => [r.line, r]));
  const recByLine = new Map(records.map((rec) => [rec._line, rec]));
  for (const r of padded) recByLine.get(r.line)[parsed.columns.seller_tax] = r.seller_tax;
  const pick = (aliases) => pickColumn(header, aliases);
  const col = { status: pick(['Trạng thái', 'Trạng thái hóa đơn']), voucher: pick(['Số chứng từ', 'Số CT', 'Chứng từ']) };
  const rows = records.map((rec) => ({ rec, p: byLine.get(rec._line) ?? null }));
  return { header, rows, col };
}

/**
 * register: CSV text of the current register (or null for the first run).
 * batches: [{ name, data: Buffer }] — tax-portal list CSV, XML, ZIP; all of one run are merged first.
 * log: CSV text of the sync log (or null). opts: { ownTax, runDate: 'dd/mm/yyyy', shas: { name: sha256 } }
 */
export function syncInvoices({ register = null, batches, log = null }, opts = {}) {
  if (!batches?.length) throw err('NO_DATA', 'Cần ít nhất một file lô hóa đơn (danh sách tải từ cổng, XML hoặc ZIP)');
  const run = parseDate(opts.runDate ?? '');
  if (!run) throw err('USAGE', `Ngày đồng bộ "${opts.runDate ?? ''}" không đọc được (dd/mm/yyyy)`);
  const today = dmy(run.iso);
  const own = opts.ownTax ? normTax(opts.ownTax) : null;
  const issues = []; const out = { added: [], changed: [], conflicts: [], skipped: [], unchanged: [] };
  if (!own) issues.push({ code: 'OWN_TAX_MISSING', severity: 'warning', message: 'Chưa nhập MST công ty (--mst): không lọc được hóa đơn không phải của công ty' });

  // ---- 1. the batch: read, reject what cannot belong to the register, merge copies of one invoice
  const bIssues = [];
  const { rows: inRows } = readList(batches.map((b) => ({ name: b.name, data: b.data })), bIssues);
  for (const i of bIssues) issues.push(i);
  const perFile = new Map(batches.map((b) => [b.name, { rows: 0, added: 0, changed: 0, conflicts: 0, skipped: 0 }]));
  const fileOf = (r) => (perFile.has(r.file) ? r.file : batches.find((b) => r.file.startsWith(b.name))?.name ?? batches[0].name);
  const skip = (r, code, severity, message) => { out.skipped.push({ code, severity, key: keyOf(r), invoice: label(r), source: r.ref, message }); perFile.get(fileOf(r)).skipped += 1; };
  const groups = new Map();
  for (const r of inRows) {
    perFile.get(fileOf(r)).rows += 1;
    r.code = classify(r.status_raw, r.kind);
    if (!r.seller_tax || !r.series || !r.number) { skip(r, 'KEY_INCOMPLETE', 'error', `${r.ref}: thiếu MST người bán, ký hiệu hoặc số hóa đơn — không nhận vào sổ`); continue; }
    if (own && r.seller_tax === own) { skip(r, 'NOT_INPUT_INVOICE', 'warning', `${label(r)}: người bán là chính công ty — hóa đơn bán ra, không nhận vào sổ mua vào`); continue; }
    if (own && r.buyer_tax && r.buyer_tax !== own) { skip(r, 'NOT_OUR_INVOICE', 'error', `${label(r)}: MST người mua ${r.buyer_tax} khác MST công ty ${own} — không nhận vào sổ`); continue; }
    const k = keyOf(r);
    (groups.get(k) ?? groups.set(k, []).get(k)).push(r);
  }
  const incoming = new Map();
  for (const [k, g] of groups) {
    const totals = new Set(g.filter((r) => r.total !== null).map((r) => str(r.total)));
    if (totals.size > 1) {
      out.conflicts.push({ code: 'BATCH_AMOUNT_CONFLICT', key: k, invoice: label(g[0]), register: null, incoming: [...totals].join(' / '), sources: g.map((r) => r.ref), message: `${label(g[0])}: các file trong lô ghi số tiền khác nhau (${[...totals].join(' / ')}) — chưa nhận, kiểm tra bản gốc` });
      for (const r of g) perFile.get(fileOf(r)).conflicts += 1;
      continue;
    }
    const codes = [...new Set(g.map((r) => r.code))];
    const top = Math.max(...codes.map((c) => RANK[c]));
    const best = codes.filter((c) => RANK[c] === top);
    const specific = best.filter((c) => c !== 'moi');
    if (specific.length > 1) {
      out.conflicts.push({ code: 'BATCH_STATUS_CONFLICT', key: k, invoice: label(g[0]), register: null, incoming: specific.map((c) => STATUS[c]).join(' / '), sources: g.map((r) => r.ref), message: `${label(g[0])}: các file trong lô ghi trạng thái khác nhau (${specific.map((c) => STATUS[c]).join(' / ')}) — chưa nhận` });
      for (const r of g) perFile.get(fileOf(r)).conflicts += 1;
      continue;
    }
    const m = { ...g[0], code: specific[0] ?? best[0], total: g.find((r) => r.total !== null)?.total ?? null, date: g.find((r) => r.date)?.date ?? null,
      seller_name: g.find((r) => r.seller_name)?.seller_name ?? '', buyer_tax: g.find((r) => r.buyer_tax)?.buyer_tax ?? '', related: g.find((r) => r.related)?.related ?? null,
      sources: [...new Set(g.map((r) => fileOf(r)))], refs: g.map((r) => r.ref) };
    if (g.length > 1) {
      const sameFile = g.filter((r) => fileOf(r) === fileOf(g[0])).length > 1;
      if (sameFile) out.skipped.push({ code: 'DUPLICATE_IN_BATCH', severity: 'info', key: k, invoice: label(m), source: m.refs.join(', '), message: `${label(m)} có ${g.length} dòng giống nhau trong lô — nhận một lần` });
    }
    incoming.set(k, m);
  }

  // ---- 2. the register
  const reg = register ? readRegister(register, issues) : { header: [], rows: [], col: {} };
  const header = [...reg.header, ...COLS.filter((c) => !reg.header.some((h) => fold(h) === fold(c)))];
  const H = Object.fromEntries(COLS.map((c) => [c, header.find((h) => fold(h) === fold(c))]));
  const regByKey = new Map();
  for (const row of reg.rows) {
    if (!row.p) continue;
    const k = keyOf(row.p);
    (regByKey.get(k) ?? regByKey.set(k, []).get(k)).push(row);
  }
  for (const [k, rs] of regByKey) if (rs.length > 1) issues.push({ code: 'REGISTER_DUPLICATE', severity: 'error', key: k, message: `Sổ có ${rs.length} dòng cùng hóa đơn ${label(rs[0].p)} (dòng ${rs.map((r) => r.rec._line).join(', ')}) — gộp tay trước; lô không cập nhật hóa đơn này` });
  const statusOf = (row) => classify(row.rec[H['Trạng thái']] ?? '');
  const booked = (row) => Boolean(String(row.rec[H['Số chứng từ']] ?? '').trim());
  const hist = (row, text) => { const h = String(row.rec[H['Lịch sử']] ?? '').trim(); row.rec[H['Lịch sử']] = h ? `${h} | ${text}` : text; };

  // user-owned cells, snapshotted to prove afterwards that the sync never wrote them
  const userCols = [...USER_COLS.map((c) => H[c]), ...reg.header.filter((h) => !COLS.some((c) => fold(c) === fold(h)))];
  const snapshot = JSON.stringify(reg.rows.map((r) => userCols.map((c) => r.rec[c] ?? '')));

  // ---- 3. apply
  const relatedKey = (m) => (m.related ? [m.seller_tax, m.related.form, m.related.series, m.related.number].join('|') : '');
  const newRows = [];
  for (const [k, m] of incoming) {
    const src = m.sources.join('; ');
    const rs = regByKey.get(k);
    if (rs && rs.length > 1) { out.conflicts.push({ code: 'REGISTER_DUPLICATE', key: k, invoice: label(m), register: null, incoming: STATUS[m.code], sources: m.refs, message: `${label(m)}: sổ có nhiều dòng cùng hóa đơn — chưa cập nhật` }); m.sources.forEach((s) => { perFile.get(s).conflicts += 1; }); continue; }
    if (!rs) {
      const rec = Object.fromEntries(header.map((h) => [h, '']));
      Object.assign(rec, { [H['MST người bán']]: m.seller_tax, [H['Tên người bán']]: m.seller_name, [H['MST người mua']]: m.buyer_tax, [H['Ký hiệu mẫu số']]: m.form, [H['Ký hiệu hóa đơn']]: m.series, [H['Số hóa đơn']]: m.number,
        [H['Ngày lập']]: dmy(m.date), [H['Tổng tiền thanh toán']]: tot(m.total) ?? '', [H['Trạng thái']]: STATUS[m.code], [H['HĐ liên quan']]: relatedKey(m), [H['Lần đầu thấy']]: today, [H['Lần cuối thấy']]: today, [H['Nguồn']]: src,
        [H['Lịch sử']]: `${today} thêm (${STATUS[m.code]}) từ ${src}` });
      newRows.push({ rec, m });
      out.added.push({ key: k, invoice: label(m), seller_name: m.seller_name, date: m.date, total: tot(m.total), status: m.code, related: relatedKey(m) || null, sources: m.sources });
      m.sources.forEach((s) => { perFile.get(s).added += 1; });
      continue;
    }
    const row = rs[0]; const p = row.p;
    const was = statusOf(row);
    let touched = false;
    // amount: never overwritten; a missing amount is filled
    if (m.total !== null && p.total !== null && m.total !== p.total) {
      out.conflicts.push({ code: 'AMOUNT_CONFLICT', key: k, invoice: label(m), register: tot(p.total), incoming: tot(m.total), sources: m.refs, voucher: booked(row) ? row.rec[H['Số chứng từ']] : '', message: `${label(m)}: sổ ghi ${tot(p.total)}, lô ghi ${tot(m.total)} — giữ số trong sổ; kiểm tra bản gốc / hóa đơn điều chỉnh` });
      m.sources.forEach((s) => { perFile.get(s).conflicts += 1; });
    } else if (m.total !== null && p.total === null) {
      row.rec[H['Tổng tiền thanh toán']] = tot(m.total); hist(row, `${today} điền số tiền ${tot(m.total)} từ ${src}`); touched = true;
      out.changed.push({ code: 'AMOUNT_FILLED', key: k, invoice: label(m), from: '', to: tot(m.total), booked: booked(row), message: `${label(m)}: sổ chưa có số tiền — điền ${tot(m.total)}` });
    }
    if (m.date && p.date && m.date !== p.date) {
      out.conflicts.push({ code: 'DATE_CONFLICT', key: k, invoice: label(m), register: dmy(p.date), incoming: dmy(m.date), sources: m.refs, message: `${label(m)}: ngày lập trong sổ ${dmy(p.date)}, lô ghi ${dmy(m.date)} — giữ ngày trong sổ` });
      m.sources.forEach((s) => { perFile.get(s).conflicts += 1; });
    }
    if (m.related && !String(row.rec[H['HĐ liên quan']] ?? '').trim()) { row.rec[H['HĐ liên quan']] = relatedKey(m); touched = true; }
    // status: forward only; same stage → only "mới" may be refined to thay thế / điều chỉnh
    const now = m.code;
    if (now !== was) {
      const forward = RANK[now] > RANK[was] || (RANK[now] === RANK[was] && was === 'moi');
      const backward = RANK[now] < RANK[was] || (RANK[now] === RANK[was] && now === 'moi');
      if (forward) {
        row.rec[H['Trạng thái']] = STATUS[now]; hist(row, `${today} ${STATUS[was]} → ${STATUS[now]} (${src})`); touched = true;
        const b = booked(row);
        const severity = b && (now === 'bi-thay-the' || now === 'da-huy') ? 'error' : b && now === 'bi-dieu-chinh' ? 'warning' : 'info';
        const advice = severity === 'error' ? ` — đã hạch toán (${row.rec[H['Số chứng từ']]}): cần điều chỉnh sổ / thuế GTGT đầu vào` : severity === 'warning' ? ` — đã hạch toán (${row.rec[H['Số chứng từ']]}): hạch toán thêm hóa đơn điều chỉnh` : '';
        out.changed.push({ code: 'STATUS_CHANGED', key: k, invoice: label(m), from: was, to: now, booked: b, voucher: b ? row.rec[H['Số chứng từ']] : '', severity, message: `${label(m)}: ${STATUS[was]} → ${STATUS[now]}${advice}` });
        m.sources.forEach((s) => { perFile.get(s).changed += 1; });
      } else if (backward) {
        issues.push({ code: 'STATUS_OLDER_IN_BATCH', severity: 'warning', key: k, message: `${label(m)}: lô ghi "${STATUS[now]}" nhưng sổ đã là "${STATUS[was]}" — có thể là danh sách tải trước; giữ trạng thái trong sổ` });
      } else {
        out.conflicts.push({ code: 'STATUS_CONFLICT', key: k, invoice: label(m), register: STATUS[was], incoming: STATUS[now], sources: m.refs, message: `${label(m)}: sổ ghi "${STATUS[was]}", lô ghi "${STATUS[now]}" — giữ sổ, kiểm tra trên cổng` });
        m.sources.forEach((s) => { perFile.get(s).conflicts += 1; });
      }
    }
    if (String(row.rec[H['Lần cuối thấy']] ?? '') !== today) { row.rec[H['Lần cuối thấy']] = today; }
    if (!touched && !out.changed.some((c) => c.key === k) && !out.conflicts.some((c) => c.key === k)) out.unchanged.push({ key: k, invoice: label(m) });
  }

  // ---- 4. new rows in a fixed order: date, seller, series, number
  newRows.sort((a, b) => (a.m.date ?? '').localeCompare(b.m.date ?? '') || a.m.seller_tax.localeCompare(b.m.seller_tax) || (a.m.form + a.m.series).localeCompare(b.m.form + b.m.series) || a.m.number.localeCompare(b.m.number, 'en', { numeric: true }));
  out.added.sort((a, b) => newRows.findIndex((r) => keyOf(r.m) === a.key) - newRows.findIndex((r) => keyOf(r.m) === b.key));
  const all = [...reg.rows.map((r) => r.rec), ...newRows.map((r) => r.rec)];

  // ---- 5. follow-ups over the whole register after the sync
  const keyIndex = new Map(all.map((rec) => [[normTax(rec[H['MST người bán']]), ...Object.values(normSeries(rec[H['Ký hiệu mẫu số']], rec[H['Ký hiệu hóa đơn']])).slice(0, 2), normNumber(rec[H['Số hóa đơn']])].join('|'), rec]));
  const unbooked = []; const needsFix = []; const related = [];
  for (const rec of all) {
    const code = classify(rec[H['Trạng thái']] ?? '');
    const isBooked = Boolean(String(rec[H['Số chứng từ']] ?? '').trim());
    const d = parseDate(rec[H['Ngày lập']] ?? '');
    const inv = `${rec[H['MST người bán']]} ${rec[H['Ký hiệu mẫu số']]}${rec[H['Ký hiệu hóa đơn']]}/${rec[H['Số hóa đơn']]}`;
    if (OPEN.has(code) && !isBooked) unbooked.push({ invoice: inv, seller_name: rec[H['Tên người bán']], date: d?.iso ?? null, total: String(rec[H['Tổng tiền thanh toán']] ?? ''), status: code, age_days: d ? run.day - d.day : null });
    if (isBooked && (code === 'bi-thay-the' || code === 'da-huy')) needsFix.push({ invoice: inv, seller_name: rec[H['Tên người bán']], status: code, voucher: rec[H['Số chứng từ']], total: String(rec[H['Tổng tiền thanh toán']] ?? '') });
    const rk = String(rec[H['HĐ liên quan']] ?? '').trim();
    if (rk && OPEN.has(code) && code !== 'moi') {
      const orig = keyIndex.get(rk);
      const want = code === 'thay-the' ? 'bi-thay-the' : 'bi-dieu-chinh';
      if (!orig) related.push({ code: 'RELATED_MISSING', invoice: inv, related: rk, message: `${inv} (${STATUS[code]}) liên quan hóa đơn ${rk} chưa có trong sổ` });
      else if (classify(orig[H['Trạng thái']] ?? '') !== want && classify(orig[H['Trạng thái']] ?? '') !== 'da-huy') related.push({ code: 'RELATED_NOT_UPDATED', invoice: inv, related: rk, message: `${inv} (${STATUS[code]}) nhưng hóa đơn gốc ${rk} trong sổ vẫn là "${orig[H['Trạng thái']]}" — tải lại danh sách từ cổng để cập nhật` });
    }
  }
  unbooked.sort((a, b) => (b.age_days ?? -1) - (a.age_days ?? -1) || a.invoice.localeCompare(b.invoice));

  // ---- 6. sync log
  const logRows = log ? toRecords(parseCsv(String(log).replace(/^﻿/, ''))).records : [];
  const seen = new Map(logRows.map((r) => [String(r['SHA-256'] ?? '').trim(), r]));
  for (const b of batches) {
    const sha = opts.shas?.[b.name];
    const prev = sha && seen.get(sha);
    if (prev) issues.push({ code: 'BATCH_ALREADY_SYNCED', severity: 'info', message: `${b.name} đã đồng bộ ngày ${prev['Ngày đồng bộ']} (cùng nội dung) — chạy lại không thêm gì mới trừ khi sổ đã bị sửa` });
  }
  const newLog = [...logRows.map((r) => Object.fromEntries(LOG_COLS.map((c) => [c, r[c] ?? '']))), ...batches.map((b) => { const s = perFile.get(b.name); return { 'Ngày đồng bộ': today, File: b.name, 'SHA-256': opts.shas?.[b.name] ?? '', 'Số dòng đọc được': s.rows, 'Thêm mới': s.added, 'Đổi trạng thái': s.changed, 'Xung đột': s.conflicts, 'Bỏ qua': s.skipped }; })];

  const sev = { error: 0, warning: 1, info: 2 };
  return {
    schema: SCHEMA, skill: 'input-invoice-sync', run_date: run.iso, own_tax: own,
    summary: { register_before: reg.rows.length, register_after: all.length, batch_rows: inRows.length, batch_invoices: incoming.size, added: out.added.length, changed: out.changed.length, conflicts: out.conflicts.length, skipped: out.skipped.length, unchanged: out.unchanged.length, unbooked: unbooked.length, needs_fix: needsFix.length },
    ...out, unbooked, needs_fix: needsFix, related,
    register: { columns: header, rows: all, csv: toCsv(all, header) },
    log: { columns: LOG_COLS, rows: newLog, csv: toCsv(newLog, LOG_COLS) },
    invariants: { rows_only_added: all.length === reg.rows.length + out.added.length, user_columns_untouched: JSON.stringify(reg.rows.map((r) => userCols.map((c) => r.rec[c] ?? ''))) === snapshot },
    assumptions: [
      'Khóa hóa đơn = MST người bán + ký hiệu mẫu số + ký hiệu + số hóa đơn',
      'Trạng thái chỉ đi tiến (mới → bị điều chỉnh → bị thay thế / hủy); lô ghi trạng thái cũ hơn sổ thì giữ sổ',
      'Số tiền, ngày lập khác sổ: giữ sổ và báo xung đột, không tự sửa',
      `Cột của người dùng (${USER_COLS.join(', ')} và các cột tự thêm) không bao giờ bị ghi`,
    ],
    approval_status: 'not-required: chỉ tạo sổ mới trong thư mục kết quả; không ghi đè file của người dùng, không hạch toán',
    issues: issues.sort((a, b) => sev[a.severity] - sev[b.severity]),
  };
}
