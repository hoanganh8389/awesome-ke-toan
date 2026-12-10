# Cách truy vết — document-trace

Skill dựng **đồ thị chứng từ** từ các danh sách người dùng đưa. Mỗi chứng từ là một nút; mỗi tham chiếu là một cạnh `{from: chứng từ trước, to: chứng từ sau, role}`. Dạng này giống bảng `document_links` và kết quả `core.trace.lookup` của open-silk (`packages/platform/src/core/trace-lookup.ts`), nên kết quả file và kết quả từ phần mềm đọc được như nhau.

Skill chỉ đọc file. Mức lỗi / cảnh báo / thông tin là thứ tự ưu tiên xem, không phải kết luận vi phạm.

## Cột nhận được {#cot}

Mỗi file một loại chứng từ (khai bằng tham số dòng lệnh, ví dụ `--hd-mua hoa-don-mua.csv`; lặp tham số được nếu một loại có nhiều file).

| Ý nghĩa | Tên cột | Bắt buộc |
|---|---|---|
| Số chứng từ | Số chứng từ, Số CT, Chứng từ, Số hóa đơn, Số | có |
| Số tiền (tổng) | Số tiền, Tổng tiền, Tổng thanh toán, Thành tiền, Giá trị | có Số tiền hoặc Tiền hàng |
| Tiền hàng (chưa thuế) | Tiền hàng, Tiền chưa thuế, Giá trị chưa thuế | hóa đơn mua vào: nên có (so với phiếu nhập) |
| Tham chiếu | Tham chiếu, Chứng từ gốc, Theo chứng từ, Số tham chiếu, Ref | nên có — không có thì không nối được |
| Ngày | Ngày, Ngày chứng từ, Ngày hạch toán, Ngày lập, Ngày hóa đơn | nên có |
| MST, Đối tượng | MST, Mã số thuế; Đối tượng, Khách hàng, Nhà cung cấp, Người bán, Người mua | nên có |

- Số chứng từ so khớp sau khi bỏ khoảng trắng, không phân biệt hoa thường. Hóa đơn nên ghi dạng `ký hiệu/số` (ví dụ `1C26TAA/101`) để không trùng số giữa các người bán.
- Nhiều tham chiếu cách nhau bằng `;`, `,` hoặc `|`.
- Số tiền đọc kiểu Việt Nam (`1.650.000`, `0,5`) và tính bằng số thập phân chính xác, không dùng số thực.

## Nối tham chiếu

| Loại | Chuỗi | Bước | Vai trò cạnh tới nó |
|---|---|---|---|
| Đơn mua (`--don-mua`) | mua | 1 | — |
| Phiếu nhập kho (`--phieu-nhap`) | mua | 2 | nhap-kho |
| Hóa đơn mua vào (`--hd-mua`) | mua | 3 | hoa-don |
| Chi tiền / UNC (`--chi`) | mua | 4 | thanh-toan |
| Đơn bán (`--don-ban`) | bán | 1 | — |
| Phiếu xuất kho (`--phieu-xuat`) | bán | 2 | xuat-kho |
| Hóa đơn bán ra (`--hd-ban`) | bán | 3 | hoa-don |
| Thu tiền (`--thu`) | bán | 4 | thu-tien |

- Tham chiếu chỉ được trỏ tới chứng từ **ở bước trước, cùng chuỗi** (được nhảy bước: chi tiền có thể tham chiếu thẳng đơn mua). Vì vậy đồ thị không có vòng.
- Số khớp chứng từ ở hai bước trước khác nhau: nối với bước gần nhất, ghi *thông tin* `AMBIGUOUS_REF`.
- Số có trong file nhưng ở bước sau hoặc chuỗi khác: không nối, *cảnh báo* `REF_WRONG_TYPE`.
- Số không có trong file nào: tạo nút **ngoài** (`visibility: external`), *cảnh báo* `REF_NOT_FOUND`.
- Trùng số trong cùng loại: dòng giống hệt → *cảnh báo* `DUP_DOC`, đếm một lần; khác nội dung → *lỗi* `DUP_DOC`, chỉ dùng dòng đầu.

**Nhóm** = tập chứng từ nối với nhau qua cạnh (thành phần liên thông). Mã nhóm `M01…` (mua), `B01…` (bán), xếp theo chuỗi rồi ngày chứng từ đầu.

## Liên kết thiếu

"Có chứng từ sau / trước" tính theo mọi bước (đi qua nhiều cạnh), không chỉ cạnh trực tiếp. Quy tắc chỉ chạy khi đã nạp cả loại chứng từ được xét và loại nó cần.

| Mã | Mức | Chứng từ | Báo khi | Cần thêm |
|---|---|---|---|---|
| P1 | cảnh báo | phiếu nhập | không có hóa đơn mua vào phía sau | hóa đơn mua vào |
| P2 | thông tin | hóa đơn mua vào | không có phiếu nhập phía trước (hóa đơn dịch vụ là bình thường) | phiếu nhập |
| P3 | thông tin | hóa đơn mua vào | không có chi tiền phía sau (còn phải trả) | chi tiền |
| P4 | lỗi | chi tiền | không có chứng từ nào phía trước trong file | — |
| P4b | cảnh báo | chi tiền | phía trước chỉ có đơn mua / phiếu nhập, chưa có hóa đơn (trả trước) | — |
| P5 | thông tin | đơn mua | không có phiếu nhập phía sau | phiếu nhập |
| S1 | cảnh báo | đơn bán | không có hóa đơn bán ra phía sau | hóa đơn bán ra |
| S2 | cảnh báo | phiếu xuất | không có đơn bán phía trước và không có hóa đơn phía sau | hóa đơn bán ra |
| S3 | thông tin | hóa đơn bán ra | không có thu tiền phía sau (còn phải thu) | thu tiền |
| S4 | cảnh báo | thu tiền | không có hóa đơn bán ra / đơn bán phía trước | — |

Phiếu nhập không có đơn mua không bị báo: bán lẻ thường nhập hàng không qua đơn.

## Số tiền dọc chuỗi

Theo từng nhóm, cộng số tiền mọi chứng từ cùng loại (nên một đơn giao nhiều lần, một hóa đơn gộp nhiều đơn vẫn so được). Chỉ so khi cả hai vế có mặt và mọi chứng từ của vế đó có số tiền. Chênh lệch không vượt `--sai-so` (mặc định 0 đ) không báo.

| Mã | So | Vế trái lớn hơn | Vế trái nhỏ hơn |
|---|---|---|---|
| NHAP_VS_DON | Σ phiếu nhập vs Σ đơn mua | cảnh báo: nhập vượt đơn | thông tin: đơn chưa nhận đủ |
| HOADON_VS_NHAP | Σ Tiền hàng hóa đơn mua vào vs Σ phiếu nhập | cảnh báo | cảnh báo |
| CHI_VS_HOADON | Σ chi vs Σ tổng thanh toán hóa đơn | lỗi: trả vượt hóa đơn | thông tin: còn phải trả |
| CHI_VS_DON | Σ chi vs Σ đơn mua (nhóm chưa có hóa đơn) | lỗi: trả trước vượt đơn | thông tin: trả trước một phần |
| HOADON_VS_DON | Σ hóa đơn bán ra vs Σ đơn bán | cảnh báo | cảnh báo |
| THU_VS_HOADON | Σ thu vs Σ hóa đơn bán ra | cảnh báo: thu vượt | thông tin: còn phải thu |
| THU_VS_DON | Σ thu vs Σ đơn bán (nhóm chưa có hóa đơn) | cảnh báo | thông tin |

Phiếu xuất kho mang giá vốn, không so với giá bán. Phiếu nhập so bằng cột Số tiền (giá trị nhập kho) với Tiền hàng của hóa đơn.

## Kiểm tra khác

- `PARTY_MISMATCH` (lỗi): trong một nhóm có từ hai MST khác nhau; nhóm không có MST nào thì so tên đối tượng (bỏ dấu, không phân biệt hoa thường).
- `DATE_ORDER` (thông tin): chứng từ sau có ngày sớm hơn chứng từ trước nó trên cùng một cạnh.
- Dòng lỗi (`Loi`): thiếu số chứng từ, số tiền không đọc được, ngày không đọc được.

## Tra một chứng từ (`--tra`)

Duyệt theo chiều rộng cả hai hướng từ chứng từ được tra, như `core.trace.lookup`: độ sâu mặc định 5 (tối đa 10, `--do-sau`), số nút mặc định 100 (tối đa 500, `--toi-da`). Vượt giới hạn thì kết quả có cờ **bị cắt**. Tra theo số chứng từ (mọi loại có số đó) hoặc khóa `loai:so` (ví dụ `hd-mua:1C26TAA/101`).

## Bất biến (kiểm trong `result.json › invariants`)
- Mỗi chứng từ thuộc đúng một nhóm; tổng số chứng từ các nhóm = số chứng từ.
- Mọi cạnh trỏ từ bước trước tới bước sau trong cùng chuỗi.

## Không làm
- Không nối, sửa, hạch toán chứng từ trong phần mềm. Không tự ghép chứng từ theo số tiền hay ngày khi thiếu tham chiếu.
- Không kết luận vi phạm, không nêu điều luật, thuế suất, hạn hay ngưỡng.
