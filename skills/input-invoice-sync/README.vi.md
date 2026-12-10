# Đồng bộ hóa đơn mua vào — `input-invoice-sync` (#003)

**Trạng thái:** L2 Tested (đường script) · v0.1.0 · rủi ro R1 (chỉ đọc, sổ mới ở thư mục riêng) · chưa có chuyên gia duyệt (`review_pending`)

## Làm được việc gì?
Mỗi tuần / mỗi tháng bạn tải danh sách hóa đơn mua vào từ cổng hóa đơn điện tử, hoặc nhận XML từ nhà cung cấp. Skill đưa chúng vào **sổ hóa đơn mua vào** của bạn:
- thêm hóa đơn mới, không nhập trùng;
- cập nhật trạng thái: bị điều chỉnh, bị thay thế, đã hủy;
- **báo lỗi** khi hóa đơn đã hạch toán bị thay thế / hủy;
- số tiền khác sổ thì **giữ sổ** và báo để người quyết;
- **không đụng** vào số chứng từ, ghi chú và các cột bạn tự thêm;
- liệt kê hóa đơn chưa hạch toán, lâu nhất trước.

**Chạy lại bao nhiêu lần cũng được:** cùng lô cho ra cùng một sổ. Skill không ghi đè sổ gốc; sổ mới nằm trong thư mục kết quả.

- **Ai dùng:** kế toán viên, kế toán trưởng, dịch vụ kế toán.
- **Mất bao lâu:** file mẫu chạy dưới 1 giây (máy phát triển). Thời gian tiết kiệm so với làm tay **chưa đo**.

## Chuẩn bị gì?
- Danh sách hóa đơn mua vào tải từ cổng, lưu CSV UTF-8. Mẫu: [lo-cong-thue-11-2026.csv](examples/input/lo-cong-thue-11-2026.csv).
- Và / hoặc XML, ZIP hóa đơn. Mẫu: [lo-xml/](examples/input/lo-xml/).
- Sổ hóa đơn mua vào hiện có, nếu có. Mẫu: [so-hoa-don-mua-vao.csv](examples/input/so-hoa-don-mua-vao.csv), có cột tự thêm "Bộ phận".
- MST công ty.
- Dữ liệu mẫu là số giả (MST 000000000x), **không phải dữ liệu thật**.

## Dùng ngay
| Cách | Bạn cần | Làm thế nào |
|---|---|---|
| Chat bất kỳ (dự phòng) | ChatGPT / Claude / Gemini có đính kèm file | Dán [PROMPT.md](PROMPT.md) |
| Skill trên Claude (M2) | Gói `input-invoice-sync-0.1.0.zip`, Claude có Skills + code execution | Hỏi "đồng bộ hóa đơn mua vào tháng 11 vào sổ" |
| Máy tính (M2) | Node.js ≥ 22 | Lệnh bên dưới |

```
node scripts/sync-invoices.mjs examples/input/lo-cong-thue-11-2026.csv examples/input/lo-xml --mst 0000000009 --so examples/input/so-hoa-don-mua-vao.csv --ngay 05/12/2026
```

Lần sau: dùng `--so` và `--nhat-ky` trỏ tới sổ / nhật ký mới của lần trước.

## Kết quả nhận được
- **`so-hoa-don-mua-vao.csv`**: sổ mới. Xem rồi tự thay sổ cũ.
- **`nhat-ky-dong-bo.csv`**: ghi file, SHA-256, số dòng thêm / đổi / xung đột.
- **`bao-cao-dong-bo.xlsx`**: 8 sheet. Đã mở thử bằng Microsoft Excel trên Windows.

Với dữ liệu mẫu, sổ 4 → **8 dòng**:
- **Thêm 4:**
  - hóa đơn thay thế số 61;
  - hóa đơn điều chỉnh số 130, nối với hóa đơn gốc 101 nhờ XML;
  - số 301 (2 dòng giống nhau trong lô → 1);
  - số 40 đã hủy.
- **Đổi trạng thái 2:**
  - **lỗi:** hóa đơn 55 đã hạch toán (PN-1102) nay **bị thay thế**;
  - **cảnh báo:** hóa đơn 101 đã hạch toán nay bị điều chỉnh.
- **Xung đột 1:** hóa đơn 12, sổ ghi 2.200.000, lô ghi 2.420.000; giữ sổ.
- **Bỏ qua 3:**
  - hóa đơn của MST người mua khác;
  - dòng thiếu MST người bán;
  - bản lặp.
- **Chưa hạch toán 4**, lâu nhất 25 ngày.

Chạy lại với sổ và nhật ký mới: **không thêm, không đổi gì**, sổ giống hệt từng byte.

**Tự kiểm tra:**
- `result.json › invariants`: số dòng chỉ tăng bằng số hóa đơn thêm; cột của bạn không đổi.
- Xem sheet *Xung dot* trước khi thay sổ.

## Hạn chế
- Chưa đọc trực tiếp file Excel của cổng; lưu CSV UTF-8 trước.
- Chưa thử với file tải thật từ cổng.
- Mở sổ bằng Excel rồi lưu có thể mất số 0 đầu MST; skill tự bù và báo.

Danh sách đầy đủ: [manifest.json](manifest.json).

## Bước tiếp theo
- Hóa đơn đã hạch toán bị thay thế / hủy: điều chỉnh sổ và thuế GTGT đầu vào.
- Kiểm tra nhà cung cấp: #008. Trùng hóa đơn giữa sổ và cổng: #006.
- Cuối tháng: khóa sổ (#068).

## Nguồn, kiểm thử, góp ý
- Quy tắc đồng bộ: [references/method.md](references/method.md)
- Bằng chứng kiểm thử: [`evidence/input-invoice-sync/`](../../evidence/input-invoice-sync/)
- Các ca kiểm thử: [tests/golden.mjs](tests/golden.mjs)
- Báo lỗi / đề xuất: mở issue trên repo awesome-ke-toan.
