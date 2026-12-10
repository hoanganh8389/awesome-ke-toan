# Cách lập báo cáo quản trị — management-dashboard-builder

Skill đọc file bán hàng xuất từ POS (và file tiền về nếu có), tính chỉ số theo cửa hàng, theo ngày, theo mặt hàng và cả chuỗi. Nó không ghi sổ, không sửa dữ liệu POS. Mọi chỉ số có định nghĩa cố định bên dưới, được in kèm trong báo cáo (HTML và sheet *Dinh nghia KPI*).

## Cột nhận được {#cot}

**File bán hàng** (một dòng = một mặt hàng trong một đơn; nhiều file được ghép):

| Ý nghĩa | Tên cột nhận được | Bắt buộc |
|---|---|---|
| Ngày | Thời gian, Ngày bán, Ngày, Ngày chứng từ, Ngày tạo (giờ phía sau bị bỏ) | có |
| Doanh thu dòng | Doanh thu, Thành tiền, Tiền hàng | có |
| Cửa hàng | Cửa hàng, Chi nhánh, Điểm bán, Store (không có → tên file) | nên có |
| Mã đơn | Mã đơn, Mã hóa đơn, Mã đơn hàng, Số HĐ, Số hóa đơn | nên có |
| Mặt hàng | Mã hàng, Mã SKU, SKU, Mã sản phẩm; Tên hàng, Tên sản phẩm | nên có |
| Số lượng | Số lượng, SL | nên có |
| Giảm giá trên dòng | Giảm giá, Chiết khấu — mặc định **không trừ** (đa số POS xuất doanh thu đã trừ giảm giá); chỉ trừ khi chạy với `--tru-giam-gia`. Báo cáo luôn ghi giả định này khi file có cột giảm giá | không |
| Giá vốn dòng | Giá vốn, Tiền vốn, Giá vốn hàng bán | nên có |
| Trạng thái | Trạng thái, Loại, Loại chứng từ ("hủy", "trả hàng") | nên có |
| Hình thức thanh toán | Hình thức thanh toán, Phương thức thanh toán, Hình thức TT, Thanh toán | nên có |

**File tiền về**: Cửa hàng; Hình thức (không có → so tổng); Số tiền / Tiền về / Số tiền thực nhận (bắt buộc). Các cột khác bỏ qua.

## Phân loại dòng

| Dòng | Nhận khi | Xử lý |
|---|---|---|
| Đơn hủy | Trạng thái chứa "hủy" / cancel | Không tính doanh thu, giá vốn, số đơn; đếm vào *Đơn hủy* |
| Trả hàng | Trạng thái chứa "trả hàng" / "trả lại" / return, **hoặc** doanh thu / số lượng âm | Trừ doanh thu (*Hàng bị trả*) và trừ giá vốn |
| Bán | còn lại | Cộng doanh thu, giá vốn, số đơn |

Hình thức thanh toán được nhận theo **nguyên từ** (sau khi bỏ dấu):

| Nhóm | Từ khóa |
|---|---|
| Thu ngay | tiền mặt, chuyển khoản, thẻ, ví, ví điện tử, QR, VietQR, quét mã, POS, MoMo, ZaloPay, VNPay, cash, card, transfer |
| Chưa thu | công nợ, bán chịu, COD, trả sau, ghi nợ |

Hình thức khác được báo `UNKNOWN_METHOD` và không tính vào tiền phải thu ngay.

## Định nghĩa chỉ số

| Mã | Chỉ số | Công thức | Để trống khi |
|---|---|---|---|
| DT_GOP | Doanh thu bán | Σ doanh thu các dòng bán (trừ thêm cột Giảm giá nếu chạy `--tru-giam-gia`) | — |
| TRA_HANG | Hàng bị trả | Σ \|doanh thu\| các dòng trả | — |
| DT_THUAN | Doanh thu thuần | DT_GOP − TRA_HANG | — |
| SO_DON | Số đơn | số mã đơn bán khác nhau | — |
| GTTB_DON | Giá trị TB đơn | DT_GOP ÷ SO_DON, làm tròn đồng | không có đơn |
| LAI_GOP | Lãi gộp | Σ (doanh thu − giá vốn) các dòng có giá vốn; dòng trả mang dấu âm | không dòng nào có giá vốn |
| BIEN_LAI_GOP | Biên lãi gộp | LAI_GOP ÷ doanh thu thuần **của các dòng có giá vốn** × 100 | như trên |
| TY_LE_TRA | Tỷ lệ trả hàng | TRA_HANG ÷ DT_GOP × 100 | DT_GOP = 0 |
| DON_HUY / TY_LE_HUY | Đơn hủy | số mã đơn hủy; tỷ lệ = hủy ÷ (bán + hủy) × 100 | — |
| PHAI_THU_NGAY | Tiền phải thu ngay | doanh thu thuần của hình thức thu ngay | — |
| CHUA_THU | Bán chịu / COD | doanh thu thuần của hình thức chưa thu | — |
| TIEN_VE | Tiền về | Σ số tiền file tiền về | không có file tiền về |
| LECH_TIEN | Lệch tiền | TIEN_VE − PHAI_THU_NGAY, theo cửa hàng × hình thức | không có file tiền về |

Tỷ lệ làm tròn 2 chữ số. Mọi phép tính dùng số thập phân chính xác (không dùng số thực dấu phẩy động).

**Lãi gộp "chưa đủ"**: nếu có dòng bán thiếu giá vốn, lãi gộp chỉ tính trên phần có giá vốn và được đánh dấu *chưa đủ* (`LAI_GOP_DU = false`). Không bao giờ coi giá vốn thiếu là 0.

## Cảnh báo

| Mức | Khi | Mã chỉ số |
|---|---|---|
| Nghiêm trọng | Lệch tiền âm vượt sai số (thiếu tiền), lãi gộp cửa hàng âm | LECH_TIEN, LAI_GOP |
| Cần xử lý | Dòng bán có giá vốn > doanh thu (bán dưới giá vốn) | LAI_GOP |
| Cảnh báo | Lệch tiền dương (thừa tiền); tỷ lệ trả / hủy vượt ngưỡng; cửa hàng có dòng thiếu giá vốn | LECH_TIEN, TY_LE_TRA, DON_HUY, LAI_GOP |

Ngưỡng mặc định: trả hàng 5%, hủy 5%, sai số tiền 0 đ. Đổi bằng `--nguong-tra`, `--nguong-huy`, `--sai-so`.

## Kiểm tra nội bộ

`result.json › invariants` kiểm tra: tổng các cửa hàng, tổng các ngày, tổng các mặt hàng đều bằng doanh thu thuần cả chuỗi. Nếu một bất biến là `false` thì báo cáo có lỗi, không được dùng.

## Trình bày

- Thẻ chỉ số cho con số chính. Không vẽ biểu đồ cho một con số.
- Doanh thu theo ngày: cột, một màu. Theo cửa hàng: thanh ngang xếp hạng, một màu.
- Màu trạng thái (xanh lá / vàng / cam / đỏ) chỉ dùng cho cảnh báo, luôn kèm biểu tượng và chữ.
- Biểu đồ có bảng số tương ứng. Rê chuột hoặc dùng phím Tab để xem số từng cột.
- Màu đã kiểm tra độ tương phản và khả năng phân biệt cho người mù màu, cả nền sáng lẫn nền tối.

## Open-Kế toán

Open-Kế toán có `GET /api/v1/reports/dashboard?from&to`. API này trả doanh thu / trả hàng / thuế / tiền vào theo ngày, đọc tại `apps/api/src/phan-he/ke-toan/reports/report.routes.ts:317` (commit af5305ec). Route không ghi quyền AI. Skill chưa gọi API này, chưa kiểm thử tích hợp.

## Không làm
- Không ghi sổ, không sửa dữ liệu POS, không lập báo cáo tài chính.
- Không tách thuế GTGT, không tính phí sàn (dùng #050 ecommerce-profit-analyzer).
- Không kết luận nguyên nhân lệch tiền.
