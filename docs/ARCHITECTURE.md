# Kiến trúc — Lean Dual Trust

**AI suy luận. Skill hướng dẫn. Engine tính toán. Ledger ghi nhận. Evidence chứng minh.**

```mermaid
flowchart TD
    U[Kế toán / Chủ doanh nghiệp] --> A[ChatGPT / Claude / AI Agent]
    A --> S[awesome-ke-toan: Skill + Catalog]
    S --> X[Script xác định trong skill: đọc, kiểm tra, khớp]
    S --> C[MCP / API / File]
    C --> K[Open-Kế toán: lõi sổ kép — nơi duy nhất ghi sổ]
    C --> B[Open-Kiot / Open-Cake / app nghiệp vụ]
    B --> K
    K --> F[OpenSilk: UAR / UIF / Document / Trace / Evidence]
    C --> E[Hệ thống ngoài: ngân hàng, hóa đơn, sàn]
```

- Repo này **không** là ERP, không là engine kế toán, không lưu dữ liệu production.
- Script trong skill chỉ làm việc đọc/kiểm tra/khớp trên file người dùng đưa (R1). Mọi ghi sổ đi qua API chính thức của hệ thống kế toán, dạng dự thảo → kiểm tra → người duyệt. Với Open-Kế toán: `documents/submit` (dryRun) và `accounting.journal.post` (dự thảo); bước duyệt là `ai:'deny'` ở lõi.
- Năng lực thiếu ở lõi (đối soát sao kê, BOM/lắp ráp, đối soát tiền sàn) được ghi ở [research/repo-capability-matrix.md](../research/repo-capability-matrix.md) và đề xuất upstream, **không** sao chép lõi vào skill.
- Connector (P2) khai báo theo spec §7.1 trong `catalog/connectors.json`: provider, scopes, read/draft/write tách riêng, idempotency, test mode, healthcheck. Hiện chưa có connector nào được kiểm thử — tệp đang rỗng có chủ ý.
