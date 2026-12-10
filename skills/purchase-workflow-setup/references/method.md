# Cách kiểm — purchase-workflow-setup

Skill đọc quy trình mua hàng người dùng khai, tìm lỗi cấu hình, chạy thử trên chứng từ cũ và lập **dự thảo** quy trình duyệt theo khuôn workflow runtime của open-ketoan. Mọi ngưỡng tiền, số cấp, sai lệch cho phép đến từ file của người dùng; skill không có con số mặc định và không chứa quy định pháp luật nào.

## Cột nhận được {#cot}

Tên cột không phân biệt hoa thường, có dấu hay không. Tiền theo kiểu Việt Nam (`20.000.000`); sai lệch là phần trăm (`2`, `2%`, `0,5`).

**Thư mục cấu hình** (bắt buộc cả ba file):

| File | Cột (bắt buộc **đậm**) | Ghi chú |
|---|---|---|
| `quy-trinh.csv` | **Bước**, **Dùng**, Sai lệch cho phép (%), Ghi chú | Bước: Đề nghị mua, Đặt hàng, Nhận hàng, Hóa đơn, Thanh toán, Trả hàng — mỗi bước một dòng, Dùng = Có / Không. Sai lệch chỉ có nghĩa ở Nhận hàng (so với đơn đặt) và Hóa đơn (so với phiếu nhập) |
| `han-muc-duyet.csv` | **Cấp**, **Vai trò duyệt**, **Từ số tiền** | Cấp 1, 2, 3… liên tục; cấp 1 từ 0; ngưỡng tăng dần. Chứng từ cần mọi cấp có "từ số tiền" ≤ số tiền của nó |
| `phan-cong.csv` | **Người**, **Vai trò**, Bước, Kiêm nhiệm được chấp nhận | Bước: các bước người đó được làm, cách nhau bằng `;`. Vai trò trùng tên với Vai trò duyệt → người đó duyệt được cấp ấy và mọi cấp thấp hơn |

**Thư mục chứng từ cũ** (`--lich-su`, không bắt buộc, file nào có thì kiểm file đó): `de-nghi.csv`, `don-dat.csv`, `phieu-nhap.csv`, `hoa-don.csv`, `thanh-toan.csv`, `tra-hang.csv`.

| Cột | Tên nhận được |
|---|---|
| Số | Số, Số chứng từ, Số phiếu, Số hóa đơn |
| Ngày | Ngày (dd/mm/yyyy) |
| Tham chiếu | Tham chiếu, Theo chứng từ, Số tham chiếu — số chứng từ bước trước |
| NCC | NCC, Nhà cung cấp, Mã NCC |
| Số tiền | Số tiền, Tổng tiền, Thành tiền |
| Người lập | Người lập |
| Người duyệt | Người duyệt — theo thứ tự cấp, cách nhau bằng `;` (chỉ ở file của bước duyệt) |

Bước trước của mỗi bước: Đặt hàng ← Đề nghị mua; Nhận hàng ← Đặt hàng; Hóa đơn ← Nhận hàng; Thanh toán ← Hóa đơn; Trả hàng ← Nhận hàng. **Bước duyệt** là Đề nghị mua nếu dùng, không thì Đặt hàng.

## Kiểm cấu hình

| Mã | Mức | Khi |
|---|---|---|
| `STEP_UNDECLARED` | lỗi | Bước không có dòng Có / Không — skill không đoán |
| `STEP_UNKNOWN`, `STEP_DUP`, `STEP_BAD` | lỗi | Tên bước lạ, khai hai lần, Dùng không phải Có / Không |
| `TOLERANCE_MISSING`, `TOLERANCE_BAD` | lỗi | Nhận hàng / Hóa đơn dùng cùng bước trước mà chưa khai sai lệch; sai lệch ngoài 0–100 |
| `ORDER_GAP` | lỗi / cảnh báo | Trả hàng mà không Nhận hàng (lỗi); Thanh toán mà không Hóa đơn (cảnh báo) |
| `TIER_NONE`, `TIER_BAD`, `TIER_GAP`, `TIER_ORDER`, `TIER_NO_PERSON` | lỗi | Không cấp nào; dòng sai; cấp 1 không từ 0; cấp không liên tục hoặc ngưỡng không tăng; không ai giữ vai trò của cấp |
| `STEP_NO_PERSON` / `STEP_NOT_USED` | lỗi / cảnh báo | Bước dùng mà không ai làm / người được giao bước không dùng |
| `SOD_CONFLICT` / `SOD_ACCEPTED` | cảnh báo / thông tin | Một người giữ cả hai việc của cặp Đặt hàng–Nhận hàng, Hóa đơn–Thanh toán, Nhận hàng–Thanh toán; có ghi lý do ở cột Kiêm nhiệm được chấp nhận thì chỉ là thông tin |
| `SOD_DEADLOCK` | lỗi | Người lập chứng từ của bước duyệt lại là người duy nhất duyệt được một cấp: vì người duyệt phải khác người lập, chứng từ của họ từ mức đó không ai duyệt được |

Các cặp tách nhiệm là **thông lệ kiểm soát nội bộ**, không phải quy định pháp luật; người dùng được chấp nhận kiêm nhiệm.

## Chạy thử trên chứng từ cũ

| Kiểm | Mã | Mức |
|---|---|---|
| H1 Có chứng từ bước trước | `PREV_MISSING` (không ghi tham chiếu), `PREV_NOT_FOUND` (tham chiếu không có trong file bước trước) | lỗi — quy trình mới sẽ chặn |
| H2 Đủ cấp duyệt, đúng quyền, không tự duyệt | `APPROVAL_SHORT`, `APPROVER_NO_RIGHT` (người duyệt thứ k phải giữ cấp ≥ k), `SELF_APPROVAL` | lỗi |
| H4 Nhận hàng / Hóa đơn trong sai lệch | `OVER_TOLERANCE` khi \|số tiền − bước trước\| × 100 > sai lệch × bước trước (đúng bằng thì không báo); chưa khai sai lệch → `CHECK_SKIPPED` | cảnh báo |
| H5 Trả hàng không vượt phiếu nhập | `RETURN_OVER` (cộng mọi phiếu trả theo cùng phiếu nhập) | lỗi |
| H6 Chia nhỏ né hạn mức | `SPLIT`: cùng người lập, cùng NCC, cùng ngày, tổng cần nhiều cấp hơn từng chứng từ | cảnh báo |
| H7 Người lập | `PERSON_UNKNOWN`, `PERSON_NO_STEP`, `SAME_PERSON` (một người lập cả hai chứng từ của một cặp tách nhiệm, chưa chấp nhận) | cảnh báo |

File của bước không dùng → `HISTORY_STEP_OFF` (không kiểm). Kiểm nào không chạy được ghi ở sheet *Kiem tra* kèm lý do. Tiền cộng / so bằng số thập phân chính xác (không dùng số dấu phẩy động).

## Bản dự thảo

Chỉ lập khi cấu hình **0 lỗi**. Loại: `<phân hệ>.purchase-request` (hoặc `.purchase-order` nếu không dùng Đề nghị mua); phân hệ mặc định `mua-hang`, đổi bằng `--phan-he`.

- Trạng thái: `draft` → `cho_duyet_1` … `cho_duyet_n` (pending) → `da_duyet` (approved); `da_huy` (cancelled).
- `submit`: người có `documents:write` gửi chứng từ của mình; gửi chứng từ người khác cần `documents:edit-all` (`owner`). `approve`: `sod: true` (người duyệt khác người lập); ≥ 2 cấp dùng `levels` nối tiếp, mỗi cấp quyền `<phân hệ>:approve-k`; 1 cấp là chuyển thường. `reject`: về `draft`, quyền theo cấp đang chờ, **phải ghi lý do**. `cancel`: chỉ từ `draft`.
- `han-muc-duyet.json`: ngưỡng từng cấp — phân hệ tính `levelsRequired` = số cấp có "từ số tiền" ≤ số tiền. Runtime không tự tính số cấp theo tiền.
- `phan-quyen.json`: vai trò → `documents:write` (nếu được làm bước nào) + `approve-1…k`.
- Trước khi ghi, bản dự thảo qua bộ kiểm khuôn (`lintWorkflow`) chép lại luật của runtime: tên trạng thái / động từ / quyền, nhóm trạng thái, chuỗi `levels` nối nhau và kết thúc ở approved, không `sod` cùng `owner`, quyền không dùng tiền tố của lõi.

**Đã thử với runtime thật** (open-ketoan @af5305ec, `packages/platform/src/core/workflow.ts`, bản clone không ở main): `parseWorkflow` nhận cả bản 3 cấp và 1 cấp; `plan` cho đúng: 8.000.000 cần 1 cấp → `da_duyet`; 35.000.000 cần 2 cấp → `cho_duyet_2`, Cửa hàng trưởng bị từ chối ở cấp 2, Quản lý vùng duyệt → `da_duyet`; người lập tự duyệt bị chặn (tách nhiệm); trả lại thiếu lý do bị chặn; hủy từ trạng thái chờ bị chặn.

## Liên quan tới open-ketoan

- Không có loại chứng từ đề nghị mua (`PURCHASE_KINDS`, `modules/mua-hang/domain/src/engine.ts:25`) — OKG-027.
- Quy trình chứng từ mua hiện tại (`apps/api/src/phan-he/mua-hang/purchase-document.workflow.yaml`) duyệt một bước, chưa có `levels`, chưa có cấu hình ngưỡng theo tiền — OKG-028.
- `mua-hang.purchase.analyze` (kiểm trước khi ghi) `ai: 'read'` nhưng `mcp: false`; gửi / duyệt / vượt kiểm `ai: deny` (`apps/api/src/phan-he/mua-hang/routes.ts`) — OKG-029.
