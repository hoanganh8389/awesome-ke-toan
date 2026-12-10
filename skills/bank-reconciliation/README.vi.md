# Đối soát ngân hàng — `bank-reconciliation` (#052)

**Trạng thái:** L2 Tested (đường script) · v0.1.0 · rủi ro R1 (chỉ đọc) · `review_pending`

## Làm được việc gì?
Đưa sao kê và sổ tiền gửi, nhận lại: danh sách cặp đã khớp (kèm độ tin cậy và lý do), nhóm cần người chọn, các khoản lệch có phân loại (phí, lãi, tiền đang đi đường…), bảng đối chiếu cuối kỳ với phần **chưa giải thích** phải bằng 0.

**Ai dùng:** kế toán thanh toán, kế toán tổng hợp, chủ cửa hàng nhận chuyển khoản/QR nhiều.
**Mất bao lâu:** script xử lý file mẫu 9 + 9 dòng trong vài mili giây. Thời gian tiết kiệm so với làm tay **chưa đo**.

## Chuẩn bị gì?
Sao kê ngân hàng và sổ tiền gửi dạng CSV (từ Excel: *File › Save As › CSV UTF-8*), số dư đầu kỳ hai bên. Dữ liệu mẫu: [examples/input](examples/input).

## Dùng ngay
| Cách | Làm thế nào |
|---|---|
| Chat bất kỳ (M0) | Dán [PROMPT.md](PROMPT.md), đính kèm 2 file |
| Skill trên Claude (M1) | Tải `bank-reconciliation.zip` từ Releases, tải lên Claude, hỏi "đối soát ngân hàng tháng 11" |
| Máy tính (M1) | `node scripts/reconcile-bank.mjs sao-ke.csv so-tien-gui.csv --config cau-hinh.json --out ket-qua` |

## Kết quả và tự kiểm tra
`matches.csv`, `exceptions.csv`, `result.json`. Kiểm tra: `unexplained` = 0; xem hết nhóm `ambiguous` và các cặp `low`; đọc `assumptions` để chắc cột được hiểu đúng.

## Hạn chế
Chỉ CSV; chưa kiểm chứng với file sao kê thật của từng ngân hàng; tách tối đa 4 khoản. Xem [manifest.json](manifest.json).

## Bước tiếp theo
Tự động hóa (M2): nhận giao dịch qua webhook SePay/Casso/Tingee (cần tài khoản và khóa riêng của doanh nghiệp), ghép thanh toán với đơn và công nợ (#053), đề xuất chứng từ phí/lãi dạng dự thảo. Trong hệ sinh thái Bizcity chưa có máy đối soát sao kê — skill này lấp khoảng trống đó.

Bằng chứng: [`evidence/bank-reconciliation/`](../../evidence/bank-reconciliation/) · ca kiểm thử: [tests/golden.mjs](tests/golden.mjs)
