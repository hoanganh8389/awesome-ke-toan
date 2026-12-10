// invoice-to-excel core: a batch of e-invoices (XML / AI-extracted JSON, loose or inside .zip) →
// purchase/sales register with totals by VAT rate, month and partner. Read-only.
// Reading and checking one invoice is the shared engine (_lib/einvoice.mjs, same as invoice-reader).
import { readDocument, findDuplicates } from './_lib/einvoice.mjs';
import { unzip } from './_lib/unzip.mjs';
import { dec, add, str, cmp, abs, ZERO } from './_lib/decimal.mjs';

export const SCHEMA = 'awesome-ke-toan/invoice-to-excel-result@1';
const DOC = /\.(xml|json)$/i;
const INVOICE_KEYS = ['invoice', 'seller', 'buyer', 'lines', 'totals'];
const SKIP_JSON = 'File .json không có dạng dữ liệu hóa đơn (thiếu invoice/seller/buyer/lines/totals) — bỏ qua';

/** A .json in the batch is read only if it looks like an AI invoice extraction; anything else (a config, a template) is skipped. */
function notInvoiceJson(name, data) {
  if (!/\.json$/i.test(name)) return false;
  let obj;
  try { obj = JSON.parse(data.toString('utf8').replace(/^﻿/, '')); } catch { return false; } // unreadable JSON → reported by the reader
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

const sameCompany = (code, mst) => {
  if (!code || !mst) return null;
  const c = String(code).trim();
  if (c === mst) return 'exact';
  if (c.startsWith(`${mst}-`)) return 'branch';
  return null;
};

/** Direction of an invoice for the company `mst`: mua-vao (we buy), ban-ra (we sell), or excluded. */
export function classify(inv, mst) {
  if (!inv.invoice) return null;
  if (!mst) return 'chua-xac-dinh';
  const s = sameCompany(inv.seller?.tax_code, mst);
  const b = sameCompany(inv.buyer?.tax_code, mst);
  if (s === 'branch' || b === 'branch') inv.issues.push({ code: 'BRANCH_TAX_CODE', severity: 'info', field: s === 'branch' ? 'seller.tax_code' : 'buyer.tax_code', message: `MST chi nhánh (${s === 'branch' ? inv.seller.tax_code : inv.buyer.tax_code}) được tính là của công ty ${mst} — tách riêng nếu chi nhánh kê khai độc lập` });
  if (s && b) { inv.issues.push({ code: 'INTERNAL_INVOICE', severity: 'warning', field: 'seller.tax_code', message: 'Người bán và người mua cùng MST công ty — không cộng vào mua vào hay bán ra, kiểm tra thủ công' }); return 'noi-bo'; }
  if (s) return 'ban-ra';
  if (b) return 'mua-vao';
  inv.issues.push({ code: 'NOT_OUR_INVOICE', severity: 'warning', field: 'buyer.tax_code', message: `Cả người bán lẫn người mua đều không phải MST ${mst} — không cộng vào tổng` });
  return 'ngoai-cong-ty';
}

/** One status per invoice; only `sach` is summed. */
export function statusOf(inv) {
  if (inv.issues.some((i) => i.code === 'DUPLICATE_EXACT')) return 'trung';
  if (inv.issues.some((i) => i.severity === 'error')) return 'loi';
  if (inv.direction === 'ngoai-cong-ty' || inv.direction === 'noi-bo') return inv.direction;
  if (inv.invoice?.status_flag) return 'dieu-chinh-thay-the';
  return 'sach';
}

const DIR_ORDER = { 'mua-vao': 0, 'ban-ra': 1, 'chua-xac-dinh': 2 };
const rateKey = (r) => { const m = /^(?:KHAC:)?(\d+(?:\.\d+)?)%?$/.exec(String(r ?? '').toUpperCase()); return m ? [0, -Number(m[1]), ''] : [1, 0, String(r)]; };
const cmpArr = (a, b) => { for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] < b[i] ? -1 : 1; return 0; };

function group(map, key, init) { if (!map.has(key)) map.set(key, init()); return map.get(key); }

const NO_RATE_TABLE = '(không có bảng thuế suất)';
const NO_TAX_CODE = '(không có MST)';

export function aggregate(invoices) {
  const byRate = new Map(); const byMonth = new Map(); const byPartner = new Map();
  for (const inv of invoices) {
    if (inv.status !== 'sach') continue;
    const d = inv.direction; const cur = inv.invoice.currency ?? 'VND'; const t = inv.totals;
    const rates = t.by_rate.length ? t.by_rate : [{ rate: NO_RATE_TABLE, taxable_amount: t.total_before_tax, vat_amount: t.total_vat }];
    for (const r of rates) {
      const g = group(byRate, [d, cur, r.rate].join('|'), () => ({ direction: d, currency: cur, rate: r.rate, invoices: new Set(), taxable: ZERO, vat: ZERO }));
      g.invoices.add(inv.key); g.taxable = add(g.taxable, dec(r.taxable_amount ?? '0')); g.vat = add(g.vat, dec(r.vat_amount ?? '0'));
    }
    const month = inv.invoice.issue_date.slice(0, 7);
    const m = group(byMonth, [d, cur, month].join('|'), () => ({ direction: d, currency: cur, month, invoices: 0, before: ZERO, vat: ZERO, payable: ZERO }));
    m.invoices++; m.before = add(m.before, dec(t.total_before_tax ?? '0')); m.vat = add(m.vat, dec(t.total_vat ?? '0')); m.payable = add(m.payable, dec(t.total_payable));
    const partner = d === 'ban-ra' ? inv.buyer : inv.seller;
    const pcode = partner?.tax_code || NO_TAX_CODE;
    const p = group(byPartner, [d, cur, pcode].join('|'), () => ({ direction: d, currency: cur, tax_code: pcode, name: partner?.name ?? null, invoices: 0, before: ZERO, vat: ZERO, payable: ZERO }));
    p.invoices++; p.before = add(p.before, dec(t.total_before_tax ?? '0')); p.vat = add(p.vat, dec(t.total_vat ?? '0')); p.payable = add(p.payable, dec(t.total_payable));
  }
  const dirCur = (x) => [DIR_ORDER[x.direction] ?? 9, x.currency];
  return {
    by_rate: [...byRate.values()].sort((a, b) => cmpArr([...dirCur(a), ...rateKey(a.rate)], [...dirCur(b), ...rateKey(b.rate)]))
      .map((g) => ({ direction: g.direction, currency: g.currency, rate: g.rate, invoices: g.invoices.size, taxable_amount: str(g.taxable), vat_amount: str(g.vat) })),
    by_month: [...byMonth.values()].sort((a, b) => cmpArr([...dirCur(a), a.month], [...dirCur(b), b.month]))
      .map((g) => ({ direction: g.direction, currency: g.currency, month: g.month, invoices: g.invoices, total_before_tax: str(g.before), total_vat: str(g.vat), total_payable: str(g.payable) })),
    by_partner: [...byPartner.values()].sort((a, b) => cmpArr([...dirCur(a)], [...dirCur(b)]) || cmp(b.payable, a.payable) || (a.tax_code < b.tax_code ? -1 : 1))
      .map((g) => ({ direction: g.direction, currency: g.currency, tax_code: g.tax_code, name: g.name, invoices: g.invoices, total_before_tax: str(g.before), total_vat: str(g.vat), total_payable: str(g.payable) })),
  };
}

const STATUSES = ['sach', 'loi', 'trung', 'dieu-chinh-thay-the', 'ngoai-cong-ty', 'noi-bo'];

/** items: [{ name, data }] → full result. opts: { mst, toleranceVnd, sha256 } */
export function runBatch(items, { mst = null, toleranceVnd = '1', sha256 } = {}) {
  const company = mst ? String(mst).trim() : null;
  const { docs, skipped } = expandInputs(items);
  const invoices = [];
  for (const d of docs) invoices.push(...readDocument(d.data, { file: d.file }, { toleranceVnd, sha256 }));
  const duplicates = findDuplicates(invoices);
  for (const inv of invoices) { inv.direction = classify(inv, company); inv.status = statusOf(inv); }
  const totals = aggregate(invoices);

  const count = Object.fromEntries(STATUSES.map((s) => [s, invoices.filter((i) => i.status === s).length]));
  const clean = invoices.filter((i) => i.status === 'sach');
  const payable = {};
  for (const i of clean) {
    const k = `${i.direction}|${i.invoice.currency ?? 'VND'}`;
    payable[k] = str(add(dec(payable[k] ?? '0'), dec(i.totals.total_payable)));
  }
  // Invariants: every invoice has exactly one status; the rate table adds up to the clean invoices' pre-tax totals.
  const sumRate = (dir, cur) => add(...totals.by_rate.filter((r) => r.direction === dir && r.currency === cur).map((r) => dec(r.taxable_amount)));
  const rateChecks = [...new Set(clean.map((i) => `${i.direction}|${i.invoice.currency ?? 'VND'}`))].map((k) => {
    const [dir, cur] = k.split('|');
    const inv = add(...clean.filter((i) => i.direction === dir && (i.invoice.currency ?? 'VND') === cur).map((i) => dec(i.totals.total_before_tax ?? '0')));
    const n = clean.filter((i) => i.direction === dir).length;
    return cmp(abs(inv - sumRate(dir, cur)), dec(toleranceVnd) * BigInt(Math.max(1, n))) <= 0;
  });
  const dates = clean.map((i) => i.invoice.issue_date).sort();
  return {
    schema: SCHEMA,
    skill: 'invoice-to-excel',
    company_tax_code: company,
    summary: {
      inputs: items.length,
      documents_read: docs.length,
      files_skipped: skipped.length,
      invoices: invoices.length,
      by_status: count,
      period_clean: dates.length ? { from: dates[0], to: dates[dates.length - 1] } : null,
      total_payable_clean: payable,
      note: company
        ? 'Tổng chỉ cộng hóa đơn "sach": không lỗi, không phải bản trùng, không phải điều chỉnh/thay thế, thuộc công ty. Tách theo hướng và đơn vị tiền, không quy đổi.'
        : 'Chưa nhập MST công ty (--mst) nên không chia mua vào / bán ra; tổng gộp ở hướng "chua-xac-dinh".',
    },
    invariants: {
      every_invoice_one_status: invoices.every((i) => STATUSES.includes(i.status)) && Object.values(count).reduce((a, b) => a + b, 0) === invoices.length,
      rate_table_matches_invoice_totals: rateChecks.every(Boolean),
    },
    approval_status: 'not-required: read-only, nothing posted',
    ...totals,
    invoices,
    duplicates,
    skipped,
  };
}
