// Day-first date parsing for Vietnamese files. Canonical copy: lib/vndate.mjs.

/** dd/mm/yyyy, dd-mm-yyyy, yyyy-mm-dd (Vietnamese files are day-first). Returns { day, iso } or null (impossible dates such as 31/02 are null). */
export function parseDate(raw) {
  const s = String(raw ?? '').trim();
  let y, m, d;
  let mt = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (mt) [, y, m, d] = mt;
  else if ((mt = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/))) [, d, m, y] = mt;
  else return null;
  const t = Date.UTC(Number(y), Number(m) - 1, Number(d));
  const dt = new Date(t);
  if (dt.getUTCDate() !== Number(d) || dt.getUTCMonth() !== Number(m) - 1) return null;
  return { day: Math.round(t / 86400000), iso: dt.toISOString().slice(0, 10) };
}

/** ISO yyyy-mm-dd → day number (same scale as parseDate().day). */
export const isoDay = (iso) => parseDate(iso)?.day ?? null;
/** day number → ISO yyyy-mm-dd. */
export const dayIso = (day) => new Date(day * 86400000).toISOString().slice(0, 10);
