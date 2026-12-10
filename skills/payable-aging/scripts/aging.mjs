// payable-aging core: AP ledger (sổ chi tiết công nợ TK 331) or open-invoice list → aging by supplier, plus the
// not-yet-due part split by days until due (for cash planning). Read-only: never pays, never posts.
// The engine is lib/aging.mjs (shared with receivable-aging #054); this file fixes the payable side and reads the
// optional per-supplier payment terms table.
import { ageLedger, SIDES, BUCKETS, UNKNOWN, UPCOMING, bucketOf, upcomingOf } from './_lib/aging.mjs';
import { parseCsv, toRecords, pickColumn, fold } from './_lib/csv.mjs';

export const SCHEMA = SIDES.payable.schema;
export const ALIASES = SIDES.payable.aliases;
export { BUCKETS, UNKNOWN, UPCOMING, bucketOf, upcomingOf };

export const TERMS_ALIASES = {
  code: SIDES.payable.aliases.supplier_code,
  name: SIDES.payable.aliases.supplier_name,
  days: ['Số ngày', 'Số ngày nợ', 'Hạn nợ (ngày)', 'Hạn nợ', 'Điều khoản (ngày)', 'Số ngày thanh toán', 'Payment terms (days)', 'Terms'],
};

/** Per-supplier terms table → { [code | folded name]: days }. Throws BAD_TERMS_FILE on a bad row. */
export function parseTerms(text) {
  const { header, records } = toRecords(parseCsv(String(text).replace(/^﻿/, '')));
  const col = Object.fromEntries(Object.entries(TERMS_ALIASES).map(([k, a]) => [k, pickColumn(header, a)]));
  if ((!col.code && !col.name) || !col.days) throw Object.assign(new Error(`Bảng điều khoản: cần cột Mã NCC hoặc Tên nhà cung cấp, và cột Số ngày (thấy: ${header.join(', ')})`), { code: 'BAD_TERMS_FILE' });
  const out = {};
  for (const r of records) {
    const code = col.code ? String(r[col.code] ?? '').trim() : '';
    const name = col.name ? String(r[col.name] ?? '').trim() : '';
    const raw = String(r[col.days] ?? '').trim();
    if (!code && !name) continue;
    const n = /^\d+$/.test(raw) ? Number(raw) : NaN;
    if (Number.isNaN(n) || n > 3650) throw Object.assign(new Error(`Bảng điều khoản dòng ${r._line}: số ngày "${raw}" không hợp lệ (số nguyên 0–3650)`), { code: 'BAD_TERMS_FILE' });
    const key = code || fold(name);
    if (key in out) throw Object.assign(new Error(`Bảng điều khoản dòng ${r._line}: ${code || name} có hai dòng`), { code: 'BAD_TERMS_FILE' });
    out[key] = n;
  }
  return out;
}

/**
 * text: CSV (UTF-8) of the AP ledger or open-invoice list.
 * opts: { asOf: 'YYYY-MM-DD' (bắt buộc), termsDays: number|null, termsByParty: {…}|null, controlBalance: string|null }
 */
export const age = (text, opts = {}) => ageLedger(text, opts, SIDES.payable);
