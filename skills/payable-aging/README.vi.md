# Tuổi nợ phải trả — `payable-aging` (#055)

**Trạng thái:** L2 Tested (đường script) · v0.1.0 · rủi ro R1 (chỉ đọc) · chưa có chuyên gia duyệt (`review_pending`)

## Làm được việc gì?
Đưa vào sổ chi tiết công nợ phải trả (TK 331) xuất từ phần mềm kế toán, chọn ngày tính, nhận lại **bảng tuổi nợ theo nhà cung cấp**: nợ ai, quá hạn bao nhiêu ngày, **khoản nào đến hạn trong 7 ngày tới / 8–30 ngày / sau 30 ngày**, đã ứng trước cho ai — và kiểm tra tổng có khớp số dư TK 331 hay không. Hóa đơn không ghi hạn được tính hạn theo điều khoản của từng nhà cung cấp nếu bạn đưa bảng điều khoản.

**Ai dùng:** kế toán công nợ, kế toán tổng hợp, kế toán trưởng, chủ cửa hàng / chuỗi nhập hàng trả chậm.
**Mất bao lâu:** file mẫu 14 dòng dưới 1 giây (máy phát triển). Thời gian tiết kiệm so với làm tay **chưa đo**.

## Chuẩn bị gì?
- File CSV sổ chi tiết công nợ phải trả (có cột PS Nợ, PS Có) hoặc danh sách hóa đơn mua còn nợ. File Excel: lưu thành *CSV UTF-8* trước.
- Ngày tính tuổi nợ (thường là ngày cuối kỳ) và số dư TK 331 tại ngày đó.
- Không bắt buộc: bảng điều khoản thanh toán từng nhà cung cấp (cột *Mã NCC* hoặc *Tên nhà cung cấp*, và *Số ngày*).
- Dữ liệu mẫu: [examples/input/so-chi-tiet-331-mau.csv](examples/input/so-chi-tiet-331-mau.csv) và [examples/dieu-khoan-ncc.csv](examples/dieu-khoan-ncc.csv) — nhà cung cấp giả, **không phải dữ liệu thật**.

## Dùng ngay
| Cách | Bạn cần | Làm thế nào |
|---|---|---|
| Chat bất kỳ (M0) | ChatGPT / Claude / Gemini có đính kèm file | Dán [PROMPT.md](PROMPT.md), điền ngày tính và số dư 331 |
| Skill trên Claude (M1) | Gói `payable-aging-0.1.0.zip`, Claude có Skills + code execution | Tải skill lên Claude; hỏi "lập tuổi nợ phải trả tại 30/11, số dư 331 là …" |
| Máy tính (M1) | Node.js ≥ 22 | `node scripts/payable-aging.mjs examples/input/so-chi-tiet-331-mau.csv --ngay 30/11/2026 --dieu-khoan examples/dieu-khoan-ncc.csv --so-du-331 32500000 --out ket-qua` |

## Kết quả nhận được
**`tuoi-no-phai-tra.xlsx`**: *Tong hop*, *Theo NCC*, *Lich tra*, *Chi tiet*, *Loi* — ngày là ô ngày `dd/mm/yyyy`, tiền là số (cộng được trong Excel). Đã mở thử bằng Microsoft Excel trên Windows.

Với dữ liệu mẫu tại 30/11/2026: còn phải trả **38.500.000 đ**, trong đó quá hạn **29.500.000 đ** (20.000.000 đ quá hạn 91 ngày); chưa đến hạn 9.000.000 đ, trong đó **3.000.000 đ đến hạn trong 7 ngày**; đã ứng trước 6.000.000 đ cho một nhà cung cấp; công nợ ròng 32.500.000 đ — **khớp** số dư 331. Dòng "Tổng cộng" trong file được bỏ qua và ghi chú.

**Tự kiểm tra:** dòng *Báo cáo đầy đủ* phải là "Có" và đối chiếu 331 không lệch; đọc mục *Giả định* (FIFO, hạn suy ra từ điều khoản); chọn 1–2 nhà cung cấp so với sổ chi tiết.

## Hạn chế
Chỉ đọc CSV; một đơn vị tiền; khoản trả không ghi hóa đơn được trừ theo FIFO (giả định); điều khoản là số ngày lịch từ ngày hóa đơn; *Lich tra* không phải đề xuất chi. Danh sách đầy đủ: [manifest.json](manifest.json).

## Bước tiếp theo
Dự báo dòng tiền (#058), đối chiếu công nợ với nhà cung cấp (#056), số liệu cho khóa sổ tháng (#068). Mọi khoản chi do người có thẩm quyền quyết định.

## Nguồn, kiểm thử, góp ý
- Bằng chứng kiểm thử: [`evidence/payable-aging/`](../../evidence/payable-aging/) · ca kiểm thử: [tests/golden.mjs](tests/golden.mjs)
- Lõi tính tuổi nợ dùng chung với #054 receivable-aging: [`lib/aging.mjs`](../../lib/aging.mjs).
- Báo lỗi / đề xuất: mở issue trên repo awesome-ke-toan.
