// Result → sheets with Vietnamese headers, plus an optional user column template (to match the
// import file of the user's own accounting software). No vendor template is built in.
import { xlsx } from './_lib/xlsx.mjs';

const HUONG = { 'mua-vao': 'Mua vào', 'ban-ra': 'Bán ra', 'chua-xac-dinh': 'Chưa xác định', 'ngoai-cong-ty': 'Ngoài công ty', 'noi-bo': 'Nội bộ' };
const TRANG_THAI = { sach: 'Sạch', loi: 'Lỗi', trung: 'Trùng', 'dieu-chinh-thay-the': 'Điều chỉnh/thay thế', 'ngoai-cong-ty': 'Ngoài công ty', 'noi-bo': 'Nội bộ' };
const SEV = { error: 'Lỗi', warning: 'Cảnh báo', info: 'Thông tin' };

/** Invoice-level fields a template may use. Value = (invoice) → cell value. */
export const INVOICE_FIELDS = {
  huong: (i) => HUONG[i.direction] ?? '',
  trang_thai: (i) => TRANG_THAI[i.status] ?? '',
  file: (i) => i.source?.file,
  mau_so: (i) => i.invoice?.form_no,
  ky_hieu: (i) => i.invoice?.series,
  so_hoa_don: (i) => i.invoice?.number,
  ngay: (i) => i.invoice?.issue_date,
  mst_nguoi_ban: (i) => i.seller?.tax_code,
  ten_nguoi_ban: (i) => i.seller?.name,
  dia_chi_nguoi_ban: (i) => i.seller?.address,
  mst_nguoi_mua: (i) => i.buyer?.tax_code,
  ten_nguoi_mua: (i) => i.buyer?.name,
  dia_chi_nguoi_mua: (i) => i.buyer?.address,
  mst_doi_tac: (i) => (i.direction === 'ban-ra' ? i.buyer : i.seller)?.tax_code,
  ten_doi_tac: (i) => (i.direction === 'ban-ra' ? i.buyer : i.seller)?.name,
  tien_te: (i) => i.invoice?.currency,
  ty_gia: (i) => i.invoice?.exchange_rate,
  hinh_thuc_thanh_toan: (i) => i.invoice?.payment_method,
  tien_chua_thue: (i) => i.totals?.total_before_tax,
  tien_thue: (i) => i.totals?.total_vat,
  chiet_khau_thuong_mai: (i) => i.totals?.trade_discount,
  tong_thanh_toan: (i) => i.totals?.total_payable,
  ma_cqt: (i) => i.invoice?.tax_authority_code,
  so_hoa_don_goc: (i) => i.invoice?.related_invoice?.number,
};
/** Line-level fields (rows = "dong-hang"); invoice fields are also allowed there. */
export const LINE_FIELDS = {
  stt: (l) => l.line_no,
  tinh_chat: (l) => l.nature_label,
  ma_hang: (l) => l.item_code,
  ten_hang: (l) => l.item_name,
  dvt: (l) => l.unit,
  so_luong: (l) => l.quantity,
  don_gia: (l) => l.unit_price,
  tien_chiet_khau: (l) => l.discount_amount,
  thanh_tien: (l) => l.amount,
  thue_suat: (l) => l.vat_rate,
};
const NUMERIC_FIELDS = new Set(['ty_gia', 'tien_chua_thue', 'tien_thue', 'chiet_khau_thuong_mai', 'tong_thanh_toan', 'so_luong', 'don_gia', 'tien_chiet_khau', 'thanh_tien']);
const DATE_FIELDS = new Set(['ngay']);

const dmy = (iso) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso ?? ''); return m ? `${m[3]}/${m[2]}/${m[1]}` : iso; };

const BANG_KE = [
  ['Hướng', 'huong'], ['Trạng thái', 'trang_thai'], ['Ngày lập', 'ngay'], ['Mẫu số', 'mau_so'], ['Ký hiệu', 'ky_hieu'], ['Số hóa đơn', 'so_hoa_don'],
  ['MST người bán', 'mst_nguoi_ban'], ['Tên người bán', 'ten_nguoi_ban'], ['MST người mua', 'mst_nguoi_mua'], ['Tên người mua', 'ten_nguoi_mua'],
  ['Tiền tệ', 'tien_te'], ['Tỷ giá', 'ty_gia'], ['Tiền chưa thuế', 'tien_chua_thue'], ['Tiền thuế', 'tien_thue'], ['Chiết khấu TM', 'chiet_khau_thuong_mai'],
  ['Tổng thanh toán', 'tong_thanh_toan'], ['Số HĐ gốc (nếu điều chỉnh)', 'so_hoa_don_goc'], ['Mã CQT', 'ma_cqt'], ['File', 'file'],
];
const DONG_HANG = [
  ['Hướng', 'huong'], ['Trạng thái', 'trang_thai'], ['Ngày lập', 'ngay'], ['Ký hiệu', 'ky_hieu'], ['Số hóa đơn', 'so_hoa_don'], ['MST đối tác', 'mst_doi_tac'],
  ['STT', 'stt'], ['Tính chất', 'tinh_chat'], ['Mã hàng', 'ma_hang'], ['Tên hàng', 'ten_hang'], ['ĐVT', 'dvt'], ['Số lượng', 'so_luong'], ['Đơn giá', 'don_gia'],
  ['Tiền chiết khấu', 'tien_chiet_khau'], ['Thành tiền', 'thanh_tien'], ['Thuế suất', 'thue_suat'], ['File', 'file'],
];

function table(name, spec, rows) {
  return { name, columns: spec.map((c) => c[0]), rows, numeric: spec.filter((c) => NUMERIC_FIELDS.has(c[1])).map((c) => c[0]), dates: spec.filter((c) => DATE_FIELDS.has(c[1])).map((c) => c[0]) };
}
const pick = (spec, inv, line) => Object.fromEntries(spec.map(([h, f]) => [h, line && LINE_FIELDS[f] ? LINE_FIELDS[f](line) : INVOICE_FIELDS[f](inv)]));
const DIR_SORT = { 'mua-vao': 0, 'ban-ra': 1, 'chua-xac-dinh': 2, 'noi-bo': 3, 'ngoai-cong-ty': 4 };
export function sortedInvoices(result) {
  const k = (i) => [i.invoice ? 0 : 1, DIR_SORT[i.direction] ?? 9, i.invoice?.issue_date ?? '', i.invoice?.series ?? '', (i.invoice?.number ?? '').padStart(12, '0'), i.source?.file ?? ''];
  return [...result.invoices].sort((a, b) => { const x = k(a); const y = k(b); for (let n = 0; n < x.length; n++) if (x[n] !== y[n]) return x[n] < y[n] ? -1 : 1; return 0; });
}

export function standardSheets(result) {
  const inv = sortedInvoices(result);
  const s = result.summary;
  const tong = [
    ['MST công ty', result.company_tax_code ?? '(chưa nhập)'],
    ['File / mục đã đọc', s.documents_read], ['File bỏ qua', s.files_skipped], ['Số hóa đơn', s.invoices],
    ...Object.entries(s.by_status).map(([k, v]) => [`— ${TRANG_THAI[k]}`, v]),
    ['Kỳ (hóa đơn sạch)', s.period_clean ? `${dmy(s.period_clean.from)} – ${dmy(s.period_clean.to)}` : ''],
    ...Object.entries(s.total_payable_clean).map(([k, v]) => { const [d, c] = k.split('|'); return [`Tổng thanh toán sạch — ${HUONG[d]} (${c})`, v]; }),
    ['Lưu ý', s.note],
  ].map(([a, b]) => ({ 'Mục': a, 'Giá trị': b }));
  const money = ['Tiền chịu thuế', 'Tiền thuế', 'Tiền chưa thuế', 'Tổng thanh toán', 'Số hóa đơn'];
  return [
    { name: 'Tong hop', columns: ['Mục', 'Giá trị'], rows: tong },
    { name: 'Theo thue suat', columns: ['Hướng', 'Tiền tệ', 'Thuế suất', 'Số hóa đơn', 'Tiền chịu thuế', 'Tiền thuế'], numeric: money,
      rows: result.by_rate.map((r) => ({ 'Hướng': HUONG[r.direction], 'Tiền tệ': r.currency, 'Thuế suất': r.rate, 'Số hóa đơn': r.invoices, 'Tiền chịu thuế': r.taxable_amount, 'Tiền thuế': r.vat_amount })) },
    { name: 'Theo thang', columns: ['Hướng', 'Tiền tệ', 'Tháng', 'Số hóa đơn', 'Tiền chưa thuế', 'Tiền thuế', 'Tổng thanh toán'], numeric: money,
      rows: result.by_month.map((r) => ({ 'Hướng': HUONG[r.direction], 'Tiền tệ': r.currency, 'Tháng': r.month, 'Số hóa đơn': r.invoices, 'Tiền chưa thuế': r.total_before_tax, 'Tiền thuế': r.total_vat, 'Tổng thanh toán': r.total_payable })) },
    { name: 'Theo doi tac', columns: ['Hướng', 'Tiền tệ', 'MST đối tác', 'Tên đối tác', 'Số hóa đơn', 'Tiền chưa thuế', 'Tiền thuế', 'Tổng thanh toán'], numeric: money,
      rows: result.by_partner.map((r) => ({ 'Hướng': HUONG[r.direction], 'Tiền tệ': r.currency, 'MST đối tác': r.tax_code, 'Tên đối tác': r.name, 'Số hóa đơn': r.invoices, 'Tiền chưa thuế': r.total_before_tax, 'Tiền thuế': r.total_vat, 'Tổng thanh toán': r.total_payable })) },
    table('Bang ke', BANG_KE, inv.filter((i) => i.invoice).map((i) => pick(BANG_KE, i))),
    table('Dong hang', DONG_HANG, inv.filter((i) => i.invoice).flatMap((i) => i.lines.map((l) => pick(DONG_HANG, i, l)))),
    { name: 'Loi', columns: ['Mức', 'Mã', 'File', 'Hóa đơn', 'Trường', 'Nội dung'], rows: issueRows(result, inv) },
  ];
}

export function issueRows(result, inv = sortedInvoices(result)) {
  const label = (i) => (i.invoice ? `${i.invoice.series ?? '?'}/${i.invoice.number ?? '?'}` : '');
  return [
    ...result.skipped.map((x) => ({ 'Mức': SEV[x.severity], 'Mã': x.code, 'File': x.file, 'Hóa đơn': '', 'Trường': '', 'Nội dung': x.message })),
    ...inv.flatMap((i) => i.issues.map((x) => ({ 'Mức': SEV[x.severity], 'Mã': x.code, 'File': i.source?.file, 'Hóa đơn': label(i), 'Trường': x.field ?? '', 'Nội dung': x.message }))),
    ...result.duplicates.map((d) => ({ 'Mức': SEV[d.severity], 'Mã': d.code, 'File': d.files.join(' | '), 'Hóa đơn': d.key, 'Trường': '', 'Nội dung': d.message })),
  ];
}

/**
 * User template → one sheet. Template JSON:
 * { "ten_sheet": "Mau nhap", "dong": "hoa-don" | "dong-hang",
 *   "chi_lay": { "huong": "mua-vao" | "ban-ra" | ..., "trang_thai": "sach" (mặc định) | "tat-ca" },
 *   "cot": [ { "tieu_de": "Ngày HĐ", "truong": "ngay", "dinh_dang": "dd/mm/yyyy" | "ngay" | "so" | "van-ban" }, { "tieu_de": "Ghi chú", "gia_tri": "cố định" } ] }
 */
export function templateSheet(result, tpl) {
  const errs = [];
  const rowsKind = tpl.dong ?? 'hoa-don';
  if (!['hoa-don', 'dong-hang'].includes(rowsKind)) errs.push(`"dong" phải là "hoa-don" hoặc "dong-hang", nhận "${rowsKind}"`);
  if (!Array.isArray(tpl.cot) || !tpl.cot.length) errs.push('"cot" phải là danh sách cột, ít nhất 1 cột');
  const allowed = rowsKind === 'dong-hang' ? { ...INVOICE_FIELDS, ...LINE_FIELDS } : INVOICE_FIELDS;
  const seen = new Set();
  for (const [n, c] of (tpl.cot ?? []).entries()) {
    if (!c.tieu_de) errs.push(`cột ${n + 1}: thiếu "tieu_de"`);
    else if (seen.has(c.tieu_de)) errs.push(`cột ${n + 1}: tiêu đề "${c.tieu_de}" bị lặp`);
    seen.add(c.tieu_de);
    if (c.truong === undefined && c.gia_tri === undefined) errs.push(`cột ${n + 1}: cần "truong" hoặc "gia_tri"`);
    if (c.truong !== undefined && !allowed[c.truong]) errs.push(`cột ${n + 1}: trường "${c.truong}" không có. Trường dùng được: ${Object.keys(allowed).join(', ')}`);
    if (c.dinh_dang && !['dd/mm/yyyy', 'ngay', 'so', 'van-ban'].includes(c.dinh_dang)) errs.push(`cột ${n + 1}: định dạng "${c.dinh_dang}" không hỗ trợ`);
  }
  const want = tpl.chi_lay ?? {};
  const st = want.trang_thai ?? 'sach';
  if (errs.length) { const e = new Error(`Mẫu cột không hợp lệ:\n- ${errs.join('\n- ')}`); e.code = 'TEMPLATE_INVALID'; throw e; }

  const inv = sortedInvoices(result).filter((i) => i.invoice && (st === 'tat-ca' || i.status === st) && (!want.huong || i.direction === want.huong));
  const units = rowsKind === 'dong-hang' ? inv.flatMap((i) => i.lines.map((l) => [i, l])) : inv.map((i) => [i, null]);
  const rows = units.map(([i, l]) => Object.fromEntries(tpl.cot.map((c) => {
    let v = c.truong !== undefined ? (l && LINE_FIELDS[c.truong] ? LINE_FIELDS[c.truong](l) : INVOICE_FIELDS[c.truong](i)) : c.gia_tri;
    if (c.dinh_dang === 'dd/mm/yyyy') v = dmy(v);
    return [c.tieu_de, v];
  })));
  const fmt = (c) => c.dinh_dang ?? (DATE_FIELDS.has(c.truong) ? 'ngay' : NUMERIC_FIELDS.has(c.truong) ? 'so' : 'van-ban');
  return {
    name: tpl.ten_sheet ?? 'Mau nhap',
    columns: tpl.cot.map((c) => c.tieu_de),
    rows,
    numeric: tpl.cot.filter((c) => fmt(c) === 'so').map((c) => c.tieu_de),
    dates: tpl.cot.filter((c) => fmt(c) === 'ngay').map((c) => c.tieu_de),
  };
}

export function workbook(result, tplSheet = null) {
  return xlsx([...standardSheets(result), ...(tplSheet ? [tplSheet] : [])]);
}
