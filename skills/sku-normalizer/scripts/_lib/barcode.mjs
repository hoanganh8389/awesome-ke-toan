// GS1 barcode (GTIN) check digit. Canonical copy: lib/barcode.mjs.

/** GTIN-8/12/13/14 check digit (GS1 mod 10). Returns null when valid, else a message. */
export function checkBarcode(raw) {
  const s = String(raw ?? '').replace(/\s/g, '');
  if (!s) return null;
  if (!/^\d+$/.test(s) || ![8, 12, 13, 14].includes(s.length)) return `Mã vạch "${raw}" không phải dạng GTIN 8/12/13/14 chữ số`;
  const d = [...s].map(Number); const check = d.pop();
  let sum = 0; d.reverse().forEach((v, i) => { sum += v * (i % 2 === 0 ? 3 : 1); });
  return (10 - (sum % 10)) % 10 === check ? null : `Mã vạch ${s} sai số kiểm tra (chữ số cuối) — có thể gõ sai`;
}
