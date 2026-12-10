# Định dạng đầu vào

## Tồn kho — [examples/input/ton-kho-mau.csv](../examples/input/ton-kho-mau.csv)
```csv
Mã hàng,Tên hàng,ĐVT,Tồn kho,Giá vốn
VANG-750,Rượu vang đỏ 750ml (thùng 6 chai),Thùng,3,3600000
MUT-TET,Mứt Tết hộp thiếc,Hộp,30,
```
Ô giá vốn trống = chưa có giá vốn (không phải 0). Hàng khuyến mại giá vốn 0 thì ghi rõ `0`.

## Công thức — [examples/input/cong-thuc-gio.json](../examples/input/cong-thuc-gio.json)
```json
{
  "boxes": [{
    "code": "GIO-AN-KHANG", "name": "Giỏ quà An Khang", "model": "physical-kit", "target_quantity": 40,
    "components": [
      { "sku": "VANG-750", "qty": "1", "unit": "Chai", "per_stock_unit": "6" },
      { "sku": "NO-RIB", "qty": "1", "unit": "Nơ", "per_stock_unit": "20", "waste_percent": "5" }
    ],
    "extra_costs": [{ "name": "Công đóng gói", "amount": "20000" }],
    "pricing": { "target_margin_percent": "25", "vat_percent": "8", "round_to": "1000" }
  }],
  "plan": { "GIO-AN-KHANG": 18 }
}
```
Số viết dạng chuỗi không dấu phân cách. `pricing.price_incl_vat` thay cho `target_margin_percent` khi đã có giá bán để tính biên.

## Kết quả (`awesome-ke-toan/tet-gift-box-result@1`)
`summary[]` (mỗi giỏ: giá vốn, tối đa, nút thắt, đạt mục tiêu, giá, biên, số lỗi), `shared_components[]`, `plan_check`, `boxes[]` (chi tiết thành phần, `shortages`, `pricing` với `sensitivity`, `method`, `issues`), `issues[]` (lỗi file tồn), `approval_status`.
