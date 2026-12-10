# Vietnamese e-invoice XML: findings for the parser (checked 2026-12-10)

## 0. Which spec is current (important)

The brief names QĐ 1450/QĐ-TCT as "the" spec, but it has been replaced twice:

| Spec | Date | Status | Message version (PBan) |
|---|---|---|---|
| QĐ 635/QĐ-TCT | 11/05/2020 | replaced by 1450 | — |
| QĐ 1450/QĐ-TCT (Tổng cục Thuế) | 07/10/2021 | amended by QĐ 1510/QĐ-TCT (21/09/2022); later superseded | 2.0.0 |
| QĐ 1306/QĐ-CT (Cục Thuế) | 13/06/2025 | replaced by 1233 | 2.1.0 (inferred: 1233 lists 2.1.0 as the outgoing version) |
| **QĐ 1233/QĐ-CT (Cục Thuế)** | **27/08/2026, effective on signing** | **current** | **2.1.1** (2.1.0 accepted until **31/12/2026**) |

- QĐ 1233, Điều 2 (read verbatim): it replaces QĐ 1306/QĐ-CT. The tax system must be upgraded before 01/01/2027. During the transition the tax system accepts PBan **2.1.0 and 2.1.1**, with 2.1.0 accepted only until 31/12/2026. It also accepts the signature standards **DSig (XML-DSig) and XAdES**, with DSig accepted only until 09/04/2027. Source: [hethongphapluat 1233](https://hethongphapluat.com/quyet-dinh-1233-qd-ct-nam-2026-ve-quy-dinh-thanh-phan-chua-du-lieu-nghiep-vu-hoa-don-chung-tu-dien-tu-va-phuong-thuc-truyen-nhan-voi-co-quan-thue-do-cuc-truong-cuc-thue-ban-hanh.html), corroborated by [m-invoice](https://minvoice.vn/quyet-dinh-1233-qd-ct-quy-dinh-moi-ve-du-lieu-hoa-don-chung-tu-dien-tu/) and [FAST](https://fast.com.vn/quyet-dinh-1233-qd-ct-ve-thanh-phan-chua-du-lieu-nghiep-vu-hoa-don-chung-tu-dien-tu/).
- Not verified: that 1306 replaced 1450 directly. I could not read the text of 1306 or 1510.
- **What this means for the parser:** it must accept invoices from 2022–2026 in PBan 2.0.0, 2.1.0 and 2.1.1, read signatures in both DSig and XAdES, and tolerate unknown elements. Do not validate against a single closed XSD.
- The element tables in the 1233 annex are paywalled (hethongphapluat, luatvietnam, thuvienphapluat). No official download was found on gdt or mof. The tree below comes from the **QĐ 1450 tables** (luatvietnam full text). The new elements added by 1306 and 1233 are **unknown**.

## 1. Element tree (hóa đơn GTGT; source: QĐ 1450 via luatvietnam unless noted)

Format of each row: tag, meaning, max length, type, requirement. "BB" = bắt buộc (required). "BBNC" = bắt buộc nếu có (required if applicable). "KBB" = không bắt buộc (optional).

```
HDon
├─ DLHDon                      dữ liệu hóa đơn (attribute Id used as signature reference — inferred, not read)
│  ├─ TTChung                  thông tin chung
│  │  ├─ PBan        phiên bản XML          6    string  BB   ("2.0.0" in 1450; 2.1.0/2.1.1 now)
│  │  ├─ THDon       tên hóa đơn            100  string  BBNC
│  │  ├─ KHMSHDon    ký hiệu mẫu số         1    number  BBNC  (values: §3.1)
│  │  ├─ KHHDon      ký hiệu hóa đơn        6    string  BBNC
│  │  ├─ SHDon       số hóa đơn             8    number  BBNC
│  │  ├─ MHSo        mã hồ sơ               20   string  required for per-transaction tax-code invoices
│  │  ├─ NLap        ngày lập               —    date    BB   (format YYYY-MM-DD)
│  │  ├─ SBKe        số bảng kê             50   string  BBNC
│  │  ├─ NBKe        ngày bảng kê           —    date    BBNC
│  │  ├─ DVTTe       đơn vị tiền tệ         3    string  BB   (VND, USD...; QĐ1233 Phụ lục XVI lists 21 codes)
│  │  ├─ TGia        tỷ giá                 7,2  number  BB unless DVTTe = VND
│  │  ├─ HTTToan     hình thức thanh toán   50   string  KBB  (free text, no code list in 1450)
│  │  ├─ MSTTCGP     MST tổ chức cung cấp giải pháp HĐĐT  14  string  KBB
│  │  ├─ MSTDVNUNLHDon  MST đơn vị nhận ủy nhiệm lập HĐ   14  string  BB when delegated
│  │  ├─ TDVNUNLHDon    tên đơn vị nhận ủy nhiệm           400 string  BB when delegated
│  │  ├─ DCDVNUNLHDon   địa chỉ đơn vị nhận ủy nhiệm       400 string  BB when delegated
│  │  ├─ TTHDLQuan   thông tin hóa đơn liên quan (only on replacement/adjustment invoices)
│  │  │  ├─ TCHDon       tính chất hóa đơn       1   number BB   1 = Thay thế, 2 = Điều chỉnh
│  │  │  ├─ LHDCLQuan    loại HĐ có liên quan    1   number BB   (values: §3.4)
│  │  │  ├─ KHMSHDCLQuan ký hiệu mẫu số HĐ liên quan  11 string BB in replacement/adjustment
│  │  │  ├─ KHHDCLQuan   ký hiệu HĐ liên quan    8   string BB in replacement/adjustment
│  │  │  ├─ SHDCLQuan    số HĐ liên quan         8   string BB in replacement/adjustment
│  │  │  ├─ NLHDCLQuan   ngày lập HĐ liên quan   —   date   BB
│  │  │  └─ GChu         ghi chú                 255 string KBB
│  │  └─ TTKhac      thông tin khác (see TTin below)
│  ├─ NDHDon                   nội dung hóa đơn
│  │  ├─ NBan                  người bán
│  │  │  ├─ Ten 400 BB · MST 14 BB · DChi 400 BB
│  │  │  ├─ SDThoai 20 · DCTDTu 50 · STKNHang 30 · TNHang 400 · Fax 20 · Website 100   (all KBB)
│  │  │  └─ TTKhac
│  │  ├─ NMua                  người mua
│  │  │  ├─ Ten 400 BBNC · MST 14 BBNC · DChi 400 BBNC
│  │  │  ├─ MKHang 50 · SDThoai 20 · DCTDTu 50 · HVTNMHang 100 · STKNHang 30 · TNHang 400  (all KBB)
│  │  │  └─ TTKhac
│  │  ├─ DSHHDVu
│  │  │  └─ HHDVu (repeating)
│  │  │     ├─ TChat    tính chất            1    number BB   (values: §3.2)
│  │  │     ├─ STT      số thứ tự            4    number KBB
│  │  │     ├─ MHHDVu   mã hàng              50   string BBNC
│  │  │     ├─ THHDVu   tên hàng             500  string BB
│  │  │     ├─ DVTinh   đơn vị tính          50   string BBNC
│  │  │     ├─ SLuong   số lượng             21,6 number BBNC
│  │  │     ├─ DGia     đơn giá              21,6 number BBNC
│  │  │     ├─ TLCKhau  tỷ lệ % chiết khấu   6,4  number KBB
│  │  │     ├─ STCKhau  số tiền chiết khấu   21,6 number KBB
│  │  │     ├─ ThTien   thành tiền chưa thuế 21,6 number BB except TChat = 4 (ghi chú)
│  │  │     ├─ TSuat    thuế suất            11   string BBNC (values: §3.3)
│  │  │     └─ TTKhac   (vendors put line VAT amount etc. here, e.g. TTin[TTruong='Tiền thuế dòng (Tiền thuế GTGT)'] — Viettel doc; not a standard tag)
│  │  └─ TToan                 thanh toán
│  │     ├─ THTTLTSuat
│  │     │  └─ LTSuat (repeating, one per rate)
│  │     │     ├─ TSuat   11   string BBNC
│  │     │     ├─ ThTien  21,6 number BB    (taxable amount at this rate)
│  │     │     └─ TThue   21,6 number BBNC  (VAT at this rate)
│  │     ├─ TgTCThue   tổng tiền chưa thuế        21,6 number BB
│  │     ├─ TgTThue    tổng tiền thuế             21,6 number BB
│  │     ├─ DSLPhi > LPhi (repeating): TLPhi tên loại phí 100 string BBNC · TPhi tiền phí 21,6 number BBNC
│  │     ├─ TTCKTMai   tổng chiết khấu thương mại 21,6 number BBNC
│  │     ├─ TgTTTBSo   tổng thanh toán bằng số    21,6 number BB
│  │     ├─ TgTTTBChu  tổng thanh toán bằng chữ   255  string BB
│  │     └─ TTKhac
│  └─ TTKhac
├─ DLQRCode                    dữ liệu QR (if any)
├─ MCCQT                       mã của cơ quan thuế, 34 ký tự (only on invoices with a tax-authority code)
└─ DSCKS                       chữ ký số
   ├─ NBan      chữ ký người bán (or of the delegated issuer)
   ├─ NMua      chữ ký người mua (optional)
   ├─ CQT       chữ ký cơ quan thuế (only on invoices with a tax-authority code)
   └─ CCKSKhac  other signatures (optional)
```

**TTKhac/TTin** (extension mechanism, can appear at many levels):
- `TTruong`: field name (BB).
- `KDLieu`: data type (BB). Phụ lục III in 1233 allows `string`, `numeric`, `dateTime`, `date`.
- `DLieu`: value (BB).

Vendors carry a lot of data here: district, city, line VAT, lot number, expiry date, secret lookup code. Parse it generically into key/value pairs.

Sources:
- 1450 tables: [luatvietnam 1450](https://luatvietnam.vn/thue/quyet-dinh-1450-qd-tct-bo-tai-chinh-210675-d1.html), read through a summarising fetch tool. Tag names and lengths are exact; the Vietnamese labels are condensed.
- XPaths corroborated by the [Viettel template guide](https://docs.google.com/document/d/1PpE48Z-C64RTpZEfJlrh88uPJvuMYio2/export?format=pdf) (vendor document, 6/2024).
- Tag naming rule from QĐ 635: tags are written without diacritics, run together and abbreviated.

**Element names to be aware of:**
- `DCDVNUNLHDon` is the expected name. One fetch rendered it as "DCDVNUNLDon", a likely typo. Viettel's document shows `DCDVNUNLHDon`.
- The QĐ 1450 table lists `MHSo` (mã hồ sơ), but the Viettel mapping places it under TTChung as `MHSo`.

## 2. Formats

- **Date** (`NLap`, `NBKe`, `NLHDCLQuan`): `YYYY-MM-DD`. **DateTime**: `YYYY-MM-DDThh:mm:ss`. Both are in GMT+7 (+07:00). This comes from the general rules of QĐ 1450 ([hoatieu](https://hoatieu.vn/phap-luat/quyet-dinh-1450-qd-tct-2021-211892)). QĐ 1233 repeats the rule with examples `2026-07-22` and `2026-07-24T18:39:30` ([m-invoice](https://minvoice.vn/quyet-dinh-1233-qd-ct-quy-dinh-moi-ve-du-lieu-hoa-don-chung-tu-dien-tu/)).
  - Parser advice: accept an optional time and timezone part on `NLap` too. Some vendors emit dateTime there (inferred, not verified).
- **Numbers**: up to 21 digits, excluding the decimal separator and minus sign, with up to 6 decimal places ("21,6"). The decimal separator is `.` (XML convention; inferred, not quoted). Negative values are allowed, for adjustments and discounts.
- **Encoding**: UTF-8. This is stated in QĐ 635 per search snippets; I did not re-read it in 1450 or 1233.
- **Tax-return periods** (not on invoices): QĐ 1233 Phụ lục VII uses `MM/YYYY` for monthly and quarterly periods and `DD/MM/YYYY` for daily ones.

## 3. Value lists

### 3.1 KHMSHDon: ký hiệu mẫu số (QĐ 1233 Phụ lục II, per NĐ 254 and TT 91)

| Value | Meaning |
|---|---|
| 1 | HĐĐT giá trị gia tăng |
| 2 | HĐĐT bán hàng |
| 3 | HĐĐT bán tài sản công |
| 4 | HĐĐT bán hàng dự trữ quốc gia |
| 5 | Other documents with invoice content (tem, vé, thẻ, phiếu thu điện tử...) |
| 6 | Chứng từ điện tử dùng như hóa đơn (phiếu xuất kho kiêm vận chuyển nội bộ, phiếu xuất kho gửi bán đại lý) |
| 7 | **new:** Hóa đơn thương mại điện tử |
| 8 | **new:** HĐ GTGT tích hợp biên lai thu thuế, phí, lệ phí |
| 9 | **new:** HĐ bán hàng tích hợp biên lai thu thuế, phí, lệ phí |

- Values 1–6 match the TT 78 / TT 32 era. Values 7–9 are new under TT 91. The "new" labels are inferred: I did not read the TT 78 list in this session.
- Legacy symbols (KHMSHDCLQuan on old related invoices) are 11 characters, e.g. `01GTKT0/001` for NĐ 51 and NĐ 04 invoices. NĐ 123 paper invoices use forms such as `01GTKT`, `02GTTT` and `07KPTQ`. This is why KHMSHDCLQuan has length 11.
- KHHDon (6 characters) structure, per TT 78/32/91: C/K (has or lacks a tax-authority code) + 2-digit year + a letter for the invoice type + 2 letters chosen by the seller. **Not re-verified in this session.** Source needed: TT 91 Phụ lục I.

### 3.2 TChat: tính chất dòng hàng (QĐ 1233 Phụ lục IV)

| Value | Meaning |
|---|---|
| 1 | Hàng hóa, dịch vụ |
| 2 | Khuyến mại |
| 3 | Chiết khấu thương mại (when the discount is shown as a line) |
| 4 | Ghi chú/diễn giải |
| 5 | **new:** Hàng hóa đặc trưng (see §5) |

- Values 1–4 are corroborated by TB 92/TB-TCT 2021 ([hethongphapluat](https://hethongphapluat.com/thong-bao-92-tb-tct-5564bc7eb9a4e3abce37c24c5a30d8cc.html)).
- Value 5 comes from [luatvietnam 1233](https://luatvietnam.vn/thue/quyet-dinh-1233-qd-ct-2026-quy-dinh-thanh-phan-du-lieu-hoa-don-chung-tu-dien-tu-446016-d1.html). The Viettel 2024 templates already filter `TChat = 5`.
- Inferred: 5 may have existed under 1306/2.1.0 already.

### 3.3 TSuat: thuế suất (QĐ 1233 Phụ lục V; string, max 11)

| Value | Meaning |
|---|---|
| `0%` | 0% |
| `5%` | 5% |
| `8%` | 8% (reduced rate; NQ 204/2025 runs to 31/12/2026) |
| `10%` | 10% |
| `KCT` | Không chịu thuế GTGT |
| `KKKNT` | Không kê khai, tính nộp thuế GTGT |
| `KHAC:AB.CD%` or `KHAC` | Other rate. `:AB.CD` is required when the rate is known, e.g. `KHAC:5.26%` or `KHAC:7%`. Plain `KHAC` is allowed for taxpayers under "Điều 30 Thông tư 89/2026/TT-BTC" (that citation is unverified, see §6). |
| `CTTC` | **new:** rate on finance-lease (cho thuê tài chính) invoices |
| `KTPVDC` | **new:** Không thuộc phạm vi điều chỉnh của Luật thuế |
| `KTGTT` | **new:** Không tính vào giá tính thuế GTGT |

- Sources: [luatvietnam 1233](https://luatvietnam.vn/thue/quyet-dinh-1233-qd-ct-2026-quy-dinh-thanh-phan-du-lieu-hoa-don-chung-tu-dien-tu-446016-d1.html) and [MISA meInvoice 06/10/2026](https://www.meinvoice.vn/?p=40559).
- The old (1450) list was 0%, 5%, 10%, KCT, KKKNT, KHAC:AB.CD. QĐ 1510 (2022) added `8%`, per MISA citing "khoản 17 Phụ lục QĐ 1510".
- Under TT 103/2014, plain KHAC used to be allowed for the "Điều 11" group.
- Parser rules:
  - Treat TSuat as a string. Values like `8%` are not numbers.
  - Map `KCT`, `KKKNT`, `KTPVDC`, `KTGTT` and `CTTC` to non-numeric categories.
  - Parse `KHAC:x%` with the regex `^KHAC(:\d{1,2}(\.\d{1,2})?%)?$`. The regex is inferred from the examples.

### 3.4 LHDCLQuan: loại hóa đơn có liên quan (QĐ 1233 Phụ lục VI, "hình thức hóa đơn bị thay thế/loại áp dụng")

| Value | Meaning |
|---|---|
| 1 | HĐĐT theo NĐ 123/2020 and NĐ 70/2025 |
| 2 | HĐĐT có mã xác thực theo QĐ 1209/QĐ-BTC and 2660/QĐ-BTC (era of NĐ 51/04) |
| 3 | Other NĐ 51/2010 and NĐ 04/2014 invoices |
| 4 | Hóa đơn đặt in theo NĐ 123/2020 |
| 5 | **new:** HĐĐT theo NĐ 254/2026 |

- Source: luatvietnam 1233. The page did not label which tag this appendix feeds. Mapping it to LHDCLQuan is my inference, because 1450 says LHDCLQuan → "Phụ lục VI".

### 3.5 TCHDon: tính chất hóa đơn (inside TTHDLQuan)

| Value | Meaning |
|---|---|
| 1 | Thay thế (replacement) |
| 2 | Điều chỉnh (adjustment) |

- Sources: the 1450 text (luatvietnam) and TB 92/2021.
- Not verified: whether 1233 adds more values.

### 3.6 Reason codes for adjustment and replacement (QĐ 1233 Phụ lục XVII; new)

| Code | Reason | TT 91 provision |
|---|---|---|
| 1 | Project settlement or regulated price change | Đ.10 K.5 a.1 |
| 2 | Per a competent authority's conclusion | a.2 |
| 3 | EVN wholesale electricity price | a.3 |
| 4 | Chiết khấu thương mại | b |
| 5 | Returned goods (non-registrable assets) | c.1 |
| 6 | Replacement for returned registrable assets | c.2 |
| 7 | Insurance fee refunds or reductions, other revenue reductions | c.3 |
| 8 | Cancelled or terminated transactions, prepaid services | c.4 |
| 9 | Fee refunds by credit or payment institutions | d |
| 10 | Prepaid telecom | đ |
| 11 | Natural-gas FX conversion | e |
| 12 | Airline ticket exchange or refund | Đ.10 K.1 d |
| 13 | Invoice issued with errors | Đ.10 |
| 14 | Replacement of an erroneous cash-register invoice | Đ.10 K.1 c |

- Source: luatvietnam 1233. Wording is paraphrased; the codes are exact.
- MISA says the "new XML standard" requires the reason to be declared by code. **The tag name holding this code is unknown.** It is probably a new child of TTHDLQuan. Do not guess it; obtain the 1233 annex.

## 4. How replacement and adjustment invoices are flagged

- The new invoice carries `DLHDon/TTChung/TTHDLQuan`:
  - `TCHDon` is 1 (thay thế) or 2 (điều chỉnh).
  - It references the original invoice through `LHDCLQuan`, `KHMSHDCLQuan`, `KHHDCLQuan`, `SHDCLQuan` and `NLHDCLQuan`, plus an optional `GChu`.
- Under 2.1.1 it should also carry a reason code from Phụ lục XVII. The tag name is unknown.
- Adjustment amounts can be negative (decrease) or positive (increase) on line items and totals.
  - Inferred from practice. The sign convention for discounts is a known question to MOF that I did not resolve.
- Under TT 91 Điều 10, errors only in name or address (not MST, amount, rate, tax or goods) need only a notice to the buyer on Mẫu 04/SS-HĐĐT, with no new invoice. Errors on cash-register invoices and on invoices for registrable assets require a **replacement** invoice. Source: [vanban.chinhphu.vn TT 91](https://vanban.chinhphu.vn/?pageid=27160&docid=219006), via search snippet.
- NĐ 70/2025 removed the old option of cancelling an e-invoice for errors (from 01/06/2025).
- A parser does not need to handle "hủy" (cancellation) XML for invoices after 01/06/2025. Older data may still reference TB 04/SS cancellations. This is inferred.

## 5. Hàng hóa đặc trưng (TChat = 5; QĐ 1233 Phụ lục XV)

These are extra tags, probably placed inside HHDVu. The placement is not verified.

- **Loại 1, cars and motorbikes:** SKhung, SMay, LTSan (1 = ô tô, 2 = mô tô), TTTSan (0 = new, 1 = used), XXu (0 = domestic, 1 = imported), SGCNATKThuat, SSPKTCLXXuong, MNSXuat, TLTSDKy, NSXuat, TTMai, TNHieu, KLXe, TTLVHCSuat, TTai (9,2), SCNgoi, SBKSoat.
- **Loại 2, transport:** BKSPTVChuyen, DDi, DDen.
- **Loại 3, transport via digital or e-commerce platforms:** THHVChuyen, TNGHang, DCNGHang, MSTNGHang, MDDNGHang (12, numeric).
- **Loại 4, land and registrable assets:** TTTDat, TTTSGLTDat.

## 6. Unknowns and traps

1. **The current tag tables (1233, PBan 2.1.1) were not obtained.**
   - New or renamed elements since 1450 are unknown: the reason-code tag, the container for hàng hóa đặc trưng, any MST/CCCD-of-buyer fields (likely under NĐ 254 for household businesses), and QR fields.
   - Action: buy or download the 1233 annex (luatvietnam, thuvienphapluat or hethongphapluat, Word/PDF), or ask an e-invoice provider for the 2.1.1 XSD.
2. **Signatures.** XAdES (new) and XML-DSig (old) both appear inside `DSCKS/*`. The parser should ignore or verify signatures separately and never depend on their internal structure.
3. **The `DLHDon` Id attribute and namespaces** were not confirmed. Parse with local names and ignore namespaces.
4. **"Thông tư 89/2026/TT-BTC"** appears in Phụ lục V (KHAC exception) of 1233 as rendered by luatvietnam. I did not verify this document. It may be a different circular, for example on household business accounting or tax, or a transcription error. The equivalent clause in the 1450 era cited TT 103/2014.
5. **Container element.** Invoices fetched from hoadondientu.gdt.gov.vn or sent to the tax authority may be wrapped in a `TDiep` message (TTChung: PBan, MNGui, MNNhan, MLTDiep, MTDiep, MTDTChieu, MST, SLuong; then DLieu > HDon). Source: [hoatieu 1450](https://hoatieu.vn/phap-luat/quyet-dinh-1450-qd-tct-2021-211892). The parser should locate `HDon` anywhere in the tree.
6. **Vendors differ** in what they put into TTKhac, for example line VAT amount and "Thành tiền thanh toán". The standard line has no VAT amount; per-rate VAT is only in TToan/THTTLTSuat/LTSuat. Compute or accept vendor fields, but reconcile against LTSuat.
7. **Hóa đơn bán hàng (KHMSHDon = 2)** has no TSuat at line level in the classic model. The HKD revenue-percentage reduction under NQ 204 is noted in text and is not a TSuat value. This is inferred and not verified for 2.1.1.
