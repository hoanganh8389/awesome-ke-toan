// Bank statement basics shared by bank-reconciliation (#052) and bank-statement-reader (#051). Canonical copy: lib/bank-statement.mjs.
import { add, sub, str, cmp } from './decimal.mjs';

// On a bank statement "Ghi nợ" = money OUT of the account, "Ghi có" = money IN (the opposite of the company's own TK 112 book).
export const BANK_ALIASES = {
  date: ['Ngày giao dịch', 'Ngày GD', 'Ngày hiệu lực', 'Ngày', 'Transaction date', 'Date', 'Posting date'],
  description: ['Nội dung', 'Nội dung giao dịch', 'Diễn giải', 'Mô tả', 'Description', 'Remark', 'Details'],
  reference: ['Số tham chiếu', 'Mã giao dịch', 'Mã GD', 'Số bút toán', 'Reference', 'Ref', 'Transaction ID'],
  out: ['Ghi nợ', 'Số tiền ghi nợ', 'Phát sinh nợ', 'Debit', 'Tiền ra', 'Rút ra', 'Withdrawal'],
  in: ['Ghi có', 'Số tiền ghi có', 'Phát sinh có', 'Credit', 'Tiền vào', 'Gửi vào', 'Deposit'],
  signed: ['Số tiền', 'Amount'],
  balance: ['Số dư', 'Số dư cuối', 'Balance', 'Running balance'],
};

export const FEE = /\b(phi|fee|sms|charge|phi quan ly|phi chuyen)\b/;
export const INTEREST = /\b(lai|interest|tra lai)\b/;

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
