// Minimal ZIP reader for untrusted archives (e.g. a batch of e-invoice XML from a portal or supplier).
// Reads the central directory; never writes to disk, so entry paths cannot escape a folder.
// Guards: entry count, per-entry and total uncompressed size (checked against the real inflated
// size, not only the header), encryption, ZIP64 and unknown compression → an entry with `error`.
// Canonical copy: lib/unzip.mjs.
import { inflateRawSync, crc32 } from 'node:zlib';

export const UNZIP_LIMITS = { maxEntries: 10000, maxEntryBytes: 5 * 1024 * 1024, maxTotalBytes: 500 * 1024 * 1024 };

function findEnd(buf) {
  const stop = Math.max(0, buf.length - 22 - 0xffff);
  for (let p = buf.length - 22; p >= stop; p--) if (buf.readUInt32LE(p) === 0x06054b50) return p;
  return -1;
}

/**
 * buf: Buffer of a .zip → [{ name, data }] or [{ name, error }] per file entry (folders skipped).
 * Throws only when the buffer is not a readable ZIP at all.
 */
export function unzip(buf, limits = {}) {
  const L = { ...UNZIP_LIMITS, ...limits };
  if (buf.length < 22) throw new Error('Không phải file ZIP (quá ngắn)');
  const end = findEnd(buf);
  if (end < 0) throw new Error('Không phải file ZIP (không thấy mục lục cuối file)');
  const count = buf.readUInt16LE(end + 10);
  const cdOffset = buf.readUInt32LE(end + 16);
  if (count === 0xffff || cdOffset === 0xffffffff) throw new Error('ZIP64 chưa được hỗ trợ — giải nén bằng công cụ khác rồi chọn thư mục');
  if (count > L.maxEntries) throw new Error(`ZIP có ${count} mục, vượt giới hạn ${L.maxEntries}`);
  const out = [];
  let p = cdOffset;
  let total = 0;
  for (let i = 0; i < count; i++) {
    if (p + 46 > buf.length || buf.readUInt32LE(p) !== 0x02014b50) throw new Error('Mục lục ZIP hỏng');
    const flags = buf.readUInt16LE(p + 8);
    const method = buf.readUInt16LE(p + 10);
    const crc = buf.readUInt32LE(p + 16);
    const csize = buf.readUInt32LE(p + 20);
    const usize = buf.readUInt32LE(p + 24);
    const nlen = buf.readUInt16LE(p + 28);
    const xlen = buf.readUInt16LE(p + 30);
    const clen = buf.readUInt16LE(p + 32);
    const lho = buf.readUInt32LE(p + 42);
    const name = buf.toString(flags & 0x0800 ? 'utf8' : 'latin1', p + 46, p + 46 + nlen);
    p += 46 + nlen + xlen + clen;
    if (name.endsWith('/')) continue;
    if (flags & 0x0001) { out.push({ name, error: 'Mục được mã hóa (có mật khẩu) — không đọc' }); continue; }
    if (csize === 0xffffffff || usize === 0xffffffff || lho === 0xffffffff) { out.push({ name, error: 'Mục ZIP64 chưa được hỗ trợ' }); continue; }
    if (usize > L.maxEntryBytes) { out.push({ name, error: `Mục lớn ${usize} byte, vượt giới hạn ${L.maxEntryBytes}` }); continue; }
    if (lho + 30 > buf.length || buf.readUInt32LE(lho) !== 0x04034b50) { out.push({ name, error: 'Đầu mục ZIP hỏng' }); continue; }
    const start = lho + 30 + buf.readUInt16LE(lho + 26) + buf.readUInt16LE(lho + 28);
    const raw = buf.subarray(start, start + csize);
    let data;
    try {
      if (method === 0) data = Buffer.from(raw);
      else if (method === 8) data = inflateRawSync(raw, { maxOutputLength: L.maxEntryBytes + 1 });
      else { out.push({ name, error: `Kiểu nén ${method} chưa được hỗ trợ` }); continue; }
    } catch (e) {
      out.push({ name, error: /maxOutputLength|buffer/i.test(e.message) ? `Mục giải nén vượt giới hạn ${L.maxEntryBytes} byte` : `Không giải nén được: ${e.message}` });
      continue;
    }
    if (data.length > L.maxEntryBytes) { out.push({ name, error: `Mục giải nén vượt giới hạn ${L.maxEntryBytes} byte` }); continue; }
    if (crc32(data) !== crc) { out.push({ name, error: 'Sai CRC — file trong ZIP bị hỏng' }); continue; }
    total += data.length;
    if (total > L.maxTotalBytes) throw new Error(`Tổng dung lượng giải nén vượt ${L.maxTotalBytes} byte — chia nhỏ lô`);
    out.push({ name, data });
  }
  return out;
}
