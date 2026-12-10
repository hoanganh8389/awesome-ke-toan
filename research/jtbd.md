# JTBD map — kế toán bán lẻ / TMĐT Việt Nam (desk research, 2026-12-10)

Phạm vi: chuỗi bán lẻ, POS, sàn TMĐT (Shopee / TikTok Shop / Lazada), COD, kho, giá vốn, hóa đơn điện tử, đối soát ngân hàng, thuế GTGT, hộ kinh doanh.

**Phương pháp và giới hạn**
- Chỉ desk research từ nguồn công khai. **Không có phỏng vấn nào**; không có trích dẫn người dùng nào là thật trừ khi ghi nguồn.
- Phần lớn nguồn là blog của nhà cung cấp phần mềm (MISA, Sapo, BigSeller), trường đào tạo (Kế toán Lê Ánh), báo (VCCI, VOV, CafeF) và Q&A pháp luật (thuvienphapluat). Đây là nguồn có động cơ bán hàng: dùng làm *bằng chứng rằng vấn đề tồn tại*, không phải số đo tần suất.
- Không tìm được nội dung webketoan.com qua công cụ tìm kiếm (không có kết quả). Không có số liệu "thời gian tiêu tốn" định lượng nào trong nguồn; mọi đánh giá "tốn thời gian" là định tính.
- Văn bản pháp luật năm 2026 (NĐ 68/2026, NĐ 252/2026, NĐ 254/2026, TT 91/2026, TT 152/2025) được nêu **theo lời nguồn thứ cấp**, chưa đối chiếu bản gốc Công báo. Một số nguồn mâu thuẫn nhau về ngưỡng doanh thu (200 tr / 500 tr / 1 tỷ / 3 tỷ). Skill nào dựa vào ngưỡng phải tham số hoá, không hard-code.
- `evidence: hypothesis` = suy luận nghiệp vụ, chưa có nguồn trực tiếp.

**Thang rủi ro dùng ở đây**
- R0: chỉ đọc / tra cứu / báo cáo nội bộ.
- R1: tạo bản nháp, bảng đối chiếu, gợi ý; người duyệt trước khi dùng.
- R2: ghi / sửa sổ sách, chứng từ kế toán nội bộ (đảo được).
- R3: phát hành ra ngoài khó đảo: xuất / điều chỉnh / thay thế hóa đơn, nộp tờ khai, gửi 04/SS-HĐĐT.
- R4: di chuyển tiền, cam kết pháp lý, quyết toán, xử lý vi phạm.

**Vai trò**: ke-toan-vien | ke-toan-truong | chu-shop (hộ / shop online nhỏ) | chu-chuoi (chủ chuỗi cửa hàng) | dich-vu-ke-toan (công ty dịch vụ làm cho nhiều khách) | setup-expert (người dựng hệ thống / tích hợp).

---

## Danh mục nguồn (key → URL)

| Key | Nguồn |
|---|---|
| S1 | VCCI — Sàn TMĐT nộp thuế thay hộ kinh doanh từ 1/7: https://www.vcci.com.vn/tin-tuc/san-giao-dich-thuong-mai-dien-tu-nop-thue-thay-cho-ho-kinh-doanh-tu-ngay-1-7 |
| S2 | MISA AMIS — NĐ 117/2025: https://amis.misa.vn/228691/moi-nghi-dinh-117-2025/ |
| S3 | VnEconomy — giao dịch TMĐT bị hủy / trả lại được bù trừ thuế từ 1/7 (chỉ tiêu đề): https://vneconomy.vn/cac-giao-dich-thuong-mai-dien-tu-bi-huy-tra-lai-duoc-bu-tru-thue-tu-ngay-1-7.htm |
| S4 | Thư viện pháp luật — Bỏ thuế khoán 2026, hộ KD chuẩn bị gì: https://thuvienphapluat.vn/ma-so-thue/phap-luat-thue/bo-thue-khoan-2026-ho-kinh-doanh-phai-chuan-bi-nhung-gi-433724-212436.html |
| S5 | Sapo — Bỏ thuế khoán: https://www.sapo.vn/blog/thue-khoan-ho-kinh-doanh |
| S6 | Sapo — Đối soát thuế Shopee, TikTok Shop và xử lý chênh lệch: https://www.sapo.vn/blog/doi-soat-thue-shopee-tiktok-shop |
| S7 | Kế toán Lê Ánh — Phí sàn, voucher, trợ giá, khoản khấu trừ: https://ketoanleanh.edu.vn/hoi-dap/co-huong-dan-xu-ly-phi-san-voucher-tro-gia-va-cac-khoan-khau-tru-khong |
| S8 | Kế toán Lê Ánh — Đơn hoàn, hủy, hoàn tiền hạch toán và đối soát: https://ketoanleanh.edu.vn/hoi-dap/don-hoan-huy-hoan-tien-duoc-hach-toan-va-doi-soat-nhu-the-nao |
| S9 | Kế toán Lê Ánh — Khóa học kế toán Shopee (quy trình đơn → doanh thu → phí → tiền Shopee trả → sao kê; chốt đối soát quanh ngày 20 tháng sau — theo đoạn trích kết quả tìm kiếm, chưa đọc toàn văn): https://ketoanleanh.edu.vn/kinh-nghiem-ke-toan/khoa-hoc-ke-toan-shopee.html |
| S10 | MISA eShop — Xuất Báo cáo thu nhập Shopee: https://www.misaeshop.vn/?p=31599 |
| S11 | BigSeller — Phí sàn Shopee; cột "Phí Giao Dịch" trong báo cáo thu nhập: https://www.bigseller.com/blog/articleDetails/277/danh-sach-phi-san-shopee-nam-2023-nha-ban-hang-nen-biet.htm ; https://www.bigseller.com/blog/articleDetails/1052.htm |
| S12 | Viettel Store — Phí thanh toán Shopee xem theo đơn trong báo cáo thu nhập: https://viettelstore.vn/tin-tuc/phi-thanh-toan-shopee-la-gi-cach-tinh-muc-thu-va-cach-kiem-tra-chi-tiet-cho-nguoi-ban |
| S13 | GHN — Phí cố định Shopee (điều chỉnh từ 01/07/2025): https://ghn.vn/blogs/tip-ban-hang/phi-co-dinh-shopee-la-gi |
| S14 | Intentwise — schema TikTok Shop finance (statements, unsettled transactions): https://docs.intentwise.com/iac-source-data/tiktok-source-data/tiktok-shop-reports/finance-reports |
| S15 | Coupler.io — Export TikTok Shop data (Finance › Statements; cột statement): https://blog.coupler.io/tiktok-shop-export-data/ |
| S16 | GHTK — Đối soát là gì (lịch đối soát T2/T4/T6, trừ phí khỏi COD): https://ghtk.vn/blog/doi-soat-la-gi/ |
| S17 | Sapo — Đối soát vận chuyển (chênh lệch COD tích lũy nhiều tuần): https://www.sapo.vn/blog/doi-soat-van-chuyen-la-gi |
| S18 | MISA — Nhập khẩu sao kê ngân hàng (thu / chi tách file; chỉ thêm mới; chứng từ chưa ghi sổ): https://helpact.misa.vn/?p=72941 |
| S19 | MISA — Kết nối ngân hàng điện tử Vietcombank: https://helpact.misa.vn/?p=2427 |
| S20 | DNSE — Cách đọc sao kê VCB: https://www.dnse.com.vn/hoc/cach-doc-sao-ke-tai-khoan-vcb-chinh-xac-nhat |
| S21 | VietinBank Open Banking — ERP UseCase Sao kê v1.0 (PDF): https://developer.vietinbank.vn/vtb/openbanking/system/files/2025-08/VietinBank_ERP_UseCase_Sao%20k%C3%AA_v1.0.pdf |
| S22 | Thư viện pháp luật — Xử lý sai sót HĐĐT từ máy tính tiền: https://thuvienphapluat.vn/ma-so-thue/phap-luat-thue/cach-xu-ly-sai-sot-hoa-don-dien-tu-tu-may-tinh-tien-359864-212818.html |
| S23 | CafeF — Xử lý HĐĐT từ máy tính tiền bị lập sai (sai hình thức thanh toán; thay thế theo TT 91/2026 Đ10): https://cafef.vn/cach-xu-ly-hoa-don-dien-tu-tu-may-tinh-tien-bi-lap-sai-188260912133043396.chn |
| S24 | LSVN — Lưu ý hộ KD hạn chế sai sót HĐ máy tính tiền: https://lsvn.vn/luu-y-doi-voi-ho-kinh-doanh-nham-han-che-sai-sot-hoa-don-tu-may-tinh-tien-a162084.html |
| S25 | MISA — Sổ chi tiết VTHH bị âm; câu hỏi Tổng hợp tồn kho: https://helpact.misa.vn/kb/lam_the_nao_khi_so_du_tren_so_chi_tiet_vat_tu_hang_hoa_bi_am/ ; https://helpact.misa.vn/?p=107949 |
| S26 | Hàng khuyến mại: TVPL https://thuvienphapluat.vn/hoi-dap-phap-luat/hang-khuyen-mai-co-phai-xuat-hoa-don-khong-138012609.html ; Lê Ánh https://ketoanleanh.edu.vn/kinh-nghiem-ke-toan/cach-viet-hoa-don-dien-tu-hang-khuyen-mai-hang-mau-quang-cao.html ; MISA TT99 https://amis.misa.vn/?p=26063 ; Hỏi đáp BTC https://portal.mof.gov.vn/hoidapcstc/home/cthoidap/162498 |
| S27 | Xuất HĐ đơn sàn: Sapo https://www.sapo.vn/cap-nhat-tinh-nang/xuat-hoa-don-dien-tu-cho-don-hang-san-shopee ; BigSeller 2026 https://www.bigseller.com/blog/articleDetails/shopee-xuat-hoa-don-cho-nguoi-mua.4853.htm ; Sapo đơn hoàn sau xuất HĐ https://www.sapo.vn/blog/don-hang-hoan-sau-khi-xuat-hoa-don-xu-ly-nhu-the-nao |
| S28 | VOV — Thuế TMĐT: những lỗi người bán online dễ mắc, khó gỡ: https://vov.vn/kinh-te/thue-thuong-mai-dien-tu-nhung-loi-nguoi-ban-online-de-mac-kho-go-post1323378.vov |
| S29 | Sapo — Tổng hợp hỏi đáp hội thảo giúp hộ KD kê khai đúng: https://www.sapo.vn/blog/tong-hop-cau-hoi-tra-loi-trong-hoi-thao-giai-phap-giup-ho-kinh-doanh-ke-khai-dung |
| S30 | TT 152/2025 sổ kế toán hộ KD: Sapo https://www.sapo.vn/blog/thong-tu-152-2025-tt-btc ; TVPL 7 mẫu sổ https://thuvienphapluat.vn/hoi-dap-phap-luat/7-mau-so-sach-ke-toan-ho-kinh-doanh-excel-s1a-hkd-s2a-hkd-s2b-hkd-s2c-hkd-s2d-hkd-s2e-hkd-s3a-hkd-n-138083849.html ; VnEconomy https://vneconomy.vn/ho-kinh-doanh-duoi-nguong-chiu-thue-van-phai-ghi-chep-doanh-thu.htm |
| S31 | Rủi ro HĐ đầu vào: meInvoice https://www.meinvoice.vn/tin-tuc/19785/doanh-nghiep-rui-ro-ve-hoa-don ; MISA AMIS https://amis.misa.vn/?p=97514 ; Lê Ánh https://ketoanleanh.edu.vn/kinh-nghiem-ke-toan/hoa-don-cua-doanh-nghiep-bo-tron.html |
| S32 | ĐH Nguyễn Tất Thành — bài giảng kế toán bán lẻ (cuối ca đối chiếu hóa đơn, tích kê; nộp tiền thủ quỹ; kiểm kê quầy): https://repository.ntt.edu.vn/bitstreams/258d8fa9-f9d1-4b1c-b912-35d3939cc0ce/download |
| S33 | VCCI — Người bán online lúng túng xuất HĐ, kê khai, quyết toán; Cục Thuế nói gì: https://www.vcci.com.vn/tin-tuc/nguoi-ban-hang-online-lung-tung-xuat-hoa-don-ke-khai-va-quyet-toan-thue-cuc-thue-noi-gi |
| S34 | Người Quan Sát — Thu thuế hộ KD nhiều sàn: https://nguoiquansat.vn/thu-thue-ra-sao-voi-ho-kinh-doanh-nhieu-san-online-279148.html ; VietnamNet cửa hàng lẫn sàn (chỉ tiêu đề): https://vietnamnet.vn/ban-hang-tai-cua-hang-lan-san-online-ho-kinh-doanh-khai-thue-the-nao-2497559.html |
| S35 | MISA eShop / Sapo phiếu đối soát (tính năng): https://www.sapo.vn/cap-nhat-tinh-nang/dieu-chinh-nghiep-vu-tinh-nang-phieu-doi-soat ; https://www.sapo.vn/cap-nhat-tinh-nang/doi-soat-thue-san-shopee-tiktokshop |

---

## Bố cục file xuất đã tìm được tài liệu (column layouts)

Mức độ chắc chắn thấp hơn mong muốn: **không nguồn công khai nào liệt kê đầy đủ tiêu đề cột của Báo cáo thu nhập Shopee VN hay sao kê Excel của VCB / TCB / MB / ACB.** Dưới đây chỉ ghi những gì có nguồn; skill phải có bước "dò hàng tiêu đề + ánh xạ cột" thay vì giả định layout cố định.

### Shopee VN — Báo cáo thu nhập (Income report)
- Đường xuất: Kênh Người Bán › Tài chính › Doanh thu › (Xem thêm / lọc "Đã thanh toán", chọn tháng) › tải ở cột "Hoạt động" (S10); hoặc Tài chính › Doanh thu › Báo cáo thu nhập › Xuất file (S11).
- Cột được nguồn nêu tên: **"Phí Giao Dịch"** (S11, bài 1052), **"Phí thanh toán"** xem theo từng đơn (S12), **"Phí cố định"** (thấy trong *Báo cáo chi tiết doanh thu*, là file khác với báo cáo thu nhập — S10).
- Có cấp độ theo mã đơn (Order ID) (S9 đoạn trích). Tên cột chính xác "Mã đơn hàng", "Tổng tiền đã thanh toán"… **chưa xác minh**.
- Shopee chốt đối soát / báo cáo thu nhập tháng trước quanh ngày 20 (S9 đoạn trích; cần kiểm lại).
- Thông tin xuất HĐ người mua ẩn sau 30 ngày kể từ khi đơn hoàn thành (S27, BigSeller) → ràng buộc thời hạn cho job xuất HĐ đơn sàn.

### TikTok Shop — Finance › Statements
- Đường xuất: Seller Center › Finance › Statements › Export › tải từ Export history (S15).
- File tải về là Excel nhiều sheet: tổng quan settlement + chi tiết đến SKU (S15, dẫn TikTok Seller University).
- Cột trang Statements (S15): `Statement Date, Statement ID, Settlement Amount, Revenue, Fees, Adjustment, Status, Payout ID, Action`.
- Công thức (S15, blog bên thứ ba): `Total settlement = Net sales + Shipping + Fees + Adjustment`, `Net sales` = gross sales − refunds − seller discounts.
- Trường API / schema (S14, tên dạng snake_case của bên tích hợp, **không phải** tiêu đề Excel tiếng Việt), hữu ích làm danh mục khoản mục cần ánh xạ:
  - statements: `statement_id, statement_time, payment_status, payment_id, settlement_amount, currency, revenue_amount, fee_amount, adjustment_amount, net_sales_amount, shipping_cost_amount`
  - transaction-level: `order_id, adjustment_id, revenue_subtotal_before_discount_amount, revenue_seller_discount_amount, revenue_refund_subtotal_before_discount_amount, revenue_cod_service_fee_amount, shipping_actual_shipping_fee_amount, shipping_customer_paid_shipping_fee_amount, shipping_return_shipping_fee_amount, shipping_platform_shipping_fee_discount_amount, fee_platform_commission_amount, fee_referral_fee_amount, fee_transaction_fee_amount, fee_affiliate_commission_amount, fee_pit_withheld_from_ads_commission_amount, fee_sfp_service_fee_amount, fee_live_specials_fee_amount, fee_bonus_cashback_service_fee_amount, fee_mall_service_fee_amount, tax_vat_amount, …`
- Cảnh báo: tên menu và cột TikTok thay đổi theo thời gian (S15).

### Lazada
- Không tìm được tài liệu cột. → hypothesis.

### Sao kê ngân hàng
- **Vietcombank** (S20, bài hướng dẫn đọc sao kê, không phải đặc tả): `Ngày giao dịch` (ô viết tắt "Ngày GD", kèm `Số CT` — số hệ thống sinh, không tuần tự), `Số tiền ghi có`, `Số tiền ghi nợ`, `Số dư`, `Nội dung chi tiết`, (có thể có) `Swift code`. Số dư ghi cuối mỗi ngày có giao dịch. Nguồn tự mâu thuẫn ở một chỗ → dùng thận trọng.
- **VietinBank** (S21, tài liệu Open Banking ERP): file tổng hợp có số dư đầu kỳ, cuối kỳ, tổng nợ, tổng có; tối đa 50.000 bản ghi / file. Chưa trích được tên cột chi tiết.
- **Techcombank, MB, ACB**: không tìm được tài liệu cột công khai. MB có thư viện API không chính thức (github.com/CookieGMVN/mbbank) — không khuyến nghị dùng cho sản phẩm.
- Kiểm tra tổng chung: `Số dư cuối = Số dư đầu + Tổng ghi có − Tổng ghi nợ` (ebc.com, kết quả tìm kiếm).
- **MISA nhập khẩu sao kê** (S18): phải tải tệp mẫu của MISA (cột bắt buộc có dấu *), chọn sheet và dòng tiêu đề, ánh xạ cột; **không nhập thu và chi trong cùng file**; chỉ thêm mới (sai thì xóa nhập lại); chứng từ nhập vào ở trạng thái *chưa ghi sổ*. MISA AMIS có kết nối trực tiếp VCB (S19), yêu cầu MST khớp.

### Hộ kinh doanh — mẫu sổ TT 152/2025 (thay TT 88/2021, hiệu lực 01/01/2026 theo S30)
- Ký hiệu: S1a-HKD (sổ doanh thu bán hàng hóa, dịch vụ), S2a…S2e-HKD (S2c: sổ chi tiết doanh thu, chi phí; S2d: sổ chi tiết vật liệu, dụng cụ, sản phẩm, hàng hóa), S3a-HKD (S30). Cột chi tiết chưa trích.

---

## JTBD entries

### A. Sàn TMĐT (Shopee / TikTok Shop / Lazada)

**JTBD-001**
- role: ke-toan-vien
- job: Đối soát tiền sàn chuyển về ngân hàng với báo cáo thu nhập theo từng mã đơn
- trigger: Sàn chuyển tiền / chốt báo cáo thu nhập tháng (Shopee quanh ngày 20 tháng sau)
- inputs: Báo cáo thu nhập Shopee, Statements TikTok, báo cáo Lazada; sao kê ngân hàng; danh sách đơn từ phần mềm bán hàng
- current_method: Tải từng file, ghép trong Excel, VLOOKUP theo mã đơn
- frequency: monthly (nhiều shop làm weekly theo lịch rút tiền)
- common_errors: Lấy tiền về ngân hàng làm doanh thu; chỉnh tổng cho khớp thay vì truy từng đơn; sót đơn ở kỳ giao
- desired_outcome: Bảng đối chiếu đơn → doanh thu → phí → tiền sàn trả → sao kê, khoản lệch tách riêng theo đơn
- risk: R1
- automation_feasibility: high
- evidence: S8, S9, S28, S6
- confidence: high

**JTBD-002**
- role: ke-toan-vien
- job: Tách và phân loại phí sàn (cố định, thanh toán / giao dịch, dịch vụ, affiliate, quảng cáo) để hạch toán chi phí
- trigger: Có báo cáo thu nhập / statement kỳ
- inputs: Cột phí trong báo cáo thu nhập; hóa đơn phí dịch vụ sàn xuất cho shop
- current_method: Cộng cột phí bằng Excel, hạch toán một dòng tổng
- frequency: monthly
- common_errors: Gộp phí vào giảm doanh thu; sai thời điểm khi Shopee đổi biểu phí (vd. phí cố định đổi từ 01/07/2025); thiếu hóa đơn phí để đưa vào chi phí
- desired_outcome: Bảng phí theo loại × kỳ, khớp hóa đơn phí sàn, đề xuất bút toán
- risk: R2
- automation_feasibility: high
- evidence: S7, S11, S12, S13, S14
- confidence: medium

**JTBD-003**
- role: ke-toan-vien
- job: Phân biệt voucher shop chịu với voucher / trợ giá sàn chịu để ghi doanh thu đúng
- trigger: Đơn có mã giảm giá, flash sale, trợ giá vận chuyển
- inputs: Chi tiết đơn (giảm giá người bán, giảm giá sàn), statement TikTok (`seller_discount`, `platform_shipping_fee_discount`)
- current_method: Thủ công, thường bỏ qua
- frequency: monthly
- common_errors: Ghi doanh thu theo giá sau toàn bộ voucher → thiếu doanh thu; ghi voucher sàn là chi phí shop
- desired_outcome: Quy tắc ánh xạ cố định từng loại khuyến mại → doanh thu / giảm trừ / chi phí
- risk: R2
- automation_feasibility: medium
- evidence: S7, S14
- confidence: medium

**JTBD-004**
- role: ke-toan-vien
- job: Xử lý đơn hoàn, hủy, hoàn tiền một phần trên sàn (doanh thu, thuế, giá vốn, nhập lại kho)
- trigger: Trạng thái đơn đổi sang hoàn / hủy / refund sau khi đã ghi nhận
- inputs: Báo cáo đơn, lịch sử trạng thái, chứng từ hoàn, phiếu nhập kho hàng hoàn, biên bản tình trạng hàng
- current_method: Theo dõi Excel riêng, điều chỉnh cuối tháng
- frequency: daily (phát sinh) / monthly (chốt)
- common_errors: Xử lý mọi hoàn tiền như nhau; quên điều chỉnh HĐ; quên nhập lại kho; không ghi biên bản hàng hỏng
- desired_outcome: Danh sách đơn hoàn phân loại (hủy trước ghi nhận / trả hàng / hoàn một phần / không trả hàng / sàn đền bù) kèm bút toán và việc cần làm với HĐ, kho
- risk: R2 (R3 nếu kèm điều chỉnh HĐ)
- automation_feasibility: medium
- evidence: S8, S29 (câu 7), S27 (Sapo đơn hoàn sau xuất HĐ), S3
- confidence: high

**JTBD-005**
- role: chu-shop
- job: Kiểm tra số thuế GTGT + TNCN sàn đã khấu trừ thay có đúng không
- trigger: Sàn khấu trừ tại thời điểm giao dịch thành công (NĐ 117/2025, từ 01/07/2025); cuối kỳ khai
- inputs: Báo cáo khấu trừ thuế / giao dịch của sàn; dữ liệu đơn; tỷ lệ thuế theo ngành
- current_method: Excel: doanh thu tính thuế × tỷ lệ, so với số sàn trừ
- frequency: monthly
- common_errors: Nhầm doanh thu tính thuế với tiền thực nhận sau phí; sai tỷ lệ (sàn áp tỷ lệ cao nhất khi không phân loại được hàng / dịch vụ); đơn hoàn; lệch kỳ; thông tin NNT trên sàn khác đăng ký thuế
- desired_outcome: Bảng `Mã đơn | Thuế dự tính | Thuế sàn | Chênh lệch`, đơn lệch được gắn lý do
- risk: R1
- automation_feasibility: high
- evidence: S6, S1, S2, S35
- confidence: high

**JTBD-006**
- role: chu-shop
- job: Gom doanh thu đa kênh (cửa hàng, Facebook / Zalo, livestream, Shopee, TikTok) và tách phần sàn đã nộp thay với phần phải tự khai
- trigger: Kỳ khai thuế hộ KD; cuối năm
- inputs: Xuất dữ liệu từng kênh, sao kê, POS
- current_method: Cộng tay; nhiều người không gom đủ
- frequency: quarterly / yearly (monthly với người kỹ)
- common_errors: Sót doanh thu ngoài sàn (lỗi phổ biến nhất theo VOV); khai trùng phần sàn đã nộp; nhầm hộ KD với công ty
- desired_outcome: Sổ doanh thu hợp nhất theo kênh, cờ "đã khấu trừ tại nguồn", số phải tự khai
- risk: R3 (vì dẫn tới tờ khai)
- automation_feasibility: high
- evidence: S28, S29 (câu 5), S33, S34
- confidence: high

**JTBD-007**
- role: ke-toan-vien
- job: Xuất hóa đơn điện tử cho đơn sàn khi người mua yêu cầu (hoặc theo đơn) trước khi thông tin bị ẩn
- trigger: Người mua nhập yêu cầu HĐ trên Shopee; đơn hoàn thành
- inputs: Thông tin HĐ người mua trên Seller Center, chi tiết đơn, phần mềm HĐĐT
- current_method: Chép tay từ Seller Center sang phần mềm HĐ; hoặc dùng tích hợp Sapo / BigSeller
- frequency: daily
- common_errors: Quá 30 ngày thông tin bị ẩn; sai MST / tên; xuất HĐ cả phần phí ship thu hộ; xuất muộn so với thời điểm giao hàng
- desired_outcome: Hàng đợi yêu cầu HĐ có hạn chót, bản nháp HĐ điền sẵn chờ duyệt
- risk: R3
- automation_feasibility: high
- evidence: S27, S29 (câu 13)
- confidence: high

**JTBD-008**
- role: chu-shop
- job: Quyết định có ủy quyền cho sàn xuất HĐ / kê khai thay hay tự làm
- trigger: Bắt đầu bán trên sàn; thay đổi quy định
- inputs: Quy định NĐ 117/2025, NĐ 70/2025, TT 32/2025; điều khoản sàn
- current_method: Hỏi nhóm Facebook, dịch vụ kế toán
- frequency: event
- common_errors: Không biết ai phải xuất HĐ; vừa sàn xuất vừa tự xuất (trùng)
- desired_outcome: Cây quyết định ngắn theo tình huống (sàn có / không chức năng thanh toán, ngưỡng doanh thu, kênh khác)
- risk: R1
- automation_feasibility: medium
- evidence: S1, S2, S33, S28
- confidence: medium

**JTBD-009**
- role: ke-toan-vien
- job: Chuẩn hóa file xuất của từng sàn về một định dạng chung (ánh xạ cột)
- trigger: Mỗi lần tải báo cáo; sàn đổi cột
- inputs: File Excel nhiều sheet / CSV của Shopee, TikTok, Lazada
- current_method: Copy-paste, sửa tay khi cột đổi tên
- frequency: monthly
- common_errors: Sai dòng tiêu đề; số dạng text; sàn đổi tên cột làm công thức gãy
- desired_outcome: Bộ ánh xạ có phiên bản, phát hiện cột lạ và báo
- risk: R0
- automation_feasibility: high
- evidence: S6, S15 (cảnh báo cột thay đổi), S10, S11
- confidence: medium

**JTBD-010**
- role: chu-shop
- job: Tính lãi lỗ thật theo đơn / SKU sau phí sàn, quảng cáo, affiliate, vận chuyển, khuyến mại
- trigger: Xem hiệu quả kênh; quyết định giá
- inputs: Báo cáo thu nhập, chi phí ads, giá vốn
- current_method: Excel tự dựng, hoặc báo cáo lãi lỗ của BigSeller
- frequency: weekly
- common_errors: Chỉ nhìn doanh số; quên phí ads / affiliate; giá vốn sai
- desired_outcome: Báo cáo lãi gộp theo SKU × kênh
- risk: R0
- automation_feasibility: high
- evidence: S9 (đoạn trích: không theo dõi phí thì doanh số cao không phản ánh hiệu quả), S14
- confidence: medium

**JTBD-011**
- role: ke-toan-vien
- job: Đối chiếu thu nhập affiliate / KOC và thuế TNCN sàn đã khấu trừ
- trigger: Nhận hoa hồng affiliate; cuối năm
- inputs: Báo cáo hoa hồng Shopee Affiliate / TikTok, sao kê
- current_method: Thủ công
- frequency: monthly
- common_errors: Không biết đã bị trừ thuế; khai trùng
- desired_outcome: Bảng hoa hồng gộp − phí − TNCN = thực nhận, đối chiếu ngân hàng
- risk: R1
- automation_feasibility: high
- evidence: https://sapo.vn/blog/cach-khai-thue-shopee-affiliate (kết quả tìm kiếm), S14 (`fee_pit_withheld_from_ads_commission_amount`)
- confidence: low

### B. COD và vận chuyển

**JTBD-012**
- role: ke-toan-vien
- job: Đối soát tiền COD đơn vị vận chuyển (GHN, GHTK, Viettel Post, J&T…) chuyển về với đơn đã giao
- trigger: Phiên chuyển COD theo lịch (vd. GHTK T2/T4/T6)
- inputs: Bảng đối soát của hãng vận chuyển, danh sách đơn COD, sao kê
- current_method: Excel khớp mã vận đơn
- frequency: weekly (theo phiên)
- common_errors: Hãng cấn trừ phí ship / phí hoàn vào tiền COD → thực nhận < tổng COD; trừ nhầm phí hoàn; lệch tích lũy nhiều tuần do không đối soát định kỳ
- desired_outcome: Bảng `vận đơn | COD | phí | hoàn | thực nhận | sao kê`, danh sách khiếu nại hãng
- risk: R1
- automation_feasibility: high
- evidence: S16, S17, GHN https://ghn.vn/blogs/thong-tin-giao-hang/doi-soat-van-chuyen-la-gi-giai-dap-thac-mac-ve-doi-soat-cod
- confidence: high

**JTBD-013**
- role: ke-toan-vien
- job: Hạch toán COD đúng (phải thu đơn vị vận chuyển vs phải thu khách, phí vận chuyển bị cấn trừ)
- trigger: Ghi nhận đơn COD giao thành công
- inputs: Đối soát COD, hóa đơn phí vận chuyển của hãng
- current_method: Mỗi nơi một kiểu; nhiều nơi ghi thẳng Nợ 112 / Có 131 khi tiền về
- frequency: weekly
- common_errors: Không theo dõi công nợ theo hãng; ghi phí ship vào doanh thu
- desired_outcome: Quy tắc bút toán thống nhất theo hãng, công nợ hãng về 0 sau đối soát
- risk: R2
- automation_feasibility: medium
- evidence: hypothesis (nguồn chỉ có bút toán thu tiền chung Nợ 112 / Có 131 của MISA; không có hướng dẫn COD cụ thể) ; S29 câu 13 (phí ship thu hộ là doanh thu của hãng)
- confidence: low

**JTBD-014**
- role: chu-shop
- job: Theo dõi đơn hoàn hàng thất lạc / hỏng và đòi bồi thường hãng vận chuyển
- trigger: Đơn hoàn không về kho đúng hạn; hàng hoàn hỏng
- inputs: Trạng thái vận đơn, phiếu nhập kho hàng hoàn
- current_method: Theo dõi rời rạc trên app hãng
- frequency: weekly
- common_errors: Không nhập lại kho; quên khiếu nại trong hạn
- desired_outcome: Danh sách đơn hoàn quá hạn chưa nhập kho
- risk: R1
- automation_feasibility: medium
- evidence: hypothesis (gợi ý từ S8: phiếu nhập kho hàng hoàn, biên bản tình trạng)
- confidence: low

### C. POS / chuỗi cửa hàng / tiền

**JTBD-015**
- role: ke-toan-vien
- job: Chốt ca / chốt ngày cửa hàng: đối chiếu doanh thu POS với tiền mặt, chuyển khoản, QR, thẻ
- trigger: Cuối ca / cuối ngày
- inputs: Báo cáo cuối ca POS (KiotViet, Sapo, MISA eShop…), tiền mặt nộp quỹ, sao kê / thông báo QR, máy POS thẻ
- current_method: Thu ngân đếm tiền, nộp thủ quỹ; kế toán đối chiếu hôm sau bằng Excel
- frequency: daily
- common_errors: Thu ngân ghi sai hình thức thanh toán (tiền mặt ↔ chuyển khoản) làm lệch dòng tiền; thiếu / thừa quỹ; QR nhận vào tài khoản cá nhân
- desired_outcome: Bảng chốt ca theo cửa hàng × phương thức, lệch được giải thích
- risk: R1
- automation_feasibility: high
- evidence: S32, S23 (sai hình thức thanh toán), S28 (trộn tiền cá nhân)
- confidence: high

**JTBD-016**
- role: ke-toan-vien
- job: Đối soát sao kê ngân hàng với sổ tiền gửi / công nợ (gắn từng giao dịch vào chứng từ)
- trigger: Hằng ngày hoặc cuối tháng
- inputs: Sao kê Excel / PDF VCB, TCB, MB, ACB…; sổ 112; danh sách đơn / công nợ
- current_method: Tải sao kê, nhập khẩu vào MISA (tách file thu / chi), hoặc gõ tay; khớp theo nội dung chuyển khoản
- frequency: daily (doanh nghiệp nhiều giao dịch) / monthly
- common_errors: Nội dung chuyển khoản không có mã đơn; nhập trùng; nhập khẩu sai dòng tiêu đề; chứng từ chưa ghi sổ nên không lên báo cáo
- desired_outcome: Mỗi dòng sao kê có gợi ý chứng từ / đối tượng + độ tin cậy; dòng không khớp vào hàng chờ
- risk: R2
- automation_feasibility: high
- evidence: S18, S19, S20, S21
- confidence: high

**JTBD-017**
- role: chu-shop
- job: Tách tài khoản kinh doanh với tài khoản cá nhân và giải trình tiền vào không phải doanh thu
- trigger: Từ 2026 hộ KD đăng ký / thông báo tài khoản dùng cho kinh doanh; cơ quan thuế hỏi
- inputs: Sao kê các tài khoản; danh sách tài khoản đã thông báo
- current_method: Không làm, đến khi bị hỏi
- frequency: monthly (phân loại) / event (giải trình)
- common_errors: Trộn tiền; không thông báo tài khoản phụ → có thể bị phạt
- desired_outcome: Gắn nhãn từng giao dịch: doanh thu / vay / chuyển nội bộ / cá nhân, kèm chứng cứ
- risk: R1
- automation_feasibility: medium
- evidence: S28, S29 (câu 16), S4
- confidence: medium

**JTBD-018**
- role: chu-chuoi
- job: Xem doanh thu, tiền, tồn kho hợp nhất theo từng cửa hàng mỗi sáng
- trigger: Hằng ngày
- inputs: POS các chi nhánh, sao kê, kho
- current_method: Báo cáo của phần mềm bán hàng; Excel gộp nếu nhiều hệ thống
- frequency: daily
- common_errors: Số POS khác số kế toán do hủy / trả hàng sau chốt
- desired_outcome: Một bảng sáng: doanh thu, tiền về, lệch, cảnh báo
- risk: R0
- automation_feasibility: high
- evidence: hypothesis
- confidence: medium

**JTBD-019**
- role: ke-toan-vien
- job: Hạch toán chuyển kho nội bộ giữa cửa hàng / kho tổng
- trigger: Điều chuyển hàng
- inputs: Phiếu chuyển kho POS
- current_method: Đồng bộ từ phần mềm bán hàng hoặc nhập tay
- frequency: daily
- common_errors: Chuyển đi chưa nhận → kho âm; tính giá không theo kho làm kho này âm kho kia dương
- desired_outcome: Danh sách phiếu chuyển treo, cảnh báo lệch
- risk: R2
- automation_feasibility: medium
- evidence: S25 (tính giá không theo kho → âm / dương giữa kho)
- confidence: medium

### D. Kho và giá vốn

**JTBD-020**
- role: ke-toan-vien
- job: Phát hiện và xử lý tồn kho âm (số lượng hoặc giá trị)
- trigger: Báo cáo tồn kho có dòng âm; trước khi tính giá xuất
- inputs: Sổ chi tiết VTHH, phiếu nhập / xuất, ngày chứng từ
- current_method: Mở sổ chi tiết từng mã, dò theo ngày
- frequency: monthly (nhiều nơi gặp hằng tuần)
- common_errors: Bán trước nhập sau (ngày chứng từ); đơn vị tính quy đổi; chứng từ nhập tay đơn giá xuất không cập nhật
- desired_outcome: Danh sách mã âm + nguyên nhân khả dĩ + chứng từ cần sửa
- risk: R1 (phát hiện) / R2 (sửa)
- automation_feasibility: high
- evidence: S25
- confidence: high

**JTBD-021**
- role: ke-toan-vien
- job: Tính giá vốn cuối kỳ và kiểm tra bất thường (tồn 0 nhưng giá trị khác 0, đơn giá nhảy)
- trigger: Khóa sổ tháng
- inputs: Nhập / xuất / tồn; phương pháp tính giá (bình quân cuối kỳ / tức thời)
- current_method: Chạy tính giá trong MISA / Fast, rà tay
- frequency: monthly
- common_errors: Bình quân cuối kỳ gây giá trị dư khi tồn 0; giá vốn phần mềm bán hàng khác giá vốn kế toán
- desired_outcome: Báo cáo ngoại lệ giá vốn; đề xuất đổi phương pháp nếu cần
- risk: R2
- automation_feasibility: medium
- evidence: S25
- confidence: medium

**JTBD-022**
- role: ke-toan-vien
- job: Xuất kho combo / bộ quà tặng đúng thành phần (bóc tách BOM)
- trigger: Bán combo, set quà
- inputs: Định nghĩa combo trên POS / sàn, mã thành phần
- current_method: Tạo mã combo riêng, xuất tay thành phần
- frequency: daily
- common_errors: Trừ kho mã combo thay vì thành phần → thành phần không giảm, combo âm
- desired_outcome: Bảng combo → thành phần, tự sinh xuất kho thành phần
- risk: R2
- automation_feasibility: medium
- evidence: hypothesis
- confidence: medium

**JTBD-023**
- role: ke-toan-vien
- job: Kiểm kê định kỳ và xử lý chênh lệch kiểm kê
- trigger: Cuối tháng / quý / năm; nghi mất hàng
- inputs: Số liệu kiểm đếm thực tế, sổ kho
- current_method: In danh sách, đếm, nhập Excel, lập biên bản
- frequency: monthly / yearly
- common_errors: Không ghi nhận thừa / thiếu; điều chỉnh không có biên bản
- desired_outcome: Biên bản chênh lệch + bút toán đề xuất chờ duyệt
- risk: R2
- automation_feasibility: medium
- evidence: S32 (kiểm kê quầy cuối ngày), kết quả tìm kiếm tài liệu kiểm kê cuối kỳ (docs.google.com bài giảng)
- confidence: medium

**JTBD-024**
- role: chu-shop
- job: Lập bảng kê hàng tồn kho cuối năm cho quyết toán (hộ KD bán sàn, cả khi sàn đã khấu trừ)
- trigger: Cuối năm; chuyển đổi khỏi thuế khoán (bảng kê tồn tại 31/12/2025 nếu thiếu chứng từ)
- inputs: Tồn kho cuối kỳ, hóa đơn đầu vào
- current_method: Excel tự lập
- frequency: yearly / event
- common_errors: Không biết phải lập; thiếu chứng từ nguồn gốc
- desired_outcome: Bảng kê theo mẫu, kèm nguồn gốc từng mặt hàng
- risk: R3
- automation_feasibility: medium
- evidence: S29 (câu 3, 8, 9), S34
- confidence: medium

**JTBD-025**
- role: ke-toan-vien
- job: Lập bảng kê mua hàng không có hóa đơn (mua của cá nhân / chợ) để có chứng từ chi phí
- trigger: Mua hàng từ người không xuất HĐ
- inputs: Thông tin người bán, hàng, số lượng, giá, chứng từ thanh toán
- current_method: Viết tay / Excel
- frequency: weekly
- common_errors: Thiếu thông tin người bán; thanh toán tiền mặt ≥ 5 triệu làm chi phí không được trừ
- desired_outcome: Bảng kê đủ trường theo TT 152, cảnh báo ngưỡng thanh toán
- risk: R2
- automation_feasibility: high
- evidence: S29 (câu 10, 12)
- confidence: medium

### E. Hóa đơn điện tử

**JTBD-026**
- role: ke-toan-vien
- job: Xuất HĐĐT khởi tạo từ máy tính tiền theo từng lần bán và giữ dữ liệu khớp với POS
- trigger: Mỗi giao dịch bán lẻ
- inputs: Đơn POS, phần mềm HĐ máy tính tiền
- current_method: POS tích hợp nhà cung cấp HĐ; nơi không tích hợp thì gõ lại
- frequency: daily
- common_errors: Sai thông tin khách, số lượng, đơn giá, hình thức thanh toán; xuất sai thời điểm (bị coi là che giấu doanh thu)
- desired_outcome: Đối chiếu cuối ngày POS ↔ HĐ đã cấp mã: đơn thiếu HĐ, HĐ thiếu đơn, lệch tiền
- risk: R3
- automation_feasibility: high
- evidence: S22, S23, S24, S28
- confidence: high

**JTBD-027**
- role: ke-toan-vien
- job: Chọn đúng cách xử lý HĐ sai (thông báo sai sót, điều chỉnh, thay thế) và lập 04/SS-HĐĐT khi cần
- trigger: Phát hiện HĐ sai
- inputs: HĐ gốc, loại sai sót, quy định hiện hành
- current_method: Tra Google / hỏi cán bộ thuế quản lý
- frequency: weekly
- common_errors: Dùng điều chỉnh cho trường hợp phải thay thế (HĐ máy tính tiền theo TT 91/2026 Đ10, theo CafeF); điều chỉnh nhiều lần chồng nhau; không còn được hủy HĐ máy tính tiền như trước
- desired_outcome: Cây quyết định theo loại sai sót → thao tác + mẫu biên bản / thông báo, chờ duyệt
- risk: R3
- automation_feasibility: medium
- evidence: S22, S23
- confidence: medium (quy định đổi trong 2025–2026, cần kiểm bản gốc)

**JTBD-028**
- role: ke-toan-vien
- job: Lập hóa đơn hàng khuyến mại, quà tặng, hàng mẫu đúng cách (giá tính thuế = 0 hay phải kê khai như biếu tặng)
- trigger: Chương trình khuyến mại; tặng kèm
- inputs: Chương trình KM (đã / chưa đăng ký Sở Công Thương), có / không kèm điều kiện mua
- current_method: Theo kinh nghiệm, tra TVPL
- frequency: weekly (mùa KM: daily)
- common_errors: Không đăng ký KM nhưng vẫn ghi giá tính thuế 0; nhầm KM có điều kiện (vào giá vốn) với không điều kiện (chi phí bán hàng); bỏ qua xuất HĐ
- desired_outcome: Quy tắc theo loại KM → cách ghi HĐ + bút toán (TT 99 / TT 133)
- risk: R3
- automation_feasibility: medium
- evidence: S26
- confidence: high

**JTBD-029**
- role: ke-toan-vien
- job: Phát hiện HĐ đầu ra trùng / thiếu so với đơn hàng và HĐ đầu vào trùng nhập
- trigger: Cuối ngày / cuối tháng
- inputs: Danh sách HĐ từ phần mềm HĐ hoặc hoadondientu.gdt.gov.vn, danh sách đơn, sổ mua hàng
- current_method: Lọc trùng bằng Excel
- frequency: monthly
- common_errors: Đơn sàn vừa sàn xuất vừa shop xuất; nhập một HĐ đầu vào hai lần
- desired_outcome: Báo cáo trùng / thiếu theo khóa (ký hiệu, số, MST)
- risk: R1
- automation_feasibility: high
- evidence: hypothesis (gợi ý gián tiếp từ S1/S2 về ủy quyền sàn xuất thay và S27)
- confidence: low

**JTBD-030**
- role: ke-toan-vien
- job: Tải và đối chiếu HĐ đầu vào từ cổng hoadondientu.gdt.gov.vn với sổ mua hàng; kiểm tra rủi ro người bán
- trigger: Hằng tháng trước khai thuế
- inputs: Bảng kê HĐ mua vào từ cổng thuế, sổ mua hàng, tra cứu MST (tracuunnt)
- current_method: Tải file cổng thuế, VLOOKUP; tra từng MST
- frequency: monthly
- common_errors: Thiếu HĐ chưa hạch toán; HĐ của DN bỏ trốn / rủi ro → không được khấu trừ, không được tính chi phí
- desired_outcome: Bảng lệch cổng thuế ↔ sổ; cờ rủi ro theo trạng thái MST
- risk: R1
- automation_feasibility: high
- evidence: S31
- confidence: high

**JTBD-031**
- role: chu-shop
- job: Đăng ký dùng HĐĐT khi doanh thu hộ KD vượt ngưỡng (theo nguồn: 1 tỷ, trong 30 ngày)
- trigger: Doanh thu lũy kế vượt ngưỡng
- inputs: Doanh thu lũy kế, thông tin đăng ký thuế
- current_method: Không theo dõi; biết khi bị nhắc
- frequency: event
- common_errors: Quá hạn đăng ký; HĐ bị tạm ngừng vì chưa cập nhật thông tin đăng ký thuế (theo nguồn, từ 01/07/2026)
- desired_outcome: Cảnh báo ngưỡng theo doanh thu lũy kế + checklist đăng ký
- risk: R3
- automation_feasibility: high
- evidence: S29 (câu 14), kết quả tìm kiếm dẫn NĐ 68/2026 (chưa xác minh bản gốc)
- confidence: low

### F. Thuế, khai báo, hộ kinh doanh

**JTBD-032**
- role: ke-toan-vien
- job: Lập tờ khai thuế GTGT tháng / quý (đầu ra từ HĐ + đầu vào hợp lệ)
- trigger: Hạn khai tháng / quý
- inputs: Bảng kê HĐ đầu ra, đầu vào đã kiểm; sổ
- current_method: MISA / HTKK; kiểm tay
- frequency: monthly / quarterly
- common_errors: Thiếu HĐ đầu vào; khai HĐ rủi ro; lệch đầu ra so với doanh thu sổ
- desired_outcome: Tờ khai nháp + bảng đối chiếu HĐ ↔ sổ ↔ tờ khai, người ký duyệt
- risk: R3
- automation_feasibility: medium
- evidence: S31; hypothesis cho phần quy trình
- confidence: medium

**JTBD-033**
- role: chu-shop
- job: Chuyển từ thuế khoán sang tự kê khai (2026): chuẩn bị tài khoản thuế điện tử, sổ, kỳ khai đầu
- trigger: Từ 01/01/2026 bỏ thuế khoán (NQ 198/2025/QH15)
- inputs: Thông tin đăng ký thuế, doanh thu, chứng từ
- current_method: Hỏi dịch vụ kế toán, đi hội thảo
- frequency: event
- common_errors: Không biết bắt đầu từ đâu; trễ hạn kỳ đầu (nguồn nêu hạn 20/4); sợ bị truy thu 2025 (nguồn: không truy thu)
- desired_outcome: Checklist cá nhân hóa theo ngưỡng doanh thu + lịch hạn
- risk: R1
- automation_feasibility: medium
- evidence: S4, S5, S29 (câu 1, 2), S33, https://voh.com.vn/kinh-te/tu-112026-chinh-thuc-bo-thue-khoan-chuyen-sang-ke-khai-thue-642709.html
- confidence: high

**JTBD-034**
- role: chu-shop
- job: Ghi sổ kế toán hộ KD theo TT 152/2025 (S1a, S2a–S2e) từ dữ liệu bán hàng
- trigger: Hằng ngày / định kỳ; bắt buộc kể cả dưới ngưỡng chịu thuế (vẫn phải ghi doanh thu)
- inputs: Dữ liệu POS / sàn, chi phí, kho
- current_method: Excel mẫu tải từ TVPL; phần mềm bán hàng xuất báo cáo
- frequency: daily / monthly
- common_errors: Chọn sai bộ sổ theo nhóm doanh thu; không lưu chứng từ (giữ 5 năm theo nguồn)
- desired_outcome: Sinh sổ đúng mẫu từ dữ liệu bán hàng, đối chiếu tổng với tờ khai
- risk: R2
- automation_feasibility: high
- evidence: S30, S29
- confidence: medium

**JTBD-035**
- role: chu-shop
- job: Xác định phương pháp tính thuế khi vượt ngưỡng (theo doanh thu hay theo lợi nhuận) và thời điểm chuyển
- trigger: Doanh thu vượt ngưỡng giữa năm
- inputs: Doanh thu lũy kế, chi phí có chứng từ
- current_method: Hỏi chuyên gia
- frequency: event / yearly
- common_errors: Chuyển phương pháp ngay giữa năm (nguồn: áp dụng từ năm sau); không có chứng từ chi phí → thuế cao hơn
- desired_outcome: Mô phỏng thuế theo hai phương pháp + rủi ro thiếu chứng từ
- risk: R1
- automation_feasibility: medium
- evidence: S29 (câu 4, 10, 11, 17)
- confidence: medium (ngưỡng mâu thuẫn giữa các nguồn)

**JTBD-036**
- role: dich-vu-ke-toan
- job: Thu thập chứng từ hằng tháng từ nhiều khách hộ KD / shop online (file sàn, sao kê, HĐ)
- trigger: Đầu tháng / trước hạn khai
- inputs: File khách gửi qua Zalo / email, đủ loại định dạng
- current_method: Nhắc khách qua Zalo, nhận ảnh chụp, file rời
- frequency: monthly
- common_errors: Thiếu kỳ; sai sàn / sai tài khoản; khách gửi muộn
- desired_outcome: Checklist chứng từ theo khách × kỳ, tự nhận diện loại file và báo thiếu
- risk: R0
- automation_feasibility: high
- evidence: hypothesis (phù hợp với S28, S33: 3,6 triệu hộ chuyển sang kê khai, nhiều người lúng túng)
- confidence: medium

**JTBD-037**
- role: ke-toan-truong
- job: Khóa sổ tháng: kết chuyển doanh thu, giảm trừ, giá vốn, chi phí; rà soát số dư bất thường
- trigger: Cuối tháng
- inputs: Sổ cái, các đối soát (sàn, COD, ngân hàng, kho)
- current_method: Checklist tự làm; rà báo cáo
- frequency: monthly
- common_errors: Khóa sổ khi đối soát sàn / COD chưa xong; số dư 131 theo sàn / hãng không về 0
- desired_outcome: Bảng trạng thái khóa sổ: mục nào đã đối soát, mục nào treo, ai duyệt
- risk: R2
- automation_feasibility: medium
- evidence: kết quả tìm kiếm bài giảng NTT về kết chuyển 511/521 → 911 (https://repository.ntt.edu.vn/bitstreams/b18d0231-312a-4864-bd0c-cb3cf6c2bee5/download); phần checklist là hypothesis
- confidence: medium

**JTBD-038**
- role: ke-toan-truong
- job: Duyệt bút toán điều chỉnh, xuất HĐ điều chỉnh / thay thế và chênh lệch đối soát trước khi ghi sổ
- trigger: Kế toán viên đề xuất
- inputs: Đề xuất kèm bằng chứng (đơn, sao kê, biên bản)
- current_method: Xem file Excel, ký giấy / duyệt qua chat
- frequency: weekly
- common_errors: Duyệt không có bằng chứng; không lưu dấu vết
- desired_outcome: Hàng đợi duyệt có bằng chứng đính kèm và nhật ký
- risk: R3
- automation_feasibility: medium
- evidence: hypothesis (gợi ý từ S6 "giữ hồ sơ, không tự điều chỉnh", S8, S23)
- confidence: medium

**JTBD-039**
- role: ke-toan-truong
- job: Quyết toán năm: đối chiếu tổng doanh thu sổ ↔ HĐ ↔ tờ khai ↔ dữ liệu sàn đã khấu trừ; quyết toán TNCN hộ KD
- trigger: Cuối năm / hạn quyết toán
- inputs: 12 kỳ tờ khai, sổ, báo cáo sàn cả năm, bảng kê tồn kho
- current_method: Excel tổng hợp nhiều ngày
- frequency: yearly
- common_errors: Không khấu trừ số thuế sàn đã nộp thay; không xin hoàn khi nộp thừa
- desired_outcome: Bảng đối chiếu năm 4 chiều + số thuế được bù trừ / hoàn
- risk: R4
- automation_feasibility: medium
- evidence: S29 (câu 3, 5), S6
- confidence: medium

### G. Setup / triển khai

**JTBD-040**
- role: setup-expert
- job: Dựng luồng dữ liệu POS / sàn (KiotViet, Sapo, Haravan, MISA eShop) → phần mềm kế toán (MISA, Fast) với danh mục mã hàng, kho, tài khoản thống nhất
- trigger: Khách mới; mở thêm kênh / cửa hàng
- inputs: Danh mục hàng hóa ở từng hệ thống, hệ thống tài khoản, cấu hình tính giá
- current_method: Nhập khẩu Excel theo mẫu của từng phần mềm; tích hợp có sẵn nếu cùng hệ sinh thái (MISA eShop ↔ AMIS ↔ meInvoice)
- frequency: event
- common_errors: Mã hàng / đơn vị tính không khớp giữa hệ thống; chọn tính giá không theo kho; thiếu quy tắc ánh xạ phí sàn
- desired_outcome: Bản đồ ánh xạ (SKU, kho, tài khoản, loại phí) có phiên bản và kiểm thử với dữ liệu mẫu
- risk: R2
- automation_feasibility: medium
- evidence: S25 (đơn vị tính quy đổi, tính giá theo kho), MISA eShop https://www.misaeshop.vn/23337/so-sanh-cac-phan-mem-quan-ly-ban-hang/ ; không tìm được tài liệu đồng bộ KiotViet ↔ MISA → phần này hypothesis
- confidence: low

**JTBD-041**
- role: setup-expert
- job: Thiết lập quy tắc khớp sao kê tự động (từ khóa nội dung CK, mã đơn, VietQR) cho từng ngân hàng
- trigger: Triển khai; đổi ngân hàng
- inputs: Mẫu sao kê từng ngân hàng, quy ước nội dung CK
- current_method: Kết nối ngân hàng điện tử trong MISA (VCB…), hoặc mẫu nhập khẩu
- frequency: event
- common_errors: Mẫu sao kê khác nhau giữa ngân hàng; MST đăng ký không khớp nên không kết nối được
- desired_outcome: Bộ đọc sao kê theo ngân hàng + quy tắc khớp được kiểm thử
- risk: R1
- automation_feasibility: high
- evidence: S18, S19, S21
- confidence: medium

**JTBD-042**
- role: dich-vu-ke-toan
- job: Theo dõi thay đổi quy định (NĐ 117/2025, TT 152/2025, NĐ 254/2026, TT 91/2026…) và cập nhật quy trình cho khách
- trigger: Văn bản mới
- inputs: Công báo, Q&A Bộ Tài chính, bài phân tích
- current_method: Đọc báo, nhóm Facebook, hội thảo
- frequency: monthly
- common_errors: Nguồn mâu thuẫn (số văn bản, ngưỡng); áp dụng quy định cũ (TT 219, TT 200) cho nghiệp vụ mới
- desired_outcome: Bảng "điều gì đổi, từ ngày nào, ảnh hưởng skill / quy trình nào", có liên kết văn bản gốc
- risk: R1
- automation_feasibility: medium
- evidence: S26 (nhiều nguồn dẫn văn bản cũ), kết quả tìm kiếm có mâu thuẫn số văn bản (NĐ 117/2025 vs NĐ 252/2026; ngưỡng 200 tr / 500 tr / 1 tỷ)
- confidence: high (vấn đề tồn tại), low (chi tiết pháp lý)

---

## Ma trận tần suất × đau (để xếp hạng)

Điểm tần suất: daily 5, weekly 4, monthly 3, quarterly 2, yearly / event 1.
Điểm đau 1–5 = ý kiến người viết dựa trên: số nguồn độc lập nêu vấn đề, mức hậu quả (thuế / phạt), mức thủ công.

| Rank | ID | Job ngắn | Freq | Pain | Score |
|---|---|---|---|---|---|
| 1 | JTBD-015 | Chốt ca POS ↔ tiền | 5 | 4 | 20 |
| 2 | JTBD-016 | Đối soát sao kê ngân hàng | 5 | 4 | 20 |
| 3 | JTBD-026 | HĐ máy tính tiền khớp POS | 5 | 4 | 20 |
| 4 | JTBD-012 | Đối soát COD | 4 | 4 | 16 |
| 5 | JTBD-027 | Xử lý HĐ sai (thông báo / điều chỉnh / thay thế) | 4 | 4 | 16 |
| 6 | JTBD-001 | Đối soát tiền sàn ↔ báo cáo thu nhập | 3 | 5 | 15 |
| 7 | JTBD-006 | Gom doanh thu đa kênh, tách phần sàn đã nộp | 3 | 5 | 15 |
| 8 | JTBD-004 | Đơn hoàn / hủy / hoàn tiền | 5 | 3 | 15 |
| 9 | JTBD-007 | Xuất HĐ đơn sàn trước hạn ẩn 30 ngày | 5 | 3 | 15 |
| 10 | JTBD-005 | Kiểm thuế sàn khấu trừ thay | 3 | 4 | 12 |
| 11 | JTBD-002 | Phân loại phí sàn | 3 | 4 | 12 |
| 12 | JTBD-020 | Tồn kho âm | 3 | 4 | 12 |
| 13 | JTBD-030 | HĐ đầu vào ↔ cổng thuế, rủi ro người bán | 3 | 4 | 12 |
| 14 | JTBD-028 | HĐ khuyến mại / quà tặng | 4 | 3 | 12 |
| 15 | JTBD-022 | Combo / BOM xuất kho (hypothesis) | 5 | 2 | 10 |

Điểm hòa xếp theo số nguồn độc lập. Điểm đau là đánh giá của người viết, không phải số đo.
