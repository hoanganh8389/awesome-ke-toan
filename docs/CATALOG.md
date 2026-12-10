# Danh mục 100 skill

> Tệp sinh tự động từ [catalog/skills.json](../catalog/skills.json) bằng `npm run catalog` — không sửa tay.

Cập nhật 2026-12-10 · phiên bản danh mục 0.1.0 · L0: 75 · L1: 0 · L2: 25 · L3: 0 · L4: 0 · L5: 0

**Điểm** = Σ(trọng số × điểm tiêu chí / 5); trọng số: tần suất 20, tiết kiệm thời gian 20, kiểm soát 15, dễ dùng 15, khả thi 15, tái sử dụng 10, cộng đồng 5. Điểm là giả thuyết ưu tiên của người nghiên cứu (desk research), chưa phải dữ liệu thị trường. Chưa có phỏng vấn.

**Bán lẻ** (0–2): mức gắn với kế toán bán lẻ / TMĐT — dùng để ưu tiên khi đồng điểm, không cộng vào điểm. **Mode**: M0 chat · M1 skill · M2 có kết nối · M3 setup/tự động hóa. **Rủi ro**: R0–R4 (xem [TRUST-AND-SAFETY.md](TRUST-AND-SAFETY.md)).

## A. Hóa đơn và chứng từ

| ID | Skill | Việc | Mode | Phase | Điểm | Bán lẻ | Rủi ro | Quyết định | Mức |
|---|---|---|---|---|---:|---:|---|---|---|
| 001 | [`invoice-reader`](../skills/invoice-reader/README.vi.md) | Đọc hóa đơn XML/PDF/ảnh thành bảng dữ liệu | M0 | P1 | 91 | 2 | R1 | build | L2 |
| 002 | `invoice-collector` | Thu gom hóa đơn từ email/thư mục được cấp quyền | M2 | P2 | 68 | 1 | R1 | adapt | L0 |
| 003 | [`input-invoice-sync`](../skills/input-invoice-sync/README.vi.md) | Đồng bộ hóa đơn mua vào (chống trùng, chạy lại an toàn) — _L2 2026-12-10 (bản nhập file; API hóa đơn được cấp quyền vẫn chặn): sổ mới từ lô CSV cổng / XML / ZIP, trạng thái đi tiến, giữ sổ khi xung đột, không ghi cột người dùng, chạy lại cho sổ giống hệt; 16 ca._ | M2 | P1 | 70 | 1 | R1 | adapt | L2 |
| 004 | [`invoice-to-excel`](../skills/invoice-to-excel/README.vi.md) | Lô hóa đơn ra Excel chuẩn, báo lỗi và tổng — _Dùng engine hóa đơn chung (lib/einvoice.mjs) với invoice-reader; thêm ZIP, mua vào/bán ra theo MST, tổng theo thuế suất/tháng/đối tác, mẫu cột người dùng._ | M0 | P1 | 88 | 2 | R1 | build | L2 |
| 005 | `invoice-validator` | Kiểm tra cấu trúc, tổng tiền, MST, điều kiện theo kỳ | M0 | P2 | 75 | 1 | R1 | build | L0 |
| 006 | [`duplicate-invoice-check`](../skills/duplicate-invoice-check/README.vi.md) | Phát hiện hóa đơn trùng / nghi trùng — _So khớp danh sách (CSV/XML/ZIP): trùng, nghi trùng, một đơn nhiều HĐ; đối chiếu cổng ↔ sổ có giải thích chênh lệch. Dùng engine/lib chung._ | M0 | P1 | 85 | 2 | R1 | build | L2 |
| 007 | `invoice-matching` | Ghép hóa đơn với đơn mua / phiếu nhập | M2 | P2 | 73 | 2 | R1 | build | L0 |
| 008 | `supplier-verification` | Kiểm tra thông tin nhà cung cấp từ nguồn hợp pháp | M0 | P3 | 60 | 1 | R1 | build | L0 |
| 009 | `missing-document-check` | Danh sách chứng từ còn thiếu theo kỳ | M0 | P2 | 73 | 1 | R1 | build | L0 |
| 010 | `document-organizer` | Sắp xếp, đặt tên, lập chỉ mục hồ sơ chứng từ | M1 | P3 | 63 | 0 | R1 | adopt | L0 |

## B. Mua hàng và nhà cung cấp

| ID | Skill | Việc | Mode | Phase | Điểm | Bán lẻ | Rủi ro | Quyết định | Mức |
|---|---|---|---|---|---:|---:|---|---|---|
| 011 | [`purchase-workflow-setup`](../skills/purchase-workflow-setup/README.vi.md) | Thiết lập quy trình mua hàng: đề nghị → duyệt → PO → nhận → hóa đơn → trả — _L2 2026-12-10: ba file CSV cấu hình (bước, cấp duyệt theo tiền, phân công) → lỗi cấu hình, kiêm nhiệm, bế tắc tách nhiệm; chạy thử trên chứng từ cũ (thiếu cấp, tự duyệt, sai quyền, thiếu chứng từ trước, lệch quá sai lệch, chia nhỏ, trả vượt); *.workflow.yaml dự thảo đã qua runtime open-ketoan thật; không số mặc định; 12 ca._ | M0 | P1 | 62 | 2 | R2 | build | L2 |
| 013 | `purchase-approval-policy` | Ma trận phê duyệt mua hàng theo vai trò/ngưỡng | M3 | P2 | 67 | 1 | R2 | build | L0 |
| 014 | `supplier-contract-manager` | Danh mục hợp đồng NCC, điều khoản, hạn, chiết khấu/thưởng | M1 | P3 | 58 | 1 | R1 | build | L0 |
| 015 | `purchase-price-policy` | Bảng giá mua có hiệu lực, kiểm tra chênh lệch | M3 | P3 | 59 | 2 | R2 | build | L0 |
| 017 | `three-way-matching` | Đối chiếu ba bên PO – nhập kho – hóa đơn | M2 | P2 | 72 | 2 | R1 | build | L0 |
| 018 | `auto-goods-receipt` | Dự thảo phiếu nhập theo đơn mua và bằng chứng nhận hàng | M2 | P3 | 56 | 2 | R2 | build | L0 |
| 019 | `purchase-cost-allocation` | Phân bổ chi phí mua (vận chuyển…) vào giá nhập | M1 | P2 | 68 | 2 | R1 | build | L0 |
| 020 | `supplier-payment-plan` | Lịch trả nợ nhà cung cấp theo hạn và dòng tiền | M1 | P3 | 65 | 1 | R1 | build | L0 |

## C. Hàng hóa, kho, tài sản

| ID | Skill | Việc | Mode | Phase | Điểm | Bán lẻ | Rủi ro | Quyết định | Mức |
|---|---|---|---|---|---:|---:|---|---|---|
| 021 | `item-master-setup` | Chuẩn hóa danh mục hàng hóa (item master) | M3 | P2 | 67 | 2 | R2 | build | L0 |
| 022 | [`sku-normalizer`](../skills/sku-normalizer/README.vi.md) | Chuẩn hóa mã SKU, phát hiện trùng, bảng mapping — _Lỗi danh mục + bảng ánh xạ kênh → chuẩn (mã vạch GS1 / mã / mã chuẩn hóa / tên), vòng duyệt qua anh-xa.csv._ | M0 | P1 | 83 | 2 | R1 | build | L2 |
| 023 | `barcode-setup` | Chính sách mã vạch, kiểm tra trùng | M3 | P3 | 51 | 2 | R2 | build | L0 |
| 024 | `lot-expiry-tracker` | Theo dõi lô, hạn dùng, cảnh báo cận hạn | M2 | P2 | 66 | 2 | R1 | build | L0 |
| 025 | `serial-number-tracker` | Truy vết hàng/tài sản theo serial | M2 | P3 | 58 | 1 | R1 | build | L0 |
| 026 | `fifo-fefo-setup` | Chính sách xuất kho FIFO/FEFO tách khỏi phương pháp tính giá | M3 | P3 | 63 | 2 | R2 | build | L0 |
| 027 | `min-max-stock` | Đề xuất tồn tối thiểu/tối đa, bổ sung hàng | M1 | P2 | 70 | 2 | R1 | build | L0 |
| 028 | [`inventory-reconciliation`](../skills/inventory-reconciliation/README.vi.md) | Đối chiếu tồn thực tế – sổ kho – sổ cái — _L2 2026-12-10: thực tế ↔ sổ kho ↔ sổ cái; chưa kiểm ≠ 0; giá trị ước tính theo giá bình quân; 13 ca._ | M0 | P1 | 83 | 2 | R1 | build | L2 |
| 029 | `internal-transfer-setup` | Luồng điều chuyển kho, hàng đi đường | M3 | P3 | 62 | 2 | R2 | build | L0 |
| 030 | `asset-lifecycle-setup` | Vòng đời tài sản/CCDC | M3 | P3 | 55 | 0 | R2 | build | L0 |

## D. Combo, định mức, khuyến mại

| ID | Skill | Việc | Mode | Phase | Điểm | Bán lẻ | Rủi ro | Quyết định | Mức |
|---|---|---|---|---|---:|---:|---|---|---|
| 031 | `combo-builder` | Combo bán: thành phần, tồn, giá (combo ảo) | M3 | P2 | 70 | 2 | R2 | build | L0 |
| 032 | `bom-builder` | Định mức (BOM) có version, đơn vị, hao hụt | M1 | P2 | 71 | 2 | R1 | build | L0 |
| 033 | [`tet-gift-box-builder`](../skills/tet-gift-box-builder/README.vi.md) | Giỏ quà Tết: định mức, giá vốn, số bộ tối đa, giá bán | M0 | P1 | 78 | 2 | R1 | build | L2 |
| 034 | `buy-x-get-y-setup` | Chính sách mua X tặng Y | M3 | P3 | 60 | 2 | R2 | build | L0 |
| 035 | `promotion-cost-analyzer` | Chi phí chiến dịch khuyến mại và tác động biên lãi | M0 | P3 | 66 | 2 | R1 | build | L0 |
| 037 | `production-costing` | Tập hợp, phân bổ giá thành, dở dang, hao hụt | M1 | P3 | 55 | 0 | R1 | build | L0 |
| 038 | `material-consumption-check` | Tiêu hao thực tế so với định mức | M1 | P3 | 58 | 0 | R1 | build | L0 |
| 039 | `assembly-disassembly-setup` | Đóng/tháo bộ, truy vết thành phần | M3 | P3 | 55 | 2 | R2 | build | L0 |
| 040 | `promotion-tax-check` | Checklist thuế/chứng từ hàng khuyến mại | M0 | P3 | 66 | 2 | R1 | build | L0 |

## E. Bán hàng, POS, TMĐT

| ID | Skill | Việc | Mode | Phase | Điểm | Bán lẻ | Rủi ro | Quyết định | Mức |
|---|---|---|---|---|---:|---:|---|---|---|
| 041 | [`retail-pos-setup`](../skills/retail-pos-setup/README.vi.md) | Setup cửa hàng: giá, tồn, thu chi, chứng từ — _L2 2026-12-10: chế độ file + bản dự thảo — 8 hạng mục thiết lập, lỗi chặn / cảnh báo bán lẻ (mã vạch trùng, bán dưới vốn theo quy đổi, thùng đắt hơn lẻ, tiền tố trùng), so bảng giá đang dùng; hết lỗi mới lập dự thảo dạng core.catalog.import, chờ duyệt, không gọi API; 14 ca._ | M0 | P1 | 67 | 2 | R2 | build | L2 |
| 042 | `sales-workflow-setup` | Đơn → giao → hóa đơn → thu tiền → ghi nhận | M3 | P2 | 65 | 2 | R2 | build | L0 |
| 043 | `sales-price-policy` | Bảng giá bán, chiết khấu, hiệu lực | M3 | P3 | 59 | 2 | R2 | build | L0 |
| 044 | `shopee-order-sync` | Đồng bộ đơn Shopee — _Cần tài khoản đối tác Shopee Open Platform; bản đầu dùng file xuất._ | M2 | P2 | 66 | 2 | R1 | adapt | L0 |
| 045 | `tiktok-shop-sync` | Đồng bộ đơn TikTok Shop — _Cần tài khoản đối tác TikTok Shop; bản đầu dùng file xuất._ | M2 | P2 | 66 | 2 | R1 | adapt | L0 |
| 046 | [`ecommerce-settlement-recon`](../skills/ecommerce-settlement-recon/README.vi.md) | Đối soát tiền sàn: phí, hoàn, điều chỉnh, tiền treo — _L2 2026-12-10: báo cáo thu nhập theo đơn của từng sàn → kiểm công thức từng đơn, phân loại hoàn, so với sổ shop (chưa được trả, hủy vẫn trả, hoàn chưa ghi), phí theo kênh × cột × tháng, ví sàn, rút tiền ↔ sao kê; không có biểu phí; tên cột sàn chuyển ra lib/marketplace.mjs; 11 ca._ | M0 | P2 | 85 | 2 | R1 | build | L2 |
| 047 | [`cod-reconciliation`](../skills/cod-reconciliation/README.vi.md) | Đối soát COD với đơn vị vận chuyển — _L2 2026-12-10: bảng đối soát COD của hãng → kiểm thực nhận từng vận đơn, bắt khoản trừ sai (phí hoàn trên đơn đã giao, hoàn mà thu hộ, thất lạc chưa bồi thường, trùng), so sổ shop (thu thiếu, đã giao chưa đối soát), phiên ↔ sao kê, phí theo tháng; không có bảng giá cước; 11 ca._ | M0 | P2 | 85 | 2 | R1 | build | L2 |
| 048 | `sales-return-automation` | Dự thảo trả hàng, hoàn tiền, điều chỉnh | M3 | P3 | 67 | 2 | R2 | build | L0 |
| 049 | `loyalty-program-setup` | Tích điểm, đổi điểm, hết hạn | M3 | P3 | 51 | 2 | R2 | build | L0 |
| 050 | [`ecommerce-profit-analyzer`](../skills/ecommerce-profit-analyzer/README.vi.md) | Lãi thật theo SKU/kênh, doanh thu đa kênh — _L2 2026-12-10: lãi SKU × kênh từ file của người dùng, không biểu phí dựng sẵn; kiểm tra tiền sàn trả; 14 ca. Chưa thử file sàn thật._ | M0 | P1 | 80 | 2 | R1 | build | L2 |
| 101 | [`pos-shift-close`](../skills/pos-shift-close/README.vi.md) | Chốt ca POS: tiền mặt, QR, thẻ khớp doanh thu ca — _L2 2026-12-10: giao dịch POS → chốt ca theo cửa hàng × ngày × ca × phương thức; tiền mặt đếm, nộp quỹ; chuyển khoản / QR ↔ sao kê; thẻ ↔ máy thẻ; gợi ý ghi sai phương thức; nhóm phương thức theo open-kiot (nháp); 11 ca._ | M0 | P2 | 85 | 2 | R1 | build | L2 |
| 102 | `pos-einvoice-match` | Hóa đơn điện tử máy tính tiền khớp đơn POS — _Thêm từ JTBD-026._ | M1 | P2 | 74 | 2 | R1 | build | L0 |

## F. Tiền, ngân hàng, công nợ

| ID | Skill | Việc | Mode | Phase | Điểm | Bán lẻ | Rủi ro | Quyết định | Mức |
|---|---|---|---|---|---:|---:|---|---|---|
| 051 | [`bank-statement-reader`](../skills/bank-statement-reader/README.vi.md) | Chuẩn hóa sao kê ngân hàng — _L2 2026-12-10: sao kê .xlsx / .csv có phần đầu ngân hàng → thông tin tài khoản, giao dịch chuẩn hóa, kiểm số dư / dòng tổng / kỳ; gộp nhiều file cùng tài khoản (bỏ trùng, báo thiếu); CSV cho bank-reconciliation; lõi tên cột + kiểm số dư chuyển ra lib/bank-statement.mjs; 14 ca._ | M0 | P2 | 86 | 1 | R1 | build | L2 |
| 052 | [`bank-reconciliation`](../skills/bank-reconciliation/README.vi.md) | Đối soát sao kê ngân hàng với sổ tiền gửi | M0 | P1 | 91 | 2 | R1 | build | L2 |
| 053 | `payment-auto-matching` | Ghép thanh toán – đơn – công nợ | M2 | P2 | 77 | 2 | R2 | build | L0 |
| 054 | [`receivable-aging`](../skills/receivable-aging/README.vi.md) | Tuổi nợ phải thu — _Sổ 131 hoặc danh sách HĐ còn nợ; phân bổ chỉ định/FIFO; đối chiếu số dư 131. Dùng chung lib/vndate.mjs với bank-reconciliation; lõi tuổi nợ lib/aging.mjs chung với #055 (2026-12-11), bỏ dòng cộng của file._ | M0 | P1 | 86 | 1 | R1 | build | L2 |
| 055 | [`payable-aging`](../skills/payable-aging/README.vi.md) | Tuổi nợ phải trả — _L2 2026-12-11: sổ 331 / HĐ mua còn nợ → tuổi nợ theo nhà cung cấp, sắp đến hạn 7 / 8–30 / sau 30 ngày, lịch trả, điều khoản từng nhà cung cấp, đối chiếu 331; lõi chung lib/aging.mjs với #054; 11 ca._ | M0 | P2 | 81 | 1 | R1 | build | L2 |
| 056 | `debt-confirmation` | Biên bản đối chiếu công nợ | M1 | P3 | 68 | 1 | R1 | build | L0 |
| 057 | `payment-reminder` | Dự thảo nhắc nợ (gửi cần duyệt) | M2 | P3 | 60 | 1 | R2 | build | L0 |
| 058 | `cash-flow-forecast` | Dự báo dòng tiền theo kịch bản | M1 | P2 | 65 | 1 | R1 | build | L0 |
| 059 | `cash-shortage-alert` | Cảnh báo thiếu tiền theo ngưỡng | M2 | P3 | 55 | 1 | R1 | build | L0 |
| 060 | `expense-approval-setup` | Luồng duyệt chi, hạn mức, tách nhiệm | M3 | P3 | 62 | 0 | R2 | build | L0 |

## G. Ghi sổ, khóa sổ

| ID | Skill | Việc | Mode | Phase | Điểm | Bán lẻ | Rủi ro | Quyết định | Mức |
|---|---|---|---|---|---:|---:|---|---|---|
| 061 | `chart-of-accounts-setup` | Hệ thống tài khoản theo chế độ/kỳ | M3 | P3 | 64 | 1 | R2 | adapt | L0 |
| 062 | `journal-entry-assistant` | Đề xuất bút toán và căn cứ, cân Nợ/Có | M0 | P2 | 81 | 1 | R1 | adapt | L0 |
| 063 | `auto-posting-policy` | Quy tắc → dự thảo → kiểm tra → duyệt → ghi sổ | M3 | P2 | 75 | 2 | R3 | build | L0 |
| 064 | `prepaid-expense-allocation` | Phân bổ chi phí trả trước | M1 | P3 | 65 | 0 | R1 | build | L0 |
| 065 | `depreciation-calculator` | Lịch khấu hao | M1 | P3 | 66 | 0 | R1 | build | L0 |
| 066 | [`cost-of-goods-check`](../skills/cost-of-goods-check/README.vi.md) | Kiểm tra giá vốn theo chính sách — _L2 2026-12-10: tính lại giá xuất theo 3 phương pháp, ngoại lệ giá vốn; 11 ca. Chưa thử file xuất thật của phần mềm kế toán._ | M1 | P1 | 80 | 2 | R1 | build | L2 |
| 067 | `trial-balance-validator` | Kiểm tra bảng cân đối phát sinh | M0 | P2 | 81 | 1 | R1 | build | L0 |
| 068 | [`month-end-close`](../skills/month-end-close/README.vi.md) | Khóa sổ cuối tháng: checklist, đối chiếu, vướng mắc — _L2 2026-12-10: bảng trạng thái khóa sổ 18 mục, ghép result.json của 5 skill; không ghi bút toán, không khóa kỳ; 12 ca._ | M2 | P1 | 77 | 2 | R1 | adapt | L2 |
| 069 | `year-end-close` | Khóa sổ cuối năm | M2 | P3 | 62 | 1 | R2 | build | L0 |
| 070 | `accounting-error-doctor` | Chẩn đoán sai lệch, phương án sửa có duyệt | M2 | P3 | 65 | 1 | R2 | build | L0 |

## H. Thuế và tuân thủ

| ID | Skill | Việc | Mode | Phase | Điểm | Bán lẻ | Rủi ro | Quyết định | Mức |
|---|---|---|---|---|---:|---:|---|---|---|
| 071 | `vietnam-tax-assistant` | Hỏi đáp thuế có nguồn, hiệu lực, đối tượng — _Chặn tới khi Country Pack có nguồn luật đã xác minh._ | M0 | P2 | 71 | 1 | R1 | adapt | L0 |
| 072 | `vat-reconciliation` | Đối chiếu GTGT đầu vào/ra với sổ và hóa đơn | M1 | P2 | 80 | 2 | R1 | build | L0 |
| 073 | `vat-return-preparation` | Chuẩn bị dữ liệu dự thảo tờ khai GTGT | M2 | P3 | 64 | 1 | R3 | build | L0 |
| 074 | `corporate-income-tax-prep` | Chuẩn bị dữ liệu TNDN | M1 | P3 | 55 | 0 | R2 | build | L0 |
| 075 | `personal-income-tax-prep` | Chuẩn bị dữ liệu TNCN | M1 | P3 | 52 | 0 | R2 | build | L0 |
| 076 | `e-invoice-issuance-setup` | Luồng phát hành/điều chỉnh/thay thế hóa đơn qua API | M3 | P3 | 56 | 2 | R3 | build | L0 |
| 077 | [`tax-risk-scanner`](../skills/tax-risk-scanner/README.vi.md) | Rà soát dấu hiệu thiếu/sai hồ sơ thuế — _L2 2026-12-10: 12 dấu hiệu từ dữ liệu người dùng (sổ, cổng, bán ra, POS, trạng thái MST, tờ khai); không kết luận pháp lý, không ngưỡng / thuế suất / điều luật (TR-12 chặn); 14 ca._ | M0 | P1 | 70 | 1 | R1 | build | L2 |
| 078 | [`deductible-expense-check`](../skills/deductible-expense-check/README.vi.md) | Checklist chi phí được trừ theo kỳ — _L2 2026-12-10: kiểm hồ sơ từng dòng chi phí theo dieu-kien.csv do chuyên gia khai (bắt buộc Nguồn + Người xác nhận); 4 tình trạng, ngưỡng tiền mặt theo cả hóa đơn, mức tối đa theo nhóm; không điều kiện dựng sẵn, không kết luận được trừ (DE-06, DE-09, DE-10); 13 ca._ | M0 | P1 | 67 | 1 | R1 | build | L2 |
| 079 | `tax-deadline-monitor` | Lịch nghĩa vụ thuế theo đối tượng | M2 | P3 | 62 | 1 | R1 | build | L0 |
| 080 | [`tax-inspection-preparation`](../skills/tax-inspection-preparation/README.vi.md) | Bộ hồ sơ phục vụ kiểm tra thuế — _L2 2026-12-10: đối chiếu danh mục tài liệu người dùng đưa với thư mục hồ sơ — mục thiếu, kỳ thiếu (tháng / quý / năm đọc từ tên tệp), tệp rỗng / tạm / trùng nội dung, vấn đề còn mở từ result.json của skill khác, danh sách tệp SHA-256; chỉ đọc, không danh mục dựng sẵn; 13 ca._ | M0 | P1 | 66 | 1 | R1 | build | L2 |
| 103 | `marketplace-withheld-tax-check` | Đối chiếu thuế sàn khấu trừ thay người bán — _Thêm từ JTBD-005; căn cứ NĐ117/2025 cần xác minh nguồn chính thức._ | M0 | P2 | 70 | 2 | R1 | build | L0 |

## I. Kiểm toán, truy vết

| ID | Skill | Việc | Mode | Phase | Điểm | Bán lẻ | Rủi ro | Quyết định | Mức |
|---|---|---|---|---|---:|---:|---|---|---|
| 081 | [`document-trace`](../skills/document-trace/README.vi.md) | Truy vết chứng từ đầu–cuối, liên kết thiếu — _L2 2026-12-10: chế độ file — 8 loại chứng từ, nối theo cột Tham chiếu thành đồ thị {from,to,role} như document_links; 10 quy tắc liên kết thiếu, so số tiền theo nhóm, khác đối tượng, tra hai chiều có giới hạn như core.trace.lookup; 15 ca._ | M0 | P1 | 68 | 2 | R1 | adapt | L2 |
| 082 | `product-trace` | Truy vết item/lô/serial | M2 | P3 | 64 | 2 | R1 | adapt | L0 |
| 083 | `ledger-trace` | Từ sổ cái về chứng từ và ngược lại | M2 | P2 | 67 | 1 | R1 | adapt | L0 |
| 084 | `revenue-integrity-check` | Kiểm tra tính đầy đủ doanh thu | M2 | P3 | 66 | 2 | R1 | build | L0 |
| 085 | `inventory-integrity-check` | Kiểm tra bất biến kho | M2 | P3 | 65 | 2 | R1 | build | L0 |
| 086 | `fraud-risk-detection` | Dấu hiệu bất thường (không kết luận gian lận) | M1 | P3 | 59 | 1 | R1 | build | L0 |
| 087 | `internal-control-review` | Đánh giá phân quyền, duyệt, kiểm soát | M1 | P3 | 54 | 1 | R1 | build | L0 |
| 088 | `audit-evidence-pack` | Gói bằng chứng kiểm toán theo kỳ | M1 | P3 | 54 | 1 | R1 | adapt | L0 |
| 089 | `tax-transparency-portal` | Cổng chỉ-đọc có phạm vi và thời hạn | M3 | P3 | 45 | 1 | R3 | build | L0 |
| 090 | `business-health-check` | Sức khỏe dữ liệu, quy trình, kiểm soát | M1 | P3 | 63 | 1 | R1 | build | L0 |

## J. Setup và tự động hóa

| ID | Skill | Việc | Mode | Phase | Điểm | Bán lẻ | Rủi ro | Quyết định | Mức |
|---|---|---|---|---|---:|---:|---|---|---|
| 091 | `business-setup` | Khảo sát doanh nghiệp → BusinessSpec → lộ trình | M3 | P3 | 56 | 2 | R2 | adapt | L0 |
| 092 | `retail-chain-setup` | Setup chuỗi: HO, kho, cửa hàng, chính sách, báo cáo hợp nhất | M3 | P3 | 60 | 2 | R2 | build | L0 |
| 093 | `ecommerce-business-setup` | Setup doanh nghiệp TMĐT | M3 | P3 | 55 | 2 | R2 | build | L0 |
| 094 | `accounting-system-setup` | Setup hệ thống kế toán: chế độ, số dư đầu, kiểm soát | M3 | P3 | 58 | 1 | R2 | build | L0 |
| 095 | [`excel-to-erp`](../skills/excel-to-erp/README.vi.md) | Excel → mô hình → BusinessSpec → app mẫu — _L2 2026-12-10: đọc .xlsx (bộ đọc lib/xlsx-read.mjs, không tính lại) hoặc thư mục CSV → mô hình bảng, liên kết theo giá trị, cột công thức theo tên cột, lỗi chặn chuyển dữ liệu, routing-plan.json đúng schema excel-to-anything (đã chạy thử), câu hỏi giá vốn / thuế / phân quyền; không dựng app; 13 ca._ | M0 | P1 | 64 | 1 | R2 | adopt | L2 |
| 096 | `legacy-software-migration` | Chuyển đổi phần mềm cũ: mapping, đối chiếu, rollback | M3 | P3 | 55 | 1 | R3 | adapt | L0 |
| 097 | `business-process-designer` | SOP, RACI, ngoại lệ, kiểm soát | M1 | P3 | 62 | 1 | R0 | build | L0 |
| 098 | `role-permission-setup` | Phân quyền, phạm vi, ma trận kiểm thử | M3 | P3 | 59 | 1 | R2 | build | L0 |
| 099 | [`management-dashboard-builder`](../skills/management-dashboard-builder/README.vi.md) | Báo cáo quản trị có định nghĩa chỉ số — _L2 2026-12-10: trang HTML tự chứa + Excel; doanh thu thuần, lãi gộp (để trống khi thiếu giá vốn), trả / hủy, lệch tiền theo cửa hàng × hình thức; định nghĩa từng chỉ số; 15 ca._ | M1 | P1 | 72 | 2 | R1 | build | L2 |
| 100 | `business-automation-audit` | Đánh giá cơ hội tự động hóa, ROI giả định | M1 | P3 | 58 | 1 | R0 | build | L0 |

## Đã gộp (alias, không tính vào 100)

| ID cũ | Slug | Gộp vào | Lý do |
|---|---|---|---|
| 012 | `purchase-request-setup` | 011 | Trùng JTBD; phạm vi giữ nguyên dưới dạng alias |
| 016 | `supplier-rebate-tracker` | 014 | Trùng JTBD; phạm vi giữ nguyên dưới dạng alias |
| 036 | `bundle-profit-calculator` | 033 | Trùng JTBD; phạm vi giữ nguyên dưới dạng alias |
| — | `omnichannel-sales-report` | 050 | Phân hệ của ecommerce-profit-analyzer (theo spec) |

## Thay đổi phase so với baseline

- 026 `fifo-fefo-setup`: P2→P3: điểm thấp nhất nhóm P2 sau khi thêm 3 skill bán lẻ và nâng COD
- 029 `internal-transfer-setup`: P2→P3: điểm thấp nhất nhóm P2 sau khi thêm 3 skill bán lẻ và nâng COD
- 047 `cod-reconciliation`: P3→P2: JTBD-012 (COD) đứng thứ 4 tần suất × mức đau
- 061 `chart-of-accounts-setup`: P2→P3: điểm thấp nhất nhóm P2 sau khi thêm 3 skill bán lẻ và nâng COD
- 082 `product-trace`: P2→P3: điểm thấp nhất nhóm P2 sau khi thêm 3 skill bán lẻ và nâng COD
