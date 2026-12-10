# Cách tính — ecommerce-profit-analyzer

Lãi thật theo **mã hàng × kênh bán**, tính từ chính các file người dùng xuất ra:
- báo cáo thu nhập / đơn hàng của sàn;
- file bán hàng POS;
- file giá vốn;
- file chi phí kênh (quảng cáo, đóng gói, phần mềm…).

**Không có biểu phí dựng sẵn.** Biểu phí sàn đổi theo thời gian (ví dụ phí cố định Shopee đổi từ 01/07/2025), nên mọi khoản phí đều lấy từ cột trong file.

## Công thức

| Chỉ tiêu | Cách tính |
|---|---|
| Doanh thu thuần | doanh thu trước giảm giá − giảm giá người bán − hoàn tiền |
| Phí sàn | tổng các cột phí của dòng (xem dưới) |
| Giá vốn | (SL bán − SL trả) × giá vốn đơn vị trong file giá vốn |
| Lãi gộp | doanh thu thuần − phí sàn − giá vốn |
| Lãi | lãi gộp − chi phí kênh được phân bổ |
| Biên lãi | lãi ÷ doanh thu thuần × 100 |

Thuế sàn khấu trừ thay (cột có tên bắt đầu bằng "Thuế", hoặc chứa tax / VAT) **tách riêng**, không trừ vào lãi. Số tiền dùng như trong file, không tách thuế GTGT.

## Cột nhận được {#cot}

Dò theo tên cột, không theo vị trí. Bố cục file sàn chưa có tài liệu chính thức đầy đủ, xem `research/jtbd.md`.

| Vai trò | Tên cột |
|---|---|
| Mã đơn | Mã đơn hàng, Mã đơn, Số đơn, ID đơn hàng, Order ID |
| Ngày | Ngày hoàn thành, Ngày đặt hàng, Ngày bán, Ngày, Created time |
| Mã hàng (bắt buộc) | SKU phân loại hàng, Mã SKU, SKU, Seller SKU, Mã hàng, Mã sản phẩm |
| Số lượng (bắt buộc) | Số lượng, SL, Quantity |
| Doanh thu (bắt buộc) | Doanh thu trước giảm giá, Tổng tiền hàng, Thành tiền, Doanh thu, Giá bán, Gross sales |
| Giảm giá người bán | Mã giảm giá của Shop, Giảm giá người bán, Giảm giá, Chiết khấu, Seller discount |
| Hoàn tiền | Hoàn tiền, Số tiền hoàn, Refund |
| SL trả | Số lượng trả, SL trả, Số lượng hoàn, Returned quantity |
| Tiền sàn trả | Tiền sàn trả, Số tiền quyết toán, Thực nhận, Settlement amount |
| **Phí** | mọi cột còn lại có tên bắt đầu bằng "Phí", hoặc chứa *fee*, *commission*, *hoa hồng* |
| **Thuế** | tên bắt đầu bằng "Thuế", hoặc chứa *tax*, *VAT* |

- Cột số không thuộc nhóm nào được báo `UNMAPPED_COLUMN` và **không tính** vào lãi. Nếu đó là phí, đổi tên cột cho bắt đầu bằng "Phí".
- File giá vốn cần cột *Mã hàng* (hoặc Mã SKU / Mã chuẩn) và *Giá vốn*.
- File chi phí kênh cần cột *Số tiền*; nên có *Kênh*, *Khoản mục*, *Mã SKU*.

## Dấu của số tiền

File sàn thường ghi giảm giá và phí là số âm. Với mỗi cột, dấu chiếm đa số được hiểu là "chi phí / khoản giảm". Số ngược dấu là khoản hoàn lại (ví dụ hoàn phí) và có cảnh báo `SIGN_MIXED`.

## Phí của cả đơn

- Có file ghi phí, thuế, tiền sàn trả **một lần cho cả đơn** nhưng lặp trên mọi dòng hàng. Nếu cộng như bình thường thì cộng trùng.
- Khi mọi đơn nhiều dòng đều lặp cùng một số, skill cảnh báo `ORDER_VALUE_REPEATED`.
- Nếu đúng là số của cả đơn, chạy với `--phi-theo-don`: mỗi đơn lấy số đó một lần, rồi chia cho các dòng theo doanh thu thuần.
- Ở chế độ này, các dòng cùng đơn ghi số khác nhau thì báo lỗi `ORDER_VALUE_CONFLICT`.

## Kiểm tra tiền sàn trả

Nếu file có cột tiền sàn trả, với mỗi đơn: `tiền sàn trả = doanh thu thuần − phí − thuế`.

Lệch quá 1 đồng thì cảnh báo `SETTLEMENT_MISMATCH`, kèm số lệch: có khoản trong file chưa được đưa vào cột phí hay thuế. Phải tìm ra khoản đó, nếu không lãi sẽ bị tính cao (hoặc thấp) hơn thực tế.

## Chi phí kênh và phân bổ

| Dòng chi phí | Đi vào |
|---|---|
| Có *Mã SKU* và *Kênh* | đúng dòng SKU × kênh đó (trực tiếp) |
| Chỉ có *Kênh* | các SKU của kênh đó |
| *Kênh* trống / "Tất cả" / "Chung" | mọi SKU × kênh |
| Kênh không có file đơn | lỗi `COST_CHANNEL_UNKNOWN`, **chưa phân bổ** (tổng vẫn được kiểm) |

- Mặc định chia theo doanh thu thuần; `--phan-bo so-luong` chia theo số lượng thuần.
- Làm tròn tới đồng, phần dư dồn vào dòng cuối, nên tổng phân bổ luôn bằng tổng chi phí.
- Phân bổ là **giả định**: lãi từng mã đổi theo cách chia, lãi cả kênh thì không đổi.

## Mã lỗi / cảnh báo

| Mã | Mức | Ý nghĩa |
|---|---|---|
| `NO_COST` | lỗi | mã không có trong file giá vốn: lãi để trống, không coi giá vốn là 0 |
| `COST_CONFLICT` | lỗi | một mã hai giá vốn |
| `COST_CHANNEL_UNKNOWN` / `COST_TARGET_MISSING` | lỗi | chi phí không gán được |
| `ORDER_VALUE_CONFLICT` | lỗi | `--phi-theo-don` nhưng các dòng cùng đơn ghi số khác nhau |
| `BAD_NUMBER` | lỗi | ô số không đọc được, coi như trống |
| `SETTLEMENT_MISMATCH` | cảnh báo | tiền sàn trả lệch công thức |
| `ORDER_VALUE_REPEATED` | cảnh báo | nghi số của cả đơn bị lặp trên từng dòng |
| `UNMAPPED_COLUMN` | cảnh báo | cột số không nhận ra, không tính |
| `SIGN_MIXED` | cảnh báo | cột có cả số âm và dương |
| `ALLOCATION_EQUAL` | cảnh báo | cơ sở phân bổ bằng 0, chia đều |
| `MAPPING_COLUMNS` | lỗi | file ánh xạ sai cột, không dùng |

## Mã kênh khác mã chuẩn

Dùng `anh-xa.csv` của #022 `sku-normalizer` (`--da-duyet`). Chỉ các dòng có *Trạng thái* "đã duyệt" được dùng.

## Không làm

- Không quyết định giá bán, ngừng bán hay cắt quảng cáo.
- Không ghi sổ, không lập bút toán doanh thu / chi phí.
- Không tính thuế phải nộp.
- Không đối chiếu tiền sàn về ngân hàng (việc của skill đối soát sàn).
