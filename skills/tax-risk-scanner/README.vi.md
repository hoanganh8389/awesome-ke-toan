# Rà soát dấu hiệu thiếu / sai hồ sơ thuế — `tax-risk-scanner` (#077)

**Trạng thái:** L2 Tested (đường script) · v0.1.0 · rủi ro R1 (chỉ đọc) · chưa có chuyên gia duyệt (`review_pending`)

## Làm được việc gì?
Trước khi nộp tờ khai, skill dò sổ mua vào / chi phí với dữ liệu bạn đang có. Kết quả là **danh sách dấu hiệu cần xem**, mỗi dấu hiệu có số tiền, thuế GTGT liên quan và việc cần làm:
- chi phí không có hóa đơn;
- hóa đơn không có trên cổng; hóa đơn trên cổng chưa vào sổ;
- hạch toán hóa đơn đã hủy / bị thay thế; số tiền khác cổng;
- người bán có trạng thái rủi ro (theo danh sách bạn tra);
- trả tiền mặt từ ngưỡng **bạn đặt**;
- thuế GTGT không khớp tiền hàng × thuế suất;
- hóa đơn khác tháng hạch toán;
- tờ khai khác sổ;
- **doanh thu bán lẻ chưa có hóa đơn bán ra**;
- một hóa đơn hạch toán hai lần.

**Skill không kết luận thuế:** không nói được hay không được khấu trừ, không nêu thuế suất, hạn nộp, ngưỡng hay điều luật nào. Việc kết luận thuộc kế toán trưởng / chuyên gia.

- **Ai dùng:** kế toán viên, kế toán trưởng, dịch vụ kế toán.
- **Mất bao lâu:** file mẫu chạy dưới 1 giây (máy phát triển). Thời gian tiết kiệm so với làm tay **chưa đo**.

## Chuẩn bị gì?
- **Bắt buộc:** sổ mua vào / chi phí của kỳ (CSV). Mẫu: [so-mua-vao-11-2026.csv](examples/input/so-mua-vao-11-2026.csv).
- **Có thì kiểm tra được nhiều hơn**, mẫu trong [examples/input/](examples/input/):
  - danh sách hóa đơn mua vào tải từ cổng;
  - hóa đơn bán ra;
  - doanh thu POS;
  - danh sách trạng thái MST người bán;
  - số liệu tờ khai.
- Dữ liệu mẫu là số giả (MST 000000000x), **không phải dữ liệu thật**. Ngưỡng tiền mặt 15.000.000 trong ví dụ là **số mẫu**, không phải quy định.

## Dùng ngay
| Cách | Bạn cần | Làm thế nào |
|---|---|---|
| Chat bất kỳ | ChatGPT / Claude / Gemini có đính kèm file | Dán [PROMPT.md](PROMPT.md) |
| Skill trên Claude (M0) | Gói `tax-risk-scanner-0.1.0.zip`, Claude có Skills | Hỏi "rà soát hồ sơ thuế tháng 11 trước khi nộp tờ khai" |
| Máy tính | Node.js ≥ 22 | Lệnh bên dưới |

```
node scripts/scan-tax-risk.mjs examples/input/so-mua-vao-11-2026.csv --ky 11/2026 --mst 0000000009 --cong examples/input/hoa-don-mua-vao-cong-11-2026.csv --ban-ra examples/input/hoa-don-ban-ra-11-2026.csv --doanh-thu examples/input/doanh-thu-pos-11-2026.csv --trang-thai-mst examples/input/trang-thai-mst-ncc.csv --to-khai examples/input/to-khai-11-2026.csv --nguong-tien-mat 15.000.000
```

## Kết quả nhận được
**`ra-soat-thue.xlsx`** gồm 4 sheet:
- *Tong hop*;
- *Kiem tra*: 12 kiểm tra, đã chạy chưa, thiếu dữ liệu gì;
- *Dau hieu*: có cột Người xử lý / Kết luận / Đã xử lý;
- *Loi*.

Đã mở thử bằng Microsoft Excel trên Windows.

Với dữ liệu mẫu tháng 11/2026: **13 dấu hiệu, 12/12 kiểm tra đã chạy.**
- **6 lỗi:**
  - hóa đơn 88 không có trên cổng;
  - hóa đơn 55 đã hạch toán nhưng bị thay thế;
  - hóa đơn 12 sổ 2.200.000, cổng 2.420.000;
  - người bán 0000000010 "ngừng hoạt động" theo danh sách tra;
  - thuế đầu vào trên tờ khai lệch sổ 100.000;
  - hóa đơn 101 hạch toán ở 2 chứng từ.
- **6 cảnh báo:**
  - chi phí 450.000 không có hóa đơn;
  - 2 hóa đơn trên cổng chưa vào sổ;
  - 19.800.000 trả tiền mặt;
  - thuế 80.000 thay vì 64.000;
  - ngày 02/11 doanh thu POS hơn hóa đơn bán ra 550.000.
- **1 thông tin:** hóa đơn tháng 10 hạch toán tháng 11.

**Tự kiểm tra:** sheet *Kiem tra* cho biết kiểm tra nào chưa chạy. Ít dấu hiệu chưa chắc là ít rủi ro, có thể chỉ là thiếu dữ liệu.

## Hạn chế
- Không tra cứu MST, không đọc tờ khai XML.
- Mức độ (lỗi / cảnh báo) là phân loại để ưu tiên xem, không phải đánh giá pháp lý.
- Chưa thử với sổ xuất thật từ MISA / Fast.

Danh sách đầy đủ: [manifest.json](manifest.json).

## Bước tiếp theo
- Đồng bộ sổ hóa đơn mua vào: #003. Đối chiếu sổ ↔ cổng chi tiết: #006.
- Kiểm tra nhà cung cấp: #008. Chuẩn bị hồ sơ kiểm tra thuế: #080.
- Kế toán trưởng / chuyên gia kết luận từng dấu hiệu trước khi nộp tờ khai.

## Nguồn, kiểm thử, góp ý
- 12 kiểm tra và cách xác định: [references/method.md](references/method.md)
- Bằng chứng kiểm thử: [`evidence/tax-risk-scanner/`](../../evidence/tax-risk-scanner/)
- Các ca kiểm thử: [tests/golden.mjs](tests/golden.mjs)
- Báo lỗi / đề xuất: mở issue trên repo awesome-ke-toan.
