# Cách đối soát — ecommerce-settlement-recon

Skill đối chiếu tiền sàn theo từng đơn, chỉ bằng số trong file của người dùng. Skill không có biểu phí: biểu phí sàn đổi theo thời gian, nên phí là các cột có trong báo cáo. Skill cũng không có thuế suất và không hạch toán.

## Cột nhận được {#cot}

Tên cột không phân biệt hoa thường, có dấu hay không. Tiền theo kiểu Việt Nam (`1.234.567`) hoặc số thuần.

**Báo cáo sàn** (`--san Kênh=file.csv`, mỗi sàn một hoặc nhiều file; một hoặc nhiều dòng mỗi đơn, các dòng cùng mã đơn được cộng lại):

| Cột | Tên nhận được |
|---|---|
| **Mã đơn** (bắt buộc) | Mã đơn hàng, Mã đơn, Số đơn, ID đơn hàng, Order ID, Order No |
| **Tiền sàn trả** (bắt buộc) | Tiền sàn trả, Số tiền quyết toán, Tổng tiền quyết toán, Thực nhận, Số tiền thực nhận, Settlement amount |
| Ngày | Ngày quyết toán, Ngày thanh toán, Ngày tiền về ví, Settlement date, Payout date, Ngày hoàn thành, Ngày đặt hàng, Ngày bán, Ngày, Order date, Created time |
| Doanh thu | Doanh thu trước giảm giá, Tổng tiền hàng, Thành tiền, Doanh thu, Giá bán, Gross sales, Subtotal before discount |
| Giảm giá shop | Mã giảm giá của Shop, Giảm giá người bán, Giảm giá của shop, Giảm giá, Chiết khấu, Seller discount |
| Hoàn tiền / số lượng trả | Hoàn tiền, Số tiền hoàn, Tiền hoàn, Refund, Refund amount / Số lượng trả, SL trả, Số lượng hoàn, SL hoàn, Returned quantity |
| Phí | mọi cột tên bắt đầu "Phí", hoặc có *fee*, *commission*, *hoa hồng* |
| Thuế | mọi cột tên bắt đầu "Thuế", hoặc có *tax*, *VAT* |

Cột số khác (vd "Điều chỉnh", "Trợ giá sàn") → cảnh báo `UNMAPPED_COLUMN`, **không** tính vào công thức. Muốn tính là phí thì đổi tên cột bắt đầu bằng "Phí".

**Danh sách đơn của shop** (`--don`): Mã đơn (bắt buộc); Kênh; Ngày đặt / Ngày đặt hàng / Ngày tạo / Ngày; Trạng thái; Tiền hàng sau giảm giá / Doanh thu thuần / Thành tiền sau giảm / Giá trị đơn.

**Rút tiền** (`--rut`): Kênh, **Ngày** (Ngày rút, Ngày yêu cầu), Mã giao dịch, **Số tiền** (ghi âm cũng được). Một sàn thì cột Kênh có thể bỏ.

**Ví sàn** (`--vi`): **Kênh**, **Số dư đầu kỳ**, Số dư cuối kỳ.

**Sao kê** (`--sao-ke`): cột Ngày và Ghi có (hoặc một cột Số tiền có dấu), Nội dung, Số tham chiếu — đúng cột của `sao-ke-chuan/<số tài khoản>.csv` do bank-statement-reader (#051) xuất. Chỉ dùng tiền vào.

## Dấu và công thức từng đơn

- Có sàn ghi giảm giá, hoàn, phí, thuế là số âm, có sàn ghi số dương. Với mỗi cột, **dấu chiếm đa số** được hiểu là "khoản trừ"; ô trống không tính khi xét dấu.
- Số ngược dấu là khoản hoàn lại (vd hoàn phí) → cảnh báo `SIGN_MIXED`.
- Mỗi đơn: `tiền tính = doanh thu − giảm giá shop − hoàn − phí − thuế`. Khác tiền sàn trả → lỗi `SETTLEMENT_FORMULA`, kèm số lệch. Lý do thường gặp: một khoản nằm ở cột không nhận ra; hoặc file ghi tiền sàn trả của cả đơn lặp trên mọi dòng hàng, nên bị cộng trùng.
- Ngày của đơn là ngày muộn nhất trong các dòng của đơn.
- Loại hoàn:
  - *trừ lại sau khi đã quyết toán*: tiền sàn trả âm và không có doanh thu;
  - *trả hàng, hoàn đủ*: có số lượng trả và hoàn ≥ doanh thu sau giảm giá;
  - *trả hàng, hoàn một phần*: có số lượng trả, hoàn ít hơn;
  - *hoàn tiền không trả hàng*: có hoàn nhưng không có số lượng trả.
- Một đơn có tiền sàn trả **dương** ở từ hai báo cáo trở lên → lỗi `DUP_SETTLEMENT`. Khoản trừ lại (âm) không tính là trả trùng.

## So với sổ của shop

| Mã | Mức | Khi |
|---|---|---|
| `UNSETTLED` | thông tin | Đơn của shop (không hủy, không trả hàng) chưa có trong báo cáo nào → tiền còn ở sàn. Số ngày tính tới `--den-ngay` (mặc định: ngày muộn nhất trong các file) |
| `NOT_IN_BOOKS` | cảnh báo | Sàn trả cho đơn mà danh sách của shop không có |
| `CANCELLED_BUT_SETTLED` | cảnh báo | Sổ ghi hủy nhưng sàn đã trả tiền dương (bị trừ phí — số âm — thì không báo) |
| `REFUND_NOT_IN_BOOKS` | cảnh báo | Sàn có hoàn tiền nhưng sổ chưa ghi trả hàng / hoàn / hủy |
| `AMOUNT_DIFF` | cảnh báo | Tiền hàng sau giảm giá trong sổ ≠ doanh thu − giảm giá shop của sàn (bỏ qua dòng trừ lại không có doanh thu) |

Trạng thái: chứa "hủy" / cancel → đã hủy. Chứa "trả hàng", "hoàn tiền", "hoàn hàng", return, refund → trả hàng. "Hoàn thành" **không** phải hoàn tiền.

## Ví sàn và rút tiền

- `ví cuối kỳ (tính) = đầu kỳ + tổng tiền sàn trả − tổng đã rút`. Khác số dư cuối kỳ sàn ghi → lỗi `WALLET_MISMATCH`.
- Mỗi lần rút tìm khoản **tiền vào** trên sao kê cùng số tiền, từ ngày rút tới ngày rút + `--cua-so` ngày (mặc định 3 — tham số kỹ thuật, đổi được).
  - Nhiều khoản cùng khớp: chọn khoản có mã giao dịch hoặc tên sàn trong nội dung, nếu chỉ có một. Không thì `PAYOUT_AMBIGUOUS`, không tự chọn.
  - Không có khoản nào: lỗi `PAYOUT_NOT_IN_BANK`.
- Tiền vào có tên sàn trong nội dung nhưng không khớp lần rút nào → `BANK_UNEXPLAINED` (vd sàn hoàn phí, bồi thường).

## Phí

Sheet *Phi*: tổng từng cột phí / thuế theo kênh và tháng (theo ngày của đơn), kèm số đơn. Tên cột giữ nguyên như trong báo cáo của sàn.

## Liên quan tới open-ketoan

Không thấy năng lực nhận báo cáo sàn, ví sàn hay đối soát tiền sàn trong mã @af5305ec ("marketplace" trong tài liệu open-ketoan là chợ gói định khoản) — OKG-031.
