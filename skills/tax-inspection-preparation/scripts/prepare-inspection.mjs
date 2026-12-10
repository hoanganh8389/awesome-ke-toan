#!/usr/bin/env node
// Usage: node prepare-inspection.mjs <danh-muc-yeu-cau.csv> --thu-muc <thư mục hồ sơ> [--ket-qua result.json|thư-mục]... [--out folder]
//        node prepare-inspection.mjs --mau-danh-muc danh-muc-yeu-cau.csv   (writes a template to edit)
// Writes ho-so-kiem-tra.xlsx, danh-sach-tep.json (sha256 of every file) and result.json. Read-only: never copies,
// packs or sends the files. Exit 0 when the check ran, 2 on usage error.
import { readFileSync, writeFileSync, mkdirSync, existsSync, statSync, readdirSync, lstatSync } from 'node:fs';
import { join, resolve, basename, relative, sep } from 'node:path';
import { createHash } from 'node:crypto';
import { buildDossier } from './dossier.mjs';
import { xlsx } from './_lib/xlsx.mjs';
import { toCsv } from './_lib/csv.mjs';

const LV = { error: 'Lỗi', warning: 'Cảnh báo', info: 'Thông tin' };
const ST = { du: 'Đủ', thieu: 'THIẾU', 'thieu-ky': 'Thiếu kỳ', 'khong-co': 'Không có (không bắt buộc)' };
const EV = { month: 'tháng', quarter: 'quý', year: 'năm' };
const sha = (b) => createHash('sha256').update(b).digest('hex');
export const MAX_FILES = 20000;

/** Template rows: common document names, to edit against the actual notice. Not a legal list. */
export const TEMPLATE_COLUMNS = ['STT', 'Tài liệu yêu cầu', 'Mẫu tên file', 'Theo', 'Từ kỳ', 'Đến kỳ', 'Bắt buộc', 'Ghi chú'];
export const TEMPLATE_ROWS = [
  ['Sổ cái', 'so-cai*'], ['Sổ nhật ký chung', 'nhat-ky-chung*'], ['Bảng cân đối số phát sinh', 'bang-can-doi*'], ['Báo cáo tài chính năm', 'bao-cao-tai-chinh*'],
  ['Tờ khai thuế GTGT', 'to-khai-gtgt*'], ['Danh sách hóa đơn mua vào', 'hoa-don-mua-vao*'], ['Danh sách hóa đơn bán ra', 'hoa-don-ban-ra*'],
  ['Hợp đồng mua, bán, thuê', 'hop-dong*'], ['Bảng lương', 'bang-luong*'], ['Sổ chi tiết công nợ', 'cong-no*'], ['Sao kê ngân hàng', 'sao-ke*'], ['Biên bản kiểm kê', 'bien-ban-kiem-ke*'],
];

/** Walk the folder (no symlinks), return [{ rel, size, sha256 }]. */
export function scan(dir) {
  const out = [];
  const walk = (d) => {
    for (const n of readdirSync(d).sort()) {
      const p = join(d, n); const st = lstatSync(p);
      if (st.isSymbolicLink()) continue;
      if (st.isDirectory()) walk(p);
      else if (st.isFile()) { if (out.length >= MAX_FILES) throw Object.assign(new Error(`Thư mục có hơn ${MAX_FILES} tệp — chọn thư mục hồ sơ hẹp hơn`), { code: 'USAGE' }); const b = readFileSync(p); out.push({ rel: relative(dir, p).split(sep).join('/'), size: b.length, sha256: sha(b) }); }
    }
  };
  walk(dir);
  return out;
}

export function run(requestFile, o) {
  if (!o.folder || !existsSync(o.folder) || !statSync(o.folder).isDirectory()) throw Object.assign(new Error(`--thu-muc: không thấy thư mục ${o.folder ?? ''}`), { code: 'USAGE' });
  const req = readFileSync(requestFile);
  const results = [];
  for (const p of o.results ?? []) {
    if (!existsSync(p)) throw Object.assign(new Error(`--ket-qua: không thấy ${p}`), { code: 'USAGE' });
    const list = statSync(p).isDirectory() ? readdirSync(p).filter((f) => /\.json$/i.test(f)).sort().map((f) => join(p, f)) : [p];
    for (const f of list) results.push({ name: basename(f), json: readFileSync(f, 'utf8') });
  }
  const r = buildDossier({ request: req.toString('utf8'), files: scan(o.folder), results });
  r.sources = { request: { file: basename(requestFile), sha256: sha(req) }, folder: basename(resolve(o.folder)), results: results.map((x) => x.name) };
  return r;
}

export function sheets(r) {
  const s = r.summary;
  const tong = [
    ['Tình trạng', s.ready ? 'Đủ theo danh mục, không còn lỗi mở' : 'Chưa đủ — xem sheet Can xu ly'],
    ['Mục yêu cầu (bắt buộc)', `${s.items} (${s.required})`], ['Đủ / thiếu / thiếu kỳ / không có (không bắt buộc)', `${s.complete} / ${s.missing} / ${s.period_gaps} / ${s.optional_missing}`],
    ['Tệp trong thư mục / thuộc hồ sơ', `${s.files} / ${s.files_in_dossier}`], ['Tệp rỗng / tệp tạm / không thuộc mục nào', `${s.empty_files} / ${s.temp_files} / ${s.unmatched_files}`],
    ['Kết quả skill đã đưa / vấn đề còn mở', `${s.prior_results} / ${s.open_prior_findings}`],
    ['Lỗi / cảnh báo / thông tin', `${s.errors} / ${s.warnings} / ${s.infos}`],
    ['Lưu ý', r.note],
  ].map(([a, b]) => ({ 'Mục': a, 'Giá trị': b }));
  return [
    { name: 'Tong hop', columns: ['Mục', 'Giá trị'], rows: tong },
    { name: 'Muc luc', columns: ['STT', 'Tài liệu yêu cầu', 'Bắt buộc', 'Theo', 'Tình trạng', 'Kỳ còn thiếu', 'Số tệp', 'Tệp', 'Người chuẩn bị', 'Đã kiểm'],
      rows: r.items.map((i) => ({ 'STT': i.no, 'Tài liệu yêu cầu': i.title, 'Bắt buộc': i.required ? 'có' : 'không', 'Theo': i.every ? `${EV[i.every]} (${i.expected} kỳ)` : '', 'Tình trạng': ST[i.status], 'Kỳ còn thiếu': i.missing_periods.join(', '), 'Số tệp': i.files.length, 'Tệp': i.files.join('; '), 'Người chuẩn bị': '', 'Đã kiểm': '' })),
      numeric: ['Số tệp'] },
    { name: 'Can xu ly', columns: ['Mức', 'Mã', 'Đối tượng', 'Nội dung', 'Việc cần làm', 'Người xử lý', 'Đã xử lý'], rows: r.findings.map((f) => ({ 'Mức': LV[f.level], 'Mã': f.code, 'Đối tượng': f.ref, 'Nội dung': f.message, 'Việc cần làm': f.action, 'Người xử lý': '', 'Đã xử lý': '' })) },
    { name: 'Van de ton dong', columns: ['Kết quả', 'Skill', 'Mức', 'Mã', 'Nội dung', 'Việc cần làm', 'Giải trình', 'Đã xử lý'],
      rows: r.open_prior_findings.map((o) => ({ 'Kết quả': o.file, 'Skill': o.skill, 'Mức': LV[o.level] ?? o.level, 'Mã': o.code, 'Nội dung': o.message, 'Việc cần làm': o.action, 'Giải trình': '', 'Đã xử lý': '' })) },
    { name: 'Ket qua skill', columns: ['Kết quả', 'Skill', 'Kỳ', 'Lỗi', 'Cảnh báo', 'Thông tin', 'Kiểm tra chưa chạy'], rows: r.prior.map((p) => ({ 'Kết quả': p.file, 'Skill': p.skill, 'Kỳ': p.period, 'Lỗi': p.error, 'Cảnh báo': p.warning, 'Thông tin': p.info, 'Kiểm tra chưa chạy': p.checks_not_run.join(', ') })), numeric: ['Lỗi', 'Cảnh báo', 'Thông tin'] },
    { name: 'Danh sach tep', columns: ['Tệp', 'Kích thước (byte)', 'Thuộc mục', 'SHA-256'], rows: r.manifest.map((m) => ({ 'Tệp': m.path, 'Kích thước (byte)': m.size, 'Thuộc mục': m.items.join(', '), 'SHA-256': m.sha256 })), numeric: ['Kích thước (byte)'] },
  ];
}

export function writeOutputs(r, outDir) {
  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, 'ho-so-kiem-tra.xlsx'), xlsx(sheets(r)));
  writeFileSync(join(outDir, 'danh-sach-tep.json'), JSON.stringify({ schema: 'awesome-ke-toan/tax-inspection-file-list@1', folder: r.sources?.folder ?? null, files: r.manifest }, null, 2) + '\n');
  writeFileSync(join(outDir, 'result.json'), JSON.stringify(r, null, 2));
}

const HELP = 'node prepare-inspection.mjs <danh-muc-yeu-cau.csv> --thu-muc <thư-mục-hồ-sơ> [--ket-qua result.json|thư-mục]... [--out thư-mục]\nnode prepare-inspection.mjs --mau-danh-muc danh-muc-yeu-cau.csv';

function main(argv) {
  const a = [...argv]; let out = 'ho-so-kiem-tra'; let req = null; const o = { results: [] }; let tpl = null;
  while (a.length) {
    const x = a.shift();
    if (x === '--thu-muc') o.folder = a.shift();
    else if (x === '--ket-qua') o.results.push(a.shift());
    else if (x === '--out') out = a.shift();
    else if (x === '--mau-danh-muc') tpl = a.shift();
    else if (x === '-h' || x === '--help') { console.log(HELP); return 0; }
    else if (x.startsWith('--')) { console.error(`Không hiểu tham số "${x}"\n${HELP}`); return 2; }
    else req = x;
  }
  if (tpl) {
    if (existsSync(tpl)) { console.error(`${tpl} đã có — không ghi đè`); return 2; }
    writeFileSync(tpl, toCsv(TEMPLATE_ROWS.map(([t, p], i) => ({ 'STT': String(i + 1), 'Tài liệu yêu cầu': t, 'Mẫu tên file': p, 'Theo': '', 'Từ kỳ': '', 'Đến kỳ': '', 'Bắt buộc': '', 'Ghi chú': '' })), TEMPLATE_COLUMNS));
    console.log(`Đã ghi mẫu ${resolve(tpl)}: sửa theo đúng danh mục trong thông báo / quyết định kiểm tra (thêm, bớt mục; điền Theo, Từ kỳ, Đến kỳ, Bắt buộc). Mẫu chỉ là gợi ý tên tài liệu thường gặp, không phải danh mục theo quy định.`);
    return 0;
  }
  if (!req) { console.error(`Cần danh mục tài liệu yêu cầu (CSV)\n${HELP}`); return 2; }
  if (o.folder && resolve(out).startsWith(resolve(o.folder) + sep)) { console.error('--out không được nằm trong thư mục hồ sơ'); return 2; }
  let r;
  try { r = run(req, o); } catch (e) { if (e.code === 'ENOENT') { console.error(`Không mở được file: ${e.path}`); return 2; } if (e.code) { console.error(e.message); return 2; } throw e; }
  writeOutputs(r, out);
  const s = r.summary;
  console.log(`Hồ sơ kiểm tra: ${s.items} mục — ${s.complete} đủ, ${s.missing} thiếu, ${s.period_gaps} thiếu kỳ; ${s.files} tệp; ${s.errors} lỗi, ${s.warnings} cảnh báo.`);
  for (const f of r.findings.filter((x) => x.level === 'error')) console.log(`  ${f.message}`);
  if (s.prior_results) console.log(`  Kết quả skill đã đưa: ${s.prior_results}, vấn đề còn mở: ${s.open_prior_findings}`);
  console.log(`Kết quả: ${resolve(out, 'ho-so-kiem-tra.xlsx')} — skill không sao chép, đóng gói hay gửi hồ sơ.`);
  return 0;
}

if (process.argv[1]?.endsWith('prepare-inspection.mjs')) process.exitCode = main(process.argv.slice(2));
