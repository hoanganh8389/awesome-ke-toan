# Cách kiểm — tax-inspection-preparation

Skill đối chiếu **danh mục tài liệu do người dùng đưa** với **thư mục hồ sơ**. Nó không chứa danh mục tài liệu, thời hạn hay căn cứ pháp lý nào: Country Pack Việt Nam chưa có quy tắc đã thẩm định (xem `country-packs/vietnam/README.md`). Mẫu `--mau-danh-muc` chỉ có tên tài liệu thường gặp, cột Theo / Từ kỳ / Đến kỳ / Bắt buộc để trống.

## Cột nhận được {#cot}

**`danh-muc-yeu-cau.csv`** (một dòng = một tài liệu phải xuất trình):

| Ý nghĩa | Tên cột | Bắt buộc |
|---|---|---|
| Tài liệu | Tài liệu yêu cầu, Tài liệu, Hồ sơ, Nội dung | có |
| Số thứ tự | STT, Số thứ tự | nên có |
| Mẫu tên tệp | Mẫu tên file, Tên file, Mẫu — `*` chuỗi bất kỳ, `?` một ký tự, không phân biệt hoa thường; nhiều mẫu cách bằng `;` hoặc `\|`; mẫu có `/` so với đường dẫn tương đối, không có thì so với tên tệp | nên có |
| Chu kỳ | Theo, Chu kỳ, Kỳ — `tháng` / `quý` / `năm` (cả "hàng tháng"…); trống = nộp một lần | khi nộp theo kỳ |
| Từ kỳ, Đến kỳ | Từ kỳ, Đến kỳ — `mm/yyyy`, `Qn/yyyy`, `yyyy` theo chu kỳ | khi có chu kỳ |
| Bắt buộc | Bắt buộc — `Không` / `K` / `No` / `0` là không bắt buộc; còn lại (kể cả trống) là bắt buộc | nên có |
| Ghi chú | Ghi chú | không |

Mục không có mẫu tên: khớp khi tên tệp (bỏ dấu, bỏ ký tự đặc biệt) chứa **nguyên các chữ** của tên tài liệu — "Bảng lương" khớp `Bang_Luong-T01.xlsx`, không khớp `bang-luongthuong.txt`.

**Thư mục hồ sơ**: đọc mọi tệp trong mọi thư mục con, bỏ qua liên kết tượng trưng (symlink); tối đa 20.000 tệp. **Kết quả skill** (`--ket-qua`, lặp được; tệp hoặc thư mục `*.json`): `result.json` có `schema` dạng `awesome-ke-toan/<skill>-result@n`.

## Kỳ đọc từ tên tệp

| Dạng | Ví dụ | Kỳ |
|---|---|---|
| năm-tháng | `2026-07`, `2026_07`, `2026.07` | tháng 07/2026 |
| tháng-năm | `07-2026`, `T07_2026` | tháng 07/2026 |
| quý | `Q3-2026`, `Q32026`, `2026Q3`, `2026-Q3` | Q3/2026 |
| năm | số `20xx` đứng riêng (không dính chữ số khác) | năm |

Tháng phải 01–12 hai chữ số. Tệp khớp mục nhưng không đọc được kỳ → PERIOD_UNREADABLE (thông tin), không tính cho kỳ nào.

## Vấn đề báo ra

| Mã | Mức | Khi |
|---|---|---|
| ITEM_MISSING | lỗi | mục bắt buộc chưa có tệp nào |
| PERIOD_MISSING | lỗi (cảnh báo nếu mục không bắt buộc) | mục theo kỳ còn kỳ chưa có tệp |
| EMPTY_FILE | lỗi | tệp 0 byte — không tính là đã có tài liệu |
| REQ_BAD_PERIOD | lỗi | "Theo" lạ, kỳ sai định dạng, từ kỳ > đến kỳ, khoảng > 240 kỳ (mục vẫn được kiểm có / không) |
| RESULT_BAD | lỗi | kết quả skill không đọc được JSON |
| DUP_CONTENT | cảnh báo | hai tệp trở lên cùng SHA-256 |
| TEMP_FILE | cảnh báo | `~$…`, `.~lock…`, `~WRL…`, `*.tmp`, `Thumbs.db`, `.DS_Store`, `desktop.ini` — không khớp mục, không vào danh sách tệp |
| RESULT_CHECKS_NOT_RUN | cảnh báo | kết quả skill có kiểm tra `ran: false` — chưa chạy không có nghĩa là ổn |
| RESULT_UNKNOWN | cảnh báo | tệp JSON không có `schema` của awesome-ke-toan |
| ITEM_OPTIONAL_MISSING | thông tin | mục không bắt buộc chưa có tệp |
| PERIOD_UNREADABLE | thông tin | tệp không đọc được kỳ từ tên |
| UNMATCHED | thông tin | tệp không thuộc mục nào |

**Vấn đề còn mở** = mọi phát hiện mức lỗi / cảnh báo trong các `result.json` đưa vào (đọc `level` hoặc `severity`). **Sẵn sàng** = không còn lỗi của skill này và không còn lỗi mở từ các kết quả trước. "Sẵn sàng" chỉ nói về đủ tệp theo danh mục, không nói về nội dung.

## Danh sách tệp

Mỗi tệp (trừ tệp tạm): đường dẫn tương đối (dấu `/`), kích thước byte, SHA-256, các mục nó thuộc về. `danh-sach-tep.json` ghi riêng danh sách này để lưu cùng biên bản giao nhận.

## Không làm
- Không đổi tên, di chuyển, xóa, nén, gửi hay chia sẻ tệp; `--out` không được nằm trong thư mục hồ sơ.
- Không mở nội dung tệp, không kiểm số liệu (#077, #078, #068 làm việc đó).
- Không tự thêm tài liệu "theo quy định", không nêu thời hạn hay điều luật.
