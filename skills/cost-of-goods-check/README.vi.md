# Kiểm tra giá vốn theo chính sách — `cost-of-goods-check` (#066)

**Trạng thái:** L2 Tested (đường script) · v0.1.0 · rủi ro R1 (chỉ đọc) · chưa có chuyên gia duyệt (`review_pending`)

## Làm được việc gì?
Đưa vào sổ chi tiết vật tư hàng hóa của tháng và cho biết đơn vị tính giá xuất theo cách nào (bình quân cuối kỳ, bình quân tức thời hay FIFO). Skill tính lại **giá xuất từng phiếu** và chỉ ra phiếu nào lệch. Nó cũng bắt các lỗi giá vốn hay gặp:
- tồn 0 mà còn giá trị;
- xuất trước khi nhập;
- xuất giá 0;
- giá xuất gõ tay sai;
- đơn giá nhập gõ nhầm.

- **Ai dùng:** kế toán kho, kế toán tổng hợp trước khi khóa sổ.
- **Mất bao lâu:** file mẫu 4 mã, 14 dòng chạy dưới 1 giây (máy phát triển). Thời gian tiết kiệm so với làm tay **chưa đo**.

## Chuẩn bị gì?
- Sổ chi tiết vật tư hàng hóa (CSV): Mã hàng, Ngày CT, Số CT, SL nhập, Tiền nhập, SL xuất, Tiền xuất, và dòng "Tồn đầu kỳ".
- Phương pháp tính giá xuất đơn vị đang dùng (xem chính sách kế toán hoặc cài đặt phần mềm).
- File Excel: lưu thành *CSV UTF-8* trước.
- Dữ liệu mẫu: [examples/input/so-chi-tiet-vthh-mau.csv](examples/input/so-chi-tiet-vthh-mau.csv). Đây là hàng giả, **không phải dữ liệu thật**.

## Dùng ngay
| Cách | Bạn cần | Làm thế nào |
|---|---|---|
| Chat bất kỳ (dự phòng, kém chính xác — skill cần M1) | ChatGPT / Claude / Gemini có đính kèm file | Dán [PROMPT.md](PROMPT.md) |
| Skill trên Claude (M1) | Gói `cost-of-goods-check-0.1.0.zip`, Claude có Skills + code execution | Tải skill lên; hỏi "kiểm tra giá xuất kho tháng 11, đơn vị dùng bình quân cuối kỳ" |
| Máy tính (M1) | Node.js ≥ 22 | `node scripts/check-cogs.mjs examples/input/so-chi-tiet-vthh-mau.csv --phuong-phap binh-quan-cuoi-ky` |

## Kết quả nhận được
**`kiem-tra-gia-von.xlsx`** gồm các sheet *Tong hop*, *Theo ma hang*, *Phieu xuat*, *Loi*. Tiền là số, ngày là ô ngày `dd/mm/yyyy`. Đã mở thử bằng Microsoft Excel trên Windows.

Với dữ liệu mẫu theo bình quân cuối kỳ, giá vốn ghi sổ **12.374.999 đ** so với tính lại **12.505.000 đ**, chênh **−130.001 đ**. Cụ thể:

| Mã | Phát hiện |
|---|---|
| HH01 | Khớp |
| HH02 | Còn **1 đồng giá trị treo** khi đã hết hàng |
| HH03 | Đơn giá nhập nhảy ×10 (nghi gõ nhầm) |
| HH04 | Xuất trước khi nhập (giá 0), và một phiếu xuất 50.000/gói trong khi giá nhập chỉ 40.000 |

**Tự kiểm tra:**
- Xem sheet *Loi* trước.
- Chọn 1–2 phiếu lệch, tính tay lại.
- Kiểm tra lại phương pháp đã khai có đúng cài đặt phần mềm không.

## Hạn chế
- Chỉ đọc CSV.
- Không hỗ trợ đích danh.
- Hàng bán bị trả lại / trả nhà cung cấp tính như nhập / xuất thường.
- Thứ tự trong ngày theo thứ tự dòng của file, có thể khác phần mềm.

Danh sách đầy đủ: [manifest.json](manifest.json).

## Bước tiếp theo
- Đối chiếu kiểm kê (#028).
- Khóa sổ tháng (#068).
- Lãi theo SKU / kênh (#050).

## Nguồn, kiểm thử, góp ý
- Cách tính và mã ngoại lệ: [references/method.md](references/method.md)
- Bằng chứng kiểm thử: [`evidence/cost-of-goods-check/`](../../evidence/cost-of-goods-check/)
- Các ca kiểm thử: [tests/golden.mjs](tests/golden.mjs)
- Báo lỗi / đề xuất: mở issue trên repo awesome-ke-toan.
