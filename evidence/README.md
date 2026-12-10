# Evidence Ledger

**Every Test Is an Asset. Every Failure Is a Lesson. Every Release Must Have Evidence.**

- Bản ghi: `evidence/<skill>/<version>/<run-id>.json`, sinh bằng `npm run evidence` (spec §9.4). Chứa commit, runtime, hash fixture, từng assertion, số pass/fail, giới hạn; **không** chứa dữ liệu đầu vào, bí mật hay suy luận của model.
- `model` ghi rõ "none — deterministic script path": bản ghi hiện chỉ chứng minh đường script. Đường AI (PDF/ảnh, prompt fallback) chưa có bằng chứng tự động.
- `manual_baseline_if_measured` = `null`: **chưa đo** thời gian làm tay; không công bố tỷ lệ tiết kiệm.
- Tái lập: `git checkout <commit> && npm run evidence`. `fixture_hash` phải trùng.
- Bản ghi phát hành phải được sinh trên commit sạch (`worktree_dirty: false`).
- Khi OpenSilk Evidence Ledger (`core.evidence.*`) có API ghi công khai, thêm adapter tối thiểu thay vì tạo engine mới.

Thất bại: [FAILURE-LEDGER.md](FAILURE-LEDGER.md).
