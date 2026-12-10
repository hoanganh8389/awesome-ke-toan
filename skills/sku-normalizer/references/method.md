# Phương pháp, cột, mã

## Cột được nhận
| Ý nghĩa | Các tên được nhận |
|---|---|
| Mã hàng (bắt buộc) | Mã hàng, Mã hàng hóa, Mã SP, Mã sản phẩm, SKU, SKU phân loại, SKU sản phẩm, Mã vật tư |
| Tên hàng (bắt buộc) | Tên hàng, Tên hàng hóa, Tên sản phẩm, Tên SP, Tên vật tư |
| Đơn vị tính | ĐVT, Đơn vị tính, Đơn vị |
| Mã vạch | Mã vạch, Barcode, EAN, GTIN |

Các cột khác (giá, ghi chú…) bị bỏ qua. Tên cột chưa đối chiếu với file xuất chính thức của từng phần mềm — đổi tên cột nếu không nhận ra.

## Chuẩn hóa
- **Mã**: bỏ dấu tiếng Việt, bỏ khoảng trắng, gạch, gạch dưới, chấm; viết hoa. `SP-001`, `sp 001` → `SP001`. **Giữ** số 0: `SP01` ≠ `SP1`.
- **Tên**: bỏ dấu, chữ thường, bỏ dấu câu; số dính đơn vị: `500 g` → `500g`, `500 ml` → `500ml`.
- **Mã vạch**: chỉ nhận GTIN 8/12/13/14 chữ số có số kiểm tra đúng (GS1 mod 10); sai → cảnh báo `BAD_BARCODE` và không dùng để khớp.

## Thứ tự khớp (dừng ở bước đầu tiên có kết quả)
| Bước | Cách | Độ tin cậy |
|---|---|---|
| 1 | Ánh xạ đã duyệt (`--da-duyet`) | đã duyệt |
| 2 | Mã vạch giống | cao |
| 3 | Mã giống hệt | cao |
| 4 | Mã giống sau chuẩn hóa | trung bình |
| 5 | Tên + ĐVT giống sau chuẩn hóa (kênh không có ĐVT: chỉ tên) | thấp |

Một ứng viên → *cần duyệt*. Nhiều ứng viên → *nhiều ứng viên — chọn tay*. Không có → *chưa khớp*, kèm tối đa 3 gợi ý có độ giống tên (Jaccard theo từ) ≥ 0,6.

## Phát hiện
| Mã | Mức | Ý nghĩa |
|---|---|---|
| `SAME_CODE_DIFFERENT_ITEMS` | Lỗi | Một mã dùng cho nhiều mặt hàng khác tên |
| `DUPLICATE_CODE` | Lỗi | Một mã lặp nhiều dòng cùng tên |
| `BARCODE_CONFLICT` | Lỗi | Một mã vạch gắn cho nhiều mã hàng |
| `CODE_COLLISION_AFTER_NORMALIZE` | Cảnh báo | Mã khác nhau nhưng giống khi bỏ dấu cách / gạch / hoa thường |
| `SAME_NAME_DIFFERENT_CODES` | Cảnh báo | Cùng tên + ĐVT, khác mã — có thể tạo hai lần |
| `UNIT_MISMATCH` | Cảnh báo | Ánh xạ khớp nhưng ĐVT khác — cần hệ số quy đổi |
| `MANY_TO_ONE` | Thông tin | Nhiều mã kênh trỏ một mã chuẩn |
| `BAD_BARCODE`, `MISSING_CODE` | Cảnh báo | Mã vạch sai số kiểm tra / dòng không có mã |
| `STALE_MAPPING` | Lỗi | Ánh xạ đã duyệt trỏ tới mã chuẩn không còn |
| `COLUMN_NOT_FOUND`, `MAPPING_COLUMNS` | Lỗi | Thiếu cột |

## File ánh xạ đã duyệt
Chính là `anh-xa.csv` của lần chạy trước. Cần cột *Kênh*, *Mã kênh*, *Mã chuẩn*, *Trạng thái*; dòng có trạng thái `đã duyệt` (hoặc `duyệt`, `x`, `ok`) được dùng.

## Bất biến
Mỗi mã kênh có đúng một dòng trong bảng ánh xạ, với đúng một trạng thái.
