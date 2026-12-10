# Các kiểm tra của invoice-reader

Mỗi kiểm tra cho ra một `issue` có `code`, `severity` (`error` | `warning` | `info`), `field`, `message`. Hóa đơn có `error` không được cộng vào tổng sạch.

| Mã | Mức | Kiểm tra | Xử lý gợi ý |
|---|---|---|---|
| `MISSING_FIELD` | error | Thiếu MST người bán, ký hiệu, số, ngày lập hoặc tổng thanh toán | Lấy lại file gốc; không tự điền |
| `BAD_DATE` | error | `NLap` không theo `YYYY-MM-DD` hoặc ngày không tồn tại | Kiểm tra file gốc |
| `BAD_NUMBER` | error | Trường số không phải số thập phân | Kiểm tra file gốc |
| `LINE_AMOUNT_MISMATCH` | warning | SL × đơn giá − chiết khấu ≠ thành tiền (dòng hàng hóa, sai số 1 đồng) | Người bán có thể làm tròn khác; xem bản thể hiện |
| `LINES_TOTAL_MISMATCH` | error | Σ thành tiền dòng hàng (trừ dòng chiết khấu thương mại) ≠ tổng tiền chưa thuế | Hỏi người bán / lập biên bản |
| `RATE_TAXABLE_MISMATCH` | error | Σ tiền chịu thuế theo từng thuế suất ≠ tổng tiền chưa thuế | Như trên |
| `RATE_VAT_MISMATCH` | error | Σ tiền thuế theo từng thuế suất ≠ tổng tiền thuế | Như trên |
| `VAT_CALC_MISMATCH` | warning | Tiền chịu thuế × thuế suất ≠ tiền thuế (sai số = số dòng × 1 đồng) | Thường do làm tròn từng dòng |
| `GRAND_TOTAL_MISMATCH` | error | Tổng thanh toán ≠ chưa thuế + thuế (và ≠ chưa thuế + thuế − chiết khấu thương mại) | Hỏi người bán |
| `TAX_CODE_FORMAT` | warning | MST không đúng 10 số hoặc 10-3 số (12 số: có thể là định danh cá nhân) | Đối chiếu chứng từ; skill **không** kiểm tra checksum |
| `FX_RATE_MISSING` | warning | Ngoại tệ nhưng thiếu `TGia` | Lấy tỷ giá theo chính sách của doanh nghiệp |
| `ADJUSTMENT_OR_REPLACEMENT` | warning | Có `TCHDon` (1 thay thế, 2 điều chỉnh) | Đối chiếu hóa đơn gốc trong `related_invoice`; không cộng trùng |
| `DUPLICATE_EXACT` | error | Cùng MST người bán + mẫu số + ký hiệu + số | Giữ bản đầu; không xóa file |
| `DUPLICATE_SUSPECTED` | warning | Cùng người bán + số + tổng nhưng khác ký hiệu/mẫu số | Kiểm tra tay |
| `NO_AUTHORITY_CODE` | info | Không có `MCCQT` | Có thể là hóa đơn không mã; tra cứu cổng trước khi kết luận |
| `UNKNOWN_LINE_NATURE` | warning | `TChat` ngoài 1–5 | Không cộng; kiểm tra tay |
| `UNKNOWN_SPEC_VERSION` | info | `PBan` ngoài 2.0.0–2.1.1 | Thẻ lạ bị bỏ qua |
| `XML_UNREADABLE` | error | XML hỏng | Tải lại file |
| `XML_UNSAFE_REFUSED` | error | Có `DOCTYPE`/`ENTITY` | Không mở; hỏi nguồn gửi |
| `UNREADABLE_FIELD` | warning | AI không đọc chắc trường (PDF/ảnh) | Đối chiếu bản gốc |

## Kiểm tra thủ công (khi không chạy được script)

1. Với mỗi hóa đơn ghi: MST người bán, mẫu số, ký hiệu, số, ngày, tổng chưa thuế, thuế, tổng thanh toán.
2. Cộng thành tiền các dòng hàng (trừ dòng chiết khấu thương mại) → so với tổng chưa thuế.
3. Với từng thuế suất: tiền chịu thuế × thuế suất → so với tiền thuế (cho phép lệch vài đồng do làm tròn).
4. Chưa thuế + thuế → so với tổng thanh toán.
5. Lập khóa MST|mẫu số|ký hiệu|số → tìm trùng.
6. Đánh dấu hóa đơn điều chỉnh/thay thế, ngoại tệ thiếu tỷ giá.
7. Nói rõ: *"kiểm tra do AI làm tay, chưa chạy script"*.

## Nguồn định dạng
- QĐ 1450/QĐ-TCT (2021): cấu trúc `HDon › DLHDon › TTChung / NDHDon › NBan, NMua, DSHHDVu › HHDVu, TToan`, `MCCQT`, `DSCKS`.
- QĐ 1306/QĐ-CT (2025) và QĐ 1233/QĐ-CT (27/08/2026) thay thế lần lượt; thêm `TChat=5`, mã thuế suất `CTTC`, `KTPVDC`, `KTGTT`, `PBan` 2.1.1. Bảng phần tử đầy đủ của QĐ 1233 **chưa đối chiếu** — xem `research/source-notes/vn-einvoice-xml.md`.
