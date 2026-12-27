// The picture of the finished model, saved in the project file (`picture`, `dec_saved_picture`) and drawn the moment the file is opened, while the model itself is being made again. It is only a picture: nothing is
// picked or measured on it, and it is dropped when the kernel has answered.
import { zip } from "../shared/zip.ts";
import type { Vec3 } from "./loading.ts";

export interface Picture { /** xyz of the triangles' corners */ vertices: Float32Array; triangles: Uint32Array; /** the edges, two ends each */ lines: Float32Array }
interface Answer { stale?: boolean; bbox: { min: readonly number[]; max: readonly number[] } | null; bodies?: readonly { id: string }[] | null; mesh: { vertices: Float32Array; triangles: Uint32Array } | null; faces: readonly { start: number; count: number; body?: number; ranges?: unknown }[] | null; edges: readonly { body?: number; pts: Float32Array }[] | null }

const STEPS = 65535; // (a corner is kept to this many parts of the model's box: under a hundredth of a millimetre on a model half a metre across)
export interface PackAsk { id: number; arrays: ArrayBufferView[] }
export type PackAnswer = { id: number; packed: string[] } | { id: number; error: string };
export const to64 = (a: ArrayBufferView): string => {
  const bytes = zip().deflate(new Uint8Array(a.buffer, a.byteOffset, a.byteLength), 4);
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
};
const from64 = (s: string): ArrayBuffer => zip().inflate(Uint8Array.from(atob(s), (c) => c.charCodeAt(0))).slice().buffer;

const made = new WeakMap<Answer, { hidden: string; value: object | null; waiting?: boolean }>(); // (asked at every save: worked out once for each answer)
let packer: ((arrays: ArrayBufferView[]) => Promise<string[]>) | null = null;
let packed: () => void = () => {};
/** The thread that packs the picture, when there is one (`null`: it is packed here). */
export const setPacker = (p: typeof packer): void => { packer = p; };
/** Told when a picture a save went without has been packed, or cannot be there: the save is made again. */
export const onPacked = (f: () => void): void => { packed = f; };
/** What is written in the file: the shown bodies' triangles and edges. Null when the kernel has not answered for the model as it stands, or nothing is shown. `hidden`: the names of the hidden bodies. */
export function pictureOf(kernel: Answer | null | undefined, hidden: ReadonlySet<string>, now = false): object | null {
  if (!kernel?.mesh || !kernel.bbox || !kernel.faces || kernel.stale) return null;
  const key = [...hidden].sort().join(" ");
  const had = made.get(kernel);
  if (had?.hidden === key && !(had.waiting && now)) return had.value; // (`now`: a file the person saves has its picture in it, waited for here)
  const shown = (body: number | undefined): boolean => !hidden.size || !hidden.has(kernel.bodies?.[body ?? 0]?.id ?? "");
  const { min, max } = kernel.bbox;
  const size = [0, 1, 2].map((k) => max[k]! - min[k]! || 1);
  const at = new Map<number, number>(), vertices: number[] = [], triangles: number[] = [], lines: number[] = [];
  const put = (src: ArrayLike<number>, i: number, out: number[]) => { for (let k = 0; k < 3; k++) out.push(Math.round(Math.min(1, Math.max(0, (src[i + k]! - min[k]!) / size[k]!)) * STEPS)); };
  for (const f of kernel.faces) {
    if (!shown(f.body)) continue;
    for (const g of (f.ranges as { start: number; count: number }[] | undefined) ?? [f]) for (let i = g.start; i < g.start + g.count; i++) {
      const v = kernel.mesh.triangles[i]!;
      let n = at.get(v);
      if (n === undefined) { n = vertices.length / 3; at.set(v, n); put(kernel.mesh.vertices, v * 3, vertices); }
      triangles.push(n);
    }
  }
  for (const e of kernel.edges ?? []) if (shown(e.body)) for (let i = 0; i + 2 < e.pts.length; i += 3) put(e.pts, i, lines);
  const whole = (v: string, t: string, l: string): object => ({ min: [...min], max: [...max], v, t, l });
  const arrays = (): [Uint16Array, Uint32Array, Uint16Array] => [Uint16Array.from(vertices), Uint32Array.from(triangles), Uint16Array.from(lines)];
  if (triangles.length && packer && !now) {
    const entry: { hidden: string; value: object | null; waiting?: boolean } = { hidden: key, value: null, waiting: true };
    made.set(kernel, entry);
    void packer(arrays()).then(
      ([v, t, l]) => { if (made.get(kernel) === entry) { made.set(kernel, { hidden: key, value: whole(v!, t!, l!) }); packed(); } },
      () => { if (made.get(kernel) === entry) { made.delete(kernel); packed(); } });
    return null;
  }
  let value: object | null = null;
  if (triangles.length) { const [v, t, l] = arrays(); value = whole(to64(v), to64(t), to64(l)); }
  made.set(kernel, { hidden: key, value });
  return value;
}

/** The picture a project file was saved with, or null (a file saved before there was one, or one that does not read). */
export function savedPicture(text: string): Picture | null {
  try {
    const p = (JSON.parse(text) as { picture?: { min: Vec3; max: Vec3; v: string; t: string; l: string } }).picture;
    if (!p) return null;
    const size = [0, 1, 2].map((k) => p.max[k]! - p.min[k]! || 1);
    const places = (s: string): Float32Array => { const q = new Uint16Array(from64(s)); return Float32Array.from(q, (x, i) => p.min[i % 3]! + (x / STEPS) * size[i % 3]!); };
    const vertices = places(p.v), triangles = new Uint32Array(from64(p.t));
    if (!triangles.length || triangles.some((i) => i >= vertices.length / 3)) return null;
    return { vertices, triangles, lines: places(p.l) };
  } catch { return null; }
}
