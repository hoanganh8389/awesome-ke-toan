# Phương pháp, cột, mã

## Cột được nhận
Không phân biệt hoa thường, có dấu hay không dấu.

| Ý nghĩa | Các tên được nhận |
|---|---|
| Mẫu số | Ký hiệu mẫu số, Mẫu số, Mẫu số HĐ, KHMSHDon |
| Ký hiệu (bắt buộc) | Ký hiệu hóa đơn, Ký hiệu HĐ, Ký hiệu, KHHDon |
| Số (bắt buộc) | Số hóa đơn, Số HĐ, SHDon |
| Ngày | Ngày lập, Ngày hóa đơn, Ngày HĐ, Ngày lập hóa đơn, Ngày |
| MST người bán | MST người bán, Mã số thuế người bán, MST NCC, MST nhà cung cấp, MST bên bán |
| MST người mua | MST người mua, Mã số thuế người mua, MST khách hàng, MST bên mua |
| Tổng tiền | Tổng tiền thanh toán, Tổng thanh toán, Tổng tiền, Tổng cộng |
| Trạng thái | Trạng thái hóa đơn, Trạng thái, Tính chất hóa đơn, Loại hóa đơn |
| Mã đơn hàng | Mã đơn hàng, Mã đơn, Số đơn hàng, Order ID |
| Số chứng từ | Số chứng từ, Số CT, Chứng từ |

Tên cột trên là các cách viết phổ biến; **chưa đối chiếu** với tiêu đề chính thức của file tải từ cổng hóa đơn điện tử hay từng phần mềm. File có tên cột khác: đổi tên cột trong Excel trước khi chạy.

## Chuẩn hóa khóa
- **MST**: bỏ khoảng trắng và dấu chấm; giữ `-xxx` của chi nhánh.
- **Số hóa đơn**: số thuần thì bỏ số 0 đầu (`0000101` = `101`).
- **Ký hiệu**: viết hoa, bỏ khoảng trắng. Dạng 7 ký tự `1C26TAA` (mẫu số dính ký hiệu) được tách thành mẫu số `1` + ký hiệu `C26TAA` khi cột mẫu số trống hoặc trùng; ghi trong *Ghi chú*.
- **Mẫu số**: bỏ số 0 đầu.

## Trạng thái từ cột Trạng thái
| Từ khóa (không dấu) | Hiểu là |
|---|---|
| "bi thay the" | Hóa đơn đã bị thay thế |
| "huy", "xoa bo" | Hóa đơn đã hủy |
| "dieu chinh", "thay the" | Hóa đơn điều chỉnh / thay thế |
| khác hoặc trống | Bình thường |

## Phát hiện
| Mã | Mức | Ý nghĩa |
|---|---|---|
| `DUPLICATE_EXACT` | Lỗi | Cùng khóa, cùng số tiền, nhiều dòng — nhập trùng |
| `DUPLICATE_KEY_AMOUNT_DIFFERS` | Lỗi | Cùng khóa, khác số tiền — thường là gõ sai số hóa đơn ở một dòng |
| `DUPLICATE_SUSPECTED` | Cảnh báo | Cùng người bán, cùng số, cùng tiền, khác ký hiệu/mẫu số |
| `DUPLICATE_ORDER_REF` | Cảnh báo | Một mã đơn hàng có nhiều hóa đơn bình thường khác nhau |
| `AMOUNT_MISMATCH` | Lỗi | Có ở cả A và B, số tiền lệch quá 1 đồng |
| `BOOKED_CANCELLED` | Lỗi | A ghi đã hủy / bị thay thế, B vẫn có |
| `MISSING_IN_B` / `MISSING_IN_A` | Cảnh báo | Chỉ có ở một bên (kèm gợi ý gần khớp nếu có) |
| `COLUMN_NOT_FOUND` | Lỗi | Thiếu cột Ký hiệu hoặc Số |
| `NO_SELLER_TAX_CODE` | Cảnh báo | Không có cột MST người bán — khóa yếu |
| `BAD_DATE`, `BAD_NUMBER` | Cảnh báo | Ô ngày / tiền không đọc được |

Hóa đơn đã hủy chỉ có ở A không bị báo thiếu ở B (đúng là không được ghi sổ).

## Bất biến
- `every_row_counted_once`: mỗi dòng của A và B nằm đúng một chỗ — hoặc là đại diện trong bảng đối chiếu, hoặc là bản trùng.
- `difference_explained`: Tổng A − Tổng B (không tính bản trùng) = chỉ có ở A − chỉ có ở B + Σ(A − B) của hóa đơn có ở cả hai bên. Dòng *Chưa giải thích được* phải là 0.
