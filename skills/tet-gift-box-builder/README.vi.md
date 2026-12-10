# Lập giỏ quà Tết — `tet-gift-box-builder` (#033)

**Trạng thái:** L2 Tested (đường script) · v0.1.0 · rủi ro R1 (kế hoạch, không ghi gì) · `review_pending`

## Làm được việc gì?
Thiết kế giỏ quà từ hàng đang có: giá vốn mỗi giỏ, làm được tối đa bao nhiêu giỏ, mặt hàng nào là nút thắt, cần nhập thêm gì và bao nhiêu tiền để đạt mục tiêu, nên bán giá nào để giữ biên lãi, biên thay đổi ra sao khi giá vốn biến động, và nhiều loại giỏ dùng chung hàng có đủ không.

**Ai dùng:** chủ cửa hàng, chủ chuỗi bán lẻ, kế toán kho, mua hàng.
**Mất bao lâu:** script chạy dưới 1 giây với dữ liệu mẫu. Thời gian tiết kiệm **chưa đo**.

## Chuẩn bị gì?
File tồn kho (mã, tên, ĐVT, tồn, giá vốn) và công thức từng giỏ. Dữ liệu mẫu: [examples/input](examples/input).

## Dùng ngay
| Cách | Làm thế nào |
|---|---|
| Chat bất kỳ (M0) | Dán [PROMPT.md](PROMPT.md), đính kèm file tồn kho |
| Skill trên Claude (M1) | Tải `tet-gift-box-builder.zip` từ Releases, tải lên Claude, mô tả giỏ bằng lời |
| Máy tính (M1) | `node scripts/build-giftbox.mjs ton-kho.csv cong-thuc.json --out ket-qua` |

## Kết quả mẫu (dữ liệu tổng hợp)
Giỏ An Khang: giá vốn **1.036.575 đ**, tối đa **18 giỏ** (nút thắt: rượu vang), mục tiêu 40 giỏ thiếu 22 chai (4 thùng, ~13,2 triệu), giá đề xuất **1.493.000 đ** gồm VAT 8% do người dùng nhập, biên thực 25,02%. Cách tính từng bước: [references/method.md](references/method.md).

## Hạn chế
Giá vốn lấy từ file, không tự tính lại; không xác định thuế suất hay chính sách khuyến mại. Hệ sinh thái Bizcity chưa có BOM/chứng từ lắp ráp — lắp ráp thật cần kế toán cấu hình. Xem [manifest.json](manifest.json).

## Bước tiếp theo
Combo bán (#031), định mức có phiên bản (#032), lắp ráp/tháo bộ (#039), phân tích chi phí khuyến mại (#035).

Bằng chứng: [`evidence/tet-gift-box-builder/`](../../evidence/tet-gift-box-builder/) · ca kiểm thử: [tests/golden.mjs](tests/golden.mjs)
