// A scan written down inside the step it made (`dec_scan_reopen`): the photos and every setting, as one text, so the scan can be opened again. Typed arrays are kept as base64. Pure.

const KINDS = { Float32Array, Float64Array, Int32Array, Uint32Array, Int16Array, Uint16Array, Int8Array, Uint8Array, Uint8ClampedArray };
type Typed = InstanceType<(typeof KINDS)[keyof typeof KINDS]>;

const base64 = (bytes: Uint8Array): string => {
  let out = "";
  for (let i = 0; i < bytes.length; i += 0x8000) out += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(out);
};
export const bytesOfBase64 = (text: string): Uint8Array => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
/** The bytes of a `data:` address. */
export const bytesOfDataUrl = (url: string): Uint8Array => bytesOfBase64(url.slice(url.indexOf(",") + 1));

/** A name for a scan, so that "Your scans" knows the same one again. */
export const newScanId = (): string => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

export function packScan(work: object): string {
  return JSON.stringify(work, (_, v: unknown) => {
    if (!ArrayBuffer.isView(v)) return v;
    const a = v as Typed;
    return { typed: a.constructor.name, data: base64(new Uint8Array(a.buffer, a.byteOffset, a.byteLength)) };
  });
}

/** Which scan wrote the text: each but Impression, the first, says so at its head. */
export const scanMethod = (text: string): "views" | "three" => (text.startsWith('{"v":1,"method":"views"') ? "views" : "three");

/** What `packScan` wrote; null: the text cannot be read. */
export function unpackScan<T>(text: string): T | null {
  try {
    return JSON.parse(text, (_, v: unknown) => {
      const o = v as { typed?: string; data?: string } | null;
      if (!o || typeof o !== "object" || typeof o.typed !== "string" || typeof o.data !== "string" || !(o.typed in KINDS)) return v;
      const bytes = bytesOfBase64(o.data), Kind = KINDS[o.typed as keyof typeof KINDS];
      return new Kind(bytes.buffer as ArrayBuffer, 0, bytes.byteLength / Kind.BYTES_PER_ELEMENT);
    }) as T;
  } catch { return null; }
}
