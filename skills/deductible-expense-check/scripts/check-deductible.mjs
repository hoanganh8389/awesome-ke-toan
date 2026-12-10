#!/usr/bin/env node
// Usage: node check-deductible.mjs <chi-phi.csv> --dieu-kien dieu-kien.csv [--ky yyyy | mm/yyyy | Qn/yyyy | --tu dd/mm/yyyy --den dd/mm/yyyy] [--out folder]
//        node check-deductible.mjs --mau-dieu-kien dieu-kien.csv     (writes an EMPTY rule template to fill in)
// Writes kiem-ho-so-chi-phi.xlsx + result.json. Read-only. Exit 0 when the check ran, 2 on usage error.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, resolve, basename } from 'node:path';
import { createHash } from 'node:crypto';
import { checkExpenses, STATUS, CHECKS } from './check.mjs';
import { xlsx } from './_lib/xlsx.mjs';
import { toCsv } from './_lib/csv.mjs';

const LV = { error: 'Lỗi', warning: 'Cảnh báo', info: 'Thông tin' };
const sha = (b) => createHash('sha256').update(b).digest('hex');
const vnd = (s) => (s === null || s === undefined ? '' : String(s).replace(/^(-?\d+)/, (m) => m.replace(/\B(?=(\d{3})+(?!\d))/g, '.')));

/** Empty template: group names common in retail, every condition and source left blank on purpose. */
export const TEMPLATE_COLUMNS = ['Nhóm chi phí', 'Cần hóa đơn', 'Cần hợp đồng', 'Thanh toán không dùng tiền mặt từ', 'Ngưỡng tính trên', 'Mức tối đa trong kỳ (chưa thuế)', 'Không được trừ', 'Nguồn', 'Người xác nhận', 'Ngày xác nhận'];
export const TEMPLATE_GROUPS = ['Thuê mặt bằng', 'Lương, thưởng', 'Điện nước', 'Quảng cáo, khuyến mại', 'Vận chuyển', 'Tiếp khách', 'Mua hàng của cá nhân', 'Văn phòng phẩm', 'Sửa chữa', 'Phí ngân hàng, phí sàn', 'Phạt vi phạm'];

/** --ky → { from, to } */
export function periodOf(ky) {
  let m;
  const last = (y, mo) => new Date(Date.UTC(y, mo, 0)).getUTCDate();
  const dd = (d, mo, y) => `${String(d).padStart(2, '0')}/${String(mo).padStart(2, '0')}/${y}`;
  if ((m = /^(\d{4})$/.exec(ky))) return { from: dd(1, 1, m[1]), to: dd(31, 12, m[1]) };
  if ((m = /^(\d{1,2})\/(\d{4})$/.exec(ky)) && +m[1] >= 1 && +m[1] <= 12) return { from: dd(1, +m[1], m[2]), to: dd(last(+m[2], +m[1]), +m[1], m[2]) };
  if ((m = /^Q([1-4])\/(\d{4})$/i.exec(ky))) { const a = (+m[1] - 1) * 3 + 1; return { from: dd(1, a, m[2]), to: dd(last(+m[2], a + 2), a + 2, m[2]) }; }
  return null;
}

export function run(file, o) {
  const data = readFileSync(file); const rules = readFileSync(o.rules);
  const r = checkExpenses(data.toString('utf8'), rules.toString('utf8'), { from: o.from, to: o.to });
  r.sources = { expenses: { file: basename(file), sha256: sha(data) }, rules: { file: basename(o.rules), sha256: sha(rules) } };
  return r;
}

export function sheets(r) {
  const s = r.summary;
  const tong = [
    ['Kỳ', r.period.from ? `${r.period.from} – ${r.period.to}` : 'mọi dòng trong file'],
    ['Dòng chi phí trong kỳ / số tiền (chưa thuế)', `${s.lines} / ${vnd(s.amount)}`],
    ...Object.entries(STATUS).map(([k, v]) => [v, `${s.by_status[k].lines} dòng — ${vnd(s.by_status[k].amount)}`]),
    ['Vượt mức tối đa đã khai', vnd(s.over_cap)],
    ['Ngoài kỳ (không xét)', `${s.out_of_period_lines} dòng — ${vnd(s.out_of_period_amount)}`],
    ['Quy tắc áp dụng / bị từ chối', `${s.rules_applied} / ${s.rules_rejected}`],
    ['Lưu ý', r.disclaimer],
  ].map(([a, b]) => ({ 'Mục': a, 'Giá trị': b }));
  return [
    { name: 'Tong hop', columns: ['Mục', 'Giá trị'], rows: tong },
    { name: 'Theo nhom', columns: ['Nhóm chi phí', 'Số dòng', 'Số tiền', ...Object.values(STATUS), 'Vượt mức tối đa'],
      rows: r.groups.map((g) => ({ 'Nhóm chi phí': g.group, 'Số dòng': g.lines, 'Số tiền': g.amount, ...Object.fromEntries(Object.entries(STATUS).map(([k, v]) => [v, g.by_status[k] ?? ''])), 'Vượt mức tối đa': g.over_cap ?? '' })),
      numeric: ['Số dòng', 'Số tiền', ...Object.values(STATUS), 'Vượt mức tối đa'] },
    { name: 'Chi tiet', columns: ['Dòng', 'Ngày', 'Số chứng từ', 'Diễn giải', 'Nhóm chi phí', 'Tiền chưa thuế', 'Thuế GTGT', 'Hóa đơn', 'Hình thức thanh toán', 'Chứng từ thanh toán', 'Hợp đồng', 'Tình trạng hồ sơ', 'Lý do', 'Nguồn quy tắc', 'Kết luận của kế toán trưởng', 'Người kết luận'],
      rows: r.lines.map((l) => ({ 'Dòng': l.line, 'Ngày': l.date ?? '', 'Số chứng từ': l.voucher, 'Diễn giải': l.desc, 'Nhóm chi phí': l.group, 'Tiền chưa thuế': l.net, 'Thuế GTGT': l.vat, 'Hóa đơn': l.invoice, 'Hình thức thanh toán': l.method, 'Chứng từ thanh toán': l.payDoc, 'Hợp đồng': l.contract, 'Tình trạng hồ sơ': l.status_vi, 'Lý do': l.reason, 'Nguồn quy tắc': l.source, 'Kết luận của kế toán trưởng': '', 'Người kết luận': '' })),
      numeric: ['Dòng', 'Tiền chưa thuế', 'Thuế GTGT'], dates: ['Ngày'] },
    { name: 'Can bo sung', columns: ['Mức', 'Kiểm tra', 'Số chứng từ', 'Nhóm chi phí', 'Số tiền', 'Nội dung', 'Việc cần làm', 'Nguồn quy tắc', 'Người xử lý', 'Đã xử lý'],
      rows: r.findings.map((f) => ({ 'Mức': LV[f.level], 'Kiểm tra': f.check === 'D0' ? 'Chưa xét được' : `${f.check} ${CHECKS.find((c) => c.id === f.check).title}`, 'Số chứng từ': f.voucher, 'Nhóm chi phí': f.group, 'Số tiền': f.amount ?? '', 'Nội dung': f.message, 'Việc cần làm': f.action, 'Nguồn quy tắc': f.source, 'Người xử lý': '', 'Đã xử lý': '' })),
      numeric: ['Số tiền'] },
    { name: 'Quy tac', columns: ['Nhóm chi phí', 'Áp dụng', 'Cần hóa đơn', 'Cần hợp đồng', 'Ngưỡng không dùng tiền mặt', 'Ngưỡng tính trên', 'Mức tối đa trong kỳ', 'Không được trừ', 'Nguồn', 'Người xác nhận', 'Ngày xác nhận'],
      rows: r.rules.map((x) => ({ 'Nhóm chi phí': x.group, 'Áp dụng': x.applied ? 'có' : 'KHÔNG', 'Cần hóa đơn': x.needInvoice === null ? '' : x.needInvoice ? 'có' : 'không', 'Cần hợp đồng': x.needContract === null ? '' : x.needContract ? 'có' : 'không', 'Ngưỡng không dùng tiền mặt': x.threshold ?? '', 'Ngưỡng tính trên': x.thresholdBase === 'total' ? 'tổng thanh toán' : x.thresholdBase === 'net' ? 'chưa thuế' : '', 'Mức tối đa trong kỳ': x.cap ?? '', 'Không được trừ': x.excluded ? 'có' : '', 'Nguồn': x.source, 'Người xác nhận': x.confirmedBy, 'Ngày xác nhận': x.confirmedAt })),
      numeric: ['Ngưỡng không dùng tiền mặt', 'Mức tối đa trong kỳ'] },
    { name: 'Loi', columns: ['Mức', 'Mã', 'Nội dung'], rows: [...r.rule_problems, ...r.issues].map((i) => ({ 'Mức': LV[i.level], 'Mã': i.code, 'Nội dung': i.message })) },
  ];
}

export function writeOutputs(r, outDir) {
  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, 'kiem-ho-so-chi-phi.xlsx'), xlsx(sheets(r)));
  writeFileSync(join(outDir, 'result.json'), JSON.stringify(r, null, 2));
}

const HELP = 'node check-deductible.mjs <chi-phi.csv> --dieu-kien dieu-kien.csv [--ky yyyy|mm/yyyy|Qn/yyyy | --tu dd/mm/yyyy --den dd/mm/yyyy] [--out thư-mục]\nnode check-deductible.mjs --mau-dieu-kien dieu-kien.csv';

function main(argv) {
  const a = [...argv]; let out = 'kiem-ho-so-chi-phi'; let file = null; const o = {}; let tpl = null; let ky = null;
  while (a.length) {
    const x = a.shift();
    if (x === '--dieu-kien') o.rules = a.shift();
    else if (x === '--ky') ky = a.shift();
    else if (x === '--tu') o.from = a.shift();
    else if (x === '--den') o.to = a.shift();
    else if (x === '--out') out = a.shift();
    else if (x === '--mau-dieu-kien') tpl = a.shift();
    else if (x === '-h' || x === '--help') { console.log(HELP); return 0; }
    else if (x.startsWith('--')) { console.error(`Không hiểu tham số "${x}"\n${HELP}`); return 2; }
    else file = x;
  }
  if (tpl) {
    if (existsSync(tpl)) { console.error(`${tpl} đã có — không ghi đè`); return 2; }
    writeFileSync(tpl, toCsv(TEMPLATE_GROUPS.map((g) => Object.fromEntries(TEMPLATE_COLUMNS.map((c) => [c, c === 'Nhóm chi phí' ? g : '']))), TEMPLATE_COLUMNS));
    console.log(`Đã ghi mẫu trống ${resolve(tpl)}: kế toán trưởng / chuyên gia điền điều kiện, Nguồn (văn bản, điều khoản) và Người xác nhận cho từng nhóm. Dòng thiếu Nguồn hoặc Người xác nhận sẽ không được áp dụng.`);
    return 0;
  }
  if (!file) { console.error(`Cần file chi phí (CSV)\n${HELP}`); return 2; }
  if (!o.rules) { console.error('Cần --dieu-kien: điều kiện do kế toán trưởng / chuyên gia khai. Tạo mẫu trống: --mau-dieu-kien dieu-kien.csv'); return 2; }
  if (ky) { const p = periodOf(ky); if (!p) { console.error('--ky dạng yyyy, mm/yyyy hoặc Qn/yyyy'); return 2; } if (o.from || o.to) { console.error('Dùng --ky hoặc --tu/--den, không dùng cả hai'); return 2; } Object.assign(o, p); }
  let r;
  try { r = run(file, o); } catch (e) { if (e.code === 'ENOENT') { console.error(`Không mở được file: ${e.path}`); return 2; } if (e.code) { console.error(e.message); return 2; } throw e; }
  writeOutputs(r, out);
  const s = r.summary;
  console.log(`Kiểm hồ sơ ${s.lines} dòng chi phí (${vnd(s.amount)}):`);
  for (const [k, v] of Object.entries(STATUS)) console.log(`  ${v}: ${s.by_status[k].lines} dòng — ${vnd(s.by_status[k].amount)}`);
  if (s.over_cap !== '0') console.log(`  Vượt mức tối đa đã khai: ${vnd(s.over_cap)}`);
  for (const p of r.rule_problems) console.log(`  ${p.message}`);
  console.log(`Kết quả: ${resolve(out, 'kiem-ho-so-chi-phi.xlsx')} — ${r.disclaimer}`);
  return 0;
}

if (process.argv[1]?.endsWith('check-deductible.mjs')) process.exitCode = main(process.argv.slice(2));
