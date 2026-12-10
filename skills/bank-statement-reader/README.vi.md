# Chuẩn hóa sao kê ngân hàng — `bank-statement-reader` (#051)

**Trạng thái:** L2 Tested (đường script) · v0.1.0 · rủi ro R1 (chỉ đọc) · chưa có chuyên gia duyệt (`review_pending`)

## Làm được việc gì?
File sao kê tải từ ngân hàng thường không dùng ngay được: vài dòng đầu là tên ngân hàng, số tài khoản, kỳ, số dư đầu kỳ; cuối bảng có dòng tổng; ngày có khi kèm giờ, có khi là chữ; tiền có khi tách cột Ghi nợ / Ghi có, có khi một cột `+` / `-`. Tải theo nhiều đợt thì ngày chồng nhau, dễ trùng hoặc thiếu giao dịch. Skill đọc các file đó (không sửa) và:
- lấy **số tài khoản, chủ tài khoản, loại tiền, kỳ, số dư đầu / cuối kỳ** từ phần đầu / cuối sao kê;
- đưa mọi giao dịch về **một bảng chuẩn**, mỗi tài khoản một file CSV mà skill đối chiếu ngân hàng (#052) đọc được ngay;
- **kiểm số**: số dư từng dòng, đầu kỳ + vào − ra = cuối kỳ, dòng "Tổng cộng" so với cộng giao dịch;
- **gộp nhiều file cùng tài khoản**: bỏ giao dịch trùng ở kỳ chồng nhau, báo khi hai file cùng kỳ mà khác nhau hoặc khi số dư không nối được (thiếu giao dịch).

Skill **không sửa sao kê, không ghi sổ, không đoán số tiền**.

- **Ai dùng:** kế toán, dịch vụ kế toán, chủ cửa hàng tự làm sổ.
- **Mất bao lâu:** 3 file mẫu chạy dưới 1 giây (máy phát triển). Thời gian tiết kiệm so với làm tay **chưa đo**.

## Chuẩn bị gì?
- File sao kê `.xlsx` hoặc `.csv` tải từ trang ngân hàng (một hay nhiều file, hoặc cả thư mục). File `.xls` / `.pdf`: mở bằng Excel hoặc trang ngân hàng, lưu lại `.xlsx` / `.csv`.
- Không bắt buộc: bảng gắn số tài khoản với TK 112 chi tiết, vd [tai-khoan.csv](examples/tai-khoan.csv).
- Mẫu: [examples/input](examples/input) — hai file .xlsx do Microsoft Excel ghi ra từ [make-sample.ps1](examples/make-sample.ps1) và một file CSV ngoại tệ; ngân hàng, số tài khoản, số tiền đều giả. Bố cục là kiểu chung, không phải mẫu của ngân hàng thật nào.

## Dùng ngay
| Cách | Bạn cần | Làm thế nào |
|---|---|---|
| Chat bất kỳ | ChatGPT / Claude / Gemini có đính kèm file | Dán [PROMPT.md](PROMPT.md) |
| Skill trên Claude (M0) | Gói `bank-statement-reader-0.1.0.zip`, Claude có Skills | Hỏi "chuẩn hóa mấy file sao kê này" |
| Máy tính | Node.js ≥ 22 | Lệnh bên dưới |

```
node scripts/read-statements.mjs examples/input --tai-khoan examples/tai-khoan.csv
```

## Kết quả nhận được
**`sao-ke-chuan.xlsx`**: *Tong hop* (mỗi tài khoản một dòng), *Giao dich*, *Van de* (có cột Người xử lý), *Tep* (cột nào đã nhận ra ở file nào). Kèm `sao-ke-chuan/<số tài khoản>.csv` và `result.json`. Đã mở thử bằng Microsoft Excel trên Windows.

Với mẫu: **3 file → 2 tài khoản, 17 giao dịch, bỏ 2 dòng trùng giữa hai đợt tải.**

| Tài khoản | Kết quả |
|---|---|
| 0000000001 (VND, TK 1121) | Hai file 01–15/11 và 13–30/11 chồng 3 ngày → bỏ 2 giao dịch trùng. Đầu 50.000.000 + vào 78.852.345 − ra 42.162.000 = cuối 86.690.345: khớp. **Lỗi:** số dư in sau giao dịch FT011 là 106.710.345, tính ra 106.701.345 (gõ nhầm một ô, dòng sau lại khớp) |
| 0000000002 (USD) | Đầu 1.250,00 + vào 1.000,62 − ra 205,25 = 2.045,37. **Lỗi:** sao kê khai số dư cuối 2.045,73. Chưa có trong bảng TK kế toán (thông tin) |

Ngoài ra: nội dung bị ngắt sang dòng sau được nối lại; số tiền gõ dạng chữ "45.000.000" vẫn đọc đúng; phí quản lý, phí SMS được gợi ý "phí ngân hàng", trả lãi được gợi ý "lãi tiền gửi".

File chuẩn của tài khoản 0000000001 đã chạy thử qua skill đối chiếu ngân hàng (#052): đọc đủ 13 dòng.

## Hạn chế
- Nhận bố cục theo tên cột / nhãn phổ biến, không theo mẫu riêng của ngân hàng nào; **chưa thử với sao kê thật**. Cột không nhận ra → báo không thấy tiêu đề, kèm danh sách tên cột để bổ sung.
- Không đọc PDF, ảnh, `.xls`.
- Sao kê ngoại tệ ghi `1,250` (không rõ nghìn hay số lẻ) bị báo lỗi thay vì đoán.
