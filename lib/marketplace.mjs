// Marketplace order / income report basics shared by ecommerce-profit-analyzer (#050) and ecommerce-settlement-recon (#046).
// Canonical copy: lib/marketplace.mjs. No fee schedule here: fees and taxes are whatever columns the file has.

/** Column names seen in marketplace income reports and POS exports. */
export const MARKET_ALIASES = {
  order: ['Mã đơn hàng', 'Mã đơn', 'Số đơn', 'ID đơn hàng', 'Order ID', 'Order No'],
  date: ['Ngày hoàn thành', 'Ngày đặt hàng', 'Ngày bán', 'Ngày', 'Order date', 'Created time'],
  sku: ['SKU phân loại hàng', 'Mã SKU', 'SKU', 'Seller SKU', 'Mã hàng', 'Mã sản phẩm'],
  name: ['Tên sản phẩm', 'Tên hàng', 'Product name'],
  qty: ['Số lượng', 'SL', 'Quantity'],
  gross: ['Doanh thu trước giảm giá', 'Tổng tiền hàng', 'Thành tiền', 'Doanh thu', 'Giá bán', 'Gross sales', 'Subtotal before discount'],
  discount: ['Mã giảm giá của Shop', 'Giảm giá người bán', 'Giảm giá của shop', 'Giảm giá', 'Chiết khấu', 'Seller discount'],
  refund: ['Hoàn tiền', 'Số tiền hoàn', 'Tiền hoàn', 'Refund', 'Refund amount'],
  return_qty: ['Số lượng trả', 'SL trả', 'Số lượng hoàn', 'SL hoàn', 'Returned quantity'],
  settlement: ['Tiền sàn trả', 'Số tiền quyết toán', 'Tổng tiền quyết toán', 'Thực nhận', 'Số tiền thực nhận', 'Settlement amount'],
};
/** A column is a fee when its folded name starts with "phi", or says fee / commission / hoa hong. */
export const isFee = (f) => /^phi\b/.test(f) || /\bfee\b/.test(f) || /commission|hoa hong/.test(f);
/** A column is a tax when its folded name starts with "thue", or says tax / vat. */
export const isTax = (f) => /^thue\b/.test(f) || /\b(tax|vat)\b/.test(f);

/** Sign convention of an amount column: the dominant sign means "cost / deduction". */
export function signOf(values, column, channel, issues) {
  const nz = values.filter((v) => v !== null && v !== 0n);
  const neg = nz.filter((v) => v < 0n).length;
  const s = neg > nz.length - neg ? -1n : 1n;
  if (neg && neg !== nz.length) issues.push({ code: 'SIGN_MIXED', severity: 'warning', message: `${channel} · cột "${column}": có cả số âm và số dương — số ngược dấu được hiểu là khoản hoàn lại (giảm chi phí)` });
  return s;
}
