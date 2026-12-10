// RFC 4180 CSV reader / writer. Reads UTF-8 with or without BOM; auto-detects , ; or tab.
// Writes UTF-8 with BOM so Excel on Windows shows Vietnamese correctly, and neutralises
// spreadsheet formula injection (cells starting with = + - @ that are not numbers).
// Canonical copy: lib/csv.mjs.

export function detectDelimiter(text) {
  const firstLine = text.split(/\r?\n/, 1)[0] ?? '';
  const counts = { ',': 0, ';': 0, '\t': 0 };
  let inQ = false;
  for (const ch of firstLine) {
    if (ch === '"') inQ = !inQ;
    else if (!inQ && ch in counts) counts[ch]++;
  }
  return Object.entries(counts).sort((a, b) => b[1] - a[1])[0][1] > 0
    ? Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0]
    : ',';
}

export function parseCsv(text, { delimiter } = {}) {
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  const d = delimiter ?? detectDelimiter(text);
  const rows = [];
  let row = [];
  let cell = '';
  let inQ = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQ) {
      if (ch === '"') {
        if (text[i + 1] === '"') { cell += '"'; i++; } else inQ = false;
      } else cell += ch;
    } else if (ch === '"') inQ = true;
    else if (ch === d) { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += ch;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((c) => c.trim() !== ''));
}

/** Rows → array of objects keyed by header (trimmed). Keeps the 1-based source line for evidence. */
export function toRecords(rows) {
  const [header, ...body] = rows;
  if (!header) return { header: [], records: [] };
  const h = header.map((x) => x.trim());
  return {
    header: h,
    records: body.map((r, idx) => {
      const o = { _line: idx + 2 };
      h.forEach((k, i) => { o[k] = (r[i] ?? '').trim(); });
      return o;
    }),
  };
}

function safeCell(v) {
  if (v === null || v === undefined) return '';
  let s = String(v);
  if (/^[=+\-@\t\r]/.test(s) && !/^[-+]?\d+(\.\d+)?$/.test(s)) s = "'" + s;
  if (/[",;\n\r\t]/.test(s)) s = '"' + s.replace(/"/g, '""') + '"';
  return s;
}

export function toCsv(records, columns) {
  const cols = columns ?? Object.keys(records[0] ?? {}).filter((k) => !k.startsWith('_'));
  const lines = [cols.map(safeCell).join(',')];
  for (const r of records) lines.push(cols.map((c) => safeCell(r[c])).join(','));
  return '\uFEFF' + lines.join('\r\n') + '\r\n';
}

/** Strip Vietnamese accents and normalise for header / text matching. */
export function fold(s) {
  return String(s ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** Find the header matching one of the aliases (accent / case insensitive). */
export function pickColumn(header, aliases) {
  const folded = header.map((h) => [h, fold(h)]);
  for (const a of aliases) {
    const fa = fold(a);
    const hit = folded.find(([, f]) => f === fa);
    if (hit) return hit[0];
  }
  return null;
}
