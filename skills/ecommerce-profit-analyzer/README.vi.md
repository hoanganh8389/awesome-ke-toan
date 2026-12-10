# Lãi thật theo SKU / kênh — `ecommerce-profit-analyzer` (#050)

**Trạng thái:** L2 Tested (đường script) · v0.1.0 · rủi ro R1 (chỉ đọc) · chưa có chuyên gia duyệt (`review_pending`)

## Làm được việc gì?
Bán trên Shopee, TikTok Shop và cửa hàng cùng lúc, doanh số cao chưa chắc đã lãi. Đưa vào file đơn hàng của từng kênh, file giá vốn và chi phí quảng cáo. Bạn nhận lại **lãi thật của từng mã hàng trên từng kênh**, sau giảm giá, hoàn tiền, phí sàn, giá vốn và quảng cáo. Kèm theo:
- danh sách mã lỗ, đơn lỗ;
- kiểm tra tiền sàn trả có khớp không.

- **Ai dùng:** chủ shop online / chuỗi bán lẻ đa kênh, kế toán quản trị.
- **Mất bao lâu:** file mẫu 3 kênh, 11 đơn chạy dưới 1 giây (máy phát triển). Thời gian tiết kiệm so với làm tay **chưa đo**.

## Chuẩn bị gì?
- Mỗi kênh một file CSV dòng đơn hàng: mã SKU, số lượng, doanh thu. Nên có thêm các cột phí, giảm giá, hoàn tiền, tiền sàn trả.
- File giá vốn: mã hàng, giá vốn.
- File chi phí kênh (quảng cáo, đóng gói, phần mềm), nếu có.
- File Excel: lưu thành *CSV UTF-8* trước.
- Dữ liệu mẫu trong [examples/input/](examples/input/). Đây là đơn giả, **không phải dữ liệu thật** của Shopee hay TikTok.

## Dùng ngay
| Cách | Bạn cần | Làm thế nào |
|---|---|---|
| Chat bất kỳ (M0) | ChatGPT / Claude / Gemini có đính kèm file | Dán [PROMPT.md](PROMPT.md) |
| Skill trên Claude (M1) | Gói `ecommerce-profit-analyzer-0.1.0.zip`, Claude có Skills + code execution | Tải skill lên; hỏi "tính lãi thật theo mã và kênh từ các file này" |
| Máy tính (M1) | Node.js ≥ 22 | Lệnh bên dưới |

```
node scripts/profit-report.mjs --kenh Shopee=examples/input/shopee-thu-nhap-mau.csv --kenh TikTok=examples/input/tiktok-don-hang-mau.csv --kenh "Cửa hàng=examples/input/cua-hang-mau.csv" --gia-von examples/input/gia-von-mau.csv --chi-phi examples/input/chi-phi-kenh-mau.csv
```

## Kết quả nhận được
**`lai-theo-kenh.xlsx`** gồm các sheet *Tong hop*, *Theo kenh*, *Theo SKU*, *Don lo*, *Phi san*, *Chi phi kenh*, *Loi*. Tiền là số, cộng được trong Excel. Đã mở thử bằng Microsoft Excel trên Windows.

Với dữ liệu mẫu (doanh thu thuần 1.850.000 đ):

| Kênh | Lãi sau chi phí kênh |
|---|---|
| Cửa hàng | **+275.000 đ** |
| TikTok | **−16.300 đ** |
| Shopee | **−19.200 đ**, chưa đủ vì 1 mã thiếu giá vốn |

- Kẹo dừa lỗ trên cả hai sàn.
- Một đơn Shopee có tiền sàn trả lệch 1.000 đ.

**Tự kiểm tra:**
- Xem sheet *Loi* trước, nhất là mã thiếu giá vốn và tiền sàn trả lệch.
- Đọc mục *Giả định* (cách chia chi phí kênh).
- Chọn 1–2 đơn so với file sàn.

## Hạn chế
- Chỉ đọc CSV.
- Tên cột sàn được dò theo danh sách, **chưa kiểm thử với file xuất thật** của Shopee / TikTok / Lazada.
- Không tách thuế GTGT.
- Chi phí kênh chia cho từng mã là giả định.

Danh sách đầy đủ: [manifest.json](manifest.json).

## Bước tiếp theo
- Chuẩn hóa mã sàn → mã kế toán (#022).
- Kiểm tra giá vốn (#066).
- Đối chiếu thuế sàn khấu trừ thay (#103).

## Nguồn, kiểm thử, góp ý
- Công thức và mã lỗi: [references/method.md](references/method.md)
- Bằng chứng kiểm thử: [`evidence/ecommerce-profit-analyzer/`](../../evidence/ecommerce-profit-analyzer/)
- Các ca kiểm thử: [tests/golden.mjs](tests/golden.mjs)
- Báo lỗi / đề xuất: mở issue trên repo awesome-ke-toan.
