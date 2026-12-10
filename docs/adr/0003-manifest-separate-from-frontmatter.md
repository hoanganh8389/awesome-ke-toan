# ADR-0003: Metadata catalog nằm ở manifest.json, không ở frontmatter SKILL.md

- Trạng thái: chấp nhận · 2026-12-10
- Bối cảnh: Chuẩn Agent Skills chỉ cho phép `name`, `description`, `license`, `compatibility`, `metadata` (chuỗi→chuỗi), `allowed-tools`. Spec §6.2 cần ~30 trường.
- Quyết định: Frontmatter chỉ dùng khóa chuẩn (+ `metadata.catalog-id`, `version`, `maturity`). Các trường còn lại ở `manifest.json`. `scripts/validate.mjs` từ chối khóa frontmatter ngoài chuẩn và kiểm tra manifest khớp catalog.
