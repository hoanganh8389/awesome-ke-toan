# Changelog

## [0.1.0-p0] — 2026-12-10 (pre-release trên GitHub)
### Thêm
- Khung repo, chuẩn skill, registry 100 skill có chấm điểm (`catalog/skills.json`), 10 pack, harness kiểm thử, Evidence Ledger, Failure Ledger, đóng gói ZIP tái lập.
- Ba skill L2 (đường script): `invoice-reader` (#001), `bank-reconciliation` (#052), `tet-gift-box-builder` (#033). 34 ca kiểm thử, tất cả ca critical đạt. invoice-reader xuất `ket-qua.xlsx` (writer không dependency, đã mở thử bằng Excel).
- Failure Ledger: 4 lỗi tìm thấy và đã sửa trong Phase 0 (AKT-F-001…004), mỗi lỗi có test chống tái phát.
- Nghiên cứu: 65 nguồn (source registry), 42 JTBD (desk research, chưa phỏng vấn), capability audit 9 repo Bizcity, gap analysis.
### Quyết định đã duyệt (2026-12-10)
- ADR-0004: thêm 3 skill bán lẻ (#101–#103), gộp 3 skill trùng việc, đổi phase COD.
- ADR-0005: giấy phép MIT.
### Giới hạn đã biết
- Chưa kiểm thử qua giao diện Claude/ChatGPT; chưa có chuyên gia duyệt; chưa đo thời gian tiết kiệm; chưa có connector.
