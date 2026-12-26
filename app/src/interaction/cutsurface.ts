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

// ---- A cut is always whole (`dec_part_cutter`): what is drawn short is run on, to the part's sides or to a cut drawn before it ----

export interface Box { low: Vec3; high: Vec3 }
const inBox = (p: Vec3, b: Box): boolean => [0, 1, 2].every((i) => p[i]! >= b.low[i]! - 0.05 && p[i]! <= b.high[i]! + 0.05);
const planeNormal = (poly: readonly Vec3[]): Vec3 => normalize(poly.reduce((a, p, i) => add(a, cross(sub(p, poly[0]!), sub(poly[(i + 1) % poly.length]!, poly[0]!))), [0, 0, 0] as Vec3));

/** Whether a point is on a flat convex or simple outline (its edges count). */
export function onSheet(p: Vec3, poly: readonly Vec3[]): boolean {
  const n = planeNormal(poly);
  if (Math.abs(dot(sub(p, poly[0]!), n)) > 0.05) return false;
  const u = normalize(sub(poly[1]!, poly[0]!)), v = cross(n, u), at = (q: Vec3): [number, number] => [dot(sub(q, poly[0]!), u), dot(sub(q, poly[0]!), v)];
  const [x, y] = at(p);
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [ax, ay] = at(poly[j]!), [bx, by] = at(poly[i]!), t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2 || 1)));
    if (Math.hypot(x - ax - t * (bx - ax), y - ay - t * (by - ay)) < 0.05) return true;
    if ((by > y) !== (ay > y) && x < ((ax - bx) * (y - by)) / (ay - by) + bx) inside = !inside;
  }
  return inside;
}

/** How far a line running on from `from` the way `dir` goes to the first of the sheets inside the box, and which; null where it leaves the part first. */
export function runsTo(from: Vec3, dir: Vec3, sheets: readonly Vec3[][], box: Box): { t: number; sheet: Vec3[] } | null {
  let best: { t: number; sheet: Vec3[] } | null = null;
  for (const sheet of sheets) {
    const n = planeNormal(sheet), along = dot(dir, n);
    if (Math.abs(along) < 1e-6) continue;
    const t = dot(sub(sheet[0]!, from), n) / along;
    if (t < 0.05 || (best && t >= best.t)) continue;
    const p = add(from, scale(dir, t));
    if (inBox(p, box) && onSheet(p, sheet)) best = { t, sheet };
  }
  return best;
}

/** How far from a point in the box, the way `dir`, to the box's side. */
export function toSide(from: Vec3, dir: Vec3, box: Box): number {
  const t = [0, 1, 2].flatMap((i) => (Math.abs(dir[i]!) < 1e-9 ? [] : [((dir[i]! > 0 ? box.high[i]! : box.low[i]!) - from[i]!) / dir[i]!]));
  return Math.max(0, Math.min(...t));
}

/** The part of an outline on the side of a plane that `m` points to. */
export function clipped(poly: readonly Vec3[], at: Vec3, m: Vec3): Vec3[] {
  const out: Vec3[] = [];
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i]!, q = poly[(i + 1) % poly.length]!, a = dot(sub(p, at), m), b = dot(sub(q, at), m);
    if (a >= -1e-9) out.push(p);
    if ((a > 1e-9 && b < -1e-9) || (a < -1e-9 && b > 1e-9)) out.push(add(p, scale(sub(q, p), a / (a - b))));
  }
  // (no point twice and none in the middle of a side: the first three say which way the outline faces)
  const once = out.filter((p, i) => Math.hypot(...sub(p, out[(i + 1) % out.length]!)) > 1e-4);
  return once.filter((p, i) => Math.hypot(...cross(sub(p, once[(i + once.length - 1) % once.length]!), sub(once[(i + 1) % once.length]!, p))) > 1e-6);
}

/** The whole plane across a box, as the outline it cuts from the box. */
export function across(at: Vec3, n: Vec3, box: Box): Vec3[] {
  const corner = (k: number): Vec3 => [0, 1, 2].map((i) => (k & (1 << i) ? box.high[i]! : box.low[i]!)) as unknown as Vec3;
  const pts: Vec3[] = [];
  for (let k = 0; k < 8; k++) for (let i = 0; i < 3; i++) {
    if (k & (1 << i)) continue;
    const p = corner(k), q = corner(k | (1 << i)), a = dot(sub(p, at), n), b = dot(sub(q, at), n);
    if (Math.abs(a - b) > 1e-9 && a * b <= 1e-9) pts.push(add(p, scale(sub(q, p), a / (a - b))));
    else if (Math.abs(a) < 1e-9 && Math.abs(b) < 1e-9) pts.push(p, q);
  }
  const once = pts.filter((p, i) => pts.findIndex((q) => Math.hypot(...sub(p, q)) < 1e-4) === i);
  if (once.length < 3) return [];
  const mid = scale(once.reduce((a, q) => add(a, q), [0, 0, 0] as Vec3), 1 / once.length), u = normalize(sub(once[0]!, mid)), v = cross(n, u);
  const angle = (q: Vec3): number => Math.atan2(dot(sub(q, mid), v), dot(sub(q, mid), u));
  return clipped([...once].sort((a, b) => angle(a) - angle(b)), at, n);
}

/** The one plane all the points lie in, or null. */
export function planeThrough(pts: readonly Vec3[]): { at: Vec3; n: Vec3 } | null {
  const at = pts[0]!, far = pts.find((p) => Math.hypot(...sub(p, at)) > 1e-3);
  if (!far) return null;
  const third = pts.find((p) => Math.hypot(...cross(sub(far, at), sub(p, at))) > 1e-2);
  if (!third) return null;
  const n = normalize(cross(sub(far, at), sub(third, at)));
  return pts.every((p) => Math.abs(dot(sub(p, at), n)) < 0.05) ? { at, n } : null;
}

/** Lines in two planes that share one of them: the two half planes, hinged on that line. Null where the points take more planes than two. */
export function folded(pts: readonly Vec3[], box: Box): Vec3[][] | null {
  let k = 2;
  while (k + 1 < pts.length && planeThrough(pts.slice(0, k + 2))) k++;
  if (k + 1 >= pts.length) return null;
  const h = pts[k - 1]!, along = normalize(sub(pts[k]!, h));
  const half = (run: readonly Vec3[]): Vec3[] | null => {
    const plane = planeThrough(run), off = run.map((p) => sub(sub(p, h), scale(along, dot(sub(p, h), along)))).find((v) => Math.hypot(...v) > 1e-2);
    return plane && off ? clipped(across(plane.at, plane.n, box), h, normalize(off)) : null;
  };
  const one = half(pts.slice(0, k + 1)), two = half(pts.slice(k - 1));
  return one && two && one.length > 2 && two.length > 2 ? [one, two] : null;
}

/**
 * A sheet of a later cut as far as an earlier cut's surface, on the side `from` is: how it is shown (the kernel cuts only the pieces it was drawn on). The surface may bend: each of its flat faces trims what stands
 * before it, as far as the sides it shares with its neighbours.
 */
export function trimmed(sheet: readonly Vec3[], surface: readonly Vec3[][], from: Vec3): Vec3[][] {
  const normals = surface.map(planeNormal);
  const dir = normalize(normals.reduce((a, n) => add(a, dot(n, normals[0]!) < 0 ? scale(n, -1) : n), [0, 0, 0] as Vec3));
  return surface.flatMap((face, k) => {
    const n = normals[k]!, mid = scale(face.reduce((a, p) => add(a, p), [0, 0, 0] as Vec3), 1 / face.length);
    let q = [...sheet];
    for (let i = 0; i < face.length && q.length > 2; i++) {
      const a = face[i]!, b = face[(i + 1) % face.length]!, half = scale(add(a, b), 0.5);
      if (!surface.some((other, j) => j !== k && onSheet(half, other))) continue; // (a side of the whole surface: it is taken to go on)
      const m = normalize(cross(dir, sub(b, a)));
      q = clipped(q, a, dot(sub(mid, a), m) < 0 ? scale(m, -1) : m);
    }
    if (q.length > 2) q = clipped(q, face[0]!, dot(sub(from, face[0]!), n) < 0 ? scale(n, -1) : n);
    return q.length > 2 ? [q] : [];
  });
}

/** The faces of a box. */
export function boxFaces(box: Box): (Flat & { axis: number })[] {
  return [0, 1, 2].flatMap((axis) => [box.low, box.high].map((c, side) => ({ axis, at: c, n: [0, 1, 2].map((i) => (i === axis ? (side ? 1 : -1) : 0)) as unknown as Vec3 })));
}

/**
 * The straightest way over a box's sides from one point on them to another: the points where it turns an edge. A way over the faces drawn on is taken only where there is no other, so that lines going round a part
 * are completed round its far sides. Null where a point is not on a side. Each run of faces is laid out flat beside the first, where the way is one straight line.
 */
export function roundBox(from: Vec3, to: Vec3, box: Box, drawn: readonly Flat[]): Vec3[] | null {
  const faces = boxFaces(box), holds = (p: Vec3, f: Flat): boolean => inBox(p, box) && lies(p, f);
  let best: { cost: number; via: Vec3[] } | null = null;
  type Move = (p: Vec3) => Vec3;
  const walk = (run: number[], move: Move, edges: { flat: [Vec3, Vec3]; real: [Vec3, Vec3] }[]): void => {
    const f = faces[run[run.length - 1]!]!, n0 = faces[run[0]!]!.n;
    if (holds(to, f)) {
      const d = sub(move(to), from), length = Math.hypot(...d), via: Vec3[] = [], ts = [0];
      for (const { flat, real } of edges) {
        const g = sub(flat[1], flat[0]), w = sub(flat[0], from), den = dot(cross(d, g), n0);
        if (Math.abs(den) < 1e-9) return;
        const t = dot(cross(w, g), n0) / den, u = dot(cross(w, d), n0) / den;
        if (u < -1e-9 || u > 1 + 1e-9 || t < ts[ts.length - 1]! - 1e-9 || t > 1 + 1e-9) break;
        ts.push(t);
        via.push(add(real[0], scale(sub(real[1], real[0]), u)));
      }
      if (via.length === edges.length) {
        ts.push(1);
        const over = run.reduce((sum, k, i) => sum + (drawn.some((g) => dot(g.n, faces[k]!.n) > 0.99 && lies(g.at, faces[k]!)) ? (ts[i + 1]! - ts[i]!) * length : 0), 0);
        const cost = length + 1000 * over;
        if (!best || cost < best.cost - 1e-6) best = { cost, via };
      }
    }
    if (run.length > 4) return;
    faces.forEach((next, k) => {
      if (run.includes(k) || next.axis === f.axis) return;
      // the side they share, and the turn about it that lays the next face flat beside this one
      const free = 3 - f.axis - next.axis;
      const end = (side: Vec3): Vec3 => [0, 1, 2].map((i) => (i === free ? side[i]! : i === f.axis ? f.at[i]! : next.at[i]!)) as unknown as Vec3;
      const real: [Vec3, Vec3] = [end(box.low), end(box.high)], axis = normalize(cross(next.n, f.n));
      const turn: Move = (p) => { const v = sub(p, real[0]); return add(real[0], add(scale(axis, dot(axis, v)), cross(axis, v))); };
      walk([...run, k], (p) => move(turn(p)), [...edges, { flat: [move(real[0]), move(real[1])], real }]);
    });
  };
  faces.forEach((f, k) => { if (holds(from, f)) walk([k], (p) => p, []); });
  const found = best as { via: Vec3[] } | null;
  return found && found.via.filter((p, i, a) => Math.hypot(...sub(p, from)) > 1e-3 && Math.hypot(...sub(p, to)) > 1e-3 && a.findIndex((q) => Math.hypot(...sub(p, q)) < 1e-3) === i);
}
