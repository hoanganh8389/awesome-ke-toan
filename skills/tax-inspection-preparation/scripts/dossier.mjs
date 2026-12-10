// tax-inspection-preparation core: match the list of documents the user must present (from the inspection notice or
// their own checklist — never a list of ours) against the files in the company folder; report what is missing, which
// month / quarter / year is not covered, empty / temporary / identical files; gather open findings from earlier skill
// results; and list every file with its sha256. Read-only, local: nothing is copied, packed, sent or shared.
import { parseCsv, toRecords, pickColumn, fold } from './_lib/csv.mjs';

export const SCHEMA = 'awesome-ke-toan/tax-inspection-preparation-result@1';
const REQ = {
  no: ['STT', 'Số thứ tự'], title: ['Tài liệu yêu cầu', 'Tài liệu', 'Hồ sơ', 'Nội dung'], pattern: ['Mẫu tên file', 'Tên file', 'Mẫu'],
  every: ['Theo', 'Chu kỳ', 'Kỳ'], from: ['Từ kỳ', 'Từ'], to: ['Đến kỳ', 'Đến'], required: ['Bắt buộc'], note: ['Ghi chú'],
};
const TEMP = /^(~\$|\.~lock|~WRL)|\.tmp$|^thumbs\.db$|^\.ds_store$|^desktop\.ini$/i;
const err = (code, message) => Object.assign(new Error(message), { code });
const T = (s) => String(s ?? '').trim();
const base = (rel) => rel.split('/').pop();
/** "Bảng lương" and "bang_luong-2026.xlsx" → "bang luong", "bang luong 2026 xlsx": words joined by one space. */
const slug = (s) => ` ${fold(s)} `;

/** Glob (* ?) → RegExp, case-insensitive. A pattern with "/" is matched against the relative path, else the file name. */
export function globRe(p) { return new RegExp(`^${p.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.')}$`, 'i'); }

/** Periods named in a file name: months "2026-01", "01-2026", "T01-2026"; quarters "Q1-2026", "2026Q1"; years "2026". */
export function periodsIn(name) {
  const s = name.toLowerCase(); const out = { months: new Set(), quarters: new Set(), years: new Set() };
  for (const m of s.matchAll(/(?<!\d)(20\d{2})[-_.](0[1-9]|1[0-2])(?!\d)/g)) out.months.add(`${m[1]}-${m[2]}`);
  for (const m of s.matchAll(/(?<![\d])t?(0[1-9]|1[0-2])[-_.](20\d{2})(?!\d)/g)) out.months.add(`${m[2]}-${m[1]}`);
  for (const m of s.matchAll(/q([1-4])[-_.]?(20\d{2})(?!\d)/g)) out.quarters.add(`${m[2]}-Q${m[1]}`);
  for (const m of s.matchAll(/(?<!\d)(20\d{2})[-_.]?q([1-4])/g)) out.quarters.add(`${m[1]}-Q${m[2]}`);
  for (const m of s.matchAll(/(?<!\d)(20\d{2})(?!\d)/g)) out.years.add(m[1]);
  return out;
}

const EVERY = { thang: 'month', 'hang thang': 'month', month: 'month', quy: 'quarter', 'hang quy': 'quarter', quarter: 'quarter', nam: 'year', 'hang nam': 'year', year: 'year' };
function parsePeriod(kind, s) {
  let m;
  if (kind === 'month' && (m = /^(\d{1,2})\/(\d{4})$/.exec(s)) && +m[1] >= 1 && +m[1] <= 12) return +m[2] * 12 + (+m[1] - 1);
  if (kind === 'quarter' && (m = /^Q([1-4])\/(\d{4})$/i.exec(s))) return +m[2] * 4 + (+m[1] - 1);
  if (kind === 'year' && (m = /^(\d{4})$/.exec(s))) return +m[1];
  return null;
}
const label = (kind, i) => (kind === 'month' ? `${String((i % 12) + 1).padStart(2, '0')}/${Math.floor(i / 12)}` : kind === 'quarter' ? `Q${(i % 4) + 1}/${Math.floor(i / 4)}` : String(i));
const keyOf = (kind, i) => (kind === 'month' ? `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}` : kind === 'quarter' ? `${Math.floor(i / 4)}-Q${(i % 4) + 1}` : String(i));

export function readRequest(text) {
  const { header, records } = toRecords(parseCsv(String(text).replace(/^﻿/, '')));
  const col = Object.fromEntries(Object.entries(REQ).map(([k, a]) => [k, pickColumn(header, a)]));
  if (!col.title) throw err('MISSING_COLUMN', `Danh mục yêu cầu: thiếu cột Tài liệu yêu cầu (thấy: ${header.join(', ')})`);
  const items = []; const problems = [];
  records.forEach((r, i) => {
    const g = (k) => (col[k] ? T(r[col[k]]) : '');
    const title = g('title'); if (!title) return;
    const line = i + 2; const no = g('no') || String(items.length + 1);
    const req = fold(g('required'));
    const it = { no, title, line, patterns: g('pattern').split(/[;|]/).map(T).filter(Boolean), required: !/^(khong|k|no|n|0)$/.test(req), note: g('note'), every: null, expected: [] };
    const ev = fold(g('every'));
    if (ev) {
      const kind = EVERY[ev];
      if (!kind) problems.push({ code: 'REQ_BAD_PERIOD', level: 'error', no, message: `Mục ${no} ${title}: "Theo" = "${g('every')}" — dùng tháng / quý / năm` });
      else {
        const a = parsePeriod(kind, g('from')); const b = parsePeriod(kind, g('to'));
        if (a === null || b === null || a > b) problems.push({ code: 'REQ_BAD_PERIOD', level: 'error', no, message: `Mục ${no} ${title}: Từ kỳ "${g('from')}" / Đến kỳ "${g('to')}" không hợp lệ cho "${g('every')}" (tháng mm/yyyy, quý Qn/yyyy, năm yyyy)` });
        else if (b - a > 240) problems.push({ code: 'REQ_BAD_PERIOD', level: 'error', no, message: `Mục ${no} ${title}: khoảng kỳ quá dài` });
        else { it.every = kind; for (let x = a; x <= b; x++) it.expected.push(x); }
      }
    }
    items.push(it); // no pattern → matched by the title's words in the file name
  });
  if (!items.length) throw err('NO_DATA', 'Danh mục yêu cầu không có dòng nào');
  return { items, problems };
}

/**
 * request: text of danh-muc-yeu-cau.csv. files: [{ rel, size, sha256 }] (rel uses "/").
 * results: [{ name, json }] — result.json of earlier skills (optional).
 */
export function buildDossier({ request, files, results = [] }) {
  if (!request) throw err('NO_DATA', 'Cần danh mục tài liệu yêu cầu (danh-muc-yeu-cau.csv)');
  if (!Array.isArray(files)) throw err('NO_DATA', 'Cần thư mục hồ sơ');
  const { items, problems } = readRequest(request);
  const findings = [...problems];
  const add = (level, code, ref, message, action) => findings.push({ level, code, ref, message, action });

  const all = files.map((f) => ({ ...f, name: base(f.rel), temp: TEMP.test(base(f.rel)), empty: f.size === 0, items: [] })).sort((a, b) => a.rel.localeCompare(b.rel));
  for (const f of all.filter((x) => x.temp)) add('warning', 'TEMP_FILE', f.rel, `${f.rel}: tệp tạm / tệp hệ thống — không đưa vào hồ sơ`, 'Xóa hoặc bỏ ra khỏi thư mục hồ sơ');
  for (const f of all.filter((x) => !x.temp && x.empty)) add('error', 'EMPTY_FILE', f.rel, `${f.rel}: tệp rỗng (0 byte) — không tính là đã có tài liệu`, 'Thay bằng tệp đúng nội dung');
  const usable = all.filter((x) => !x.temp && !x.empty);
  const bySha = new Map();
  for (const f of usable) { if (!bySha.has(f.sha256)) bySha.set(f.sha256, []); bySha.get(f.sha256).push(f.rel); }
  for (const rels of bySha.values()) if (rels.length > 1) add('warning', 'DUP_CONTENT', rels.join(' = '), `${rels.length} tệp nội dung giống hệt nhau: ${rels.join(', ')}`, 'Kiểm tra có đặt nhầm tệp của kỳ này cho kỳ khác không');

  for (const it of items) {
    const res = it.patterns.map((p) => ({ p, re: globRe(p) }));
    const words = slug(it.title);
    it.files = usable.filter((f) => (res.length ? res.some(({ p, re }) => re.test(p.includes('/') ? f.rel : f.name)) : slug(f.name).includes(words)));
    for (const f of it.files) f.items.push(it.no);
    it.missing = [];
    if (it.every) {
      const have = new Set();
      for (const f of it.files) { const p = periodsIn(f.name); for (const k of it.every === 'month' ? p.months : it.every === 'quarter' ? p.quarters : p.years) have.add(k); }
      it.missing = it.expected.filter((x) => !have.has(keyOf(it.every, x))).map((x) => label(it.every, x));
      it.unreadable = it.files.filter((f) => { const p = periodsIn(f.name); return (it.every === 'month' ? p.months : it.every === 'quarter' ? p.quarters : p.years).size === 0; }).map((f) => f.rel);
    }
    if (!it.files.length) {
      it.status = it.required ? 'thieu' : 'khong-co';
      add(it.required ? 'error' : 'info', it.required ? 'ITEM_MISSING' : 'ITEM_OPTIONAL_MISSING', it.no, `Mục ${it.no} ${it.title}: chưa có tệp nào${it.patterns.length ? ` khớp ${it.patterns.join('; ')}` : ''}${it.required ? '' : ' (không bắt buộc)'}`, it.required ? 'Chuẩn bị tài liệu, đặt tên theo mẫu' : 'Chuẩn bị nếu có');
    } else if (it.missing.length) {
      it.status = 'thieu-ky';
      add(it.required ? 'error' : 'warning', 'PERIOD_MISSING', it.no, `Mục ${it.no} ${it.title}: thiếu ${it.missing.length} kỳ: ${it.missing.join(', ')}`, 'Bổ sung tệp của kỳ còn thiếu; đặt kỳ trong tên tệp (vd 2026-07, Q3-2026)');
    } else it.status = 'du';
    if (it.unreadable?.length) add('info', 'PERIOD_UNREADABLE', it.no, `Mục ${it.no} ${it.title}: ${it.unreadable.length} tệp không đọc được kỳ từ tên: ${it.unreadable.join(', ')}`, 'Đặt kỳ trong tên tệp để đếm được');
  }
  for (const f of usable.filter((x) => !x.items.length)) add('info', 'UNMATCHED', f.rel, `${f.rel}: không thuộc mục yêu cầu nào`, 'Bỏ ra khỏi hồ sơ, hoặc thêm vào danh mục nếu cần nộp');

  // open findings from earlier skill results
  const prior = []; const open = [];
  for (const r of results) {
    let j;
    try { j = typeof r.json === 'string' ? JSON.parse(r.json) : r.json; } catch { add('error', 'RESULT_BAD', r.name, `${r.name}: không đọc được JSON`, 'Kiểm tra tệp kết quả'); continue; }
    const m = /^awesome-ke-toan\/([a-z0-9-]+)-result@\d+$/.exec(j?.schema ?? '');
    if (!m) { add('warning', 'RESULT_UNKNOWN', r.name, `${r.name}: không phải kết quả skill awesome-ke-toan (thiếu "schema")`, 'Bỏ qua hoặc đưa đúng result.json'); continue; }
    const fs = Array.isArray(j.findings) ? j.findings : [];
    const lv = (x) => x.level ?? x.severity ?? 'info';
    const counts = { error: 0, warning: 0, info: 0 };
    for (const x of fs) if (counts[lv(x)] !== undefined) counts[lv(x)]++;
    const notRun = Array.isArray(j.checks) ? j.checks.filter((c) => c.ran === false).map((c) => c.id ?? c.title) : Array.isArray(j.rules) && j.rules.some((x) => 'ran' in x) ? j.rules.filter((x) => x.ran === false).map((x) => x.id) : [];
    const period = typeof j.period === 'string' ? j.period : j.period?.from ? `${j.period.from} – ${j.period.to}` : '';
    prior.push({ file: r.name, skill: m[1], period, findings: fs.length, ...counts, checks_not_run: notRun });
    for (const x of fs.filter((y) => lv(y) !== 'info')) open.push({ file: r.name, skill: m[1], level: lv(x), code: x.check ?? x.code ?? x.rule ?? '', message: x.message ?? x.detail ?? x.title ?? '', action: x.action ?? '' });
    if (notRun.length) add('warning', 'RESULT_CHECKS_NOT_RUN', r.name, `${r.name} (${m[1]}): ${notRun.length} kiểm tra chưa chạy vì thiếu dữ liệu (${notRun.join(', ')}) — chưa chạy không có nghĩa là ổn`, 'Bổ sung dữ liệu và chạy lại skill trước khi làm việc với đoàn kiểm tra');
  }

  const lv = { error: 0, warning: 1, info: 2 };
  findings.sort((a, b) => lv[a.level] - lv[b.level] || a.code.localeCompare(b.code) || String(a.ref).localeCompare(String(b.ref), 'vi', { numeric: true }));
  const count = (l) => findings.filter((f) => f.level === l).length;
  const manifest = all.filter((f) => !f.temp).map((f) => ({ path: f.rel, size: f.size, sha256: f.sha256, items: f.items }));
  return {
    schema: SCHEMA,
    summary: {
      items: items.length, required: items.filter((i) => i.required).length,
      complete: items.filter((i) => i.status === 'du').length, missing: items.filter((i) => i.status === 'thieu').length, period_gaps: items.filter((i) => i.status === 'thieu-ky').length, optional_missing: items.filter((i) => i.status === 'khong-co').length,
      files: all.length, files_in_dossier: usable.filter((f) => f.items.length).length, empty_files: all.filter((f) => !f.temp && f.empty).length, temp_files: all.filter((f) => f.temp).length, unmatched_files: usable.filter((f) => !f.items.length).length,
      prior_results: prior.length, open_prior_findings: open.length,
      errors: count('error'), warnings: count('warning'), infos: count('info'),
      ready: count('error') === 0 && open.filter((o) => o.level === 'error').length === 0,
    },
    items: items.map((i) => ({ no: i.no, title: i.title, required: i.required, patterns: i.patterns, every: i.every, expected: i.expected.length, status: i.status, missing_periods: i.missing, files: i.files.map((f) => f.rel), note: i.note })),
    findings, prior, open_prior_findings: open, manifest,
    note: 'Danh mục tài liệu do người dùng đưa (theo thông báo / quyết định kiểm tra hoặc danh mục nội bộ). Skill chỉ đọc thư mục, không sao chép, đóng gói hay gửi hồ sơ đi đâu.',
  };
}
