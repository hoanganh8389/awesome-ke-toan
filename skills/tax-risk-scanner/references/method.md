# Cách rà soát — tax-risk-scanner

Skill so **sổ mua vào / chi phí** của kỳ với các dữ liệu người dùng đưa. Nó nêu **dấu hiệu**: một sự việc trong dữ liệu kèm chênh lệch, số tiền, thuế GTGT liên quan và việc cần làm.

Skill không kết luận pháp lý. Nó không chứa thuế suất mặc định, hạn nộp, ngưỡng hay số điều luật nào. Country Pack Việt Nam chưa có quy tắc đã thẩm định, nên mọi ngưỡng có căn cứ pháp lý đều do người dùng nhập. Một ca kiểm thử (TR-12) kiểm tra rằng mã và tài liệu của skill không chứa các nội dung này.

## Cột nhận được {#cot}

**Sổ mua vào / chi phí** (một dòng = một chứng từ hoặc một dòng hàng của chứng từ):

| Ý nghĩa | Tên cột | Bắt buộc |
|---|---|---|
| Ngày hạch toán | Ngày hạch toán, Ngày ghi sổ, Ngày chứng từ | có |
| Tổng thanh toán | Tổng thanh toán, Tổng tiền thanh toán, Tổng cộng, Tổng tiền (không có → Tiền hàng + Thuế GTGT) | có |
| Số chứng từ, Diễn giải, TK | Số chứng từ / Số CT; Diễn giải / Nội dung; TK / Tài khoản | nên có |
| Tiền hàng, Thuế suất, Thuế GTGT | Tiền hàng / Tiền chưa thuế; Thuế suất / % thuế; Thuế GTGT / Tiền thuế | nên có (R08, R10) |
| Hóa đơn | Ký hiệu mẫu số, Ký hiệu hóa đơn, Số hóa đơn, Ngày hóa đơn | nên có |
| Người bán | MST người bán, Tên người bán | nên có |
| Hình thức thanh toán | Hình thức thanh toán, HTTT, Thanh toán | nên có (R07) |

**Danh sách cổng, hóa đơn bán ra**: tên cột như skill #006, hoặc XML / ZIP.

**Trạng thái MST**: MST, Trạng thái, Nguồn, Ngày tra cứu.

**Doanh thu**: Ngày, Doanh thu (nhiều dòng một ngày được cộng).

**Tờ khai**: Chỉ tiêu, Số tiền. Chỉ tiêu nhận được (bỏ số thứ tự đầu dòng nếu có):
- thuế GTGT đầu vào được khấu trừ;
- doanh thu bán ra chịu thuế;
- thuế GTGT đầu ra.

## 12 kiểm tra

| Mã | Dấu hiệu | Cần | Mức | Cách xác định |
|---|---|---|---|---|
| R01 | Không có hóa đơn | sổ | cảnh báo | dòng sổ không có ký hiệu / số hóa đơn |
| R02 | Hóa đơn không có trên cổng | sổ + cổng | lỗi | khóa hóa đơn (MST bán + mẫu số + ký hiệu + số) không có trên danh sách; **chỉ xét hóa đơn có ngày nằm trong khoảng ngày của danh sách** |
| R03 | Hóa đơn trên cổng chưa vào sổ | sổ + cổng | cảnh báo | hóa đơn trên danh sách (không hủy / không bị thay thế, trong kỳ) không có trong sổ |
| R04 | Hạch toán hóa đơn đã hủy / bị thay thế | sổ + cổng | lỗi | hóa đơn có trong sổ, trạng thái trên cổng là hủy hoặc bị thay thế |
| R05 | Số tiền khác cổng | sổ + cổng | lỗi | tổng thanh toán của **một** chứng từ hạch toán hóa đơn ≠ tổng trên cổng (vượt sai số) |
| R06 | Người bán có trạng thái rủi ro | sổ + danh sách trạng thái | lỗi | trạng thái người dùng ghi chứa: ngừng hoạt động, ngừng kinh doanh, bỏ trốn, không hoạt động tại địa chỉ, không tìm thấy, đóng mã số thuế, chấm dứt hiệu lực, tạm ngừng, rủi ro |
| R07 | Tiền mặt từ ngưỡng | sổ + ngưỡng người dùng nhập | cảnh báo | tổng thanh toán của một hóa đơn ≥ ngưỡng, trả bằng tiền mặt ("Tiền mặt", "TM", "cash"; "TM/CK" không tính) |
| R08 | Thuế GTGT không khớp | sổ | cảnh báo | \|thuế − làm tròn(tiền hàng × thuế suất)\| > sai số; thuế suất không phải số (KCT…) thì bỏ qua |
| R09 | Hóa đơn khác tháng hạch toán | sổ | thông tin | tháng ngày hóa đơn ≠ tháng ngày hạch toán |
| R10 | Tờ khai khác sổ | sổ + tờ khai (+ hóa đơn bán ra) | lỗi | thuế GTGT đầu vào khai ≠ Σ thuế GTGT trong sổ của kỳ; (doanh thu + thuế đầu ra khai) ≠ Σ tổng tiền hóa đơn bán ra |
| R11 | Doanh thu chưa có hóa đơn | doanh thu + hóa đơn bán ra | cảnh báo | theo ngày: doanh thu > tổng hóa đơn bán ra (bỏ hóa đơn hủy / bị thay thế). Ngược lại (hóa đơn > doanh thu): thông tin |
| R12 | Một hóa đơn ở nhiều chứng từ | sổ | lỗi | cùng khóa hóa đơn xuất hiện ở ≥ 2 số chứng từ khác nhau. Nhiều dòng cùng chứng từ (tách dòng hàng) không bị báo |

**Sai số** mặc định 10 đ (`--sai-so`). Một hóa đơn nhiều dòng hàng được làm tròn từng dòng, nên thuế cộng lại có thể lệch vài đồng.

**Kỳ** (`--ky mm/yyyy`) lọc dòng sổ theo ngày hạch toán; danh sách cổng (R03), hóa đơn bán ra và doanh thu theo ngày lập / ngày bán.

## Kết quả và cách đọc

- *Kiem tra*: 12 dòng, mỗi dòng cho biết kiểm tra **đã chạy chưa**, thiếu dữ liệu gì, số dấu hiệu, tổng số tiền liên quan. Không có dấu hiệu ở một kiểm tra chưa chạy **không có nghĩa là ổn**.
- *Dau hieu*: lỗi → cảnh báo → thông tin, có cột Người xử lý / Kết luận / Đã xử lý.
- Một chứng từ có thể có nhiều dấu hiệu (ví dụ không có trên cổng và trả tiền mặt từ ngưỡng).

## Không làm
- Không kết luận khấu trừ / chi phí được trừ / vi phạm, không tính thuế phải nộp, không lập hay nộp tờ khai.
- Không tra cứu MST trên mạng, không tải từ cổng thay người dùng.
- Không chứa thuế suất, ngưỡng, hạn nộp, số văn bản: những thứ này sẽ nằm ở `country-packs/vietnam` khi đã thẩm định.
