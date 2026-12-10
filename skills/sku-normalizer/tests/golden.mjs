// Golden cases. Expected mappings decided by hand from the synthetic catalogs before running the script.
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import { normalize, checkBarcode, normCode, normName, jaccard } from '../scripts/sku.mjs';
import { mappingRows, MAP_COLS } from '../scripts/normalize-sku.mjs';
import { toCsv } from '../scripts/_lib/csv.mjs';

const dir = join(dirname(fileURLToPath(import.meta.url)), '..', 'examples', 'input');
const FM = join(dir, 'danh-muc-ke-toan-mau.csv');
const FK = join(dir, 'kiotviet-hang-hoa-mau.csv');
export const fixtures = [FM, FK];
const master = () => ({ name: 'Kế toán', text: readFileSync(FM, 'utf8') });
const kiot = () => ({ name: 'KiotViet', text: readFileSync(FK, 'utf8') });
const main = (approved = null) => normalize(master(), [kiot()], approved);
const map = (r) => Object.fromEntries(r.mapping.map((m) => [m.channel_code, `${m.status}|${m.method ?? ''}|${m.candidates.map((c) => c.code).join('/')}`]));
const codes = (r) => r.findings.map((f) => `${f.code}:${f.refs.join(',')}`);
const H = 'Mã hàng,Tên hàng,ĐVT,Mã vạch\n';

export const cases = [
  // SP001 → HH001 (mã vạch); hh002 → HH002 (mã sau chuẩn hóa); HH004 → HH004 (mã vạch, khác ĐVT);
  // SP-TRA → HH005 (tên + ĐVT); SP-KEO → HH006 hoặc HH-006 (hai ứng viên); SP-MOI, SP-QUA chưa khớp.
  { id: 'SK-01', title: 'Ánh xạ kênh POS → danh mục kế toán theo thứ tự tin cậy, không tự chọn khi nhiều ứng viên', critical: true, run: () => main(), checks: [
    ['ánh xạ', map, { SP001: 'can-duyet|ma-vach|HH001', hh002: 'can-duyet|ma-chuan-hoa|HH002', HH004: 'can-duyet|ma-vach|HH004', 'SP-TRA': 'can-duyet|ten|HH005', 'SP-KEO': 'nhieu-ung-vien|ten|HH006/HH-006', 'SP-MOI': 'chua-khop||', 'SP-QUA': 'chua-khop||' }],
    ['mỗi mã kênh một dòng', (r) => r.invariants.every_channel_item_once, true],
    ['phải duyệt', (r) => r.approval_status.startsWith('required'), true],
  ] },
  { id: 'SK-02', title: 'Khác đơn vị tính (Thùng ↔ Chai): cảnh báo, không tự quy đổi', critical: true, run: () => main(), checks: [
    ['cảnh báo', (r) => codes(r).filter((c) => c.startsWith('UNIT_MISMATCH')), ['UNIT_MISMATCH:KiotViet:4,Kế toán:5']],
  ] },
  // "Giỏ quà Tết An Khang" vs "Giỏ quà An Khang": 4 từ chung / 5 từ hợp = 0,8.
  { id: 'SK-03', title: 'Chưa khớp: gợi ý theo độ giống tên, không tự ghép', critical: true, run: () => main(), checks: [
    ['gợi ý SP-QUA', (r) => r.mapping.find((m) => m.channel_code === 'SP-QUA').suggestions, [{ code: 'HH003', name: 'Giỏ quà An Khang', similarity: 0.8 }]],
    ['SP-MOI không gợi ý', (r) => r.mapping.find((m) => m.channel_code === 'SP-MOI').suggestions, null],
  ] },
  { id: 'SK-04', title: 'Trong danh mục chuẩn: HH006 / HH-006 trùng sau chuẩn hóa; mã vạch sai số kiểm tra', critical: true, run: () => main(), checks: [
    ['trùng sau chuẩn hóa', (r) => codes(r).filter((c) => c.startsWith('CODE_COLLISION')), ['CODE_COLLISION_AFTER_NORMALIZE:Kế toán:7,Kế toán:8']],
    ['mã vạch sai', (r) => r.issues.map((i) => `${i.code}:${i.line}`), ['BAD_BARCODE:9']],
  ] },
  { id: 'SK-05', title: 'Cùng mã khác hàng, một mã vạch hai mã hàng, cùng tên hai mã: lỗi / cảnh báo đúng loại', critical: true,
    run: () => normalize({ name: 'M', text: H + 'A1,Bánh A,Hộp,8930000000019\nA1,Kẹo B,Gói,\nA2,Nước C,Chai,8930000000019\nA3,Trà D,Hộp,\nA4,Trà  D,Hộp,\n' }), checks: [
      ['phát hiện', (r) => r.findings.map((f) => `${f.severity}:${f.code}`), ['error:BARCODE_CONFLICT', 'error:SAME_CODE_DIFFERENT_ITEMS', 'warning:SAME_NAME_DIFFERENT_CODES']],
    ] },
  { id: 'SK-06', title: 'Ánh xạ đã duyệt được dùng lại; chọn tay giải quyết ca nhiều ứng viên', critical: true,
    run: () => main('Kênh,Mã kênh,Mã chuẩn,Trạng thái\nKiotViet,SP-KEO,HH006,đã duyệt\nKiotViet,SP001,HH001,Đã duyệt\nKiotViet,hh002,HH002,cần duyệt\n'), checks: [
      ['ánh xạ', (r) => [map(r)['SP-KEO'], map(r).SP001, map(r).hh002], ['da-duyet|da-duyet|HH006', 'da-duyet|da-duyet|HH001', 'can-duyet|ma-chuan-hoa|HH002']],
      ['đếm', (r) => r.summary.mapping_status, { 'da-duyet': 2, 'can-duyet': 3, 'nhieu-ung-vien': 0, 'chua-khop': 2 }],
    ] },
  { id: 'SK-07', title: 'Ánh xạ đã duyệt trỏ tới mã chuẩn không còn: lỗi, quay về khớp tự động', critical: true,
    run: () => main('Kênh,Mã kênh,Mã chuẩn,Trạng thái\nKiotViet,SP001,HH999,đã duyệt\n'), checks: [
      ['lỗi', (r) => r.issues.filter((i) => i.severity === 'error').map((i) => i.code), ['STALE_MAPPING']],
      ['vẫn khớp mã vạch', (r) => map(r).SP001, 'can-duyet|ma-vach|HH001'],
    ] },
  { id: 'SK-08', title: 'File ánh xạ xuất ra đọc lại được (vòng duyệt khép kín)', critical: true,
    run: () => { const csv = toCsv(mappingRows(main()), MAP_COLS).replace(/(KiotViet,SP-TRA,.*?)cần duyệt/, '$1đã duyệt'); return main(csv); }, checks: [
      ['SP-TRA đã duyệt', (r) => map(r)['SP-TRA'], 'da-duyet|da-duyet|HH005'],
    ] },
  // GS1: 893000000001 → số kiểm tra 9 (tính tay: 1×3 + 3×1 + 9×3 + 8×1 = 41 → 10 − 1 = 9).
  { id: 'SK-09', title: 'Chuẩn hóa: mã, tên có khoảng cách đơn vị, mã vạch GS1', critical: true,
    run: () => [normCode(' sp-0 01 '), normCode('Mã_Đỏ'), normName('Kẹo dừa 500 g'), checkBarcode('8930000000019'), checkBarcode('8930000000018') !== null, checkBarcode('ABC') !== null, jaccard('a b c', 'a b d')], checks: [
      ['kết quả', (x) => x, ['SP001', 'MADO', 'keo dua 500g', null, true, true, 0.5]],
    ] },
  { id: 'SK-10', title: 'Thiếu cột mã / tên: lỗi rõ', critical: true, run: () => normalize({ name: 'M', text: 'Cột A,Cột B\n1,2\n' }), checks: [
    ['lỗi', (r) => r.issues.map((i) => i.code), ['COLUMN_NOT_FOUND']],
  ] },
  { id: 'SK-11', title: 'Nhiều mã kênh cùng trỏ một mã chuẩn: thông tin để kiểm tra biến thể (kèm cảnh báo trùng mã trong kênh)', critical: false,
    run: () => normalize({ name: 'M', text: H + 'HH1,Áo thun,Cái,\n' }, [{ name: 'Shopee', text: H + 'HH1,Áo thun đỏ,Cái,\nhh-1,Áo thun xanh,Cái,\n' }]), checks: [
      ['phát hiện', (r) => r.findings.map((f) => f.code), ['CODE_COLLISION_AFTER_NORMALIZE', 'MANY_TO_ONE']],
    ] },
];
