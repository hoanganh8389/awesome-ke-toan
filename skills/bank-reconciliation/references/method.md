# Phương pháp đối soát (dùng cả khi làm tay)

## 1. Chuẩn hóa
- Mỗi dòng → `ngày`, `số tiền có dấu` (+ tiền vào, − tiền ra), `nội dung`, `tham chiếu`.
- Sao kê: Ghi có = vào, Ghi nợ = ra. Sổ TK 112: Thu / PS Nợ = vào, Chi / PS Có = ra.
- Số kiểu Việt Nam: `1.234.567` = 1234567; `1.234.567,5` = 1234567.5; `(1.000)` = −1000.
- Ngày dạng `dd/mm/yyyy` (ngày trước tháng).

## 2. Kiểm tra số dư sao kê
Đầu kỳ (khai báo, hoặc số dư dòng 1 − số tiền dòng 1) + từng giao dịch = số dư in trên từng dòng. Một ô số dư gõ sai chỉ báo một lần; thiếu hẳn một dòng giao dịch cũng chỉ báo một lần tại chỗ hở.

## 3. Ghép, chắc nhất trước
| Lượt | Điều kiện | Độ tin cậy |
|---|---|---|
| 1 | Cùng số tiền có dấu, lệch ngày ≤ cửa sổ, số chứng từ của bên này xuất hiện (nguyên từ) trong nội dung/tham chiếu bên kia | high |
| 2 | Cùng số tiền, trong cửa sổ, cặp **duy nhất cả hai chiều** | medium |
| 2' | Nhiều ứng viên cùng số tiền | **mơ hồ** — để người chọn |
| 3 | Giao dịch không có ứng viên cùng số tiền; đúng **một** tổ hợp 2–4 khoản cùng chiều trong cửa sổ cộng đúng bằng nó | low, cần duyệt |
| 3' | Nhiều tổ hợp cộng đúng | mơ hồ |

Khoản đã nằm trong nhóm mơ hồ (có ứng viên bằng tiền) không được dùng để ghép tổ hợp ở lượt 3.

## 4. Phân loại ngoại lệ
- `bank_fee_not_booked`: tiền ra, nội dung có "phí/fee/SMS".
- `interest_not_booked`: tiền vào, nội dung có "lãi/interest".
- `bank_not_in_book`: có trên sao kê, không có trên sổ.
- `book_not_in_bank`: có trên sổ, ngân hàng chưa ghi (séc/UNC đang đi đường…).
- Cùng số tiền nhưng lệch quá cửa sổ: ghi gợi ý "cùng số tiền với … nhưng lệch quá N ngày".

## 5. Bảng đối chiếu
`Chênh lệch cuối kỳ (NH − sổ) − chênh lệch đầu kỳ − (Σ khoản chỉ trên sao kê − Σ khoản chỉ trên sổ) = chưa giải thích`. Nhóm mơ hồ tính ở cả hai phía. Phải bằng 0; khác 0 → dừng, tìm dòng thiếu hoặc sai số dư.
