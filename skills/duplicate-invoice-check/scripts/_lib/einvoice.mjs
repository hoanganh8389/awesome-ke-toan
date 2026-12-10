// Shared e-invoice engine (used by invoice-reader, invoice-to-excel, duplicate-invoice-check): Vietnamese e-invoice XML (or AI-extracted JSON) → normalised invoice + checks.
// Read-only. Never fills a missing field; every problem becomes an issue with a code.
import { parseXml, findAll, at, textAt, children } from './xml.mjs';
import { dec, isDecString, add, sub, mul, abs, str, cmp, ZERO } from './decimal.mjs';

export const SCHEMA = 'awesome-ke-toan/invoice@1';

// TChat per QĐ 1450/QĐ-TCT, kept by QĐ 1306/QĐ-CT and QĐ 1233/QĐ-CT (2026) which adds 5 = hàng hóa đặc trưng.
const NATURE = { 1: 'hang-hoa-dich-vu', 2: 'khuyen-mai', 3: 'chiet-khau-thuong-mai', 4: 'ghi-chu', 5: 'hang-hoa-dac-trung' };
const GOODS = new Set([1, 5, null]);
// Message versions seen in the specs (QĐ 1233: 2.1.1 current, 2.1.0 accepted to 31/12/2026).
export const KNOWN_PBAN = new Set(['2.0.0', '2.0.1', '2.1.0', '2.1.1']);

function num(raw, field, issues, { required = false } = {}) {
  if (raw === null || raw === undefined || String(raw).trim() === '') {
    if (required) issues.push({ code: 'MISSING_FIELD', severity: 'error', field, message: `Thiếu ${field}` });
    return null;
  }
  const s = String(raw).trim();
  if (!isDecString(s)) {
    issues.push({ code: 'BAD_NUMBER', severity: 'error', field, message: `${field} không phải số: "${s}"` });
    return null;
  }
  return dec(s);
}

/** "10%" → 10, "8%" → 8, "KHAC:5.26%" → 5.26, "KCT"/"KKKNT" → null (no VAT computed). */
export function parseRate(raw) {
  if (raw === null || raw === undefined) return { label: null, percent: null };
  const s = String(raw).trim().toUpperCase();
  const m = s.match(/^(?:KHAC:)?\s*(\d+(?:\.\d+)?)\s*%?$/);
  if (m) return { label: s, percent: dec(m[1]) };
  return { label: s, percent: null };
}

function isoDate(raw, issues, field) {
  if (!raw) { issues.push({ code: 'MISSING_FIELD', severity: 'error', field, message: `Thiếu ${field}` }); return null; }
  const m = String(raw).trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) { issues.push({ code: 'BAD_DATE', severity: 'error', field, message: `Ngày không đúng định dạng YYYY-MM-DD: "${raw}"` }); return null; }
  const d = new Date(`${m[1]}-${m[2]}-${m[3]}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.getUTCDate() !== Number(m[3])) {
    issues.push({ code: 'BAD_DATE', severity: 'error', field, message: `Ngày không tồn tại: "${raw}"` });
    return null;
  }
  return `${m[1]}-${m[2]}-${m[3]}`;
}

export function checkTaxCode(code) {
  if (!code) return null;
  const s = String(code).trim();
  if (/^\d{10}$/.test(s) || /^\d{10}-\d{3}$/.test(s)) return null;
  if (/^\d{12}$/.test(s)) return 'Mã 12 số (có thể là số định danh cá nhân) — kiểm tra lại với chứng từ gốc';
  return `Mã số thuế "${s}" không đúng định dạng 10 số hoặc 10 số-3 số`;
}

/** Build the normalised invoice from a DLHDon-like plain object (used by both XML and JSON inputs). */
function finalize(inv, opts = {}) {
  // Rounding tolerance: 1 đồng for VND (configurable), 0.01 for other currencies.
  const isVnd = (inv.invoice.currency ?? 'VND') === 'VND';
  const tol = isVnd ? dec(String(opts.toleranceVnd ?? '1')) : dec('0.01');
  if (!isVnd) inv.method.push(`Sai số làm tròn cho phép 0.01 ${inv.invoice.currency}`);
  const issues = inv.issues;
  const t = inv.totals;

  for (const [field, val] of [
    ['seller.tax_code', inv.seller.tax_code],
    ['invoice.series', inv.invoice.series],
    ['invoice.number', inv.invoice.number],
  ]) if (!val) issues.push({ code: 'MISSING_FIELD', severity: 'error', field, message: `Thiếu ${field}` });

  for (const [field, val] of [['seller.tax_code', inv.seller.tax_code], ['buyer.tax_code', inv.buyer.tax_code]]) {
    const err = checkTaxCode(val);
    if (err) issues.push({ code: 'TAX_CODE_FORMAT', severity: 'warning', field, message: err });
  }

  if (inv.invoice.currency && inv.invoice.currency !== 'VND' && !inv.invoice.exchange_rate) {
    issues.push({ code: 'FX_RATE_MISSING', severity: 'warning', field: 'invoice.exchange_rate', message: `Đơn vị tiền ${inv.invoice.currency} nhưng thiếu tỷ giá` });
  }
  if (!inv.invoice.tax_authority_code) {
    issues.push({ code: 'NO_AUTHORITY_CODE', severity: 'info', field: 'invoice.tax_authority_code', message: 'Không có mã của cơ quan thuế (MCCQT) trong file — có thể là hóa đơn không mã; tra cứu trên cổng hóa đơn điện tử trước khi kết luận' });
  }
  if (inv.invoice.status_flag) {
    issues.push({ code: 'ADJUSTMENT_OR_REPLACEMENT', severity: 'warning', field: 'invoice.status_flag', message: `Hóa đơn có tính chất điều chỉnh/thay thế (TCHDon=${inv.invoice.status_flag}) — đối chiếu với hóa đơn gốc, không cộng trùng` });
  }

  // Line arithmetic
  let sumGoods = ZERO;
  let sumDiscountLines = ZERO;
  let lineCountWithAmount = 0;
  for (const l of inv.lines) {
    if (l.amount_v === null) continue;
    lineCountWithAmount++;
    if (l.nature === 3) sumDiscountLines = add(sumDiscountLines, abs(l.amount_v));
    else if (GOODS.has(l.nature)) sumGoods = add(sumGoods, l.amount_v);
    else if (l.nature !== 2 && l.nature !== 4) issues.push({ code: 'UNKNOWN_LINE_NATURE', severity: 'warning', field: `lines[${l.line_no}].nature`, message: `Dòng ${l.line_no}: tính chất TChat=${l.nature} chưa được skill hỗ trợ — không cộng vào tổng, kiểm tra thủ công` });
    if (GOODS.has(l.nature) && l.quantity_v !== null && l.unit_price_v !== null) {
      const expect = sub(mul(l.quantity_v, l.unit_price_v), l.discount_amount_v ?? ZERO);
      if (cmp(abs(sub(expect, l.amount_v)), tol) > 0) {
        issues.push({ code: 'LINE_AMOUNT_MISMATCH', severity: 'warning', field: `lines[${l.line_no}]`, message: `Dòng ${l.line_no}: SL × đơn giá − CK = ${str(expect)} khác thành tiền ${str(l.amount_v)}` });
      }
    }
  }
  const linesNet = sub(sumGoods, sumDiscountLines);

  if (t.total_before_tax_v !== null && lineCountWithAmount > 0) {
    if (cmp(abs(sub(linesNet, t.total_before_tax_v)), tol) > 0 && cmp(abs(sub(sumGoods, t.total_before_tax_v)), tol) > 0) {
      issues.push({ code: 'LINES_TOTAL_MISMATCH', severity: 'error', field: 'totals.total_before_tax', message: `Tổng thành tiền các dòng (${str(linesNet)}) không khớp tổng tiền chưa thuế (${str(t.total_before_tax_v)})` });
    }
  }

  // Per-rate totals
  if (t.by_rate.length) {
    const sumTaxable = add(...t.by_rate.map((r) => r.taxable_v ?? ZERO));
    const sumVat = add(...t.by_rate.map((r) => r.vat_v ?? ZERO));
    if (t.total_before_tax_v !== null && cmp(abs(sub(sumTaxable, t.total_before_tax_v)), tol) > 0) {
      issues.push({ code: 'RATE_TAXABLE_MISMATCH', severity: 'error', field: 'totals.by_rate', message: `Tổng tiền chịu thuế theo thuế suất (${str(sumTaxable)}) khác tổng tiền chưa thuế (${str(t.total_before_tax_v)})` });
    }
    if (t.total_vat_v !== null && cmp(abs(sub(sumVat, t.total_vat_v)), tol) > 0) {
      issues.push({ code: 'RATE_VAT_MISMATCH', severity: 'error', field: 'totals.by_rate', message: `Tổng thuế theo thuế suất (${str(sumVat)}) khác tổng tiền thuế (${str(t.total_vat_v)})` });
    }
    for (const r of t.by_rate) {
      if (r.percent === null || r.taxable_v === null || r.vat_v === null) continue;
      const expect = mul(r.taxable_v, r.percent) / 100n;
      const rateTol = tol * BigInt(Math.max(1, inv.lines.filter((l) => l.vat_rate === r.rate).length));
      if (cmp(abs(sub(expect, r.vat_v)), rateTol) > 0) {
        issues.push({ code: 'VAT_CALC_MISMATCH', severity: 'warning', field: `totals.by_rate[${r.rate}]`, message: `Thuế ${r.rate}: ${str(r.taxable_v)} × ${str(r.percent)}% = ${str(expect, 0)} khác ${str(r.vat_v)}` });
      }
    }
  }

  // Grand total
  if (t.total_payable_v === null) {
    issues.push({ code: 'MISSING_FIELD', severity: 'error', field: 'totals.total_payable', message: 'Thiếu tổng tiền thanh toán' });
  } else if (t.total_before_tax_v !== null && t.total_vat_v !== null) {
    const a = add(t.total_before_tax_v, t.total_vat_v);
    const b = sub(a, t.trade_discount_v ?? ZERO);
    if (cmp(abs(sub(a, t.total_payable_v)), tol) <= 0) inv.method.push('Tổng thanh toán = tiền chưa thuế + thuế');
    else if (t.trade_discount_v && cmp(abs(sub(b, t.total_payable_v)), tol) <= 0) inv.method.push('Tổng thanh toán = tiền chưa thuế + thuế − chiết khấu thương mại');
    else issues.push({ code: 'GRAND_TOTAL_MISMATCH', severity: 'error', field: 'totals.total_payable', message: `Tổng thanh toán ${str(t.total_payable_v)} khác tiền chưa thuế + thuế = ${str(a)}` });
  }

  inv.key = [inv.seller.tax_code, inv.invoice.form_no, inv.invoice.series, inv.invoice.number].map((x) => x ?? '?').join('|');
  return publish(inv);
}

function money(v) { return v === null || v === undefined ? null : str(v); }

/** Strip internal BigInt fields, keep string decimals in the public object. */
function publish(inv) {
  const t = inv.totals;
  return {
    schema: SCHEMA,
    source: inv.source,
    key: inv.key,
    invoice: inv.invoice,
    seller: inv.seller,
    buyer: inv.buyer,
    lines: inv.lines.map((l) => ({
      line_no: l.line_no, nature: l.nature, nature_label: l.nature ? NATURE[l.nature] ?? `khac-${l.nature}` : null,
      item_code: l.item_code, item_name: l.item_name, unit: l.unit,
      quantity: money(l.quantity_v), unit_price: money(l.unit_price_v),
      discount_rate: money(l.discount_rate_v), discount_amount: money(l.discount_amount_v),
      amount: money(l.amount_v), vat_rate: l.vat_rate,
    })),
    totals: {
      by_rate: t.by_rate.map((r) => ({ rate: r.rate, taxable_amount: money(r.taxable_v), vat_amount: money(r.vat_v) })),
      total_before_tax: money(t.total_before_tax_v),
      total_vat: money(t.total_vat_v),
      trade_discount: money(t.trade_discount_v),
      total_payable: money(t.total_payable_v),
      total_in_words: t.total_in_words,
    },
    method: inv.method,
    issues: inv.issues,
  };
}

function party(node, issues, prefix) {
  return {
    name: textAt(node, 'Ten'),
    tax_code: textAt(node, 'MST'),
    address: textAt(node, 'DChi'),
    buyer_person: prefix === 'buyer' ? textAt(node, 'HVTNMHang') : undefined,
  };
}

function fromDLHDon(dl, source, opts) {
  const issues = [];
  const tt = at(dl, 'TTChung');
  const nd = at(dl, 'NDHDon');
  if (!tt || !nd) issues.push({ code: 'STRUCTURE', severity: 'error', field: 'DLHDon', message: 'Thiếu TTChung hoặc NDHDon — không đúng cấu trúc hóa đơn điện tử' });
  const inv = {
    source, issues, method: ['Đọc trực tiếp XML hóa đơn điện tử (không OCR, không suy đoán)'],
    invoice: {
      spec_version: textAt(tt, 'PBan'),
      type_name: textAt(tt, 'THDon'),
      form_no: textAt(tt, 'KHMSHDon'),
      series: textAt(tt, 'KHHDon'),
      number: textAt(tt, 'SHDon'),
      issue_date: isoDate(textAt(tt, 'NLap'), issues, 'invoice.issue_date'),
      currency: textAt(tt, 'DVTTe') ?? 'VND',
      exchange_rate: textAt(tt, 'TGia'),
      payment_method: textAt(tt, 'HTTToan'),
      status_flag: textAt(tt, 'TTHDLQuan/TCHDon') ?? textAt(tt, 'TCHDon'),
      related_invoice: at(tt, 'TTHDLQuan') ? {
        form_no: textAt(tt, 'TTHDLQuan/KHMSHDCLQuan'),
        series: textAt(tt, 'TTHDLQuan/KHHDCLQuan'),
        number: textAt(tt, 'TTHDLQuan/SHDCLQuan'),
        date: textAt(tt, 'TTHDLQuan/NLHDCLQuan'),
      } : null,
      tax_authority_code: null,
    },
    seller: party(at(nd, 'NBan'), issues, 'seller'),
    buyer: party(at(nd, 'NMua'), issues, 'buyer'),
    lines: [],
    totals: {},
  };
  if (inv.invoice.spec_version && !KNOWN_PBAN.has(inv.invoice.spec_version)) issues.push({ code: 'UNKNOWN_SPEC_VERSION', severity: 'info', field: 'invoice.spec_version', message: `Phiên bản định dạng PBan=${inv.invoice.spec_version} chưa có trong danh sách đã biết — các trường không nhận ra được bỏ qua` });
  let idx = 0;
  for (const h of children(at(nd, 'DSHHDVu'), 'HHDVu')) {
    idx++;
    const lineNo = textAt(h, 'STT') ?? String(idx);
    const f = (p) => `lines[${lineNo}].${p}`;
    const natureRaw = textAt(h, 'TChat');
    inv.lines.push({
      line_no: lineNo,
      nature: natureRaw ? Number(natureRaw) : null,
      item_code: textAt(h, 'MHHDVu'),
      item_name: textAt(h, 'THHDVu'),
      unit: textAt(h, 'DVTinh'),
      quantity_v: num(textAt(h, 'SLuong'), f('quantity'), issues),
      unit_price_v: num(textAt(h, 'DGia'), f('unit_price'), issues),
      discount_rate_v: num(textAt(h, 'TLCKhau'), f('discount_rate'), issues),
      discount_amount_v: num(textAt(h, 'STCKhau'), f('discount_amount'), issues),
      amount_v: num(textAt(h, 'ThTien'), f('amount'), issues),
      vat_rate: textAt(h, 'TSuat'),
    });
  }
  if (!inv.lines.length) issues.push({ code: 'NO_LINES', severity: 'warning', field: 'lines', message: 'Hóa đơn không có dòng hàng hóa, dịch vụ' });
  const tt2 = at(nd, 'TToan');
  inv.totals = {
    by_rate: children(at(tt2, 'THTTLTSuat'), 'LTSuat').map((r) => {
      const rate = textAt(r, 'TSuat');
      return { rate, percent: parseRate(rate).percent, taxable_v: num(textAt(r, 'ThTien'), `totals.by_rate[${rate}].taxable`, issues), vat_v: num(textAt(r, 'TThue'), `totals.by_rate[${rate}].vat`, issues) };
    }),
    total_before_tax_v: num(textAt(tt2, 'TgTCThue'), 'totals.total_before_tax', issues),
    total_vat_v: num(textAt(tt2, 'TgTThue'), 'totals.total_vat', issues),
    trade_discount_v: num(textAt(tt2, 'TTCKTMai'), 'totals.trade_discount', issues),
    total_payable_v: num(textAt(tt2, 'TgTTTBSo'), 'totals.total_payable', issues),
    total_in_words: textAt(tt2, 'TgTTTBChu'),
  };
  return inv;
}

/** Parse one XML file's text. Returns an array (a file can wrap several HDon). */
export function readInvoiceXml(text, source = {}, opts = {}) {
  let doc;
  try {
    doc = parseXml(text);
  } catch (e) {
    const unsafe = /DOCTYPE|ENTITY/.test(e.message);
    return [{ schema: SCHEMA, source, key: null, invoice: null, seller: null, buyer: null, lines: [], totals: null, method: [], issues: [{ code: unsafe ? 'XML_UNSAFE_REFUSED' : 'XML_UNREADABLE', severity: 'error', field: null, message: `Không đọc được XML: ${e.message}` }] }];
  }
  const hdons = doc.children[0]?.name === 'HDon' ? [doc.children[0]] : findAll(doc, 'HDon');
  if (!hdons.length) {
    return [{ schema: SCHEMA, source, key: null, invoice: null, seller: null, buyer: null, lines: [], totals: null, method: [], issues: [{ code: 'NOT_AN_INVOICE', severity: 'error', field: null, message: 'Không tìm thấy thẻ <HDon> — file không phải hóa đơn điện tử theo định dạng chuẩn' }] }];
  }
  return hdons.map((h, i) => {
    const dl = at(h, 'DLHDon');
    const inv = fromDLHDon(dl ?? h, { ...source, index: hdons.length > 1 ? i : undefined }, opts);
    inv.invoice.tax_authority_code = textAt(h, 'MCCQT');
    if (at(h, 'DSCKS')) inv.method.push('File có chữ ký số (DSCKS) — script không xác thực chữ ký; kiểm tra trên cổng hóa đơn điện tử');
    return finalize(inv, opts);
  });
}

/** AI-extracted JSON (from PDF/image) in the public schema → same checks. Never trusted more than the checks allow. */
export function readExtractedJson(obj, source = {}, opts = {}) {
  const issues = [];
  const inv = {
    source: { ...source, format: 'ai-extraction' },
    issues,
    method: ['Dữ liệu do AI trích từ PDF/ảnh — đã kiểm tra số học; đối chiếu bản gốc trước khi dùng'],
    invoice: { ...obj.invoice, issue_date: isoDate(obj.invoice?.issue_date, issues, 'invoice.issue_date'), currency: obj.invoice?.currency ?? 'VND' },
    seller: obj.seller ?? {},
    buyer: obj.buyer ?? {},
    lines: (obj.lines ?? []).map((l, i) => ({
      line_no: String(l.line_no ?? i + 1),
      nature: l.nature ?? null,
      item_code: l.item_code ?? null, item_name: l.item_name ?? null, unit: l.unit ?? null,
      quantity_v: num(l.quantity, `lines[${i + 1}].quantity`, issues),
      unit_price_v: num(l.unit_price, `lines[${i + 1}].unit_price`, issues),
      discount_rate_v: num(l.discount_rate, `lines[${i + 1}].discount_rate`, issues),
      discount_amount_v: num(l.discount_amount, `lines[${i + 1}].discount_amount`, issues),
      amount_v: num(l.amount, `lines[${i + 1}].amount`, issues),
      vat_rate: l.vat_rate ?? null,
    })),
    totals: {
      by_rate: (obj.totals?.by_rate ?? []).map((r) => ({ rate: r.rate, percent: parseRate(r.rate).percent, taxable_v: num(r.taxable_amount, 'totals.by_rate.taxable', issues), vat_v: num(r.vat_amount, 'totals.by_rate.vat', issues) })),
      total_before_tax_v: num(obj.totals?.total_before_tax, 'totals.total_before_tax', issues),
      total_vat_v: num(obj.totals?.total_vat, 'totals.total_vat', issues),
      trade_discount_v: num(obj.totals?.trade_discount, 'totals.trade_discount', issues),
      total_payable_v: num(obj.totals?.total_payable, 'totals.total_payable', issues),
      total_in_words: obj.totals?.total_in_words ?? null,
    },
  };
  for (const u of obj.unreadable_fields ?? []) {
    issues.push({ code: 'UNREADABLE_FIELD', severity: 'warning', field: u, message: `AI không đọc chắc chắn được trường ${u} — kiểm tra bản gốc` });
  }
  return finalize(inv, opts);
}

/** Exact duplicates share the canonical key; suspected duplicates share seller + number + total. Nothing is removed. */
export function findDuplicates(invoices) {
  const out = [];
  const byKey = new Map();
  const bySoft = new Map();
  invoices.forEach((inv, i) => {
    if (!inv.key || inv.key.includes('?')) return;
    (byKey.get(inv.key) ?? byKey.set(inv.key, []).get(inv.key)).push(i);
    const soft = [inv.seller?.tax_code, inv.invoice?.number, inv.totals?.total_payable].join('|');
    (bySoft.get(soft) ?? bySoft.set(soft, []).get(soft)).push(i);
  });
  const exactSets = new Set();
  for (const [key, idx] of byKey) if (idx.length > 1) {
    exactSets.add(idx.join(','));
    // keep the first copy; every later copy carries an error so it is never summed twice
    for (const j of idx.slice(1)) invoices[j].issues.push({ code: 'DUPLICATE_EXACT', severity: 'error', field: 'key', message: `Bản trùng của ${invoices[idx[0]].source?.file} — không cộng vào tổng` });
    out.push({ code: 'DUPLICATE_EXACT', severity: 'error', key, files: idx.map((i) => invoices[i].source?.file), message: `Trùng hóa đơn (cùng MST người bán, mẫu số, ký hiệu, số): ${key}` });
  }
  for (const [key, idx] of bySoft) if (idx.length > 1 && !exactSets.has(idx.join(','))) {
    const keys = new Set(idx.map((i) => invoices[i].key));
    if (keys.size > 1) out.push({ code: 'DUPLICATE_SUSPECTED', severity: 'warning', key, files: idx.map((i) => invoices[i].source?.file), message: `Nghi trùng: cùng người bán, số hóa đơn và tổng tiền nhưng khác ký hiệu/mẫu số — kiểm tra thủ công` });
  }
  return out;
}

export function summarize(invoices, duplicates) {
  const noErr = invoices.filter((i) => !i.issues.some((x) => x.severity === 'error'));
  // adjustment / replacement invoices change another invoice: listed apart, never added to the clean total
  const ok = noErr.filter((i) => !i.invoice?.status_flag);
  const adjustments = noErr.filter((i) => i.invoice?.status_flag);
  const dates = invoices.map((i) => i.invoice?.issue_date).filter(Boolean).sort();
  const byCur = new Map();
  for (const i of ok) {
    if (!i.totals?.total_payable) continue;
    const c = i.invoice?.currency ?? 'VND';
    byCur.set(c, add(byCur.get(c) ?? ZERO, dec(i.totals.total_payable)));
  }
  return {
    files: new Set(invoices.map((i) => i.source?.file)).size,
    invoices: invoices.length,
    invoices_without_errors: noErr.length,
    invoices_with_errors: invoices.length - noErr.length,
    adjustment_or_replacement_for_review: adjustments.map((i) => i.key),
    duplicates_exact: duplicates.filter((d) => d.code === 'DUPLICATE_EXACT').length,
    duplicates_suspected: duplicates.filter((d) => d.code === 'DUPLICATE_SUSPECTED').length,
    period: dates.length ? { from: dates[0], to: dates[dates.length - 1] } : null,
    currency_note: 'Tổng chỉ cộng hóa đơn không lỗi, không phải bản trùng, không phải hóa đơn điều chỉnh/thay thế; tách theo đơn vị tiền (không quy đổi)',
    total_payable_clean_by_currency: Object.fromEntries([...byCur].map(([c, v]) => [c, str(v)])),
  };
}

export const MAX_FILE_BYTES = 5 * 1024 * 1024;

/** One document (XML e-invoice or JSON AI extraction) → invoices[]. `source` must carry `file`; sha256 is added. */
export function readDocument(buf, source, { toleranceVnd = '1', sha256 } = {}) {
  const src = sha256 ? { ...source, sha256: sha256(buf) } : { ...source };
  const fail = (code, message) => [{ schema: SCHEMA, source: src, key: null, invoice: null, seller: null, buyer: null, lines: [], totals: null, method: [], issues: [{ code, severity: 'error', field: null, message }] }];
  if (buf.length > MAX_FILE_BYTES) return fail('FILE_TOO_LARGE', `File lớn hơn ${MAX_FILE_BYTES} byte`);
  const text = buf.toString('utf8').replace(/^\uFEFF/, '');
  if (/\.json$/i.test(src.file ?? '')) {
    let obj;
    try { obj = JSON.parse(text); } catch (e) { return fail('JSON_UNREADABLE', e.message); }
    return (Array.isArray(obj) ? obj : [obj]).map((o) => readExtractedJson(o, src, { toleranceVnd }));
  }
  return readInvoiceXml(text, { ...src, format: 'xml' }, { toleranceVnd });
}
