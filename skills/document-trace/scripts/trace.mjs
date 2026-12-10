// document-trace core: link a shop's documents end to end from the lists the user exports
// (purchase: order → goods receipt → invoice → payment; sales: order → goods issue → invoice → receipt),
// then report missing links, amounts that do not agree along each linked group, party mismatches,
// references to documents that are not in the files, and duplicated document numbers.
// It only reads files: it never edits, links or posts anything in the user's software.
// Graph shape follows open-silk core.trace.lookup (document_links: edges {from, to, role}, nodes visible / external).
import { parseCsv, toRecords, pickColumn, fold } from './_lib/csv.mjs';
import { parseAmount, add, sub, abs, str, cmp, ZERO, dec } from './_lib/decimal.mjs';
import { parseDate } from './_lib/vndate.mjs';

export const SCHEMA = 'awesome-ke-toan/document-trace-result@1';

/** Document types: flow, step (refs only point to an earlier step of the same flow), edge role, label. */
export const TYPES = {
  'don-mua': { flow: 'mua', step: 1, role: null, label: 'Đơn mua hàng' },
  'phieu-nhap': { flow: 'mua', step: 2, role: 'nhap-kho', label: 'Phiếu nhập kho' },
  'hd-mua': { flow: 'mua', step: 3, role: 'hoa-don', label: 'Hóa đơn mua vào' },
  chi: { flow: 'mua', step: 4, role: 'thanh-toan', label: 'Chi tiền / UNC' },
  'don-ban': { flow: 'ban', step: 1, role: null, label: 'Đơn bán hàng' },
  'phieu-xuat': { flow: 'ban', step: 2, role: 'xuat-kho', label: 'Phiếu xuất kho' },
  'hd-ban': { flow: 'ban', step: 3, role: 'hoa-don', label: 'Hóa đơn bán ra' },
  thu: { flow: 'ban', step: 4, role: 'thu-tien', label: 'Thu tiền' },
};
export const FLOW_LABEL = { mua: 'Chuỗi mua', ban: 'Chuỗi bán' };

export const COLS = {
  number: ['Số chứng từ', 'Số CT', 'Chứng từ', 'Số hóa đơn', 'Số'],
  date: ['Ngày', 'Ngày chứng từ', 'Ngày hạch toán', 'Ngày lập', 'Ngày hóa đơn'],
  tax: ['MST', 'Mã số thuế', 'MST đối tượng'],
  party: ['Đối tượng', 'Tên đối tượng', 'Khách hàng', 'Nhà cung cấp', 'Người bán', 'Người mua'],
  net: ['Tiền hàng', 'Tiền chưa thuế', 'Giá trị chưa thuế'],
  total: ['Số tiền', 'Tổng tiền', 'Tổng thanh toán', 'Thành tiền', 'Giá trị'],
  ref: ['Tham chiếu', 'Chứng từ gốc', 'Theo chứng từ', 'Số tham chiếu', 'Ref'],
};

/** Missing-link rules. Phiếu nhập without đơn mua is normal in retail and is not reported. */
export const RULES = [
  { id: 'P1', flow: 'mua', type: 'phieu-nhap', level: 'warning', title: 'Nhập kho chưa có hóa đơn mua vào', action: 'Xin hóa đơn của lần nhập này hoặc gắn tham chiếu vào hóa đơn đã có' },
  { id: 'P2', flow: 'mua', type: 'hd-mua', level: 'info', title: 'Hóa đơn mua vào không gắn phiếu nhập', action: 'Hóa đơn dịch vụ thì bỏ qua; hàng hóa thì gắn phiếu nhập tương ứng' },
  { id: 'P3', flow: 'mua', type: 'hd-mua', level: 'info', title: 'Hóa đơn mua vào chưa có chứng từ chi', action: 'Còn phải trả: kiểm tra hạn thanh toán với nhà cung cấp' },
  { id: 'P4', flow: 'mua', type: 'chi', level: 'error', title: 'Chi tiền không gắn chứng từ gốc', action: 'Tìm hóa đơn / đơn mua của khoản chi và ghi tham chiếu' },
  { id: 'P4b', flow: 'mua', type: 'chi', level: 'warning', title: 'Chi tiền trước khi có hóa đơn (trả trước)', action: 'Theo dõi tới khi nhận hóa đơn; gắn tham chiếu khi có' },
  { id: 'P5', flow: 'mua', type: 'don-mua', level: 'info', title: 'Đơn mua chưa nhận hàng', action: 'Kiểm tra với nhà cung cấp hoặc đóng đơn' },
  { id: 'S1', flow: 'ban', type: 'don-ban', level: 'warning', title: 'Đơn bán chưa có hóa đơn bán ra', action: 'Lập hóa đơn (hoặc gắn vào hóa đơn tổng hợp đã lập)' },
  { id: 'S2', flow: 'ban', type: 'phieu-xuat', level: 'warning', title: 'Xuất kho không gắn đơn bán và chưa có hóa đơn', action: 'Kiểm tra lý do xuất (bán, hủy, chuyển kho…) và gắn chứng từ' },
  { id: 'S3', flow: 'ban', type: 'hd-ban', level: 'info', title: 'Hóa đơn bán ra chưa thu tiền', action: 'Còn phải thu: theo dõi công nợ khách hàng' },
  { id: 'S4', flow: 'ban', type: 'thu', level: 'warning', title: 'Thu tiền không gắn hóa đơn / đơn bán', action: 'Tìm hóa đơn / đơn của khoản thu và ghi tham chiếu' },
];

const err = (code, message) => Object.assign(new Error(message), { code });
const normNo = (s) => String(s ?? '').trim().replace(/\s+/g, '').toUpperCase();
const keyOf = (type, number) => `${type}:${number}`;
export const fmt = (v) => { if (v === null || v === undefined) return '—'; const s = str(v); const n = s.startsWith('-'); return (n ? '−' : '') + (n ? s.slice(1) : s).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); };
const dmy = (iso) => (iso ? iso.split('-').reverse().join('/') : '');
const sum = (xs) => xs.reduce((a, b) => add(a, b), ZERO);

/** Read one CSV list of one document type. Returns docs + row issues. */
export function readDocs(type, text, file) {
  if (!TYPES[type]) throw err('BAD_TYPE', `Loại chứng từ không hỗ trợ: ${type}`);
  const { header, records } = toRecords(parseCsv(String(text).replace(/^﻿/, '')));
  const col = Object.fromEntries(Object.entries(COLS).map(([k, a]) => [k, pickColumn(header, a)]));
  if (!col.number) throw err('MISSING_COLUMN', `${file}: thiếu cột Số chứng từ (nhận: ${COLS.number.join(' / ')})`);
  if (!col.total && !col.net) throw err('MISSING_COLUMN', `${file}: thiếu cột số tiền (Số tiền hoặc Tiền hàng)`);
  const docs = [];
  const issues = [];
  records.forEach((r, i) => {
    const line = i + 2;
    const number = normNo(r[col.number]);
    if (!number) { if (Object.values(r).some((v) => String(v ?? '').trim())) issues.push({ code: 'NO_NUMBER', level: 'error', file, line, message: `${file} dòng ${line}: thiếu số chứng từ, bỏ qua dòng` }); return; }
    const amt = (c) => {
      if (!c) return null;
      const p = parseAmount(r[c]);
      if (p.error) issues.push({ code: 'BAD_AMOUNT', level: 'error', file, line, message: `${file} dòng ${line}: ${p.error}` });
      return p.value ?? null;
    };
    const rawDate = col.date ? String(r[col.date] ?? '').trim() : '';
    const d = rawDate ? parseDate(rawDate) : null;
    if (rawDate && !d) issues.push({ code: 'BAD_DATE', level: 'warning', file, line, message: `${file} dòng ${line}: không đọc được ngày "${rawDate}"` });
    const net = amt(col.net);
    const total = amt(col.total);
    const refs = col.ref ? [...new Set(String(r[col.ref] ?? '').split(/[;,|\n]/).map(normNo).filter(Boolean))] : [];
    docs.push({
      key: keyOf(type, number), type, number, file, line,
      date: d ? d.iso : null, day: d ? d.day : null,
      tax: col.tax ? String(r[col.tax] ?? '').trim() : '',
      party: col.party ? String(r[col.party] ?? '').trim() : '',
      net, total, value: total ?? net, refs,
      raw: JSON.stringify([rawDate, col.tax ? r[col.tax] : '', col.party ? r[col.party] : '', col.net ? r[col.net] : '', col.total ? r[col.total] : '', col.ref ? r[col.ref] : '']),
    });
  });
  return { docs, issues, columns: col };
}

/**
 * Build the trace from lists: inputs = [{ type, name, text }].
 * opts.toleranceVnd: amount differences up to this are not reported (default '0').
 */
export function buildTrace(inputs, opts = {}) {
  if (!Array.isArray(inputs) || !inputs.length) throw err('NO_INPUT', 'Cần ít nhất một danh sách chứng từ');
  const tol = dec(opts.toleranceVnd ?? '0');
  const issues = [];
  const nodes = new Map();
  const loaded = [];
  for (const inp of inputs) {
    const { docs, issues: iss } = readDocs(inp.type, inp.text, inp.name);
    issues.push(...iss);
    loaded.push({ type: inp.type, file: inp.name, rows: docs.length });
    for (const d of docs) {
      const prev = nodes.get(d.key);
      if (prev) {
        const same = prev.raw === d.raw;
        issues.push({ code: 'DUP_DOC', level: same ? 'warning' : 'error', file: d.file, line: d.line, key: d.key,
          message: `${TYPES[d.type].label} ${d.number} lặp ở dòng ${prev.line} và ${d.line}${same ? ' (dòng giống hệt — đếm một lần)' : ' với nội dung khác — chỉ dùng dòng đầu, cần kiểm tra'}` });
        continue;
      }
      nodes.set(d.key, { ...d, visibility: 'visible' });
    }
  }

  // Resolve references: a ref may only point to an earlier step of the same flow; nearest step wins.
  const byNumber = new Map();
  for (const n of nodes.values()) { if (!byNumber.has(n.number)) byNumber.set(n.number, []); byNumber.get(n.number).push(n); }
  const edges = [];
  for (const n of [...nodes.values()]) {
    const t = TYPES[n.type];
    for (const ref of n.refs) {
      const all = byNumber.get(ref) || [];
      const ok = all.filter((c) => TYPES[c.type].flow === t.flow && TYPES[c.type].step < t.step).sort((a, b) => TYPES[b.type].step - TYPES[a.type].step);
      if (!ok.length) {
        if (all.length) {
          issues.push({ code: 'REF_WRONG_TYPE', level: 'warning', key: n.key, file: n.file, line: n.line, message: `${TYPES[n.type].label} ${n.number} tham chiếu ${ref} — đó là ${all.map((c) => TYPES[c.type].label).join(' / ')}, không phải chứng từ trước nó trong ${FLOW_LABEL[t.flow].toLowerCase()}; không nối` });
        } else {
          const ext = `ngoai:${ref}`;
          if (!nodes.has(ext)) nodes.set(ext, { key: ext, type: null, number: ref, visibility: 'external', refs: [], value: null, net: null, total: null, date: null, day: null, tax: '', party: '' });
          edges.push({ from: ext, to: n.key, role: 'tham-chieu-ngoai' });
          issues.push({ code: 'REF_NOT_FOUND', level: 'warning', key: n.key, file: n.file, line: n.line, message: `${TYPES[n.type].label} ${n.number} tham chiếu ${ref} — không có trong các file đã nạp` });
        }
        continue;
      }
      if (ok.length > 1 && TYPES[ok[0].type].step === TYPES[ok[1].type].step) {
        issues.push({ code: 'AMBIGUOUS_REF', level: 'warning', key: n.key, message: `${n.number}: tham chiếu ${ref} khớp nhiều chứng từ; không nối` });
        continue;
      }
      if (ok.length > 1) issues.push({ code: 'AMBIGUOUS_REF', level: 'info', key: n.key, file: n.file, line: n.line, message: `${TYPES[n.type].label} ${n.number}: số ${ref} có ở ${ok.map((c) => TYPES[c.type].label).join(' và ')}; nối với ${TYPES[ok[0].type].label} (bước gần nhất)` });
      edges.push({ from: ok[0].key, to: n.key, role: t.role });
    }
  }

  const up = new Map(); const down = new Map();
  for (const n of nodes.keys()) { up.set(n, []); down.set(n, []); }
  for (const e of edges) { down.get(e.from).push(e.to); up.get(e.to).push(e.from); }
  const reach = (start, adj) => { const seen = new Set(); const st = [...adj.get(start)]; while (st.length) { const k = st.pop(); if (seen.has(k)) continue; seen.add(k); st.push(...adj.get(k)); } return [...seen].map((k) => nodes.get(k)); };
  const has = (list, type) => list.some((n) => n.type === type);

  // Connected groups (union-find over edges, external nodes included so a shared missing ref still joins).
  const parent = new Map([...nodes.keys()].map((k) => [k, k]));
  const find = (k) => { while (parent.get(k) !== k) { parent.set(k, parent.get(parent.get(k))); k = parent.get(k); } return k; };
  for (const e of edges) parent.set(find(e.from), find(e.to));
  const groupsMap = new Map();
  for (const n of nodes.values()) { const r = find(n.key); if (!groupsMap.has(r)) groupsMap.set(r, []); groupsMap.get(r).push(n); }
  const flowOrder = { mua: 0, ban: 1 };
  const groups = [...groupsMap.values()].map((members) => {
    const docs = members.filter((m) => m.type).sort((a, b) => TYPES[a.type].step - TYPES[b.type].step || (a.day ?? 0) - (b.day ?? 0) || a.number.localeCompare(b.number));
    return { members, docs, flow: docs.length ? TYPES[docs[0].type].flow : null };
  }).filter((g) => g.docs.length)
    .sort((a, b) => flowOrder[a.flow] - flowOrder[b.flow] || (a.docs[0].day ?? 0) - (b.docs[0].day ?? 0) || a.docs[0].number.localeCompare(b.docs[0].number));
  groups.forEach((g, i) => { g.id = `${g.flow === 'mua' ? 'M' : 'B'}${String(i + 1).padStart(2, '0')}`; for (const m of g.members) m.group = g.id; });

  const findings = [];
  const loadedTypes = new Set(inputs.map((i) => i.type));
  const ruleOn = (rule, needs) => needs.every((t) => loadedTypes.has(t)) && loadedTypes.has(rule.type);
  const rule = (id) => RULES.find((r) => r.id === id);
  const hit = (id, n, extra = '') => { const r = rule(id); findings.push({ rule: id, level: r.level, group: n.group, key: n.key, type: n.type, number: n.number, date: n.date, party: n.party, amount: n.value, title: r.title, detail: `${TYPES[n.type].label} ${n.number}${n.value !== null ? ` (${fmt(n.value)})` : ''}${extra}`, action: r.action }); };

  const RULE_NEEDS = { P1: ['hd-mua'], P2: ['phieu-nhap'], P3: ['chi'], P4: [], P4b: [], P5: ['phieu-nhap'], S1: ['hd-ban'], S2: ['hd-ban'], S3: ['thu'], S4: [] };
  const ran = RULES.map((r) => ({ id: r.id, title: r.title, ran: ruleOn(r, RULE_NEEDS[r.id]), missing: [r.type, ...RULE_NEEDS[r.id]].filter((t) => !loadedTypes.has(t)).map((t) => TYPES[t].label) }));
  const on = (id) => ran.find((r) => r.id === id).ran;

  for (const n of nodes.values()) {
    if (!n.type) continue;
    const ups = reach(n.key, up); const downs = reach(n.key, down);
    switch (n.type) {
      case 'phieu-nhap': if (on('P1') && !has(downs, 'hd-mua')) hit('P1', n); break;
      case 'hd-mua':
        if (on('P2') && !has(ups, 'phieu-nhap')) hit('P2', n);
        if (on('P3') && !has(downs, 'chi')) hit('P3', n);
        break;
      case 'chi':
        if (!ups.some((u) => u.type)) { if (on('P4')) hit('P4', n, ups.length ? ' — chỉ tham chiếu chứng từ không có trong file' : ''); }
        else if (on('P4b') && !has(ups, 'hd-mua')) hit('P4b', n, ` — theo ${ups.filter((u) => u.type).map((u) => u.number).join(', ')}`);
        break;
      case 'don-mua': if (on('P5') && !has(downs, 'phieu-nhap')) hit('P5', n); break;
      case 'don-ban': if (on('S1') && !has(downs, 'hd-ban')) hit('S1', n); break;
      case 'phieu-xuat': if (on('S2') && !has(ups, 'don-ban') && !has(downs, 'hd-ban')) hit('S2', n); break;
      case 'hd-ban': if (on('S3') && !has(downs, 'thu')) hit('S3', n); break;
      case 'thu': if (on('S4') && !ups.some((u) => u.type === 'hd-ban' || u.type === 'don-ban')) hit('S4', n); break;
    }
  }

  // Amounts along each group. Phiếu xuất carries cost, not selling price: never compared.
  const diffs = [];
  const compare = (g, code, leftLabel, left, rightLabel, right, levels, notes) => {
    if (left === null || right === null) return;
    const d = sub(left, right);
    if (cmp(abs(d), tol) <= 0) return;
    const over = d > ZERO;
    diffs.push({ group: g.id, code, level: over ? levels[0] : levels[1], left: leftLabel, leftAmount: left, right: rightLabel, rightAmount: right, diff: d,
      message: `${leftLabel} ${fmt(left)} ${over ? '>' : '<'} ${rightLabel} ${fmt(right)} (lệch ${fmt(abs(d))}) — ${over ? notes[0] : notes[1]}`,
      docs: g.docs.map((x) => x.number).join(', ') });
  };
  const total = (g, type, field = 'value') => { const xs = g.docs.filter((x) => x.type === type); if (!xs.length || xs.some((x) => x[field] === null)) return null; return sum(xs.map((x) => x[field])); };
  for (const g of groups) {
    if (g.flow === 'mua') {
      const D = total(g, 'don-mua'); const N = total(g, 'phieu-nhap'); const Inet = total(g, 'hd-mua', 'net'); const Itot = total(g, 'hd-mua', 'total'); const P = total(g, 'chi');
      compare(g, 'NHAP_VS_DON', 'Nhập kho', N, 'đơn mua', D, ['warning', 'info'], ['nhập vượt đơn', 'đơn còn chưa nhận đủ']);
      compare(g, 'HOADON_VS_NHAP', 'Tiền hàng trên hóa đơn', Inet, 'giá trị nhập kho', N, ['warning', 'warning'], ['hóa đơn cao hơn hàng đã nhập', 'hóa đơn thấp hơn hàng đã nhập']);
      if (Itot !== null) compare(g, 'CHI_VS_HOADON', 'Đã chi', P, 'tổng thanh toán hóa đơn', Itot, ['error', 'info'], ['trả vượt hóa đơn', 'còn phải trả']);
      else compare(g, 'CHI_VS_DON', 'Đã chi', P, 'đơn mua', D, ['error', 'info'], ['trả trước vượt đơn mua', 'trả trước một phần']);
    } else {
      const O = total(g, 'don-ban'); const B = total(g, 'hd-ban', 'total'); const R = total(g, 'thu');
      compare(g, 'HOADON_VS_DON', 'Hóa đơn bán ra', B, 'đơn bán', O, ['warning', 'warning'], ['hóa đơn cao hơn đơn bán', 'hóa đơn thấp hơn đơn bán']);
      if (B !== null) compare(g, 'THU_VS_HOADON', 'Đã thu', R, 'hóa đơn bán ra', B, ['warning', 'info'], ['thu vượt hóa đơn', 'còn phải thu']);
      else compare(g, 'THU_VS_DON', 'Đã thu', R, 'đơn bán', O, ['warning', 'info'], ['thu vượt đơn', 'thu trước một phần']);
    }
    // Party: compare MSTs when any doc has one, else folded names.
    const withTax = g.docs.filter((x) => x.tax);
    const keys = withTax.length ? withTax.map((x) => x.tax) : g.docs.filter((x) => x.party).map((x) => fold(x.party));
    const distinct = [...new Set(keys)];
    if (distinct.length > 1) {
      const src = withTax.length ? withTax : g.docs.filter((x) => x.party);
      diffs.push({ group: g.id, code: 'PARTY_MISMATCH', level: 'error', message: `Nhóm ${g.id} có ${distinct.length} đối tượng khác nhau: ${src.map((x) => `${x.number} → ${x.tax || x.party}`).join('; ')}`, docs: g.docs.map((x) => x.number).join(', ') });
    }
  }
  for (const e of edges) {
    const a = nodes.get(e.from); const b = nodes.get(e.to);
    if (a.day !== null && b.day !== null && b.day < a.day) diffs.push({ group: b.group, code: 'DATE_ORDER', level: 'info', message: `${TYPES[b.type].label} ${b.number} ngày ${dmy(b.date)} sớm hơn ${TYPES[a.type].label} ${a.number} ngày ${dmy(a.date)} — kiểm tra ngày hoặc tham chiếu`, docs: `${a.number}, ${b.number}` });
  }

  const lv = { error: 0, warning: 1, info: 2 };
  findings.sort((a, b) => lv[a.level] - lv[b.level] || a.rule.localeCompare(b.rule) || a.number.localeCompare(b.number));
  diffs.sort((a, b) => lv[a.level] - lv[b.level] || a.group.localeCompare(b.group) || a.code.localeCompare(b.code));
  const all = [...findings, ...diffs, ...issues.filter((i) => i.level !== 'info' || i.code === 'AMBIGUOUS_REF')];
  const count = (l) => all.filter((x) => x.level === l).length;

  const docList = [...nodes.values()].filter((n) => n.type);
  const invariants = {
    every_doc_in_one_group: docList.every((n) => groups.filter((g) => g.docs.includes(n)).length === 1),
    edges_point_upstream: edges.every((e) => { const a = nodes.get(e.from); const b = nodes.get(e.to); return !a.type || (TYPES[a.type].flow === TYPES[b.type].flow && TYPES[a.type].step < TYPES[b.type].step); }),
    group_sizes_sum_to_docs: groups.reduce((s, g) => s + g.docs.length, 0) === docList.length,
  };

  return {
    schema: SCHEMA,
    loaded,
    summary: {
      documents: docList.length, edges: edges.filter((e) => nodes.get(e.from).type).length, external_refs: [...nodes.values()].filter((n) => n.visibility === 'external').length,
      groups: groups.length, complete_groups: groups.filter((g) => !findings.some((f) => f.group === g.id) && !diffs.some((d) => d.group === g.id)).length,
      errors: count('error'), warnings: count('warning'), infos: count('info'),
    },
    rules: ran,
    groups: groups.map((g) => ({ id: g.id, flow: g.flow, docs: g.docs.map((d) => d.key), chain: chainText(g.docs), clean: !findings.some((f) => f.group === g.id) && !diffs.some((d) => d.group === g.id) })),
    findings, diffs, issues,
    nodes: [...nodes.values()].map(publicNode),
    edges,
    invariants,
  };
}

function chainText(docs) {
  const byStep = new Map();
  for (const d of docs) { const s = TYPES[d.type].step; if (!byStep.has(s)) byStep.set(s, []); byStep.get(s).push(d.number); }
  return [...byStep.keys()].sort().map((s) => byStep.get(s).join(' + ')).join(' → ');
}

export function publicNode(n) {
  return { key: n.key, type: n.type, label: n.type ? TYPES[n.type].label : 'Không có trong file', number: n.number, date: n.date, tax: n.tax, party: n.party, net: n.net === null ? null : str(n.net), total: n.total === null ? null : str(n.total), group: n.group ?? null, visibility: n.visibility };
}

/**
 * Trace one document both ways (like open-silk core.trace.lookup): BFS over edges, depth ≤ maxDepth, ≤ maxNodes.
 * `query` is a document number (any type) or a key "type:number".
 */
export function traceOne(result, query, { maxDepth = 5, maxNodes = 100 } = {}) {
  const depth = Math.min(Math.max(1, Number(maxDepth) || 5), 10);
  const cap = Math.min(Math.max(1, Number(maxNodes) || 100), 500);
  const q = String(query ?? '').trim();
  const starts = result.nodes.filter((n) => n.key === q || n.number === normNo(q));
  if (!starts.length) throw err('NOT_FOUND', `Không có chứng từ số ${q} trong các file đã nạp`);
  const adj = new Map();
  for (const e of result.edges) { (adj.get(e.from) || adj.set(e.from, []).get(e.from)).push(e); (adj.get(e.to) || adj.set(e.to, []).get(e.to)).push(e); }
  const dist = new Map(starts.map((s) => [s.key, 0]));
  const queue = starts.map((s) => s.key);
  let truncated = false;
  const usedEdges = new Set();
  while (queue.length) {
    const k = queue.shift();
    const dk = dist.get(k);
    if (dk >= depth) { if ((adj.get(k) || []).some((e) => !dist.has(e.from === k ? e.to : e.from))) truncated = true; continue; }
    for (const e of adj.get(k) || []) {
      const o = e.from === k ? e.to : e.from;
      if (!dist.has(o)) { if (dist.size >= cap) { truncated = true; continue; } dist.set(o, dk + 1); queue.push(o); }
      usedEdges.add(e);
    }
  }
  const byKey = new Map(result.nodes.map((n) => [n.key, n]));
  return {
    query: q, roots: starts.map((s) => s.key), maxDepth: depth, maxNodes: cap, truncated,
    nodes: [...dist.entries()].map(([k, d]) => ({ ...byKey.get(k), distance: d })).sort((a, b) => a.distance - b.distance || a.key.localeCompare(b.key)),
    edges: [...usedEdges],
  };
}
