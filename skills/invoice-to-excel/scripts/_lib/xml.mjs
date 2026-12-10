// Minimal, safe XML reader for e-invoice files. Input is untrusted:
// - DOCTYPE / ENTITY declarations are refused (no entity expansion, no external fetch);
// - only the five predefined entities and numeric character references are decoded;
// - size is capped by the caller.
// Namespace prefixes are kept in `qname` and stripped in `name` so lookups work with or without them.
// Canonical copy: lib/xml.mjs.

const PREDEF = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

function decode(s) {
  return s.replace(/&(#x[0-9a-fA-F]+|#\d+|[a-zA-Z]+);/g, (m, e) => {
    if (e[0] === '#') {
      const cp = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(cp) && cp <= 0x10ffff ? String.fromCodePoint(cp) : m;
    }
    if (e in PREDEF) return PREDEF[e];
    throw new Error(`Thực thể XML không được hỗ trợ: ${m}`);
  });
}

export function parseXml(text) {
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  if (/<!DOCTYPE|<!ENTITY/i.test(text)) throw new Error('File XML có khai báo DOCTYPE/ENTITY — từ chối vì lý do an toàn');
  const root = { name: '#document', qname: '#document', attrs: {}, children: [], text: '' };
  const stack = [root];
  let i = 0;
  const n = text.length;
  while (i < n) {
    const lt = text.indexOf('<', i);
    const chunk = lt === -1 ? text.slice(i) : text.slice(i, lt);
    if (chunk.trim()) stack[stack.length - 1].text += decode(chunk);
    if (lt === -1) break;
    if (text.startsWith('<!--', lt)) {
      const end = text.indexOf('-->', lt + 4);
      if (end === -1) throw new Error('Chú thích XML không đóng');
      i = end + 3;
    } else if (text.startsWith('<![CDATA[', lt)) {
      const end = text.indexOf(']]>', lt + 9);
      if (end === -1) throw new Error('CDATA không đóng');
      stack[stack.length - 1].text += text.slice(lt + 9, end);
      i = end + 3;
    } else if (text.startsWith('<?', lt)) {
      const end = text.indexOf('?>', lt + 2);
      if (end === -1) throw new Error('Chỉ thị XML không đóng');
      i = end + 2;
    } else if (text[lt + 1] === '/') {
      const end = text.indexOf('>', lt);
      if (end === -1) throw new Error('Thẻ đóng không hợp lệ');
      const qname = text.slice(lt + 2, end).trim();
      const top = stack.pop();
      if (!top || top.qname !== qname) throw new Error(`Thẻ đóng </${qname}> không khớp <${top?.qname}>`);
      i = end + 1;
    } else {
      // find end of tag honouring quoted attribute values
      let j = lt + 1;
      let q = null;
      while (j < n) {
        const c = text[j];
        if (q) { if (c === q) q = null; } else if (c === '"' || c === "'") q = c; else if (c === '>') break;
        j++;
      }
      if (j >= n) throw new Error('Thẻ mở không đóng');
      let inner = text.slice(lt + 1, j);
      const selfClose = inner.endsWith('/');
      if (selfClose) inner = inner.slice(0, -1);
      const m = inner.match(/^([^\s/>]+)/);
      if (!m) throw new Error('Tên thẻ không hợp lệ');
      const qname = m[1];
      const attrs = {};
      const re = /([^\s=]+)\s*=\s*("([^"]*)"|'([^']*)')/g;
      let a;
      const rest = inner.slice(qname.length);
      while ((a = re.exec(rest))) attrs[a[1].replace(/^.*:/, '')] = decode(a[3] ?? a[4] ?? '');
      const node = { name: qname.replace(/^.*:/, ''), qname, attrs, children: [], text: '' };
      stack[stack.length - 1].children.push(node);
      if (!selfClose) stack.push(node);
      i = j + 1;
    }
  }
  if (stack.length !== 1) throw new Error(`XML thiếu thẻ đóng cho <${stack[stack.length - 1].qname}>`);
  return root;
}

export const child = (node, name) => node?.children.find((c) => c.name === name) ?? null;
export const children = (node, name) => node?.children.filter((c) => c.name === name) ?? [];
export function at(node, path) {
  let cur = node;
  for (const p of path.split('/')) { cur = child(cur, p); if (!cur) return null; }
  return cur;
}
export const textAt = (node, path) => {
  const t = at(node, path)?.text;
  return t === undefined || t === null ? null : t.trim() === '' ? null : t.trim();
};
export function findAll(node, name, out = []) {
  for (const c of node?.children ?? []) {
    if (c.name === name) out.push(c);
    else findAll(c, name, out);
  }
  return out;
}
