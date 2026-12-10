# Bizcity Open — năng lực thực tế (capability audit)

Ngày: 2026-12-10 · Phương pháp: đọc mã nguồn bản clone cục bộ (chỉ đọc), ghi `file:dòng`. **Chỉ ghi điều đã thấy trong code**; `planned` = có tài liệu, chưa có mã. Không có mục nào ở đây là "đã tích hợp với awesome-ke-toan" — mọi tích hợp đều **chưa kiểm thử**.

## Phiên bản đã đọc

| Repo | Commit | Ngày | Nhánh của bản clone |
|---|---|---|---|
| open-ketoan | af5305ec | 2026-11-06 | feat/phase-028-w1-vai-tro-bo-sung (**không phải main**) |
| open-kiot | ebe19888 | 2026-11-27 | docs/ba-vai-open-core (**không phải main**) |
| open-cake | 89cf4597 | 2026-12-01 | main |
| open-silk | 58f5795b | 2026-12-10 | main |
| clone-everything | 3f59c4a7 | 2026-12-03 | main |
| excel-to-anything | 53faae58 | 2026-12-03 | main |
| open-setup (main clone) | 4335ba3a | 2026-11-21 | feat/w1-khung-app |
| opensilk-accounting-kit | e3e3aff6 | 2026-12-01 | main |
| opensilk-skills | 70608dd5 | 2026-12-01 | main |

> Việc cần làm trước khi tích hợp thật: đọc lại open-ketoan và open-kiot ở **main** (hoặc tag phát hành), pin commit vào `catalog/connectors.json`.

## Theo nhóm năng lực

| Năng lực | Repo | Giao diện | Trạng thái | Bằng chứng |
|---|---|---|---|---|
| MCP endpoint | open-ketoan | `POST /mcp` (tools/list, tools/call); công cụ ghi trả preview + `confirm_token` (900 s, dùng một lần) | available | apps/api/src/modules/system/mcp.routes.ts:163 |
| Đọc số dư, cân đối, công nợ | open-ketoan | MCP `accounting.balance.get`, `accounting.report.trial-balance`, `accounting.cash.balances`, `accounting.debts.partner-balances`, `accounting.report.income-statement` | available | reports/report.actions.ts:27-94 |
| Dự thảo bút toán | open-ketoan | MCP `accounting.journal.post` (dự thảo); `accounting.journal.approve` là `mcp:false`, `ai:'deny'` | available | vouchers/voucher.actions.ts:21,48 |
| Nhận chứng từ vào sổ (không cần tài khoản) | open-ketoan | `POST /api/v1/documents/submit` (dryRun); docType sale, sale_return, purchase, purchase_return, transfer, stock_adjustment, cash_transfer, customer_payment, supplier_payment, manual_journal | available | kernel/documents/document.actions.ts:119-132; docs/contracts/BIZCITY-LEDGER-INTAKE-v1.schema.json |
| Khóa kỳ | open-ketoan | `/api/v1/periods/locks…` (`ai:'deny'`) | available | kernel/periods/period.routes.ts:111 |
| Khóa sổ | open-ketoan | `/api/v1/closing/preview|run|year-end` | available | closing.routes.ts:89 |
| Hóa đơn mua vào | open-ketoan | `POST /api/v1/purchase/invoices/prepare` (chuẩn hóa, không lưu), `/import` (≤ 500), `/scan` (gọi AI ngoài) — đều `mcp:false` | available (HTTP) | phan-he/mua-hang/hoa-don-routes.ts:88,98,122 |
| Hóa đơn từ cổng thuế, rủi ro hóa đơn | open-ketoan | `PUT /api/v1/authority-invoices`, `GET …/reconcile`, `GET /api/v1/invoice-risks`; XML đọc ở web client, server nhận JSON | available | thue/authority-invoices/authority-invoice.routes.ts |
| Sao kê ngân hàng / máy đối soát | — | — | **not-found** | open-ketoan fault-catalog.ts:1647 ghi "hoãn: chưa có dữ liệu sao kê" |
| Xác nhận tiền về thủ công | open-ketoan | `POST /api/v1/documents/:id/confirm-receipt` | partial | kernel/documents/receipt-confirmation.ts:9 |
| Tuổi nợ | open-ketoan | `GET /api/v1/reports/aging`, `/aging-due` (HTTP) | available | report.routes.ts:211,221 |
| Item master | open-ketoan, open-silk | `/api/v1/items/upsert`…; open-silk `catalog.item.*` (MCP) | available | catalog/masterdata.actions.ts:71; packages/catalog |
| Combo | open-ketoan | SKU loại `combo` (chỉ phân loại; "phá combo phải có chứng từ") | partial | mua-hang/domain/src/ma-hang.ts:14 |
| BOM / lắp ráp | — | — | **not-found** | accounting-kit ghi manufacturing-costing `planned` |
| Lô / hạn dùng | open-ketoan | `GET /api/v1/purchase/lots` (phía mua) | partial | phan-he/mua-hang/routes.ts:87 |
| Serial | open-silk | hàm `recordSerialSteps` (chưa có HTTP/MCP) | partial | platform/src/core/item-serials.ts:3 |
| Truy vết, bằng chứng | open-silk | MCP `core.trace.lookup`, `core.item.journey`, `core.evidence.get/verify`, `core.trust.summary`, `core.money.audit` | available | core/trace-lookup.ts:289; core/evidence-actions.ts:36 |
| Retail MCP (bán hàng POS) | open-kiot | `retail.sale.commit`… | **planned** (tài liệu ghi "chưa có mã") | docs/contracts/BIZCITY-RETAIL-MCP-v1.md |
| Đối soát tiền sàn / COD | — | — | **not-found** | — |
| Đơn từ sự kiện POS | open-cake | `POST /ingress/v1/pos-events`, `/api/v1/order-requests` (payment `cod`/`bank_transfer`), chưa ghi sổ | available | apps/api/src/orders/pos-events.ts:3 |
| Chế độ kế toán | open-ketoan | enum `vn-tt99-2025`, `vn-tt200-2014`, `vn-tt133-2016`, `vn-tt152-2025`; chỉ có một hệ thống tài khoản và một posting pack TT99 | partial | kernel/posting-config/profile.ts:19 |
| BusinessSpec | clone-everything | `contracts/business-spec.schema.json` | available | — |
| Excel → app, bằng chứng di trú | excel-to-anything | skill + excel-evidence/reconciliation schema (đối chiếu số dòng, tổng — không phải đối soát ngân hàng) | available | contracts/*.schema.json |

## Hệ quả cho thiết kế

1. **Zero Core Duplication giữ được**: ba skill đầu không trùng năng lực lõi nào. invoice-reader đọc XML phía người dùng (open-ketoan cũng chỉ đọc XML ở web client, server nhận JSON); bank-reconciliation và tet-gift-box-builder lấp khoảng trống `not-found`.
2. **Đề xuất upstream (chưa mở issue — cần chủ dự án đồng ý):**
   - open-ketoan: nhận sao kê + kết quả đối soát (để fault-catalog.ts:1647 hết "hoãn"); đưa `purchase/invoices/prepare` ra MCP ở mức `read`.
   - open-ketoan / open-silk: loại chứng từ lắp ráp/tháo bộ (assembly) và cấu trúc BOM có phiên bản.
   - open-kiot: hiện thực Retail MCP và sự kiện `settlement.mismatch`.
3. **Ghi sổ** luôn qua open-ketoan (`documents/submit` dryRun → dự thảo → người duyệt). Skill không bao giờ gọi `approve`; điều này khớp với `ai:'deny'` của lõi.
