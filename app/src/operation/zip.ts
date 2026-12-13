// A ZIP file written by hand (`dec_backup`, `in_2729`): the files stored as they are, no compression (a project is text that is small, and a zip that every system opens matters more than its size). Pure: bytes in, bytes out.
const TABLE = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = (b: Uint8Array): number => { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = TABLE[(c ^ b[i]!) & 0xff]! ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
export interface ZipFile { name: string; bytes: Uint8Array }
/** The files as a zip (names in UTF-8; `at`: the time stamped on each file). */
export function zipOf(files: readonly ZipFile[], at: Date = new Date()): Uint8Array {
  const enc = new TextEncoder();
  const time = (at.getHours() << 11) | (at.getMinutes() << 5) | (at.getSeconds() >> 1), date = ((Math.max(1980, at.getFullYear()) - 1980) << 9) | ((at.getMonth() + 1) << 5) | at.getDate();
  const parts: Uint8Array[] = [], central: Uint8Array[] = [];
  let offset = 0;
  const put = (size: number, fill: (v: DataView) => void): Uint8Array => { const a = new Uint8Array(size), v = new DataView(a.buffer); fill(v); return a; };
  for (const f of files) {
    const name = enc.encode(f.name), crc = crc32(f.bytes);
    const local = put(30, (v) => { v.setUint32(0, 0x04034b50, true); v.setUint16(4, 20, true); v.setUint16(6, 0x0800, true); v.setUint16(8, 0, true); v.setUint16(10, time, true); v.setUint16(12, date, true); v.setUint32(14, crc, true); v.setUint32(18, f.bytes.length, true); v.setUint32(22, f.bytes.length, true); v.setUint16(26, name.length, true); v.setUint16(28, 0, true); });
    central.push(put(46, (v) => { v.setUint32(0, 0x02014b50, true); v.setUint16(4, 20, true); v.setUint16(6, 20, true); v.setUint16(8, 0x0800, true); v.setUint16(10, 0, true); v.setUint16(12, time, true); v.setUint16(14, date, true); v.setUint32(16, crc, true); v.setUint32(20, f.bytes.length, true); v.setUint32(24, f.bytes.length, true); v.setUint16(28, name.length, true); v.setUint32(42, offset, true); }), name);
    parts.push(local, name, f.bytes);
    offset += 30 + name.length + f.bytes.length;
  }
  const size = central.reduce((n, c) => n + c.length, 0);
  const end = put(22, (v) => { v.setUint32(0, 0x06054b50, true); v.setUint16(8, files.length, true); v.setUint16(10, files.length, true); v.setUint32(12, size, true); v.setUint32(16, offset, true); });
  const all = [...parts, ...central, end], out = new Uint8Array(all.reduce((n, p) => n + p.length, 0));
  let at2 = 0;
  for (const p of all) { out.set(p, at2); at2 += p.length; }
  return out;
}
