# Kết quả, trạng thái, mã lỗi

## Trạng thái hóa đơn (mỗi hóa đơn đúng một trạng thái)
Xét theo thứ tự; trạng thái đầu tiên khớp được chọn.

| Trạng thái | Khi nào | Cộng vào tổng? |
|---|---|---|
| `trung` | Bản sau của hóa đơn đã có (cùng MST người bán, mẫu số, ký hiệu, số) — `DUPLICATE_EXACT` | Không |
| `loi` | Có ít nhất một vấn đề mức **Lỗi** (sai tổng, thiếu trường, XML hỏng…) | Không |
| `ngoai-cong-ty` | Cả người bán lẫn người mua đều không phải MST công ty | Không |
| `noi-bo` | Người bán và người mua cùng là công ty | Không |
| `dieu-chinh-thay-the` | Hóa đơn điều chỉnh/thay thế (`TCHDon`) | Không — đối chiếu với hóa đơn gốc |
| `sach` | Còn lại | **Có** |

## Hướng
`mua-vao` (người mua là công ty), `ban-ra` (người bán là công ty), `chua-xac-dinh` (không nhập `--mst`). MST chi nhánh `MST-xxx` được tính là của công ty, kèm thông tin `BRANCH_TAX_CODE`.

## Bất biến (`result.json › invariants`)
- `every_invoice_one_status`: mỗi hóa đơn đúng một trạng thái; tổng các trạng thái = số hóa đơn.
- `rate_table_matches_invoice_totals`: với mỗi hướng và đơn vị tiền, tổng "tiền chịu thuế" ở bảng thuế suất = tổng "tiền chưa thuế" của các hóa đơn sạch (sai số ≤ 1 đồng × số hóa đơn).

## Mã chỉ có ở skill này
| Mã | Mức | Ý nghĩa / xử lý |
|---|---|---|
| `NOT_OUR_INVOICE` | Cảnh báo | Hóa đơn không có MST công ty — kiểm tra có tải nhầm, hoặc nhập sai `--mst` |
| `INTERNAL_INVOICE` | Cảnh báo | Bán và mua cùng MST — xem có phải hóa đơn nội bộ giữa các chi nhánh |
| `BRANCH_TAX_CODE` | Thông tin | MST chi nhánh tính là công ty; tách riêng nếu chi nhánh kê khai độc lập |
| `FILE_SKIPPED` | Thông tin | File không phải hóa đơn (`.txt`, `.json` cấu hình…) — bỏ qua |
| `ZIP_UNREADABLE` | Lỗi | Không mở được ZIP (hỏng, không phải ZIP, ZIP64) |
| `ZIP_ENTRY_UNREADABLE` | Lỗi | Một file trong ZIP: có mật khẩu, quá lớn (> 5 MB sau giải nén), sai CRC, kiểu nén lạ |
| `NESTED_ZIP_SKIPPED` | Cảnh báo | ZIP nằm trong ZIP — giải nén lớp ngoài rồi chạy lại |
| `TEMPLATE_INVALID` | Dừng | Mẫu cột sai — xem [template.md](template.md) |

Các mã kiểm tra từng hóa đơn (`LINES_TOTAL_MISMATCH`, `VAT_CALC_MISMATCH`, `DUPLICATE_EXACT`, `ADJUSTMENT_OR_REPLACEMENT`…) giống `invoice-reader`: xem `invoice-reader/references/checks.md` trong repo.

## Giới hạn an toàn khi đọc ZIP
Tối đa 10.000 file trong một ZIP; mỗi file ≤ 5 MB sau giải nén (kiểm tra trên dữ liệu giải nén thật, không tin con số khai trong ZIP); tổng ≤ 500 MB. ZIP không bao giờ được giải nén ra đĩa.

## Tổng hợp
- *Theo thue suat*: hướng × đơn vị tiền × thuế suất → số hóa đơn, tiền chịu thuế, tiền thuế (lấy từ bảng thuế suất `THTTLTSuat` của hóa đơn; hóa đơn không có bảng này gom vào dòng "(không có bảng thuế suất)").
- *Theo thang*: theo tháng của ngày lập.
- *Theo doi tac*: người bán (mua vào) hoặc người mua (bán ra); khách không có MST gom vào "(không có MST)". Sắp xếp theo tổng thanh toán giảm dần.
