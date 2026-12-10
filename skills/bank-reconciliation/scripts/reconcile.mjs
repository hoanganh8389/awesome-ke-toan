// bank-reconciliation core: bank statement vs cash-at-bank book (TK 112) → matches, ambiguities, exceptions.
// Read-only. Never creates entries, never picks between equal candidates, never pays.
import { parseCsv, toRecords, pickColumn, fold } from './_lib/csv.mjs';
import { parseAmount, add, sub, abs, str, cmp, ZERO, dec } from './_lib/decimal.mjs';

// Sign conventions differ: on a bank statement "Ghi nợ" = money OUT of the account;
// in the company's own TK 112 book "Nợ / PS Nợ" = money IN. Aliases are therefore per side.
export const ALIASES = {
  bank: {
    date: ['Ngày giao dịch', 'Ngày GD', 'Ngày hiệu lực', 'Ngày', 'Transaction date', 'Date', 'Posting date'],
    description: ['Nội dung', 'Nội dung giao dịch', 'Diễn giải', 'Mô tả', 'Description', 'Remark', 'Details'],
    reference: ['Số tham chiếu', 'Mã giao dịch', 'Mã GD', 'Số bút toán', 'Reference', 'Ref', 'Transaction ID'],
    out: ['Ghi nợ', 'Số tiền ghi nợ', 'Phát sinh nợ', 'Debit', 'Tiền ra', 'Rút ra', 'Withdrawal'],
    in: ['Ghi có', 'Số tiền ghi có', 'Phát sinh có', 'Credit', 'Tiền vào', 'Gửi vào', 'Deposit'],
    signed: ['Số tiền', 'Amount'],
    balance: ['Số dư', 'Số dư cuối', 'Balance', 'Running balance'],
  },
  book: {
    date: ['Ngày chứng từ', 'Ngày CT', 'Ngày hạch toán', 'Ngày ghi sổ', 'Ngày', 'Date'],
    description: ['Diễn giải', 'Nội dung', 'Mô tả', 'Description'],
    reference: ['Số chứng từ', 'Số CT', 'Chứng từ', 'Voucher', 'Voucher no'],
    in: ['Thu', 'Số tiền thu', 'PS Nợ', 'Phát sinh Nợ', 'Nợ', 'Tiền vào', 'Receipt'],
    out: ['Chi', 'Số tiền chi', 'PS Có', 'Phát sinh Có', 'Có', 'Tiền ra', 'Payment'],
    signed: ['Số tiền', 'Amount'],
    balance: ['Số dư', 'Tồn', 'Balance'],
  },
};

const FEE = /\b(phi|fee|sms|charge|phi quan ly|phi chuyen)\b/;
const INTEREST = /\b(lai|interest|tra lai)\b/;

/** dd/mm/yyyy, dd-mm-yyyy, yyyy-mm-dd (Vietnamese files are day-first). Returns day number or null. */
export function parseDate(raw) {
  const s = String(raw ?? '').trim();
  let y, m, d;
  let mt = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (mt) [, y, m, d] = mt;
  else if ((mt = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/))) [, d, m, y] = mt;
  else return null;
  const t = Date.UTC(Number(y), Number(m) - 1, Number(d));
  const dt = new Date(t);
  if (dt.getUTCDate() !== Number(d) || dt.getUTCMonth() !== Number(m) - 1) return null;
  return { day: Math.round(t / 86400000), iso: dt.toISOString().slice(0, 10) };
}

/** Normalise one side. mapping (optional) overrides header detection: {date, description, reference, in, out, signed, balance}. */
export function normalize(text, side, mapping = {}) {
  const { header, records } = toRecords(parseCsv(text));
  const a = ALIASES[side];
  const col = {};
  for (const k of Object.keys(a)) col[k] = mapping[k] ?? pickColumn(header, a[k]);
  const problems = [];
  const assumptions = [`${side}: cột ngày="${col.date}", nội dung="${col.description}", tham chiếu="${col.reference}", ` +
    (col.in || col.out ? `tiền vào="${col.in}", tiền ra="${col.out}"` : `số tiền có dấu="${col.signed}"`) + (col.balance ? `, số dư="${col.balance}"` : '')];
  if (!col.date) problems.push({ code: 'COLUMN_NOT_FOUND', severity: 'error', side, message: `Không tìm thấy cột ngày (${side}); khai báo mapping` });
  if (!col.in && !col.out && !col.signed) problems.push({ code: 'COLUMN_NOT_FOUND', severity: 'error', side, message: `Không tìm thấy cột số tiền (${side}); khai báo mapping` });
  const tx = [];
  if (problems.length) return { tx, problems, assumptions, hasBalance: false };
  for (const r of records) {
    const id = `${side}-L${r._line}`;
    const d = parseDate(r[col.date]);
    if (!d) { problems.push({ code: 'BAD_DATE', severity: 'error', side, id, message: `Dòng ${r._line}: ngày "${r[col.date]}" không đọc được` }); continue; }
    let amount = null;
    for (const [k, sgn] of [['in', 1n], ['out', -1n], ['signed', 1n]]) {
      if (!col[k] || amount !== null && k === 'signed') continue;
      const p = parseAmount(r[col[k]]);
      if (p.error) { problems.push({ code: 'BAD_AMOUNT', severity: 'error', side, id, message: `Dòng ${r._line}: ${p.error}` }); amount = undefined; break; }
      if (p.assumption) assumptions.push(`Dòng ${r._line} (${side}): ${p.assumption}`);
      if (p.value !== null && p.value !== ZERO) {
        if (amount !== null) { problems.push({ code: 'BOTH_IN_AND_OUT', severity: 'error', side, id, message: `Dòng ${r._line}: có cả tiền vào và tiền ra` }); amount = undefined; break; }
        amount = p.value * sgn;
      }
    }
    if (amount === undefined) continue;
    if (amount === null) { problems.push({ code: 'ZERO_AMOUNT', severity: 'info', side, id, message: `Dòng ${r._line}: không có số tiền — bỏ qua` }); continue; }
    const bal = col.balance ? parseAmount(r[col.balance]) : { value: null };
    tx.push({ id, side, line: r._line, date: d.iso, day: d.day, amount, description: r[col.description] ?? '', reference: r[col.reference] ?? '', balance: bal.value });
  }
  return { tx, problems, assumptions, hasBalance: tx.some((t) => t.balance !== null) };
}

/** Running-balance check on the statement: balance[i] = balance[i-1] + amount[i]. */
export function checkBalances(tx, { opening, closing } = {}) {
  const issues = [];
  const withBal = tx.filter((t) => t.balance !== null);
  let derivedOpening = opening ?? (withBal.length && tx[0].balance !== null ? sub(tx[0].balance, tx[0].amount) : null);
  if (derivedOpening === null || derivedOpening === undefined) return { opening: null, closing: closing ?? null, issues, method: 'Không có số dư đầu kỳ — bỏ qua kiểm tra số dư' };
  // Track the computed balance and, after a mismatch, the printed one too: if the next row agrees with the
  // computed path it was a one-cell typo; if it agrees with the printed path the gap is real (reported once).
  let run = derivedOpening;
  let alt = null;
  for (const t of tx) {
    run = add(run, t.amount);
    if (alt !== null) alt = add(alt, t.amount);
    if (t.balance === null) continue;
    if (cmp(run, t.balance) === 0) { alt = null; continue; }
    if (alt !== null && cmp(alt, t.balance) === 0) { run = alt; alt = null; continue; }
    issues.push({ code: 'BALANCE_ROW_MISMATCH', severity: 'error', side: t.side, id: t.id, message: `${t.id}: số dư theo tính toán ${str(run)} khác số dư trên sao kê ${str(t.balance)}` });
    alt = t.balance;
  }
  const sumIn = add(...tx.filter((t) => t.amount > 0n).map((t) => t.amount));
  const sumOut = add(...tx.filter((t) => t.amount < 0n).map((t) => -t.amount));
  const computedClosing = add(derivedOpening, sumIn, -sumOut);
  if (closing !== undefined && closing !== null && cmp(computedClosing, closing) !== 0) {
    issues.push({ code: 'CLOSING_MISMATCH', severity: 'error', message: `Đầu kỳ ${str(derivedOpening)} + vào ${str(sumIn)} − ra ${str(sumOut)} = ${str(computedClosing)} khác cuối kỳ khai báo ${str(closing)}` });
  }
  return { opening: derivedOpening, closing: closing ?? computedClosing, sum_in: sumIn, sum_out: sumOut, issues, method: 'Đầu kỳ + tiền vào − tiền ra = cuối kỳ; kiểm tra số dư từng dòng' };
}

const words = (s) => new Set(fold(s).split(' ').filter((w) => w.length >= 3));
function refHit(a, b) {
  // reference of one side appears in the description/reference of the other (accent-insensitive, whole token)
  const ta = words(`${b.description} ${b.reference}`);
  const ra = fold(a.reference).replace(/ /g, '');
  return ra.length >= 3 && [...ta].some((w) => w.replace(/ /g, '') === ra);
}

function subsets(items, target, maxSize) {
  const found = [];
  const rec = (start, chosen, sum) => {
    if (found.length > 1) return;
    if (chosen.length >= 2 && sum === target) { found.push([...chosen]); return; }
    if (chosen.length === maxSize) return;
    for (let i = start; i < items.length; i++) {
      const next = sum + items[i].amount;
      if (target > 0n ? next > target : next < target) continue;
      chosen.push(items[i]); rec(i + 1, chosen, next); chosen.pop();
    }
  };
  rec(0, [], 0n);
  return found;
}

/**
 * Match bank vs book. Passes, most certain first:
 *  1 reference: same signed amount, date within window, a reference of one side found in the other → high
 *  2 amount+date: same signed amount within window and the pair is unique both ways → medium
 *    (several equal candidates → ambiguous group; the script never chooses)
 *  3 split 1:n / n:1: items with no equal-amount candidate; one unique subset (2..maxSplit items) sums exactly → low, review
 */
export function match(bank, book, { windowDays = 3, maxSplit = 4, maxSplitCandidates = 12 } = {}) {
  const used = new Set();
  const matches = [];
  const ambiguous = [];
  const within = (a, b) => Math.abs(a.day - b.day) <= windowDays;
  const free = (t) => !used.has(t.id);
  const take = (type, confidence, rule, bs, ks) => {
    [...bs, ...ks].forEach((t) => used.add(t.id));
    matches.push({ match_id: `M${String(matches.length + 1).padStart(3, '0')}`, type, confidence, rule, bank_ids: bs.map((t) => t.id), book_ids: ks.map((t) => t.id), amount: str(add(...bs.map((t) => t.amount))), max_date_gap_days: Math.max(...bs.flatMap((b) => ks.map((k) => Math.abs(b.day - k.day)))) });
  };

  // Pass 1
  for (const b of bank) {
    if (!free(b)) continue;
    const c = book.filter((k) => free(k) && k.amount === b.amount && within(b, k) && (refHit(k, b) || refHit(b, k)));
    if (c.length === 1) take('1:1', 'high', 'reference+amount+date', [b], c);
  }
  // Pass 2
  const groups = new Map();
  for (const b of bank) {
    if (!free(b)) continue;
    const c = book.filter((k) => free(k) && k.amount === b.amount && within(b, k));
    if (!c.length) continue;
    const back = bank.filter((x) => free(x) && x.amount === b.amount && c.some((k) => within(x, k)));
    if (c.length === 1 && back.length === 1) take('1:1', 'medium', 'amount+date', [b], c);
    else {
      const key = `${b.amount}`;
      const g = groups.get(key) ?? { bank: new Set(), book: new Set() };
      back.forEach((x) => g.bank.add(x.id)); c.forEach((k) => g.book.add(k.id));
      groups.set(key, g);
    }
  }
  const byId = new Map([...bank, ...book].map((t) => [t.id, t]));
  for (const [amt, g] of groups) {
    const ids = [...g.bank, ...g.book];
    if (ids.some((id) => used.has(id))) continue;
    ids.forEach((id) => used.add(id));
    ambiguous.push({ group_id: `A${String(ambiguous.length + 1).padStart(3, '0')}`, amount: str(BigInt(amt)), bank_ids: [...g.bank], book_ids: [...g.book], reason: `${g.bank.size} giao dịch ngân hàng và ${g.book.size} chứng từ cùng số tiền trong cửa sổ ${windowDays} ngày — cần người chọn cặp (dựa vào chứng từ gốc)` });
  }
  // Pass 3: only items that never had an equal-amount candidate
  const hadEqual = (t, others) => others.some((o) => o.amount === t.amount && within(t, o));
  for (const [ones, many, label] of [[bank, book, 'bank1:bookN'], [book, bank, 'bookN:bank1']]) {
    for (const one of ones) {
      if (!free(one) || hadEqual(one, many)) continue;
      const pool = many.filter((m) => free(m) && within(one, m) && Math.sign(Number(m.amount > 0n) - 0.5) === Math.sign(Number(one.amount > 0n) - 0.5) && !hadEqual(m, ones)).slice(0, maxSplitCandidates);
      const found = subsets(pool, one.amount, maxSplit);
      if (found.length === 1) {
        if (label === 'bank1:bookN') take(`1:${found[0].length}`, 'low', 'split-sum+date (cần duyệt)', [one], found[0]);
        else take(`${found[0].length}:1`, 'low', 'split-sum+date (cần duyệt)', found[0], [one]);
      } else if (found.length > 1) {
        const ids = [one.id, ...new Set(found.flat().map((t) => t.id))];
        ambiguous.push({ group_id: `A${String(ambiguous.length + 1).padStart(3, '0')}`, amount: str(one.amount), bank_ids: ids.filter((i) => i.startsWith('bank')), book_ids: ids.filter((i) => i.startsWith('book')), reason: 'Có nhiều tổ hợp cộng đúng số tiền — cần người chọn' });
        ids.forEach((id) => used.add(id));
      }
    }
  }

  const exceptions = [];
  for (const t of [...bank, ...book]) {
    if (used.has(t.id)) continue;
    const f = fold(t.description);
    let category = t.side === 'bank' ? 'bank_not_in_book' : 'book_not_in_bank';
    let suggestion = t.side === 'bank' ? 'Tìm chứng từ tương ứng hoặc lập chứng từ (cần duyệt)' : 'Kiểm tra giao dịch đang chuyển / chưa được ngân hàng ghi nhận';
    if (t.side === 'bank' && t.amount < 0n && FEE.test(f)) { category = 'bank_fee_not_booked'; suggestion = 'Phí ngân hàng chưa hạch toán — đề xuất lập chứng từ phí (cần duyệt)'; }
    else if (t.side === 'bank' && t.amount > 0n && INTEREST.test(f)) { category = 'interest_not_booked'; suggestion = 'Lãi tiền gửi chưa hạch toán — đề xuất lập chứng từ (cần duyệt)'; }
    const other = t.side === 'bank' ? book : bank;
    const near = other.filter((o) => !used.has(o.id) && o.amount === t.amount && !within(t, o));
    if (near.length) suggestion += `; cùng số tiền với ${near.map((o) => `${o.id} (${o.date})`).join(', ')} nhưng lệch quá ${windowDays} ngày`;
    exceptions.push({ side: t.side, id: t.id, date: t.date, amount: str(t.amount), description: t.description, reference: t.reference, category, suggestion });
  }
  return { matches, ambiguous, exceptions, byId };
}

/** Full run. opts: { windowDays, bankOpening, bankClosing, bookOpening, bookClosing, mapping: {bank:{}, book:{}} } */
export function reconcile(bankText, bookText, opts = {}) {
  const toV = (x) => (x === undefined || x === null || x === '' ? undefined : dec(String(x)));
  const B = normalize(bankText, 'bank', opts.mapping?.bank);
  const K = normalize(bookText, 'book', opts.mapping?.book);
  const issues = [...B.problems, ...K.problems];
  const bankBal = checkBalances(B.tx, { opening: toV(opts.bankOpening), closing: toV(opts.bankClosing) });
  const bookBal = checkBalances(K.tx, { opening: toV(opts.bookOpening), closing: toV(opts.bookClosing) });
  issues.push(...bankBal.issues, ...bookBal.issues);
  const m = match(B.tx, K.tx, { windowDays: opts.windowDays ?? 3 });

  // Every transaction ends in exactly one bucket.
  const counted = new Map();
  for (const x of m.matches) [...x.bank_ids, ...x.book_ids].forEach((id) => counted.set(id, (counted.get(id) ?? 0) + 1));
  for (const x of m.ambiguous) [...x.bank_ids, ...x.book_ids].forEach((id) => counted.set(id, (counted.get(id) ?? 0) + 1));
  for (const x of m.exceptions) counted.set(x.id, (counted.get(x.id) ?? 0) + 1);
  const all = [...B.tx, ...K.tx];
  const bucketOk = all.every((t) => counted.get(t.id) === 1) && counted.size === all.length;
  if (!bucketOk) issues.push({ code: 'INTERNAL_BUCKET_ERROR', severity: 'error', message: 'Một giao dịch bị đếm 0 hoặc nhiều hơn 1 lần — dừng, báo lỗi skill' });

  // Reconciliation statement (only when both closing balances are known)
  let statement = null;
  if (bankBal.closing !== null && bookBal.closing !== null && bankBal.opening !== null && bookBal.opening !== null) {
    const amt = (ids) => add(...ids.map((id) => m.byId.get(id).amount));
    const bankOnly = add(...m.exceptions.filter((e) => e.side === 'bank').map((e) => dec(e.amount)), ...m.ambiguous.map((g) => amt(g.bank_ids)));
    const bookOnly = add(...m.exceptions.filter((e) => e.side === 'book').map((e) => dec(e.amount)), ...m.ambiguous.map((g) => amt(g.book_ids)));
    const diff = sub(bankBal.closing, bookBal.closing);
    const openingDiff = sub(bankBal.opening, bookBal.opening);
    const unexplained = sub(sub(diff, openingDiff), sub(bankOnly, bookOnly));
    statement = {
      bank_closing: str(bankBal.closing), book_closing: str(bookBal.closing), difference: str(diff),
      opening_difference: str(openingDiff),
      items_on_bank_not_in_book: str(bankOnly), items_in_book_not_on_bank: str(bookOnly),
      unexplained: str(unexplained),
      formula: 'Chênh lệch cuối kỳ = chênh lệch đầu kỳ + (khoản chỉ có trên sao kê) − (khoản chỉ có trên sổ); nhóm chưa xác định cặp được tính ở cả hai phía',
    };
    if (unexplained !== ZERO) issues.push({ code: 'UNEXPLAINED_DIFFERENCE', severity: 'error', message: `Còn chênh lệch chưa giải thích ${str(unexplained)}` });
  }

  const bucket = (side) => ({
    total: (side === 'bank' ? B : K).tx.length,
    matched: m.matches.reduce((n, x) => n + x[`${side}_ids`].length, 0),
    ambiguous: m.ambiguous.reduce((n, x) => n + x[`${side}_ids`].length, 0),
    unmatched: m.exceptions.filter((e) => e.side === side).length,
  });
  return {
    schema: 'awesome-ke-toan/bank-reconciliation-result@1',
    skill: 'bank-reconciliation',
    summary: {
      bank: bucket('bank'), book: bucket('book'),
      matches_by_confidence: Object.fromEntries(['high', 'medium', 'low'].map((c) => [c, m.matches.filter((x) => x.confidence === c).length])),
      window_days: opts.windowDays ?? 3,
      every_transaction_counted_once: bucketOk,
      period: { from: [...B.tx, ...K.tx].map((t) => t.date).sort()[0] ?? null, to: [...B.tx, ...K.tx].map((t) => t.date).sort().pop() ?? null },
      currency: 'VND (theo file đầu vào)',
    },
    balances: {
      bank: { opening: bankBal.opening === null ? null : str(bankBal.opening), closing: bankBal.closing === null ? null : str(bankBal.closing), method: bankBal.method },
      book: { opening: bookBal.opening === null ? null : str(bookBal.opening), closing: bookBal.closing === null ? null : str(bookBal.closing), method: bookBal.method },
    },
    reconciliation_statement: statement,
    matches: m.matches,
    ambiguous: m.ambiguous,
    exceptions: m.exceptions,
    issues,
    assumptions: [...B.assumptions, ...K.assumptions],
    approval_status: 'not-required: read-only; mọi đề xuất bút toán cần người duyệt',
  };
}
