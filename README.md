# Awesome Kế Toán — 100 việc kế toán làm được bằng AI

**Tiếng Việt** · [English](README.en.md)

Thư viện mở các **AI Skill cho kế toán và chủ doanh nghiệp Việt Nam**, trọng tâm **kế toán bán lẻ và thương mại điện tử**: đọc hóa đơn, đối soát ngân hàng, giá vốn, kho, combo, POS, tiền sàn, COD, khóa sổ. Dùng được với Claude, ChatGPT và AI agent khác — **có kiểm thử và bằng chứng**, không chỉ là danh sách prompt.

> Thư viện miễn phí (MIT). Phí model AI, hạ tầng, nhà cung cấp API, dịch vụ triển khai tính riêng.

<!-- opensilk:value:start -->
<!-- opensilk:value:end -->

## Bạn muốn làm gì?

| Tôi là… | Bắt đầu từ |
|---|---|
| **Không biết lập trình**, muốn dùng ngay | Mở skill bên dưới → copy **Prompt** → dán vào ChatGPT/Claude, đính kèm file. [Hướng dẫn 5 phút](docs/USER-GUIDE.md) |
| Dùng **Claude**, muốn kết quả có máy kiểm tra số | Tải gói `.zip` ở trang Releases → tải lên Claude (bật code execution) |
| Muốn **tự động hóa** (email, ngân hàng, sàn, phần mềm kế toán) | Mục "Bước tiếp theo" trong từng skill · [Kiến trúc](docs/ARCHITECTURE.md) |
| Muốn **setup hệ thống** cho chuỗi bán lẻ | Nhóm J trong [danh mục](docs/CATALOG.md) |
| **Chuyên gia** muốn đóng góp quy trình, kinh nghiệm | [CONTRIBUTING.md](CONTRIBUTING.md) — không cần biết code |

## Skill đã phát hành

<!-- akt:catalog:start -->
| # | Skill | Việc làm được | Dùng ngay |
|---|---|---|---|
| 001 | [Invoice reader](skills/invoice-reader/README.vi.md) | Đọc hóa đơn XML/PDF/ảnh thành bảng dữ liệu | [Prompt](skills/invoice-reader/PROMPT.md) · [Skill](skills/invoice-reader/SKILL.md) |
| 033 | [Tet gift box builder](skills/tet-gift-box-builder/README.vi.md) | Giỏ quà Tết: định mức, giá vốn, số bộ tối đa, giá bán | [Prompt](skills/tet-gift-box-builder/PROMPT.md) · [Skill](skills/tet-gift-box-builder/SKILL.md) |
| 052 | [Bank reconciliation](skills/bank-reconciliation/README.vi.md) | Đối soát sao kê ngân hàng với sổ tiền gửi | [Prompt](skills/bank-reconciliation/PROMPT.md) · [Skill](skills/bank-reconciliation/SKILL.md) |

**Tiến độ:** 3/100 skill đạt L2 · 97 đang ở L0 (ý tưởng đã chấm điểm). Danh mục đầy đủ: [docs/CATALOG.md](docs/CATALOG.md).
<!-- akt:catalog:end -->

"L2" nghĩa là: có dữ liệu mẫu, có ca kiểm thử với kết quả mong đợi tính tay, mọi ca quan trọng đạt, có bản ghi bằng chứng. Mới kiểm thử đường **script Node.js**; việc dùng qua giao diện Claude/ChatGPT chưa được kiểm thử tự động. Chưa có chuyên gia nghiệp vụ duyệt (`review_pending`).

### Ví dụ: giỏ quà Tết từ hàng đang có (dữ liệu mẫu)
```text
$ node skills/tet-gift-box-builder/scripts/build-giftbox.mjs ton-kho-mau.csv cong-thuc-gio.json
GIO-AN-KHANG: giá vốn 1036575 đ/bộ, làm tối đa 18 bộ (nút thắt VANG-750), giá đề xuất 1493000 đ (biên 25.02%)
HOP-PHU-QUY: giá vốn chưa đủ dữ liệu đ/bộ, làm tối đa 30 bộ (nút thắt MUT-TET), 1 lỗi
```
Hộp Phú Quý thiếu giá vốn mứt Tết — skill **không tự điền**, báo lỗi và không đề xuất giá.

## Nguyên tắc

- **AI suy luận. Skill hướng dẫn. Engine tính toán. Ledger ghi nhận. Evidence chứng minh.**
- Ba skill hiện có **chỉ đọc**: không ghi sổ, không phát hành hóa đơn, không chuyển tiền, không nộp tờ khai.
- Thiếu dữ liệu thì báo thiếu, không đoán. Nhiều khả năng thì đưa người chọn.
- Tiền tính bằng số thập phân chính xác, không dùng số thực.
- Luật thuế chỉ dùng nguồn đã xác minh, kèm kỳ hiệu lực — xem [Country Pack Việt Nam](country-packs/vietnam/README.md).
- Dữ liệu mẫu là tổng hợp. Không đưa dữ liệu khách hàng thật lên repo. [An toàn](docs/TRUST-AND-SAFETY.md).

## Lộ trình

20 skill (v0.1) → 50 (v0.2) → 100 (v1.0), mỗi đợt chỉ tính skill đạt L2. [ROADMAP.md](ROADMAP.md) · [Backlog](docs/BACKLOG.md) · [Báo cáo Phase 0](research/PHASE-0-REPORT.md)

## Cho nhà phát triển

```bash
npm run check      # test + kiểm tra evidence + danh mục + validate
npm run evidence   # ghi bản ghi Evidence Ledger
npm run packs      # đóng gói ZIP cho Claude + SHA256SUMS
```
Node.js ≥ 22, không dependency. [Tiêu chuẩn skill](docs/SKILL-STANDARD.md) · [AGENTS.md](AGENTS.md)

<!-- opensilk:scoreboard:start -->
<!-- opensilk:scoreboard:end -->

<!-- opensilk:ecosystem:start -->
<!-- opensilk:ecosystem:end -->

<!-- opensilk:footer:start -->
<!-- opensilk:footer:end -->

<!-- opensilk:contact:start -->
<!-- opensilk:contact:end -->
