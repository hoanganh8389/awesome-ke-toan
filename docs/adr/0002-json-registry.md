# ADR-0002: Registry dạng JSON thay cho YAML

- Trạng thái: chấp nhận · 2026-12-10
- Bối cảnh: Spec §6 gợi ý `catalog/skills.yaml`. Đọc YAML cần thư viện (ADR-0001 không dùng dependency).
- Quyết định: `catalog/skills.json`, `catalog/packs.json`, `skills/*/manifest.json` là nguồn chuẩn. `research/source-registry.yaml` giữ YAML vì là tài liệu đọc, không được script đọc.
- Hệ quả: validate và sinh tài liệu không cần thư viện. Có thể xuất YAML sau nếu cộng đồng cần.
