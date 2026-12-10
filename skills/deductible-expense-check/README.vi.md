# Checklist hồ sơ chi phí theo điều kiện bạn khai — `deductible-expense-check` (#078)

**Trạng thái:** L2 Tested (đường script) · v0.1.0 · rủi ro R1 (chỉ đọc) · chưa có chuyên gia duyệt (`review_pending`)

## Làm được việc gì?
Trước khi quyết toán thuế TNDN, kế toán phải rà xem mỗi khoản chi có đủ hồ sơ chưa. Skill làm việc rà đó **theo điều kiện kế toán trưởng / chuyên gia thuế của bạn đã chốt**:
- có hóa đơn chưa, có hợp đồng chưa (nếu nhóm đó cần);
- trả **tiền mặt từ ngưỡng bạn khai** (tính trên cả hóa đơn, kể cả khi hóa đơn tách nhiều phiếu chi);
- nhóm nào **vượt mức tối đa** bạn khai trong kỳ;
- nhóm nào bạn khai là không được trừ.

Mỗi dòng chi phí nhận một trong 4 tình trạng: **đủ hồ sơ theo điều kiện đã khai**, **thiếu hồ sơ** (ghi rõ thiếu gì), **nhóm bạn khai là không được trừ**, **chưa xét được**.

**Skill không có sẵn điều kiện, ngưỡng hay điều luật nào** và không kết luận khoản nào "được trừ". Mỗi điều kiện trong `dieu-kien.csv` phải ghi nguồn và người xác nhận, thiếu thì không được áp dụng.

- **Ai dùng:** kế toán viên, kế toán trưởng, dịch vụ kế toán.
- **Mất bao lâu:** file mẫu chạy dưới 1 giây (máy phát triển). Thời gian tiết kiệm so với làm tay **chưa đo**.

## Chuẩn bị gì?
- **File chi phí của kỳ** (CSV) có cột Nhóm chi phí. Mẫu: [chi-phi-2026.csv](examples/input/chi-phi-2026.csv).
- **`dieu-kien.csv`** do kế toán trưởng / chuyên gia điền. Chưa có thì tạo mẫu trống:
  ```
  node scripts/check-deductible.mjs --mau-dieu-kien dieu-kien.csv
  ```
  Mẫu chỉ có tên nhóm chi phí; mọi điều kiện, nguồn và người xác nhận để trống.
- Dữ liệu mẫu là số giả. Trong [dieu-kien.csv mẫu](examples/input/dieu-kien.csv), ngưỡng 15.000.000 và mức tối đa 10.000.000 là **số mẫu**, nguồn ghi "MẪU", **không phải quy định**.

## Dùng ngay
| Cách | Bạn cần | Làm thế nào |
|---|---|---|
| Chat bất kỳ | ChatGPT / Claude / Gemini có đính kèm file | Dán [PROMPT.md](PROMPT.md) |
| Skill trên Claude (M0) | Gói `deductible-expense-check-0.1.0.zip`, Claude có Skills | Hỏi "rà hồ sơ chi phí năm 2026 theo dieu-kien.csv" |
| Máy tính | Node.js ≥ 22 | Lệnh bên dưới |

```
node scripts/check-deductible.mjs examples/input/chi-phi-2026.csv --dieu-kien examples/input/dieu-kien.csv --ky 2026
```

## Kết quả nhận được
**`kiem-ho-so-chi-phi.xlsx`**: *Tong hop*, *Theo nhom*, *Chi tiet* (có cột Kết luận của kế toán trưởng), *Can bo sung*, *Quy tac*, *Loi*. Đã mở thử bằng Microsoft Excel trên Windows.

Với dữ liệu mẫu năm 2026: **15 dòng, 101.700.000.**

| Tình trạng | Số dòng | Số tiền |
|---|---|---|
| Đủ hồ sơ theo điều kiện đã khai | 5 | 46.200.000 |
| Thiếu hồ sơ | 5 | 52.000.000 |
| Nhóm bạn khai là không được trừ | 1 | 500.000 |
| Chưa xét được | 4 | 3.000.000 |

- Thiếu hồ sơ:
  - tiền thuê tháng 2 trả tiền mặt 33.000.000;
  - thuê kho phụ không có hợp đồng;
  - tiếp khách không có hóa đơn;
  - một hóa đơn tiệc 15.400.000 tách hai phiếu chi tiền mặt (mỗi phiếu dưới ngưỡng, cả hóa đơn thì không).
- Quảng cáo vượt mức tối đa đã khai 3.000.000.
- Chưa xét được: quy tắc văn phòng phẩm chưa ghi nguồn; quy tắc vận chuyển có ngưỡng nhưng chưa ghi tính trên tổng thanh toán hay chưa thuế; nhóm sửa chữa chưa có quy tắc; một dòng chưa ghi nhóm.

## Hạn chế
- Chỉ kiểm thông tin ghi trong file, không xem bản gốc hóa đơn / hợp đồng.
- Không kiểm hóa đơn trên cổng thuế: dùng #077.
- Chưa thử với sổ chi phí xuất thật từ MISA / Fast.

Danh sách đầy đủ: [manifest.json](manifest.json).

## Bước tiếp theo
- Bổ sung hồ sơ theo sheet *Can bo sung*, rồi chạy lại.
- Kế toán trưởng / chuyên gia ghi kết luận ở sheet *Chi tiet* trước khi lập tờ khai quyết toán.
- Rà dấu hiệu hóa đơn và tờ khai GTGT: #077. Chuẩn bị hồ sơ kiểm tra thuế: #080.

## Nguồn, kiểm thử, góp ý
- Cách kiểm và cột nhận được: [references/method.md](references/method.md)
- Bằng chứng kiểm thử: [`evidence/deductible-expense-check/`](../../evidence/deductible-expense-check/)
- Các ca kiểm thử: [tests/golden.mjs](tests/golden.mjs)
- Báo lỗi / đề xuất: mở issue trên repo awesome-ke-toan.
