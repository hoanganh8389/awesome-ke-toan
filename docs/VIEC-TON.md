# Việc tồn — để mở lại làm tiếp

Cập nhật 2026-12-11. Đọc file này trước khi làm tiếp. Xong việc nào thì xóa dòng đó (hoặc ghi ngày xong), không để sổ cũ.

## Tiến độ tại 2026-12-11

| Phase | Mục tiêu | Đạt (L2) | Còn |
|---|---:|---:|---:|
| P1 | 20 | **20** | 0 |
| P2 | 30 | **5** (051, 046, 047, 101, 055) | 25 |
| P3 | 50 | 0 | 50 |
| **Tổng** | **100** | **25** | **75** |

- `main` @ 87ad4a2 gồm toàn bộ 25 skill (gộp fast-forward ngày 2026-12-11; PR #1 merged, PR #2 đóng kèm ghi chú).
- Kiểm tra trên máy tại 87ad4a2: `npm test` 315 đạt, `npm run check` 0 lỗi 0 cảnh báo; mỗi skill L2 có bản ghi trong `evidence/`.
- Nhịp đợt vừa rồi: 5 skill P2 trong khoảng một ngày làm việc, mỗi skill đủ gate (ca kiểm thử, mutation, Excel thật, gói standalone, evidence). Giữ nhịp này thì P2 còn khoảng 5 ngày làm việc — **ước lượng, không phải cam kết**.
- Chưa skill nào L3 trở lên: chưa có bằng chứng tích hợp thật, chưa có chuyên gia duyệt (`review_pending` cả 25), chưa thử file xuất thật của phần mềm / sàn / POS nào, thời gian tiết kiệm **chưa đo**.

## Nợ phải trả trước khi gọi là xong P2

1. **CI chưa chạy trên `main`.** Tài khoản GitHub bị khóa thanh toán ("account is locked due to a billing issue"), mọi job `check` và `seo / audit` dừng sau 2 giây. `main` được đưa lên bằng quyền admin, vượt check bắt buộc. Khi gỡ khóa: chạy lại CI trên `main`, sửa nếu đỏ.
2. **Country Pack Việt Nam còn trống** (chỉ có README). Gate P2 có Country Pack VN; mọi skill đụng tới thuế suất, hạn, ngưỡng, hệ thống tài khoản đều phải chờ quy tắc đã thẩm định ở `country-packs/vietnam`.
3. **Connector ưu tiên của P2 chưa làm:** webhook ngân hàng; đọc qua MCP của Open-Kế toán.
4. **Tài liệu nghiên cứu cổng AI cho Open-Kế toán:** sổ `research/open-ketoan-ai-gateway-ledger.md` đã có 34 mục (OKG-001…034). **Chủ dự án chưa chọn nơi đặt** tài liệu nghiên cứu; làm sau khi dựng xong đợt skill.
5. **Bản clone open-ketoan dùng để dẫn chiếu là @af5305ec, không phải `main`.** Mọi dẫn chiếu file:dòng trong manifest và sổ OKG cần kiểm lại trên `main` trước khi nâng L3.

## Skill tiếp theo: #062 `journal-entry-assistant` (đã khảo sát, chưa viết file)

- **Hướng làm:** giao dịch (ngày, số CT, diễn giải, số tiền, thuế GTGT, đối tượng) + `quy-tac-dinh-khoan.csv` do kế toán trưởng khai (từ khóa / loại nghiệp vụ → TK Nợ, TK Có, TK thuế, **Nguồn**, **Người xác nhận**), theo đúng mẫu #078 `deductible-expense-check`. Đầu ra: bút toán **dự thảo** cân Nợ = Có, dòng không khớp quy tắc, khớp nhiều quy tắc, tài khoản không có trong hệ thống tài khoản người dùng đưa (tùy chọn), kiểm cân từng chứng từ trong sổ nhật ký có sẵn.
- **Không dựng sẵn cặp Nợ / Có nào**: Country Pack chưa có hệ thống tài khoản đã thẩm định (TT 99/2025 chỉ mới xác minh là tồn tại và có hiệu lực).
- **Open-Kế toán:** `accounting.journal.post` — `mcp: true`, `ai: 'propose'` (đề xuất phiếu chờ duyệt), `packages/kernel/src/modules/vouchers/voucher.actions.ts:21, :32`; `accounting.journal.approve` — `mcp: false`, `ai: 'deny'` (:43, :48) @af5305ec. Skill không gọi API; ghi OKG-035 khi làm.

## Thứ tự P2 còn lại (theo `docs/BACKLOG.md`)

062 → 067 → 072 → 053 → 063 → 005 → 102 → 007 → 009 → 017 → 032 → 071 → 027 → 031 → 103 → 019 → 002 → 021 → 013 → 083 → 024 → 044 → 045 → 042 → 058.

Skill M2 / M3 (053, 063, 031, 021, 013, 042, 002, 007, 017, 083, 024, 044, 045) dừng ở bản dự thảo / chế độ file, giống P1.

## Việc chủ dự án quyết định

1. Gỡ khóa thanh toán GitHub (mục 1 ở trên).
2. Nơi đặt tài liệu nghiên cứu cổng AI (mục 4).
3. Merge PR đăng ký repo trong opensilk-growth (`feat/register-awesome-ke-toan`) — từ `ROADMAP.md`.
4. Giới thiệu 2–3 kế toán bán lẻ duyệt nghiệp vụ và phỏng vấn JTBD — từ `ROADMAP.md`.
5. Có phát hành v0.1 (P1 đủ 20/20) hay chờ thêm P2 — hiện mới có pre-release `v0.1.0-p0`.

## Dọn dẹp (không gấp)

- Các nhánh `feat/*` trên máy và trên GitHub đã nằm trong `main`; xóa khi không cần nữa.
- Các file tạm của đợt dựng skill nằm ngoài repo (thư mục scratchpad của phiên làm việc), không cần giữ.
