// Golden cases. Expected values computed by hand:
// cost = 85000+160000+112500+600000+45000+0+1500*1.05 + 12500+20000 = 1,036,575
// max boxes = min(100,50,40,18,40,40,floor(100/1.05)=95) = 18 (wine: 3 cases x 6)
// price = 1,036,575/0.75 = 1,382,100 → x1.08 = 1,492,668 → round up 1,000 = 1,493,000
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { run, buildBox, readStock } from '../scripts/giftbox.mjs';

const dir = join(dirname(fileURLToPath(import.meta.url)), '..', 'examples', 'input');
export const fixtures = ['ton-kho-mau.csv', 'cong-thuc-gio.json'].map((n) => join(dir, n));
const stockText = () => readFileSync(fixtures[0], 'utf8');
const spec = () => JSON.parse(readFileSync(fixtures[1], 'utf8'));
const main = () => run(stockText(), spec());
const A = (r) => r.boxes[0];

export const cases = [
  { id: 'GB-01', title: 'Giá vốn bộ gồm quy đổi thùng→chai, hao hụt ruy băng, chi phí đóng gói', critical: true, run: main, checks: [
    ['giá vốn', (r) => A(r).cost_per_box, '1036575'],
    ['nguyên liệu', (r) => A(r).material_cost, '1004075'],
  ] },
  { id: 'GB-02', title: 'Số bộ tối đa và nút thắt', critical: true, run: main, checks: [
    ['tối đa', (r) => A(r).max_buildable, '18'],
    ['nút thắt', (r) => A(r).bottleneck.join(','), 'VANG-750'],
  ] },
  { id: 'GB-03', title: 'Thiếu hàng cho mục tiêu 40 bộ', critical: true, run: main, checks: [
    ['thiếu', (r) => A(r).shortages.map((s) => `${s.sku}:${s.short}:${s.buy_in_stock_unit}:${s.est_cost}`).join(','), 'VANG-750:22:4:13200000'],
    ['không đạt mục tiêu', (r) => A(r).target_feasible, false],
  ] },
  { id: 'GB-04', title: 'Giá đề xuất theo biên 25% trên giá chưa VAT, VAT người dùng nhập 8%', critical: true, run: main, checks: [
    ['giá gồm VAT', (r) => A(r).pricing.price_incl_vat, '1493000'],
    ['giá chưa VAT', (r) => A(r).pricing.price_before_vat, '1382407'],
    ['biên thực', (r) => A(r).pricing.margin_percent, '25.02'],
    ['độ nhạy +10%', (r) => A(r).pricing.sensitivity.find((s) => s.cost_change_percent === 10).margin_percent, '17.52'],
  ] },
  { id: 'GB-05', title: 'Thiếu giá vốn: không tự điền, không đề xuất giá', critical: true, run: main, checks: [
    ['lỗi', (r) => r.boxes[1].issues.map((i) => `${i.code}:${i.sku}`).join(','), 'MISSING_COST:MUT-TET'],
    ['không giá vốn', (r) => r.boxes[1].cost_per_box, null],
    ['không giá', (r) => r.boxes[1].pricing, null],
  ] },
  { id: 'GB-06', title: 'Thành phần dùng chung và kiểm tra kế hoạch nhiều loại giỏ', critical: true, run: main, checks: [
    ['dùng chung', (r) => r.shared_components.map((s) => s.sku).join(','), 'BQ-400'],
    ['kế hoạch khả thi', (r) => r.plan_check.feasible, true],
    ['bánh quy cần 38', (r) => r.plan_check.rows.find((x) => x.sku === 'BQ-400').need_in_stock_unit, '38.000'],
  ] },
  { id: 'GB-07', title: 'Kế hoạch vượt tồn bị chặn', critical: true, run: () => run(stockText(), { ...spec(), plan: { 'GIO-AN-KHANG': 19 } }), checks: [
    ['không khả thi', (r) => r.plan_check.feasible, false],
  ] },
  { id: 'GB-08', title: 'Mã không có trong tồn: 0 bộ, báo lỗi', critical: true, run: () => buildBox({ code: 'X', components: [{ sku: 'KHONG-CO', qty: '1' }] }, readStock(stockText()).stock), checks: [
    ['0 bộ', (r) => r.max_buildable, '0'],
    ['lỗi', (r) => r.issues[0].code, 'SKU_NOT_IN_STOCK'],
  ] },
  { id: 'GB-09', title: 'Combo ảo: ghi rõ không tạo mã thành phẩm', critical: false, run: () => buildBox({ code: 'C', model: 'virtual-combo', components: [{ sku: 'BQ-400', qty: '2' }] }, readStock(stockText()).stock), checks: [
    ['mô hình', (r) => r.model, 'virtual-combo'],
    ['tối đa 50', (r) => r.max_buildable, '50'],
  ] },
  { id: 'GB-10', title: 'Tồn âm tính như 0 và cảnh báo', critical: true, run: () => run('Mã hàng,Tồn kho,Giá vốn\nA,-5,1000\n', { boxes: [{ code: 'B', components: [{ sku: 'A', qty: '1' }] }] }), checks: [
    ['cảnh báo', (r) => r.issues[0].code, 'NEGATIVE_STOCK'],
    ['0 bộ', (r) => r.boxes[0].max_buildable, '0'],
  ] },
];
