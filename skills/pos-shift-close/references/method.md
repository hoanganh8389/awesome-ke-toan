# Cách chốt ca — pos-shift-close

Skill chốt ca bằng số trong file của người dùng. Skill không ghi sổ, không sửa POS, không có quy định về mức chênh lệch được chấp nhận.

Nhóm phương thức và cách giữ chênh lệch (ghi lý do, không sửa sổ) theo đề xuất `bizcity_retail_settlement@1` của open-kiot. Hợp đồng đó đang ở dạng nháp, chưa có mã.

## Cột nhận được {#cot}

Tên cột không phân biệt hoa thường, có dấu hay không. Tiền theo kiểu Việt Nam (`1.234.567`) hoặc số thuần.

**Giao dịch POS** (`--pos`): mỗi dòng một lần trả tiền. Hóa đơn trả bằng hai phương thức thì có hai dòng. File chỉ có tổng ca theo phương thức cũng đọc được.

| Cột | Tên nhận được |
|---|---|
| **Ngày / thời gian** (bắt buộc) | Thời gian, Ngày giờ, Thời gian bán, Ngày bán, Ngày, Ngày tạo, Date, Time (`dd/mm/yyyy hh:mm` được) |
| **Phương thức** (bắt buộc) | Phương thức thanh toán, Phương thức, Hình thức thanh toán, Hình thức, PTTT, Payment method, Method |
| **Số tiền** (bắt buộc) | Số tiền, Số tiền thanh toán, Tiền thanh toán, Khách trả, Amount — trả hàng ghi số âm |
| Cửa hàng | Cửa hàng, Chi nhánh, Điểm bán, Tên điểm bán, Store, Branch |
| Ca | Ca, Ca bán, Mã ca, Ca làm việc, Shift — không có thì mỗi ngày là một ca |
| Thu ngân | Thu ngân, Nhân viên, Nhân viên thu ngân, Người bán, Cashier |
| Số hóa đơn | Số hóa đơn, Mã hóa đơn, Số HĐ, Mã HĐ, Mã đơn, Số phiếu, Bill, Receipt |
| Tổng tiền hóa đơn | Tổng tiền hóa đơn, Tổng hóa đơn, Phải thu, Khách cần trả, Tổng cộng, Total |
| Trạng thái | Trạng thái, Trạng thái hóa đơn, Status — có "hủy" / cancel / void → dòng không tính |

**Đếm tiền** (`--dem`): một dòng mỗi ca, khớp với POS theo cửa hàng + ngày + ca.

| Cột | Tên nhận được |
|---|---|
| **Ngày** (bắt buộc) | Ngày, Ngày chốt, Ngày bán, Date |
| **Tiền đếm** (bắt buộc) | Tiền mặt đếm được, Tiền đếm, Thực đếm, Tiền mặt thực tế, Tiền mặt cuối ca, Counted cash |
| Cửa hàng, Ca, Thu ngân | như file POS |
| Tiền đầu ca | Tiền đầu ca, Quỹ đầu ca, Tiền lẻ đầu ca, Opening cash — trống tính 0 |
| Thu khác / Chi khác | Thu khác, Nộp thêm vào két, Pay in / Chi khác, Chi từ két, Chi tiền mặt, Pay out |
| Nộp quỹ / Để lại két | Nộp quỹ, Tiền nộp, Đã nộp, Nộp thủ quỹ, Deposit / Để lại két, Tiền để lại, Giữ lại két, Float |
| Lý do | Lý do chênh lệch, Lý do, Giải trình, Reason |

**Sao kê** (`--sao-ke`): cột Ngày và Ghi có (hoặc một cột Số tiền có dấu), Nội dung, Số tham chiếu — đúng cột của `sao-ke-chuan/<số tài khoản>.csv` do bank-statement-reader (#051) xuất. Chỉ dùng tiền vào.

**Máy thẻ** (`--the`):
- **Ngày giao dịch** (Ngày giao dịch, Thời gian giao dịch, Ngày, Thời gian) và **Số tiền** (Số tiền giao dịch, Số tiền, Amount);
- Cửa hàng (như trên, thêm Merchant): không có cột này thì so tổng theo ngày của mọi cửa hàng;
- Trạng thái: hủy / void / reversal / đảo giao dịch thì không tính.

## Nhóm phương thức

Đọc theo chữ, đã bỏ dấu, theo thứ tự (khớp nhóm đầu tiên):

| Nhóm | Khi chữ có |
|---|---|
| phiếu quà tặng | voucher, "phiếu quà", "quà tặng", gift, coupon ("Thẻ quà tặng" là phiếu quà tặng, không phải thẻ) |
| công nợ | "công nợ", "ghi nợ", "trả sau", credit, on account |
| ví điện tử | momo, zalopay, shopeepay, "ví", wallet ("Ví VNPay" là ví) |
| thẻ | "thẻ", card, visa, master, ATM |
| chuyển khoản / QR | "chuyển khoản", CK, transfer, QR, VietQR, VNPAY, Napas |
| tiền mặt | "tiền mặt", TM, cash |
| khác | chữ khác → cảnh báo `UNKNOWN_METHOD`; **không** tính là tiền mặt |

## Kiểm tra

| Mã | Mức | Khi |
|---|---|---|
| `TENDER_SUM` | lỗi | Tổng các lần trả của một hóa đơn ≠ tổng tiền hóa đơn (K1, cần cột số hóa đơn và tổng tiền hóa đơn) |
| `CANCELLED_PAID` | thông tin | Dòng hủy có chuyển khoản / thẻ / ví — tiền có thể đã về |
| `CASH_DIFF` | cảnh báo | Tiền đếm ≠ đầu ca + tiền mặt bán (đã trừ trả hàng) + thu khác − chi khác, chưa có lý do |
| `CASH_DIFF_EXPLAINED` | thông tin | Như trên nhưng đã ghi lý do |
| `DEPOSIT_DIFF` | cảnh báo | Nộp quỹ ≠ tiền đếm − để lại két (chỉ khi có cả hai cột) |
| `NO_COUNT` | cảnh báo | Ca có tiền mặt mà không có dòng đếm |
| `COUNT_WITHOUT_SALES` | cảnh báo | Dòng đếm không khớp ca nào trong POS |
| `DUP_COUNT` | lỗi | Hai dòng đếm cho một ca |
| `TRANSFER_NOT_IN_BANK` | lỗi | Lần trả chuyển khoản / QR không có khoản tiền về cùng số tiền, từ ngày bán tới ngày bán + `--cua-so` ngày (mặc định 1; tham số kỹ thuật, đổi được) |
| `TRANSFER_AMBIGUOUS` | cảnh báo | Nhiều khoản cùng khớp và không có đúng một khoản ghi số hóa đơn trong nội dung — không tự chọn |
| `METHOD_SWAP_SUSPECT` | cảnh báo | Thừa tiền mặt đúng bằng một lần chuyển khoản không thấy về; hoặc thiếu tiền mặt đúng bằng khoản tiền về (trong cửa sổ ngày) chưa gắn hóa đơn nào và không thuộc nhóm "nhiều khoản khớp" |
| `CARD_DIFF` | lỗi | Tổng thẻ trên POS ≠ máy thẻ theo cửa hàng × ngày |
| `UNKNOWN_METHOD`, `BAD_DATE`, `BAD_NUMBER` | cảnh báo / lỗi | Phương thức lạ; ngày / số không đọc được (dòng đó không tính) |

## Liên quan tới hệ sinh thái

- **open-kiot:** đề xuất `retail.shift.close { shiftId, counted: [{ method, amount }] }` ghi bản chốt ca gồm số hệ thống, thực đếm, chênh lệch, lý do. Kèm các mã `RT-SET-010` (chênh lệch tiền đếm) và `RT-SET-011` (còn yêu cầu thanh toán treo) — docs/contracts/BIZCITY-RETAIL-SETTLEMENT-v1.md §3, §6; packages/retail-contracts/src/findings-catalog.ts:61–62, nhánh `docs/ba-vai-open-core` @ebe1988. Chưa có mã chạy.
- **open-ketoan:** không thấy ca bán / chốt ca trong mã @af5305ec. Đọc số dư TK 111 có qua `accounting.cash.balances` (OKG-008) — OKG-033.
