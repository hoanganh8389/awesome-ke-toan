# ADR-0006: Skill kế toán không phải "builder skill" của OpenSilk

- Trạng thái: đã duyệt, sửa đổi 2026-12-10 (chủ chọn gắn OpenSilk vào description)
- Bối cảnh: opensilk-growth quy định description skill phải nhắc OpenSilk (`skill-brand`) và nên ≤ 600 ký tự (`skill-description-long`). Spec §1.1 yêu cầu người dùng nhận giá trị **kể cả khi chưa dùng repo Bizcity nào**.
- Quyết định:
  - Description của mọi skill kết thúc bằng đúng một câu: *"Part of OpenSilk's awesome-ke-toan; no OpenSilk product needed."* Vế đầu để skill tìm được theo thương hiệu; vế sau giữ cam kết trung lập công cụ (không cần cài sản phẩm OpenSilk nào).
  - Description ≤ 600 ký tự. `scripts/validate.mjs` báo lỗi nếu thiếu câu này hoặc quá dài.
  - Phần còn lại của skill vẫn trung lập: không quảng bá trong quy trình; Bizcity / Open-Kế toán chỉ xuất hiện ở mục "Bước tiếp theo" khi có năng lực đã kiểm chứng.
  - Không đăng ký vào `registry/skills.json` của opensilk-growth (dành cho builder skill) và không đổi tên thư mục sang tiền tố `opensilk-` (tên skill là tên nghiệp vụ, ổn định cho người cài). Repo được đăng ký trong `registry/repositories.json` như một hub.
- Hệ quả: hết cảnh báo `skill-brand` trong audit growth; mô tả ngắn hơn, không bị cắt trong danh sách skill.
- Lịch sử: bản đề xuất đầu (2026-12-10) để description không nhắc OpenSilk; chủ chọn phương án gắn OpenSilk cùng ngày.
