// Files given by the user (loose, in folders already read, or inside .zip) → e-invoice documents to read.
// Shared by invoice-to-excel and duplicate-invoice-check. Canonical copy: lib/einvoice-files.mjs.
import { unzip } from './unzip.mjs';

const DOC = /\.(xml|json)$/i;
const INVOICE_KEYS = ['invoice', 'seller', 'buyer', 'lines', 'totals'];
const SKIP_JSON = 'File .json không có dạng dữ liệu hóa đơn (thiếu invoice/seller/buyer/lines/totals) — bỏ qua';

/** A .json in the batch is read only if it looks like an AI invoice extraction; anything else (a config, a template) is skipped. */
function notInvoiceJson(name, data) {
  if (!/\.json$/i.test(name)) return false;
  let obj;
  try { obj = JSON.parse(data.toString('utf8').replace(/^\uFEFF/, '')); } catch { return false; } // unreadable JSON → reported by the reader
  const one = (o) => o !== null && typeof o === 'object' && !Array.isArray(o) && INVOICE_KEYS.some((k) => k in o);
  return !(Array.isArray(obj) ? obj.length > 0 && obj.every(one) : one(obj));
}

/** items: [{ name, data: Buffer }] (files the user gave) → { docs: [{ file, data }], skipped: [{ file, code, severity, message }] } */
export function expandInputs(items) {
  const docs = [];
  const skipped = [];
  for (const it of items) {
    if (/\.zip$/i.test(it.name)) {
      let entries;
      try { entries = unzip(it.data); } catch (e) {
        skipped.push({ file: it.name, code: 'ZIP_UNREADABLE', severity: 'error', message: `Không mở được ZIP: ${e.message}` });
        continue;
      }
      for (const e of entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))) {
        const file = `${it.name}!${e.name}`;
        if (e.error) skipped.push({ file, code: 'ZIP_ENTRY_UNREADABLE', severity: 'error', message: e.error });
        else if (/\.zip$/i.test(e.name)) skipped.push({ file, code: 'NESTED_ZIP_SKIPPED', severity: 'warning', message: 'ZIP nằm trong ZIP — giải nén lớp ngoài rồi chạy lại với thư mục' });
        else if (notInvoiceJson(e.name, e.data)) skipped.push({ file, code: 'FILE_SKIPPED', severity: 'info', message: SKIP_JSON });
        else if (DOC.test(e.name)) docs.push({ file, data: e.data });
        else skipped.push({ file, code: 'FILE_SKIPPED', severity: 'info', message: 'Không phải .xml/.json — bỏ qua' });
      }
    } else if (notInvoiceJson(it.name, it.data)) skipped.push({ file: it.name, code: 'FILE_SKIPPED', severity: 'info', message: SKIP_JSON });
    else if (DOC.test(it.name)) docs.push({ file: it.name, data: it.data });
    else skipped.push({ file: it.name, code: 'FILE_SKIPPED', severity: 'info', message: 'Không phải .xml/.json/.zip — bỏ qua' });
  }
  return { docs, skipped };
}
