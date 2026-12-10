# Cách đối chiếu — inventory-reconciliation

Ba nguồn, hai phép so:

1. **Thực tế ↔ sổ kho**, theo từng mã hàng (và từng kho nếu cả hai file có cột *Kho*).
2. **Sổ kho ↔ sổ cái**: cộng giá trị tồn của các mã theo *TK kho* (152, 153, 155, 156…) rồi so với số dư cuối kỳ của tài khoản đó.

Script chỉ đọc. Nó không sửa kho, không lập phiếu điều chỉnh và không đề xuất bút toán.

## Cột nhận được {#cot}

| File | Trường | Tên cột được nhận |
|---|---|---|
| Sổ kho / báo cáo tồn | mã (bắt buộc) | Mã hàng, Mã hàng hóa, Mã vật tư, Mã SP, SKU |
| | số lượng tồn (bắt buộc) | SL tồn cuối, Số lượng tồn cuối, Tồn cuối kỳ, SL tồn, Số lượng tồn, Tồn cuối |
| | giá trị tồn (bắt buộc) | Giá trị tồn cuối, Thành tiền tồn cuối, Giá trị tồn, Thành tiền |
| | khác | Tên hàng, ĐVT, Kho / Mã kho, TK kho / Tài khoản / TK |
| Phiếu kiểm kê | mã, số lượng thực tế (bắt buộc) | SL thực tế, Số lượng thực tế, SL kiểm kê, Số lượng kiểm kê, Thực tế |
| | khác | Tên hàng, ĐVT, Kho |
| Số dư tài khoản | tài khoản, số dư | Tài khoản / Số hiệu tài khoản / TK; Số dư cuối kỳ / Dư Nợ cuối kỳ / Số dư |

Cách đọc số theo kiểu Việt Nam: dấu `.` phân cách hàng nghìn, dấu `,` là phần thập phân. Ví dụ `1.200` là 1200, `19,5` là 19,5. Khi một số có thể đọc theo hai cách, cách đọc được ghi vào mục *Giả định*.

## Trạng thái từng mã

| Trạng thái | Khi nào |
|---|---|
| `khop` | thực tế = sổ |
| `thua` / `thieu` | thực tế lớn hơn / nhỏ hơn sổ |
| `chua-kiem` | mã có trên sổ, không có trên phiếu kiểm (hoặc ô số lượng trống). **Không coi là 0**, trừ khi người dùng xác nhận đã kiểm toàn bộ (`--da-kiem-het`, ghi giả định, cờ `ASSUMED_ZERO`) |
| `co-thuc-te-khong-co-so` | đếm được nhưng không có trên sổ. Không định giá được |
| `khac-dvt` | ĐVT trên phiếu kiểm khác ĐVT trên sổ. Không so, cần quy đổi trước |

Nhiều dòng kiểm cùng mã (nhiều vị trí: kho, quầy) được cộng lại.

## Giá trị chênh lệch

`giá trị chênh lệch = chênh lệch SL × giá trị tồn ÷ số lượng tồn` (giá bình quân của tồn cuối trên sổ), làm tròn tới đồng ở bước cuối.

Đây là **ước tính**. Giá trị thật khi xử lý phụ thuộc phương pháp tính giá xuất của đơn vị và quyết định xử lý. Sổ tồn bằng 0 thì không có giá để định giá: báo `NO_UNIT_COST`.

## Mã lỗi / cảnh báo

| Mã | Mức | Ý nghĩa |
|---|---|---|
| `NEGATIVE_STOCK` | lỗi | sổ kho âm. Xử lý trước khi kết luận chênh lệch (JTBD-020) |
| `VALUE_WITHOUT_QTY` | cảnh báo | số lượng 0 nhưng còn giá trị (giá trị treo) |
| `VALUE_SIGN_MISMATCH` | cảnh báo | số lượng và giá trị khác dấu |
| `DUPLICATE_BOOK_LINE` | lỗi | một mã lặp trên sổ kho. Đã cộng dồn, cần kiểm tra file xuất |
| `COUNTED_NOT_IN_BOOK` | cảnh báo | có thực tế, không có trên sổ |
| `UNIT_MISMATCH` | lỗi | khác ĐVT giữa phiếu kiểm và sổ |
| `COUNT_UNIT_INCONSISTENT` | lỗi | hai dòng kiểm cùng mã ghi hai ĐVT |
| `COUNT_BLANK` | cảnh báo | ô số lượng thực tế trống, coi là chưa kiểm |
| `NO_UNIT_COST` | cảnh báo | có chênh lệch nhưng sổ tồn 0, không định giá được |
| `BOOK_GL_MISMATCH` | lỗi | tổng sổ kho theo TK khác số dư sổ cái |
| `GL_ACCOUNT_MISSING` | cảnh báo | không có số dư sổ cái cho TK đó |
| `BOOK_LINE_NO_ACCOUNT` | cảnh báo | dòng sổ kho không ghi TK |
| `BAD_NUMBER` | lỗi | ô số không đọc được, dòng bị bỏ |
| `COLUMN_NOT_FOUND` | dừng | thiếu cột bắt buộc |

## Không làm

- Không đề xuất hay ghi bút toán xử lý thừa / thiếu (TK 1381 / 3381 hay ghi giảm giá vốn…). Việc đó theo chế độ kế toán đơn vị áp dụng và quyết định xử lý của người có thẩm quyền, sau biên bản kiểm kê.
- Không kết luận nguyên nhân (mất, hao hụt, nhập sai).
