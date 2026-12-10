# Cách đọc — bank-statement-reader

Skill đọc file sao kê đã tải (chỉ đọc), tách phần đầu của ngân hàng khỏi bảng giao dịch, chuẩn hóa giao dịch, kiểm số dư và gộp nhiều file của cùng tài khoản. Không có mẫu riêng cho ngân hàng nào: mọi thứ nhận theo tên cột và nhãn phổ biến, cột nhận ra được ghi lại ở sheet *Tep* để người dùng kiểm.

## Cột nhận được {#cot}

**File:** `.xlsx` (giá trị đã lưu; ô ngày theo định dạng ô; sheet ẩn bỏ qua; nhiều sheet thì đọc sheet có bảng) hoặc `.csv` (UTF-8, dấu phẩy / chấm phẩy). Từ chối `.xls`, `.pdf`, ảnh.

**Dòng tiêu đề:** dòng đầu tiên (trong 60 dòng) có cột ngày **và** ít nhất một cột tiền. Tên cột không phân biệt hoa thường, có dấu hay không.

| Cột | Tên nhận được |
|---|---|
| Ngày | Ngày giao dịch, Ngày GD, Ngày hiệu lực, Ngày, Thời gian giao dịch, Ngày giờ giao dịch, Thời gian, Ngày thực hiện, Transaction date, Date, Posting date, Value date |
| Nội dung | Nội dung, Nội dung giao dịch, Nội dung chi tiết, Diễn giải, Diễn giải giao dịch, Mô tả, Description, Remark, Details, Transaction details |
| Số tham chiếu | Số tham chiếu, Mã giao dịch, Mã GD, Số giao dịch, Số bút toán, Số CT, Mã tham chiếu, Reference, Ref, Transaction ID, Reference number |
| Tiền ra | Ghi nợ, Số tiền ghi nợ, Phát sinh nợ, Rút, Rút ra, Tiền ra, Debit, Debit amount, Withdrawal |
| Tiền vào | Ghi có, Số tiền ghi có, Phát sinh có, Gửi, Gửi vào, Tiền vào, Credit, Credit amount, Deposit |
| Số tiền có dấu | Số tiền, Số tiền giao dịch, Số tiền (+/-), Amount — dùng khi không có cột ra / vào; `-` là tiền ra |
| Số dư | Số dư, Số dư cuối, Số dư sau giao dịch, Balance, Running balance |

Trên sao kê, **Ghi nợ = tiền ra khỏi tài khoản**, Ghi có = tiền vào (ngược với sổ TK 112 của doanh nghiệp).

**Phần đầu / cuối sao kê** (trên và dưới bảng): nhãn ở một ô và giá trị ở ô kế bên, hoặc "Nhãn: giá trị" trong một ô.

| Thông tin | Nhãn |
|---|---|
| Số tài khoản | Số tài khoản, STK, Tài khoản, Account number, Account no — bỏ dấu cách / chấm / gạch, giữ số 0 đầu |
| Chủ tài khoản | Chủ tài khoản, Tên chủ tài khoản, Tên tài khoản, Account name, Account holder |
| Loại tiền | Loại tiền, Loại tiền tệ, Tiền tệ, Currency |
| Số dư đầu / cuối kỳ | Số dư đầu kỳ, Số dư đầu, Opening / Beginning balance; Số dư cuối kỳ, Số dư cuối, Closing / Ending balance |
| Kỳ | Dòng có hai ngày và chữ "từ ngày", "from", "kỳ sao kê" hoặc "thời gian" |

**Bảng kết thúc** ở dòng "Tổng cộng / Tổng / Cộng / Total" (dòng tổng, giữ lại để so), ở dòng nhãn (vd "Số dư cuối kỳ"), hoặc ở 2 dòng trống liên tiếp. Dòng không có ngày và không có tiền nhưng có nội dung là phần nội dung bị ngắt của giao dịch trên — được nối lại.

**Bảng tài khoản kế toán** (`--tai-khoan`, không bắt buộc): cột "Số tài khoản" và "Tài khoản kế toán".

## Số tiền

- Ô số trong Excel lấy đúng giá trị đã lưu. Ô chữ đọc theo cách viết Việt Nam (`1.234.567`, `1.234.567,50`, `(1.000)` là số âm, `+` / `-` ở đầu).
- **Ngoại tệ:** chuỗi một dấu phân cách và đúng 3 chữ số sau (`1,250`, `1.250`) không rõ là nghìn hay số lẻ → lỗi `BAD_AMOUNT`, không đoán.
- Không thấy loại tiền → cảnh báo `CURRENCY_UNKNOWN`, đọc theo cách viết VND.
- Cộng trừ bằng số thập phân chính xác (không dùng số dấu phẩy động).

## Kiểm một file

| Mã | Mức | Khi |
|---|---|---|
| `HEADER_NOT_FOUND` | lỗi | Không thấy dòng tiêu đề |
| `BAD_DATE`, `BAD_AMOUNT`, `BOTH_IN_AND_OUT` | lỗi | Ngày không đọc được; tiền không đọc được / mơ hồ; một dòng có cả nợ và có |
| `BALANCE_ROW_MISMATCH` | lỗi | Số dư in ≠ số dư trước + giao dịch. Nếu dòng sau khớp với số tính được thì đó là lỗi một ô, chỉ báo dòng đó; nếu dòng sau khớp với số in thì lệch thật, cũng chỉ báo một lần |
| `CLOSING_MISMATCH` | lỗi | Đầu kỳ + vào − ra ≠ số dư cuối kỳ khai trên sao kê |
| `FOOTER_MISMATCH` | lỗi | Dòng "Tổng cộng" ghi nợ / ghi có ≠ cộng các giao dịch |
| `OUT_OF_PERIOD`, `DUP_REF_IN_FILE` | cảnh báo | Ngày ngoài kỳ khai; số tham chiếu lặp trong một file (giữ cả hai, không tự bỏ) |
| `ACCOUNT_UNKNOWN`, `CURRENCY_UNKNOWN` | cảnh báo | Không thấy số tài khoản (gộp riêng theo file) / loại tiền |
| `ZERO_AMOUNT` | thông tin | Dòng không có số tiền, bỏ qua |

## Gộp nhiều file cùng tài khoản

Các file của một tài khoản xếp theo ngày bắt đầu kỳ. Một giao dịch ở file sau **trùng** giao dịch đã có khi cùng ngày và:
- cùng số tham chiếu và số tiền; hoặc
- không có tham chiếu: cùng số tiền và số dư sau giao dịch (nội dung có thể khác chữ giữa hai lần xuất); hoặc
- không có cả số dư: cùng số tiền và nội dung.

| Mã | Mức | Khi |
|---|---|---|
| `OVERLAP_NEW_ROW` | lỗi | Giao dịch nằm trong khoảng ngày đã có ở file trước nhưng file trước không có |
| `OVERLAP_MISSING` | lỗi | Giao dịch có ở file trước, nằm trong khoảng ngày của file sau nhưng file sau không có |
| `BALANCE_GAP` | lỗi | Số dư đầu file sau ≠ số dư cuối cùng trước ngày bắt đầu của nó theo các file trước — thiếu giao dịch |
| `PERIOD_GAP` | thông tin | Hai kỳ cách nhau hơn 1 ngày nhưng số dư nối được (có thể không có giao dịch) |
| `CURRENCY_CONFLICT` | lỗi | Các file của cùng tài khoản khai loại tiền khác nhau |
| `ACCOUNT_UNMAPPED` | thông tin | Có bảng tài khoản kế toán nhưng thiếu số tài khoản này |

"Gợi ý loại": tiền ra có chữ *phí / fee / sms / charge* → phí ngân hàng; tiền vào có chữ *lãi / interest* → lãi tiền gửi. Chỉ là gợi ý.

## Đầu ra cho bank-reconciliation

`sao-ke-chuan/<số tài khoản>.csv` có cột *Ngày giao dịch, Số tham chiếu, Nội dung, Ghi nợ, Ghi có, Số dư* (thêm *Gợi ý loại, Tệp nguồn, Dòng nguồn*). Tiền viết kiểu Việt Nam; VND không số lẻ, ngoại tệ ít nhất 2 số lẻ, không làm tròn mất số. Đã thử: file 0000000001.csv của mẫu chạy qua `bank-reconciliation` đọc đủ 13 dòng, mỗi giao dịch được đếm đúng một lần.

## Liên quan tới open-ketoan

- Danh mục tài khoản ngân hàng (số tài khoản → TK 112 chi tiết) chỉ có route GET thường, chưa là action cho AI; thêm / sửa `ai: 'deny'` — OKG-030.
- Cổng nhận sao kê: chưa có — OKG-008.
