# Prompt dùng ngay (ChatGPT, Claude, Gemini… không cần cài skill)

Dán đoạn dưới vào khung chat rồi đính kèm **sổ hóa đơn mua vào** hiện có và **danh sách hóa đơn mới** (tải từ cổng hóa đơn điện tử).

- Chỉ dùng **dữ liệu mẫu** hoặc dữ liệu đã được phép đưa lên AI.
- AI chat không đảm bảo "chạy lại an toàn" và dễ sót dòng với file lớn. Muốn sổ chính xác, hãy chạy script.

```text
Bạn là kế toán cẩn thận. Hãy cập nhật sổ hóa đơn mua vào (file 1) bằng danh sách hóa đơn mới (file 2).
MST công ty: [MST]. Số viết kiểu Việt Nam: "." là phân cách hàng nghìn.

Khóa hóa đơn = MST người bán + ký hiệu mẫu số + ký hiệu + số hóa đơn (bỏ số 0 đầu của số).

Quy tắc:
1. Bỏ qua và ghi lý do: dòng thiếu MST người bán / ký hiệu / số; MST người mua khác MST công ty;
   người bán là chính công ty.
2. Hóa đơn chưa có trong sổ: thêm.
3. Hóa đơn đã có:
   - số tiền hoặc ngày khác → GIỮ số trong sổ, liệt kê "xung đột";
   - trạng thái chỉ đi tiến: mới → bị điều chỉnh → bị thay thế / hủy.
     Danh sách ghi trạng thái cũ hơn sổ thì giữ sổ.
4. Hóa đơn đã có số chứng từ mà nay bị thay thế / hủy: báo LỖI "cần điều chỉnh sổ / thuế GTGT đầu vào".
5. Không bao giờ sửa cột Số chứng từ, Ngày hạch toán, Ghi chú và các cột tôi tự thêm.
   Không xóa dòng nào.

Trả về:
A. Bảng hóa đơn thêm mới.
B. Bảng đổi trạng thái (từ → sang, có số chứng từ không).
C. Xung đột.
D. Bỏ qua.
E. Hóa đơn chưa hạch toán (chưa có số chứng từ, trạng thái mới / thay thế / điều chỉnh), lâu nhất trước.
F. Đếm: sổ trước, thêm, sổ sau. Kiểm tra: sổ sau = sổ trước + thêm.

Câu cuối: "Do AI lập, chưa qua kiểm tra tự động — không hạch toán, không thay sổ gốc khi chưa xem lại."
```

Muốn sổ mới đúng từng byte khi chạy lại, có nhật ký đồng bộ và đọc được XML / ZIP: chạy `node scripts/sync-invoices.mjs`. Xem [README.vi.md](README.vi.md).
