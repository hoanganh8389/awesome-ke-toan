# Cách tính (dùng cả khi làm tay)

Ví dụ lấy từ dữ liệu mẫu, giỏ **An Khang**.

1. **Quy đổi đơn vị**: thành phần tính theo đơn vị trong giỏ. `per_stock_unit` = số đơn vị giỏ trong 1 đơn vị tồn.
   Rượu vang tồn 3 *thùng*, 1 thùng = 6 *chai* → có 18 chai; giá vốn 3.600.000/thùng → 600.000/chai.
2. **Hao hụt**: SL dùng = SL × (1 + hao hụt%). Nơ 1 cái, hao hụt 5% → 1,05 nơ/giỏ; 1 cuộn = 20 nơ → 1.500 đ/nơ → 1.575 đ/giỏ.
3. **Giá vốn giỏ** = Σ(SL dùng × giá vốn đơn vị) + chi phí thêm, làm tròn đến đồng.
   85.000 + 160.000 + 112.500 + 600.000 + 45.000 + 0 + 1.575 + 12.500 + 20.000 = **1.036.575 đ**.
4. **Số giỏ tối đa** = nhỏ nhất của ⌊có sẵn ÷ SL dùng⌋ qua các thành phần. Vang: ⌊18 ÷ 1⌋ = 18 → **18 giỏ**, nút thắt là vang.
5. **Thiếu hàng cho mục tiêu** N giỏ: cần = SL dùng × N; thiếu = cần − có. 40 giỏ cần 40 chai, có 18 → thiếu 22 chai = 4 thùng (làm tròn lên), ước 22 × 600.000 = 13.200.000 đ.
6. **Giá bán** theo biên m trên giá chưa VAT: giá chưa VAT = giá vốn ÷ (1 − m). 1.036.575 ÷ 0,75 = 1.382.100.
   Có VAT v (người dùng nhập, vd 8%): × 1,08 = 1.492.668 → làm tròn **lên** bội 1.000 = **1.493.000 đ**.
   Biên thực: giá chưa VAT = 1.493.000 ÷ 1,08 = 1.382.407; (1.382.407 − 1.036.575) ÷ 1.382.407 = **25,02%**.
7. **Độ nhạy**: giữ giá bán, đổi giá vốn ±5%, ±10% → biên mới. +10% → 17,52%.
8. **Nhiều loại giỏ**: cộng nhu cầu từng thành phần theo kế hoạch rồi so với tồn (đơn vị tồn).

Làm tròn: nửa lên (half-up) đến đồng; giá bán làm tròn lên theo `round_to`.
