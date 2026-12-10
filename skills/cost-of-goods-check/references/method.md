# Cách kiểm tra — cost-of-goods-check

Tính lại giá xuất kho của từng phiếu xuất theo **phương pháp đơn vị đã chọn**, so với số đã ghi trên sổ chi tiết vật tư hàng hóa, và liệt kê ngoại lệ.

- Skill **không chọn, không đổi** phương pháp. Phương pháp do đơn vị đăng ký trong chính sách kế toán và áp dụng nhất quán.
- Skill không sửa sổ, không đề xuất bút toán.

## Phương pháp hỗ trợ

| `--phuong-phap` | Cách tính lại |
|---|---|
| `binh-quan-cuoi-ky` | Đơn giá kỳ = (giá trị tồn đầu + giá trị nhập trong kỳ) ÷ (SL tồn đầu + SL nhập). Mỗi phiếu xuất = SL × đơn giá, làm tròn tới đồng. Nếu cuối kỳ hết hàng, phiếu xuất cuối lấy phần còn lại để tồn cuối bằng 0. |
| `binh-quan-tuc-thoi` | Sau mỗi lần nhập tính lại đơn giá = giá trị tồn ÷ SL tồn. Phiếu xuất = SL × đơn giá hiện tại; phiếu xuất làm hết tồn lấy toàn bộ giá trị còn lại. |
| `fifo` | Xuất từ lô cũ nhất (tồn đầu là lô đầu tiên). Lấy hết một lô thì lấy toàn bộ giá trị còn lại của lô. |

- **Không hỗ trợ đích danh.** Sổ chi tiết không cho biết lô nào được xuất.
- Bình quân tức thời và FIFO **không tính lại được** khi có phiếu xuất vượt tồn tại thời điểm đó (`NOT_RECOMPUTABLE`). Phải xử lý tồn âm trước.
- Bình quân cuối kỳ vẫn tính được khi có tồn âm, nhưng vẫn báo lỗi `NEGATIVE_AT_TIME`.

## Thứ tự chứng từ

- Sắp theo ngày chứng từ. Trong cùng một ngày, giữ đúng thứ tự dòng trong file.
- Một phiếu xuất đứng trước phiếu nhập cùng ngày được coi là xuất khi chưa có hàng.
- Thứ tự trong ngày ảnh hưởng tới bình quân tức thời và FIFO. Phần mềm của đơn vị có thể sắp khác.

## Ngưỡng làm tròn

Phần mềm thường làm tròn đơn giá tới đồng rồi nhân số lượng. Vì vậy chênh lệch **≤ ½ đồng × số lượng (tối thiểu 1 đồng)** coi là làm tròn, không báo lệch.

## Cột nhận được {#cot}

| Trường | Tên cột |
|---|---|
| Mã hàng (bắt buộc) | Mã hàng, Mã vật tư, Mã hàng hóa, Mã SP, SKU |
| Ngày (bắt buộc) | Ngày CT, Ngày chứng từ, Ngày hạch toán, Ngày |
| SL nhập, Tiền nhập (bắt buộc) | SL nhập / Số lượng nhập; Tiền nhập / Giá trị nhập / Thành tiền nhập |
| SL xuất, Tiền xuất (bắt buộc) | SL xuất / Số lượng xuất; Tiền xuất / Giá trị xuất / Thành tiền xuất |
| Khác | Tên hàng, ĐVT, Kho, Số CT, Diễn giải |
| Tồn đầu | dòng có Diễn giải "Tồn đầu kỳ" / "Số dư đầu" (số ở cột nhập), hoặc cột SL tồn đầu / Giá trị tồn đầu |

- Dòng "Cộng" / "Tổng cộng" và dòng không có mã hàng bị bỏ qua.
- Có cột *Kho* thì tính riêng từng mã × kho.

## Ngoại lệ

| Mã | Mức | Ý nghĩa |
|---|---|---|
| `ISSUE_COST_MISMATCH` | lỗi | giá xuất ghi sổ khác giá tính lại quá ngưỡng làm tròn |
| `ISSUE_PRICE_OUT_OF_RANGE` | lỗi | đơn giá xuất nằm ngoài khoảng đơn giá tồn đầu / nhập. Không phương pháp bình quân hay FIFO nào cho ra giá đó |
| `NEGATIVE_AT_TIME` | lỗi | tồn âm sau một chứng từ (xuất trước nhập, sai ngày chứng từ) |
| `NOT_RECOMPUTABLE` | lỗi | không tính lại được theo phương pháp đã khai |
| `BAD_DATE` / `BAD_NUMBER` | lỗi | dòng bị loại; mã đó ghi chưa đầy đủ |
| `RESIDUAL_VALUE` | cảnh báo | tồn cuối số lượng 0 nhưng còn giá trị (giá trị treo, thường do làm tròn) |
| `VALUE_SIGN_MISMATCH` | cảnh báo | tồn cuối dương nhưng giá trị ≤ 0 |
| `PRICE_JUMP` | cảnh báo | đơn giá nhập lệch lần trước quá `--nguong-gia` % (mặc định 30) — gõ nhầm, sai ĐVT |
| `ZERO_COST_ISSUE` | cảnh báo | phiếu xuất giá trị 0 — chưa chạy tính giá xuất? |
| `INBOUND_NO_VALUE` | cảnh báo | nhập không có giá trị — hàng tặng hay thiếu giá; kéo đơn giá xuống |
| `NEGATIVE_QUANTITY_LINE` | cảnh báo | số lượng âm trên dòng nhập / xuất |

## Không làm

- Không chạy lại tính giá trên sổ.
- Không lập bút toán điều chỉnh giá vốn.
- Không kết luận phương pháp nào "đúng luật" cho đơn vị.
- Không xử lý hàng bán bị trả lại hay xuất trả nhà cung cấp theo giá riêng: các dòng này được tính như nhập / xuất thường (giả định).
