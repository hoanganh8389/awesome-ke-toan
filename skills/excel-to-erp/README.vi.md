# Từ sổ Excel tới ứng dụng — `excel-to-erp` (#095)

**Trạng thái:** L2 Tested (đường script) · v0.1.0 · rủi ro R2 (lập dự thảo, chờ duyệt) · chưa có chuyên gia duyệt (`review_pending`)

## Làm được việc gì?
Nhiều cửa hàng chạy cả năm trên một file Excel: sheet hàng hóa, khách hàng, bán hàng, nhập hàng, thu chi, tồn kho tính bằng SUMIFS. Muốn lên phần mềm thì phải biết file đó **thật sự chứa gì** và **lỗi gì sẽ chặn việc chuyển dữ liệu**. Skill đọc file (không sửa) và trả lời:
- bảng nào là danh mục, bảng nào là chứng từ; cột nào là mã, ngày, tiền; sheet nào **trỏ sang** sheet nào;
- **lỗi phải sửa**: mã hàng trùng, bán một mã không có trong danh mục, giá gõ dạng chữ, ngày gõ dạng chữ, MST thiếu số, dòng "Tổng cộng" nằm giữa dữ liệu;
- **dự thảo chia ứng dụng** (bán hàng / kho và mua hàng / kế toán) theo đúng định dạng excel-to-anything đọc được;
- **câu hỏi bạn phải trả lời**: giá vốn tính theo cách nào, thuế suất lấy từ đâu, tồn đầu tính tại ngày nào, ai được lập / duyệt chứng từ.

Skill **không dựng ứng dụng và không chuyển dữ liệu**. Mục tiêu (chưa đo) là rút ngắn bước "hiểu file Excel" trước khi dựng.

- **Ai dùng:** chủ cửa hàng, kế toán, người triển khai phần mềm.
- **Mất bao lâu:** file mẫu 9 sheet chạy dưới 1 giây (máy phát triển). Thời gian tiết kiệm so với làm tay **chưa đo**.

## Chuẩn bị gì?
- **Một file `.xlsx`**, hoặc một thư mục CSV (mỗi file một bảng). File `.xls` / `.xlsm`: mở bằng Excel, lưu lại dạng `.xlsx`.
- Mẫu: [so-cua-hang-2026.xlsx](examples/input/so-cua-hang-2026.xlsx) — do Microsoft Excel ghi ra từ [make-sample.ps1](examples/make-sample.ps1), dữ liệu giả.

## Dùng ngay
| Cách | Bạn cần | Làm thế nào |
|---|---|---|
| Chat bất kỳ | ChatGPT / Claude / Gemini có đính kèm file | Dán [PROMPT.md](PROMPT.md) |
| Skill trên Claude (M0) | Gói `excel-to-erp-0.1.0.zip`, Claude có Skills | Hỏi "đọc file Excel cửa hàng này, muốn lên phần mềm" |
| Máy tính | Node.js ≥ 22 | Lệnh bên dưới |

```
node scripts/excel-to-erp.mjs examples/input/so-cua-hang-2026.xlsx
```

## Kết quả nhận được
**`excel-sang-ung-dung.xlsx`**: *Tong hop*, *Bang*, *Cot*, *Ung dung*, *Van de*, *Cau hoi* (có cột Trả lời, Người trả lời). Kèm `routing-plan.json`, `cau-hoi.md`, `result.json`. Đã mở thử bằng Microsoft Excel trên Windows.

Với file mẫu: **9 sheet, 8 bảng, 37 dòng dữ liệu, 6 liên kết, 4 cột công thức → 3 ứng dụng dự thảo.**

| Mức | Phát hiện |
|---|---|
| Lỗi | Mã SP005 có hai dòng trong Hàng hóa; Bán hàng dòng 7 bán mã SP099 không có trong danh mục |
| Cảnh báo | Giá bán "45.000" gõ dạng chữ (SUM bỏ qua); ngày "15/03/2026" gõ dạng chữ; MST nhà cung cấp chỉ 8 chữ số; cột Đối tượng ở Thu chi lẫn mã khách và mã nhà cung cấp; dòng "Tổng cộng" trong Bán hàng (khớp 1.329.500); sheet Cài đặt đang ẩn |
| Thông tin | Tồn kho tính bằng SUMIFS từ Nhập hàng và Bán hàng → trong ứng dụng là báo cáo; Bán hàng, Nhập hàng là chứng từ nhiều dòng; sheet Ghi chú không phải bảng |

Dự thảo: **Bán hàng** (Hàng hóa, Khách hàng, Bán hàng) · **Kho và mua hàng** (Nhà cung cấp, Nhập hàng, Tồn kho — nhận sự kiện bán hàng để trừ tồn) · **Kế toán** (Thu chi). 10 câu hỏi, 6 mức cao.

Dự thảo đã được thử với excel-to-anything thật: nó nhận kế hoạch, tách đúng 3 tài liệu nghiệp vụ (chi tiết ở [references/method.md](references/method.md)).

## Hạn chế
- Mỗi sheet đọc một bảng; sheet có nhiều vùng chỉ đọc vùng đầu (có cảnh báo).
- Không đọc nội dung macro, Power Query, PivotTable; chỉ báo có.
- Chưa thử với sổ Excel thật của cửa hàng.

Danh sách đầy đủ: [manifest.json](manifest.json).

## Bước tiếp theo
- Sửa lỗi trong file, trả lời câu hỏi ở `cau-hoi.md`, sửa tên ứng dụng nếu muốn, rồi chạy lại.
- Khi không còn lỗi: chạy excel-to-anything với `routing-plan.json` (lệnh ở `result.json › next`) để ra tài liệu nghiệp vụ từng ứng dụng, rồi Clone Everything để dựng.
- Thiết lập danh mục bán hàng từ file: #041.

## Nguồn, kiểm thử, góp ý
- Cách đọc và cột nhận được: [references/method.md](references/method.md)
- Bằng chứng kiểm thử: [`evidence/excel-to-erp/`](../../evidence/excel-to-erp/)
- Các ca kiểm thử: [tests/golden.mjs](tests/golden.mjs)
- Báo lỗi / đề xuất: mở issue trên repo awesome-ke-toan.
