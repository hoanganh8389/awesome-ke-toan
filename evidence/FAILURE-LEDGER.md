# Failure Ledger

Mỗi lỗi: triệu chứng · tái hiện · nguyên nhân · lớp bị ảnh hưởng · cách sửa · test chống tái phát · xác minh.

## AKT-F-001 — Tổng hóa đơn cộng trùng bản trùng và hóa đơn điều chỉnh
- Phát hiện: 2026-12-10, lần chạy đầu `invoice-reader` trên 10 fixture, trước khi viết test.
- Triệu chứng: `total_payable_clean` gồm cả file 04 (bản trùng của 01) và 08 (hóa đơn điều chỉnh giảm cộng như số dương).
- Nguyên nhân: tổng chỉ loại hóa đơn có `error`; trùng được báo ở danh sách riêng nhưng không gắn lỗi vào bản sau; hóa đơn điều chỉnh chỉ là `warning`.
- Lớp: skill invoice-reader (`summarize`, `findDuplicates`).
- Sửa: bản trùng thứ 2 trở đi mang `DUPLICATE_EXACT` (error); hóa đơn có `TCHDon` tách ra `adjustment_or_replacement_for_review`; tổng tách theo đơn vị tiền.
- Chống tái phát: IR-04, IR-08 (critical).

## AKT-F-002 — Một ô số dư gõ sai làm báo lỗi dây chuyền
- Phát hiện: 2026-12-10 bởi ca BR-08.
- Triệu chứng: sửa số dư một dòng sao kê → báo lỗi ở dòng đó **và** dòng sau.
- Nguyên nhân: sau khi lệch, phép kiểm tra tiếp tục từ số dư in trên sao kê (đã sai).
- Sửa: theo dõi song song đường tính toán và đường số in; dòng sau khớp đường tính → lỗi gõ một ô; khớp đường số in → thiếu giao dịch thật, chỉ báo một lần.
- Chống tái phát: BR-08 (gõ sai một ô) và BR-12 (thiếu một dòng giao dịch).

## AKT-F-003 — Định dạng hóa đơn điện tử đã đổi (QĐ 1233/QĐ-CT)
- Phát hiện: 2026-12-10 bởi nghiên cứu nguồn Việt Nam, trước khi phát hành.
- Triệu chứng (tiềm ẩn): dòng `TChat=5` (hàng hóa đặc trưng, thêm từ QĐ 1233) bị loại khỏi tổng → báo `LINES_TOTAL_MISMATCH` sai.
- Nguyên nhân: parser theo QĐ 1450/QĐ-TCT; spec dự án cũng chỉ nêu QĐ 1450.
- Sửa: `TChat=5` tính là hàng hóa; `TChat` lạ → `UNKNOWN_LINE_NATURE` (không cộng, cảnh báo); ghi `PBan`, báo `UNKNOWN_SPEC_VERSION` ngoài 2.0.0–2.1.1; thẻ lạ bị bỏ qua.
- Chống tái phát: IR-11.
- Còn mở: chưa có bảng phần tử đầy đủ của QĐ 1233 (mã lý do điều chỉnh chưa đọc). Cần XSD 2.1.1 từ nhà cung cấp hóa đơn hoặc bản gốc phụ lục.

## AKT-F-004 — Mở CSV bằng Excel làm mất số 0 đầu của MST
- Phát hiện: 2026-12-10, khi kiểm tra gói ZIP giải nén ngoài repo.
- Triệu chứng: MST `0100…` (Hà Nội) / `0000000001` hiển thị thành `100…` / `1` khi mở `invoices.csv` trực tiếp bằng Excel; số hóa đơn và mã hàng có số 0 đầu cũng bị.
- Nguyên nhân: Excel tự đoán kiểu số cho cột CSV. Dữ liệu CSV vẫn đúng, nhưng người dùng phổ thông sẽ thấy sai và có thể lưu đè.
- Sửa: thêm `lib/xlsx.mjs` (không dependency) — invoice-reader ghi `ket-qua.xlsx`, mọi ô là chuỗi trừ cột tiền/số lượng; không sinh công thức. CSV giữ cho máy đọc.
- Chống tái phát: IR-12.
