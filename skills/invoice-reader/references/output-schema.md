# Dữ liệu ra của invoice-reader (`awesome-ke-toan/invoice@1`)

Số tiền và số lượng là **chuỗi thập phân** (`"18150000"`, `"25.5"`), không dùng số thực. Trường không có trong nguồn là `null`.

```json
{
  "schema": "awesome-ke-toan/invoice@1",
  "source": { "file": "01.xml", "sha256": "…", "format": "xml | ai-extraction" },
  "key": "MST người bán|mẫu số|ký hiệu|số",
  "invoice": { "spec_version": "2.0.1", "type_name": "…", "form_no": "1", "series": "C26TAA", "number": "101",
               "issue_date": "2026-11-05", "currency": "VND", "exchange_rate": "1", "payment_method": "TM/CK",
               "status_flag": null, "related_invoice": null, "tax_authority_code": "…" },
  "seller": { "name": "…", "tax_code": "0000000001", "address": "…" },
  "buyer":  { "name": "…", "tax_code": "…", "address": "…", "buyer_person": "…" },
  "lines": [ { "line_no": "1", "nature": 1, "nature_label": "hang-hoa-dich-vu", "item_code": "…", "item_name": "…",
               "unit": "Hộp", "quantity": "100", "unit_price": "85000", "discount_rate": null,
               "discount_amount": null, "amount": "8500000", "vat_rate": "10%" } ],
  "totals": { "by_rate": [ { "rate": "10%", "taxable_amount": "16500000", "vat_amount": "1650000" } ],
              "total_before_tax": "16500000", "total_vat": "1650000", "trade_discount": "0",
              "total_payable": "18150000", "total_in_words": "…" },
  "method": ["…cách đã tính…"],
  "issues": [ { "code": "…", "severity": "error|warning|info", "field": "…", "message": "…" } ]
}
```

Kết quả cả lô (`result.json`): `summary` (số file, số hóa đơn, có lỗi, trùng, kỳ, tổng sạch theo đơn vị tiền), `invoices[]`, `duplicates[]`, `approval_status`.

## Input: AI extraction

Khi đọc PDF/ảnh, AI ghi một file `.json` (một object hoặc mảng) theo đúng các khối `invoice`, `seller`, `buyer`, `lines`, `totals` ở trên, cộng thêm:

```json
{ "unreadable_fields": ["buyer.address"] }
```

Quy tắc: chép đúng chữ số trên chứng từ (bỏ dấu chấm hàng nghìn: `18.150.000` → `"18150000"`), ngày theo `YYYY-MM-DD`, `nature`: 1 hàng hóa/dịch vụ, 2 khuyến mại, 3 chiết khấu thương mại, 4 ghi chú, 5 hàng hóa đặc trưng. Không đọc chắc → `null` + liệt kê trong `unreadable_fields`.
