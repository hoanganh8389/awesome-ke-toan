# Định dạng đầu vào

## Sao kê (ví dụ: [examples/input/sao-ke-mau.csv](../examples/input/sao-ke-mau.csv))
```csv
Ngày giao dịch,Số tham chiếu,Nội dung,Ghi nợ,Ghi có,Số dư
02/11/2026,FT001,CT KHACH HANG A THANH TOAN HD 101,,18.150.000,68.150.000
```
Bí danh cột được nhận (không phân biệt dấu, hoa/thường): xem `ALIASES.bank` trong [scripts/reconcile.mjs](../scripts/reconcile.mjs). Bố cục sao kê thật của từng ngân hàng **chưa được kiểm chứng** ngoài vài cột của Vietcombank (Ngày GD, Số CT, Số tiền ghi có, Số tiền ghi nợ, Số dư, Nội dung chi tiết — theo hướng dẫn công khai, chưa đối chiếu file thật). Sao kê có dòng tiêu đề phụ phía trên: xóa các dòng đó trước khi lưu CSV.

## Sổ tiền gửi (ví dụ: [examples/input/so-tien-gui-mau.csv](../examples/input/so-tien-gui-mau.csv))
```csv
Ngày chứng từ,Số chứng từ,Diễn giải,Thu,Chi
03/11/2026,PC0012,Trả tiền hàng Cty Mẫu C HĐ 2045,,6840000
```
Cũng nhận `PS Nợ`/`PS Có` (Nợ TK 112 = tiền vào).

## Cấu hình
```json
{
  "windowDays": 3,
  "bankOpening": "50000000",
  "bookOpening": "50000000",
  "mapping": { "bank": { "date": "Ngày hiệu lực", "in": "Số tiền ghi có", "out": "Số tiền ghi nợ" } }
}
```
Số tiền trong cấu hình là chuỗi số không có dấu phân cách.
