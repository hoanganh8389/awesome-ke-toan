# Báo cáo quản trị có định nghĩa chỉ số — `management-dashboard-builder` (#099)

**Trạng thái:** L2 Tested (đường script) · v0.1.0 · rủi ro R1 (chỉ đọc) · chưa có chuyên gia duyệt (`review_pending`)

## Làm được việc gì?
Từ file bán hàng xuất từ POS, skill lập **một trang báo cáo cho chủ chuỗi**:
- doanh thu thuần, số đơn, giá trị trung bình đơn;
- lãi gộp, tỷ lệ trả hàng, đơn hủy;
- tiền về và lệch tiền;

theo từng cửa hàng, từng ngày, từng mặt hàng, kèm cảnh báo.

Mỗi con số có **định nghĩa viết sẵn**: cách tính, đơn hủy và trả hàng xử lý thế nào, khi nào để trống. Chủ và kế toán vì vậy hiểu cùng một con số. Thiếu giá vốn thì lãi gộp ghi "chưa đủ", không đoán. Không có file tiền về thì không nói "tiền đã về đủ".

- **Ai dùng:** chủ chuỗi, chủ shop, kế toán lập báo cáo quản trị.
- **Mất bao lâu:** file mẫu chạy dưới 1 giây (máy phát triển). Thời gian tiết kiệm so với làm tay **chưa đo**.

## Chuẩn bị gì?
- File bán hàng xuất từ POS (CSV), một hoặc nhiều cửa hàng. Mẫu: [ban-hang-pos-mau.csv](examples/input/ban-hang-pos-mau.csv).
- Nên có file tiền về (tiền mặt nộp quỹ, tiền về tài khoản, tiền cà thẻ). Mẫu: [tien-ve-mau.csv](examples/input/tien-ve-mau.csv).
- Dữ liệu mẫu là số giả, **không phải dữ liệu thật**.

## Dùng ngay
| Cách | Bạn cần | Làm thế nào |
|---|---|---|
| Chat bất kỳ (dự phòng) | ChatGPT / Claude / Gemini có đính kèm file | Dán [PROMPT.md](PROMPT.md) |
| Skill trên Claude (M1) | Gói `management-dashboard-builder-0.1.0.zip`, Claude có Skills + code execution | Hỏi "lập báo cáo quản trị tháng 11 cho 2 cửa hàng" |
| Máy tính (M1) | Node.js ≥ 22 | Lệnh bên dưới |

```
node scripts/build-dashboard.mjs examples/input/ban-hang-pos-mau.csv --tien-ve examples/input/tien-ve-mau.csv
```

Đổi ngưỡng cảnh báo: `--nguong-tra 8 --nguong-huy 3 --sai-so 1000`.

## Kết quả nhận được
- **`bao-cao-quan-tri.html`**: mở bằng trình duyệt, không cần mạng. Gồm:
  - thẻ chỉ số;
  - cảnh báo;
  - doanh thu theo ngày và theo cửa hàng;
  - bảng theo cửa hàng, mặt hàng bán chạy;
  - định nghĩa chỉ số.

  Có chế độ tối, in được. Đã xem thử trên Microsoft Edge (nền sáng, nền tối, màn hẹp).
- **`bao-cao-quan-tri.xlsx`**: 7 sheet (theo cửa hàng, ngày, mặt hàng, lệch tiền, cảnh báo có cột Người xử lý, định nghĩa chỉ số, lỗi dữ liệu). Đã mở thử bằng Microsoft Excel trên Windows.

Với dữ liệu mẫu (2 cửa hàng, 01–03/11/2026):
- Cả chuỗi:
  - doanh thu thuần **1.585.000 đ**, 8 đơn;
  - lãi gộp 520.000 đ (**chưa đủ**: 1 dòng thiếu giá vốn);
  - tiền về thiếu **2.000 đ**.
- Cửa hàng Q1:
  - thẻ thiếu 2.000 đ (nghiêm trọng);
  - trả hàng 13,95%, hủy 20% (vượt ngưỡng 5%).
- Cửa hàng Q3: 1 dòng bán dưới giá vốn (Kẹo dừa: bán 140.000, vốn 160.000).

**Tự kiểm tra:**
- Tổng các cửa hàng, các ngày, các mặt hàng phải bằng cả chuỗi (`result.json › invariants`).
- Lãi gộp "chưa đủ" nghĩa là còn dòng thiếu giá vốn.

## Hạn chế
- Doanh thu là số trong file POS, không tách thuế GTGT, không gồm phí sàn TMĐT (dùng #050).
- Hình thức thanh toán lạ được báo và không tính vào tiền phải thu ngay.
- Chưa thử với file xuất thật từ KiotViet, Sapo, MISA eShop, Haravan.

Danh sách đầy đủ: [manifest.json](manifest.json).

## Bước tiếp theo
- Thiếu tiền: đối chiếu ngân hàng (#052).
- Bán dưới giá vốn: kiểm tra giá vốn (#066).
- Lãi theo kênh TMĐT có phí sàn: #050.
- Cuối tháng: khóa sổ (#068).

## Nguồn, kiểm thử, góp ý
- Định nghĩa chỉ số và cách tính: [references/method.md](references/method.md)
- Bằng chứng kiểm thử: [`evidence/management-dashboard-builder/`](../../evidence/management-dashboard-builder/)
- Các ca kiểm thử: [tests/golden.mjs](tests/golden.mjs)
- Báo lỗi / đề xuất: mở issue trên repo awesome-ke-toan.
