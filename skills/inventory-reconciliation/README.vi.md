# Đối chiếu tồn thực tế – sổ kho – sổ cái — `inventory-reconciliation` (#028)

**Trạng thái:** L2 Tested (đường script) · v0.1.0 · rủi ro R1 (chỉ đọc) · chưa có chuyên gia duyệt (`review_pending`)

## Làm được việc gì?
Sau khi kiểm kê, đưa vào **báo cáo tồn kho** và **phiếu kiểm kê**, nhận lại:
- mã nào thừa, mã nào thiếu, giá trị bao nhiêu;
- mã nào chưa kiểm;
- mã nào đếm được mà sổ không có.

Nếu có số dư tài khoản, skill kiểm tra thêm **tổng sổ kho có khớp TK 156 / 152 trên sổ cái** hay không.

- **Ai dùng:** kế toán kho, kế toán tổng hợp, chủ cửa hàng / chuỗi bán lẻ.
- **Mất bao lâu:** file mẫu 9 mã chạy dưới 1 giây (máy phát triển). Thời gian tiết kiệm so với làm tay **chưa đo**.

## Chuẩn bị gì?
- Báo cáo tồn kho tại ngày kiểm (CSV): mã hàng, ĐVT, TK kho, SL tồn cuối, giá trị tồn cuối.
- Phiếu kiểm kê (CSV): mã hàng, ĐVT, SL thực tế. Mỗi vị trí kiểm có thể là một dòng.
- Số dư cuối kỳ TK kho (tùy chọn nhưng nên có).
- File Excel: lưu thành *CSV UTF-8* trước.
- Dữ liệu mẫu trong [examples/input/](examples/input/). Đây là hàng giả, **không phải dữ liệu thật**.

## Dùng ngay
| Cách | Bạn cần | Làm thế nào |
|---|---|---|
| Chat bất kỳ (M0) | ChatGPT / Claude / Gemini có đính kèm file | Dán [PROMPT.md](PROMPT.md) |
| Skill trên Claude (M1) | Gói `inventory-reconciliation-0.1.0.zip`, Claude có Skills + code execution | Tải skill lên; hỏi "đối chiếu kiểm kê kho với sổ, số dư 156 là …" |
| Máy tính (M1) | Node.js ≥ 22 | `node scripts/reconcile-stock.mjs --so-kho examples/input/bao-cao-ton-kho-mau.csv --kiem-ke examples/input/phieu-kiem-ke-mau.csv --so-du examples/input/so-du-tai-khoan-mau.csv` |

## Kết quả nhận được
**`doi-chieu-kho.xlsx`** gồm các sheet *Tong hop*, *Chenh lech*, *Tat ca ma*, *So kho - so cai*, *Loi*. Số lượng và tiền là số thật, cộng được trong Excel. Đã mở thử bằng Microsoft Excel trên Windows.

Với dữ liệu mẫu:
- 3 mã thiếu, giá trị **−289.167 đ**; 2 mã thừa, **+700.000 đ**; ròng **+410.833 đ** (ước tính theo giá bình quân sổ);
- 1 mã chưa kiểm, 1 mã đếm được mà không có trên sổ;
- 1 mã sổ kho âm;
- TK 156 sổ kho thấp hơn sổ cái **50.000 đ**.

**Tự kiểm tra:**
- Xem sheet *Loi* trước.
- Đọc mục *Giả định* (cách đọc số, ước tính giá trị).
- Chọn 1–2 mã đếm lại.

## Hạn chế
- Chỉ đọc CSV.
- Không quy đổi ĐVT.
- Giá trị chênh lệch là ước tính.
- Không đề xuất bút toán, không tìm nguyên nhân.

Danh sách đầy đủ: [manifest.json](manifest.json).

## Bước tiếp theo
- Lập biên bản kiểm kê và quyết định xử lý (người có thẩm quyền duyệt).
- Chuẩn hóa mã POS trước khi đối chiếu (#022).
- Khóa sổ tháng (#068).

## Nguồn, kiểm thử, góp ý
- Cách đối chiếu và mã lỗi: [references/method.md](references/method.md)
- Bằng chứng kiểm thử: [`evidence/inventory-reconciliation/`](../../evidence/inventory-reconciliation/)
- Các ca kiểm thử: [tests/golden.mjs](tests/golden.mjs)
- Báo lỗi / đề xuất: mở issue trên repo awesome-ke-toan.
