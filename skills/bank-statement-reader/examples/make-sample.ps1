# Builds the two sample .xlsx statements in examples/input with Microsoft Excel (COM), so the samples are files Excel
# really wrote. DỮ LIỆU MẪU — the bank, account numbers (00000000xx), names and amounts are invented; the layout is a
# generic export (bank header block, table, total row), not any real bank's format.
# Run: powershell -File examples/make-sample.ps1
$ErrorActionPreference = 'Stop'
$x = New-Object -ComObject Excel.Application
$x.DisplayAlerts = $false
function Fill($ws, $r0, $rows) {
  for ($i = 0; $i -lt $rows.Count; $i++) { for ($j = 0; $j -lt $rows[$i].Count; $j++) {
    $v = $rows[$i][$j]; if ($null -eq $v) { continue }
    $c = $ws.Cells.Item($r0 + $i, $j + 1)
    # Every cell goes through .Formula as a string; a leading ' keeps text (account numbers, "+2.345", "45.000.000").
    if ($v -is [datetime]) { $c.Formula = [string]$v.ToOADate(); $c.NumberFormat = 'dd/mm/yyyy' }
    elseif ($v -is [string]) { $c.Formula = $v }
    else { $c.Formula = [string]::Format([cultureinfo]::InvariantCulture, '{0}', $v) }
  } }
}
$d = { param($s) [datetime]::ParseExact($s, 'dd/MM/yyyy', $null) }
try {
  # 1) 01–15/11: separate Ghi nợ / Ghi có columns, real date cells, one amount typed as text, a wrapped description,
  #    total row and closing balance under the table.
  $wb = $x.Workbooks.Add(); $ws = $wb.Worksheets.Item(1); $ws.Name = 'Sao ke'
  Fill $ws 1 @(
    @('NGÂN HÀNG MẪU — DỮ LIỆU MẪU'),
    @('SAO KÊ TÀI KHOẢN'),
    @('Số tài khoản:', "'0000000001"),
    @('Chủ tài khoản:', 'CÔNG TY MẪU A'),
    @('Loại tiền:', 'VND'),
    @('Từ ngày 01/11/2026 đến ngày 15/11/2026'),
    @('Số dư đầu kỳ:', 50000000))
  Fill $ws 9 @(
    @('STT', 'Ngày giao dịch', 'Số tham chiếu', 'Nội dung', 'Ghi nợ', 'Ghi có', 'Số dư'),
    @(1, (& $d '02/11/2026'), 'FT001', 'CT KHACH HANG A THANH TOAN HD 101', $null, 18150000, 68150000),
    @(2, (& $d '03/11/2026'), 'FT002', 'TT tien hang PC0012 Cong ty Mau C', 6840000, $null, 61310000),
    @(3, (& $d '05/11/2026'), 'FT003', 'KH B chuyen tien', $null, 5000000, 66310000),
    @($null, $null, $null, 'coc don hang thang 12'),
    @(4, (& $d '06/11/2026'), 'FT004', 'Nop tien ban hang', $null, 1500000, 67810000),
    @(5, (& $d '06/11/2026'), 'FT005', 'Nop tien ban hang', $null, 1500000, 69310000),
    @(6, (& $d '10/11/2026'), 'FT006', 'Phi quan ly tai khoan T11', 11000, $null, 69299000),
    @(7, (& $d '12/11/2026'), 'FT007', 'Luong thang 10', 12000000, $null, 57299000),
    @(8, (& $d '14/11/2026'), 'FT008', 'Tra lai tien gui', $null, 2345, 57301345),
    @(9, (& $d '15/11/2026'), 'FT009', 'Thu tien hang', $null, "'45.000.000", 102301345),
    @('Tổng cộng', $null, $null, $null, 18851000, 71152345, $null),
    @('Số dư cuối kỳ:', 102301345))
  $wb.SaveAs((Join-Path $PSScriptRoot 'input\sao-ke-11-2026-dot-1.xlsx'), 51); $wb.Close($false)

  # 2) 13–30/11 (overlaps 13–15/11): "Label: value" in one cell, date-time typed as text, one signed amount column,
  #    one printed balance with a typo (FT011: 106.710.345, should be 106.701.345).
  $wb = $x.Workbooks.Add(); $ws = $wb.Worksheets.Item(1); $ws.Name = 'Lich su giao dich'
  Fill $ws 1 @(
    @('NGÂN HÀNG MẪU — DỮ LIỆU MẪU'),
    @('Số tài khoản: 0000000001'),
    @('Tên tài khoản: CÔNG TY MẪU A'),
    @('Loại tiền tệ: VND'),
    @('Kỳ sao kê: 13/11/2026 - 30/11/2026'),
    @('Số dư đầu kỳ: 57.299.000'),
    @('Số dư cuối kỳ: 86.690.345'))
  Fill $ws 9 @(
    @('Thời gian giao dịch', 'Số giao dịch', 'Diễn giải', 'Số tiền', 'Số dư'),
    @("'14/11/2026 08:30:00", 'FT008', 'Tra lai tien gui', "'+2.345", 57301345),
    @("'15/11/2026 09:00:00", 'FT009', 'Thu tien hang', "'+45.000.000", 102301345),
    @("'18/11/2026 09:15:02", 'FT010', 'CK den tu TK 0000000099 HD 205', "'+7.700.000", 110001345),
    @("'20/11/2026 14:00:00", 'FT011', 'TT NCC Mau D', "'-3.300.000", 106710345),
    @("'25/11/2026 10:00:00", 'FT012', 'Phi SMS thang 11', "'-11.000", 106690345),
    @("'28/11/2026 16:45:00", 'FT013', 'Rut tien mat', "'-20.000.000", 86690345))
  $wb.SaveAs((Join-Path $PSScriptRoot 'input\sao-ke-11-2026-dot-2.xlsx'), 51); $wb.Close($false)
} finally { $x.Quit(); [void][Runtime.InteropServices.Marshal]::ReleaseComObject($x) }
