# Tuổi nợ phải thu — `receivable-aging` (#054)

**Trạng thái:** L2 Tested (đường script) · v0.1.0 · rủi ro R1 (chỉ đọc) · chưa có chuyên gia duyệt (`review_pending`)

## Làm được việc gì?
Đưa vào sổ chi tiết công nợ phải thu (TK 131) xuất từ phần mềm kế toán, chọn ngày tính, nhận lại **bảng tuổi nợ theo khách**: ai còn nợ, quá hạn bao nhiêu ngày, nhóm 1–30 / 31–60 / … / trên 365 ngày, khách nào trả trước — và kiểm tra tổng có khớp số dư TK 131 hay không.

**Ai dùng:** kế toán công nợ, kế toán tổng hợp, chủ cửa hàng bán sỉ / bán chịu.
**Mất bao lâu:** file mẫu 14 dòng dưới 1 giây (máy phát triển). Thời gian tiết kiệm so với làm tay **chưa đo**.

## Chuẩn bị gì?
- File CSV sổ chi tiết công nợ (có cột PS Nợ, PS Có) hoặc danh sách hóa đơn còn nợ. File Excel: lưu thành *CSV UTF-8* trước.
- Ngày tính tuổi nợ (thường là ngày cuối kỳ) và số dư TK 131 tại ngày đó.
- Dữ liệu mẫu: [examples/input/so-chi-tiet-131-mau.csv](examples/input/so-chi-tiet-131-mau.csv) — 4 khách giả, **không phải dữ liệu thật**.

## Dùng ngay
| Cách | Bạn cần | Làm thế nào |
|---|---|---|
| Chat bất kỳ (M0) | ChatGPT / Claude / Gemini có đính kèm file | Dán [PROMPT.md](PROMPT.md), điền ngày tính và số dư 131 |
| Skill trên Claude (M1) | Gói `receivable-aging-0.1.0.zip`, Claude có Skills + code execution | Tải skill lên Claude; hỏi "lập tuổi nợ phải thu tại 30/11, số dư 131 là …" |
| Máy tính (M1) | Node.js ≥ 22 | `node scripts/receivable-aging.mjs examples/input/so-chi-tiet-131-mau.csv --ngay 30/11/2026 --so-du-131 43000000` |

## Kết quả nhận được
**`tuoi-no.xlsx`**: *Tong hop*, *Theo khach*, *Chi tiet*, *Loi* — ngày là ô ngày `dd/mm/yyyy`, tiền là số (cộng được trong Excel). Đã mở thử bằng Microsoft Excel trên Windows.

Với dữ liệu mẫu tại 30/11/2026: còn nợ **44.700.000 đ**, trong đó quá hạn **41.400.000 đ**; khách D trả trước 1.700.000 đ; công nợ ròng 43.000.000 đ — **khớp** số dư 131.

**Tự kiểm tra:** dòng *Báo cáo đầy đủ* phải là "Có" và đối chiếu 131 không lệch; đọc mục *Giả định* (FIFO, hóa đơn không có hạn); chọn 1–2 khách so với sổ chi tiết.

## Hạn chế
Chỉ đọc CSV; một đơn vị tiền; khoản thu không ghi hóa đơn được trừ theo FIFO (giả định); không tính dự phòng nợ khó đòi. Danh sách đầy đủ: [manifest.json](manifest.json).

## Bước tiếp theo
Nhắc nợ khách quá hạn (#057 — nội dung cần duyệt trước khi gửi), số liệu cho khóa sổ tháng (#068).

## Nguồn, kiểm thử, góp ý
- Bằng chứng kiểm thử: [`evidence/receivable-aging/`](../../evidence/receivable-aging/) · ca kiểm thử: [tests/golden.mjs](tests/golden.mjs)
- Báo lỗi / đề xuất: mở issue trên repo awesome-ke-toan.
