# Báo cáo Phase 0 — awesome-ke-toan

Ngày 2026-12-10 · Người đọc: chủ dự án Bizcity Open · Theo spec §12.

## 1. Repo
- **Chỉ có ở máy local:** `d:\projects\awesome-ke-toan`, nhánh `main`. **Chưa tạo repo GitHub, chưa push** — tạo repo công khai là hành động ra ngoài, cần chủ dự án đồng ý.
- Commit chứa mã được kiểm thử: `cfbddea`; bản ghi evidence: `293fc7d`.
- Lệnh để chủ dự án tạo và push (sau khi duyệt):
  ```bash
  cd d:/projects/awesome-ke-toan
  gh repo create hoanganh8389/awesome-ke-toan --public --source . --remote origin --description "Awesome Kế Toán: AI skills cho kế toán Việt Nam, trọng tâm bán lẻ — có kiểm thử và bằng chứng"
  git push -u origin main
  ```
  Sau đó: bật bảo vệ nhánh `main`; push nhánh `feat/register-awesome-ke-toan` của opensilk-growth và mở PR (nhánh này đã có link tới repo mới nên chỉ merge sau khi repo tồn tại); tạo Release v0.1.0-p0 đính kèm `dist/*.zip` + `SHA256SUMS`.

## 2. Nguồn và phương pháp
- [source-registry.yaml](source-registry.yaml): **65 nguồn** — 44 verified, 19 partial, 1 unverified, 1 deprecated. Repo GitHub có commit SHA, giấy phép, số sao, lần push cuối (lấy bằng `gh api`); trang web đọc ngày 2026-12-10.
- [jtbd.md](jtbd.md): **42 JTBD**, desk research từ ~50 nguồn công khai (blog nhà cung cấp, báo, hỏi đáp pháp luật). **Không có phỏng vấn nào**; 9 mục là giả thuyết. Mẫu phỏng vấn: [interview-guide.md](interview-guide.md).
- Phát hiện quan trọng (có thể làm sai skill nếu bỏ qua):
  1. Định dạng XML hóa đơn đã đổi hai lần sau QĐ 1450: **QĐ 1233/QĐ-CT (27/08/2026)** là hiện hành; thêm `TChat=5`, mã thuế suất `CTTC/KTPVDC/KTGTT`, PBan 2.1.1. Spec dự án chỉ nêu QĐ 1450. Đã sửa parser (AKT-F-003).
  2. **NĐ 254/2026/NĐ-CP và TT 91/2026/TT-BTC có tồn tại** (hiệu lực 01/07/2026); phạm vi thay thế NĐ 123/TT 32 mới xác nhận qua nguồn thứ cấp.
  3. Thuế suất 8% hết hạn **31/12/2026**, chưa thấy gia hạn.
  4. ChatGPT Skills chỉ có ở gói Business/Enterprise/Edu → prompt fallback là đường chính cho chủ shop.
  5. Một công cụ tải hóa đơn phổ biến tự giải CAPTCHA cổng thuế → loại.
- Khoảng trống thị trường và quyết định adopt/adapt/build: [gap-analysis.md](gap-analysis.md). Có ít nhất một thư viện skill kế toán tiếng Việt khác (mochistudio-vn/kitviet, ~30 skill, MIT) — cần so sánh chất lượng trước P2.

## 3. 100 skill
- [catalog/skills.json](../catalog/skills.json) (nguồn chuẩn) · bảng đọc: [docs/CATALOG.md](../docs/CATALOG.md) · điểm: [skill-scorecard.csv](skill-scorecard.csv) · 115 ứng viên gồm loại/hoãn: [skill-candidates.csv](skill-candidates.csv).
- Điểm theo 7 tiêu chí và trọng số của spec; độ tin cậy medium/low (giả thuyết, chưa có dữ liệu thị trường). Thêm cột `retail_depth` (0–2) chỉ để phân xử khi đồng điểm.
- Phân bổ: P1 20 · P2 30 · P3 50. Đầy đủ: 100 canonical, 4 alias không tính.
- **Chờ duyệt (ADR-0004):** thêm #101 chốt ca POS, #102 hóa đơn máy tính tiền khớp POS, #103 thuế sàn khấu trừ thay; gộp #012, #016, #036 thành alias; nâng COD lên P2.

## 4. Ba skill dọc

| Skill | Lệnh | Ca kiểm thử | Evidence | Kết quả |
|---|---|---|---|---|
| invoice-reader (#001) | `node skills/invoice-reader/scripts/read-invoice.mjs <thư mục> --out <ra>` | 12 (11 critical) | `evidence/invoice-reader/0.1.0/20261210T100047-129a30b9.json` | 39/39 assertion đạt |
| bank-reconciliation (#052) | `node skills/bank-reconciliation/scripts/reconcile-bank.mjs sao-ke.csv so.csv --config c.json` | 12 (11 critical) | `evidence/bank-reconciliation/0.1.0/20261210T100047-dcd2e125.json` | 17/17 |
| tet-gift-box-builder (#033) | `node skills/tet-gift-box-builder/scripts/build-giftbox.mjs ton-kho.csv cong-thuc.json` | 10 (9 critical) | `evidence/tet-gift-box-builder/0.1.0/20261210T100047-317ccde9.json` | 23/23 |

- Giá trị mong đợi tính tay khi thiết kế dữ liệu mẫu, không chép từ output. Ví dụ: đối soát mẫu chênh lệch 6.992.250 đ, phần chưa giải thích 0; giỏ An Khang giá vốn 1.036.575 đ, tối đa 18 giỏ, giá 1.493.000 đ (VAT 8% do người dùng nhập), biên 25,02%.
- Đã thử: giải nén ZIP ra thư mục ngoài repo và chạy cả ba skill; build ZIP hai lần cho cùng SHA256; file `ket-qua.xlsx` mở bằng Excel thật, MST giữ số 0 đầu.
- **Chưa đo:** thời gian làm tay so với có AI; time-to-first-value với người không lập trình; chất lượng đường AI (PDF/ảnh, PROMPT.md) — evidence chỉ phủ đường script.
- Failure Ledger: 4 lỗi tìm thấy và sửa trong phase này, mỗi lỗi có test chống tái phát ([evidence/FAILURE-LEDGER.md](../evidence/FAILURE-LEDGER.md)).

## 5. Năng lực Bizcity
[repo-capability-matrix.md](repo-capability-matrix.md). Tóm tắt: open-ketoan có MCP đọc số dư/cân đối/công nợ, dự thảo bút toán (duyệt là `ai:'deny'`), API chuẩn bị nhập hóa đơn mua (HTTP, chưa MCP); open-silk có trace/evidence qua MCP. **Không tìm thấy** ở đâu: nhập sao kê/đối soát ngân hàng, BOM/chứng từ lắp ráp, đối soát tiền sàn/COD; Retail MCP của open-kiot mới là tài liệu. Không skill nào tuyên bố đã tích hợp — mọi tích hợp đều **chưa kiểm thử**. Hai bản clone (open-ketoan, open-kiot) không ở main — phải đọc lại ở tag phát hành trước khi viết connector. Đề xuất upstream (chưa mở issue): nhận sao kê + kết quả đối soát vào open-ketoan; loại chứng từ lắp ráp và BOM có phiên bản.

## 6. Chặn, quyết định, bước tiếp

**Cần chủ dự án:**
1. Duyệt tạo repo công khai + push; push nhánh opensilk-growth `feat/register-awesome-ke-toan` (commit `ea53064`: đăng ký repo, audit chấp nhận README.md tiếng Việt cho hub, 67/67 test growth đạt).
2. Duyệt ADR-0004 (đổi 3 skill) và ADR-0005 (MIT).
3. Giới thiệu kế toán bán lẻ để duyệt nghiệp vụ 3 skill (lên L4) và 15–20 người phỏng vấn.

**Cần chuyên gia kế toán/thuế thẩm định:** quy tắc tổng thanh toán có/không trừ chiết khấu thương mại; cách hạch toán phí/lãi ngân hàng đề xuất; mô hình giỏ quà đóng sẵn vs combo ảo và chứng từ lắp ráp; mọi nội dung Country Pack.

**Audit opensilk-growth cho repo này:** 91/100, 0 lỗi; cảnh báo còn lại là description skill không nhắc OpenSilk — có chủ đích (ADR-0006: skill trung lập công cụ).

**17 skill P1 còn lại, theo thứ tự:** 004 invoice-to-excel · 054 receivable-aging · 006 duplicate-invoice-check · 022 sku-normalizer · 028 inventory-reconciliation · 050 ecommerce-profit-analyzer · 066 cost-of-goods-check · 068 month-end-close · 099 management-dashboard-builder · 003 input-invoice-sync · 077 tax-risk-scanner · 081 document-trace · 041 retail-pos-setup · 078 deductible-expense-check · 080 tax-inspection-preparation · 095 excel-to-erp · 011 purchase-workflow-setup. 004 và 006 dùng lại engine của invoice-reader nên nhanh nhất; 077, 078, 080 phụ thuộc Country Pack có nguồn đã thẩm định. Chi tiết: [docs/BACKLOG.md](../docs/BACKLOG.md).
