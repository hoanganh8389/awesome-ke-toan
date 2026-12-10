# Đối soát tiền sàn — `ecommerce-settlement-recon` (#046)

**Trạng thái:** L2 Tested (đường script) · v0.1.0 · rủi ro R1 (chỉ đọc) · chưa có chuyên gia duyệt (`review_pending`)

## Làm được việc gì?
Bán trên sàn thì tiền không về thẳng tài khoản. Sàn trừ phí, thuế, giảm giá, hoàn tiền theo từng đơn, giữ tiền trong ví, rồi shop mới rút về ngân hàng. Cuối tháng khó trả lời: sàn trả đúng chưa, còn bao nhiêu tiền nằm ở sàn, tiền rút đã về chưa. Skill đọc báo cáo thu nhập của từng sàn (không sửa) và:
- **kiểm từng đơn**: tiền sàn trả = doanh thu − giảm giá shop − hoàn − phí − thuế. Shopee ghi khoản trừ là số âm, TikTok ghi số dương: skill tự nhận theo dấu chiếm đa số của từng cột;
- **so với danh sách đơn của shop**: đơn chưa được trả (kèm số ngày), đơn sàn trả mà sổ không có, đơn hủy vẫn được trả, đơn sàn đã hoàn mà sổ còn ghi hoàn thành, lệch tiền hàng;
- **phân loại hoàn**: trả hàng hoàn đủ / hoàn một phần / hoàn không trả hàng / sàn trừ lại sau khi đã trả;
- **cộng phí và thuế** theo kênh × loại phí × tháng, giữ đúng tên cột của sàn;
- **ví sàn**: đầu kỳ + sàn trả − rút = cuối kỳ;
- **rút tiền ↔ sao kê**: mỗi lần rút có tiền về cùng số tiền trong vài ngày không; tiền về có tên sàn mà không khớp lần rút nào.

Skill **không có biểu phí hay thuế suất, không hạch toán, không gọi API của sàn**.

- **Ai dùng:** kế toán, dịch vụ kế toán, chủ shop online, chủ chuỗi bán đa kênh.
- **Mất bao lâu:** mẫu 2 sàn chạy dưới 1 giây (máy phát triển). Thời gian tiết kiệm so với làm tay **chưa đo**.

## Chuẩn bị gì?
- Báo cáo thu nhập / quyết toán theo đơn của từng sàn, dạng `.csv` (báo cáo `.xlsx` thì lưu lại dạng CSV).
- Không bắt buộc:
  - danh sách đơn của shop (từ phần mềm bán hàng);
  - các lần rút tiền khỏi ví sàn;
  - số dư ví đầu / cuối kỳ;
  - sao kê tài khoản nhận tiền — nên chuẩn hóa trước bằng [bank-statement-reader (#051)](../bank-statement-reader).
- Mẫu: [examples/input](examples/input). Mọi mã đơn, số tiền, số tài khoản là giả. Tên cột theo kiểu phổ biến, **không phải** file xuất thật của sàn nào.

## Dùng ngay
| Cách | Bạn cần | Làm thế nào |
|---|---|---|
| Chat bất kỳ | ChatGPT / Claude / Gemini có đính kèm file | Dán [PROMPT.md](PROMPT.md) |
| Skill trên Claude (M0) | Gói `ecommerce-settlement-recon-0.1.0.zip`, Claude có Skills | Hỏi "đối soát tiền sàn tháng này" |
| Máy tính | Node.js ≥ 22 | Lệnh bên dưới |

```
node scripts/settlement-recon.mjs --san Shopee=examples/input/shopee-thu-nhap-11-2026.csv --san TikTok=examples/input/tiktok-statement-11-2026.csv --don examples/input/don-hang-11-2026.csv --rut examples/input/rut-tien-11-2026.csv --vi examples/input/vi-san-11-2026.csv --sao-ke examples/input/sao-ke-chuan-0000000001.csv
```

## Kết quả nhận được
**`doi-soat-tien-san.xlsx`** gồm các sheet:
- *Tong hop*;
- *Kenh*;
- *Don*: từng đơn, các khoản, loại hoàn;
- *Chua duoc tra*;
- *Phi*;
- *Rut tien*: lần rút ↔ dòng sao kê;
- *Van de*: có cột Người xử lý;
- *Kiem tra*: kiểm tra nào đã chạy.

Kèm `result.json`. Đã mở thử bằng Microsoft Excel trên Windows.

Với mẫu: **2 sàn, 10 đơn được trả, tổng 890.300; 2 đơn chưa được trả (S7 130.000 sau 5 ngày, T5 70.000).**

| Sàn | Sàn trả | Phí | Thuế | Đã rút | Ví cuối kỳ |
|---|---|---|---|---|---|
| Shopee | 716.800 | 77.100 | 12.100 | 642.800 | 74.000 — khớp |
| TikTok | 173.500 | 42.300 | 4.200 | 223.500 | tính 10.000 ≠ sàn ghi 15.000 — **lỗi** |

Các vấn đề skill tìm ra trong mẫu:
- **Lỗi:** đơn S5 sàn trả 145.000, tính theo các cột ra 154.000 (lệch −9.000). Khoản này nằm ở cột "Điều chỉnh" mà skill không tự tính; cột đó được báo riêng.
- Đơn S5 và T4 sàn đã hoàn, sổ vẫn ghi hoàn thành.
- T3 sổ ghi hủy mà sàn vẫn trả.
- S6 sàn trả nhưng sổ không có.
- S4 lệch tiền hàng.
- Một khoản tiền về có chữ SHOPEE không khớp lần rút nào.
- Ba lần rút đều đã tìm thấy tiền về trên sao kê.

## Hạn chế
- Nhận cột theo tên phổ biến ([danh sách](references/method.md#cot)); **chưa thử với file thật của sàn**. Cột số không nhận ra (vd "Điều chỉnh", "Trợ giá sàn") được báo, không tự tính: muốn tính là phí thì đổi tên cột bắt đầu bằng "Phí".
- Chỉ đọc CSV. Không kiểm tỷ lệ thuế sàn khấu trừ, không đọc hóa đơn phí của sàn.
- Không gợi ý tài khoản hạch toán.
