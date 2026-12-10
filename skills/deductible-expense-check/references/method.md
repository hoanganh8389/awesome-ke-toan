# Cách kiểm — deductible-expense-check

Skill kiểm **hồ sơ** của từng dòng chi phí theo **điều kiện người dùng khai**. Nó không chứa điều kiện, ngưỡng, mức tối đa hay căn cứ pháp lý nào: Country Pack Việt Nam chưa có quy tắc đã thẩm định (xem `country-packs/vietnam/README.md`). Ca DE-10 kiểm tra mã và tài liệu skill không chứa điều luật, phần trăm hay ngưỡng; ca DE-06 kiểm tra rằng với mẫu trống, mọi dòng đều "chưa xét được".

## Cột nhận được {#cot}

**File chi phí** (một dòng = một khoản chi hoặc một dòng của khoản chi):

| Ý nghĩa | Tên cột | Bắt buộc |
|---|---|---|
| Nhóm chi phí | Nhóm chi phí, Nhóm, Khoản mục | có |
| Tiền chưa thuế | Tiền chưa thuế, Số tiền, Tiền hàng, Giá trị | có |
| Ngày | Ngày, Ngày hạch toán, Ngày chứng từ | nên có (lọc kỳ) |
| Thuế GTGT | Thuế GTGT, Tiền thuế | nên có (ngưỡng tính trên tổng thanh toán) |
| Hóa đơn | Ký hiệu hóa đơn; Số hóa đơn; MST người bán | khi nhóm cần hóa đơn |
| Thanh toán | Hình thức thanh toán, HTTT; Chứng từ thanh toán, Số UNC | khi nhóm có ngưỡng |
| Hợp đồng | Số hợp đồng, Hợp đồng | khi nhóm cần hợp đồng |
| Số chứng từ, Diễn giải | Số chứng từ, Số CT; Diễn giải, Nội dung | nên có |

**`dieu-kien.csv`**: Nhóm chi phí, Cần hóa đơn (Có / Không), Cần hợp đồng (Có / Không), Thanh toán không dùng tiền mặt từ (số tiền), Ngưỡng tính trên (`tổng thanh toán` / `chưa thuế`), Mức tối đa trong kỳ (chưa thuế), Không được trừ (Có / Không), **Nguồn**, **Người xác nhận**, Ngày xác nhận. Nhóm so khớp không phân biệt dấu, hoa thường.

## Quy tắc nào được áp dụng

Một dòng quy tắc **không được áp dụng** (dòng chi phí của nhóm thành "chưa xét được") khi:

| Mã | Khi |
|---|---|
| RULE_UNCONFIRMED (cảnh báo) | thiếu Nguồn hoặc Người xác nhận |
| RULE_BAD (lỗi) | Có / Không ghi giá trị lạ; số tiền không đọc được; có ngưỡng mà Ngưỡng tính trên trống hoặc lạ (skill không tự chọn) |
| RULE_DUP (lỗi) | một nhóm khai hai lần (cả hai dòng đều không áp dụng) |

## Kiểm từng dòng

Thứ tự:
1. Dòng chưa ghi nhóm, nhóm chưa có quy tắc, hoặc quy tắc không áp dụng → **chưa xét được** (D0).
2. Nhóm khai *Không được trừ* → **nhóm bạn khai là không được trừ**, ghi kèm nguồn người dùng.
3. Còn lại, kiểm các điều kiện quy tắc yêu cầu. Thiếu một điều kiện → **thiếu hồ sơ**; không thiếu → **đủ hồ sơ theo điều kiện đã khai**.

| Mã | Điều kiện | Cách kiểm |
|---|---|---|
| D1 | Có hóa đơn | cột Số hóa đơn có giá trị |
| D2 | Có hợp đồng | cột Số hợp đồng có giá trị |
| D3 | Thanh toán không dùng tiền mặt từ ngưỡng | số tiền so ngưỡng = tổng của **cả hóa đơn** (các dòng cùng MST người bán + ký hiệu + số hóa đơn trong kỳ), theo *tổng thanh toán* (chưa thuế + thuế GTGT) hoặc *chưa thuế* như người dùng khai; dòng không có hóa đơn thì lấy chính dòng đó. Từ ngưỡng trở lên: thiếu khi hình thức là tiền mặt ("Tiền mặt", "TM", "cash"; "TM/CK" không tính là tiền mặt), chưa ghi hình thức, hoặc không có chứng từ thanh toán |
| D4 | Mức tối đa trong kỳ | theo nhóm: Σ tiền chưa thuế các dòng trong kỳ > mức tối đa → ghi phần vượt ở cấp nhóm (không đổi tình trạng từng dòng) |

Mọi phép cộng dùng số thập phân chính xác. Bất biến: tổng tiền 4 tình trạng = tổng tiền chi phí trong kỳ.

## Kỳ

`--ky yyyy` (01/01–31/12), `--ky mm/yyyy`, `--ky Qn/yyyy`, hoặc `--tu dd/mm/yyyy --den dd/mm/yyyy` (năm tài chính không theo năm dương lịch). Dòng ngoài kỳ hoặc không có ngày đọc được (khi có lọc kỳ) không được xét, chỉ đếm.

## Lời lẽ

Kết quả chỉ dùng 4 tình trạng ở trên. Lời nhắn của skill không chứa cụm "được trừ" (ca DE-09); chỉ tình trạng do người dùng khai mới ghi "không được trừ", kèm nguồn của họ.

## Không làm
- Không kết luận chi phí được trừ / không được trừ, không tính thuế, không lập tờ khai.
- Không kiểm hóa đơn trên cổng (#077), không xem bản gốc chứng từ.
- Không tự điền điều kiện, ngưỡng, mức tối đa hay nguồn.
