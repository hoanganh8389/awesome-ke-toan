# Thiết lập cửa hàng: giá, tồn, thu chi, chứng từ — `retail-pos-setup` (#041)

**Trạng thái:** L2 Tested (đường script) · v0.1.0 · rủi ro R2 (lập dự thảo, cần người duyệt) · chưa có chuyên gia duyệt (`review_pending`)

## Làm được việc gì?
Trước khi mở cửa hàng hoặc chuyển phần mềm, bạn chuẩn bị danh mục hàng, bảng giá, tồn đầu, hình thức thanh toán… Skill kiểm tra cả bộ và chỉ ra chỗ sai **trước khi** nạp vào phần mềm:
- trùng mã hàng, **một mã vạch gắn hai mặt hàng**, mã vạch gõ sai;
- hàng đang bán **chưa có giá**, chi nhánh chưa có bảng giá, giá 0;
- **bán dưới giá vốn** (tính cả quy đổi thùng → hộp), **giá thùng đắt hơn mua lẻ**;
- tồn đầu âm, kho / hàng không có trong danh mục, giá trị tồn **khác số dư tài khoản kho**;
- hình thức thanh toán chưa có tài khoản, VietQR chưa chọn tài khoản ngân hàng;
- hai loại chứng từ **trùng tiền tố** (sẽ trùng số);
- so với bảng giá đang dùng: giá nào đổi, đổi bao nhiêu %.

Hết lỗi thì skill lập **bản dự thảo cấu hình** (JSON) để người có quyền duyệt rồi nạp. Skill **không tự nạp** vào phần mềm nào.

- **Ai dùng:** chủ chuỗi, kế toán, người triển khai phần mềm bán hàng.
- **Mất bao lâu:** file mẫu chạy dưới 1 giây (máy phát triển). Thời gian tiết kiệm so với làm tay **chưa đo**.

## Chuẩn bị gì?
Một thư mục gồm các file CSV (tên file cố định, mẫu trong [examples/input/](examples/input/)):
- bắt buộc: `cua-hang.csv`, `hang-hoa.csv`, `bang-gia.csv`, `thanh-toan.csv`;
- có thì kiểm thêm: `don-vi-quy-doi.csv`, `ton-dau.csv`, `ly-do-thu-chi.csv`, `so-chung-tu.csv`;
- muốn so giá: thư mục khác chứa `bang-gia.csv` đang dùng.

Dữ liệu mẫu là số giả, **không phải dữ liệu thật**. Mã thuế `THUE-A` trong mẫu chỉ là mã ví dụ, không phải thuế suất.

## Dùng ngay
| Cách | Bạn cần | Làm thế nào |
|---|---|---|
| Chat bất kỳ | ChatGPT / Claude / Gemini có đính kèm file | Dán [PROMPT.md](PROMPT.md) |
| Skill trên Claude (M0) | Gói `retail-pos-setup-0.1.0.zip`, Claude có Skills | Hỏi "kiểm tra bộ thiết lập cửa hàng trước khi nạp vào phần mềm" |
| Máy tính | Node.js ≥ 22 | Lệnh bên dưới |

```
node scripts/retail-setup.mjs examples/input --hien-tai examples/input/hien-tai --so-du-kho 6.504.000
```

## Kết quả nhận được
**`kiem-tra-thiet-lap.xlsx`**: *Tong hop*, *Danh muc kiem tra* (8 hạng mục), *Can sua*, *Ton dau*, *Thay doi gia*, *Duyet*. Đã mở thử bằng Microsoft Excel trên Windows.

Với bộ mẫu (cố ý để nhiều lỗi): **19 lỗi, 10 cảnh báo, 3 thông tin → chưa ghi bản dự thảo.** Ví dụ:
- mã vạch 8930000000019 gắn cả sữa SP001 và dầu ăn SP005;
- chi nhánh CN03 chưa có bảng giá; khăn giấy SP008 đang bán nhưng không có giá;
- hai giá khác nhau cho SP003 ở bảng giá BG-Q3; tồn đầu −5 gói mì;
- phiếu thu và chuyển kho cùng tiền tố PT;
- dầu ăn bán 52.000, vốn 55.000; bảng giá khuyến mại bán sữa 7.000, vốn 7.500/hộp;
- giá sữa đổi 7.500 → 8.000 (+6,67%).

Tồn đầu: kho K01 5.784.000, kho K02 720.000 (1 dòng chưa có giá vốn nên chưa so được với số dư tài khoản kho).

Sửa hết lỗi rồi chạy lại: thư mục `ban-du-thao/` có `catalog-import.json` đúng dạng nạp danh mục của Open-Kế toán (`core.catalog.import`), các file còn lại và `README.json` ghi sha256 từng file, trạng thái **chờ duyệt**.

## Hạn chế
- Chưa đọc trực tiếp Excel: lưu từng sheet thành CSV.
- Khuyến mại, giá theo nhóm khách, hạn mức giảm giá chưa thuộc phạm vi.
- Đánh số chứng từ và tồn đầu kỳ: Open-Kế toán chưa có cổng nạp tương ứng, phải cài tay theo bảng.
- Chưa thử nạp vào phần mềm thật.

Danh sách đầy đủ: [manifest.json](manifest.json).

## Bước tiếp theo
- Người có quyền duyệt sheet *Duyet*, rồi nạp bản dự thảo bằng màn hình / API của phần mềm.
- Chuẩn hóa mã hàng giữa các kênh: #022. Kiểm kê sau khi mở cửa: #028.

## Nguồn, kiểm thử, góp ý
- Kiểm tra từng hạng mục và dạng bản dự thảo: [references/method.md](references/method.md)
- Bằng chứng kiểm thử: [`evidence/retail-pos-setup/`](../../evidence/retail-pos-setup/)
- Các ca kiểm thử: [tests/golden.mjs](tests/golden.mjs)
- Báo lỗi / đề xuất: mở issue trên repo awesome-ke-toan.
