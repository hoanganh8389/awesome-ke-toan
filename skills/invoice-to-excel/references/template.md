# Mẫu cột (`--mau mau-cot.json`)

Mẫu cột cho phép xuất thêm một sheet có **đúng tiêu đề và thứ tự cột** của file mẫu nhập trong phần mềm kế toán bạn dùng. Skill **không** có sẵn mẫu của phần mềm nào: bạn mở file mẫu nhập của phần mềm, chép tiêu đề cột vào đây.

Ví dụ đầy đủ: [../examples/mau-cot-vi-du.json](../examples/mau-cot-vi-du.json).

```json
{
  "ten_sheet": "Mau nhap",
  "dong": "dong-hang",
  "chi_lay": { "huong": "mua-vao", "trang_thai": "sach" },
  "cot": [
    { "tieu_de": "Ngày hóa đơn", "truong": "ngay", "dinh_dang": "dd/mm/yyyy" },
    { "tieu_de": "Số hóa đơn", "truong": "so_hoa_don" },
    { "tieu_de": "Kho", "gia_tri": "KHO-CHINH" }
  ]
}
```

| Khóa | Ý nghĩa |
|---|---|
| `ten_sheet` | Tên sheet (tối đa 31 ký tự). Mặc định `Mau nhap`. |
| `dong` | `hoa-don` (mỗi hóa đơn một dòng, mặc định) hoặc `dong-hang` (mỗi dòng hàng một dòng). |
| `chi_lay.huong` | `mua-vao`, `ban-ra`, `chua-xac-dinh` … Bỏ trống = mọi hướng. |
| `chi_lay.trang_thai` | `sach` (mặc định) hoặc `tat-ca`, hoặc một trạng thái cụ thể (`loi`, `trung`, `dieu-chinh-thay-the`, `ngoai-cong-ty`, `noi-bo`). |
| `cot[].tieu_de` | Tiêu đề cột, không được lặp. |
| `cot[].truong` | Trường lấy dữ liệu (bảng dưới). |
| `cot[].gia_tri` | Giá trị cố định cho mọi dòng (dùng thay `truong`). |
| `cot[].dinh_dang` | `dd/mm/yyyy` (chữ), `ngay` (ô ngày Excel), `so`, `van-ban`. Mặc định theo trường. |

## Trường dùng được

**Mức hóa đơn** (dùng được cả khi `dong` = `dong-hang`):
`huong`, `trang_thai`, `file`, `mau_so`, `ky_hieu`, `so_hoa_don`, `ngay`, `mst_nguoi_ban`, `ten_nguoi_ban`, `dia_chi_nguoi_ban`, `mst_nguoi_mua`, `ten_nguoi_mua`, `dia_chi_nguoi_mua`, `mst_doi_tac` (người bán nếu mua vào, người mua nếu bán ra), `ten_doi_tac`, `tien_te`, `ty_gia`, `hinh_thuc_thanh_toan`, `tien_chua_thue`, `tien_thue`, `chiet_khau_thuong_mai`, `tong_thanh_toan`, `ma_cqt`, `so_hoa_don_goc`.

**Mức dòng hàng** (chỉ khi `dong` = `dong-hang`):
`stt`, `tinh_chat`, `ma_hang`, `ten_hang`, `dvt`, `so_luong`, `don_gia`, `tien_chiet_khau`, `thanh_tien`, `thue_suat`.

Không có trường "tiền thuế từng dòng": hóa đơn XML chỉ ghi tiền thuế theo từng thuế suất; chia ra từng dòng là phép tính có làm tròn, skill không tự làm.

## Lỗi mẫu
Mẫu sai (trường không có, tiêu đề lặp, `dong` sai, định dạng lạ) → script dừng với mã thoát 2 và liệt kê **mọi** lỗi cùng danh sách trường dùng được. Không có file kết quả nào được ghi.
