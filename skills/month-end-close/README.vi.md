# Khóa sổ cuối tháng — `month-end-close` (#068)

**Trạng thái:** L2 Tested (đường script) · v0.1.0 · rủi ro R1 (chỉ đọc) · chưa có chuyên gia duyệt (`review_pending`)

## Làm được việc gì?
Trước khi khóa sổ tháng, skill gom mọi thứ vào **một bảng trạng thái**:
- bảng cân đối có cân không;
- số dư đầu kỳ có khớp tháng trước không;
- doanh thu, chi phí đã kết chuyển hết chưa;
- ngân hàng, kho, giá vốn, công nợ, hóa đơn đã đối chiếu xong chưa;
- các việc thủ công (đối soát sàn / COD, khấu hao, lương…) đã có ai xác nhận chưa.

Cuối bảng là kết luận rõ ràng và danh sách vướng mắc để giao việc.

Skill **không tự khóa sổ** và không ghi bút toán.

- **Ai dùng:** kế toán trưởng, kế toán tổng hợp, dịch vụ kế toán làm cho nhiều cửa hàng.
- **Mất bao lâu:** file mẫu chạy dưới 1 giây (máy phát triển). Thời gian tiết kiệm so với làm tay **chưa đo**.

## Chuẩn bị gì?
- Bảng cân đối số phát sinh của tháng (CSV, một dòng tiêu đề), và của tháng trước.
- Kết quả (`result.json`) của các skill đối chiếu đã chạy cho tháng đó: ngân hàng #052, kho #028, giá vốn #066, tuổi nợ #054, hóa đơn #006.
- File xác nhận việc thủ công: [examples/input/xac-nhan-mau.csv](examples/input/xac-nhan-mau.csv).
- Dữ liệu mẫu trong [examples/input/](examples/input/). Đây là số giả, **không phải dữ liệu thật**. Thư mục `ket-qua/` là kết quả thật của các skill kia chạy trên ví dụ của chúng.

## Dùng ngay
| Cách | Bạn cần | Làm thế nào |
|---|---|---|
| Chat bất kỳ (dự phòng — chỉ kiểm được bảng cân đối) | ChatGPT / Claude / Gemini có đính kèm file | Dán [PROMPT.md](PROMPT.md) |
| Skill trên Claude (M2) | Gói `month-end-close-0.1.0.zip` và các skill đối chiếu, Claude có Skills + code execution | Hỏi "lập bảng trạng thái khóa sổ tháng 11" |
| Máy tính (M2) | Node.js ≥ 22 | Lệnh bên dưới |

```
node scripts/close-month.mjs examples/input/bang-can-doi-phat-sinh-11-2026.csv --ky 11/2026 --ky-truoc examples/input/bang-can-doi-phat-sinh-10-2026.csv --ket-qua examples/input/ket-qua --xac-nhan examples/input/xac-nhan-mau.csv
```

## Kết quả nhận được
**`trang-thai-khoa-so.xlsx`** gồm các sheet *Tong hop*, *Danh muc khoa so* (18 mục), *Vuong mac* (có cột Người xử lý / Hạn), *Loi*. Đã mở thử bằng Microsoft Excel trên Windows.

Với dữ liệu mẫu tháng 11/2026: **Chưa thể khóa sổ — 5 vướng mắc**:
- số dư đầu 152 / 156 lệch tháng 10;
- 642 còn 1.200.000 chưa kết chuyển;
- sổ kho lệch sổ cái 50.000 và có mã tồn âm;
- 2 phiếu xuất sai giá vốn;
- 3 lỗi hóa đơn mua vào.

Các mục khớp:
- ngân hàng: TK 112 khớp số dư trong đối chiếu ngân hàng;
- công nợ: tuổi nợ khớp TK 131.

Còn chờ xác nhận:
- 2 việc chưa ai xác nhận;
- 1 việc thiếu tên người xác nhận.

**Tự kiểm tra:**
- Xem từng vướng mắc trong sheet *Vuong mac*.
- Mục "chưa có dữ liệu" nghĩa là chưa chạy skill đối chiếu tương ứng, không phải đã ổn.

## Hạn chế
- Bảng cân đối phải là CSV một dòng tiêu đề.
- Quy tắc dư sai bên là nguyên tắc chung.
- Danh sách việc thủ công cố định 6 mục.
- Không lập bút toán, không khóa kỳ.

Danh sách đầy đủ: [manifest.json](manifest.json).

## Bước tiếp theo
- Xử lý vướng mắc bằng skill tương ứng, chạy lại.
- Kế toán trưởng khóa sổ trên phần mềm.
- Báo cáo quản trị (#099).

## Nguồn, kiểm thử, góp ý
- Danh mục và cách kiểm tra: [references/method.md](references/method.md)
- Bằng chứng kiểm thử: [`evidence/month-end-close/`](../../evidence/month-end-close/)
- Các ca kiểm thử: [tests/golden.mjs](tests/golden.mjs)
- Báo lỗi / đề xuất: mở issue trên repo awesome-ke-toan.
