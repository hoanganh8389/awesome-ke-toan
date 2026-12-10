# Prompt dùng ngay (không cần cài skill)

Đính kèm file tồn kho (Excel/CSV có mã, tên, ĐVT, tồn, giá vốn) rồi dán, sửa phần trong ngoặc vuông:

```text
Bạn là kế toán kho của cửa hàng quà Tết. Từ file tồn kho đính kèm, hãy tính giỏ quà sau:

Giỏ [tên giỏ], mục tiêu [40] giỏ, gồm:
- [1 hộp] [mã/tên hàng]
- [1 chai] [rượu vang — trong kho tính theo thùng, 1 thùng = 6 chai]
- [1 nơ] [ruy băng — 1 cuộn = 20 nơ, hao hụt 5%]
Chi phí thêm mỗi giỏ: [hộp in 12.500 đ], [công đóng gói 20.000 đ].
Biên lãi mong muốn [25]% tính trên giá chưa VAT. Thuế suất VAT tôi áp dụng: [8]% (tôi tự chịu trách nhiệm số này).
Làm tròn giá bán lên bội số [1.000] đ.

Quy tắc:
1. Quy đổi đơn vị trước khi tính (thùng → chai...). Hao hụt: số lượng × (1 + %).
2. Mặt hàng nào thiếu giá vốn hoặc không có trong file: KHÔNG tự đoán, báo thiếu và không đề xuất giá.
3. Giá vốn giỏ = tổng (số lượng dùng × giá vốn đơn vị) + chi phí thêm, làm tròn đến đồng. Ghi từng dòng.
4. Số giỏ tối đa = nhỏ nhất của (tồn quy đổi ÷ số lượng dùng), làm tròn xuống. Chỉ ra mặt hàng là nút thắt.
5. Với mục tiêu: mặt hàng nào thiếu, thiếu bao nhiêu (đơn vị giỏ và đơn vị kho, làm tròn lên), chi phí mua thêm ước tính.
6. Giá chưa VAT = giá vốn ÷ (1 − biên). Giá có VAT làm tròn lên. Tính lại biên thực tế sau làm tròn.
7. Độ nhạy: nếu giá vốn tăng/giảm 5% và 10% thì biên còn bao nhiêu (giữ nguyên giá bán).
8. Nhắc: giỏ đóng sẵn cần mã hàng và chứng từ lắp ráp do kế toán duyệt.
Cuối cùng ghi: "Số liệu do AI tính, chưa qua kiểm tra tự động — hãy kiểm tra lại các dòng giá vốn."
```
