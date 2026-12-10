// Exact decimal arithmetic for money and quantities. No float in any authoritative path.
// A value is a BigInt scaled by 10^6 (6 decimal places). VND has no minor unit, but unit
// prices and quantities on Vietnamese e-invoices can carry decimals.
// Canonical copy: lib/decimal.mjs. Copies in skills/*/scripts/_lib are synced by `npm run sync-lib`.

export const SCALE = 6;
const F = 10n ** BigInt(SCALE);

/** Parse a plain decimal string ("-1234.5"). Throws on anything else (no thousands separators here). */
export function dec(input) {
  if (typeof input === 'bigint') return input * F;
  if (typeof input === 'number') {
    if (!Number.isSafeInteger(input)) throw new Error(`Số không an toàn để dùng làm tiền: ${input} (hãy truyền chuỗi)`);
    return BigInt(input) * F;
  }
  const s = String(input ?? '').trim();
  if (!/^[-+]?\d+(\.\d+)?$/.test(s)) throw new Error(`Không phải số thập phân hợp lệ: "${s}"`);
  const neg = s.startsWith('-');
  const body = s.replace(/^[-+]/, '');
  const [intPart, fracRaw = ''] = body.split('.');
  let frac = fracRaw;
  let carry = 0n;
  if (frac.length > SCALE) {
    // round half away from zero at SCALE digits
    const roundDigit = Number(frac[SCALE]);
    frac = frac.slice(0, SCALE);
    if (roundDigit >= 5) carry = 1n;
  }
  const v = BigInt(intPart) * F + BigInt(frac.padEnd(SCALE, '0') || '0') + carry;
  return neg ? -v : v;
}

export function isDecString(s) {
  return /^[-+]?\d+(\.\d+)?$/.test(String(s ?? '').trim());
}

export const ZERO = 0n;
export const add = (...xs) => xs.reduce((a, b) => a + b, 0n);
export const sub = (a, b) => a - b;
export const neg = (a) => -a;
export const abs = (a) => (a < 0n ? -a : a);
export const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
export const sign = (a) => (a < 0n ? -1 : a > 0n ? 1 : 0);

function divRound(n, d) {
  // round half away from zero
  if (d === 0n) throw new Error('Chia cho 0');
  const q = n / d;
  const r = n % d;
  if (r === 0n) return q;
  const twice = 2n * (r < 0n ? -r : r);
  const dd = d < 0n ? -d : d;
  if (twice >= dd) return q + ((n < 0n) !== (d < 0n) ? -1n : 1n);
  return q;
}

export const mul = (a, b) => divRound(a * b, F);
export const div = (a, b) => divRound(a * F, b);

/** Integer floor of a / b for non-negative values (e.g. how many boxes can be built). */
export function floorDiv(a, b) {
  if (b <= 0n) throw new Error('Mẫu số phải dương');
  if (a < 0n) return -1n * ((-a + b - 1n) / b);
  return a / b;
}

/** Round to `places` decimals (0 = whole đồng), half away from zero. */
export function round(a, places = 0) {
  const unit = 10n ** BigInt(SCALE - places);
  return divRound(a, unit) * unit;
}

/** Plain string, trailing zeros trimmed: 1234.5, -7, 0.000001 */
export function str(a, places) {
  const v = places === undefined ? a : round(a, places);
  const negv = v < 0n;
  const x = negv ? -v : v;
  const i = x / F;
  let f = (x % F).toString().padStart(SCALE, '0');
  if (places !== undefined) f = f.slice(0, places);
  else f = f.replace(/0+$/, '');
  return (negv && x !== 0n ? '-' : '') + i.toString() + (f ? '.' + f : '');
}

/** Vietnamese display: 1.234.567,5 */
export function vn(a, places = 0) {
  const s = str(a, places);
  const [i, f] = s.replace('-', '').split('.');
  const grouped = i.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return (s.startsWith('-') ? '-' : '') + grouped + (f ? ',' + f : '');
}

/**
 * Parse an amount as people type it in Vietnamese files: "1.234.567", "1,234,567", "1.234.567,50",
 * "(1.000)" for negatives, "-", "" for empty. Returns { value: BigInt|null, assumption?: string, error?: string }.
 * Rule for a single separator followed by exactly three digits ("1.234" / "1,234"): treated as a
 * thousands separator when `integerCurrency` is true (VND), and the assumption is reported.
 */
export function parseAmount(raw, { integerCurrency = true } = {}) {
  let s = String(raw ?? '').trim().replace(/\s|₫|đ|VND|vnd/g, '');
  if (s === '' || s === '-') return { value: null };
  let negative = false;
  if (/^\(.*\)$/.test(s)) { negative = true; s = s.slice(1, -1); }
  if (s.startsWith('-')) { negative = !negative; s = s.slice(1); }
  if (s.startsWith('+')) s = s.slice(1);
  if (!/^[\d.,]+$/.test(s)) return { value: null, error: `Không đọc được số tiền "${raw}"` };
  const dots = (s.match(/\./g) || []).length;
  const commas = (s.match(/,/g) || []).length;
  let normalized;
  let assumption;
  if (dots && commas) {
    const decSep = s.lastIndexOf('.') > s.lastIndexOf(',') ? '.' : ',';
    const thou = decSep === '.' ? ',' : '.';
    normalized = s.split(thou).join('').replace(decSep, '.');
  } else if (dots + commas === 0) {
    normalized = s;
  } else {
    const sep = dots ? '.' : ',';
    const parts = s.split(sep);
    const groupsOf3 = parts.slice(1).every((p) => p.length === 3);
    if (parts.length > 2) {
      if (!groupsOf3) return { value: null, error: `Dấu phân cách không hợp lệ trong "${raw}"` };
      normalized = parts.join('');
    } else if (groupsOf3 && integerCurrency) {
      normalized = parts.join('');
      assumption = `"${raw}" được hiểu là ${negative ? '-' : ''}${parts.join('')} (dấu "${sep}" là phân cách hàng nghìn)`;
    } else {
      normalized = parts.join('.');
    }
  }
  if (!isDecString(normalized)) return { value: null, error: `Không đọc được số tiền "${raw}"` };
  const v = dec(normalized);
  return { value: negative ? -v : v, assumption };
}
