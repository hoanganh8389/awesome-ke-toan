# Lộ trình

Mốc thời gian là **ước lượng kế hoạch**, không phải cam kết. Chỉ skill đạt gate mới được tính và được truyền thông. Chi tiết từng skill: [docs/BACKLOG.md](docs/BACKLOG.md).

| Phase | Tham chiếu | Sản phẩm | Gate | Trạng thái 2026-12-10 |
|---|---|---|---|---|
| P0 Nghiên cứu & nền móng | tuần 1–2 | Khung repo, nguồn, JTBD, 100 ID, chuẩn, CI, 3 skill dọc | 3 skill L2; nguồn có trạng thái; đủ 100 ID | **Đạt ở local** — chưa publish; ADR-0004 chờ duyệt |
| P1 Giá trị đầu tiên — v0.1 | tuần 3–5 | 20 skill (gồm 3 skill dọc), pack Accounting Starter + Retail Accounting, ZIP/prompt, 5 demo | 20 skill L2; mode thực tế minh bạch; ca critical đạt | 3/20 |
| P2 Tích hợp — v0.2 | tuần 6–9 | +30 skill (tổng 50), connector ưu tiên (webhook ngân hàng, open-ketoan MCP đọc), Country Pack VN | 50 skill L2; L3 chỉ khi có bằng chứng tích hợp thật | chưa bắt đầu |
| P3 Đủ thư viện — v1.0 | tuần 10–16 | +50 skill (tổng 100), toàn bộ pack, tài liệu | 100 skill L2; review theo rủi ro; integration bị chặn ghi rõ | chưa bắt đầu |
| P4 Cộng đồng & production | sau v1.0 | Pilot doanh nghiệp, mạng lưới chuyên gia duyệt, nâng L4/L5 | Bằng chứng production thật, có đồng ý | chưa bắt đầu |

## Đường găng
JTBD đã chọn → chuẩn skill/registry → fixture/harness → 3 skill dọc ✅ → **duyệt danh mục + tạo repo GitHub** → 17 skill P1 → connector contract + Country Pack → 50 → 100 → bằng chứng production.

## Việc cần chủ dự án quyết định
1. Tạo repo công khai `hoanganh8389/awesome-ke-toan` và push (hiện chỉ có ở máy local).
2. Duyệt ADR-0004 (3 skill bán lẻ thay 3 skill trùng việc) và ADR-0005 (giấy phép MIT).
3. Đăng ký repo trong opensilk-growth `registry/repositories.json` (đã chuẩn bị nhánh local, chưa push).
4. Giới thiệu 2–3 kế toán bán lẻ để duyệt nghiệp vụ ba skill đầu (nâng lên L4) và tham gia phỏng vấn JTBD.

## Đo giá trị (mục tiêu, chưa đo)
- Time to first value ≤ 5 phút cho skill offline: đo bằng buổi thử với người không lập trình ([research/interview-guide.md](research/interview-guide.md)).
- Thời gian làm tay vs có AI trên cùng bộ dữ liệu: chưa đo; `manual_baseline_if_measured` trong evidence đang để `null`.
