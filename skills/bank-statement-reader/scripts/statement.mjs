// bank-statement-reader core: read bank statement exports (.xlsx or .csv, with the bank's header block and total rows),
// pull out account number, holder, currency, period, opening / closing balance, normalise the transactions, check the
// balances, and merge several files of the same account (overlapping periods de-duplicated, gaps reported).
// Read-only: never edits the statement, never books anything, never guesses an amount.
import { parseCsv, fold } from './_lib/csv.mjs';
import { parseAmount, add, sub, str, vn, cmp, dec, ZERO } from './_lib/decimal.mjs';
import { parseDate } from './_lib/vndate.mjs';
import { readXlsx } from './_lib/xlsx-read.mjs';
import { BANK_ALIASES, FEE, INTEREST, checkBalances } from './_lib/bank-statement.mjs';

export const SCHEMA = 'awesome-ke-toan/bank-statement-reader-result@1';
/** Columns of the normalised statement: the bank side bank-reconciliation (#052) reads, plus provenance. */
export const OUT_COLUMNS = ['Ngày giao dịch', 'Số tham chiếu', 'Nội dung', 'Ghi nợ', 'Ghi có', 'Số dư', 'Gợi ý loại', 'Tệp nguồn', 'Dòng nguồn'];

// Extra header names seen on exports, on top of the shared aliases (which bank-reconciliation also uses).
const COLS = {
  date: [...BANK_ALIASES.date, 'Thời gian giao dịch', 'Ngày giờ giao dịch', 'Thời gian', 'Ngày thực hiện', 'Value date'],
  description: [...BANK_ALIASES.description, 'Nội dung chi tiết', 'Diễn giải giao dịch', 'Transaction details'],
  reference: [...BANK_ALIASES.reference, 'Số giao dịch', 'Số CT', 'Mã tham chiếu', 'Reference number'],
  out: [...BANK_ALIASES.out, 'Số tiền ghi nợ (VND)', 'Rút', 'Debit amount'],
  in: [...BANK_ALIASES.in, 'Số tiền ghi có (VND)', 'Gửi', 'Credit amount'],
  signed: [...BANK_ALIASES.signed, 'Số tiền giao dịch', 'Số tiền (+/-)'],
  balance: [...BANK_ALIASES.balance, 'Số dư sau giao dịch', 'Số dư (VND)'],
};
// Labels of the bank's header / footer block. Value: text after ":" in the same cell, else the next non-empty cell.
const LABELS = {
  account: ['Số tài khoản', 'STK', 'Tài khoản', 'Account number', 'Account no'],
  holder: ['Chủ tài khoản', 'Tên chủ tài khoản', 'Tên tài khoản', 'Account name', 'Account holder'],
  currency: ['Loại tiền', 'Loại tiền tệ', 'Tiền tệ', 'Currency'],
  opening: ['Số dư đầu kỳ', 'Số dư đầu', 'Opening balance', 'Beginning balance'],
  closing: ['Số dư cuối kỳ', 'Số dư cuối', 'Closing balance', 'Ending balance'],
};
const LABEL_LIST = Object.values(LABELS).flat().map(fold);
const TOTAL = /^(tong cong|tong|cong|total)\b/;
const err = (code, message) => Object.assign(new Error(message), { code });
const T = (s) => String(s ?? '').trim();

/** File → grid of { v: text, t: 'n'|'d'|'s' } rows (xlsx: first visible sheet that has a statement header). */
export function readGrids(name, buf) {
  if (/\.xlsx$/i.test(name)) {
    const wb = readXlsx(buf);
    return wb.sheets.filter((s) => !s.hidden).map((s) => ({ sheet: s.name, rows: s.rows.map((r) => r.map((c) => (c ? { v: T(c.v), t: c.t === 'n' || c.t === 'd' ? c.t : 's' } : { v: '', t: 's' }))) }));
  }
  if (/\.(csv|txt)$/i.test(name)) return [{ sheet: null, rows: parseCsv(buf.toString('utf8').replace(/^﻿/, '')).map((r) => r.map((v) => ({ v: T(v), t: 's' }))) }];
  throw err('UNSUPPORTED', `${name}: chỉ đọc .xlsx hoặc .csv (file .xls / .pdf: mở bằng Excel hoặc phần mềm ngân hàng, lưu lại .xlsx / .csv)`);
}

const pick = (header, aliases) => { const f = header.map(fold); for (const a of aliases) { const i = f.indexOf(fold(a)); if (i >= 0) return i; } return -1; };

function findHeader(rows) {
  for (let i = 0; i < Math.min(rows.length, 60); i++) {
    const h = rows[i].map((c) => c.v);
    const col = Object.fromEntries(Object.entries(COLS).map(([k, a]) => [k, pick(h, a)]));
    if (col.date >= 0 && (col.in >= 0 || col.out >= 0 || col.signed >= 0)) return { index: i, col, header: h };
  }
  return null;
}

function labelsIn(rows, found, notes) {
  for (const row of rows) {
    const cells = row.map((c) => c.v);
    cells.forEach((cell, i) => {
      const f = fold(cell);
      for (const [k, labels] of Object.entries(LABELS)) {
        if (found[k] !== undefined) continue;
        const hit = labels.map(fold).find((l) => f === l || f.startsWith(`${l} `));
        if (!hit) continue;
        const colon = cell.indexOf(':');
        let v = colon >= 0 ? T(cell.slice(colon + 1)) : '';
        if (!v) v = T(cells.slice(i + 1).find((x) => T(x)) ?? '');
        if (v) { found[k] = v; notes.push(`${LABELS[k][0]} = "${v}"`); }
      }
    });
    if (!found.period) {
      const ds = [...cells.join(' ').matchAll(/(\d{1,2}[/.-]\d{1,2}[/.-]\d{4}|\d{4}-\d{2}-\d{2})/g)].map((m) => parseDate(m[1])).filter(Boolean);
      if (ds.length === 2 && /tu ngay|from|ky sao ke|thoi gian/.test(fold(cells.join(' ')))) found.period = { from: ds[0].iso, to: ds[1].iso };
    }
  }
}

// Foreign-currency statements: "1,250" / "1.250" could be 1250 or 1.25 — refuse rather than guess.
const AMBIGUOUS = /^[+-]?\(?(\d{1,3})[.,](\d{3})\)?$/;
const ambiguous = (v) => { const [, a, b] = AMBIGUOUS.exec(v.replace(/\s/g, '')); return { value: null, error: `"${v}" không rõ là ${a}${b} hay ${a},${b.replace(/0+$/, '') || '0'} — sao kê ngoại tệ cần ghi đủ số lẻ (vd 1,250.00)` }; };
function amountOf(cell, foreign) {
  if (!cell || !cell.v) return { value: null };
  if (cell.t === 'n') { const n = Number(cell.v); return Number.isFinite(n) ? { value: dec(/e/i.test(cell.v) ? n.toFixed(6) : cell.v) } : { value: null, error: `Không đọc được số "${cell.v}"` }; }
  if (foreign && AMBIGUOUS.test(cell.v.replace(/\s/g, ''))) return ambiguous(cell.v);
  return parseAmount(cell.v);
}

/**
 * One file (or sheet) → { account, holder, currency, period, opening, closing, footer, tx, findings }.
 * tx.amount > 0 = money into the account ("Ghi có"), < 0 = out ("Ghi nợ").
 */
export function parseStatement(grid, source) {
  const findings = []; const notes = [];
  const add_ = (level, code, ref, message, action) => findings.push({ level, code, ref, message, action, file: source });
  const h = findHeader(grid.rows);
  if (!h) return { source, ok: false, findings: [{ level: 'error', code: 'HEADER_NOT_FOUND', ref: source, file: source, message: `${source}: không thấy dòng tiêu đề có cột ngày và cột số tiền`, action: 'Mở file kiểm tra; báo tên cột để thêm vào danh sách nhận được' }] };
  const found = {};
  labelsIn(grid.rows.slice(0, h.index), found, notes);
  const currency = found.currency ? found.currency.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 3) || found.currency : null;
  const foreign = !!currency && currency !== 'VND';
  if (!currency) add_('warning', 'CURRENCY_UNKNOWN', source, `${source}: không thấy loại tiền — số tiền đọc theo cách viết VND (dấu chấm phân cách hàng nghìn)`, 'Kiểm loại tiền của tài khoản');
  const account = found.account ? found.account.replace(/[\s.-]/g, '') : null;
  if (!account) add_('warning', 'ACCOUNT_UNKNOWN', source, `${source}: không thấy số tài khoản ở phần đầu sao kê`, 'Ghi số tài khoản vào tên file hoặc phần đầu; các giao dịch được gộp riêng');

  const tx = []; let footer = null; let blanks = 0; let endRow = grid.rows.length;
  const { col } = h; const cell = (r, k) => (col[k] >= 0 ? r[col[k]] : null);
  for (let i = h.index + 1; i < grid.rows.length; i++) {
    const r = grid.rows[i]; const line = i + 1;
    const texts = r.map((c) => c.v);
    if (!texts.some(Boolean)) { if (++blanks >= 2 && tx.length) { endRow = i; break; } continue; }
    blanks = 0;
    const first = fold(texts.find(Boolean));
    if (LABEL_LIST.some((l) => first === l || first.startsWith(`${l} `))) { endRow = i; break; } // "Số dư cuối kỳ" etc. right under the table
    if (TOTAL.test(first)) {
      footer = { line, in: amountOf(cell(r, 'in'), foreign).value, out: amountOf(cell(r, 'out'), foreign).value };
      endRow = i + 1; break;
    }
    const rawDate = cell(r, 'date')?.v ?? '';
    const vals = ['in', 'out', 'signed'].map((k) => [k, amountOf(cell(r, k), foreign)]);
    if (!rawDate && vals.every(([, p]) => p.value === null && !p.error)) {
      const more = T(cell(r, 'description')?.v);
      if (more && tx.length) { tx.at(-1).description += ` ${more}`; continue; } // description wrapped onto the next row
      if (!tx.length) continue;
    }
    const d = parseDate(rawDate);
    if (!d) { add_('error', 'BAD_DATE', `${source}:${line}`, `${source} dòng ${line}: ngày "${rawDate}" không đọc được`, 'Sửa ngày trong file, chạy lại'); continue; }
    let amount = null; let bad = false;
    for (const [k, p] of vals) {
      if (p.error) { add_('error', 'BAD_AMOUNT', `${source}:${line}`, `${source} dòng ${line}: ${p.error}`, 'Sửa số tiền trong file'); bad = true; break; }
      if (p.value === null || p.value === ZERO) continue;
      if (k === 'signed' && amount !== null) continue;
      if (amount !== null) { add_('error', 'BOTH_IN_AND_OUT', `${source}:${line}`, `${source} dòng ${line}: có cả ghi nợ và ghi có`, 'Kiểm dòng này trong file'); bad = true; break; }
      amount = k === 'out' ? -(p.value < 0n ? -p.value : p.value) : k === 'in' ? (p.value < 0n ? -p.value : p.value) : p.value;
    }
    if (bad) continue;
    if (amount === null) { add_('info', 'ZERO_AMOUNT', `${source}:${line}`, `${source} dòng ${line}: không có số tiền — bỏ qua`, ''); continue; }
    const bal = amountOf(cell(r, 'balance'), foreign);
    const description = T(cell(r, 'description')?.v);
    tx.push({ date: d.iso, day: d.day, reference: T(cell(r, 'reference')?.v), description, amount, balance: bal.value ?? null, source, line, id: `${source}:${line}` });
  }
  const tailFound = {};
  labelsIn(grid.rows.slice(endRow), tailFound, notes);
  for (const k of ['opening', 'closing']) if (found[k] === undefined && tailFound[k] !== undefined) found[k] = tailFound[k];
  const money = (k) => { if (found[k] === undefined) return null; const p = amountOf({ v: T(found[k].replace(/[A-Za-z]/g, '')), t: 's' }, foreign); if (p.value === null) add_('warning', 'BAD_LABEL_AMOUNT', source, `${source}: ${LABELS[k][0]} "${found[k]}" không đọc được`, 'Kiểm phần đầu / cuối sao kê'); return p.value; };
  const opening = money('opening'); const closing = money('closing');

  // checks on this file alone
  const bc = checkBalances(tx, { opening: opening ?? undefined, closing: closing ?? undefined });
  // checkBalances writes plain numbers; re-format them (the id prefix holds the file name, so it is kept as is)
  for (const x of bc.issues) add_('error', x.code, x.id ?? source, x.id ? `${x.id}: ${fmtMsg(x.message.slice(x.id.length + 2), currency)}` : `${source}: ${fmtMsg(x.message, currency)}`, x.id ? 'Kiểm dòng này với sao kê gốc (dòng đầu: kiểm cả số dư đầu kỳ)' : 'Kiểm thiếu / thừa giao dịch hoặc số dư khai trên sao kê');
  const sumIn = add(...tx.filter((t) => t.amount > 0n).map((t) => t.amount)); const sumOut = add(...tx.filter((t) => t.amount < 0n).map((t) => -t.amount));
  if (footer) for (const [k, s, label] of [['in', sumIn, 'ghi có'], ['out', sumOut, 'ghi nợ']]) {
    if (footer[k] !== null && cmp(footer[k] < 0n ? -footer[k] : footer[k], s) !== 0) add_('error', 'FOOTER_MISMATCH', `${source}:${footer.line}`, `${source}: dòng tổng ${label} ${vnc(footer[k], currency)} ≠ cộng các giao dịch ${vnc(s, currency)}`, 'Thiếu / thừa dòng giao dịch khi xuất file');
  }
  const period = found.period ?? null;
  if (period) for (const t of tx) if (t.date < period.from || t.date > period.to) add_('warning', 'OUT_OF_PERIOD', t.id, `${t.id}: ngày ${t.date} ngoài kỳ sao kê ${period.from} – ${period.to}`, 'Kiểm ngày giao dịch');
  const refs = new Map();
  for (const t of tx) if (t.reference) { if (refs.has(t.reference)) add_('warning', 'DUP_REF_IN_FILE', t.id, `${source}: số tham chiếu ${t.reference} xuất hiện hai lần (dòng ${refs.get(t.reference)} và ${t.line}) — không tự bỏ`, 'Kiểm với ngân hàng'); else refs.set(t.reference, t.line); }
  return { source, ok: true, sheet: grid.sheet, header_row: h.index + 1, columns: Object.fromEntries(Object.entries(col).filter(([, i]) => i >= 0).map(([k, i]) => [k, h.header[i]])), account, holder: found.holder ?? null, currency, period, opening, closing, footer, tx, sum_in: sumIn, sum_out: sumOut, notes, findings };
}

const places = (a, currency) => Math.max(!currency || currency === 'VND' ? 0 : 2, (str(a).split('.')[1] ?? '').length);
/** Amount for people: Vietnamese grouping; whole đồng for VND, at least 2 decimals otherwise; never rounds a value away. */
export const vnc = (a, currency) => (a === null || a === undefined ? '' : vn(a, places(a, currency)));
const fmtMsg = (m, currency) => m.replace(/-?\d+(\.\d+)?/g, (x) => (x.replace('-', '').length >= 4 || x.includes('.') ? vnc(dec(x), currency) : x));

/** Several parsed files → one statement per account, overlap de-duplicated, gaps reported. */
export function mergeAccounts(parsed, mapping = new Map()) {
  const findings = []; const accounts = new Map();
  for (const p of parsed.filter((x) => x.ok)) {
    const key = p.account ?? `(không rõ — ${p.source})`;
    if (!accounts.has(key)) accounts.set(key, []);
    accounts.get(key).push(p);
  }
  const out = [];
  for (const [account, files] of accounts) {
    const add_ = (level, code, ref, message, action) => findings.push({ level, code, ref, message, action, file: files.map((f) => f.source).join(' + ') });
    const startOf = (f) => f.period?.from ?? f.tx[0]?.date ?? '9999';
    files.sort((a, b) => (startOf(a) < startOf(b) ? -1 : startOf(a) > startOf(b) ? 1 : 0));
    const currencies = [...new Set(files.map((f) => f.currency).filter(Boolean))];
    if (currencies.length > 1) add_('error', 'CURRENCY_CONFLICT', account, `Tài khoản ${account}: các file khai loại tiền khác nhau (${currencies.join(', ')})`, 'Kiểm lại file — không gộp tiền khác loại');
    const currency = currencies[0] ?? null;
    const merged = [...files[0].tx]; let dups = 0;
    // same transaction: reference, else the balance after it (descriptions differ between exports), else the description
    const key = (t) => (t.reference ? `r|${t.date}|${t.reference}|${t.amount}` : t.balance !== null ? `b|${t.date}|${t.amount}|${t.balance}` : `d|${t.date}|${t.amount}|${fold(t.description)}`);
    let closing = files[0].closing ?? (merged.length && merged.at(-1).balance !== null ? merged.at(-1).balance : null);
    for (const f of files.slice(1)) {
      const lastDate = merged.at(-1)?.date ?? '';
      const fStart = f.period?.from ?? f.tx[0]?.date ?? '';
      const seen = new Map(merged.filter((t) => t.date >= fStart).map((t) => [key(t), t]));
      const fresh = [];
      for (const t of f.tx) {
        if (seen.has(key(t))) { dups++; seen.delete(key(t)); continue; }
        if (t.date <= lastDate) add_('error', 'OVERLAP_NEW_ROW', t.id, `${t.id}: giao dịch ${t.date} ${vnc(t.amount, currency)} nằm trong kỳ đã có ở file trước nhưng file trước không có`, 'Hai file cùng kỳ khác nhau — tải lại sao kê kỳ trùng');
        fresh.push(t);
      }
      for (const t of seen.values()) if (t.date <= (f.tx.at(-1)?.date ?? '')) add_('error', 'OVERLAP_MISSING', t.id, `${t.id}: giao dịch ${t.date} ${vnc(t.amount, currency)} có ở file trước nhưng không có ở ${f.source} dù cùng kỳ`, 'Hai file cùng kỳ khác nhau — tải lại sao kê kỳ trùng');
      // f's opening must equal the merged balance just before f starts
      const before = merged.filter((t) => t.date < fStart);
      const openingBefore = before.length ? (before.at(-1).balance ?? null) : (files[0].opening ?? null);
      const fOpening = f.opening ?? (f.tx[0] && f.tx[0].balance !== null ? sub(f.tx[0].balance, f.tx[0].amount) : null);
      if (openingBefore !== null && fOpening !== null && cmp(openingBefore, fOpening) !== 0) add_('error', 'BALANCE_GAP', f.source, `${f.source}: số dư đầu ${vnc(fOpening, currency)} ≠ số dư ${vnc(openingBefore, currency)} trước ngày ${fStart} theo file trước — thiếu giao dịch giữa hai file`, 'Tải sao kê khoảng còn thiếu');
      if (fStart > lastDate && files[0].period && f.period) {
        const prevEnd = files.slice(0, files.indexOf(f)).map((x) => x.period?.to ?? '').sort().at(-1);
        if (prevEnd && parseDate(fStart).day - parseDate(prevEnd).day > 1) add_('info', 'PERIOD_GAP', f.source, `Từ ${prevEnd} tới ${fStart} không có file sao kê (số dư khớp: có thể không có giao dịch)`, 'Kiểm có giao dịch trong khoảng này không');
      }
      merged.push(...fresh);
      closing = f.closing ?? (merged.at(-1)?.balance ?? closing);
    }
    const opening = files[0].opening ?? (merged[0] && merged[0].balance !== null ? sub(merged[0].balance, merged[0].amount) : null);
    const sumIn = add(...merged.filter((t) => t.amount > 0n).map((t) => t.amount)); const sumOut = add(...merged.filter((t) => t.amount < 0n).map((t) => -t.amount));
    for (const t of merged) { const f = fold(t.description); t.hint = t.amount < 0n && FEE.test(f) ? 'phí ngân hàng' : t.amount > 0n && INTEREST.test(f) ? 'lãi tiền gửi' : ''; }
    const ledger = mapping.get(account) ?? null;
    if (mapping.size && !ledger && !account.startsWith('(')) add_('info', 'ACCOUNT_UNMAPPED', account, `Tài khoản ${account} chưa có trong bảng tài khoản kế toán`, 'Thêm dòng vào file --tai-khoan nếu cần');
    out.push({
      account, holder: files.map((f) => f.holder).find(Boolean) ?? null, currency, ledger_account: ledger,
      from: files.map((f) => f.period?.from ?? f.tx[0]?.date).filter(Boolean).sort()[0] ?? null,
      to: files.map((f) => f.period?.to ?? f.tx.at(-1)?.date).filter(Boolean).sort().at(-1) ?? null,
      opening, closing, sum_in: sumIn, sum_out: sumOut, files: files.map((f) => f.source), duplicates_removed: dups, tx: merged,
      balanced: opening !== null && closing !== null ? cmp(add(opening, sumIn, -sumOut), closing) === 0 : null,
    });
  }
  return { accounts: out, findings };
}

/** Normalised rows for one account: the bank side bank-reconciliation reads ("Ghi nợ" = out, "Ghi có" = in). */
export function rowsOf(acc) {
  const c = acc.currency;
  return acc.tx.map((t) => ({ 'Ngày giao dịch': t.date.split('-').reverse().join('/'), 'Số tham chiếu': t.reference, 'Nội dung': t.description, 'Ghi nợ': t.amount < 0n ? vnc(-t.amount, c) : '', 'Ghi có': t.amount > 0n ? vnc(t.amount, c) : '', 'Số dư': vnc(t.balance, c), 'Gợi ý loại': t.hint, 'Tệp nguồn': t.source, 'Dòng nguồn': t.line }));
}

/** inputs: [{ name, buf }]; mappingText: optional CSV "Số tài khoản, Tài khoản kế toán". */
export function readStatements(inputs, { mappingText } = {}) {
  if (!inputs.length) throw err('NO_DATA', 'Không có file sao kê nào (.xlsx / .csv)');
  const parsed = []; const fileFindings = [];
  for (const { name, buf } of inputs) {
    let grids;
    try { grids = readGrids(name, buf); } catch (e) { fileFindings.push({ level: 'error', code: e.code === 'UNSUPPORTED' ? 'UNSUPPORTED' : 'UNREADABLE', ref: name, file: name, message: e.code === 'UNSUPPORTED' ? e.message : `${name}: không đọc được (${e.message})`, action: 'Lưu lại file dạng .xlsx / .csv' }); continue; }
    const hits = grids.map((g) => parseStatement(g, grids.length > 1 ? `${name}#${g.sheet}` : name));
    const good = hits.filter((h) => h.ok);
    parsed.push(...(good.length ? good : [hits[0]]));
  }
  const mapping = new Map();
  if (mappingText) {
    const rows = parseCsv(String(mappingText).replace(/^﻿/, ''));
    const [hd, ...body] = rows; const a = pick(hd ?? [], LABELS.account.concat(['Số TK'])); const l = pick(hd ?? [], ['Tài khoản kế toán', 'TK kế toán', 'Tài khoản', 'Account code']);
    if (a < 0 || l < 0 || a === l) throw err('MISSING_COLUMN', 'File tài khoản cần cột "Số tài khoản" và "Tài khoản kế toán"');
    for (const r of body) if (T(r[a])) mapping.set(T(r[a]).replace(/[\s.-]/g, ''), T(r[l]));
  }
  const m = mergeAccounts(parsed, mapping);
  const findings = [...fileFindings, ...parsed.flatMap((p) => p.findings), ...m.findings];
  const n = (lv) => findings.filter((f) => f.level === lv).length;
  return {
    schema: SCHEMA,
    summary: { files: inputs.length, files_read: parsed.filter((p) => p.ok).length, accounts: m.accounts.length, transactions: m.accounts.reduce((s, a) => s + a.tx.length, 0), duplicates_removed: m.accounts.reduce((s, a) => s + a.duplicates_removed, 0), errors: n('error'), warnings: n('warning'), infos: n('info') },
    files: parsed.map((p) => (p.ok ? { source: p.source, sheet: p.sheet, header_row: p.header_row, columns: p.columns, account: p.account, holder: p.holder, currency: p.currency, period: p.period, opening: p.opening === null ? null : str(p.opening), closing: p.closing === null ? null : str(p.closing), transactions: p.tx.length, footer: p.footer ? { line: p.footer.line, in: p.footer.in === null ? null : str(p.footer.in), out: p.footer.out === null ? null : str(p.footer.out) } : null, read_from_header: p.notes } : { source: p.source, error: 'HEADER_NOT_FOUND' })),
    accounts: m.accounts.map((a) => ({ account: a.account, holder: a.holder, currency: a.currency, ledger_account: a.ledger_account, from: a.from, to: a.to, opening: a.opening === null ? null : str(a.opening), sum_in: str(a.sum_in), sum_out: str(a.sum_out), closing: a.closing === null ? null : str(a.closing), balanced: a.balanced, transactions: a.tx.length, duplicates_removed: a.duplicates_removed, files: a.files })),
    findings,
    note: 'Chỉ đọc và chuẩn hóa. Không sửa sao kê, không ghi sổ; "Gợi ý loại" chỉ là gợi ý theo chữ trong nội dung.',
    _accounts: m.accounts,
  };
}
