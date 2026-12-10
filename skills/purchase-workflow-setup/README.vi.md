# Thiết lập quy trình mua hàng — `purchase-workflow-setup` (#011)

**Trạng thái:** L2 Tested (đường script) · v0.1.0 · rủi ro R2 (lập dự thảo, chờ duyệt) · chưa có chuyên gia duyệt (`review_pending`)

## Làm được việc gì?
Khi chủ không còn tự mua mọi thứ, cửa hàng / chuỗi cần một quy trình: ai được đề nghị mua, **mua bao nhiêu tiền thì ai duyệt**, ai đặt hàng, ai nhận hàng, ai ghi hóa đơn, ai chi tiền. Bạn khai quy trình trong ba file CSV, skill:
- **tìm lỗi cấu hình**: bước chưa khai dùng hay không, cấp duyệt nhảy số hoặc ngưỡng không tăng, cấp không ai giữ, một người vừa đặt hàng vừa nhận hàng, người duyệt duy nhất của một cấp lại tự lập đề nghị (không ai duyệt được cho họ);
- **chạy thử trên chứng từ cũ**: nếu quy trình này đã bật từ trước thì chứng từ nào **sẽ bị chặn** (thiếu cấp duyệt, tự duyệt, người duyệt không đủ quyền, đơn đặt không có đề nghị) và chứng từ nào **cần xem** (nhận hàng lệch quá mức cho phép, ba đề nghị nhỏ cùng ngày cộng lại vượt hạn mức);
- **lập bản dự thảo** khi hết lỗi: quy trình duyệt nhiều cấp theo đúng khuôn workflow của Open-Kế toán, bảng ngưỡng và bảng quyền theo vai trò.

Skill **không cấu hình phần mềm, không duyệt, không ghi sổ**, và **không đề xuất con số**: ngưỡng duyệt, số cấp, sai lệch cho phép là của bạn.

- **Ai dùng:** chủ chuỗi, kế toán trưởng, người triển khai phần mềm.
- **Mất bao lâu:** mẫu 3 file cấu hình + 21 chứng từ chạy dưới 1 giây (máy phát triển). Thời gian tiết kiệm so với làm tay **chưa đo**.

## Chuẩn bị gì?
- Thư mục cấu hình: `quy-trinh.csv` (bước, Có / Không, sai lệch %), `han-muc-duyet.csv` (cấp, vai trò, từ số tiền), `phan-cong.csv` (người, vai trò, bước được làm, kiêm nhiệm được chấp nhận). Chưa có: `node scripts/purchase-setup.mjs --mau cau-hinh` tạo mẫu trống.
- Không bắt buộc: thư mục chứng từ cũ xuất từ phần mềm / sổ (`de-nghi.csv`, `don-dat.csv`, `phieu-nhap.csv`, `hoa-don.csv`, …).
- Mẫu: [examples/input](examples/input) — chuỗi 2 cửa hàng, dữ liệu giả. Cột chi tiết: [references/method.md](references/method.md#cot).

## Dùng ngay
| Cách | Bạn cần | Làm thế nào |
|---|---|---|
| Chat bất kỳ | ChatGPT / Claude / Gemini có đính kèm file | Dán [PROMPT.md](PROMPT.md) |
| Skill trên Claude (M0) | Gói `purchase-workflow-setup-0.1.0.zip`, Claude có Skills | Hỏi "thiết lập quy trình duyệt mua hàng cho chuỗi" |
| Máy tính | Node.js ≥ 22 | Lệnh bên dưới |

```
node scripts/purchase-setup.mjs examples/input/cau-hinh --lich-su examples/input/lich-su
```

## Kết quả nhận được
**`quy-trinh-mua-hang.xlsx`**: *Tong hop*, *Buoc*, *Han muc duyet*, *Phan quyen*, *Cau hinh*, *Chay thu* (hai sheet có cột Người xử lý), *Kiem tra*. Kèm `result.json`; khi cấu hình hết lỗi có thêm thư mục `ban-du-thao/`. Đã mở thử bằng Microsoft Excel trên Windows.

Với mẫu: **5 bước dùng, 3 cấp duyệt (từ 0 / 20.000.000 / 100.000.000 — số mẫu), 5 người. Cấu hình 3 lỗi, 1 cảnh báo; chạy thử 21 chứng từ: 6 sẽ bị chặn, 4 cần xem.**

| Mức | Phát hiện |
|---|---|
| Lỗi cấu hình | Chưa khai bước Trả hàng; Hóa đơn chưa khai sai lệch so với phiếu nhập; Chủ chuỗi tự lập đề nghị nhưng là người duy nhất duyệt cấp 3 |
| Cảnh báo cấu hình | Cửa hàng trưởng vừa đặt hàng vừa nhận hàng (kế toán kiêm ghi hóa đơn và chi tiền đã ghi lý do → chỉ là thông tin) |
| Sẽ bị chặn | DN002 35.000.000 chỉ 1 cấp duyệt; DN003 tự duyệt; DN007 do kế toán duyệt; PO003 và hóa đơn 104 không có chứng từ trước; PO006 tham chiếu đề nghị không có |
| Cần xem | PN002 lệch 1.050.000 so với đơn (quá 2%); DN004 + DN005 cùng người, cùng NCC, cùng ngày cộng 24.000.000 cần 2 cấp; PN003 cùng một người đặt và nhận; PO006 do nhân viên kho lập |

Vì cấu hình còn lỗi nên chưa có bản dự thảo. Sửa ba lỗi (khai Trả hàng = Không, Hóa đơn sai lệch 0, Chủ chuỗi không lập đề nghị) rồi chạy lại thì có `ban-du-thao/`. Bản dự thảo đã được thử với workflow runtime thật của Open-Kế toán: nó nhận khuôn, duyệt 35.000.000 phải qua cấp 2, chặn tự duyệt và trả lại không lý do (chi tiết ở [references/method.md](references/method.md)).

## Hạn chế
- Open-Kế toán hiện chưa có chứng từ đề nghị mua và chưa tính số cấp duyệt theo số tiền; bản dự thảo là đề xuất cho phân hệ, cần người phát triển / quản trị đưa vào.
- Chạy thử so từng chứng từ với một chứng từ trước theo cột Tham chiếu, chưa so từng dòng hàng (đối chiếu ba bên: #017).
- Chưa thử với quy trình mua hàng thật của cửa hàng; chưa phỏng vấn người dùng.
