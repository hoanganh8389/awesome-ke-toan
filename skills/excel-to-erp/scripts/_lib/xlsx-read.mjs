// Read-only .xlsx reader: cell values as stored, never recalculated. Input is untrusted:
// - macros, external links, queries are reported, never run or followed;
// - numbers stay the exact text Excel stored (no float rounding; money goes through decimal.mjs);
// - dates become ISO strings only when the cell's number format is a date format;
// - size is capped by unzip limits and maxCells.
// Canonical copy: lib/xlsx-read.mjs.
import { unzip } from './unzip.mjs';
import { parseXml, child, children, findAll } from './xml.mjs';

export const XLSX_READ_LIMITS = { maxCells: 2000000 };
const err = (code, message) => Object.assign(new Error(message), { code });

/** "AB12" → { row: 12, col: 28 } (1-based). */
export function cellRef(ref) {
  const m = /^([A-Z]{1,3})(\d+)$/.exec(String(ref ?? '').toUpperCase());
  if (!m) return null;
  let col = 0;
  for (const ch of m[1]) col = col * 26 + (ch.charCodeAt(0) - 64);
  return { row: Number(m[2]), col };
}
/** 28 → "AB". */
export function colName(col) { let s = ''; for (let n = col; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s; return s; }

const BUILTIN_DATE = new Set([14, 15, 16, 17, 18, 19, 20, 21, 22, 45, 46, 47]);
/** A number format is a date when, outside quotes / brackets / escapes, it contains d or y (or h:mm without them). */
export function isDateFormat(id, code) {
  if (BUILTIN_DATE.has(Number(id))) return true;
  if (!code) return false;
  const bare = code.replace(/"[^"]*"/g, '').replace(/\[[^\]]*\]/g, '').replace(/\\./g, '').replace(/_./g, '').toLowerCase();
  return /[dy]/.test(bare) || /h+:m/.test(bare);
}

/** Excel serial → "yyyy-mm-dd" (time kept as "Thh:mm" when not midnight). */
export function serialToIso(serial, date1904 = false) {
  const n = Number(serial);
  if (!Number.isFinite(n) || n < 0 || n > 2958465) return null;
  const days = Math.floor(n);
  const base = date1904 ? Date.UTC(1904, 0, 1) : days >= 61 ? Date.UTC(1899, 11, 30) : Date.UTC(1899, 11, 31);
  const d = new Date(base + days * 86400000);
  const iso = d.toISOString().slice(0, 10);
  const mins = Math.round((n - days) * 1440);
  return mins > 0 && mins < 1440 ? `${iso}T${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}` : iso;
}

const textOf = (node) => {
  // shared / inline string: every <t> under it except phonetic runs (<rPh>)
  let s = '';
  const walk = (n) => { for (const c of n.children) { if (c.name === 'rPh' || c.name === 'phoneticPr') continue; if (c.name === 't') s += c.text; else walk(c); } };
  walk(node);
  return s;
};

function resolve(base, target) {
  if (target.startsWith('/')) return target.slice(1);
  const parts = base.split('/').slice(0, -1);
  for (const p of target.split('/')) { if (p === '..') parts.pop(); else if (p !== '.') parts.push(p); }
  return parts.join('/');
}

/**
 * buf: Buffer of a .xlsx → { sheets: [{ name, hidden, rows: (cell|null)[][], merges, formulas }], date1904, features }.
 * cell: { ref, t: 'n'|'s'|'b'|'e'|'d', v: string, f: formula|null } — v is the stored text (number as Excel wrote it,
 * date as ISO, boolean "TRUE"/"FALSE", error "#N/A").
 */
export function readXlsx(buf, limits = {}) {
  const L = { ...XLSX_READ_LIMITS, ...limits };
  let entries;
  try { entries = unzip(buf); } catch (e) { throw err('NOT_XLSX', `Không đọc được file Excel (.xlsx): ${e.message}`); }
  const files = new Map(entries.map((e) => [e.name, e]));
  const get = (name) => {
    const e = files.get(name);
    if (!e) return null;
    if (e.error) throw err('NOT_XLSX', `${name}: ${e.error}`);
    return e.data.toString('utf8');
  };
  const wbXml = get('xl/workbook.xml');
  if (!wbXml) throw err('NOT_XLSX', files.has('word/document.xml') ? 'Đây là file Word, không phải Excel' : 'Không phải file .xlsx (thiếu xl/workbook.xml) — file .xls cũ: mở bằng Excel và lưu lại dạng .xlsx');
  const wb = parseXml(wbXml);
  const date1904 = ['1', 'true'].includes(findAll(wb, 'workbookPr')[0]?.attrs.date1904 ?? '');
  const rels = new Map(findAll(parseXml(get('xl/_rels/workbook.xml.rels') ?? '<Relationships/>'), 'Relationship').map((r) => [r.attrs.Id, resolve('xl/workbook.xml', r.attrs.Target)]));

  const shared = [];
  const sst = get('xl/sharedStrings.xml');
  if (sst) for (const si of children(child(parseXml(sst), 'sst'), 'si')) shared.push(textOf(si));

  const dateStyle = [];
  const stXml = get('xl/styles.xml');
  if (stXml) {
    const st = parseXml(stXml);
    const fmts = new Map(findAll(st, 'numFmt').map((n) => [n.attrs.numFmtId, n.attrs.formatCode]));
    const cellXfs = findAll(st, 'cellXfs')[0];
    for (const xf of cellXfs ? children(cellXfs, 'xf') : []) dateStyle.push(isDateFormat(xf.attrs.numFmtId, fmts.get(xf.attrs.numFmtId)));
  }

  const names = [...files.keys()];
  const features = {
    macros: names.some((n) => /vbaProject\.bin$/i.test(n)),
    external_links: names.filter((n) => /^xl\/externalLinks\/[^/]+\.xml$/.test(n)).length,
    pivot_tables: names.filter((n) => /^xl\/pivotTables\/[^/]+\.xml$/.test(n)).length,
    queries: names.some((n) => /^xl\/connections\.xml$|^customXml\/.*DataMashup/i.test(n)),
    defined_names: findAll(wb, 'definedName').map((d) => d.attrs.name).filter((n) => !/^_xlnm\./.test(n)),
  };

  let cells = 0;
  const sheets = [];
  for (const s of findAll(wb, 'sheet')) {
    const path = rels.get(s.attrs.id);
    const xml = path ? get(path) : null;
    if (!xml) { sheets.push({ name: s.attrs.name, hidden: s.attrs.state === 'hidden' || s.attrs.state === 'veryHidden', rows: [], merges: [], formulas: 0, chart: true }); continue; }
    const doc = parseXml(xml);
    const rows = [];
    let formulas = 0;
    for (const r of findAll(doc, 'row')) {
      for (const c of children(r, 'c')) {
        const pos = cellRef(c.attrs.r);
        if (!pos) continue;
        const f = child(c, 'f');
        const vNode = child(c, 'v');
        let t = c.attrs.t ?? 'n';
        let v = vNode ? vNode.text : null;
        if (t === 's') v = v === null ? null : shared[Number(v)] ?? null;
        else if (t === 'inlineStr') { const is = child(c, 'is'); v = is ? textOf(is) : null; t = 's'; }
        else if (t === 'str') t = 's';
        else if (t === 'b') v = v === '1' ? 'TRUE' : v === '0' ? 'FALSE' : v;
        else if (t === 'n' && v !== null && dateStyle[Number(c.attrs.s ?? 0)]) { const iso = serialToIso(v, date1904); if (iso) { v = iso; t = 'd'; } }
        if (f) formulas++;
        if (v === null && !f) continue;
        if (++cells > L.maxCells) throw err('TOO_BIG', `File có hơn ${L.maxCells} ô — tách file hoặc lọc bớt`);
        (rows[pos.row - 1] ??= [])[pos.col - 1] = { ref: c.attrs.r, t, v: v ?? '', f: f ? f.text || (f.attrs.t === 'shared' ? `(công thức dùng chung ${f.attrs.si ?? ''})` : '') : null };
      }
    }
    const merges = findAll(doc, 'mergeCell').map((m) => m.attrs.ref);
    sheets.push({ name: s.attrs.name, hidden: s.attrs.state === 'hidden' || s.attrs.state === 'veryHidden', rows: Array.from(rows, (r) => (r ? Array.from(r, (x) => x ?? null) : [])), merges, formulas });
  }
  if (!sheets.length) throw err('NOT_XLSX', 'File Excel không có sheet nào');
  return { sheets, date1904, features };
}
