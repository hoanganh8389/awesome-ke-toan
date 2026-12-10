# Chuẩn hóa mã SKU — `sku-normalizer` (#022)

**Trạng thái:** L2 Tested (đường script) · v0.1.0 · rủi ro R1 (chỉ đọc, ánh xạ cần duyệt) · chưa có chuyên gia duyệt (`review_pending`)

## Làm được việc gì?
- Tìm lỗi danh mục hàng: một mã cho nhiều hàng, một mã vạch gắn nhiều mã, `SP-001` và `sp001` cùng tồn tại, một mặt hàng tạo hai lần, mã vạch gõ sai.
- Lập **bảng ánh xạ** mã hàng của POS / sàn sang mã của phần mềm kế toán: khớp theo mã vạch, mã, mã đã chuẩn hóa, tên; báo khác đơn vị tính; gợi ý khi chưa khớp.
- Vòng duyệt: bạn duyệt trong file CSV, lần chạy sau giữ nguyên các dòng đã duyệt.

**Ai dùng:** chuyên gia setup bán lẻ, kế toán kho, chủ chuỗi cửa hàng.
**Mất bao lâu:** danh mục mẫu (8 + 7 mặt hàng) dưới 1 giây (máy phát triển). Thời gian tiết kiệm so với làm tay **chưa đo**.

## Chuẩn bị gì?
- Danh mục hàng hóa xuất từ phần mềm kế toán (chuẩn) và từ POS / sàn (kênh), lưu CSV UTF-8.
- Dữ liệu mẫu: [examples/input](examples/input) — `danh-muc-ke-toan-mau.csv`, `kiotviet-hang-hoa-mau.csv` (**dữ liệu giả**, tên kênh chỉ để minh họa, không phải file xuất thật của phần mềm đó).

## Dùng ngay
| Cách | Bạn cần | Làm thế nào |
|---|---|---|
| Chat bất kỳ (M0) | ChatGPT / Claude / Gemini có đính kèm file | Dán [PROMPT.md](PROMPT.md), đính kèm các danh mục |
| Skill trên Claude (M1) | Gói `sku-normalizer-0.1.0.zip`, Claude có Skills + code execution | Tải skill lên Claude; hỏi "ánh xạ mã hàng POS sang danh mục kế toán" |
| Máy tính (M1) | Node.js ≥ 22 | `node scripts/normalize-sku.mjs --chuan examples/input/danh-muc-ke-toan-mau.csv --kenh KiotViet=examples/input/kiotviet-hang-hoa-mau.csv` |

## Kết quả nhận được
**`chuan-hoa-sku.xlsx`** (*Tong hop*, *Anh xa*, *Phat hien*) và **`anh-xa.csv`** để duyệt.

Với dữ liệu mẫu: 4 mã kênh khớp một ứng viên (2 theo mã vạch, 1 theo mã sau chuẩn hóa, 1 theo tên), 1 mã có hai ứng viên, 2 chưa khớp (1 có gợi ý); 1 cảnh báo khác ĐVT (Thùng ↔ Chai); trong danh mục chuẩn có `HH006`/`HH-006` trùng và một mã vạch sai số kiểm tra.

**Tự kiểm tra:** duyệt từng dòng *thấp* và *trung bình*; mọi dòng khác ĐVT phải có hệ số quy đổi trước khi dùng.

## Hạn chế
Chỉ CSV; so tên theo từ (không hiểu từ đồng nghĩa); không đọc biến thể lồng nhau của sàn. Danh sách đầy đủ: [manifest.json](manifest.json).

## Nguồn, kiểm thử, góp ý
- Bằng chứng kiểm thử: [`evidence/sku-normalizer/`](../../evidence/sku-normalizer/) · ca kiểm thử: [tests/golden.mjs](tests/golden.mjs)
- Báo lỗi / đề xuất: mở issue trên repo awesome-ke-toan.
