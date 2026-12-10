---
name: tet-gift-box-builder
description: Plan Tết gift baskets / hampers (giỏ quà Tết, hộp quà, combo quà tặng) from a stock list and box recipes — cost per box with unit conversion (thùng→chai) and waste, how many boxes current stock allows, the bottleneck item, shortages and purchase cost for a target quantity, selling price for a target margin, cost sensitivity, and a check when several boxes share stock. Use when a shop or retail chain designs gift boxes or bundles. Planning only; does not change stock, prices or books. Part of OpenSilk's awesome-ke-toan; no OpenSilk product needed.
license: MIT
metadata:
  catalog-id: "033"
  version: "0.1.0"
  maturity: "L2"
---

# Lập giỏ quà Tết (tet-gift-box-builder)

Từ **tồn kho + công thức giỏ** ra: giá vốn mỗi giỏ, làm được tối đa bao nhiêu giỏ, thiếu gì để đạt mục tiêu, nên bán giá bao nhiêu. **Chỉ lập kế hoạch**: không trừ kho, không đổi giá, không ghi sổ.

## Khi nào dùng
Chủ cửa hàng/chuỗi thiết kế giỏ quà, hộp quà, combo; kế toán kho cần tính định mức và giá vốn giỏ; mua hàng cần biết phải nhập thêm gì.

## Dữ liệu vào
- Tồn kho CSV: `Mã hàng, Tên hàng, ĐVT, Tồn kho, Giá vốn` (giá vốn theo ĐVT tồn kho).
- Công thức JSON: mỗi giỏ có `components` (`sku`, `qty`, `unit`, `per_stock_unit` khi đơn vị giỏ khác đơn vị tồn — vd 1 thùng = 6 chai, `waste_percent` hao hụt), `extra_costs` (hộp, giấy, công đóng gói), `target_quantity`, `pricing` (`target_margin_percent` hoặc `price_incl_vat`, `vat_percent` **do người dùng nhập**, `round_to`), `model` (`physical-kit` giỏ đóng sẵn | `virtual-combo` combo ảo), và `plan` tùy chọn. Mẫu: [references/input-formats.md](references/input-formats.md).

## Quy trình
1. Nếu chạy được lệnh: `node scripts/build-giftbox.mjs ton-kho.csv cong-thuc.json --out ket-qua-gio-qua` → `tong-hop.csv`, `dinh-muc.csv`, `thieu-hang.csv`, `result.json`.
2. Nếu người dùng chỉ mô tả bằng lời: dựng công thức JSON từ mô tả, **hỏi lại** mọi số còn thiếu (giá vốn, tồn, quy đổi đơn vị, thuế suất), rồi chạy.
3. Không chạy được script: tính theo [references/method.md](references/method.md) và nói rõ *"AI tính tay, chưa chạy kiểm tra tự động"*.
4. Trình bày: giá vốn/giỏ (kèm bảng thành phần), số giỏ tối đa + nút thắt, thiếu hàng và chi phí mua thêm, giá đề xuất + biên thực tế + độ nhạy ±5%/±10%, thành phần dùng chung giữa các giỏ, kế hoạch có khả thi không.

## Quy tắc bắt buộc
- Thiếu giá vốn → **không tự điền**, không đề xuất giá; báo `MISSING_COST`.
- Không tự chọn thuế suất VAT; dùng số người dùng nhập và ghi chú phải kiểm tra với kế toán thuế.
- Biên lãi tính trên **giá chưa VAT**: (giá chưa VAT − giá vốn) / giá chưa VAT.
- Giỏ đóng sẵn (`physical-kit`) là thành phẩm: cần mã hàng cho giỏ và chứng từ lắp ráp (xuất thành phần, nhập giỏ) do kế toán duyệt. Combo ảo không tạo mã thành phẩm. Không trộn hai mô hình.
- Thành phần dùng chung: số giỏ tối đa từng loại tính riêng — phải kiểm tra `plan` khi làm nhiều loại cùng lúc.
- Tồn âm tính như 0 và cảnh báo.

## Giới hạn
Giá vốn lấy nguyên từ file, không tính lại theo FIFO/bình quân; không xác định chính sách khuyến mại hay thuế. Chi tiết: `manifest.json › known_limits`.
