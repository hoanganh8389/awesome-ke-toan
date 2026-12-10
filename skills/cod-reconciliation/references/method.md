# Cách đối soát — cod-reconciliation

Skill đối chiếu tiền COD theo từng vận đơn và từng phiên chuyển tiền, chỉ bằng số trong file của người dùng. Skill không có bảng giá cước: phí là các cột có trong bảng đối soát của hãng. Skill không hạch toán.

## Cột nhận được {#cot}

Tên cột không phân biệt hoa thường, có dấu hay không. Tiền theo kiểu Việt Nam (`1.234.567`) hoặc số thuần.

**Bảng đối soát của hãng** (`--hang Hãng=file.csv`, mỗi hãng một hoặc nhiều file; nhiều dòng cùng vận đơn trong một phiên được cộng lại):

| Cột | Tên nhận được |
|---|---|
| **Mã vận đơn** (bắt buộc) | Mã vận đơn, Mã vận chuyển, Mã đơn vận chuyển, Mã vận đơn hãng, Waybill, Tracking number, Tracking |
| **Tiền thu hộ** (bắt buộc) | Tiền thu hộ, Tiền COD, COD, Thu hộ, Số tiền thu hộ, COD amount |
| **Thực nhận** (bắt buộc) | Thực nhận, Tiền chuyển trả, Số tiền chuyển, Tiền shop nhận, Số tiền thanh toán, Net amount |
| Mã đơn của shop | Mã đơn shop, Mã đơn khách hàng, Mã đơn hàng, Mã đơn, Số đơn, Order ID, Mã tham chiếu |
| Phiên | Mã phiên, Phiên đối soát, Mã đối soát, Mã phiên đối soát, Kỳ đối soát, Session |
| Ngày | Ngày đối soát, Ngày chuyển tiền, Ngày thanh toán, Ngày giao thành công, Ngày giao, Ngày, Date |
| Trạng thái | Trạng thái, Trạng thái đơn, Trạng thái vận đơn, Status |
| Bồi thường | Bồi thường, Tiền bồi thường, Compensation |
| Phí | mọi cột tên bắt đầu "Phí", hoặc có *fee*, *commission*. Phí có chữ "hoàn" / *return* là **phí hoàn** |
| Thuế | mọi cột tên bắt đầu "Thuế", hoặc có *tax*, *VAT* |

- Không có cột phiên: mỗi ngày là một phiên. Không có cả ngày: mỗi file là một phiên.
- Cột số khác (vd "Điều chỉnh") → cảnh báo `UNMAPPED_COLUMN`, **không** tính vào công thức.

**Danh sách đơn COD của shop** (`--don`):
- **Mã vận đơn** hoặc **Mã đơn**, cần ít nhất một. Khớp theo mã vận đơn; dòng không có mã vận đơn thì khớp theo mã đơn với cột mã đơn của hãng.
- Các cột khác:
  - Hãng / Hãng vận chuyển / Đơn vị vận chuyển. Chỉ có một hãng thì bỏ cột này được;
  - Ngày gửi / Ngày tạo / Ngày đặt / Ngày;
  - Trạng thái;
  - Tiền thu hộ / Tiền COD / COD.

**Sao kê** (`--sao-ke`): cột Ngày và Ghi có (hoặc một cột Số tiền có dấu), Nội dung, Số tham chiếu — đúng cột của `sao-ke-chuan/<số tài khoản>.csv` do bank-statement-reader (#051) xuất. Chỉ dùng tiền vào.

## Dấu và công thức từng vận đơn

- Có hãng ghi phí là số dương, có hãng ghi số âm. Với mỗi cột phí / thuế, **dấu chiếm đa số** được hiểu là "khoản trừ"; ô trống không tính khi xét dấu. Số ngược dấu là hoàn phí → cảnh báo `SIGN_MIXED`.
- `thực nhận tính = thu hộ + bồi thường − phí − thuế`. Khác thực nhận trong file → lỗi `NET_FORMULA`, kèm số lệch.
- Đơn hoàn thường có thu hộ 0 và thực nhận âm (bị trừ phí): đúng công thức thì không báo.

## Trạng thái

Đọc theo chữ, đã bỏ dấu, theo thứ tự:

| Nhóm | Khi chữ có |
|---|---|
| hủy | "hủy", cancel |
| hoàn | "hoàn hàng", "chuyển hoàn", "đã hoàn", "hoàn về", "hoàn trả", "trả hàng", return |
| thất lạc / hỏng | "thất lạc", "mất hàng", "hư hỏng", lost, damage |
| đã giao | "giao thành công", "đã giao", "hoàn thành", "thành công", delivered |
| đang giao / khác | chữ khác |

"Hoàn thành" là **đã giao**. "Giao thất bại - chuyển hoàn" là **hoàn**.

| Mã | Mức | Khi |
|---|---|---|
| `RETURN_FEE_ON_DELIVERED` | cảnh báo | Vận đơn đã giao mà có phí hoàn > 0 |
| `COD_ON_RETURN` | cảnh báo | Vận đơn hoàn / hủy / thất lạc mà thu hộ > 0 |
| `LOST_PARCEL` | cảnh báo | Thất lạc / hỏng mà không có bồi thường trong phiên đó; hoặc sổ ghi thất lạc mà chưa có trong bảng đối soát |
| `DUP_COD` | lỗi | Một vận đơn có thu hộ > 0 ở từ hai phiên / file trở lên (khoản phí trừ thêm, thu hộ 0, không tính) |

## So với sổ của shop

| Mã | Mức | Khi |
|---|---|---|
| `COD_DIFF` | lỗi | Hãng đã giao / đã thu mà tiền thu hộ khác sổ (bỏ qua vận đơn đã báo `DUP_COD`) |
| `NOT_REMITTED` | cảnh báo | Sổ ghi đã giao, thu hộ > 0, chưa có trong bảng đối soát nào. Số ngày tính tới `--den-ngay` (mặc định: ngày muộn nhất trong các file) |
| `IN_TRANSIT` | thông tin | Sổ ghi chưa giao xong, thu hộ > 0, chưa đối soát |
| `STATUS_DIFF` | cảnh báo | Một bên ghi đã giao, bên kia ghi hoàn / hủy / thất lạc |
| `NOT_IN_BOOKS` | cảnh báo | Vận đơn trong bảng đối soát mà sổ không có |

Đơn sổ ghi hủy / hoàn, hoặc thu hộ 0 / trống, chưa có trong bảng đối soát: không báo.

## Phiên đối soát ↔ sao kê

- Mỗi phiên: tổng thực nhận các vận đơn.
- Tìm khoản **tiền vào** cùng số tiền, từ ngày phiên (ngày muộn nhất trong phiên) tới ngày phiên + `--cua-so` ngày. Mặc định 3 ngày; đây là tham số kỹ thuật, đổi được.
  - Nhiều khoản cùng khớp: chọn khoản có tên hãng hoặc mã phiên trong nội dung, nếu chỉ có một. Không thì `SESSION_AMBIGUOUS`, không tự chọn.
  - Không có khoản nào: lỗi `SESSION_NOT_IN_BANK`.
  - Phiên có thực nhận ≤ 0 (`SESSION_NOT_POSITIVE`, thông tin): hãng không chuyển tiền, khoản âm thường bị trừ vào phiên sau.
  - Phiên không có ngày (`SESSION_NO_DATE`): không khớp.
- Tiền vào có tên hãng trong nội dung mà không khớp phiên nào → `BANK_UNEXPLAINED` (vd bồi thường chuyển riêng).

## Phí

Sheet *Phi*: tổng từng cột phí / thuế theo hãng và tháng (theo ngày của vận đơn), kèm số vận đơn. Tên cột giữ nguyên như trong bảng của hãng.

## Liên quan tới open-ketoan

Không thấy năng lực nhận bảng đối soát của hãng vận chuyển hay theo dõi công nợ COD theo hãng trong mã @af5305ec. "Thu hộ" trong open-ketoan là thu hộ công nợ giữa các chi nhánh. Kết nối WooCommerce chỉ chuyển phương thức thanh toán của đơn thành mã phương thức — OKG-032.
