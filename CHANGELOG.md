# Changelog

## [Chưa phát hành]
### Thêm
- `invoice-to-excel` (#004) L2 (đường script): lô hóa đơn XML/ZIP → một file Excel, chia mua vào / bán ra theo MST công ty, tổng theo thuế suất / tháng / đối tác, mẫu cột của người dùng. 12 ca kiểm thử, gồm ZIP độc hại và lô 2.000 hóa đơn.
- `receivable-aging` (#054) L2 (đường script): sổ chi tiết công nợ 131 hoặc danh sách hóa đơn còn nợ → tuổi nợ theo khách, phân bổ khoản thu chỉ định / FIFO, trả trước tách riêng, đối chiếu số dư 131. 13 ca kiểm thử.
- `duplicate-invoice-check` (#006) L2 (đường script): trùng / nghi trùng / một đơn nhiều hóa đơn trong một danh sách; đối chiếu hai danh sách (cổng thuế ↔ sổ) có giải thích toàn bộ chênh lệch tổng tiền. 11 ca kiểm thử.
- `sku-normalizer` (#022) L2 (đường script): lỗi danh mục hàng (trùng mã, trùng sau chuẩn hóa, mã vạch gắn nhiều hàng, mã vạch sai số kiểm tra GS1) và bảng ánh xạ mã kênh → mã chuẩn có vòng duyệt. 11 ca kiểm thử.
- `inventory-reconciliation` (#028) L2 (đường script): phiếu kiểm kê ↔ báo cáo tồn ↔ số dư TK kho; thừa / thiếu từng mã với giá trị ước tính theo giá bình quân sổ, mã chưa kiểm không coi là 0, hàng có thực tế không có sổ, tồn âm, sổ kho lệch sổ cái. 13 ca kiểm thử.
- `ecommerce-profit-analyzer` (#050) L2 (đường script): lãi thật theo SKU × kênh từ file đơn hàng của từng kênh, giá vốn và chi phí kênh; mọi khoản phí lấy từ file (không biểu phí dựng sẵn); SKU lỗ, đơn lỗ, kiểm tra tiền sàn trả từng đơn, phí cả đơn lặp trên từng dòng. 14 ca kiểm thử.
- `cost-of-goods-check` (#066) L2 (đường script): tính lại giá xuất từng phiếu theo phương pháp đơn vị khai (bình quân cuối kỳ / bình quân tức thời / FIFO), so với sổ; ngoại lệ giá trị treo, xuất trước nhập, xuất giá 0, đơn giá xuất ngoài khoảng giá nhập, đơn giá nhập nhảy. 11 ca kiểm thử.
- `month-end-close` (#068) L2 (đường script): bảng trạng thái khóa sổ 18 mục từ bảng cân đối số phát sinh, kỳ trước, kết quả của 5 skill đối chiếu và xác nhận có tên người; kết luận chưa thể khóa / chưa đủ thông tin / có thể khóa. Không ghi bút toán, không khóa kỳ. 12 ca kiểm thử.
- `management-dashboard-builder` (#099) L2 (đường script): báo cáo quản trị cho chuỗi từ file bán hàng POS và file tiền về — trang HTML tự chứa (thẻ chỉ số, cảnh báo theo mức kèm biểu tượng, doanh thu theo ngày / cửa hàng, chế độ tối) và Excel 7 sheet; mỗi chỉ số có định nghĩa; lãi gộp "chưa đủ" khi thiếu giá vốn, lệch tiền theo cửa hàng × hình thức; cột giảm giá chỉ trừ khi yêu cầu. 15 ca kiểm thử.
- `input-invoice-sync` (#003) L2 (đường script, bản nhập file): đưa lô hóa đơn mua vào (CSV tải từ cổng, XML, ZIP) vào sổ hóa đơn mua vào — sổ mới trong thư mục kết quả, trạng thái chỉ đi tiến kèm lịch sử, báo hóa đơn đã hạch toán bị thay thế / hủy, xung đột số tiền giữ sổ, không ghi cột người dùng, nhật ký SHA-256; chạy lại cùng lô cho sổ giống hệt từng byte. 16 ca kiểm thử.
- `tax-risk-scanner` (#077) L2 (đường script): 12 dấu hiệu thiếu / sai hồ sơ thuế từ dữ liệu của người dùng — không có hóa đơn, không có trên cổng, hạch toán hóa đơn hủy / bị thay thế, lệch cổng, người bán rủi ro theo danh sách người dùng tra, tiền mặt từ ngưỡng người dùng đặt, thuế không khớp, khác kỳ, tờ khai khác sổ, doanh thu POS chưa có hóa đơn, hạch toán trùng. Không kết luận pháp lý; không thuế suất / ngưỡng / điều luật trong skill (ca TR-12 kiểm). 14 ca kiểm thử.
- `excel-to-erp` (#095) L2 (đường script): đọc sổ Excel cửa hàng (.xlsx, hoặc thư mục CSV) chỉ đọc → mô hình bảng (danh mục / chứng từ), kiểu cột, khóa, liên kết giữa sheet theo giá trị, cột công thức viết theo tên cột (kể cả SUMIFS sang sheet khác); lỗi chặn chuyển dữ liệu (mã trùng, mã mồ côi, số / ngày dạng chữ, MST sai dạng, dòng cộng, cột trỏ hai danh mục); `routing-plan.json` dự thảo theo schema excel-to-anything — đã chạy thử với excel-to-anything @53faae58, tách đúng 3 ứng dụng; câu hỏi về giá vốn, thuế, số dư đầu, phân quyền. Không dựng app, không chuyển dữ liệu. 13 ca kiểm thử.
- `lib/xlsx-read.mjs`: bộ đọc .xlsx không phụ thuộc (giá trị đã lưu, ngày theo định dạng ô, mốc 1900 / 1904, chuỗi dùng chung, không tính lại công thức, không chạy macro).
- `tax-inspection-preparation` (#080) L2 (đường script): đối chiếu `danh-muc-yeu-cau.csv` (người dùng chép từ thông báo kiểm tra; mẫu tên tệp, theo tháng / quý / năm, bắt buộc) với thư mục hồ sơ — mục thiếu, kỳ thiếu đọc từ tên tệp, tệp rỗng / tạm / trùng nội dung / không thuộc mục nào; gom vấn đề còn mở và kiểm tra chưa chạy từ `result.json` của skill khác; danh sách tệp SHA-256. Chỉ đọc, không nén, không gửi; không danh mục dựng sẵn; `--mau-danh-muc` tạo mẫu để sửa. 13 ca kiểm thử.
- `deductible-expense-check` (#078) L2 (đường script): kiểm hồ sơ từng dòng chi phí của kỳ theo `dieu-kien.csv` do kế toán trưởng / chuyên gia khai — cần hóa đơn, cần hợp đồng, thanh toán không dùng tiền mặt từ ngưỡng (tính trên cả hóa đơn, cách tính do người khai chọn), mức tối đa theo nhóm, nhóm khai không được trừ. Quy tắc thiếu Nguồn / Người xác nhận không được áp dụng; skill không có điều kiện dựng sẵn và không kết luận được trừ; `--mau-dieu-kien` tạo mẫu trống. 13 ca kiểm thử.
- `retail-pos-setup` (#041) L2 (đường script, bản dự thảo R2): kiểm bộ thiết lập cửa hàng 8 hạng mục — chi nhánh / kho / bảng giá áp dụng, hàng hóa, đơn vị quy đổi, bảng giá, tồn đầu, hình thức thanh toán, lý do thu chi, đánh số chứng từ: mã / mã vạch trùng, hàng đang bán chưa có giá, bán dưới vốn theo quy đổi đơn vị, giá thùng đắt hơn lẻ, tồn âm, tồn khác số dư tài khoản kho, tiền tố chứng từ trùng; so với bảng giá đang dùng. Hết lỗi mới lập bản dự thảo đúng dạng `core.catalog.import` / `core.payment-method.upsert` của Open-Kế toán kèm sha256, chờ duyệt; có lỗi thì xóa bản dự thảo cũ do skill ghi. Không gọi API ghi nào. 14 ca kiểm thử.
- `lib/barcode.mjs`: kiểm số kiểm tra mã vạch GS1 dùng chung (chuyển từ sku-normalizer, hành vi không đổi).
- `document-trace` (#081) L2 (đường script, chế độ file): nối đơn mua → phiếu nhập → hóa đơn mua vào → chi tiền và đơn bán → phiếu xuất → hóa đơn bán ra → thu tiền theo cột Tham chiếu thành đồ thị cùng dạng `document_links` của open-silk; 10 quy tắc liên kết thiếu (chi tiền không chứng từ gốc, đơn bán chưa xuất hóa đơn…), so số tiền dọc chuỗi theo nhóm chứng từ liên thông, khác đối tượng, ngày đi ngược, tham chiếu ngoài file, trùng số; tra một chứng từ hai chiều có giới hạn độ sâu / số nút như `core.trace.lookup`. Chỉ đọc. 15 ca kiểm thử.
- `research/open-ketoan-ai-gateway-ledger.md`: sổ ghi khoảng trống cổng AI (MCP / API) của Open-Kế toán theo từng skill — 26 mục OKG (OKG-017…020 thêm cùng #041, OKG-021…022 cùng #078, OKG-023…024 cùng #080, OKG-025…026 cùng #095), phân loại G1–G5 từ cờ `expose` đọc trong mã; đầu vào cho đợt nghiên cứu phát triển cổng sau khi dựng xong skill. AGENTS.md: skill mới liên quan Open-Kế toán phải ghi tiếp.
- `lib/invoice-list.mjs`: đọc danh sách hóa đơn dùng chung (chuyển từ duplicate-invoice-check, hành vi không đổi; thêm `kind` / `related` từ TCHDon / TTHDLQuan).
- `lib/einvoice-files.mjs`: đọc file/ZIP hóa đơn dùng chung (chuyển từ invoice-to-excel).
- `lib/vndate.mjs`: đọc ngày kiểu Việt Nam dùng chung (chuyển từ bank-reconciliation, hành vi không đổi).
- `lib/einvoice.mjs`: engine đọc hóa đơn dùng chung (chuyển từ invoice-reader, hành vi không đổi); `lib/unzip.mjs`: đọc ZIP không giải nén ra đĩa, chặn zip bomb.
- `lib/xlsx.mjs`: ô ngày thật `dd/mm/yyyy`, độ rộng cột, phân cách hàng nghìn.
### Đổi
- Description của 8 skill kết thúc bằng "Part of OpenSilk's awesome-ke-toan; no OpenSilk product needed." và ≤ 600 ký tự; `validate` kiểm tra (ADR-0006 sửa đổi, chủ duyệt 2026-12-10).
- `parseAmount`: câu giả định cách đọc số giữ dấu âm ("-400.000" được hiểu là -400000).
- `sync-lib` chỉ chép vào mỗi skill những lib nó import; gói ZIP không còn mã thừa.
- Failure Ledger: AKT-F-005, AKT-F-006, AKT-F-007.

## [0.1.0-p0] — 2026-12-10 (pre-release trên GitHub)
### Thêm
- Khung repo, chuẩn skill, registry 100 skill có chấm điểm (`catalog/skills.json`), 10 pack, harness kiểm thử, Evidence Ledger, Failure Ledger, đóng gói ZIP tái lập.
- Ba skill L2 (đường script): `invoice-reader` (#001), `bank-reconciliation` (#052), `tet-gift-box-builder` (#033). 34 ca kiểm thử, tất cả ca critical đạt. invoice-reader xuất `ket-qua.xlsx` (writer không dependency, đã mở thử bằng Excel).
- Failure Ledger: 4 lỗi tìm thấy và đã sửa trong Phase 0 (AKT-F-001…004), mỗi lỗi có test chống tái phát.
- Nghiên cứu: 65 nguồn (source registry), 42 JTBD (desk research, chưa phỏng vấn), capability audit 9 repo Bizcity, gap analysis.
### Quyết định đã duyệt (2026-12-10)
- ADR-0004: thêm 3 skill bán lẻ (#101–#103), gộp 3 skill trùng việc, đổi phase COD.
- ADR-0005: giấy phép MIT.
### Giới hạn đã biết
- Chưa kiểm thử qua giao diện Claude/ChatGPT; chưa có chuyên gia duyệt; chưa đo thời gian tiết kiệm; chưa có connector.
