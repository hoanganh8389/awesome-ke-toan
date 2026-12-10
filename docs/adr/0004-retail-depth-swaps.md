# ADR-0004: Ba skill bán lẻ thay ba skill trùng việc (chờ chủ dự án duyệt)

- Trạng thái: **đã duyệt** · chủ dự án duyệt 2026-12-10
- Bối cảnh: Chủ dự án yêu cầu bám tầm nhìn trong phạm vi chuyên sâu kế toán bán lẻ (opensilk-growth `brand/messaging.json › retailLeadership`). Desk research JTBD (chưa phỏng vấn) xếp chốt ca POS, hóa đơn máy tính tiền, thuế sàn khấu trừ thay và COD vào nhóm tần suất × mức đau cao nhất; ba việc đầu không có trong baseline 100.
- Quyết định đề xuất:
  - Thêm #101 `pos-shift-close`, #102 `pos-einvoice-match`, #103 `marketplace-withheld-tax-check` (P2).
  - Gộp thành alias, giữ nguyên phạm vi: #012 → #011, #016 → #014, #036 → #033.
  - Nâng #047 `cod-reconciliation` P3 → P2; hạ 026, 029, 061, 082 (điểm thấp nhất P2) xuống P3 để giữ 20/30/50.
  - Thêm cột `retail_depth` (0–2) chỉ dùng phân xử khi đồng điểm; **không đổi trọng số** của spec.
- Đảo ngược: đổi lại trong `catalog/skills.json` và chạy `npm run catalog`; không có thư mục skill nào bị ảnh hưởng.
