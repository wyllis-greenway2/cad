// The face of the object the front picture saw, placed in depth by the side picture's outline: across each height the front-most point of
// the face lies where that outline begins. The depth reading says how the rest of the height lies behind it, and the Impression the fine part.
import { blur } from "../../app/src/scan3d/compiler/relief.ts";
import type { Heights } from "../../app/src/scanviews/compiler/cut.ts";

/** How far back (mm, y) the face stands at each point of the Impression's grid. `near` is the depth reading over the box, `wide` by `tall`
 *  (more is nearer); `first` says for a height (0 the top to 1) where the side outline begins; `fine` is how far the detail stands, mm. */
export function faceOf({ nx, ny, height, inside }: Heights, near: Float32Array, wide: number, tall: number, first: (down: number) => number, fine: number): Float32Array {
  const w = nx + 1, h = ny + 1, read = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) read[y * w + x] = near[Math.round((y / ny) * (tall - 1)) * wide + Math.round((x / nx) * (wide - 1))]!;
  // each row's nearest reading (its very edge left out) against where the outline says that row begins
  const top = new Float32Array(h).fill(NaN), at = Float32Array.from({ length: h }, (_, y) => first(y / ny));
  for (let y = 0; y < h; y++) {
    const row: number[] = [];
    for (let x = 3; x < w - 3; x++) if (inside[y * w + x] && inside[y * w + x - 3] && inside[y * w + x + 3]) row.push(read[y * w + x]!);
    if (row.length > 3) top[y] = row.sort((a, b) => a - b)[Math.floor(0.97 * (row.length - 1))]!;
  }
  const rows = Array.from({ length: h }, (_, y) => y).filter((y) => !Number.isNaN(top[y]!));
  if (rows.length < 4) return new Float32Array(w * h);
  // one curve from the reading to distance for the whole picture, never turning back (the reading is not in proportion to distance)
  const sorted = [...rows].sort((a, b) => top[a]! - top[b]!), runs: { y: number; n: number }[] = [];
  for (const row of sorted) {
    runs.push({ y: at[row]!, n: 1 });
    while (runs.length > 1 && runs.at(-2)!.y < runs.at(-1)!.y) {
      const b = runs.pop()!, a = runs.at(-1)!;
      a.y = (a.y * a.n + b.y * b.n) / (a.n + b.n); a.n += b.n;
    }
  }
  const steps = Float32Array.from(runs.flatMap((r) => Array<number>(r.n).fill(r.y))), smooth = blur(steps, 1, steps.length, Math.max(1, Math.round(steps.length / 30)));
  const xs = sorted.map((y) => top[y]!);
  const curve = (v: number): number => {
    let lo = 0, hi = xs.length - 1;
    if (v <= xs[0]!) return smooth[0]!;
    if (v >= xs[hi]!) return smooth[hi]!;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (xs[m]! <= v) lo = m; else hi = m; }
    return smooth[lo]! + ((v - xs[lo]!) / (xs[hi]! - xs[lo]! || 1)) * (smooth[hi]! - smooth[lo]!);
  };
  // what the curve leaves over goes on as a slow correction down the height
  const left = new Float32Array(h);
  for (let y = 0; y < h; y++) {
    const about = rows.filter((r) => Math.abs(r - y) <= 6).map((r) => at[r]! - curve(top[r]!)).sort((a, b) => a - b);
    left[y] = about.length ? about[about.length >> 1]! : y ? left[y - 1]! : 0;
  }
  const slow = blur(blur(left, 1, h, Math.round(h / 50)), 1, h, Math.round(h / 50));
  const r = Math.max(2, Math.round(h / 40)), weight = blur(Float32Array.from(inside), w, h, r), sum = blur(height.map((v, i) => (inside[i] ? v : 0)), w, h, r);
  return Float32Array.from(read, (v, i) => curve(v) + slow[Math.floor(i / w)]! - (inside[i] ? fine * (height[i]! - sum[i]! / Math.max(1e-6, weight[i]!)) : 0));
}
