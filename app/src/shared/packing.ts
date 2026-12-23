// A plain value written as bytes and read back the same (`kept open`, `interaction/kept.ts`): JSON for the shape of it, the typed arrays beside it in binary, the whole zipped with its SHA-256 in front, so that
// damage is found before anything is read. Knows nothing of where the bytes are kept: the browser's store today, a server's or a file later. What cannot be written faithfully (a function, a class, a circle of
// references) is refused, never written part way.
import { zip } from "./zip.ts";

const ARRAYS = { Float32Array, Float64Array, Int8Array, Uint8Array, Int16Array, Uint16Array, Int32Array, Uint32Array } as const;
const TAG = "\u0000"; // (a key no scene has)
const VERSION = 1;

const hex = async (bytes: Uint8Array): Promise<Uint8Array> => new Uint8Array(await crypto.subtle.digest("SHA-256", bytes as unknown as ArrayBuffer));

export async function pack(value: unknown): Promise<Uint8Array> {
  const blocks: Uint8Array[] = [];
  let at = 0;
  const open = new Set<object>();
  const write = (v: unknown): unknown => {
    if (v === null || typeof v === "string" || typeof v === "boolean") return v;
    if (v === undefined) return { [TAG]: "u" };
    if (typeof v === "number") return Number.isFinite(v) && !Object.is(v, -0) ? v : { [TAG]: "n", v: Object.is(v, -0) ? "-0" : String(v) };
    if (typeof v !== "object") throw new Error(`cannot be kept: a ${typeof v}`); // i18n:ok only the console and the job log see it
    if (ArrayBuffer.isView(v)) {
      const name = v.constructor.name as keyof typeof ARRAYS;
      if (!(name in ARRAYS)) throw new Error(`cannot be kept: a ${name}`); // i18n:ok only the console and the job log see it
      const bytes = new Uint8Array(v.buffer, v.byteOffset, v.byteLength);
      const out = { [TAG]: name, at, n: bytes.length };
      blocks.push(bytes);
      at += bytes.length;
      return out;
    }
    if (open.has(v)) throw new Error("cannot be kept: a circle of references"); // i18n:ok only the console and the job log see it
    open.add(v);
    let out: unknown;
    if (Array.isArray(v)) out = Array.from(v, write);
    else if (v instanceof Map) out = { [TAG]: "m", v: [...v].map(([k, x]) => [write(k), write(x)]) };
    else if (v instanceof Set) out = { [TAG]: "s", v: [...v].map(write) };
    else {
      const proto = Object.getPrototypeOf(v);
      if (proto !== Object.prototype && proto !== null) throw new Error(`cannot be kept: a ${(v as object).constructor?.name ?? "class"}`); // i18n:ok only the console sees it
      if (TAG in v) throw new Error("cannot be kept: a reserved key"); // i18n:ok only the console and the job log see it
      out = Object.fromEntries(Object.entries(v).map(([k, x]) => [k, write(x)]));
    }
    open.delete(v);
    return out;
  };
  const json = new TextEncoder().encode(JSON.stringify(write(value)));
  const raw = new Uint8Array(8 + json.length + at);
  new DataView(raw.buffer).setUint32(0, VERSION, true);
  new DataView(raw.buffer).setUint32(4, json.length, true);
  raw.set(json, 8);
  let to = 8 + json.length;
  for (const b of blocks) { raw.set(b, to); to += b.length; }
  const zipped = zip().deflate(raw, 4);
  const out = new Uint8Array(32 + zipped.length);
  out.set(await hex(zipped), 0);
  out.set(zipped, 32);
  return out;
}

/** The value back, or an error: damaged bytes, another version. */
export async function unpack(bytes: Uint8Array): Promise<unknown> {
  const zipped = bytes.subarray(32);
  const sum = await hex(zipped);
  if (bytes.length < 33 || !sum.every((b, i) => b === bytes[i])) throw new Error("damaged");
  const raw = zip().inflate(zipped);
  const view = new DataView(raw.buffer, raw.byteOffset, raw.byteLength);
  if (view.getUint32(0, true) !== VERSION) throw new Error("another version"); // i18n:ok only the console and the job log see it
  const length = view.getUint32(4, true), start = 8 + length;
  const read = (v: unknown): unknown => {
    if (v === null || typeof v !== "object") return v;
    if (Array.isArray(v)) return v.map(read);
    const o = v as Record<string, unknown>;
    const tag = o[TAG] as string | undefined;
    if (tag === undefined) return Object.fromEntries(Object.entries(o).map(([k, x]) => [k, read(x)]));
    if (tag === "u") return undefined;
    if (tag === "n") return Number(o.v);
    if (tag === "m") return new Map((o.v as [unknown, unknown][]).map(([k, x]) => [read(k), read(x)]));
    if (tag === "s") return new Set((o.v as unknown[]).map(read));
    const Type = ARRAYS[tag as keyof typeof ARRAYS];
    const from = start + (o.at as number), n = o.n as number;
    if (!Type || from + n > raw.length) throw new Error("damaged");
    return new Type(raw.slice(from, from + n).buffer as ArrayBuffer);
  };
  return read(JSON.parse(new TextDecoder().decode(raw.subarray(8, start))));
}

/** Where two values first differ (a path), or null when they are the same: every number to its last digit, and the order of lists. A key that is missing and one that holds nothing are the same. */
export function firstDifference(a: unknown, b: unknown, path = ""): string | null {
  if (Object.is(a, b)) return null;
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) return path || "(the whole)"; // i18n:ok only the console and the job log see it
  if (a instanceof Map || a instanceof Set) return firstDifference([...a], b instanceof Map || b instanceof Set ? [...b] : b, path);
  const list = ArrayBuffer.isView(a) || Array.isArray(a);
  if (list !== (ArrayBuffer.isView(b) || Array.isArray(b))) return path || "(the whole)"; // i18n:ok only the console and the job log see it
  if (list) {
    const x = a as ArrayLike<unknown>, y = b as ArrayLike<unknown>;
    if (x.length !== y.length) return `${path}.length`;
    for (let i = 0; i < x.length; i++) { const d = firstDifference(x[i], y[i], `${path}[${i}]`); if (d) return d; }
    return null;
  }
  const x = a as Record<string, unknown>, y = b as Record<string, unknown>;
  for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) { const d = firstDifference(x[k], y[k], path ? `${path}.${k}` : k); if (d) return d; }
  return null;
}
