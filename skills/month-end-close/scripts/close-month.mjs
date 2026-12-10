#!/usr/bin/env node
// Usage: node close-month.mjs <bang-can-doi-phat-sinh.csv> [--ky 11/2026] [--ky-truoc bcdps-ky-truoc.csv]
//        [--ket-qua result.json|thư-mục]... [--xac-nhan xac-nhan.csv] [--out folder]
// Writes trang-thai-khoa-so.xlsx (+ danh-muc.csv, result.json). Read-only: never posts, never locks a period.
// Exit 0 when the run completed (even with blockers), 2 on usage error.
import { readFileSync, writeFileSync, mkdirSync, statSync, readdirSync } from 'node:fs';
import { join, resolve, basename } from 'node:path';
import { createHash } from 'node:crypto';
import { closeBoard, STATUS } from './close.mjs';
import { toCsv } from './_lib/csv.mjs';
import { xlsx } from './_lib/xlsx.mjs';

const SEV = { error: 'Lỗi', warning: 'Cảnh báo', info: 'Thông tin' };
const sha = (b) => createHash('sha256').update(b).digest('hex');

function jsonFiles(p) {
  if (!statSync(p).isDirectory()) return [p];
  return readdirSync(p, { recursive: true }).filter((f) => String(f).toLowerCase().endsWith('.json')).sort().map((f) => join(p, String(f)));
}

export function run(tbFile, { priorFile = null, resultPaths = [], confirmFile = null, period = null } = {}) {
  const tb = readFileSync(tbFile);
  const files = resultPaths.flatMap(jsonFiles);
  const results = files.map((f) => ({ name: basename(f), json: readFileSync(f, 'utf8') }));
  const r = closeBoard(tb.toString('utf8'), { priorTbText: priorFile ? readFileSync(priorFile, 'utf8') : null, results, confirmationsText: confirmFile ? readFileSync(confirmFile, 'utf8') : null, period });
  r.sources = { trial_balance: { file: basename(tbFile), sha256: sha(tb) }, prior: priorFile ? basename(priorFile) : null, results: files.map((f) => ({ file: basename(f), sha256: sha(readFileSync(f)) })), confirmations: confirmFile ? basename(confirmFile) : null };
  return r;
}

export function sheets(r) {
  const s = r.summary;
  const tong = [
    ['Kỳ', r.period ?? 'chưa nhập'], ['Kết luận', r.readiness_label],
    ...Object.entries(STATUS).map(([k, v]) => [`— ${v}`, s[k]]),
    ['Tổng dư đầu kỳ Nợ / Có', `${s.totals.open.no} / ${s.totals.open.co}`], ['Tổng phát sinh Nợ / Có', `${s.totals.movement.no} / ${s.totals.movement.co}`], ['Tổng dư cuối kỳ Nợ / Có', `${s.totals.close.no} / ${s.totals.close.co}`],
    ...r.blockers.map((b) => ['Vướng mắc', b]),
    ...r.method.map((m) => ['Cách kiểm tra', m]), ...r.assumptions.map((a) => ['Giả định', a]),
    ['Duyệt', 'Skill không ghi bút toán kết chuyển và không khóa kỳ. Khóa sổ trên phần mềm do người có thẩm quyền thực hiện sau khi xử lý vướng mắc'],
  ].map(([a, b]) => ({ 'Mục': a, 'Giá trị': b }));
  const dm = r.items.map((i) => ({ 'Mã': i.id, 'Việc': i.title, 'Trạng thái': STATUS[i.status], 'Căn cứ': i.evidence, 'Phát hiện': i.findings.join('\n') }));
  const vm = r.items.filter((i) => ['chua-dat', 'can-xem'].includes(i.status)).flatMap((i) => (i.findings.length ? i.findings : [i.evidence]).map((f) => ({ 'Mã': i.id, 'Trạng thái': STATUS[i.status], 'Nội dung': f, 'Người xử lý': '', 'Hạn': '', 'Đã xử lý': '' })));
  const loi = r.issues.map((i) => ({ 'Mức': SEV[i.severity], 'Mã': i.code, 'Nội dung': i.message }));
  return [
    { name: 'Tong hop', columns: ['Mục', 'Giá trị'], rows: tong },
    { name: 'Danh muc khoa so', columns: ['Mã', 'Việc', 'Trạng thái', 'Căn cứ', 'Phát hiện'], rows: dm },
    { name: 'Vuong mac', columns: ['Mã', 'Trạng thái', 'Nội dung', 'Người xử lý', 'Hạn', 'Đã xử lý'], rows: vm },
    { name: 'Loi', columns: ['Mức', 'Mã', 'Nội dung'], rows: loi },
  ];
}

export function writeOutputs(r, outDir) {
  mkdirSync(outDir, { recursive: true });
  const sh = sheets(r);
  writeFileSync(join(outDir, 'trang-thai-khoa-so.xlsx'), xlsx(sh));
  writeFileSync(join(outDir, 'danh-muc.csv'), toCsv(sh[1].rows, sh[1].columns));
  writeFileSync(join(outDir, 'result.json'), JSON.stringify(r, null, 2));
}

const HELP = 'node close-month.mjs <bang-can-doi-phat-sinh.csv> [--ky mm/yyyy] [--ky-truoc file.csv] [--ket-qua result.json|thư-mục]... [--xac-nhan xac-nhan.csv] [--out thư-mục]';

function main(argv) {
  const a = [...argv]; let out = 'ket-qua-khoa-so'; let tb = null; const o = { resultPaths: [] };
  while (a.length) {
    const x = a.shift();
    if (x === '--ky') o.period = a.shift();
    else if (x === '--ky-truoc') o.priorFile = a.shift();
    else if (x === '--ket-qua') o.resultPaths.push(a.shift());
    else if (x === '--xac-nhan') o.confirmFile = a.shift();
    else if (x === '--out') out = a.shift();
    else if (x === '-h' || x === '--help') { console.log(HELP); return 0; }
    else if (x.startsWith('--')) { console.error(`Không hiểu tham số "${x}"\n${HELP}`); return 2; }
    else tb = x;
  }
  if (!tb) { console.error(`Cần file bảng cân đối số phát sinh (CSV)\n${HELP}`); return 2; }
  let r;
  try { r = run(tb, o); } catch (e) { if (e.code === 'ENOENT') { console.error(`Không mở được file: ${e.path}`); return 2; } if (e.code) { console.error(e.message); return 2; } throw e; }
  writeOutputs(r, out);
  console.log(`Khóa sổ ${r.period ?? '(chưa nhập kỳ)'}: ${r.readiness_label}.`);
  for (const b of r.blockers) console.log(`  ✗ ${b}`);
  console.log(`Kết quả: ${resolve(out, 'trang-thai-khoa-so.xlsx')}`);
  return 0;
}

if (process.argv[1]?.endsWith('close-month.mjs')) process.exitCode = main(process.argv.slice(2));
