# Gap analysis — upstream, Việt Nam, Bizcity

Ngày 2026-12-10. Nguồn: [source-registry.yaml](source-registry.yaml), [repo-capability-matrix.md](repo-capability-matrix.md), [jtbd.md](jtbd.md).

## 1. Thế giới đã có gì (adopt / reference)

| Upstream | Giấy phép | Dùng thế nào | Quyết định |
|---|---|---|---|
| anthropics/knowledge-work-plugins (finance, small-business) | Apache-2.0 | Cấu trúc skill journal-entry, reconciliation, close-management; quy tắc "absent-is-not-zero", tiền tệ/locale | reference + adapt ý tưởng; chuẩn Mỹ/SOX, không dùng nguyên |
| anthropics/skills (xlsx, pdf, skill-creator) | Apache-2.0 (docx/pdf/pptx/xlsx từ 2026-11-06, PR #2146) | Lớp xử lý file; hướng dẫn người dùng cài kèm | adopt (dẫn link, không copy) |
| Agent Skills spec (agentskills.io) | — | Frontmatter `name` / `description` ≤ 1024 / `license` / `compatibility` / `metadata` / `allowed-tools`; SKILL.md < 500 dòng | adopt — kiểm tra trong `scripts/validate.mjs` |
| Receiptor-AI/bookkeeping-skills | MIT | Tách quy tắc theo quốc gia (`jurisdictions/`) | reference — giống ý tưởng Country Pack |
| cuongtranba/vietnam-accounting-skills (`ke-toan-vn`) | MIT | Đọc XML hóa đơn theo QĐ 1450, bảng kê HTKK; 2 sao | reference; trích dẫn pháp lý của họ phải xác minh độc lập |
| mochistudio-vn/kitviet (~30 skill kế toán tiếng Việt) | MIT | Trùng phạm vi — cần so sánh chất lượng trước P2 | **theo dõi**; liên kết trong catalog nếu đạt chuẩn |
| diginno opc-vn-business-law | CC-BY-4.0 (nội dung), MIT (script) | Tham khảo pháp lý cho hộ kinh doanh | reference, ghi công nếu dùng nội dung |
| Odoo l10n_vn, l10n_vn_edi_viettel; odoo-ce-vas | LGPL / AGPL-3.0 | Mẫu sổ S03a/S03b, hệ TK TT133 | reference only (copyleft — không copy) |
| ERPNext, Beancount/Fava | GPL | Mô hình BOM, balance assertion | reference only |
| Xero MCP, QuickBooks MCP | MIT / Apache | Thiết kế công cụ MCP tách quyền đọc/ghi (QuickBooks có cờ tắt công cụ ghi) | reference cho connector contract |
| Docling (MIT), PaddleOCR (Apache-2.0, có `vi`) | — | PDF/ảnh → văn bản cho invoice-reader M1+ | adopt ở P2, sau khi có bằng chứng chất lượng trên mẫu |
| n8n | Sustainable Use License (không phải OSI) | Workflow runtime | chỉ dẫn link, nói rõ giấy phép |
| hddt-downloader | không giấy phép; tự giải CAPTCHA cổng thuế | — | **loại** (vi phạm nguyên tắc: không bypass CAPTCHA/OTP) |

## 2. Khác biệt Việt Nam mà upstream không có
- Hóa đơn điện tử XML theo chuẩn Cục Thuế, nay là **QĐ 1233/QĐ-CT (27/08/2026)** thay QĐ 1306/QĐ-CT (2025) thay QĐ 1450/QĐ-TCT; PBan 2.1.1; mã thuế suất mới `CTTC`, `KTPVDC`, `KTGTT`; `TChat=5`; KHMSHDon 1–9. Upstream (kể cả skill Việt Nam) còn theo QĐ 1450.
- **NĐ 254/2026/NĐ-CP và TT 91/2026/TT-BTC** (ban hành 30/06/2026, hiệu lực 01/07/2026) — theo nguồn thứ cấp thay NĐ 123/2020 (đã sửa bởi NĐ 70/2025) và TT 32/2025; chưa đọc được điều khoản thay thế trên bản gốc (PDF scan).
- Thuế suất 8% (NQ 204/2025/QH15, NĐ 174/2025) áp dụng 01/07/2025–31/12/2026; **chưa thấy gia hạn** tại 2026-12-10 → skill không được mặc định 8% cho kỳ 2027.
- Hộ kinh doanh: bỏ thuế khoán từ 01/01/2026; ngưỡng doanh thu mâu thuẫn giữa các nguồn → tham số hóa, không hard-code.
- Sàn TMĐT khấu trừ thuế thay người bán (NĐ 117/2025, từ 01/07/2025) → skill 103.
- Chiều Nợ/Có ngược nhau giữa sao kê và sổ TK 112; số kiểu `1.234.567`; ngày `dd/mm/yyyy`.
- Chế độ kế toán: TT 99/2025 (hiệu lực 01/01/2026, thay TT 200) và TT 133/2016 vẫn hiệu lực.

## 3. Khoảng trống bán lẻ (trọng tâm theo `retailLeadership` của opensilk-growth)
Từ JTBD (desk research, chưa phỏng vấn), bốn việc tần suất × mức đau cao nhất không có công cụ mở nào trong hệ sinh thái:

| JTBD | Việc | Có trong baseline? | Xử lý |
|---|---|---|---|
| JTBD-015 | Chốt ca POS: tiền mặt/QR/thẻ khớp doanh thu ca | Không | Thêm **#101 pos-shift-close** (P2) |
| JTBD-026 | Hóa đơn máy tính tiền khớp đơn POS | Không | Thêm **#102 pos-einvoice-match** (P2) |
| JTBD-005 | Kiểm tra thuế sàn khấu trừ thay | Không | Thêm **#103 marketplace-withheld-tax-check** (P2) |
| JTBD-012 | Đối soát COD | Có (#047, P3) | Nâng lên **P2** |

Để giữ đúng 100, ba skill trùng việc được **gộp thành alias**, phạm vi giữ nguyên: #012 purchase-request-setup → #011; #016 supplier-rebate-tracker → #014; #036 bundle-profit-calculator → #033 (đã có biên lãi + độ nhạy). P2 giữ 30 bằng cách hạ bốn skill điểm thấp nhất (026, 029, 061, 082) xuống P3. Quyết định này **đã được chủ dự án duyệt 2026-12-10** — xem [ADR-0004](../docs/adr/0004-retail-depth-swaps.md).

## 4. Ứng viên bị loại / hoãn
Xem [skill-candidates.csv](skill-candidates.csv), cột `decision`. Điều kiện đưa lại ghi trong cột `revisit_when`.
