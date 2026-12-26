// Sculpted material goes with a face that is pushed or pulled after it was made (`dec_sculpt`): the stored surfaces are bent the way the face went. Points on the face and beyond it move as far as the face does; further
// inside the body the movement fades to nothing, so nothing tears. Pure numbers.

/** A flat face moved `by` along its normal, or a round wall given a new radius (`out`: a post, not a hole). */
export type ClayMove =
  | { flat: { n: number[]; d: number; by: number } }
  | { round: { axis: number; center: number[]; radius: number; to: number; lo: number; hi: number; out: boolean } };

export interface ClayBox { min: number[]; max: number[] }

/** 0 further than `band` inside the face, 1 on it and beyond. */
const share = (beyond: number, band: number): number => { const t = Math.max(0, Math.min(1, 1 + beyond / band)); return t * t * (3 - 2 * t); };

function movePoint(p: number[], move: ClayMove): void {
  if ("flat" in move) {
    const { n, d, by } = move.flat, w = share(n[0]! * p[0]! + n[1]! * p[1]! + n[2]! * p[2]! - d, Math.max(5, 2 * Math.abs(by)));
    for (let k = 0; k < 3; k++) p[k]! += n[k]! * by * w;
    return;
  }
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
  } else if (move.round.out) {
    const { axis, center, radius, to } = move.round;
    for (const k of [(axis + 1) % 3, (axis + 2) % 3]) {
      if (Math.abs(center[k]! + radius - max[k]!) < 0.1) max[k]! += to - radius;
      if (Math.abs(center[k]! - radius - min[k]!) < 0.1) min[k]! -= to - radius;
    }
  }
  return { min, max };
}
