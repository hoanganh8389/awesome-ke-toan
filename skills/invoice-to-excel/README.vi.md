# Lô hóa đơn ra Excel — `invoice-to-excel` (#004)

**Trạng thái:** L2 Tested (đường script) · v0.1.0 · rủi ro R1 (chỉ đọc) · chưa có chuyên gia duyệt (`review_pending`)

## Làm được việc gì?
Đưa vào cả lô hóa đơn của một tháng (thư mục, nhiều file `.xml`, hoặc file `.zip`) và MST công ty bạn, nhận lại **một file Excel**:
- bảng kê mọi hóa đơn, chia **mua vào / bán ra**, mỗi hóa đơn một trạng thái (sạch, lỗi, trùng, điều chỉnh, ngoài công ty);
- tổng tiền chịu thuế và tiền thuế **theo thuế suất** (10%, 8%, 5%, KCT…), theo tháng, theo nhà cung cấp / khách hàng;
- danh sách lỗi cần xử lý;
- (tùy chọn) một sheet có đúng tiêu đề cột theo **mẫu nhập của phần mềm bạn dùng**.

**Ai dùng:** kế toán viên, kế toán dịch vụ làm nhiều khách, chủ cửa hàng tự làm sổ.
**Mất bao lâu:** lô mẫu 10 hóa đơn dưới 1 giây; lô thử 2.000 hóa đơn trong một ZIP khoảng 1,5 giây (đo trên máy phát triển). Thời gian tiết kiệm so với làm tay **chưa đo**.

## Chuẩn bị gì?
- File hóa đơn `.xml` hoặc `.zip` của kỳ cần làm.
- MST công ty bạn (10 số).
- Dữ liệu mẫu để thử: [examples/input](examples/input) — một ZIP tháng 11 và một hóa đơn tháng 12, MST dạng `00000000xx`, **không phải dữ liệu thật**. MST công ty mẫu: `0000000099`.

## Dùng ngay
| Cách | Bạn cần | Làm thế nào |
|---|---|---|
| Chat bất kỳ (M0) | ChatGPT / Claude / Gemini có đính kèm file | Dán [PROMPT.md](PROMPT.md), điền MST, đính kèm hóa đơn |
| Skill trên Claude (M1) | Gói `invoice-to-excel-0.1.0.zip`, Claude có Skills + code execution | Tải gói từ trang Releases → tải skill lên Claude; hỏi "lập bảng kê hóa đơn tháng này, MST công ty là …" |
| Máy tính (M1) | Node.js ≥ 22 | `node scripts/invoice-to-excel.mjs examples/input --mst 0000000099 --out ket-qua` |

Thêm sheet theo mẫu nhập của phần mềm bạn: `--mau examples/mau-cot-vi-du.json` — sửa tiêu đề cột theo [references/template.md](references/template.md). File ví dụ **không** phải mẫu của phần mềm nào.

## Kết quả nhận được
**`bang-ke-hoa-don.xlsx`** — mở bằng Excel: *Tong hop*, *Theo thue suat*, *Theo thang*, *Theo doi tac*, *Bang ke*, *Dong hang*, *Loi*. MST giữ số 0 đầu, ngày là ô ngày `dd/mm/yyyy` (lọc, sắp xếp được), tiền là số có dấu phân cách. Đã mở thử bằng Microsoft Excel trên Windows.

Với dữ liệu mẫu: 9 hóa đơn → 5 sạch, 1 lỗi (file hỏng), 1 trùng, 1 điều chỉnh, 1 của công ty khác. Tổng thanh toán sạch: mua vào **4.040.000 đ**, bán ra **1.620.000 đ**.

**Tự kiểm tra:** xử lý hết dòng mức *Lỗi* trong sheet *Loi*; so tổng sheet *Theo thue suat* với sổ chi tiết thuế; chọn ngẫu nhiên 2–3 hóa đơn so với bản thể hiện.

## Hạn chế
Không xác thực chữ ký số, không tra cứu cổng thuế; ZIP có mật khẩu hoặc ZIP64 phải giải nén trước; không chia tiền thuế cho từng dòng hàng; không phải tờ khai thuế. Danh sách đầy đủ: [manifest.json](manifest.json).

## Bước tiếp theo
Đối chiếu bảng kê với sổ mua hàng và cổng thuế (#003, #072), hoặc nhập vào phần mềm kế toán dưới dạng **chứng từ chưa ghi sổ** để người có thẩm quyền duyệt.

## Nguồn, kiểm thử, góp ý
- Bằng chứng kiểm thử: [`evidence/invoice-to-excel/`](../../evidence/invoice-to-excel/) · ca kiểm thử: [tests/golden.mjs](tests/golden.mjs)
- Báo lỗi / đề xuất: mở issue trên repo awesome-ke-toan.
