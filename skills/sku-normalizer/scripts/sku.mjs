// sku-normalizer core: product catalogs from several systems (accounting software, POS, marketplace)
// → duplicates inside each catalog and a reviewed-mapping table channel code → master code.
// Read-only. Never renames or merges items in any system; every automatic mapping needs approval.
import { parseCsv, toRecords, pickColumn, fold } from './_lib/csv.mjs';

export const SCHEMA = 'awesome-ke-toan/sku-normalizer-result@1';

export const ALIASES = {
  code: ['Mã hàng', 'Mã hàng hóa', 'Mã SP', 'Mã sản phẩm', 'SKU', 'SKU phân loại', 'SKU sản phẩm', 'Mã vật tư', 'Item code', 'Product code'],
  name: ['Tên hàng', 'Tên hàng hóa', 'Tên sản phẩm', 'Tên SP', 'Tên vật tư', 'Item name', 'Product name'],
  unit: ['ĐVT', 'Đơn vị tính', 'Đơn vị', 'Unit', 'UOM'],
  barcode: ['Mã vạch', 'Barcode', 'EAN', 'GTIN'],
};
// Mapping file (output of a previous run, after the user approved rows).
const MAP_ALIASES = {
  channel: ['Kênh'], channel_code: ['Mã kênh'], master_code: ['Mã chuẩn'], status: ['Trạng thái', 'Duyệt'],
};

/** "SP-001", "sp 001", "SP_001" → "SP001". Accents folded. Leading zeros kept ("SP01" ≠ "SP1"). */
export const normCode = (s) => fold(s).replace(/ /g, '').toUpperCase();
/** Name for equality: accents folded, lower case, "500 ml" → "500ml", punctuation removed. */
export const normName = (s) => fold(s).replace(/(\d)\s+(g|kg|ml|l|lit|cai|goi|hop|chai)\b/g, '$1$2');
export const normUnit = (s) => fold(s);
const tokens = (s) => new Set(normName(s).split(' ').filter(Boolean));
export function jaccard(a, b) {
  const x = tokens(a); const y = tokens(b);
  if (!x.size || !y.size) return 0;
  let n = 0; for (const t of x) if (y.has(t)) n++;
  return n / (x.size + y.size - n);
}

/** GTIN-8/12/13/14 check digit (GS1 mod 10). Returns null when valid, else a message. */
export function checkBarcode(raw) {
  const s = String(raw ?? '').replace(/\s/g, '');
  if (!s) return null;
  if (!/^\d+$/.test(s) || ![8, 12, 13, 14].includes(s.length)) return `Mã vạch "${raw}" không phải dạng GTIN 8/12/13/14 chữ số`;
  const d = [...s].map(Number); const check = d.pop();
  let sum = 0; d.reverse().forEach((v, i) => { sum += v * (i % 2 === 0 ? 3 : 1); });
  return (10 - (sum % 10)) % 10 === check ? null : `Mã vạch ${s} sai số kiểm tra (chữ số cuối) — có thể gõ sai`;
}

/** CSV text → items. */
export function readCatalog(text, source, issues) {
  const { header, records } = toRecords(parseCsv(text.replace(/^﻿/, '')));
  const col = Object.fromEntries(Object.entries(ALIASES).map(([k, a]) => [k, pickColumn(header, a)]));
  if (!col.code || !col.name) { issues.push({ code: 'COLUMN_NOT_FOUND', severity: 'error', source, message: `${source}: cần cột mã hàng và tên hàng — thấy: ${header.join(', ')}` }); return []; }
  const items = [];
  for (const r of records) {
    const code = String(r[col.code] ?? '').trim();
    const name = String(r[col.name] ?? '').trim();
    if (!code && !name) continue;
    if (!code) { issues.push({ code: 'MISSING_CODE', severity: 'warning', source, line: r._line, message: `${source} dòng ${r._line}: "${name}" không có mã hàng` }); }
    const barcode = col.barcode ? String(r[col.barcode] ?? '').replace(/\s/g, '') : '';
    const bad = checkBarcode(barcode);
    if (bad) issues.push({ code: 'BAD_BARCODE', severity: 'warning', source, line: r._line, message: `${source} dòng ${r._line} (${code}): ${bad}` });
    items.push({ source, line: r._line, ref: `${source}:${r._line}`, code, name, unit: col.unit ? String(r[col.unit] ?? '').trim() : '', barcode: bad ? '' : barcode, barcode_raw: barcode, ncode: normCode(code), nname: normName(name), nunit: col.unit ? normUnit(r[col.unit]) : '' });
  }
  return items;
}

const groupBy = (xs, f) => { const m = new Map(); for (const x of xs) { const k = f(x); if (!k) continue; (m.get(k) ?? m.set(k, []).get(k)).push(x); } return m; };
const lbl = (i) => `${i.code || '(không mã)'} "${i.name}"`;

/** Problems inside one catalog. */
export function catalogFindings(items, source) {
  const out = [];
  for (const [code, g] of groupBy(items, (i) => i.code)) if (g.length > 1) {
    const names = new Set(g.map((i) => i.nname));
    out.push({ code: names.size > 1 ? 'SAME_CODE_DIFFERENT_ITEMS' : 'DUPLICATE_CODE', severity: 'error', source, key: code, refs: g.map((i) => i.ref), message: names.size > 1 ? `Mã ${code} dùng cho ${g.length} mặt hàng khác tên (${g.map((i) => `"${i.name}"`).join(', ')})` : `Mã ${code} lặp ${g.length} lần` });
  }
  for (const [k, g] of groupBy(items, (i) => i.ncode)) {
    const codes = new Set(g.map((i) => i.code));
    if (codes.size > 1) out.push({ code: 'CODE_COLLISION_AFTER_NORMALIZE', severity: 'warning', source, key: k, refs: g.map((i) => i.ref), message: `Các mã ${[...codes].join(', ')} giống nhau khi bỏ dấu cách / gạch / hoa thường — dễ nhầm, nên thống nhất một mã` });
  }
  for (const [bc, g] of groupBy(items, (i) => i.barcode)) {
    const codes = new Set(g.map((i) => i.code));
    if (codes.size > 1) out.push({ code: 'BARCODE_CONFLICT', severity: 'error', source, key: bc, refs: g.map((i) => i.ref), message: `Mã vạch ${bc} gắn cho ${codes.size} mã hàng (${[...codes].join(', ')}) — quét mã sẽ ra sai hàng` });
  }
  for (const [k, g] of groupBy(items, (i) => `${i.nname}|${i.nunit}`)) {
    const codes = new Set(g.map((i) => i.ncode));
    if (codes.size > 1) out.push({ code: 'SAME_NAME_DIFFERENT_CODES', severity: 'warning', source, key: k, refs: g.map((i) => i.ref), message: `"${g[0].name}" (${g[0].unit || 'không ĐVT'}) có ${codes.size} mã khác nhau (${[...new Set(g.map((i) => i.code))].join(', ')}) — có thể là một mặt hàng tạo hai lần` });
  }
  return out;
}

/** Read an approved mapping CSV (rows with status "da-duyet" / "đã duyệt" / "x"). */
export function readApproved(text, issues) {
  const { header, records } = toRecords(parseCsv(text.replace(/^﻿/, '')));
  const col = Object.fromEntries(Object.entries(MAP_ALIASES).map(([k, a]) => [k, pickColumn(header, a)]));
  if (!col.channel || !col.channel_code || !col.master_code || !col.status) { issues.push({ code: 'MAPPING_COLUMNS', severity: 'error', message: 'File ánh xạ đã duyệt cần cột Kênh, Mã kênh, Mã chuẩn, Trạng thái' }); return new Map(); }
  const m = new Map();
  for (const r of records) {
    const st = fold(r[col.status]);
    if (!['da duyet', 'duyet', 'x', 'ok', 'approved'].includes(st)) continue;
    m.set(`${r[col.channel]}|${normCode(r[col.channel_code])}`, { master: String(r[col.master_code] ?? '').trim(), line: r._line });
  }
  return m;
}

const METHOD_VI = { 'ma-vach': 'mã vạch', ma: 'mã', 'ma-chuan-hoa': 'mã sau chuẩn hóa', ten: 'tên + ĐVT' };
const RANK = { 'da-duyet': 'đã duyệt', 'ma-vach': 'cao', ma: 'cao', 'ma-chuan-hoa': 'trung bình', ten: 'thấp' };

/** Map each channel item to master items. Never chooses between several candidates. */
export function mapChannel(master, items, channel, approved, issues) {
  const byCode = groupBy(master, (i) => i.code);
  const byN = groupBy(master, (i) => i.ncode);
  const byBar = groupBy(master, (i) => i.barcode);
  const byName = groupBy(master, (i) => `${i.nname}|${i.nunit}`);
  const byNameOnly = groupBy(master, (i) => i.nname);
  const uniq = (xs) => [...new Map(xs.map((x) => [x.code, x])).values()];
  return items.map((it) => {
    const row = { channel, channel_ref: it.ref, channel_code: it.code, channel_name: it.name, channel_unit: it.unit, candidates: [], method: null, status: null, notes: [] };
    const ap = approved.get(`${channel}|${it.ncode}`);
    if (ap) {
      const target = byCode.get(ap.master);
      if (!target) { issues.push({ code: 'STALE_MAPPING', severity: 'error', message: `Ánh xạ đã duyệt ${channel}/${it.code} → ${ap.master}: mã chuẩn không còn trong danh mục chuẩn — duyệt lại` }); }
      else { row.candidates = [target[0]]; row.method = 'da-duyet'; }
    }
    if (!row.method) {
      const tries = [
        ['ma-vach', it.barcode ? byBar.get(it.barcode) : null],
        ['ma', it.code ? byCode.get(it.code) : null],
        ['ma-chuan-hoa', it.ncode ? byN.get(it.ncode) : null],
        ['ten', byName.get(`${it.nname}|${it.nunit}`) ?? (it.nunit ? null : byNameOnly.get(it.nname))],
      ];
      for (const [m, c] of tries) if (c?.length) { row.candidates = uniq(c); row.method = m; break; }
    }
    if (!row.candidates.length) {
      row.status = 'chua-khop';
      const sug = master.map((x) => [x, jaccard(it.name, x.name)]).filter(([, s]) => s >= 0.6).sort((a, b) => b[1] - a[1]).slice(0, 3);
      if (sug.length) row.suggestions = sug.map(([x, s]) => ({ code: x.code, name: x.name, similarity: Math.round(s * 100) / 100 }));
    } else if (row.candidates.length > 1) {
      row.status = 'nhieu-ung-vien';
      row.notes.push(`Khớp ${row.candidates.length} mã chuẩn theo ${METHOD_VI[row.method]} — chọn tay`);
    } else {
      row.status = row.method === 'da-duyet' ? 'da-duyet' : 'can-duyet';
      const t = row.candidates[0];
      if (it.unit && t.unit && normUnit(it.unit) !== t.nunit) { row.notes.push(`ĐVT khác: kênh "${it.unit}", chuẩn "${t.unit}" — cần hệ số quy đổi, không tự quy đổi`); row.unit_mismatch = true; }
      if (row.method === 'ma' || row.method === 'ma-chuan-hoa') if (t.nname !== it.nname && jaccard(it.name, t.name) < 0.5) row.notes.push(`Cùng mã nhưng tên khác xa ("${it.name}" ↔ "${t.name}") — kiểm tra có phải cùng hàng`);
    }
    return row;
  });
}

/**
 * master: { name, text }, channels: [{ name, text }], approvedText optional.
 */
export function normalize(master, channels = [], approvedText = null) {
  const issues = [];
  const M = readCatalog(master.text, master.name, issues);
  const chans = channels.map((c) => ({ name: c.name, items: readCatalog(c.text, c.name, issues) }));
  const findings = [...catalogFindings(M, master.name), ...chans.flatMap((c) => catalogFindings(c.items, c.name))];
  const approved = approvedText ? readApproved(approvedText, issues) : new Map();
  const mapping = chans.flatMap((c) => mapChannel(M, c.items, c.name, approved, issues));
  for (const r of mapping) if (r.unit_mismatch) findings.push({ code: 'UNIT_MISMATCH', severity: 'warning', source: r.channel, key: r.channel_code, refs: [r.channel_ref, r.candidates[0].ref], message: `${r.channel} ${r.channel_code}: ${r.notes.find((n) => n.startsWith('ĐVT'))}` });
  // a master item targeted by several channel items of the same channel → maybe a channel duplicate
  for (const c of chans) {
    const g = groupBy(mapping.filter((r) => r.channel === c.name && r.candidates.length === 1), (r) => r.candidates[0].code);
    for (const [code, rs] of g) if (rs.length > 1) findings.push({ code: 'MANY_TO_ONE', severity: 'info', source: c.name, key: code, refs: rs.map((r) => r.channel_ref), message: `${rs.length} mã của ${c.name} (${rs.map((r) => r.channel_code).join(', ')}) cùng ánh xạ vào ${code} — đúng nếu là biến thể/quy cách, sai nếu là hàng khác` });
  }
  const statuses = ['da-duyet', 'can-duyet', 'nhieu-ung-vien', 'chua-khop'];
  const count = Object.fromEntries(statuses.map((s) => [s, mapping.filter((r) => r.status === s).length]));
  const methods = Object.fromEntries(['da-duyet', 'ma-vach', 'ma', 'ma-chuan-hoa', 'ten'].map((m) => [m, mapping.filter((r) => r.method === m && r.candidates.length === 1).length]));
  const pub = (x) => ({ code: x.code, name: x.name, unit: x.unit, ref: x.ref });
  const sev = { error: 0, warning: 1, info: 2 };
  return {
    schema: SCHEMA,
    skill: 'sku-normalizer',
    catalogs: { master: { name: master.name, items: M.length }, channels: chans.map((c) => ({ name: c.name, items: c.items.length })) },
    summary: { mapping_status: count, mapping_method: methods, findings_errors: [...findings, ...issues].filter((f) => f.severity === 'error').length, findings_warnings: [...findings, ...issues].filter((f) => f.severity === 'warning').length },
    invariants: { every_channel_item_once: mapping.length === chans.reduce((n, c) => n + c.items.length, 0) && Object.values(count).reduce((a, b) => a + b, 0) === mapping.length },
    method: [
      'Thứ tự khớp: ánh xạ đã duyệt → mã vạch (GTIN hợp lệ) → mã giống hệt → mã sau chuẩn hóa (bỏ dấu, cách, gạch, hoa thường) → tên + ĐVT giống hệt sau chuẩn hóa',
      'Nhiều ứng viên → không chọn; không khớp → gợi ý theo độ giống tên (Jaccard theo từ ≥ 0,6), không tự ghép',
      'Mọi ánh xạ tự động ở trạng thái "cần duyệt"; ĐVT khác nhau không được tự quy đổi',
    ],
    confidence_by_method: RANK,
    approval_status: 'required: ánh xạ tự động phải được người dùng duyệt trước khi dùng cho báo cáo hoặc nhập phần mềm',
    findings: findings.sort((a, b) => sev[a.severity] - sev[b.severity] || (a.code < b.code ? -1 : a.code > b.code ? 1 : 0)),
    mapping: mapping.map((r) => ({ channel: r.channel, channel_ref: r.channel_ref, channel_code: r.channel_code, channel_name: r.channel_name, channel_unit: r.channel_unit, status: r.status, method: r.method, candidates: r.candidates.map(pub), suggestions: r.suggestions ?? null, notes: r.notes })),
    issues,
  };
}
