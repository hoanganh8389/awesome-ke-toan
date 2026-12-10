# ADR-0001: Script Node.js không phụ thuộc, tiền bằng số thập phân chính xác

- Trạng thái: chấp nhận · 2026-12-10
- Bối cảnh: Skill phải chạy được ở máy kế toán, trong Claude Code và trong sandbox code execution; máy phát triển không có Python. Spec §9.2 cấm float cho tiền ở lớp tính toán chính.
- Quyết định: Script viết bằng Node.js ≥ 22, **không có dependency npm**. Tiền và số lượng là `BigInt` nhân 10^6 (`lib/decimal.mjs`), làm tròn half-up. CSV/XML đọc bằng bộ đọc tối giản trong `lib/` (XML từ chối DOCTYPE/ENTITY). Mỗi skill mang bản sao `scripts/_lib/` để gói ZIP tự đủ; `npm run sync-lib -- --check` bảo đảm bản sao trùng byte với bản gốc.
- Hệ quả: không có lỗ hổng chuỗi cung ứng từ dependency; chưa đọc trực tiếp `.xlsx` (người dùng lưu CSV). Nếu sandbox của nền tảng không có Node, skill chuyển sang quy trình thủ công và **phải nói rõ** kiểm tra tự động chưa chạy.
- Đảo ngược được: có — thay lib bằng thư viện chuẩn khi có lý do; golden tests giữ hành vi.
