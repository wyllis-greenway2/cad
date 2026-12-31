// The second step of Cross Impression: the block cut from the outlines, and laid on each face of it that a picture saw, that picture's own
// Impression surface. What is seen takes the Impression's shape in all but its broadest part, which stays the block's.
import type { Heights } from "./cut.ts";

/** How one picture looks at the block: a point's place across and down the picture (0 to 1) with how far it is from the viewer (mm), the
 *  axis the viewer looks back along, and how squarely a point must face it to take anything (0 to 1). */
export interface Look { relief: Heights; place(x: number, y: number, z: number): [number, number, number]; towards: [number, number, number]; from: number }

// how far a picture's say fades in as a surface turns to it; how wide the broad part is, as a share of the picture's height; how far apart in
// distance two places are still the same surface, and how far behind the nearest one a point still counts as seen (shares of the model's
// height); how much of a picture's edge is faded; the furthest a point is moved (of the depth asked for); how far a move is carried into what
// no picture says, in rounds of the mesh
const FADE = 0.3, BROAD = 0.08, SAME = 0.07, SEEN = 0.02, EDGE = 0.012, FURTHEST = 0.6, CARRY = 30;

/** Moves the points in place. `deep` is how far the Impression's surfaces stand, mm, and `height` the model's. Returns, for each point, how
 *  far it was left without a picture's say (0 to 1): the seams, to be smoothed. */
export function project(positions: Float32Array, triangles: Uint32Array, looks: Look[], deep: number, height: number): Float32Array {
  const count = positions.length / 3, normals = new Float32Array(positions.length);
  for (let t = 0; t < triangles.length; t += 3) {
    const [a, b, c] = [3 * triangles[t]!, 3 * triangles[t + 1]!, 3 * triangles[t + 2]!];
    const u = [0, 1, 2].map((k) => positions[b + k]! - positions[a + k]!), v = [0, 1, 2].map((k) => positions[c + k]! - positions[a + k]!);
    const n = [u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!];
    for (const p of [a, b, c]) for (let k = 0; k < 3; k++) normals[p + k] = normals[p + k]! + n[k]!;
  }
  // (the pictures in the order given: each takes what of a point the ones before it have left)
  const moved = new Float32Array(positions.length), taken = new Float32Array(count);
  for (const { relief, place, towards, from } of looks) {
    const w = relief.nx + 1, h = relief.ny + 1, at = new Float32Array(3 * count);
    for (let p = 0; p < count; p++) {
      const [u, v, far] = place(positions[3 * p]!, positions[3 * p + 1]!, positions[3 * p + 2]!);
      at[3 * p] = u * (w - 1); at[3 * p + 1] = v * (h - 1); at[3 * p + 2] = far;
    }
    const seen = nearest(at, triangles, w, h), has = new Uint8Array(w * h), apart = new Float32Array(w * h);
    // (how far the block stands from where the Impression would have it)
    for (let i = 0; i < w * h; i++) if (relief.inside[i] && seen[i]! < 1e8) { has[i] = 1; apart[i] = seen[i]! + deep * relief.height[i]!; }
    const sure = inward(has, w, h, Math.max(2, Math.round(h * EDGE)));
    let broad = apart;
    const reach = Math.max(2, Math.round(h * BROAD));
    for (let turn = 0; turn < 2; turn++) for (const across of [true, false]) broad = even(broad, has, seen, w, h, reach, SAME * height, across);
    for (let p = 0; p < count; p++) {
      if (taken[p]! >= 1) continue;
      const facing = (normals[3 * p]! * towards[0] + normals[3 * p + 1]! * towards[1] + normals[3 * p + 2]! * towards[2]) / (Math.hypot(normals[3 * p]!, normals[3 * p + 1]!, normals[3 * p + 2]!) || 1);
      if (facing <= from) continue;
      const x = Math.min(w - 1.001, Math.max(0, at[3 * p]!)), y = Math.min(h - 1.001, Math.max(0, at[3 * p + 1]!));
      const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
      let sum = 0, of = 0;
      for (const [i, part] of [[y0 * w + x0, (1 - fx) * (1 - fy)], [y0 * w + x0 + 1, fx * (1 - fy)], [(y0 + 1) * w + x0, (1 - fx) * fy], [(y0 + 1) * w + x0 + 1, fx * fy]] as const) {
        // (hidden behind something nearer: this picture says nothing of the point)
        if (!has[i] || at[3 * p + 2]! > seen[i]! + SEEN * height) continue;
        // (where the point goes: the Impression's surface, its broad part set on the block's)
        const by = broad[i]! - deep * relief.height[i]! - at[3 * p + 2]!;
        sum += part * sure[i]! * Math.max(-FURTHEST * deep, Math.min(FURTHEST * deep, by)); of += part;
      }
      if (of <= 0) continue;
      const t = Math.min(1, (facing - from) / FADE), weight = Math.min(1 - taken[p]!, t * t * (3 - 2 * t) * of), shift = sum / of;
      for (let k = 0; k < 3; k++) moved[3 * p + k] = moved[3 * p + k]! - towards[k]! * shift * weight;
      taken[p] = taken[p]! + weight;
    }
  }
  // where no picture, or only part of one, has the say, the move is carried on from round about, so no step is left where a picture ends
  const sum = new Float32Array(positions.length), of = new Float32Array(count);
  for (let turn = 0; turn < CARRY; turn++) {
    sum.fill(0); of.fill(0);
    for (let t = 0; t < triangles.length; t++) {
      const a = triangles[t]!, b = triangles[t % 3 === 2 ? t - 2 : t + 1]!;
      for (let k = 0; k < 3; k++) { sum[3 * a + k] = sum[3 * a + k]! + moved[3 * b + k]!; sum[3 * b + k] = sum[3 * b + k]! + moved[3 * a + k]!; }
      of[a] = of[a]! + 1; of[b] = of[b]! + 1;
    }
    for (let p = 0; p < count; p++) if (of[p] && taken[p]! < 1) for (let k = 0; k < 3; k++) moved[3 * p + k] = moved[3 * p + k]! + (1 - taken[p]!) * (sum[3 * p + k]! / of[p]! - moved[3 * p + k]!);
  }
  for (let p = 0; p < positions.length; p++) positions[p] = positions[p]! + moved[p]!;
  return taken.map((t) => 1 - t);
}

/** For each place of `has`, how far in from its edge it lies: 0 at the edge, 1 from `edge` places in. */
function inward(has: Uint8Array, w: number, h: number, edge: number): Float32Array {
  const out = new Float32Array(w * h);
  let core = has;
  for (let k = 0; k < edge; k++) {
    const next = core.slice();
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (core[i] && !(x > 0 && x < w - 1 && y > 0 && y < h - 1 && core[i - 1] && core[i + 1] && core[i - w] && core[i + w])) next[i] = 0;
    }
    for (let i = 0; i < w * h; i++) out[i] = out[i]! + next[i]! / edge;
    core = next;
  }
  return out;
}

/** The nearest the block comes to the viewer at each point of the picture's grid. */
function nearest(at: Float32Array, triangles: Uint32Array, w: number, h: number): Float32Array {
  const out = new Float32Array(w * h).fill(1e9);
  for (let t = 0; t < triangles.length; t += 3) {
    const a = 3 * triangles[t]!, b = 3 * triangles[t + 1]!, c = 3 * triangles[t + 2]!;
    const ax = at[a]!, ay = at[a + 1]!, bx = at[b]!, by = at[b + 1]!, cx = at[c]!, cy = at[c + 1]!;
    const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    if (!area) continue;
    for (let y = Math.max(0, Math.ceil(Math.min(ay, by, cy))); y <= Math.min(h - 1, Math.floor(Math.max(ay, by, cy))); y++)
      for (let x = Math.max(0, Math.ceil(Math.min(ax, bx, cx))); x <= Math.min(w - 1, Math.floor(Math.max(ax, bx, cx))); x++) {
        const s = ((bx - x) * (cy - y) - (by - y) * (cx - x)) / area, q = ((cx - x) * (ay - y) - (cy - y) * (ax - x)) / area;
        if (s < -1e-6 || q < -1e-6 || s + q > 1 + 1e-6) continue;
        const far = s * at[a + 2]! + q * at[b + 2]! + (1 - s - q) * at[c + 2]!;
        if (far < out[y * w + x]!) out[y * w + x] = far;
      }
  }
  return out;
}

/** One pass of a running average along rows or columns that keeps to surface within `step` mm of the point's own distance (a paw in front
 *  is not averaged with the chest behind it). */
function even(from: Float32Array, has: Uint8Array, seen: Float32Array, w: number, h: number, reach: number, step: number, across: boolean): Float32Array<ArrayBuffer> {
  const out = new Float32Array(from);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    if (!has[i]) continue;
    let sum = 0, of = 0;
    for (let d = -reach; d <= reach; d++) {
      const xx = across ? x + d : x, yy = across ? y : y + d;
      if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
      const j = yy * w + xx;
      if (!has[j]) continue;
      const part = (reach + 1 - Math.abs(d)) * Math.max(0, 1 - Math.abs(seen[j]! - seen[i]!) / step);
      sum += part * from[j]!; of += part;
    }
    if (of > 0) out[i] = sum / of;
  }
  return out;
}
