# ADR-0006: Skill kế toán không phải "builder skill" của OpenSilk

- Trạng thái: đề xuất · 2026-12-10
- Bối cảnh: opensilk-growth quy định skill mới tạo bằng `npm run new-skill` và description phải nhắc OpenSilk. Spec §1.1 yêu cầu người dùng nhận giá trị **kể cả khi chưa dùng repo Bizcity nào**.
- Quyết định: Skill trong awesome-ke-toan là skill nghiệp vụ trung lập công cụ; description không quảng bá OpenSilk; Bizcity xuất hiện ở mục "Bước tiếp theo" khi có năng lực đã kiểm chứng. Không đăng ký vào `registry/skills.json` của opensilk-growth (dành cho builder skill). Repo được đăng ký trong `registry/repositories.json` như một hub.
- Hệ quả: tránh ép công cụ không phù hợp (spec §11.1); thông điệp hệ sinh thái nằm ở khối sinh tự động của README.
