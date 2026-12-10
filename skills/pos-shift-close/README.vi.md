# Chốt ca POS — `pos-shift-close` (#101)

**Trạng thái:** L2 Tested (đường script) · v0.1.0 · rủi ro R1 (chỉ đọc) · chưa có chuyên gia duyệt (`review_pending`)

## Làm được việc gì?
Cuối ca, thu ngân đếm tiền và nộp quỹ. Hôm sau kế toán mới đối chiếu bằng Excel, và các lỗi thường gặp là:
- thu ngân ghi nhầm hình thức thanh toán (khách chuyển khoản mà ghi tiền mặt, hoặc ngược lại);
- thừa / thiếu quỹ;
- QR chuyển vào tài khoản cá nhân;
- quẹt thẻ mà không ghi trên POS.

Skill đọc giao dịch POS (không sửa) và:
- **lập bảng chốt ca** theo cửa hàng × ngày × ca × phương thức: tiền mặt, chuyển khoản / QR, thẻ, ví, phiếu quà tặng, công nợ. Phương thức lạ được báo, không tính là tiền mặt;
- **kiểm tiền mặt**: đầu ca + tiền mặt bán (trừ trả hàng) + thu khác − chi khác so với tiền đếm; nộp quỹ so với tiền đếm − để lại két. Chênh lệch có lý do được ghi riêng;
- **kiểm chuyển khoản / QR**: từng lần trả có khoản tiền về trên sao kê không;
- **gợi ý ghi sai phương thức**: thừa tiền mặt đúng bằng một khoản chuyển khoản không thấy về, hoặc thiếu tiền mặt đúng bằng một khoản tiền về chưa gắn hóa đơn;
- **kiểm thẻ**: tổng thẻ trên POS so với báo cáo máy thẻ theo cửa hàng × ngày;
- **kiểm hóa đơn**: tổng các lần trả = tổng hóa đơn; hóa đơn hủy mà đã nhận chuyển khoản / thẻ.

Skill **không ghi sổ, không sửa POS**.

- **Ai dùng:** kế toán cửa hàng / chuỗi, quản lý cửa hàng, chủ shop.
- **Mất bao lâu:** mẫu 2 cửa hàng, 3 ca chạy dưới 1 giây (máy phát triển). Thời gian tiết kiệm so với làm tay **chưa đo**.

## Chuẩn bị gì?
- Giao dịch thanh toán xuất từ POS, dạng `.csv`: mỗi dòng một lần trả, có ngày giờ, phương thức, số tiền. Nên có thêm cửa hàng, ca, thu ngân, số hóa đơn, tổng tiền hóa đơn, trạng thái.
- Không bắt buộc:
  - bảng đếm tiền cuối ca;
  - sao kê tài khoản nhận chuyển khoản của cửa hàng — nên chuẩn hóa trước bằng [bank-statement-reader (#051)](../bank-statement-reader);
  - báo cáo giao dịch máy thẻ.
- Mẫu: [examples/input](examples/input). Mọi cửa hàng, hóa đơn, số tiền, số tài khoản là giả. Tên cột theo kiểu phổ biến, **không phải** file xuất thật của phần mềm POS nào.

## Dùng ngay
| Cách | Bạn cần | Làm thế nào |
|---|---|---|
| Chat bất kỳ | ChatGPT / Claude / Gemini có đính kèm file | Dán [PROMPT.md](PROMPT.md) |
| Skill trên Claude (M0) | Gói `pos-shift-close-0.1.0.zip`, Claude có Skills | Hỏi "chốt ca hôm qua" |
| Máy tính | Node.js ≥ 22 | Lệnh bên dưới |

```
node scripts/shift-close.mjs --pos examples/input/pos-giao-dich-28-11-2026.csv --dem examples/input/dem-tien-28-11-2026.csv --sao-ke examples/input/sao-ke-chuan-0000000002.csv --the examples/input/may-the-28-11-2026.csv
```

## Kết quả nhận được
**`chot-ca.xlsx`** gồm các sheet:
- *Tong hop*;
- *Ca*: mỗi ca một dòng, tiền theo nhóm, tiền mặt phải có / đếm / chênh lệch / lý do / nộp quỹ;
- *Phuong thuc*: đúng tên phương thức trên POS;
- *Chuyen khoan*: từng lần trả ↔ dòng sao kê;
- *The*;
- *Van de*: có cột Người xử lý;
- *Kiem tra*: kiểm tra nào đã chạy.

Kèm `result.json`. Đã mở thử bằng Microsoft Excel trên Windows.

Với mẫu: **2 cửa hàng, 3 ca, 18 hóa đơn, tổng thu 4.135.000** (tiền mặt 1.230.000, chuyển khoản / QR 1.280.000, thẻ 1.400.000, ví 75.000, phiếu quà tặng 100.000, không nhận ra 50.000).

| Ca | Tiền mặt phải có | Đếm | Skill nói gì |
|---|---|---|---|
| CH Quận 1 · Ca 1 | 1.280.000 | 1.480.000 | Thừa 200.000, đúng bằng chuyển khoản HD006 không thấy về → nghi khách trả tiền mặt mà ghi chuyển khoản |
| CH Quận 1 · Ca 2 | 1.290.000 (đã trừ chi 30.000) | 1.170.000 | Thiếu 120.000, đúng bằng khoản "CK mua hang" chưa gắn hóa đơn → nghi khách chuyển khoản mà ghi tiền mặt |
| CH Thủ Đức · Cả ngày | 1.130.000 | 1.110.000 | Thiếu 20.000, có lý do "Thối nhầm cho khách"; nộp quỹ 600.000 nhưng đếm − để lại két = 610.000 |

Ngoài ra:
- hóa đơn HD014 trả 260.000 nhưng tổng hóa đơn 250.000;
- chuyển khoản HD103 350.000 có hai khoản tiền về cùng số tiền, skill không tự chọn;
- máy thẻ ở Thủ Đức 750.000, POS chỉ 600.000;
- phương thức "Grab" không nhận ra;
- hóa đơn HD017 đã hủy mà có VietQR 180.000;
- dòng đếm của "CH Thủ Đức · Ca 2" không có giao dịch POS.

## Hạn chế
- Nhận cột và tên phương thức theo danh sách phổ biến ([danh sách](references/method.md#cot)); **chưa thử với file xuất thật** của phần mềm POS nào.
- File POS chỉ có tổng ca thì không khớp được từng khoản chuyển khoản.
- Gợi ý ghi sai phương thức chỉ dựa trên số tiền bằng nhau: phải hỏi thu ngân.
- Không khớp ví điện tử; không gợi ý bút toán.
