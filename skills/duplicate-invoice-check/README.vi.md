# Phát hiện hóa đơn trùng / thiếu — `duplicate-invoice-check` (#006)

**Trạng thái:** L2 Tested (đường script) · v0.1.0 · rủi ro R1 (chỉ đọc) · chưa có chuyên gia duyệt (`review_pending`)

## Làm được việc gì?
- Tìm hóa đơn **nhập hai lần** trong sổ (kể cả khi số viết `0000101` và `101`), hóa đơn cùng số nhưng khác tiền, và đơn hàng sàn bị **xuất hai hóa đơn**.
- Đối chiếu **danh sách trên cổng thuế với sổ mua hàng**: khớp, lệch tiền, hóa đơn đã hủy mà vẫn ghi sổ, hóa đơn chưa ghi sổ, hóa đơn trong sổ mà cổng không có — kèm gợi ý khi có vẻ gõ sai ký hiệu/số.
- Giải thích toàn bộ chênh lệch tổng tiền giữa hai danh sách.

**Ai dùng:** kế toán thuế, kế toán mua hàng, kế toán bán hàng đa kênh.
**Mất bao lâu:** hai danh sách mẫu (7 và 8 dòng) dưới 1 giây (máy phát triển). Thời gian tiết kiệm so với làm tay **chưa đo**.

## Chuẩn bị gì?
- Hai file CSV (hoặc hóa đơn XML / ZIP cho một bên). Cần cột Ký hiệu và Số hóa đơn; nên có MST người bán, Tổng tiền, Trạng thái.
- Dữ liệu mẫu: [examples/input](examples/input) — `ds-hoa-don-mua-vao-mau.csv` (kiểu danh sách trên cổng thuế) và `so-mua-hang-mau.csv`, **dữ liệu giả**.

## Dùng ngay
| Cách | Bạn cần | Làm thế nào |
|---|---|---|
| Chat bất kỳ (M0) | ChatGPT / Claude / Gemini có đính kèm file | Dán [PROMPT.md](PROMPT.md), đính kèm hai file |
| Skill trên Claude (M1) | Gói `duplicate-invoice-check-0.1.0.zip`, Claude có Skills + code execution | Tải skill lên Claude; hỏi "đối chiếu danh sách hóa đơn cổng thuế với sổ mua hàng" |
| Máy tính (M1) | Node.js ≥ 22 | `node scripts/check-duplicates.mjs --a examples/input/ds-hoa-don-mua-vao-mau.csv --ten-a "Cổng thuế" --b examples/input/so-mua-hang-mau.csv --ten-b "Sổ mua hàng"` |

## Kết quả nhận được
**`kiem-tra-trung.xlsx`**: *Tong hop*, *Phat hien*, *Doi chieu* — tiền là số, MST giữ số 0, ngày là ô ngày. Đã mở thử bằng Microsoft Excel trên Windows.

Với dữ liệu mẫu: 3 khớp, 1 lệch tiền (10.000 đ), 1 hóa đơn đã hủy vẫn ghi sổ, 2 chỉ có trên cổng, 2 chỉ có trong sổ (một cặp là gõ sai ký hiệu, có gợi ý), 1 hóa đơn nhập trùng. Tổng cổng 10.245.000 đ, tổng sổ 8.825.000 đ, chênh 1.420.000 đ — giải thích hết.

**Tự kiểm tra:** dòng *Chưa giải thích được* = 0; xem từng gợi ý gần khớp trước khi sửa sổ.

## Hạn chế
Tên cột của file tải từ cổng thuế chưa được đối chiếu với tài liệu chính thức (đổi tên cột nếu không nhận ra); không tra cứu cổng; trạng thái đọc theo từ khóa. Danh sách đầy đủ: [manifest.json](manifest.json).

## Nguồn, kiểm thử, góp ý
- Bằng chứng kiểm thử: [`evidence/duplicate-invoice-check/`](../../evidence/duplicate-invoice-check/) · ca kiểm thử: [tests/golden.mjs](tests/golden.mjs)
- Báo lỗi / đề xuất: mở issue trên repo awesome-ke-toan.
