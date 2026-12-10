# Cách đồng bộ sổ hóa đơn mua vào — input-invoice-sync

Skill nhận một **lô** hóa đơn (danh sách từ cổng hóa đơn điện tử, XML, ZIP) và **sổ hóa đơn mua vào** hiện có. Nó lập **sổ mới** trong thư mục kết quả. Sổ gốc không bị ghi đè; skill không hạch toán.

## Khóa hóa đơn

Một hóa đơn = **MST người bán + ký hiệu mẫu số + ký hiệu hóa đơn + số hóa đơn**:
- MST bỏ dấu cách, dấu chấm;
- số hóa đơn bỏ số 0 đầu;
- ký hiệu dính mẫu số ("1C26TAA") được tách thành mẫu số 1 + ký hiệu C26TAA.

Open-Kế toán dùng cùng khóa này (cộng thêm chiều mua / bán) khi nhập hóa đơn từ cổng.

## Cột nhận được {#cot}

**Lô (CSV)**: tên cột như skill #006:

| Ý nghĩa | Tên cột nhận được | Bắt buộc |
|---|---|---|
| Ký hiệu | Ký hiệu hóa đơn, Ký hiệu HĐ, Ký hiệu, KHHDon | có |
| Số | Số hóa đơn, Số HĐ, SHDon | có |
| MST người bán | MST người bán, Mã số thuế người bán, MST NCC… | có (thiếu → dòng bị bỏ qua) |
| Mẫu số | Ký hiệu mẫu số, Mẫu số, KHMSHDon | nên có |
| Ngày lập | Ngày lập, Ngày hóa đơn, NLap… | nên có |
| MST người mua | MST người mua, Mã số thuế người mua… | nên có |
| Tổng tiền | Tổng tiền thanh toán, Tổng thanh toán, Tổng tiền… | nên có |
| Trạng thái | Trạng thái hóa đơn, Trạng thái, Tính chất hóa đơn… | nên có |

**XML**: đọc như skill #001. `TCHDon` 1 = thay thế, 2 = điều chỉnh. `TTHDLQuan` cho số hóa đơn gốc, ghi vào cột *HĐ liên quan*.

**Sổ** (CSV): các cột dưới đây, thứ tự tùy ý. Cột thiếu được thêm vào cuối. Cột người dùng tự thêm được giữ nguyên.

| Cột | Ai ghi |
|---|---|
| MST người bán, Tên người bán, MST người mua, Ký hiệu mẫu số, Ký hiệu hóa đơn, Số hóa đơn, Ngày lập, Tổng tiền thanh toán | skill, **chỉ khi thêm dòng mới** (tổng tiền trống thì được điền) |
| Trạng thái, HĐ liên quan, Lần đầu thấy, Lần cuối thấy, Nguồn, Lịch sử | skill |
| Số chứng từ, Ngày hạch toán, Ghi chú, mọi cột khác | **chỉ người dùng** |

## Trạng thái

| Mã | Nhãn trong sổ | Nhận từ chữ |
|---|---|---|
| moi | Hóa đơn mới | trống, "Hóa đơn mới", chữ khác |
| thay-the | Hóa đơn thay thế | "thay thế" (không có "bị"), TCHDon = 1 |
| dieu-chinh | Hóa đơn điều chỉnh | "điều chỉnh" (không có "bị"), TCHDon = 2 |
| bi-dieu-chinh | Đã bị điều chỉnh | "bị điều chỉnh" |
| bi-thay-the | Đã bị thay thế | "bị thay thế" |
| da-huy | Đã hủy | "hủy", "xóa bỏ" |

**Đi tiến**: bậc 0 (mới / thay thế / điều chỉnh) → bậc 1 (bị điều chỉnh) → bậc 2 (bị thay thế / hủy).

| Lô so với sổ | Xử lý |
|---|---|
| Bậc cao hơn, hoặc "mới" → "thay thế / điều chỉnh" | cập nhật, ghi *Lịch sử* |
| Bậc thấp hơn | giữ sổ, báo `STATUS_OLDER_IN_BATCH` (có thể là danh sách tải trước) |
| Cùng bậc, khác nhau (vd. bị thay thế ↔ hủy) | giữ sổ, xung đột `STATUS_CONFLICT` |

Khi trạng thái đổi trên hóa đơn **đã hạch toán** (cột Số chứng từ có giá trị):

| Trạng thái mới | Mức | Việc cần làm |
|---|---|---|
| bị thay thế / hủy | lỗi | điều chỉnh sổ / thuế GTGT đầu vào |
| bị điều chỉnh | cảnh báo | hạch toán thêm hóa đơn điều chỉnh |

## Thứ tự xử lý

1. **Đọc lô.** Bỏ qua và ghi lý do:
   - dòng thiếu khóa (`KEY_INCOMPLETE`);
   - người bán là chính công ty (`NOT_INPUT_INVOICE`);
   - MST người mua khác công ty (`NOT_OUR_INVOICE`).
2. **Gộp các bản của cùng một hóa đơn trong lô** (ví dụ cả CSV lẫn XML):
   - cùng số tiền → một hóa đơn, lấy trạng thái bậc cao nhất, lấy *HĐ liên quan* từ XML;
   - số tiền khác nhau → `BATCH_AMOUNT_CONFLICT`, không nhận.
3. **So với sổ**:
   - chưa có → thêm;
   - có → so số tiền, ngày, trạng thái (xem trên);
   - sổ có hai dòng cùng khóa → `REGISTER_DUPLICATE`, không cập nhật.
4. **Thêm dòng mới** ở cuối sổ, xếp theo ngày lập, MST, ký hiệu, số.
5. **Rà cả sổ sau đồng bộ**:
   - hóa đơn chưa hạch toán (trạng thái bậc 0, chưa có số chứng từ), kèm số ngày từ ngày lập;
   - hóa đơn đã hạch toán bị thay thế / hủy;
   - hóa đơn thay thế / điều chỉnh mà hóa đơn gốc chưa có trong sổ (`RELATED_MISSING`), hoặc chưa đổi trạng thái (`RELATED_NOT_UPDATED`).

## Chạy lại an toàn

- Cùng sổ + cùng lô + cùng ngày → sổ mới **giống hệt từng byte**. Ngày khác chỉ đổi cột *Lần cuối thấy*.
- Nhật ký đồng bộ lưu SHA-256 từng file. File đã đồng bộ được báo `BATCH_ALREADY_SYNCED`.
- `result.json › invariants` kiểm tra hai điều:
  - số dòng sổ chỉ tăng bằng số hóa đơn thêm;
  - mọi ô của cột người dùng giống trước khi đồng bộ.

  Nếu một điều sai, không dùng sổ mới.

## Sổ mở bằng Excel

Excel thường bỏ số 0 đầu của MST khi mở rồi lưu CSV ("0000000001" → "1"). Skill bù lại thành 10 số và báo `TAX_CODE_PADDED`. Để giữ nguyên, mở sổ bằng *Data › From Text/CSV*, chọn cột MST là Text, lưu dạng *CSV UTF-8*.

## Open-Kế toán

Open-Kế toán (commit af5305ec, `apps/api/src/phan-he/thue/authority-invoices/authority-invoice.routes.ts`) có:
- `PUT /api/v1/authority-invoices`: nhập hóa đơn tải từ cổng, khóa (chiều, MST người bán, ký hiệu, số), `ai: 'deny'`;
- `GET /api/v1/authority-invoices/reconcile`: đối chiếu cổng ↔ sổ, quyền `reports:read`.

Skill không gọi các API này, chưa kiểm thử tích hợp. Nhập vào phần mềm do người dùng làm.

## Không làm
- Không hạch toán, không tạo chứng từ, không xóa dòng, không sửa sổ gốc.
- Không tra trạng thái MST người bán (#008 supplier-verification), không tải từ cổng thay người dùng.
