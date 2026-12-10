# Truy vết chứng từ đầu–cuối, liên kết thiếu — `document-trace` (#081)

**Trạng thái:** L2 Tested (đường script) · v0.1.0 · rủi ro R1 (chỉ đọc) · chưa có chuyên gia duyệt (`review_pending`)

## Làm được việc gì?
Bạn đưa các danh sách chứng từ xuất từ phần mềm. Skill nối chúng thành chuỗi theo cột **Tham chiếu**:
- **mua:** đơn mua → phiếu nhập → hóa đơn mua vào → chi tiền / UNC;
- **bán:** đơn bán → phiếu xuất → hóa đơn bán ra → thu tiền.

Rồi báo những chỗ **đứt** hoặc **lệch**:
- nhập kho chưa có hóa đơn; hóa đơn chưa thanh toán; **chi tiền không có chứng từ gốc**; trả trước khi có hóa đơn;
- **đơn bán chưa xuất hóa đơn**; xuất kho không gắn đơn / hóa đơn; thu tiền không gắn hóa đơn;
- số tiền lệch dọc chuỗi: nhập vượt đơn, hóa đơn khác hàng đã nhập, **trả vượt hóa đơn**, còn phải thu / phải trả;
- một chuỗi có hai nhà cung cấp khác nhau; chứng từ sau có ngày sớm hơn chứng từ trước;
- tham chiếu tới chứng từ không có trong file; trùng số chứng từ.

Tra một chứng từ (`--tra PN-02`) để xem mọi chứng từ trước và sau nó.

Skill **chỉ đọc file**, không sửa hay nối gì trong phần mềm của bạn.

- **Ai dùng:** kế toán viên, kế toán trưởng, kiểm soát nội bộ chuỗi cửa hàng.
- **Mất bao lâu:** file mẫu chạy dưới 1 giây (máy phát triển). Thời gian tiết kiệm so với làm tay **chưa đo**.

## Chuẩn bị gì?
- Mỗi loại chứng từ một file CSV: Số chứng từ, Ngày, MST, Đối tượng, Tiền hàng, Số tiền, **Tham chiếu**. Có loại nào đưa loại đó.
- Mẫu đủ 8 loại trong [examples/input/](examples/input/). Dữ liệu mẫu là số giả (MST 000000000x), **không phải dữ liệu thật**.
- Phần mềm không xuất được cột tham chiếu (chứng từ gốc) thì skill không nối được; xem [Hạn chế](#hạn-chế).

## Dùng ngay
| Cách | Bạn cần | Làm thế nào |
|---|---|---|
| Chat bất kỳ | ChatGPT / Claude / Gemini có đính kèm file | Dán [PROMPT.md](PROMPT.md) |
| Skill trên Claude (M0) | Gói `document-trace-0.1.0.zip`, Claude có Skills | Hỏi "kiểm tra khoản chi nào chưa có hóa đơn, đơn bán nào chưa xuất hóa đơn" |
| Máy tính | Node.js ≥ 22 | Lệnh bên dưới |

```
node scripts/trace-documents.mjs --don-mua examples/input/don-mua.csv --phieu-nhap examples/input/phieu-nhap.csv --hd-mua examples/input/hoa-don-mua.csv --chi examples/input/chi-tien.csv --don-ban examples/input/don-ban.csv --phieu-xuat examples/input/phieu-xuat.csv --hd-ban examples/input/hoa-don-ban.csv --thu examples/input/thu-tien.csv --tra PN-02
```

## Kết quả nhận được
**`truy-vet-chung-tu.xlsx`**:
- *Tong hop*; *Chuoi*: mỗi nhóm một dòng, ví dụ `DMH-01 → PN-01 + PN-02 → 1C26TAA/101 → UNC-01`, đủ và khớp hay cần xem;
- *Lien ket thieu*, *Lech*: có cột Người xử lý / Kết luận / Đã xử lý;
- *Chung tu*: mỗi chứng từ kèm chứng từ trước / sau; *Lien ket*; *Tra cuu*; *Loi*.

Đã mở thử bằng Microsoft Excel trên Windows.

Với dữ liệu mẫu: **28 chứng từ, 13 nhóm, 2 nhóm đủ và khớp.**
- **3 lỗi:**
  - PC-02 chi 1.500.000 không gắn chứng từ gốc;
  - PC-01 chi 4.000.000, hóa đơn chỉ 3.630.000 (trả vượt 370.000);
  - PN-06 nhập của nhà cung cấp 0000000008 nhưng gắn hóa đơn của 0000000007.
- **10 cảnh báo:** PN-03, PN-05 nhập kho chưa có hóa đơn; UNC-02 trả trước 2.000.000; DB-004 chưa xuất hóa đơn; PX-002, PT-003 không gắn chứng từ; nhập vượt đơn 500.000; hóa đơn hơn hàng nhập 300.000; PN-02 lặp dòng; PN-05 tham chiếu DMH-99 không có.
- **6 thông tin:** hóa đơn chưa trả, đơn chưa nhận hàng, còn phải thu 200.000, phiếu thu ghi ngày trước hóa đơn…

**Tự kiểm tra:** sheet *Tong hop* liệt kê quy tắc chưa chạy vì thiếu danh sách. Ít liên kết thiếu chưa chắc là đủ, có thể chỉ là thiếu file.

## Hạn chế
- Chỉ nối theo cột Tham chiếu; không tự ghép theo số tiền hay ngày.
- Phiếu xuất kho mang giá vốn nên không so số tiền.
- Chưa thử với file xuất thật từ MISA / KiotViet / Sapo.

Danh sách đầy đủ: [manifest.json](manifest.json).

## Bước tiếp theo
- Bổ sung hóa đơn / tham chiếu còn thiếu trong phần mềm, rồi chạy lại.
- Rà soát hồ sơ thuế: #077. Chuẩn bị hồ sơ kiểm tra thuế: #080.
- Dùng open-silk: dữ liệu đã nằm trong `document_links`, tra bằng `core.trace.lookup` thay vì xuất file.

## Nguồn, kiểm thử, góp ý
- Quy tắc và cách xác định: [references/method.md](references/method.md)
- Bằng chứng kiểm thử: [`evidence/document-trace/`](../../evidence/document-trace/)
- Các ca kiểm thử: [tests/golden.mjs](tests/golden.mjs)
- Báo lỗi / đề xuất: mở issue trên repo awesome-ke-toan.
