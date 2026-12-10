# Builds examples/input/so-cua-hang-2026.xlsx with Microsoft Excel (COM), so the sample is a file Excel really wrote:
# shared strings, date styles, formulas with cached values, a merged title row, a hidden sheet. DỮ LIỆU MẪU — all
# names, codes and tax numbers (00000000xx) are invented. Run: powershell -File examples/make-sample.ps1
$ErrorActionPreference = 'Stop'
$out = Join-Path $PSScriptRoot 'input\so-cua-hang-2026.xlsx'
$x = New-Object -ComObject Excel.Application
$x.DisplayAlerts = $false
try {
  $wb = $x.Workbooks.Add()
  while ($wb.Worksheets.Count -lt 9) { [void]$wb.Worksheets.Add([Type]::Missing, $wb.Worksheets.Item($wb.Worksheets.Count)) }
  function Fill($ws, $r0, $rows) {
    for ($i = 0; $i -lt $rows.Count; $i++) { for ($j = 0; $j -lt $rows[$i].Count; $j++) {
      $v = $rows[$i][$j]; if ($null -eq $v) { continue }
      $c = $ws.Cells.Item($r0 + $i, $j + 1)
      # Every cell goes through .Formula as a string (Excel parses numbers in invariant form); a leading ' keeps text.
      # (PowerShell 5.1's COM binder breaks when .Value2 gets a string and then a number.)
      if ($v -is [datetime]) { $c.Formula = [string]$v.ToOADate(); $c.NumberFormat = 'dd/mm/yyyy' }
      elseif ($v -is [string]) { $c.Formula = $v }
      else { $c.Formula = [string]::Format([cultureinfo]::InvariantCulture, '{0}', $v) }
    } }
  }
  $d = { param($s) [datetime]::ParseExact($s, 'dd/MM/yyyy', $null) }

  $ws = $wb.Worksheets.Item(1); $ws.Name = 'Hàng hóa'
  $ws.Cells.Item(1, 1).Value2 = 'DANH MỤC HÀNG HÓA — DỮ LIỆU MẪU'; [void]$ws.Range('A1:E1').Merge()
  Fill $ws 3 @(
    @('Mã hàng', 'Tên hàng', 'ĐVT', 'Giá bán', 'Mã vạch'),
    @('SP001', 'Nước suối 500ml', 'Chai', 6000, "'8930000000019"),
    @('SP002', 'Sữa tươi 1L', 'Hộp', 32000, "'8930000000026"),
    @('SP003', 'Mì gói', 'Gói', 4500, "'8930000000033"),
    @('SP004', 'Bánh quy hộp', 'Hộp', "'45.000", "'8930000000040"),
    @('SP005', 'Cà phê lon', 'Lon', 15000, "'8930000000057"),
    @('SP005', 'Cà phê lon (thùng)', 'Thùng', 340000, "'8930000000064"))

  $ws = $wb.Worksheets.Item(2); $ws.Name = 'Khách hàng'
  Fill $ws 1 @(
    @('Mã KH', 'Tên khách hàng', 'Điện thoại', 'MST'),
    @('KH01', 'Khách lẻ', $null, $null),
    @('KH02', 'Công ty Mẫu A', "'0900000001", "'0000000001"),
    @('KH03', 'Quán Mẫu B', "'0900000002", $null),
    @('KH04', 'Trường Mẫu C', "'0900000003", "'0000000002"))

  $ws = $wb.Worksheets.Item(3); $ws.Name = 'Nhà cung cấp'
  Fill $ws 1 @(
    @('Mã NCC', 'Tên nhà cung cấp', 'MST', 'Điện thoại'),
    @('NCC01', 'Nhà phân phối Mẫu 1', "'0000000011", "'0900000011"),
    @('NCC02', 'Nhà phân phối Mẫu 2', "'0000000012", "'0900000012"),
    @('NCC03', 'Đại lý Mẫu 3', "'00000000", $null))

  $ws = $wb.Worksheets.Item(4); $ws.Name = 'Bán hàng'
  Fill $ws 1 @(
    @('Ngày', 'Số HĐ', 'Mã KH', 'Mã hàng', 'Số lượng', 'Đơn giá', 'Thành tiền'),
    @((& $d '02/03/2026'), 'HD0001', 'KH01', 'SP001', 10, 6000, '=E2*F2'),
    @((& $d '02/03/2026'), 'HD0001', 'KH01', 'SP003', 5, 4500, '=E3*F3'),
    @((& $d '05/03/2026'), 'HD0002', 'KH02', 'SP002', 24, 32000, '=E4*F4'),
    @((& $d '09/03/2026'), 'HD0003', 'KH03', 'SP005', 12, 15000, '=E5*F5'),
    @("'15/03/2026", 'HD0004', 'KH04', 'SP004', 3, 45000, '=E6*F6'),
    @((& $d '20/03/2026'), 'HD0005', 'KH02', 'SP099', 2, 50000, '=E7*F7'),
    @((& $d '28/03/2026'), 'HD0006', 'KH01', 'SP002', 2, 32000, '=E8*F8'),
    @('Tổng cộng', $null, $null, $null, '=SUM(E2:E8)', $null, '=SUM(G2:G8)'))

  $ws = $wb.Worksheets.Item(5); $ws.Name = 'Nhập hàng'
  Fill $ws 1 @(
    @('Ngày', 'Số phiếu', 'Mã NCC', 'Mã hàng', 'Số lượng', 'Đơn giá nhập'),
    @((& $d '01/03/2026'), 'PN001', 'NCC01', 'SP001', 120, 4000),
    @((& $d '01/03/2026'), 'PN001', 'NCC01', 'SP003', 100, 3000),
    @((& $d '04/03/2026'), 'PN002', 'NCC02', 'SP002', 48, 25000),
    @((& $d '08/03/2026'), 'PN003', 'NCC02', 'SP005', 24, 11000),
    @((& $d '12/03/2026'), 'PN004', 'NCC03', 'SP004', 10, 36000))

  $ws = $wb.Worksheets.Item(6); $ws.Name = 'Thu chi'
  Fill $ws 1 @(
    @('Ngày', 'Số phiếu', 'Loại', 'Nội dung', 'Số tiền', 'Đối tượng'),
    @((& $d '02/03/2026'), 'PT001', 'Thu', 'Thu tiền bán lẻ', 82500, 'KH01'),
    @((& $d '05/03/2026'), 'PT002', 'Thu', 'Thu tiền HD0002', 768000, 'KH02'),
    @((& $d '06/03/2026'), 'PC001', 'Chi', 'Trả tiền PN001', 780000, 'NCC01'),
    @((& $d '10/03/2026'), 'PC002', 'Chi', 'Trả tiền PN002', 1200000, 'NCC02'),
    @((& $d '31/03/2026'), 'PC003', 'Chi', 'Tiền điện tháng 3', 950000, $null))

  $ws = $wb.Worksheets.Item(7); $ws.Name = 'Tồn kho'
  $rows = @(, @('Mã hàng', 'Tồn đầu', 'Nhập', 'Xuất', 'Tồn cuối'))
  $i = 2
  foreach ($code in 'SP001', 'SP002', 'SP003', 'SP004', 'SP005') {
    $rows += , @($code, 20, "=SUMIFS('Nhập hàng'!E:E,'Nhập hàng'!D:D,A$i)", "=SUMIFS('Bán hàng'!E:E,'Bán hàng'!D:D,A$i)", "=B$i+C$i-D$i"); $i++
  }
  Fill $ws 1 $rows

  $ws = $wb.Worksheets.Item(8); $ws.Name = 'Ghi chú'
  $ws.Cells.Item(1, 1).Value2 = 'Sổ cửa hàng tháng 3/2026 — DỮ LIỆU MẪU'
  $ws.Cells.Item(3, 1).Value2 = 'Cuối ngày chị chủ đếm tiền, ghi vào sheet Thu chi.'
  $ws.Cells.Item(4, 1).Value2 = 'Hàng về thì nhập vào sheet Nhập hàng, tồn kho tự tính.'

  $ws = $wb.Worksheets.Item(9); $ws.Name = 'Cài đặt'
  Fill $ws 1 @(@('Tham số', 'Giá trị'), @('Tên cửa hàng', 'Cửa hàng Mẫu'), @('Năm', 2026))
  $ws.Visible = 0

  $wb.Worksheets.Item(1).Activate()
  if (Test-Path $out) { Remove-Item $out }
  $wb.SaveAs($out, 51)
  $wb.Close($false)
  "wrote $out"
} finally { $x.Quit(); [void][Runtime.InteropServices.Marshal]::ReleaseComObject($x) }
