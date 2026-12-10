# Cách lập bảng trạng thái khóa sổ — month-end-close

Skill **không khóa sổ** và không ghi bút toán kết chuyển. Nó lập một danh mục khóa sổ. Mỗi mục có trạng thái, căn cứ và phát hiện. Cuối danh mục là kết luận cho người có thẩm quyền.

## Nguồn dữ liệu

| Nguồn | Bắt buộc | Dùng cho |
|---|---|---|
| Bảng cân đối số phát sinh của kỳ (CSV, một dòng tiêu đề) | có | K01–K07, và đối chiếu số dư với kết quả của các skill khác |
| Bảng cân đối kỳ trước (chỉ cần cột dư cuối kỳ) | nên có | K03 |
| `result.json` của các skill khác | nên có | K08–K12 |
| File xác nhận (Mã mục, Trạng thái, Người xác nhận, Ngày, Ghi chú) | nên có | M01–M06, "không áp dụng" cho K08–K12 |

`result.json` của các skill khác được dùng như sau:

| Skill | Mục |
|---|---|
| bank-reconciliation | K08 |
| inventory-reconciliation | K09 |
| cost-of-goods-check | K10 |
| receivable-aging | K11 |
| duplicate-invoice-check | K12 |

Skill đọc kết quả có sẵn, không tính lại.

## Danh mục

| Mã | Việc | Chưa đạt khi |
|---|---|---|
| K01 | Bảng cân đối cân | tổng Nợ ≠ tổng Có ở đầu kỳ, phát sinh hoặc cuối kỳ |
| K02 | Số dư cộng dồn đúng | đầu kỳ + PS Nợ − PS Có ≠ cuối kỳ (Nợ − Có) ở một tài khoản |
| K03 | Đầu kỳ = cuối kỳ trước | lệch ở tài khoản tổng hợp (3 chữ số, cộng từ tài khoản chi tiết nhất), hoặc ở tài khoản chi tiết có ở cả hai kỳ |
| K04 | Tiền không âm | 111, 112 dư Có |
| K05 | Dư đúng bên | 151–157, 211, 213, 133 dư Có; 214 dư Nợ |
| K06 | Đã kết chuyển | tài khoản loại 5–9 còn số dư cuối kỳ |
| K07 | Thuế GTGT | cả 133 và 3331 còn số dư (**cần xem**: có thể chưa khấu trừ) |
| K08 | Ngân hàng | còn chênh lệch chưa giải thích. **Cần xem** khi: tổng số dư sổ ≠ TK 112, kỳ đối chiếu khác kỳ, hoặc chưa có số dư |
| K09 | Kho | sổ kho ≠ sổ cái, hoặc có tồn âm. **Cần xem** khi: còn chênh lệch kiểm kê chưa xử lý, hoặc số dư sổ cái dùng khi đối chiếu ≠ bảng cân đối |
| K10 | Giá vốn | có phiếu xuất lệch, hoặc mã không tính lại được. **Cần xem** khi: có giá trị treo |
| K11 | Phải thu | tuổi nợ lệch số dư 131, hoặc báo cáo chưa đầy đủ. **Cần xem** khi: số dư 131 trong báo cáo ≠ bảng cân đối, hoặc ngày tính ≠ cuối kỳ |
| K12 | Hóa đơn mua vào | có lỗi trùng, thiếu, lệch, hủy mà vẫn ghi sổ. **Cần xem** khi: có trường hợp nghi trùng |
| M01–M06 | Việc thủ công | cần người xác nhận, ghi tên người |

- Chỉ dùng **tài khoản chi tiết nhất** khi cộng tổng và áp quy tắc. Tài khoản chi tiết nhất là tài khoản không có tài khoản con trong bảng.
- Quy tắc K04–K06 là nguyên tắc chung của hệ thống tài khoản (TT 200, TT 133, TT 99). Đơn vị có tài khoản đặc thù cần chuyên gia xem.

## Trạng thái và kết luận

| Trạng thái | Nghĩa |
|---|---|
| Đạt / Đã xác nhận / Không áp dụng | xong |
| **Chưa đạt** | vướng mắc, phải xử lý trước khi khóa sổ |
| Cần xem | có dấu hiệu, người phải xem và quyết định |
| Chưa có dữ liệu / Cần người xác nhận | thiếu căn cứ — **không coi là đạt** |

Kết luận, theo thứ tự ưu tiên:
1. *Chưa thể khóa sổ*: có mục chưa đạt.
2. *Chưa đủ thông tin*: còn mục chưa có dữ liệu hoặc chưa xác nhận.
3. *Có thể khóa sổ sau khi xem*: chỉ còn mục cần xem.
4. *Đủ điều kiện theo danh mục này*.

## Xác nhận

- Trạng thái nhận: "đã xong" hoặc "không áp dụng".
- Thiếu tên người xác nhận thì mục chỉ được "cần xem".
- Mục kiểm tra tự động (K01–K07) **không xác nhận tay được**.
- K08–K12 chỉ ghi được "không áp dụng" khi chưa có kết quả đối chiếu (ví dụ cửa hàng không có kho), và phải kèm người xác nhận.

## Open-Kế toán

Đã đọc trong mã nguồn (`packages/kernel/src/modules/closing/closing.routes.ts`, commit af5305ec):
- `POST /api/v1/closing/preview` cho AI đọc (`ai: 'read'`). Có thể dùng để xem trước kết chuyển.
- `POST /api/v1/closing/run` và `/api/v1/periods/locks` cấm AI gọi (`ai: 'deny'`). Skill **không bao giờ** gọi hai API này.

Chưa kiểm thử tích hợp.
