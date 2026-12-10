# Sổ ghi khoảng trống cổng AI của Open-Kế toán (OKG ledger)

**Mục đích** (chủ dự án yêu cầu 2026-12-10): ghi lại mọi skill có liên quan tới Open-Kế toán mà **AI chưa gọi được qua MCP / API**. Sau khi xong đợt dựng skill, sổ này là đầu vào để nghiên cứu và lập tài liệu phát triển các cổng cho AI.

Sổ chỉ ghi **điều đã thấy trong mã**, có `file:dòng`. Phần "Hướng nghiên cứu" là câu hỏi để mở, chưa phải thiết kế và chưa phải đề xuất đã duyệt.

## Cách ghi tiếp
- Mỗi skill mới có liên quan tới Open-Kế toán (đọc, đối chiếu, nhập, xem trước) phải thêm một mục `OKG-NNN` **trong cùng commit với skill**. Tra trước, không ghi trùng.
- Ghi đúng cờ `expose` đọc được trong mã; không đoán.
- Đóng một mục (trạng thái `đã có cổng`) chỉ khi đã kiểm thử gọi thật qua MCP / API, có bằng chứng.

## Quy tắc của Open-Kế toán (đã đọc)

| Điều | Bằng chứng |
|---|---|
| Công cụ MCP **chỉ sinh từ action** (`defineAction`) có `expose.mcp` và `expose.ai` ∈ `read` / `propose` | apps/api/src/modules/system/mcp.routes.ts:11, :43 |
| Route Fastify viết thẳng (`r.get('/api/v1/...')`, không qua action) **không bao giờ là công cụ MCP** | như trên; ví dụ apps/api/src/phan-he/ke-toan/reports/report.routes.ts:317 |
| Công cụ ghi (`propose`) trả bản xem trước + `confirm_token` (900 s, dùng một lần) | mcp.routes.ts:163 (theo research/repo-capability-matrix.md) |
| `ai: 'deny'` = AI không được gọi, kể cả qua HTTP bằng khóa của AI | các action ghi chú thích bên dưới |

**Phiên bản đã đọc:** open-ketoan `af5305ec` (2026-11-06), nhánh `feat/phase-028-w1-vai-tro-bo-sung`, **không phải main**. Khi nghiên cứu phải đọc lại ở main hoặc tag phát hành.

## Phân loại khoảng trống

| Mã | Nghĩa |
|---|---|
| G1 | Có route HTTP thường, không phải action → AI không gọi được qua MCP |
| G2 | Có action với `ai: 'read'` nhưng `mcp: false` (hoặc không khai `mcp`) → không có công cụ MCP |
| G3 | Có action ghi nhưng `ai: 'deny'`; chưa có lối `propose` (dự thảo + duyệt) cho AI |
| G4 | Không thấy năng lực trong mã |
| G5 | Chưa khảo sát (phải đọc mã trước khi kết luận) |
| ✓ | AI gọi được qua MCP (`mcp: true`, `ai: read/propose`); chưa kiểm thử tích hợp với skill |

## Sổ ghi

| Mã | Skill | AI cần gì | Open-Kế toán hiện có | Khoảng trống | Hướng nghiên cứu | Trạng thái |
|---|---|---|---|---|---|---|
| OKG-001 | #001 invoice-reader | đọc: chuẩn hóa + báo trùng hóa đơn trước khi nhập | `POST /api/v1/purchase/invoices/prepare`: `mcp: false`, `ai: 'read'` — apps/api/src/phan-he/mua-hang/hoa-don-routes.ts:91 | G2 | Bật `mcp: true` cho action chỉ đọc, không lưu này? | mở |
| OKG-002 | #004 invoice-to-excel | đề xuất: nhập bảng kê hóa đơn sạch thành chứng từ chưa ghi sổ | `POST /api/v1/purchase/invoices/import`: `mcp: false`, `ai: 'deny'` — hoa-don-routes.ts:101 | G3 | Lối `propose` (xem trước + `confirm_token`, người duyệt) thay cho `deny`? | mở |
| OKG-003 | #003 input-invoice-sync | đọc đối chiếu cổng ↔ sổ; đề xuất nhập danh sách cổng | `GET /api/v1/authority-invoices/reconcile` (route thường, `reports:read`) — apps/api/src/phan-he/thue/authority-invoices/authority-invoice.routes.ts:99; `PUT /api/v1/authority-invoices`: `mcp: false`, `ai: 'deny'` — :172 | G1 (đọc), G3 (nhập) | Action `read` cho reconcile; `propose` cho nhập (khóa trùng: chiều + MST bán + ký hiệu + số, như skill) | mở |
| OKG-004 | #006 duplicate-invoice-check | đọc: danh sách hóa đơn cổng và sổ để đối chiếu | cùng `GET /api/v1/authority-invoices/reconcile` — :99 | G1 | Gộp với OKG-003 | mở |
| OKG-005 | #077 tax-risk-scanner | đọc: cảnh báo hóa đơn mua vào rủi ro, danh sách NNT rủi ro | `GET /api/v1/invoice-risks` (`reports:read`) — :114; `GET /api/v1/risky-taxpayers` (`catalog:read`) — :152; ghi danh sách: `ai: 'deny'` — :268, :292 | G1 | Action `read` cho hai route; giữ `deny` cho ghi danh sách | mở |
| OKG-006 | #028 inventory-reconciliation | đọc: đối chiếu sổ chi tiết kho ↔ TK hàng tồn kho | `GET /api/v1/inventory/reconcile` (route thường) — apps/api/src/modules/inventory/inventory-report.routes.ts:59 | G1 | Action `read` | mở |
| OKG-007 | #054 receivable-aging | đọc: tuổi nợ phải thu | `GET /api/v1/reports/aging`, `/aging-due` (route thường) — report.routes.ts:211, :221. MCP có `accounting.debts.partner-balances` (`mcp: true`, `ai: 'read'`, report.actions.ts:69), chỉ là số dư, không theo tuổi | G1 | Action `read` cho aging; hoặc mở rộng partner-balances | mở |
| OKG-008 | #052 bank-reconciliation | đọc số dư TK 112; nhập sao kê, khớp giao dịch | ✓ `accounting.cash.balances` (`mcp: true`, `ai: 'read'`) — report.actions.ts:59. Nhập sao kê / máy khớp: không thấy | ✓ (đọc), G4 (sao kê) | Cổng nhận sao kê + đề xuất khớp (`propose`) | mở (một phần) |
| OKG-009 | #068 month-end-close | đọc: xem trước kết chuyển; đọc bảng cân đối | `POST /api/v1/closing/preview`: `mcp: false`, `ai: 'read'` — packages/kernel/src/modules/closing/closing.routes.ts:89. ✓ `accounting.report.trial-balance` (`mcp: true`, `ai: 'read'`, report.actions.ts:49). `closing/run`, `year-end`, `periods/locks`: `ai: 'deny'` — :103, :111; period.routes.ts | G2 (preview) | Bật `mcp` cho preview. **Giữ `deny`** cho chạy khóa sổ / khóa kỳ — đó là chủ ý, không phải khoảng trống | mở |
| OKG-010 | #099 management-dashboard-builder | đọc: doanh thu, trả hàng, thuế, tiền vào theo ngày | `GET /api/v1/reports/dashboard` (route thường, không khai quyền AI) — report.routes.ts:317 | G1 | Action `read`; thêm chiều cửa hàng / chi nhánh (skill tính theo cửa hàng) | mở |
| OKG-011 | #022 sku-normalizer | đọc: xem trước gộp mã; đề xuất gộp / thêm mã | `core.item.merge-preview`: `ai: 'read'`, không khai `mcp` — apps/api/src/modules/catalog/item.actions.ts:179; `core.item.upsert`: `ai: 'deny'` — masterdata.actions.ts:77 | G2 (preview), G3 (gộp / thêm) | `mcp: true` cho preview; `propose` cho gộp mã | mở |
| OKG-012 | nhiều skill (#001, #004, #052, #066, #068…) | đề xuất: gửi chứng từ dự thảo vào sổ | `core.document.submit` (`POST /api/v1/documents/submit`, có dryRun): `ai: 'deny'`, không khai `mcp` — packages/kernel/src/modules/documents/document.actions.ts:119 (dòng expose :132) | G3 | Đây là cổng nhận chứng từ chung. Nghiên cứu lối `propose` (dryRun trả bản xem trước + `confirm_token`, người duyệt) — mục ưu tiên | mở |
| OKG-013 | #066 cost-of-goods-check | đọc: giá xuất kho theo phương pháp, sổ chi tiết vật tư | chưa đọc | G5 | Khảo sát module inventory / costing | mở |
| OKG-014 | #050 ecommerce-profit-analyzer | đọc: doanh thu, phí, giá vốn theo kênh / SKU | chưa đọc (có `GET /api/v1/reports/expense-by-dimension`, route thường — report.routes.ts:188; chưa xác định có chiều kênh) | G5 | Khảo sát chiều kênh bán / SKU | mở |
| OKG-015 | #033 tet-gift-box-builder | đề xuất: chứng từ lắp ráp (xuất thành phần, nhập thành phẩm) | SKU loại combo chỉ phân loại; không thấy BOM / lắp ráp | G4 | Cổng chứng từ lắp ráp | mở |
| OKG-016 | #081 document-trace | đọc: truy vết chứng từ hai chiều theo liên kết (nhiều bước) | open-silk: `core.trace.lookup` `expose: { http GET /api/v1/trace, mcp: true, ai: 'read' }` — packages/platform/src/core/trace-lookup.ts:278–289 @d7b486d3. Open-Kế toán @af5305ec: có bảng `document_links` và action `core.document-link.list` (GET /api/v1/document-links, **một bước**) với `mcp: false`, `ai: 'read'` — apps/api/src/modules/doc-refs/doc-ref.routes.ts:54–62; không tìm thấy `core.trace.lookup` | G2 | Bật `mcp: true` cho `core.document-link.list`; đưa `core.trace.lookup` (nhiều bước, giới hạn độ sâu / số nút) của open-silk vào Open-Kế toán khi chuyển nền. Skill hiện chạy chế độ file, `result.json` cùng dạng nút / cạnh | mở |
| OKG-017 | #041 retail-pos-setup | đề xuất: nạp danh mục hàng, đơn vị, bảng giá, giá, gán chi nhánh (bản dự thảo chờ duyệt) | `core.catalog.import` (POST /api/v1/catalog/import) `mcp: false, ai: 'deny'` — apps/api/src/modules/catalog/catalog.routes.ts:255–264; `core.catalog.products-import` **có `dryRun` mặc định true** nhưng vẫn `ai: 'deny'` — :280–289; `core.price-list.prices-save` :242 `ai: 'deny'` @af5305ec | G3 | Mở lối `propose` cho `core.catalog.import` / `products-import` chỉ với `dryRun: true` (kiểm từng dòng, không ghi) để AI nộp bản dự thảo; giữ `deny` cho lần ghi thật. Skill đã lập bản dự thảo đúng dạng đầu vào `core.catalog.import` | mở |
| OKG-018 | #041 retail-pos-setup | đọc: bảng giá đang dùng để so trước khi đổi giá | `GET /api/v1/catalog/price-lists`, `/price-lists/:code/rows`, `/catalog/feed/prices` là route thường — catalog.routes.ts:95–124 @af5305ec | G1 | Chuyển thành action `read` có `mcp: true` (quyền `catalog:read`) | mở |
| OKG-019 | #041 retail-pos-setup | đề xuất: hình thức thanh toán, lý do thu chi, chi nhánh, kho | `core.payment-method.upsert` packages/kernel/src/modules/posting-config/posting-config.routes.ts:205–208, `core.posting-reason.upsert` :122, `core.branch.create` apps/api/src/modules/branches/branch.routes.ts:45, `core.warehouse.create` apps/api/src/modules/warehouses/warehouse.routes.ts:164 — đều `mcp: false, ai: 'deny'` @af5305ec | G3 | Lối `propose` qua `core.document.submit` (OKG-012) cho gói thiết lập, người có quyền duyệt; giữ `deny` cho ghi trực tiếp | mở |
| OKG-020 | #041 retail-pos-setup | đề xuất: tồn kho đầu kỳ theo kho, đánh số chứng từ | Không tìm thấy action nạp tồn đầu kỳ theo mặt hàng (chỉ có `core.opening-balance.create` cho số dư tài khoản, voucher.routes.ts:56, `ai: 'deny'`) và không tìm thấy action cấu hình đánh số chứng từ @af5305ec | G4 | Khảo sát lại ở main; nếu chưa có thì đề xuất action nạp tồn đầu có `dryRun` và cấu hình đánh số | mở |
| OKG-021 | #078 deductible-expense-check | đề xuất: ghi kết luận "không được trừ" của kế toán trưởng vào chứng từ | `core.tax-info.save` (PUT /api/v1/tax-info/:eventId) có trường `deductible` theo chứng từ, `mcp: false, ai: 'deny'` — packages/kernel/src/modules/tax-info/tax-info.routes.ts:57–67 @af5305ec | G3 | Lối `propose` (đề xuất cờ `deductible` theo lô, kèm nguồn quy tắc và người kết luận) để người có quyền duyệt; giữ `deny` cho ghi trực tiếp | mở |
| OKG-022 | #078 deductible-expense-check | đọc: số liệu tờ khai quyết toán TNDN đang lập (chỉ tiêu B4 "Chi phí không được trừ" là ô nhập tay) | `GET /api/v1/cit-returns/build` là route thường — apps/api/src/phan-he/thue/statements/statements.routes.ts:64; B4 `manual: true` — cit-return.service.ts:42; `thue.cit-return.save` `ai: 'deny'` — statements.routes.ts:149–156 @af5305ec | G1 | Chuyển `cit-returns/build` thành action `read` có `mcp: true`; giữ `deny` cho lưu tờ khai | mở |
| OKG-023 | #080 tax-inspection-preparation | đọc: sổ nhật ký chung, sổ chi tiết tài khoản, bảng kê chứng từ, bảng tổng hợp thuế GTGT, B01, kiểm tra chứng từ — để AI tự xuất vào thư mục hồ sơ kiểm tra | `GET /api/v1/reports/account-ledger` (report.routes.ts:68), `balance-sheet` (:105), `tax-summary` (:111), `voucher-listing` (:173), `document-checks` (:270), `journal` (:276) là route thường, không có action / MCP — apps/api/src/phan-he/ke-toan/reports/report.routes.ts; MCP chỉ có trial-balance, cash.balances, partner-balances, income-statement — report.actions.ts:49–94 @af5305ec | G1 | Thêm action `read` có `mcp: true` cho các báo cáo trên (cùng bộ lọc kỳ, chi nhánh) | mở |
| OKG-024 | #080 tax-inspection-preparation | đọc: danh sách tệp đính kèm của chứng từ và tải tệp, để gom hồ sơ gốc theo mục yêu cầu | `core.document-attachment.list` `mcp: false, ai: 'read'` — apps/api/src/modules/doc-refs/doc-ref.routes.ts:65–70; tải tệp `GET /api/v1/document-attachments/:id/file` là route thường — doc-ref.routes.ts:117; `core.evidence.get` đã có MCP read — apps/api/src/modules/system/evidence.routes.ts:37 @af5305ec | G2 | Bật `mcp: true` cho `document-attachment.list`; thêm action `read` tải tệp (giới hạn kích thước, ghi nhật ký) | mở |
| OKG-025 | #095 excel-to-erp | đọc: xem trước sheet khách hàng / nhà cung cấp, tồn đầu, giá mua từ file Excel so với sổ, trước khi người dùng duyệt nạp | `core.partner.validate` `mcp: false, ai: 'read'` — apps/api/src/modules/partners/partner.routes.ts:224–227; `mua-hang.stock.init-reconcile-preview`, `init-prices-preview`, `init-max-preview` `mcp: false, ai: 'read'` — apps/api/src/phan-he/mua-hang/ton-max-routes.ts:186–189, 205–208, 224–227 @af5305ec | G2 | Bật `mcp: true` cho các action xem trước (chỉ đọc, nhận tệp: giới hạn kích thước) | mở |
| OKG-026 | #095 excel-to-erp | đề xuất: nạp khách hàng / nhà cung cấp, cân tồn đầu, giá mua từ file đã duyệt | `core.partner.sync` (PUT /api/v1/partners) `ai: 'deny'` — partner.routes.ts:291–295; `mua-hang.stock.init-reconcile-import` (ghi sổ ngay), `init-prices-import` `ai: 'deny'` — ton-max-routes.ts:196–199, 215–218 @af5305ec; mặt hàng: OKG-017 | G3 | Lối `propose`: AI gửi lô đã xem trước, người có quyền duyệt rồi mới ghi; cân tồn ghi sổ nên giữ duyệt bắt buộc | mở |

## Việc khi nghiên cứu (sau đợt dựng skill)
1. Đọc lại Open-Kế toán ở main / tag phát hành; cập nhật từng dòng `file:dòng`.
2. Gom các mục G1 / G2 (chỉ đọc) thành một đề xuất. Rủi ro thấp: chuyển route thường thành action `read` có `mcp: true`.
3. Các mục G3: nghiên cứu lối `propose` thống nhất qua `core.document.submit` (OKG-012), với người duyệt và nhật ký kiểm toán. Không đề xuất mở `deny` cho thao tác ghi sổ, khóa kỳ, khóa sổ.
4. Lập tài liệu nghiên cứu phát triển cổng (vị trí do chủ dự án chọn). Mỗi mục OKG trỏ tới phần tài liệu tương ứng.
