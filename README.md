# Awesome Kế Toán — 100 việc kế toán làm được bằng AI

**Tiếng Việt** · [English](README.en.md)

Thư viện mở các **AI Skill cho kế toán và chủ doanh nghiệp Việt Nam**, trọng tâm **kế toán bán lẻ và thương mại điện tử**: đọc hóa đơn, đối soát ngân hàng, giá vốn, kho, combo, POS, tiền sàn, COD, khóa sổ. Dùng được với Claude, ChatGPT và AI agent khác — **có kiểm thử và bằng chứng**, không chỉ là danh sách prompt.

> Thư viện miễn phí (MIT). Phí model AI, hạ tầng, nhà cung cấp API, dịch vụ triển khai tính riêng.

## Bạn muốn làm gì?

| Tôi là… | Bắt đầu từ |
|---|---|
| **Không biết lập trình**, muốn dùng ngay | Mở skill bên dưới → copy **Prompt** → dán vào ChatGPT/Claude, đính kèm file. [Hướng dẫn 5 phút](docs/USER-GUIDE.md) |
| Dùng **Claude**, muốn kết quả có máy kiểm tra số | Tải gói `.zip` ở trang Releases → tải lên Claude (bật code execution) |
| Muốn **tự động hóa** (email, ngân hàng, sàn, phần mềm kế toán) | Mục "Bước tiếp theo" trong từng skill · [Kiến trúc](docs/ARCHITECTURE.md) |
| Muốn **setup hệ thống** cho chuỗi bán lẻ | Nhóm J trong [danh mục](docs/CATALOG.md) |
| **Chuyên gia** muốn đóng góp quy trình, kinh nghiệm | [CONTRIBUTING.md](CONTRIBUTING.md) — không cần biết code |

## Skill đã phát hành

<!-- akt:catalog:start -->
| # | Skill | Việc làm được | Dùng ngay |
|---|---|---|---|
| 001 | [Invoice reader](skills/invoice-reader/README.vi.md) | Đọc hóa đơn XML/PDF/ảnh thành bảng dữ liệu | [Prompt](skills/invoice-reader/PROMPT.md) · [Skill](skills/invoice-reader/SKILL.md) |
| 003 | [Input invoice sync](skills/input-invoice-sync/README.vi.md) | Đồng bộ hóa đơn mua vào (chống trùng, chạy lại an toàn) | [Prompt](skills/input-invoice-sync/PROMPT.md) · [Skill](skills/input-invoice-sync/SKILL.md) |
| 004 | [Invoices to Excel](skills/invoice-to-excel/README.vi.md) | Lô hóa đơn ra Excel chuẩn, báo lỗi và tổng | [Prompt](skills/invoice-to-excel/PROMPT.md) · [Skill](skills/invoice-to-excel/SKILL.md) |
| 006 | [Duplicate invoice check](skills/duplicate-invoice-check/README.vi.md) | Phát hiện hóa đơn trùng / nghi trùng | [Prompt](skills/duplicate-invoice-check/PROMPT.md) · [Skill](skills/duplicate-invoice-check/SKILL.md) |
| 011 | [Purchase workflow setup](skills/purchase-workflow-setup/README.vi.md) | Thiết lập quy trình mua hàng: đề nghị → duyệt → PO → nhận → hóa đơn → trả | [Prompt](skills/purchase-workflow-setup/PROMPT.md) · [Skill](skills/purchase-workflow-setup/SKILL.md) |
| 022 | [SKU normalizer](skills/sku-normalizer/README.vi.md) | Chuẩn hóa mã SKU, phát hiện trùng, bảng mapping | [Prompt](skills/sku-normalizer/PROMPT.md) · [Skill](skills/sku-normalizer/SKILL.md) |
| 028 | [Inventory reconciliation](skills/inventory-reconciliation/README.vi.md) | Đối chiếu tồn thực tế – sổ kho – sổ cái | [Prompt](skills/inventory-reconciliation/PROMPT.md) · [Skill](skills/inventory-reconciliation/SKILL.md) |
| 033 | [Tet gift box builder](skills/tet-gift-box-builder/README.vi.md) | Giỏ quà Tết: định mức, giá vốn, số bộ tối đa, giá bán | [Prompt](skills/tet-gift-box-builder/PROMPT.md) · [Skill](skills/tet-gift-box-builder/SKILL.md) |
| 041 | [Retail POS setup](skills/retail-pos-setup/README.vi.md) | Setup cửa hàng: giá, tồn, thu chi, chứng từ | [Prompt](skills/retail-pos-setup/PROMPT.md) · [Skill](skills/retail-pos-setup/SKILL.md) |
| 046 | [Marketplace settlement reconciliation](skills/ecommerce-settlement-recon/README.vi.md) | Đối soát tiền sàn: phí, hoàn, điều chỉnh, tiền treo | [Prompt](skills/ecommerce-settlement-recon/PROMPT.md) · [Skill](skills/ecommerce-settlement-recon/SKILL.md) |
| 047 | [COD reconciliation](skills/cod-reconciliation/README.vi.md) | Đối soát COD với đơn vị vận chuyển | [Prompt](skills/cod-reconciliation/PROMPT.md) · [Skill](skills/cod-reconciliation/SKILL.md) |
| 050 | [E-commerce true profit](skills/ecommerce-profit-analyzer/README.vi.md) | Lãi thật theo SKU/kênh, doanh thu đa kênh | [Prompt](skills/ecommerce-profit-analyzer/PROMPT.md) · [Skill](skills/ecommerce-profit-analyzer/SKILL.md) |
| 051 | [Bank statement reader](skills/bank-statement-reader/README.vi.md) | Chuẩn hóa sao kê ngân hàng | [Prompt](skills/bank-statement-reader/PROMPT.md) · [Skill](skills/bank-statement-reader/SKILL.md) |
| 052 | [Bank reconciliation](skills/bank-reconciliation/README.vi.md) | Đối soát sao kê ngân hàng với sổ tiền gửi | [Prompt](skills/bank-reconciliation/PROMPT.md) · [Skill](skills/bank-reconciliation/SKILL.md) |
| 054 | [Receivable aging](skills/receivable-aging/README.vi.md) | Tuổi nợ phải thu | [Prompt](skills/receivable-aging/PROMPT.md) · [Skill](skills/receivable-aging/SKILL.md) |
| 055 | [Payable aging](skills/payable-aging/README.vi.md) | Tuổi nợ phải trả | [Prompt](skills/payable-aging/PROMPT.md) · [Skill](skills/payable-aging/SKILL.md) |
| 066 | [Cost of goods check](skills/cost-of-goods-check/README.vi.md) | Kiểm tra giá vốn theo chính sách | [Prompt](skills/cost-of-goods-check/PROMPT.md) · [Skill](skills/cost-of-goods-check/SKILL.md) |
| 068 | [Month-end close](skills/month-end-close/README.vi.md) | Khóa sổ cuối tháng: checklist, đối chiếu, vướng mắc | [Prompt](skills/month-end-close/PROMPT.md) · [Skill](skills/month-end-close/SKILL.md) |
| 077 | [Tax risk scanner](skills/tax-risk-scanner/README.vi.md) | Rà soát dấu hiệu thiếu/sai hồ sơ thuế | [Prompt](skills/tax-risk-scanner/PROMPT.md) · [Skill](skills/tax-risk-scanner/SKILL.md) |
| 078 | [Deductible expense check](skills/deductible-expense-check/README.vi.md) | Checklist chi phí được trừ theo kỳ | [Prompt](skills/deductible-expense-check/PROMPT.md) · [Skill](skills/deductible-expense-check/SKILL.md) |
| 080 | [Tax inspection pack](skills/tax-inspection-preparation/README.vi.md) | Bộ hồ sơ phục vụ kiểm tra thuế | [Prompt](skills/tax-inspection-preparation/PROMPT.md) · [Skill](skills/tax-inspection-preparation/SKILL.md) |
| 081 | [Document trace](skills/document-trace/README.vi.md) | Truy vết chứng từ đầu–cuối, liên kết thiếu | [Prompt](skills/document-trace/PROMPT.md) · [Skill](skills/document-trace/SKILL.md) |
| 095 | [Excel to ERP](skills/excel-to-erp/README.vi.md) | Excel → mô hình → BusinessSpec → app mẫu | [Prompt](skills/excel-to-erp/PROMPT.md) · [Skill](skills/excel-to-erp/SKILL.md) |
| 099 | [Management dashboard builder](skills/management-dashboard-builder/README.vi.md) | Báo cáo quản trị có định nghĩa chỉ số | [Prompt](skills/management-dashboard-builder/PROMPT.md) · [Skill](skills/management-dashboard-builder/SKILL.md) |
| 101 | [POS shift close](skills/pos-shift-close/README.vi.md) | Chốt ca POS: tiền mặt, QR, thẻ khớp doanh thu ca | [Prompt](skills/pos-shift-close/PROMPT.md) · [Skill](skills/pos-shift-close/SKILL.md) |

**Tiến độ:** 25/100 skill đạt L2 · 75 đang ở L0 (ý tưởng đã chấm điểm). Danh mục đầy đủ: [docs/CATALOG.md](docs/CATALOG.md).
<!-- akt:catalog:end -->

"L2" nghĩa là: có dữ liệu mẫu, có ca kiểm thử với kết quả mong đợi tính tay, mọi ca quan trọng đạt, có bản ghi bằng chứng. Mới kiểm thử đường **script Node.js**; việc dùng qua giao diện Claude/ChatGPT chưa được kiểm thử tự động. Chưa có chuyên gia nghiệp vụ duyệt (`review_pending`).

### Ví dụ: giỏ quà Tết từ hàng đang có (dữ liệu mẫu)
```text
$ node skills/tet-gift-box-builder/scripts/build-giftbox.mjs ton-kho-mau.csv cong-thuc-gio.json
GIO-AN-KHANG: giá vốn 1036575 đ/bộ, làm tối đa 18 bộ (nút thắt VANG-750), giá đề xuất 1493000 đ (biên 25.02%)
HOP-PHU-QUY: giá vốn chưa đủ dữ liệu đ/bộ, làm tối đa 30 bộ (nút thắt MUT-TET), 1 lỗi
```
Hộp Phú Quý thiếu giá vốn mứt Tết — skill **không tự điền**, báo lỗi và không đề xuất giá.

## Nguyên tắc

- **AI suy luận. Skill hướng dẫn. Engine tính toán. Ledger ghi nhận. Evidence chứng minh.**
- Ba skill hiện có **chỉ đọc**: không ghi sổ, không phát hành hóa đơn, không chuyển tiền, không nộp tờ khai.
- Thiếu dữ liệu thì báo thiếu, không đoán. Nhiều khả năng thì đưa người chọn.
- Tiền tính bằng số thập phân chính xác, không dùng số thực.
- Luật thuế chỉ dùng nguồn đã xác minh, kèm kỳ hiệu lực — xem [Country Pack Việt Nam](country-packs/vietnam/README.md).
- Dữ liệu mẫu là tổng hợp. Không đưa dữ liệu khách hàng thật lên repo. [An toàn](docs/TRUST-AND-SAFETY.md).

## Lộ trình

20 skill (v0.1) → 50 (v0.2) → 100 (v1.0), mỗi đợt chỉ tính skill đạt L2. [ROADMAP.md](ROADMAP.md) · [Backlog](docs/BACKLOG.md) · [Báo cáo Phase 0](research/PHASE-0-REPORT.md)

## Cho nhà phát triển

```bash
npm run check      # test + kiểm tra evidence + danh mục + validate
npm run evidence   # ghi bản ghi Evidence Ledger
npm run packs      # đóng gói ZIP cho Claude + SHA256SUMS
```
Node.js ≥ 22, không dependency. [Tiêu chuẩn skill](docs/SKILL-STANDARD.md) · [AGENTS.md](AGENTS.md)

<!-- opensilk:campaign:start -->
<p align="center"><a href="https://github.com/hoanganh8389/awesome-kill-saas"><img src="https://raw.githubusercontent.com/hoanganh8389/opensilk-growth/main/brand/kill-saas-now.vi.svg" alt="Bỏ SaaS chỉ trong 10 phút, 90% đã xong, nếu bạn muốn." width="720"></a></p>

**Bỏ SaaS chỉ trong 10 phút, 90% đã xong, nếu bạn muốn.**

**Bỏ một SaaS. Làm chủ doanh nghiệp của bạn.**

- **Sở hữu khách hàng** — [Open Cake](https://github.com/hoanganh8389/open-cake).
- **Sở hữu bán hàng** — [Open-Kiot](https://github.com/hoanganh8389/open-kiot) & [Open POS](https://github.com/hoanganh8389/open-pos).
- **Sở hữu số liệu** — [Open-Kế toán](https://github.com/hoanganh8389/open-ketoan).
- **Sở hữu công nghệ** — [Open Backend](https://github.com/hoanganh8389/open-backend).

<sub>Bỏ nghĩa là tự chọn dừng thuê bao, sau khi đã chuyển dữ liệu, sao lưu và nghiệm thu. Thấy SaaS vẫn hợp thì cứ giữ.</sub>
<!-- opensilk:campaign:end -->

<!-- opensilk:value:start -->
> **AI có trí thông minh. Silks trao cho AI kinh nghiệm.**
>
> **Agent Less. Build More.** Tại sao phải trả tiền cho AI để giải quyết lại một vấn đề đã được giải quyết?
>
> - **Less Rebuilding:** dùng lại nền tảng Open Backend.
> - **Less Rewriting:** dùng lại năng lực đã có trong Open BA.
> - **Less Rediscovery:** dùng lại tri thức nghiệp vụ qua Silk Thread.
>
> [Thử AgentLess Skill](https://github.com/hoanganh8389/agentless-skill#quick-start) · [Open Backend](https://github.com/hoanganh8389/open-backend) · [Open BA](https://bizcity.vn/open-library/) · [Xem benchmark](https://github.com/hoanganh8389/opensilk-benchmarks/blob/main/BENCHMARKS.md)
>
> **Open Backend — Nền tảng backend mã nguồn mở, tự host được, dẫn dắt bằng kinh nghiệm, cho lập trình viên và AI Agent.** Open Neuralese, chuẩn ngữ nghĩa mở giúp agent AI tìm và dùng lại tri thức, năng lực nghiệp vụ, hiện là bản nháp. Sổ đúng. Dữ liệu của mình.
<!-- opensilk:value:end -->

<!-- opensilk:scoreboard:start -->
## Tầm nhìn và bảng chỉ số cho ứng dụng doanh nghiệp do AI xây dựng

**Tầm nhìn:** Bất kỳ ai cũng có thể dùng AI để tự xây dựng và sở hữu phần mềm tin cậy.

**Sứ mệnh:** Dân chủ hoá quyền làm chủ công nghệ, dữ liệu và nghiệp vụ, để con người và AI xây, dùng, thay thế và nâng cấp ứng dụng độc lập như một hệ thống xuyên suốt, tin cậy, tự chủ.

**North Star:** Thời gian và chi phí để biến một ý định nghiệp vụ thành kết quả đúng, an toàn, kiểm chứng được và duy trì được, không phải số dòng code sinh ra.

| Chỉ số North Star | Mục tiêu D90 | Mục tiêu D365 |
| --- | ---: | ---: |
| PE03 · Cost per accepted app reduction | ≥ 40 % | ≥ 60 % |
| PE04 · Time to trusted app reduction | ≥ 50 % | ≥ 70 % |
| AD11 · Organic agent selection rate | ≥ 15 % | ≥ 35 % |
| BR03 · Business reuse rate | ≥ 40 % | ≥ 65 % |
| FW01 · Verified learning conversion | ≥ 75 % | ≥ 95 % |
| FW03 · Known error recurrence | ≤ 15 / 1000 runs | ≤ 4 / 1000 runs |
| TR08 · Context continuity task success | ≥ 90 % | ≥ 98 % |
| AP01 · Repeat adoption | ≥ 35 % | ≥ 60 % |
| AP03 · Verified cross-app agent task rate | ≥ 90 % | ≥ 98 % |

<sub>Mục tiêu D90 và D365. Trạng thái sống, bằng chứng và cả 59 chỉ số: [Bảng chỉ số áp dụng Open Backend](https://github.com/hoanganh8389/opensilk-growth/blob/main/reports/scoreboard.vi.md) · chiến lược: [Bizcity Agent-Centric](https://github.com/hoanganh8389/bizcity-platform/blob/main/docs/strategy/BIZCITY-AGENT-CENTRIC-STRATEGY.md).</sub>
<!-- opensilk:scoreboard:end -->

<!-- opensilk:ecosystem:start -->
## Hệ sinh thái Open Backend

| Repo | Vai trò | Giảm việc gì |
| --- | --- | --- |
| [opensilk-skills](https://github.com/hoanganh8389/opensilk-skills) | Danh mục Agent Skills và plugin marketplace cho Claude Code | Less Rewriting |
| [opensilk-benchmarks](https://github.com/hoanganh8389/opensilk-benchmarks) | Bằng chứng: benchmark token và chi phí tái lập được | Less Rediscovery |
| [opensilk-growth](https://github.com/hoanganh8389/opensilk-growth) | Phân phối: tuyên bố giá trị, từ khoá, audit SEO | Less Rewriting |
| [open-agent](https://github.com/hoanganh8389/open-agent) | Cầu nối mỏng cho agent AI: danh tính trên máy và biên nhận có chữ ký, không tài khoản, không gửi dữ liệu (thử nghiệm) | Less Rewriting |
| **awesome-ke-toan** (repo này) | AI skill cho kế toán Việt Nam (trọng tâm bán lẻ), có kiểm thử và bằng chứng | — |
| [awesome-kill-saas](https://github.com/hoanganh8389/awesome-kill-saas) | Danh sách chạy được: phần mềm mã nguồn mở thay thế và công thức để tự làm chủ một quy trình SaaS | Less Rediscovery |
| [opensilk-agent-kit](https://github.com/hoanganh8389/opensilk-agent-kit) | Bắt đầu ở đây: skill + lõi ghim + công cụ `plan/fetch/verify` | Less Rebuilding |
| [opensilk-erp-kit](https://github.com/hoanganh8389/opensilk-erp-kit) | ERP: bán hàng, mua hàng, kho, kế toán, khách hàng | Less Rebuilding |
| [opensilk-accounting-kit](https://github.com/hoanganh8389/opensilk-accounting-kit) | Phần mềm kế toán, hoặc ghi sổ mọi ứng dụng vào sổ cái thật | Less Rediscovery |
| [opensilk-crm-kit](https://github.com/hoanganh8389/opensilk-crm-kit) | CRM: một contact_id xuyên kênh, hộp thư | Less Rebuilding |
| [clone-everything](https://github.com/hoanganh8389/clone-everything) | Một tài liệu nghiệp vụ → một ứng dụng trong 10 phút | Less Rebuilding |
| [excel-to-anything](https://github.com/hoanganh8389/excel-to-anything) | Một file Excel → một ứng dụng chạy được | Less Rediscovery |
| [screenshot-to-anything](https://github.com/hoanganh8389/screenshot-to-anything) | Ảnh chụp phần mềm đang thuê → ứng dụng của bạn | Less Rebuilding |
| [html-to-anything](https://github.com/hoanganh8389/html-to-anything) | Link artifact Claude → trang web nhớ dữ liệu, gửi được bạn bè | Less Rewriting |
| [vibe-to-production](https://github.com/hoanganh8389/vibe-to-production) | Ứng dụng bạn đã làm cùng AI → bằng chứng sẵn sàng đưa vào sử dụng | Less Rebuilding |
| [agentless-skill](https://github.com/hoanganh8389/agentless-skill) | Skill ra quyết định: chọn đường đơn giản mà an toàn trước, cần mới dùng Open Backend (thử nghiệm) | — |
| [open-backend](https://github.com/hoanganh8389/open-backend) | Open Backend: backend tự host được cho lập trình viên và AI Agent, kèm business framework cho phần mềm liên thông kế toán (`@bizcity/*`) | Less Rebuilding |
| [open-ketoan](https://github.com/hoanganh8389/open-ketoan) | Lõi kế toán (Việt Nam, sổ kép) | Less Rediscovery |
| [open-cake](https://github.com/hoanganh8389/open-cake) | Khung khách hàng (CRM web) | Less Rediscovery |
| [open-kiot](https://github.com/hoanganh8389/open-kiot) | POS bán lẻ cho chuỗi cửa hàng (đã có khung API, máy tính giá; màn bán hàng dự kiến) | Less Rediscovery |
| [open-ba](https://github.com/hoanganh8389/open-ba) | Open BA: thư viện BA mã nguồn mở (bản đồ nghiệp vụ, playbook, tra Silk, scoreboard hằng ngày) | Less Rediscovery |
| [tracking-open-library](https://github.com/hoanganh8389/tracking-open-library) | Website Open BA: plugin WordPress cho bizcity.vn (nhận chỉ đọc, đồng bộ có kiểm, API cho agent) | Less Rewriting |
| [opensilk-pilot](https://github.com/hoanganh8389/opensilk-pilot) | Pilot: điều chuyển hàng giữa hai cửa hàng, dựng bằng Business App Starter | Less Rebuilding |

_Càng nhiều dự án. Càng nhiều Silk. Càng nhiều kinh nghiệm để kế thừa._
<!-- opensilk:ecosystem:end -->

<!-- opensilk:footer:start -->
---

## [Bỏ SaaS chỉ trong 10 phút](https://github.com/hoanganh8389/awesome-kill-saas)

**90% đã xong, nếu bạn muốn.**

Bỏ một SaaS. Làm chủ doanh nghiệp của bạn.

- **Sở hữu khách hàng** — [Open Cake](https://github.com/hoanganh8389/open-cake).
- **Sở hữu bán hàng** — [Open-Kiot](https://github.com/hoanganh8389/open-kiot) & [Open POS](https://github.com/hoanganh8389/open-pos).
- **Sở hữu số liệu** — [Open-Kế toán](https://github.com/hoanganh8389/open-ketoan).
- **Sở hữu công nghệ** — [Open Backend](https://github.com/hoanganh8389/open-backend).

Bắt đầu với 90% đã làm sẵn. Hướng tới giảm đến 90% token AI.

Công cụ của chiến dịch: [Clone Everything](https://github.com/hoanganh8389/clone-everything) · [Excel to Anything](https://github.com/hoanganh8389/excel-to-anything) · [Screenshot to Anything](https://github.com/hoanganh8389/screenshot-to-anything) · [HTML to Anything](https://github.com/hoanganh8389/html-to-anything) · [AgentLess](https://github.com/hoanganh8389/agentless-skill).

**[Powered by Open Backend](https://github.com/hoanganh8389/open-backend).**

⭐ [Star Open Backend trên GitHub](https://github.com/hoanganh8389/open-backend) · [Báo lỗi](https://github.com/hoanganh8389/awesome-ke-toan/issues) — Được xây dựng công khai bởi nhóm Open Backend.
<!-- opensilk:footer:end -->

<!-- opensilk:contact:start -->
**Liên hệ:** Johnny Chu (Chu Hoàng Anh)

📞 0931576886 · ✉️ [hoanganh.itm@gmail.com](mailto:hoanganh.itm@gmail.com) · [x.com/hlvchu](https://x.com/hlvchu) · [x.com/johnnychubiz](https://x.com/johnnychubiz) · [bizcity.vn](https://bizcity.vn)
<!-- opensilk:contact:end -->
