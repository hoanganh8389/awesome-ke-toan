# Backlog triển khai

> Thứ tự trong mỗi phase: điểm giảm dần, đồng điểm thì ưu tiên mức bán lẻ. Sinh từ catalog ngày 2026-12-10; sắp xếp lại khi có phỏng vấn/feedback.

## Việc Phase 0 (spec §10.1)

| Issue | Việc | Trạng thái 2026-12-10 |
|---|---|---|
| AKT-001 | Repo init + AGENTS.md + README VI/EN | xong; repo công khai github.com/hoanganh8389/awesome-ke-toan (2026-12-10) |
| AKT-002 | Source research | xong: 65 nguồn, 44 verified / 19 partial / 1 unverified / 1 deprecated |
| AKT-003 | JTBD + scorecard, chốt 100 | xong: 42 JTBD desk research, 115 ứng viên, 100 canonical; 3 thay đổi đã duyệt (ADR-0004) |
| AKT-004 | Bizcity capability audit | xong: 9 repo, có commit; 2 bản clone không ở main |
| AKT-005 | Skill standard + registry schema | xong: SKILL-STANDARD, validate.mjs |
| AKT-006 | CI + evidence harness | xong: ci.yml, evidence.mjs, secret/link check |
| AKT-007 | invoice-reader | L2 (script) |
| AKT-008 | bank-reconciliation | L2 (script) |
| AKT-009 | tet-gift-box-builder | L2 (script) |
| AKT-010 | Onboarding & packaging | PROMPT.md + ZIP + hướng dẫn; **chưa** thử với người dùng thật |
| AKT-011 | Phase review | research/PHASE-0-REPORT.md |

## P1 — 17 skill còn lại (v0.1, mục tiêu 20 skill L2)

| Thứ tự | ID | Skill | Điểm | Bán lẻ | Mode | Ghi chú |
|---|---|---|---:|---:|---|---|
| 1 | 004 | `invoice-to-excel` — Lô hóa đơn ra Excel chuẩn, báo lỗi và tổng | 88 | 2 | M0 | **L2 (2026-12-10)** — engine chung, ZIP, mua vào/bán ra, mẫu cột; 12 ca. |
| 2 | 054 | `receivable-aging` — Tuổi nợ phải thu | 86 | 1 | M0 | **L2 (2026-12-10)** — sổ 131 / HĐ còn nợ, chỉ định + FIFO, đối chiếu 131; 14 ca (lõi chung với #055 từ 2026-12-11). |
| 3 | 006 | `duplicate-invoice-check` — Phát hiện hóa đơn trùng / nghi trùng | 85 | 2 | M0 | **L2 (2026-12-10)** — danh sách CSV/XML, đối chiếu cổng ↔ sổ; 11 ca. |
| 4 | 022 | `sku-normalizer` — Chuẩn hóa mã SKU, phát hiện trùng, bảng mapping | 83 | 2 | M0 | **L2 (2026-12-10)** — lỗi danh mục, ánh xạ kênh → chuẩn, vòng duyệt; 11 ca. |
| 5 | 028 | `inventory-reconciliation` — Đối chiếu tồn thực tế – sổ kho – sổ cái | 83 | 2 | M0 | **L2 (2026-12-10)** — kiểm kê ↔ sổ kho ↔ sổ cái, chưa kiểm ≠ 0, tồn âm; 13 ca. |
| 6 | 050 | `ecommerce-profit-analyzer` — Lãi thật theo SKU/kênh, doanh thu đa kênh | 80 | 2 | M0 | **L2 (2026-12-10)** — lãi SKU × kênh, phí từ file (không biểu phí), kiểm tra tiền sàn trả; 14 ca. Chưa thử file sàn thật. |
| 7 | 066 | `cost-of-goods-check` — Kiểm tra giá vốn theo chính sách | 80 | 2 | M1 | **L2 (2026-12-10)** — tính lại giá xuất (bình quân cuối kỳ / tức thời / FIFO), ngoại lệ giá vốn; 11 ca. |
| 8 | 068 | `month-end-close` — Khóa sổ cuối tháng: checklist, đối chiếu, vướng mắc | 77 | 2 | M2 | **L2 (2026-12-10)** — bảng trạng thái khóa sổ, ghép kết quả 5 skill, xác nhận có tên người; 12 ca. |
| 9 | 099 | `management-dashboard-builder` — Báo cáo quản trị có định nghĩa chỉ số | 72 | 2 | M1 | **L2 (2026-12-10)** — trang HTML tự chứa + Excel theo cửa hàng / ngày / mặt hàng; lãi gộp để trống khi thiếu giá vốn; lệch tiền theo hình thức; 15 ca |
| 10 | 003 | `input-invoice-sync` — Đồng bộ hóa đơn mua vào (chống trùng, chạy lại an toàn) | 70 | 1 | M2 | **L2 (2026-12-10)** — bản nhập file (CSV cổng / XML / ZIP): sổ mới, trạng thái đi tiến, xung đột giữ sổ, chạy lại cho sổ giống hệt; 16 ca. API hóa đơn được cấp quyền vẫn chặn. |
| 11 | 077 | `tax-risk-scanner` — Rà soát dấu hiệu thiếu/sai hồ sơ thuế | 70 | 1 | M0 | **L2 (2026-12-10)** — 12 dấu hiệu từ dữ liệu người dùng, không kết luận pháp lý; ngưỡng tiền mặt do người dùng nhập; 14 ca. |
| 12 | 081 | `document-trace` — Truy vết chứng từ đầu–cuối, liên kết thiếu | 68 | 2 | M0 | **L2 (2026-12-10)** — chế độ file: 8 loại chứng từ nối theo Tham chiếu, 10 quy tắc liên kết thiếu, lệch tiền theo nhóm, tra hai chiều như `core.trace.lookup`; 15 ca. |
| 13 | 041 | `retail-pos-setup` — Setup cửa hàng: giá, tồn, thu chi, chứng từ | 67 | 2 | M0 | **L2 (2026-12-10)** — kiểm 8 hạng mục thiết lập, so bảng giá đang dùng; hết lỗi mới lập bản dự thảo dạng `core.catalog.import`, chờ duyệt, không gọi API (R2); 14 ca. |
| 14 | 078 | `deductible-expense-check` — Checklist chi phí được trừ theo kỳ | 67 | 1 | M0 | **L2 (2026-12-10)** — kiểm hồ sơ theo điều kiện chuyên gia khai kèm nguồn; không điều kiện dựng sẵn, không kết luận được trừ; 13 ca. |
| 15 | 080 | `tax-inspection-preparation` — Bộ hồ sơ phục vụ kiểm tra thuế | 66 | 1 | M0 | **L2 (2026-12-10)** — đối chiếu danh mục người dùng đưa với thư mục hồ sơ: mục / kỳ thiếu, tệp rỗng / tạm / trùng, vấn đề còn mở từ skill trước, SHA-256 từng tệp; chỉ đọc; 13 ca. |
| 16 | 095 | `excel-to-erp` — Excel → mô hình → BusinessSpec → app mẫu | 64 | 1 | M0 | **L2 (2026-12-10)** — đọc .xlsx / CSV → mô hình bảng, liên kết, công thức, lỗi chặn chuyển dữ liệu, `routing-plan.json` dự thảo đúng schema excel-to-anything (đã chạy thử); dừng trước bước dựng app; 13 ca. |
| 17 | 011 | `purchase-workflow-setup` — Thiết lập quy trình mua hàng: đề nghị → duyệt → PO → nhận → hóa đơn → trả | 62 | 2 | M0 | **L2 (2026-12-10)** — kiểm cấu hình bước / cấp duyệt theo tiền / phân công, kiêm nhiệm; chạy thử trên chứng từ cũ; `*.workflow.yaml` dự thảo (levels, sod) đã qua runtime open-ketoan thật; không số mặc định; 12 ca. |

**Tái sử dụng lõi đã có:** 004, 006 dùng engine invoice-reader; 051 dùng bộ đọc sao kê của bank-reconciliation; 054 có thể đọc từ open-ketoan `/api/v1/reports/aging` hoặc file.

**Chặn đã biết:** 003 cần API hóa đơn được cấp quyền (bản đầu: nhập file); 011, 041, 095 là M3 — bản P1 dừng ở BusinessSpec/cấu hình dự thảo trong sandbox; 068, 081 cần môi trường thử của open-ketoan/open-silk (M2) hoặc chạy ở chế độ file.

## P2 — 30 skill (v0.2, tổng 50)

| ID | Skill | Điểm | Bán lẻ | Mode | Rủi ro |
|---|---|---:|---:|---|---|
| 051 | `bank-statement-reader` — **L2 (2026-12-10)**: sao kê .xlsx / .csv → giao dịch chuẩn, kiểm số dư, gộp nhiều file (bỏ trùng, báo thiếu), CSV cho #052; 14 ca | 86 | 1 | M0 | R1 |
| 046 | `ecommerce-settlement-recon` — **L2 (2026-12-10)**: báo cáo sàn → kiểm từng đơn, so sổ shop, phí theo tháng, ví sàn, rút tiền ↔ sao kê; 11 ca | 85 | 2 | M0 | R1 |
| 047 | `cod-reconciliation` — **L2 (2026-12-10)**: bảng đối soát COD → kiểm từng vận đơn, khoản trừ sai, so sổ shop, phiên ↔ sao kê; 11 ca | 85 | 2 | M0 | R1 |
| 101 | `pos-shift-close` — **L2 (2026-12-10)**: giao dịch POS → chốt ca theo phương thức, tiền mặt đếm, chuyển khoản ↔ sao kê, thẻ ↔ máy thẻ, gợi ý ghi sai phương thức; 11 ca | 85 | 2 | M0 | R1 |
| 055 | `payable-aging` — **L2 (2026-12-11)**: sổ 331 / HĐ mua còn nợ → tuổi nợ theo nhà cung cấp, sắp đến hạn 7 / 8–30 / sau 30 ngày, lịch trả, điều khoản từng nhà cung cấp, đối chiếu 331; lõi chung với #054; 11 ca | 81 | 1 | M0 | R1 |
| 062 | `journal-entry-assistant` | 81 | 1 | M0 | R1 |
| 067 | `trial-balance-validator` | 81 | 1 | M0 | R1 |
| 072 | `vat-reconciliation` | 80 | 2 | M1 | R1 |
| 053 | `payment-auto-matching` | 77 | 2 | M2 | R2 |
| 063 | `auto-posting-policy` | 75 | 2 | M3 | R3 |
| 005 | `invoice-validator` | 75 | 1 | M0 | R1 |
| 102 | `pos-einvoice-match` | 74 | 2 | M1 | R1 |
| 007 | `invoice-matching` | 73 | 2 | M2 | R1 |
| 009 | `missing-document-check` | 73 | 1 | M0 | R1 |
| 017 | `three-way-matching` | 72 | 2 | M2 | R1 |
| 032 | `bom-builder` | 71 | 2 | M1 | R1 |
| 071 | `vietnam-tax-assistant` | 71 | 1 | M0 | R1 |
| 027 | `min-max-stock` | 70 | 2 | M1 | R1 |
| 031 | `combo-builder` | 70 | 2 | M3 | R2 |
| 103 | `marketplace-withheld-tax-check` | 70 | 2 | M0 | R1 |
| 019 | `purchase-cost-allocation` | 68 | 2 | M1 | R1 |
| 002 | `invoice-collector` | 68 | 1 | M2 | R1 |
| 021 | `item-master-setup` | 67 | 2 | M3 | R2 |
| 013 | `purchase-approval-policy` | 67 | 1 | M3 | R2 |
| 083 | `ledger-trace` | 67 | 1 | M2 | R1 |
| 024 | `lot-expiry-tracker` | 66 | 2 | M2 | R1 |
| 044 | `shopee-order-sync` | 66 | 2 | M2 | R1 |
| 045 | `tiktok-shop-sync` | 66 | 2 | M2 | R1 |
| 042 | `sales-workflow-setup` | 65 | 2 | M3 | R2 |
| 058 | `cash-flow-forecast` | 65 | 1 | M1 | R1 |

## P3 — 50 skill (v1.0, tổng 100)

| ID | Skill | Điểm | Bán lẻ | Mode | Rủi ro |
|---|---|---:|---:|---|---|
| 056 | `debt-confirmation` | 68 | 1 | M1 | R1 |
| 048 | `sales-return-automation` | 67 | 2 | M3 | R2 |
| 035 | `promotion-cost-analyzer` | 66 | 2 | M0 | R1 |
| 040 | `promotion-tax-check` | 66 | 2 | M0 | R1 |
| 084 | `revenue-integrity-check` | 66 | 2 | M2 | R1 |
| 065 | `depreciation-calculator` | 66 | 0 | M1 | R1 |
| 085 | `inventory-integrity-check` | 65 | 2 | M2 | R1 |
| 020 | `supplier-payment-plan` | 65 | 1 | M1 | R1 |
| 070 | `accounting-error-doctor` | 65 | 1 | M2 | R2 |
| 064 | `prepaid-expense-allocation` | 65 | 0 | M1 | R1 |
| 082 | `product-trace` | 64 | 2 | M2 | R1 |
| 061 | `chart-of-accounts-setup` | 64 | 1 | M3 | R2 |
| 073 | `vat-return-preparation` | 64 | 1 | M2 | R3 |
| 026 | `fifo-fefo-setup` | 63 | 2 | M3 | R2 |
| 090 | `business-health-check` | 63 | 1 | M1 | R1 |
| 010 | `document-organizer` | 63 | 0 | M1 | R1 |
| 029 | `internal-transfer-setup` | 62 | 2 | M3 | R2 |
| 069 | `year-end-close` | 62 | 1 | M2 | R2 |
| 079 | `tax-deadline-monitor` | 62 | 1 | M2 | R1 |
| 097 | `business-process-designer` | 62 | 1 | M1 | R0 |
| 060 | `expense-approval-setup` | 62 | 0 | M3 | R2 |
| 034 | `buy-x-get-y-setup` | 60 | 2 | M3 | R2 |
| 092 | `retail-chain-setup` | 60 | 2 | M3 | R2 |
| 008 | `supplier-verification` | 60 | 1 | M0 | R1 |
| 057 | `payment-reminder` | 60 | 1 | M2 | R2 |
| 015 | `purchase-price-policy` | 59 | 2 | M3 | R2 |
| 043 | `sales-price-policy` | 59 | 2 | M3 | R2 |
| 086 | `fraud-risk-detection` | 59 | 1 | M1 | R1 |
| 098 | `role-permission-setup` | 59 | 1 | M3 | R2 |
| 014 | `supplier-contract-manager` | 58 | 1 | M1 | R1 |
| 025 | `serial-number-tracker` | 58 | 1 | M2 | R1 |
| 094 | `accounting-system-setup` | 58 | 1 | M3 | R2 |
| 100 | `business-automation-audit` | 58 | 1 | M1 | R0 |
| 038 | `material-consumption-check` | 58 | 0 | M1 | R1 |
| 018 | `auto-goods-receipt` | 56 | 2 | M2 | R2 |
| 076 | `e-invoice-issuance-setup` | 56 | 2 | M3 | R3 |
| 091 | `business-setup` | 56 | 2 | M3 | R2 |
| 039 | `assembly-disassembly-setup` | 55 | 2 | M3 | R2 |
| 093 | `ecommerce-business-setup` | 55 | 2 | M3 | R2 |
| 059 | `cash-shortage-alert` | 55 | 1 | M2 | R1 |
| 096 | `legacy-software-migration` | 55 | 1 | M3 | R3 |
| 030 | `asset-lifecycle-setup` | 55 | 0 | M3 | R2 |
| 037 | `production-costing` | 55 | 0 | M1 | R1 |
| 074 | `corporate-income-tax-prep` | 55 | 0 | M1 | R2 |
| 087 | `internal-control-review` | 54 | 1 | M1 | R1 |
| 088 | `audit-evidence-pack` | 54 | 1 | M1 | R1 |
| 075 | `personal-income-tax-prep` | 52 | 0 | M1 | R2 |
| 023 | `barcode-setup` | 51 | 2 | M3 | R2 |
| 049 | `loyalty-program-setup` | 51 | 2 | M3 | R2 |
| 089 | `tax-transparency-portal` | 45 | 1 | M3 | R3 |
