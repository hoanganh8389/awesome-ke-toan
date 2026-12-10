# Phương pháp, cột, mã lỗi

## Cột được nhận {#cot}
Tên cột không phân biệt hoa thường, có dấu hay không dấu.

| Ý nghĩa | Các tên được nhận |
|---|---|
| Mã khách | Mã KH, Mã khách hàng, Mã khách, Mã đối tượng, Mã ĐT |
| Tên khách | Tên KH, Tên khách hàng, Tên khách, Tên đối tượng, Khách hàng |
| Ngày | Ngày CT, Ngày chứng từ, Ngày hạch toán, Ngày HĐ, Ngày hóa đơn, Ngày |
| Số chứng từ | Số CT, Số chứng từ, Số HĐ, Số hóa đơn, Chứng từ |
| Diễn giải | Diễn giải, Nội dung |
| Hạn thanh toán | Hạn TT, Hạn thanh toán, Ngày đến hạn, Hạn nợ |
| Phát sinh Nợ / Có | PS Nợ, Phát sinh Nợ, Nợ · PS Có, Phát sinh Có, Có |
| Hóa đơn được thu | HĐ áp dụng, Hóa đơn áp dụng, Thanh toán cho HĐ, Chứng từ đối trừ, Số HĐ đối trừ |
| Số tiền / Đã thu / Còn nợ | Số tiền, Giá trị hóa đơn, Giá trị, Tổng tiền, Tổng thanh toán · Đã thu, Đã thanh toán · Còn nợ, Còn phải thu, Số còn lại |

Có cả **PS Nợ** và **PS Có** → đọc như sổ chi tiết. Không có, nhưng có *Số tiền* hoặc *Còn nợ* → danh sách hóa đơn còn nợ. Ngày đọc theo kiểu Việt Nam (ngày trước tháng): `dd/mm/yyyy`, `dd-mm-yyyy`, hoặc `yyyy-mm-dd`. Số tiền: `11.000.000`, `11,000,000`, `(200.000)` đều được.

## Phân bổ khoản thu
1. Khoản thu có *HĐ áp dụng* trùng số chứng từ của một hóa đơn **cùng khách** → trừ hóa đơn đó (tối đa số còn nợ, phần thừa đi tiếp bước 2).
2. Phần còn lại trừ **số dư đầu kỳ trước, rồi hóa đơn cũ nhất trước** (FIFO), không phụ thuộc ngày của khoản thu.
3. Còn thừa sau khi hết hóa đơn → **trả trước / trả thừa** của khách đó.

PS Nợ âm (giảm giá, trả lại ghi âm) được coi là giảm nợ; PS Có âm (hủy phiếu thu) là tăng nợ.

## Tuổi nợ
Số ngày quá hạn = ngày tính − hạn. Hạn lấy theo thứ tự: cột *Hạn TT* → ngày hóa đơn + `--han-no` → ngày hóa đơn (cảnh báo `NO_DUE_DATE`). Số dư đầu kỳ không có hạn → "không rõ tuổi".

| Nhóm | Số ngày quá hạn |
|---|---|
| Chưa đến hạn | ≤ 0 |
| Quá hạn 1–30 / 31–60 / 61–90 | 1–30 / 31–60 / 61–90 |
| Quá hạn 91–180 / 181–365 | 91–180 / 181–365 |
| Quá hạn trên 365 ngày | > 365 |
| Không rõ tuổi | số dư đầu kỳ không có chi tiết hóa đơn |

Dòng có ngày sau ngày tính bị bỏ qua (`AFTER_AS_OF`).

## Bất biến
Với mỗi khách và tổng: **hóa đơn còn nợ − trả trước = Σ PS Nợ − Σ PS Có** (`invariants.buckets_equal_balance`). Nếu nhập `--so-du-131`: tổng công nợ ròng phải bằng số đó, lệch → `CONTROL_MISMATCH` (lỗi).

## Mã
| Mã | Mức | Ý nghĩa / xử lý |
|---|---|---|
| `AS_OF_REQUIRED` | Dừng | Thiếu ngày tính tuổi nợ |
| `COLUMN_NOT_FOUND` | Dừng | Không nhận ra dạng file / thiếu cột khách |
| `BAD_TERMS`, `BAD_CONTROL` | Dừng | `--han-no` hoặc `--so-du-131` không hợp lệ |
| `BAD_DATE`, `BAD_NUMBER` | Lỗi | Dòng bị loại; báo cáo `complete: false` |
| `CONTROL_MISMATCH` | Lỗi | Tổng công nợ khác số dư 131 |
| `NO_DUE_DATE` | Cảnh báo | Hóa đơn không có hạn, tính từ ngày hóa đơn |
| `OPENING_UNKNOWN_AGE` | Cảnh báo | Số dư đầu kỳ chưa thu hết, không có chi tiết |
| `APPLY_TO_NOT_FOUND` | Cảnh báo | *HĐ áp dụng* không thấy → trừ FIFO |
| `DUPLICATE_DOC` | Cảnh báo | Số chứng từ lặp trong cùng khách |
| `BAD_DUE_DATE`, `MISSING_DOC` | Cảnh báo | Hạn không đọc được / tăng nợ không có số chứng từ |
| `CUSTOMER_ADVANCE` | Thông tin | Khách trả trước / trả thừa |
| `TOTAL_ROW` | Thông tin | Dòng cộng của file ("Tổng cộng", "Cộng", "Tổng", "Total" ở cột khách, không có ngày) — bỏ qua; dòng có ngày luôn được tính |
| `AFTER_AS_OF`, `MISSING_CUSTOMER` | Thông tin | Dòng sau ngày tính / dòng không có khách (thường là dòng cộng) |
