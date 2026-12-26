// The surface a Part cutter's seam follows where its lines are on more than one face (`dec_part_cutter`): flat pieces that join the
// points drawn, with nothing added inside. A loop is spanned by the triangles of least area between its points; lines that branch
// (they make more than one ring) by the faces of the hull round their points that are not faces of the part.
import type { Vec3 } from "../math/vec.ts";
import { add, sub, scale, dot, cross, normalize } from "../math/vec.ts";

/** A face of the part that lines were drawn on: a point of it and its way out. */
export interface Flat { at: Vec3; n: Vec3 }
const lies = (p: Vec3, f: Flat): boolean => Math.abs(dot(sub(p, f.at), f.n)) < 0.05;
const flush = (pts: readonly Vec3[], on: readonly Flat[]): boolean => on.some((f) => pts.every((p) => lies(p, f)));
const areaOf = (a: Vec3, b: Vec3, c: Vec3): number => Math.hypot(...cross(sub(b, a), sub(c, a))) / 2;

/** The loop's points spanned by triangles of the least area together. A triangle that would lie on a face of the part is taken only where there is no other way: the cut would leave the line drawn there. */
export function spanLoop(pts: readonly Vec3[], on: readonly Flat[]): Vec3[][] {
  const n = pts.length, cost = Array.from({ length: n }, () => new Array<number>(n).fill(0)), by = Array.from({ length: n }, () => new Array<number>(n).fill(-1));
  for (let gap = 2; gap < n; gap++) for (let i = 0; i + gap < n; i++) {
    const j = i + gap;
    let best = Infinity;
    for (let k = i + 1; k < j; k++) {
      const tri = [pts[i]!, pts[k]!, pts[j]!];
      const c = cost[i]![k]! + cost[k]![j]! + areaOf(tri[0]!, tri[1]!, tri[2]!) + (flush(tri, on) ? 1e9 : 0);
      if (c < best) { best = c; by[i]![j] = k; }
    }
    cost[i]![j] = best;
  }
  const out: Vec3[][] = [], walk = (i: number, j: number): void => { const k = by[i]![j]!; if (k < 0) return; out.push([pts[i]!, pts[k]!, pts[j]!]); walk(i, k); walk(k, j); };
  walk(0, n - 1);
  return out.filter((t) => areaOf(t[0]!, t[1]!, t[2]!) > 1e-4);
}

/** The faces of the hull round the points that are inside the part (not flush with a face drawn on); null where a line's middle is not on the hull, so the hull is not what was drawn. */
export function hullCut(pts: readonly Vec3[], middles: readonly Vec3[], on: readonly Flat[]): Vec3[][] | null {
  const p = pts.filter((a, i) => pts.findIndex((b) => Math.hypot(...sub(a, b)) < 1e-3) === i);
  if (p.length < 4 || p.length > 60) return null;
  const faces: { n: Vec3; d: number; pts: Vec3[] }[] = [];
  for (let i = 0; i < p.length; i++) for (let j = i + 1; j < p.length; j++) for (let k = j + 1; k < p.length; k++) {
    const raw = cross(sub(p[j]!, p[i]!), sub(p[k]!, p[i]!));
    if (Math.hypot(...raw) < 1e-6) continue;
    let n = normalize(raw), d = dot(n, p[i]!);
    const side = p.map((q) => dot(n, q) - d);
    if (side.some((v) => v > 0.05)) { if (side.some((v) => v < -0.05)) continue; n = scale(n, -1); d = -d; }
    if (faces.some((f) => dot(f.n, n) > 0.9999 && Math.abs(f.d - d) < 0.05)) continue;
    faces.push({ n, d, pts: p.filter((q) => Math.abs(dot(n, q) - d) < 0.05) });
  }
  if (!middles.every((m) => faces.some((f) => Math.abs(dot(f.n, m) - f.d) < 0.05))) return null;
  return faces.filter((f) => !flush(f.pts, on)).map((f) => {
    const mid = scale(f.pts.reduce((a, q) => add(a, q), [0, 0, 0] as Vec3), 1 / f.pts.length), u = normalize(sub(f.pts[0]!, mid)), v = cross(f.n, u);
    const angle = (q: Vec3): number => Math.atan2(dot(sub(q, mid), v), dot(sub(q, mid), u));
    // round in order, each corner a hair further out, so that the cut goes clean through the part's faces
    return [...f.pts].sort((a, b) => angle(a) - angle(b)).map((q) => add(q, scale(normalize(sub(q, mid)), 0.6)));
  });
}

/** Triangles that lie flat together and share a side, as one outline each: for the seam that is shown (the cut itself is made of the triangles). */
export function merged(tris: readonly Vec3[][]): Vec3[][] {
  const out = tris.map((t) => [...t]), normal = (f: Vec3[]): Vec3 => normalize(cross(sub(f[1]!, f[0]!), sub(f[2]!, f[0]!)));
  const joined = (a: Vec3[], b: Vec3[]): Vec3[] | null => {
    if (Math.abs(dot(normal(a), normal(b))) < 0.9999 || b.some((q) => Math.abs(dot(sub(q, a[0]!), normal(a))) > 0.01)) return null;
    for (let i = 0; i < a.length; i++) {
      const p = a[i]!, q = a[(i + 1) % a.length]!, j = b.indexOf(q);
      if (j >= 0 && b[(j + 1) % b.length] === p) return [...a.slice(0, i + 1), ...Array.from({ length: b.length - 2 }, (_, k) => b[(j + 2 + k) % b.length]!), ...a.slice(i + 1)];
    }
    return null;
  };
  for (let i = 0; i < out.length; i++) for (let j = i + 1; j < out.length; j++) {
    const one = joined(out[i]!, out[j]!);
    if (one) { out[i] = one; out.splice(j, 1); j = i; }
  }
  return out;
}
