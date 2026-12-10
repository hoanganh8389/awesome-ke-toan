// receivable-aging core: AR ledger (sổ chi tiết công nợ TK 131) or open-invoice list → aging by customer.
// Read-only. Never writes off, never posts a provision, never contacts a customer.
// The engine is lib/aging.mjs (shared with payable-aging #055); this file fixes the receivable side.
import { ageLedger, SIDES, BUCKETS, UNKNOWN, bucketOf } from './_lib/aging.mjs';

export const SCHEMA = SIDES.receivable.schema;
export const ALIASES = SIDES.receivable.aliases;
export { BUCKETS, UNKNOWN, bucketOf };

/**
 * text: CSV (UTF-8) of the ledger or open-invoice list.
 * opts: { asOf: 'YYYY-MM-DD' (bắt buộc), termsDays: number|null, controlBalance: string|null }
 */
export const age = (text, opts = {}) => ageLedger(text, opts, SIDES.receivable);
