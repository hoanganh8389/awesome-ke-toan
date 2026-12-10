# Đối soát COD — `cod-reconciliation` (#047)

**Trạng thái:** L2 Tested (đường script) · v0.1.0 · rủi ro R1 (chỉ đọc) · chưa có chuyên gia duyệt (`review_pending`)

## Làm được việc gì?
Giao hàng thu tiền (COD) thì tiền khách trả nằm ở hãng vận chuyển. Hãng trừ phí giao, phí hoàn, phí khai giá… rồi chuyển phần còn lại theo từng phiên đối soát. Nếu không kiểm từng phiên, các khoản trừ sai sẽ tích lũy qua nhiều tuần. Skill đọc bảng đối soát của từng hãng (không sửa) và:
- **kiểm từng vận đơn**: thực nhận = thu hộ + bồi thường − phí − thuế. Hãng ghi phí số dương hay số âm, skill đều tự nhận theo dấu chiếm đa số;
- **bắt khoản trừ sai**:
  - đơn đã giao mà bị trừ phí hoàn;
  - đơn hoàn / hủy / thất lạc mà hãng vẫn ghi đã thu hộ;
  - hàng thất lạc chưa được bồi thường;
  - một vận đơn được đối soát hai lần;
- **so với sổ của shop**:
  - hãng thu thiếu / thừa;
  - đơn đã giao mà chưa được đối soát (kèm số ngày);
  - đơn còn đang giao;
  - sổ và hãng ghi trạng thái khác nhau;
  - vận đơn lạ;
- **phiên ↔ sao kê**: mỗi phiên có tiền về đúng số không. Thêm khoản tiền về có tên hãng mà không khớp phiên nào;
- **cộng phí** theo hãng × loại phí × tháng.

Skill **không có bảng giá cước, không hạch toán, không gọi API của hãng**.

- **Ai dùng:** kế toán, dịch vụ kế toán, chủ shop online, chủ chuỗi giao hàng COD.
- **Mất bao lâu:** mẫu 2 hãng chạy dưới 1 giây (máy phát triển). Thời gian tiết kiệm so với làm tay **chưa đo**.

## Chuẩn bị gì?
- Bảng đối soát COD của từng hãng, dạng `.csv` (bảng `.xlsx` thì lưu lại dạng CSV).
- Không bắt buộc:
  - danh sách đơn COD của shop (từ phần mềm bán hàng);
  - sao kê tài khoản nhận tiền — nên chuẩn hóa trước bằng [bank-statement-reader (#051)](../bank-statement-reader).
- Mẫu: [examples/input](examples/input). Mọi mã vận đơn, số tiền, số tài khoản là giả. Tên cột theo kiểu phổ biến, **không phải** file xuất thật của hãng nào.

## Dùng ngay
| Cách | Bạn cần | Làm thế nào |
|---|---|---|
| Chat bất kỳ | ChatGPT / Claude / Gemini có đính kèm file | Dán [PROMPT.md](PROMPT.md) |
| Skill trên Claude (M0) | Gói `cod-reconciliation-0.1.0.zip`, Claude có Skills | Hỏi "đối soát COD phiên này" |
| Máy tính | Node.js ≥ 22 | Lệnh bên dưới |

```
node scripts/cod-recon.mjs --hang GHN=examples/input/ghn-doi-soat-11-2026.csv --hang GHTK=examples/input/ghtk-doi-soat-11-2026.csv --don examples/input/don-cod-11-2026.csv --sao-ke examples/input/sao-ke-chuan-0000000001.csv
```

## Kết quả nhận được
**`doi-soat-cod.xlsx`** gồm các sheet:
- *Tong hop*;
- *Hang*;
- *Van don*: từng vận đơn, các khoản, phí hoàn;
- *Phien*: phiên ↔ dòng sao kê;
- *Chua doi soat*;
- *Phi*;
- *Van de*: có cột Người xử lý;
- *Kiem tra*: kiểm tra nào đã chạy.

Kèm `result.json`. Đã mở thử bằng Microsoft Excel trên Windows.

Với mẫu: **2 hãng, 13 vận đơn, thu hộ 2.110.000, thực nhận 1.858.300; 5 phiên, 3 phiên đã thấy tiền về.**

| Hãng | Thu hộ | Phí | Thuế | Bồi thường | Thực nhận | Chưa thấy về |
|---|---|---|---|---|---|---|
| GHN | 1.380.000 | 235.000 | — | 120.000 | 1.257.000 | 348.000 (phiên P3) |
| GHTK | 730.000 | 117.000 | 11.700 | — | 601.300 | 149.500 (hai khoản cùng số tiền, không tự chọn) |

Các vấn đề skill tìm ra trong mẫu:
- **Lỗi:**
  - vận đơn GA5 thực nhận thiếu 8.000 so với công thức;
  - GA1 được đối soát hai lần (phiên P1 và P3);
  - GA6 hãng ghi thu hộ 250.000, sổ 280.000 (thiếu 30.000);
  - phiên P3 348.000 chưa thấy tiền về.
- **Cảnh báo:**
  - GA4 đã giao mà bị trừ phí hoàn 11.000;
  - GA7 thất lạc chưa bồi thường;
  - K3 hãng ghi "Đã hoàn" mà vẫn thu hộ, trong khi sổ ghi đã giao;
  - D9 đã giao 220.000 mà chưa có trong bảng đối soát nào;
  - K4 không có trong sổ;
  - một khoản tiền "GHN BOI THUONG" 50.000 không khớp phiên nào.

## Hạn chế
- Nhận cột theo tên phổ biến ([danh sách](references/method.md#cot)); **chưa thử với file thật của hãng**. Cột số không nhận ra được báo, không tự tính: muốn tính là phí thì đổi tên cột bắt đầu bằng "Phí".
- Hãng gộp nhiều phiên vào một lần chuyển tiền thì không khớp được tự động.
- Không gợi ý bút toán COD; không theo dõi hàng hoàn về kho.
