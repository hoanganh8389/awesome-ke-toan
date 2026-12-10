# Chuẩn bị hồ sơ kiểm tra thuế — `tax-inspection-preparation` (#080)

**Trạng thái:** L2 Tested (đường script) · v0.1.0 · rủi ro R1 (chỉ đọc) · chưa có chuyên gia duyệt (`review_pending`)

## Làm được việc gì?
Khi nhận thông báo kiểm tra thuế, kế toán phải gom đủ sổ sách, tờ khai, hóa đơn, hợp đồng, báo cáo theo danh mục được yêu cầu, rồi rà xem còn thiếu gì. Skill làm việc rà đó trên **thư mục hồ sơ của bạn**, theo **danh mục bạn đưa**:
- mục nào chưa có tệp; mục theo tháng / quý / năm nào **còn thiếu kỳ**;
- tệp rỗng, tệp tạm, hai tệp **giống hệt nhau** (hay gặp khi chép nhầm tờ khai tháng này sang tháng khác), tệp không thuộc mục nào;
- **vấn đề còn mở** trong kết quả của các skill đã chạy trước (rà soát rủi ro thuế #077, hồ sơ chi phí #078…), kể cả kiểm tra **chưa chạy vì thiếu dữ liệu**;
- danh sách tệp kèm **mã SHA-256**, để sau này chứng minh đã đưa bản nào.

**Skill chỉ đọc**: không đổi tên, di chuyển, nén hay gửi tệp đi đâu. Skill **không có danh mục tài liệu "theo quy định"** dựng sẵn; bạn chép danh mục từ thông báo / quyết định kiểm tra.

- **Ai dùng:** kế toán viên, kế toán trưởng, dịch vụ kế toán.
- **Mất bao lâu:** thư mục mẫu 21 tệp chạy dưới 1 giây (máy phát triển). Thời gian tiết kiệm so với làm tay **chưa đo**.

## Chuẩn bị gì?
- **`danh-muc-yeu-cau.csv`**: mỗi tài liệu một dòng, có mẫu tên tệp và (nếu nộp theo kỳ) Theo tháng / quý / năm, Từ kỳ, Đến kỳ. Mẫu: [danh-muc-yeu-cau.csv](examples/input/danh-muc-yeu-cau.csv). Chưa có thì tạo mẫu để sửa:
  ```
  node scripts/prepare-inspection.mjs --mau-danh-muc danh-muc-yeu-cau.csv
  ```
  Mẫu chỉ gợi ý tên tài liệu thường gặp, **không phải danh mục theo quy định**.
- **Thư mục hồ sơ**: đặt kỳ trong tên tệp, ví dụ `to-khai-gtgt-2026-07.xml`, `hoa-don-mua-vao-Q3-2026.csv`. Mẫu: [ho-so-cong-ty/](examples/input/ho-so-cong-ty/).
- Tùy chọn: thư mục chứa `result.json` của các skill đã chạy. Mẫu: [ket-qua/](examples/input/ket-qua/).
- Dữ liệu mẫu là dữ liệu giả.

## Dùng ngay
| Cách | Bạn cần | Làm thế nào |
|---|---|---|
| Chat bất kỳ | ChatGPT / Claude / Gemini | Dán [PROMPT.md](PROMPT.md) kèm danh mục và danh sách tên tệp |
| Skill trên Claude (M0) | Gói `tax-inspection-preparation-0.1.0.zip`, Claude có Skills | Hỏi "rà thư mục hồ sơ theo danh mục kiểm tra thuế" |
| Máy tính | Node.js ≥ 22 | Lệnh bên dưới |

```
node scripts/prepare-inspection.mjs examples/input/danh-muc-yeu-cau.csv --thu-muc examples/input/ho-so-cong-ty --ket-qua examples/input/ket-qua
```

## Kết quả nhận được
**`ho-so-kiem-tra.xlsx`**: *Tong hop*, *Muc luc* (có cột Người chuẩn bị / Đã kiểm), *Can xu ly*, *Van de ton dong* (có cột Giải trình), *Ket qua skill*, *Danh sach tep*. Kèm `danh-sach-tep.json` và `result.json`. Đã mở thử bằng Microsoft Excel trên Windows.

Với dữ liệu mẫu: **9 mục, 21 tệp — 4 lỗi, 3 cảnh báo.**

| Mục | Tình trạng |
|---|---|
| Sổ cái, Bảng cân đối số phát sinh, Hợp đồng thuê mặt bằng, BCTC 2025 | Đủ |
| Tờ khai GTGT tháng 01–12/2026 | Thiếu kỳ 07/2026 (tháng 05 và 06 là hai tệp giống hệt nhau) |
| Hóa đơn mua vào Q1–Q4/2026 | Thiếu kỳ Q3/2026 |
| Bảng lương (bắt buộc) | Thiếu |
| Biên bản kiểm kê, Hợp đồng dịch vụ (không bắt buộc) | Không có; tệp hợp đồng dịch vụ rỗng 0 byte |

- Thêm: một tệp tạm `~$…` cần bỏ ra; `ghi-chu.txt` không thuộc mục nào.
- Kết quả rà soát rủi ro thuế tháng 11 còn 4 lỗi, 4 cảnh báo, và 4 dấu hiệu chưa chạy vì thiếu dữ liệu; kết quả kiểm hồ sơ chi phí còn 6 cảnh báo. Tổng **14 vấn đề còn mở** cần giải trình hoặc xử lý trước khi làm việc với đoàn kiểm tra.

"Đủ" chỉ nghĩa là có tệp đúng tên, đúng kỳ — skill không mở nội dung tệp.

## Hạn chế
- Chỉ xét tên, kích thước, SHA-256 của tệp; không đọc nội dung, không đọc ảnh scan.
- Kỳ đọc từ tên tệp; tệp ghi khoảng kỳ (`Q1–Q2-2026`) chỉ được đếm kỳ cuối.
- Chưa thử với thư mục hồ sơ thật của doanh nghiệp.

Danh sách đầy đủ: [manifest.json](manifest.json).

## Bước tiếp theo
- Bổ sung theo sheet *Can xu ly*, rồi chạy lại.
- Ghi giải trình cho từng vấn đề còn mở ở sheet *Van de ton dong*.
- Rà dấu hiệu hóa đơn, tờ khai: #077. Kiểm hồ sơ chi phí: #078. Truy vết chứng từ khi đoàn hỏi một nghiệp vụ: #081.

## Nguồn, kiểm thử, góp ý
- Cách kiểm và cột nhận được: [references/method.md](references/method.md)
- Bằng chứng kiểm thử: [`evidence/tax-inspection-preparation/`](../../evidence/tax-inspection-preparation/)
- Các ca kiểm thử: [tests/golden.mjs](tests/golden.mjs)
- Báo lỗi / đề xuất: mở issue trên repo awesome-ke-toan.
