# Cách đọc — excel-to-erp

Skill đọc giá trị Excel **đã lưu** trong file (không tính lại công thức, không chạy macro), dựng mô hình bảng, tìm lỗi chặn việc chuyển dữ liệu và lập **dự thảo** `routing-plan.json` cho excel-to-anything. Skill không chứa phương pháp giá vốn, thuế suất hay hệ thống tài khoản; các điểm đó thành câu hỏi cho người dùng.

## Cột nhận được {#cot}

**Đầu vào:** một file `.xlsx`, hoặc một thư mục chứa các file `.csv` (mỗi file một bảng, tên bảng = tên file). File `.xls`, `.xlsb`, `.xlsm` bị từ chối kèm hướng dẫn lưu lại dạng `.xlsx`.

**Tìm bảng trong sheet:** dòng tiêu đề là dòng đầu tiên có từ 2 ô chữ trở lên (không phải công thức) và ngay dưới có dữ liệu. Các dòng phía trên (tiêu đề tài liệu, ô gộp) thành chú thích. Bảng dừng ở 2 dòng trống liên tiếp; phần sau đó là vùng khác (`MULTI_REGION`). Dòng có ô đầu bắt đầu bằng "Tổng cộng", "Tổng", "Cộng", "Total" là dòng cộng, không phải dữ liệu.

**Kiểu cột** (đoán theo tên cột trước, rồi theo giá trị; cần **quá nửa** số ô có giá trị):

| Kiểu | Khi |
|---|---|
| mã | tên cột bắt đầu "Mã …", hoặc "Số HĐ / Số hóa đơn / Số phiếu / Số chứng từ / Số CT / Số đơn" |
| mã vạch, MST, điện thoại, email | tên cột chứa "mã vạch / barcode", "MST / mã số thuế", "điện thoại / SĐT", "email" |
| ngày | ô kiểu ngày (theo định dạng ô), hoặc chữ dạng dd/mm/yyyy |
| tiền | ô số, tên cột chứa "giá / tiền / doanh thu / chi phí / công nợ / dư nợ / thuế" |
| số lượng | ô số, tên cột chứa "số lượng / SL / tồn / nhập / xuất" |
| chữ | còn lại |

**Loại bảng** (theo tên sheet, rồi tên cột): Tồn kho, Bán hàng, Mua / nhập hàng, Thu chi, Công nợ, Danh mục hàng hóa, Khách hàng, Nhà cung cấp, Nhân viên, Tham số. Bốn loại sau cùng trừ Tham số là **danh mục**.

## Khóa, liên kết, công thức

- **Cột định danh** = cột "mã" đầu tiên. Đủ và không trùng → khóa. Danh mục có mã trùng / trống → `DUP_KEY` (lỗi). Bảng chứng từ có số chứng từ lặp → `DOC_LINES` (một chứng từ nhiều dòng).
- **Liên kết** tìm theo **giá trị**, không theo tên cột: cột mã / chữ của một bảng trỏ tới danh mục khi từ nửa số giá trị khác nhau trở lên có trong cột định danh của danh mục. Giá trị không có → `REF_ORPHAN` (lỗi). Giá trị chia cho hai danh mục (vd Đối tượng là mã khách và mã nhà cung cấp) → `POLY_REF`.
- **Cột công thức**: từ nửa số ô là công thức. Công thức viết lại theo tên cột: `E2*F2` → `[Số lượng]*[Đơn giá]`, `'Bán hàng'!E:E` → `Bán hàng[Số lượng]`. Ô gõ tay trong cột công thức → `FORMULA_OVERWRITTEN`. Bảng mà từ nửa số cột (trừ cột định danh) tính từ sheet khác → **bảng tính ra** (`DERIVED_TABLE`): trong ứng dụng là báo cáo.
- **Tổng để đối chiếu khi chuyển dữ liệu**: cột tiền tên "thành tiền / số tiền / tổng tiền / doanh thu / tiền / phải thu / phải trả" (không tính đơn giá, giá bán, giá nhập), cộng bằng số thập phân chính xác. Dòng cộng trong bảng được so với tổng này (sai số dấu phẩy động của Excel làm tròn ở 6 chữ số).

## Vấn đề báo ra

| Mã | Mức | Khi |
|---|---|---|
| DUP_KEY | lỗi | danh mục có mã trùng hoặc trống |
| REF_ORPHAN | lỗi | mã không có trong danh mục được trỏ tới |
| NUMBER_AS_TEXT, DATE_AS_TEXT | cảnh báo | ô số / ngày lưu dạng chữ (chỉ với .xlsx; CSV vốn là chữ) |
| MST_FORMAT | cảnh báo | MST không đủ 10 hoặc 13 chữ số (dạng 10-3); không kiểm mã kiểm tra |
| POLY_REF | cảnh báo | một cột trỏ tới hai danh mục |
| SUBTOTAL_ROW | cảnh báo | dòng cộng nằm trong bảng; ghi khớp / LỆCH với tổng |
| FORMULA_OVERWRITTEN | cảnh báo | ô gõ tay trong cột công thức |
| MULTI_REGION, HIDDEN_SHEET | cảnh báo | sheet có nhiều vùng; sheet ẩn |
| UNSUPPORTED | cảnh báo / thông tin | macro, liên kết file ngoài, Power Query (cảnh báo); PivotTable (thông tin) — không chạy, không mở |
| DOC_LINES, DERIVED_TABLE, NOT_TABLE | thông tin | chứng từ nhiều dòng; bảng tính ra; sheet không có bảng |

`ready_for_e2a` = không còn lỗi.

## Dự thảo chia ứng dụng

`routing-plan.json` theo `excel_to_anything_routing_plan@1` (excel-to-anything `contracts/routing-plan.schema.json` @53faae58):

| Ứng dụng | Kit | Sở hữu bảng loại |
|---|---|---|
| Bán hàng | opensilk-erp-kit | Bán hàng, Danh mục hàng hóa, Khách hàng |
| Kho và mua hàng | opensilk-erp-kit | Mua / nhập hàng, Tồn kho, Nhà cung cấp |
| Kế toán | opensilk-accounting-kit | Thu chi, Công nợ |

Nhân viên, Tham số, bảng chưa rõ loại: **chưa xếp**, thành câu hỏi. Khi một bảng đọc bảng của ứng dụng khác (liên kết, hoặc công thức sang sheet khác), ứng dụng chủ **phát** một sự kiện và ứng dụng kia **nhận**:

| Bảng chủ | Sự kiện (tên dự thảo) |
|---|---|
| Danh mục hàng hóa | `catalog.item.changed` |
| Khách hàng / Nhà cung cấp | `partner.customer.changed` / `partner.supplier.changed` |
| Bán hàng / Mua hàng | `sales.invoice.issued` / `purchase.receipt.posted` |
| Tồn kho / Thu chi / Công nợ | `inventory.stock.changed` / `cash.voucher.posted` / `receivable.balance.changed` |

Tên sự kiện là tên dự thảo cho kế hoạch, không phải API có sẵn. Ca EE-06 kiểm tra kế hoạch theo schema (khóa, kit, mẫu tên sự kiện, mỗi bảng một chủ, chỉ nhận sự kiện có người phát).

**Đã thử với excel-to-anything thật** (mã nguồn @53faae58, `node cli.ts draft <thư mục chạy> --routing routing-plan.json`, 2026-12-10): file mẫu → 3 tài liệu nghiệp vụ `apps/ban-hang`, `apps/kho-va-mua-hang`, `apps/ke-toan`; tên 8 bảng của skill trùng `business-context.json`; chỉ một cảnh báo `E2A-ROUTE-UNROUTED: Cài đặt`, đúng bảng skill đã báo chưa xếp. Lưu ý: tên bảng của excel-to-anything bằng tên sheet khi sheet có một bảng; sheet nhiều bảng thì phải đọc `business-context.json` và sửa tên trong kế hoạch.

## Không làm
- Không sửa, lưu đè, tính lại file; không chạy macro, không mở liên kết ngoài, không làm mới truy vấn.
- Không dựng ứng dụng, không chuyển dữ liệu, không gọi API nào; không tự chạy excel-to-anything.
- Không chọn phương pháp giá vốn, thuế suất, hệ thống tài khoản; không suy bút toán.
