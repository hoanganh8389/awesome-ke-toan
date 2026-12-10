# Đọc hóa đơn điện tử — `invoice-reader` (#001)

**Trạng thái:** L2 Tested (đường script) · v0.1.0 · rủi ro R1 (chỉ đọc) · chưa có chuyên gia duyệt (`review_pending`)

## Làm được việc gì?
Đưa vào một thư mục hóa đơn điện tử, nhận lại bảng Excel đã kiểm tra: bảng kê hóa đơn, chi tiết dòng hàng, danh sách lỗi (sai tổng, sai thuế, thiếu trường, trùng, hóa đơn điều chỉnh, ngoại tệ thiếu tỷ giá).

**Ai dùng:** kế toán viên, kế toán dịch vụ, chủ cửa hàng tự làm sổ.
**Mất bao lâu:** script đọc 10 hóa đơn mẫu trong dưới 1 giây (đo trên máy phát triển). Thời gian tiết kiệm so với làm tay **chưa đo**.

## Chuẩn bị gì?
- File hóa đơn `.xml` (tải từ cổng hóa đơn điện tử hoặc email nhà cung cấp). PDF/ảnh: dùng được qua AI (xem bên dưới), độ tin cậy thấp hơn.
- Dữ liệu mẫu để thử: [examples/input](examples/input) — 10 file tổng hợp, MST dạng `00000000xx`, không phải dữ liệu thật.

## Dùng ngay
| Cách | Bạn cần | Làm thế nào |
|---|---|---|
| Chat bất kỳ (M0) | ChatGPT / Claude / Gemini có đính kèm file | Dán [PROMPT.md](PROMPT.md), đính kèm hóa đơn |
| Skill trên Claude (M1) | Gói `invoice-reader.zip`, gói Claude có Skills + code execution | Tải gói từ trang Releases → Claude › Customize/Plugins › tải skill lên; hỏi "đọc giúp các hóa đơn này" |
| Máy tính (M1) | Node.js ≥ 22 | `node scripts/read-invoice.mjs thu-muc-hoa-don --out ket-qua` |

ChatGPT Skills hiện chỉ có ở gói Business/Enterprise/Edu (theo trang trợ giúp OpenAI, 2026-12-10) — người dùng Free/Plus dùng PROMPT.md.

## Kết quả nhận được
**`ket-qua.xlsx`** — mở thẳng bằng Excel: sheet *Hoa don*, *Dong hang*, *Loi*; MST giữ nguyên số 0 đầu; không có công thức. Kèm `invoices.csv`, `lines.csv`, `issues.csv` (UTF-8 có BOM, chặn chèn công thức) và `result.json` cho máy đọc. Lưu ý: mở CSV trực tiếp bằng Excel sẽ làm mất số 0 đầu của MST — dùng file `.xlsx`.

**Tự kiểm tra:** mở `issues.csv`, xử lý hết dòng `error`; chọn ngẫu nhiên 2–3 hóa đơn so với bản thể hiện.

## Hạn chế
Không xác thực chữ ký số, không tra cứu cổng thuế, không kiểm tra checksum MST, chưa đối chiếu đầy đủ định dạng QĐ 1233/QĐ-CT (2026). PDF/ảnh phụ thuộc khả năng đọc của AI. Danh sách đầy đủ: [manifest.json](manifest.json).

## Bước tiếp theo
Tự động hóa (M2): thu hóa đơn từ email/cổng có quyền (#002, #003), ghép với đơn mua (#007), đưa vào phần mềm kế toán dưới dạng **dự thảo cần duyệt**. Open-Kế toán có API chuẩn bị nhập hóa đơn mua — tích hợp chưa kiểm thử.

## Nguồn, kiểm thử, góp ý
- Bằng chứng kiểm thử: [`evidence/invoice-reader/`](../../evidence/invoice-reader/) · ca kiểm thử: [tests/golden.mjs](tests/golden.mjs)
- Báo lỗi / đề xuất: mở issue trên repo awesome-ke-toan.
