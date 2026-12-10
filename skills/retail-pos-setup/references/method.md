# Cách kiểm tra — retail-pos-setup

Skill đọc bộ file thiết lập trong một thư mục, kiểm từng hạng mục, rồi **chỉ khi hết lỗi** mới lập bản dự thảo cấu hình. Bản dự thảo theo dạng đầu vào các action thiết lập của Open-Kế toán (đọc trong mã, commit af5305ec). Skill không gọi các action đó: chúng đều đặt `ai: 'deny'` (xem `research/open-ketoan-ai-gateway-ledger.md`, OKG-017…020).

Không có thuế suất, hệ thống tài khoản hay điều luật nào trong skill. Mã thuế và tài khoản là của người dùng; skill chỉ kiểm có điền hay chưa và tài khoản có phải dãy số ít nhất 3 chữ số.

## Cột nhận được {#cot}

| File | Cột (tên khác được nhận) | Bắt buộc |
|---|---|---|
| `cua-hang.csv` | **Mã chi nhánh**; Tên chi nhánh; Mã kho; Tên kho; Bảng giá | file + Mã chi nhánh |
| `hang-hoa.csv` | **Mã hàng** (SKU); **Tên hàng**; **ĐVT** (đơn vị cơ bản = đơn vị nhỏ nhất bán lẻ); Mã vạch; Nhóm hàng; Mã thuế bán ra; Đang bán (Có / Không) | file + 3 cột đậm |
| `don-vi-quy-doi.csv` | **Mã hàng**; **ĐVT**; **Tỷ lệ** (số ĐVT cơ bản trong 1 đơn vị này) | không |
| `bang-gia.csv` | **Mã bảng giá**; **Mã hàng**; **ĐVT**; **Giá bán** | file + 4 cột |
| `ton-dau.csv` | **Mã kho**; **Mã hàng**; **ĐVT**; **Số lượng**; Đơn giá vốn | không |
| `thanh-toan.csv` | **Mã**; **Tên hình thức**; **Tài khoản**; Tài khoản ngân hàng; Ghi nợ (Có / Không) | file + 3 cột |
| `ly-do-thu-chi.csv` | **Mã**; **Tên**; **Loại** (Thu / Chi); **Tài khoản đối ứng** | không |
| `so-chung-tu.csv` | **Loại chứng từ**; **Tiền tố**; Số chữ số (mặc định 6); Số bắt đầu (mặc định 1) | không |

Mã hàng, mã kho, mã bảng giá, mã hình thức so không phân biệt hoa thường. Đơn vị tính so bỏ dấu, không phân biệt hoa thường. Tiền đọc kiểu Việt Nam (`8.000`) và tính bằng số thập phân chính xác.

## Kiểm tra

**Lỗi** (chặn bản dự thảo):

| Mã | Khi |
|---|---|
| BRANCH_NO_PRICE_LIST / BRANCH_UNKNOWN_PRICE_LIST / BRANCH_DUP / WAREHOUSE_DUP | chi nhánh không có bảng giá / bảng giá không có trong `bang-gia.csv` / khai hai lần / một kho cho hai chi nhánh |
| ITEM_DUP / ITEM_NO_NAME / ITEM_NO_UNIT / ITEM_NO_CODE | mã hàng lặp (dùng dòng đầu) / thiếu tên / thiếu ĐVT / thiếu mã |
| BARCODE_DUP | một mã vạch gắn từ 2 mặt hàng |
| UNIT_UNKNOWN_ITEM / UNIT_BAD_RATIO / UNIT_DUP | quy đổi cho mã không có / tỷ lệ ≤ 0 / đơn vị khai hai lần |
| ITEM_NO_PRICE | hàng đang bán, không lỗi, không có giá ở bảng giá nào |
| PRICE_UNKNOWN_ITEM / PRICE_UNKNOWN_UNIT / PRICE_BAD / PRICE_DUP | giá cho mã / đơn vị chưa khai / giá trống hoặc âm / hai giá khác nhau cùng ô |
| COMPANY_LIST_UNKNOWN | `--bang-gia-chung` không có trong `bang-gia.csv` |
| STOCK_UNKNOWN_WH / STOCK_UNKNOWN_ITEM / STOCK_UNKNOWN_UNIT / STOCK_NEGATIVE | tồn của kho / mã / đơn vị không có / số lượng âm |
| STOCK_VS_LEDGER | `--so-du-kho` khác Σ giá trị tồn (chỉ khi mọi dòng tồn có giá vốn) |
| PAY_DUP / PAY_NO_ACCOUNT / PAY_BAD_ACCOUNT | hình thức trùng mã / thiếu tài khoản / tài khoản không phải số |
| REASON_DUP / REASON_BAD_TYPE / REASON_NO_ACCOUNT / REASON_BAD_ACCOUNT | lý do trùng mã / loại không phải Thu hoặc Chi / thiếu hoặc sai tài khoản |
| SEQ_DUP_PREFIX / SEQ_BAD / SEQ_NO_PREFIX | hai loại chứng từ cùng tiền tố / số chữ số ngoài 1–12 hoặc số bắt đầu < 1 / thiếu tiền tố |
| BAD_NUMBER | số không đọc được |

**Cảnh báo:**

| Mã | Khi |
|---|---|
| BARCODE_CHECK | mã vạch sai số kiểm tra GS1 (GTIN 8/12/13/14) |
| ITEM_NO_TAX_CODE | hàng đang bán chưa có mã thuế bán ra — kế toán chọn; skill không đề xuất thuế suất |
| PRICE_ZERO | giá 0 |
| PACK_ABOVE_LOOSE | trong cùng bảng giá: giá 1 đơn vị quy đổi > tỷ lệ × giá đơn vị cơ bản |
| PRICE_BELOW_COST | giá < giá vốn bình quân từ tồn đầu, quy về cùng đơn vị: (Σ số lượng × đơn giá vốn ÷ Σ số lượng quy ra ĐVT cơ bản) × tỷ lệ, làm tròn đồng |
| LIST_MISSING_ITEMS | bảng giá của chi nhánh (hoặc bảng giá chung) thiếu hàng đang bán có giá ở bảng khác. Phần mềm có thể lấy giá bảng giá chung khi thiếu — ghi nhận nếu đúng như vậy |
| STOCK_NO_COST / STOCK_VS_LEDGER_INCOMPLETE | dòng tồn chưa có giá vốn / có `--so-du-kho` nhưng còn dòng chưa có giá vốn |
| PAY_BANK_NO_BANK_ACCOUNT / PAY_NO_CASH | tên / mã có "chuyển khoản, QR, thẻ, ngân hàng, POS, ví điện tử" mà không có tài khoản ngân hàng (trừ hình thức ghi nợ) / không có hình thức tiền mặt |
| SEQ_MISSING | chưa đặt cách đánh số cho một loại chứng từ bán lẻ: bán, trả hàng, thu, chi, nhập, chuyển kho, kiểm kê (dòng bị lỗi vẫn tính là đã khai, không báo hai lần) |
| ITEM_ACTIVE_UNKNOWN | cột Đang bán không hiểu — coi là đang bán |

**Thông tin:** PRICE_INACTIVE (hàng ngừng bán có giá), PRICE_LIST_UNASSIGNED (bảng giá chưa gắn chi nhánh), PRICE_NOT_IN_NEW (giá đang dùng không có trong bản mới — giữ nguyên).

Mặt hàng đã có lỗi chặn (mã vạch trùng, thiếu tên / ĐVT) không bị xét tiếp ở ITEM_NO_PRICE và LIST_MISSING_ITEMS, để không báo một việc nhiều lần.

## So với bảng giá đang dùng (`--hien-tai`)

Theo ô (bảng giá, mã hàng, ĐVT): **đổi giá** (cũ, mới, chênh lệch, % = chênh lệch ÷ giá cũ × 100, làm tròn 2 chữ số), **giá mới**, **không có trong bản mới** (giữ nguyên; muốn bỏ thì người có quyền xóa trong phần mềm).

## Bản dự thảo (`ban-du-thao/`, chỉ khi 0 lỗi)

| File | Dạng | Nạp vào (người làm) |
|---|---|---|
| `catalog-import.json` | `{ products[{sku, name, unit, barcode, groupCode, taxOutCode, isActive, units[{unit, ratio, isDefault}]}], priceLists[{code, name, isCompany}], branches[{branchCode, priceListCode}], prices[{sku, priceListCode, unit, price, isDefaultUnit}] }` | Open-Kế toán `core.catalog.import` (POST /api/v1/catalog/import) |
| `payment-methods.json` | `[{code, name, accountCode, bankAccountCode, isReceivable, isActive}]` | `core.payment-method.upsert` (PUT /api/v1/posting/payment-methods/:code) |
| `chi-nhanh-kho.json` | chi nhánh, kho | `core.branch.create`, `core.warehouse.create` |
| `ly-do-thu-chi.json` | `[{code, name, kind, accountCode}]` | `core.posting-reason.upsert` — đối chiếu tên trường trước khi nạp |
| `so-chung-tu.json`, `ton-dau.json` | bảng | chưa có cổng nạp trong Open-Kế toán: cài tay |
| `README.json` | trạng thái `du-thao-cho-duyet`, sha256 từng file, người duyệt trống | — |

Số tiền, tỷ lệ, số lượng ghi dạng **chuỗi thập phân** (`"8000"`, `"48"`): API của Open-Kế toán tự chuyển (`z.coerce.number`), và JSON không mang số thực.

Có lỗi thì không ghi dự thảo, và **xóa các file dự thảo do skill ghi lần trước** trong `<out>/ban-du-thao/` (chỉ các tên ở bảng trên; file khác của người dùng giữ nguyên).

## Không làm
- Không gọi API / MCP ghi; không nạp, sửa, xóa gì trong phần mềm.
- Không chọn thuế suất, mã thuế, tài khoản; không tự điền giá, giá vốn, số lượng.
- Khuyến mại, giá theo nhóm khách, hạn mức giảm giá (hợp đồng chính sách của open-kiot, chưa có mã) chưa thuộc phạm vi.
