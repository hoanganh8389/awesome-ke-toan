#!/usr/bin/env node
// Usage: node build-dashboard.mjs <ban-hang.csv> [ban-hang-2.csv ...] [--tien-ve tien-ve.csv] [--nguong-tra 5] [--nguong-huy 5]
//        [--sai-so 0] [--tru-giam-gia] [--tieu-de "Báo cáo ..."] [--out folder]
// Writes bao-cao-quan-tri.html (self-contained) + bao-cao-quan-tri.xlsx + result.json. Read-only.
// Exit 0 when the report was built (even with alerts), 2 on usage error.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, resolve, basename } from 'node:path';
import { createHash } from 'node:crypto';
import { buildDashboard, KPI } from './kpi.mjs';
import { renderHtml } from './render-html.mjs';
import { xlsx } from './_lib/xlsx.mjs';

const SEV = { error: 'Lỗi', warning: 'Cảnh báo', info: 'Thông tin' };
const LVL = { critical: 'Nghiêm trọng', serious: 'Cần xử lý', warning: 'Cảnh báo' };
const sha = (b) => createHash('sha256').update(b).digest('hex');
const n = (s) => (s === null || s === undefined ? '' : s);

export function run(files, { paymentsFile = null, ...opts } = {}) {
  const bufs = files.map((f) => readFileSync(f));
  const pay = paymentsFile ? readFileSync(paymentsFile) : null;
  const r = buildDashboard({ sales: files.map((f, i) => ({ name: basename(f).replace(/\.[^.]+$/, ''), text: bufs[i].toString('utf8') })), paymentsText: pay ? pay.toString('utf8') : null }, opts);
  r.sources = { sales: files.map((f, i) => ({ file: basename(f), sha256: sha(bufs[i]) })), payments: pay ? { file: basename(paymentsFile), sha256: sha(pay) } : null };
  return r;
}

const COLS = ['DT_GOP', 'TRA_HANG', 'DT_THUAN', 'SO_DON', 'GTTB_DON', 'LAI_GOP', 'BIEN_LAI_GOP', 'TY_LE_TRA', 'DON_HUY', 'TY_LE_HUY', 'PHAI_THU_NGAY', 'TIEN_VE', 'LECH_TIEN', 'CHUA_THU'];
const HEAD = { TY_LE_HUY: 'Tỷ lệ hủy (%)', ...Object.fromEntries(KPI.map((k) => [k.id, `${k.name}${k.unit === '%' ? ' (%)' : ''}`])) };

export function sheets(r) {
  const storeCols = ['Cửa hàng', ...COLS.map((c) => HEAD[c]), 'Lãi gộp đủ'];
  const storeRow = (s) => ({ 'Cửa hàng': s.store, ...Object.fromEntries(COLS.map((c) => [HEAD[c], n(s[c])])), 'Lãi gộp đủ': s.LAI_GOP_DU ? 'đủ' : 'chưa đủ' });
  const numeric = COLS.map((c) => HEAD[c]);
  return [
    { name: 'Theo cua hang', columns: storeCols, rows: [...r.by_store, r.chain].map(storeRow), numeric },
    { name: 'Theo ngay', columns: ['Ngày', ...r.stores, 'Cả chuỗi'], rows: r.by_day.map((d) => ({ 'Ngày': d.date, ...Object.fromEntries(r.stores.map((s) => [s, d[s]])), 'Cả chuỗi': d.total })), numeric: [...r.stores, 'Cả chuỗi'], dates: ['Ngày'] },
    { name: 'Theo mat hang', columns: ['Mã hàng', 'Tên hàng', 'SL thuần', 'Doanh thu thuần', 'Lãi gộp', 'Biên lãi gộp (%)', 'Lãi gộp đủ'], rows: r.by_sku.map((x) => ({ 'Mã hàng': x.sku, 'Tên hàng': x.name, 'SL thuần': x.qty, 'Doanh thu thuần': x.net, 'Lãi gộp': n(x.profit), 'Biên lãi gộp (%)': n(x.margin), 'Lãi gộp đủ': x.complete ? 'đủ' : 'chưa đủ' })), numeric: ['SL thuần', 'Doanh thu thuần', 'Lãi gộp', 'Biên lãi gộp (%)'] },
    { name: 'Lech tien', columns: ['Cửa hàng', 'Hình thức', 'Phải thu ngay', 'Tiền về', 'Lệch'], rows: r.by_store.flatMap((s) => s.lech_theo_hinh_thuc.map((g) => ({ 'Cửa hàng': s.store, 'Hình thức': g.method, 'Phải thu ngay': g.expected, 'Tiền về': g.received, 'Lệch': g.gap }))), numeric: ['Phải thu ngay', 'Tiền về', 'Lệch'] },
    { name: 'Canh bao', columns: ['Mức', 'Cửa hàng', 'Chỉ số', 'Nội dung', 'Người xử lý', 'Đã xử lý'], rows: r.alerts.map((a) => ({ 'Mức': LVL[a.level], 'Cửa hàng': a.store, 'Chỉ số': a.kpi, 'Nội dung': a.message, 'Người xử lý': '', 'Đã xử lý': '' })) },
    { name: 'Dinh nghia KPI', columns: ['Mã', 'Chỉ số', 'Đơn vị', 'Công thức', 'Xử lý'], rows: r.kpi_definitions.map((k) => ({ 'Mã': k.id, 'Chỉ số': k.name, 'Đơn vị': k.unit, 'Công thức': k.formula, 'Xử lý': k.handling })) },
    { name: 'Loi', columns: ['Mức', 'Mã', 'Nội dung'], rows: r.issues.map((i) => ({ 'Mức': SEV[i.severity], 'Mã': i.code, 'Nội dung': i.message })) },
  ];
}

export function writeOutputs(r, outDir) {
  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, 'bao-cao-quan-tri.html'), renderHtml(r));
  writeFileSync(join(outDir, 'bao-cao-quan-tri.xlsx'), xlsx(sheets(r)));
  writeFileSync(join(outDir, 'result.json'), JSON.stringify(r, null, 2));
}

const HELP = 'node build-dashboard.mjs <ban-hang.csv>... [--tien-ve tien-ve.csv] [--nguong-tra 5] [--nguong-huy 5] [--sai-so 0] [--tru-giam-gia] [--tieu-de "..."] [--out thư-mục]';

function main(argv) {
  const a = [...argv]; let out = 'bao-cao-quan-tri'; const files = []; const o = {};
  const numArg = (flag) => { const v = a.shift(); if (!/^\d+(\.\d+)?$/.test(v ?? '')) throw Object.assign(new Error(`${flag} cần một số không âm, ví dụ 5`), { code: 'USAGE' }); return v; };
  try {
    while (a.length) {
      const x = a.shift();
      if (x === '--tien-ve') o.paymentsFile = a.shift();
      else if (x === '--nguong-tra') o.returnPct = numArg(x);
      else if (x === '--nguong-huy') o.cancelPct = numArg(x);
      else if (x === '--sai-so') o.toleranceVnd = numArg(x);
      else if (x === '--tieu-de') o.title = a.shift();
      else if (x === '--tru-giam-gia') o.subtractDiscount = true;
      else if (x === '--out') out = a.shift();
      else if (x === '-h' || x === '--help') { console.log(HELP); return 0; }
      else if (x.startsWith('--')) { console.error(`Không hiểu tham số "${x}"\n${HELP}`); return 2; }
      else files.push(x);
    }
  } catch (e) { console.error(e.message); return 2; }
  if (!files.length) { console.error(`Cần ít nhất một file bán hàng (CSV xuất từ POS)\n${HELP}`); return 2; }
  let r;
  try { r = run(files, o); } catch (e) { if (e.code === 'ENOENT') { console.error(`Không mở được file: ${e.path}`); return 2; } if (e.code) { console.error(e.message); return 2; } throw e; }
  writeOutputs(r, out);
  const c = r.chain;
  console.log(`${r.stores.length} cửa hàng, ${r.period.days} ngày: doanh thu thuần ${c.DT_THUAN}, ${c.SO_DON} đơn, lãi gộp ${c.LAI_GOP ?? 'chưa có giá vốn'}${c.LAI_GOP_DU ? '' : ' (chưa đủ)'}${c.LECH_TIEN === null ? '' : `, lệch tiền ${c.LECH_TIEN}`}.`);
  for (const al of r.alerts.slice(0, 10)) console.log(`  ${LVL[al.level]}: ${al.message}`);
  if (r.alerts.length > 10) console.log(`  … và ${r.alerts.length - 10} cảnh báo khác`);
  console.log(`Kết quả: ${resolve(out, 'bao-cao-quan-tri.html')}`);
  return 0;
}

if (process.argv[1]?.endsWith('build-dashboard.mjs')) process.exitCode = main(process.argv.slice(2));
