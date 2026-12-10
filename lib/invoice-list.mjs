// Invoice lists shared by duplicate-invoice-check and input-invoice-sync: CSV exports (tax portal, purchase
// book, software) or e-invoice XML / ZIP → one row shape. Moved from duplicate-invoice-check (behaviour unchanged).
import { parseCsv, toRecords, pickColumn, fold } from './csv.mjs';
import { parseAmount, dec } from './decimal.mjs';
import { parseDate } from './vndate.mjs';
import { readDocument } from './einvoice.mjs';
import { expandInputs } from './einvoice-files.mjs';

export const ALIASES = {
  form_no: ['Ký hiệu mẫu số', 'Mẫu số', 'Mẫu số HĐ', 'KHMSHDon', 'Form'],
  series: ['Ký hiệu hóa đơn', 'Ký hiệu HĐ', 'Ký hiệu', 'KHHDon', 'Serial', 'Series'],
  number: ['Số hóa đơn', 'Số HĐ', 'SHDon', 'Invoice number', 'Invoice no'],
  date: ['Ngày lập', 'Ngày hóa đơn', 'Ngày HĐ', 'Ngày lập hóa đơn', 'NLap', 'Invoice date', 'Ngày'],
  seller_tax: ['MST người bán', 'Mã số thuế người bán', 'MST NCC', 'MST nhà cung cấp', 'MST bên bán', 'Seller tax code'],
  seller_name: ['Tên người bán', 'Tên NCC', 'Tên nhà cung cấp', 'Người bán', 'Seller'],
  buyer_tax: ['MST người mua', 'Mã số thuế người mua', 'MST khách hàng', 'MST bên mua', 'Buyer tax code'],
  buyer_name: ['Tên người mua', 'Tên khách hàng', 'Người mua', 'Buyer'],
  total: ['Tổng tiền thanh toán', 'Tổng thanh toán', 'Tổng tiền', 'Tổng cộng', 'Total'],
  status: ['Trạng thái hóa đơn', 'Trạng thái', 'Tính chất hóa đơn', 'Loại hóa đơn', 'Status'],
  order_ref: ['Mã đơn hàng', 'Mã đơn', 'Số đơn hàng', 'Order ID', 'Order'],
  voucher: ['Số chứng từ', 'Số CT', 'Chứng từ'],
};

// Words seen in status columns. Matching is on folded text; anything unknown counts as a normal invoice.
const CANCELLED = /\b(huy|da huy|xoa bo|bi xoa bo|cancel)/;
const REPLACED = /\b(bi thay the|da bi thay the|replaced)\b/;
const ADJUST = /\b(dieu chinh|thay the|adjust|replace)/;

export const normTax = (s) => String(s ?? '').replace(/[\s.]/g, '').toUpperCase();
export const normNumber = (s) => { const t = String(s ?? '').trim().toUpperCase().replace(/\s/g, ''); return /^\d+$/.test(t) ? String(BigInt(t)) : t; };
/** Some exports glue the form number to the series ("1C26TAA"). Series under Circular 78 is 6 characters. */
export function normSeries(formRaw, seriesRaw) {
  let form = String(formRaw ?? '').trim().replace(/^0+(?=\d)/, '');
  let series = String(seriesRaw ?? '').trim().toUpperCase().replace(/\s/g, '');
  let note = null;
  const m = /^(\d)([A-Z]\d{2}[A-Z]{3})$/.exec(series);
  if (m && (!form || form === m[1])) { note = `Ký hiệu "${seriesRaw}" được tách thành mẫu số ${m[1]} + ký hiệu ${m[2]}`; form = m[1]; series = m[2]; }
  return { form, series, note };
}

export function rowStatus(raw) {
  const f = fold(raw);
  if (!f) return 'binh-thuong';
  if (REPLACED.test(f)) return 'bi-thay-the';
  if (CANCELLED.test(f)) return 'da-huy';
  if (ADJUST.test(f)) return 'dieu-chinh-thay-the';
  return 'binh-thuong';
}

/** One CSV list → rows. */
export function readCsvList(text, file, issues) {
  const { header, records } = toRecords(parseCsv(text.replace(/^\uFEFF/, '')));
  const col = Object.fromEntries(Object.entries(ALIASES).map(([k, a]) => [k, pickColumn(header, a)]));
  if (!col.number || !col.series) {
    issues.push({ code: 'COLUMN_NOT_FOUND', severity: 'error', file, message: `${file}: cần ít nhất cột Số hóa đơn và Ký hiệu — thấy: ${header.join(', ')}` });
    return { rows: [], columns: col };
  }
  if (!col.seller_tax) issues.push({ code: 'NO_SELLER_TAX_CODE', severity: 'warning', file, message: `${file}: không có cột MST người bán — khóa chỉ gồm mẫu số + ký hiệu + số (dễ trùng nhầm giữa các người bán)` });
  const rows = [];
  for (const r of records) {
    if (!String(r[col.number] ?? '').trim() && !String(r[col.series] ?? '').trim()) continue;
    const s = normSeries(col.form_no ? r[col.form_no] : '', r[col.series]);
    const d = col.date ? parseDate(r[col.date]) : null;
    if (col.date && String(r[col.date] ?? '').trim() && !d) issues.push({ code: 'BAD_DATE', severity: 'warning', file, line: r._line, message: `${file} dòng ${r._line}: ngày "${r[col.date]}" không đọc được` });
    let total = null;
    if (col.total && String(r[col.total] ?? '').trim()) {
      const a = parseAmount(r[col.total]);
      if (a.error) issues.push({ code: 'BAD_NUMBER', severity: 'warning', file, line: r._line, message: `${file} dòng ${r._line}: ${a.error}` });
      else total = a.value;
    }
    rows.push({
      file, line: r._line, ref: `${file}:${r._line}`,
      seller_tax: col.seller_tax ? normTax(r[col.seller_tax]) : '', seller_name: col.seller_name ? r[col.seller_name] : '',
      buyer_tax: col.buyer_tax ? normTax(r[col.buyer_tax]) : '',
      form: s.form, series: s.series, number: normNumber(r[col.number]), raw: `${r[col.form_no] ?? ''}|${r[col.series]}|${r[col.number]}`,
      date: d?.iso ?? null, day: d?.day ?? null, total, status: rowStatus(col.status ? r[col.status] : ''), status_raw: col.status ? r[col.status] : '',
      order_ref: col.order_ref ? String(r[col.order_ref] ?? '').trim() : '', voucher: col.voucher ? r[col.voucher] : '', note: s.note,
    });
  }
  return { rows, columns: Object.fromEntries(Object.entries(col).filter(([, v]) => v)) };
}

/** XML / ZIP / JSON invoices → rows (same shape). */
export function readInvoiceFiles(items, issues) {
  const { docs, skipped } = expandInputs(items);
  for (const s of skipped) issues.push({ ...s, file: s.file });
  const rows = [];
  for (const d of docs) {
    for (const inv of readDocument(d.data, { file: d.file })) {
      if (!inv.invoice) { issues.push({ code: inv.issues[0]?.code ?? 'UNREADABLE', severity: 'error', file: d.file, message: `${d.file}: ${inv.issues[0]?.message ?? 'không đọc được'}` }); continue; }
      const s = normSeries(inv.invoice.form_no, inv.invoice.series);
      rows.push({
        file: d.file, line: null, ref: d.file, seller_tax: normTax(inv.seller?.tax_code), seller_name: inv.seller?.name ?? '', buyer_tax: normTax(inv.buyer?.tax_code),
        form: s.form, series: s.series, number: normNumber(inv.invoice.number), raw: `${inv.invoice.form_no}|${inv.invoice.series}|${inv.invoice.number}`,
        date: inv.invoice.issue_date, day: inv.invoice.issue_date ? parseDate(inv.invoice.issue_date)?.day ?? null : null,
        total: inv.totals?.total_payable ? dec(inv.totals.total_payable) : null, status: inv.invoice.status_flag ? 'dieu-chinh-thay-the' : 'binh-thuong', status_raw: inv.invoice.status_flag ? `TCHDon=${inv.invoice.status_flag}` : '',
        order_ref: '', voucher: '', note: s.note,
        // TCHDon 1 = thay thế, 2 = điều chỉnh; TTHDLQuan names the invoice it replaces / adjusts
        kind: { 1: 'thay-the', 2: 'dieu-chinh' }[inv.invoice.status_flag] ?? null,
        related: inv.invoice.related_invoice ? { ...normSeries(inv.invoice.related_invoice.form_no, inv.invoice.related_invoice.series), number: normNumber(inv.invoice.related_invoice.number) } : null,
      });
    }
  }
  return rows;
}

/** items: [{ name, data }] for one side → { rows, columns } */
export function readList(items, issues) {
  const rows = []; const columns = {};
  const xmlish = [];
  for (const it of items) {
    if (/\.csv$/i.test(it.name)) { const r = readCsvList(it.data.toString('utf8'), it.name, issues); rows.push(...r.rows); columns[it.name] = r.columns; }
    else xmlish.push(it);
  }
  if (xmlish.length) rows.push(...readInvoiceFiles(xmlish, issues));
  return { rows, columns };
}
