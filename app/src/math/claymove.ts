// What a push or a pull made after a sculpting does to it (`dec_sculpt`). A flat face cuts it unless the person chooses to stretch it: the clay stays where it is and what is beyond the body goes. A round wall given a new
// radius stretches it unless the person chooses to cut. Stretched, the stored surfaces are bent the way the face went: points on the face and beyond it move as far as the face does; further inside the body the movement
// fades to nothing, so nothing tears. Pure numbers.
import { unchanged, type Sheet } from "./claysheath.ts";

/** A flat face moved `by` along its normal, or a round wall given a new radius (`out`: a post, not a hole). */
export type ClayMove =
  | { cut?: boolean; flat: { n: number[]; d: number; by: number } }
  | { cut?: boolean; round: { axis: number; center: number[]; radius: number; to: number; lo: number; hi: number; out: boolean } }
  | { cut: true; prism: Prism };
/** A figure taken straight through (a slash): its corners on the plane `o`, `x`, `y`, and how far it goes each way along the plane's normal. */
export interface Prism { o: number[]; x: number[]; y: number[]; ring: number[][]; half: number }

/**
 * Whether the clay goes along with a move. A move that stretches always takes it. One that cuts leaves it, but for a flat face that carries the sculpting and is pulled out: left behind it would be buried, and its
 * hollows would be sealed holes in the body.
 */
export function rides(before: Sheet, after: Sheet, move: ClayMove): boolean {
  if ("prism" in move) return false; // (taken out of the clay where it stands, `clay.ts`)
  if (!move.cut) return true;
  if (!("flat" in move) || move.flat.by <= 0) return false;
  const { n, d } = move.flat, V = after.vertices, T = after.triangles;
  // (where the brushes changed the surface: is it on this face, facing its way?)
  const same = unchanged(before, after, 0.02);
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  let count = 0, off = 0;
  for (let i = 0; i < same.length; i++) {
    if (same[i]) continue;
    for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k]!, V[3 * i + k]!); hi[k] = Math.max(hi[k]!, V[3 * i + k]!); }
    off += n[0]! * V[3 * i]! + n[1]! * V[3 * i + 1]! + n[2]! * V[3 * i + 2]! - d;
    count++;
  }
  if (!count) return false;
  const facing = [0, 0, 0];
  for (let t = 0; t < T.length; t += 3) {
    const a = T[t]!, b = T[t + 1]!, c = T[t + 2]!;
    if (same[a] && same[b] && same[c]) continue;
    const x = [0, 1, 2].map((k) => V[3 * b + k]! - V[3 * a + k]!), y = [0, 1, 2].map((k) => V[3 * c + k]! - V[3 * a + k]!);
    facing[0]! += x[1]! * y[2]! - x[2]! * y[1]!; facing[1]! += x[2]! * y[0]! - x[0]! * y[2]!; facing[2]! += x[0]! * y[1]! - x[1]! * y[0]!;
  }
  const along = (facing[0]! * n[0]! + facing[1]! * n[1]! + facing[2]! * n[2]!) / (Math.hypot(...facing) || 1);
  return along > 0.7 && Math.abs(off / count) < 1 + 0.25 * Math.max(...[0, 1, 2].map((k) => hi[k]! - lo[k]!));
}

export interface ClayBox { min: number[]; max: number[] }

/** 0 further than `band` inside the face, 1 on it and beyond. */
const share = (beyond: number, band: number): number => { const t = Math.max(0, Math.min(1, 1 + beyond / band)); return t * t * (3 - 2 * t); };

function movePoint(p: number[], move: ClayMove): void {
  if ("flat" in move) {
    const { n, d, by } = move.flat, w = share(n[0]! * p[0]! + n[1]! * p[1]! + n[2]! * p[2]! - d, Math.max(5, 2 * Math.abs(by)));
    for (let k = 0; k < 3; k++) p[k]! += n[k]! * by * w;
    return;
  }
  if (!("round" in move)) return;
  const { axis, center, radius, to, lo, hi, out } = move.round;
  const margin = radius / 2 + Math.abs(to - radius);
  if (p[axis]! < lo - margin || p[axis]! > hi + margin) return;
  const i = (axis + 1) % 3, j = (axis + 2) % 3, x = p[i]! - center[i]!, y = p[j]! - center[j]!, r = Math.hypot(x, y);
  if (r < 1e-9) return;
  const by = to - radius;
  // (a post shrunk to under a third: the fade would fold over itself, so everything is drawn in by the same share)
  const made = out && to < radius / 3 ? (r * to) / radius : Math.max(0, r + by * share(out ? r - radius : radius - r, Math.min(radius, Math.max(radius / 2, 2 * Math.abs(by)))));
  p[i] = center[i]! + (x * made) / r;
  p[j] = center[j]! + (y * made) / r;
}

/** The corners of a stored surface after the moves, in order. */
export function moveClay(vertices: ArrayLike<number>, moves: readonly ClayMove[]): Float32Array {
  const out = new Float32Array(vertices.length);
  for (let v = 0; v < vertices.length; v += 3) {
    const p = [vertices[v]!, vertices[v + 1]!, vertices[v + 2]!];
    for (const m of moves) movePoint(p, m);
    out.set(p, v);
  }
  return out;
}

/** The box the body had when it was sculpted, its sides moved with the faces that stood on them: what is left beyond it was cut off, not moved. */
export function moveBox(box: ClayBox, move: ClayMove): ClayBox {
  const min = [...box.min], max = [...box.max];
  if ("flat" in move) {
    const { n, d, by } = move.flat;
    for (let k = 0; k < 3; k++) {
      if (n[k]! > 0.999 && Math.abs(d - max[k]!) < 0.05) max[k]! += by;
      if (n[k]! < -0.999 && Math.abs(-d - min[k]!) < 0.05) min[k]! -= by;
    }
  } else if ("round" in move && move.round.out) {
    const { axis, center, radius, to } = move.round;
    for (const k of [(axis + 1) % 3, (axis + 2) % 3]) {
      if (Math.abs(center[k]! + radius - max[k]!) < 0.1) max[k]! += to - radius;
      if (Math.abs(center[k]! - radius - min[k]!) < 0.1) min[k]! -= to - radius;
    }
  }
  return { min, max };
}
