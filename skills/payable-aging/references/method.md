# Phương pháp, cột, mã lỗi

## Cột được nhận {#cot}
Tên cột không phân biệt hoa thường, có dấu hay không dấu.

| Ý nghĩa | Các tên được nhận |
|---|---|
| Mã nhà cung cấp | Mã NCC, Mã nhà cung cấp, Mã người bán, Mã đối tượng, Mã ĐT, Supplier code, Vendor code, Vendor ID |
| Tên nhà cung cấp | Tên NCC, Tên nhà cung cấp, Nhà cung cấp, Tên người bán, Người bán, Tên đối tượng, Supplier, Supplier name, Vendor, Vendor name |
| Ngày | Ngày CT, Ngày chứng từ, Ngày hạch toán, Ngày HĐ, Ngày hóa đơn, Ngày |
| Số chứng từ | Số CT, Số chứng từ, Số HĐ, Số hóa đơn, Chứng từ |
| Diễn giải | Diễn giải, Nội dung |
| Hạn thanh toán | Hạn TT, Hạn thanh toán, Ngày đến hạn, Hạn nợ |
| Phát sinh Nợ / Có | PS Nợ, Phát sinh Nợ, Nợ · PS Có, Phát sinh Có, Có |
| Hóa đơn được trả | HĐ áp dụng, Hóa đơn áp dụng, Thanh toán cho HĐ, Chứng từ đối trừ, Số HĐ đối trừ |
| Số tiền / Đã trả / Còn nợ | Số tiền, Giá trị hóa đơn, Giá trị, Tổng tiền, Tổng thanh toán · Đã trả, Đã thanh toán, Số đã trả · Còn nợ, Còn phải trả, Số còn lại |

Có cả **PS Nợ** và **PS Có** → đọc như sổ chi tiết. Không có, nhưng có *Số tiền* hoặc *Còn nợ* → danh sách hóa đơn còn nợ (số âm = trả thừa / ứng trước). Ngày đọc theo kiểu Việt Nam (ngày trước tháng): `dd/mm/yyyy`, `dd-mm-yyyy`, hoặc `yyyy-mm-dd`. Số tiền: `11.000.000`, `11,000,000`, `(200.000)` đều được.

**Bảng điều khoản** (`--dieu-khoan`): cột *Mã NCC* hoặc *Tên nhà cung cấp* (cùng cách viết như trên) và *Số ngày* (hoặc Số ngày nợ, Hạn nợ (ngày), Hạn nợ, Điều khoản (ngày), Số ngày thanh toán, Payment terms (days), Terms). Số ngày là số nguyên 0–3650; một nhà cung cấp một dòng. Khớp theo mã, nếu không có mã thì theo tên (bỏ dấu, không phân biệt hoa thường).

## Phân bổ khoản trả
1. Khoản trả có *HĐ áp dụng* trùng số chứng từ của một hóa đơn **cùng nhà cung cấp** → trừ hóa đơn đó (tối đa số còn nợ, phần thừa đi tiếp bước 2).
2. Phần còn lại trừ **số dư đầu kỳ trước, rồi hóa đơn cũ nhất trước** theo ngày hóa đơn (FIFO), không phụ thuộc thứ tự dòng hay ngày của khoản trả.
3. Còn thừa sau khi hết hóa đơn → **ứng trước / trả thừa** cho nhà cung cấp đó.

Trên sổ 331: PS Có là tăng nợ; PS Nợ là giảm nợ (trả tiền, trả lại hàng). PS Có âm (trả lại hàng ghi âm) được coi là giảm nợ; PS Nợ âm (hủy phiếu chi) là tăng nợ.

## Tuổi nợ và lịch đến hạn
Số ngày quá hạn = ngày tính − hạn. Hạn lấy theo thứ tự: cột *Hạn TT* → ngày hóa đơn + số ngày của nhà cung cấp trong bảng điều khoản → ngày hóa đơn + `--han-no` → ngày hóa đơn (cảnh báo `NO_DUE_DATE`). Số dư đầu kỳ không có hạn → "không rõ tuổi". Cột *basis* trong chi tiết ghi hạn lấy từ đâu (`han-thanh-toan`, `ngay-hoa-don+30`, `ngay-hoa-don`, `khong-ro`).

| Nhóm | Số ngày quá hạn |
|---|---|
| Chưa đến hạn | ≤ 0 |
| Quá hạn 1–30 / 31–60 / 61–90 | 1–30 / 31–60 / 61–90 |
| Quá hạn 91–180 / 181–365 | 91–180 / 181–365 |
| Quá hạn trên 365 ngày | > 365 |
| Không rõ tuổi | số dư đầu kỳ không có chi tiết hóa đơn |

Phần **chưa đến hạn** chia tiếp theo số ngày còn lại tới hạn (hạn − ngày tính):

| Mốc | Số ngày còn lại |
|---|---|
| Đến hạn trong 7 ngày | 0–7 (0 = đến hạn hôm nay) |
| Đến hạn sau 8–30 ngày | 8–30 |
| Đến hạn sau hơn 30 ngày | > 30 |

Dòng có ngày sau ngày tính bị bỏ qua (`AFTER_AS_OF`). Dòng cộng của chính file ("Tổng cộng", "Cộng", "Tổng", "Total" ở cột mã/tên nhà cung cấp, **không có ngày**) bị bỏ qua (`TOTAL_ROW`); dòng có ngày luôn được tính.

## Bất biến
Với mỗi nhà cung cấp và tổng: **hóa đơn còn nợ − ứng trước = Σ PS Có − Σ PS Nợ** (`invariants.buckets_equal_balance`); **Σ ba mốc sắp đến hạn = nhóm chưa đến hạn** (`invariants.due_next_equal_not_due`). Nếu nhập `--so-du-331`: tổng công nợ ròng phải bằng số đó, lệch → `CONTROL_MISMATCH` (lỗi).

## Mã
| Mã | Mức | Ý nghĩa / xử lý |
|---|---|---|
| `AS_OF_REQUIRED` | Dừng | Thiếu ngày tính tuổi nợ |
| `COLUMN_NOT_FOUND` | Dừng | Không nhận ra dạng file / thiếu cột nhà cung cấp |
| `BAD_TERMS`, `BAD_CONTROL` | Dừng | `--han-no` hoặc `--so-du-331` không hợp lệ |
| `BAD_TERMS_FILE` | Dừng | Bảng điều khoản thiếu cột, số ngày sai, hoặc một nhà cung cấp hai dòng |
| `BAD_DATE`, `BAD_NUMBER` | Lỗi | Dòng bị loại; báo cáo `complete: false` |
| `CONTROL_MISMATCH` | Lỗi | Tổng công nợ khác số dư 331 |
| `NO_DUE_DATE` | Cảnh báo | Hóa đơn không có hạn và không có điều khoản, tính từ ngày hóa đơn |
| `OPENING_UNKNOWN_AGE` | Cảnh báo | Số dư đầu kỳ chưa trả hết, không có chi tiết |
| `APPLY_TO_NOT_FOUND` | Cảnh báo | *HĐ áp dụng* không thấy → trừ FIFO |
| `DUPLICATE_DOC` | Cảnh báo | Số chứng từ lặp trong cùng nhà cung cấp |
| `BAD_DUE_DATE`, `MISSING_DOC` | Cảnh báo | Hạn không đọc được / tăng nợ không có số chứng từ |
| `SUPPLIER_ADVANCE` | Thông tin | Ứng trước / trả thừa cho nhà cung cấp |
| `TERMS_PARTY_UNKNOWN` | Thông tin | Bảng điều khoản có nhà cung cấp không có trong sổ |
| `TOTAL_ROW` | Thông tin | Dòng cộng của file, bỏ qua |
| `AFTER_AS_OF`, `MISSING_SUPPLIER` | Thông tin | Dòng sau ngày tính / dòng không có nhà cung cấp |

Thoát mã 2 (CLI): tham số lạ hoặc hai file, `--out` nằm trong thư mục chứa file đầu vào, không thấy file, hoặc một mã *Dừng*.
