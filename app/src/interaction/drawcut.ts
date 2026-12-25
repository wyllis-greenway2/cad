// Cuts drawn on the part (`dec_split_screen`): where a pointer meets the part, what it snaps to, the line a drawn cut leaves on the surface, and whether a piece fits. A stroke is points on the surface and the way
// the person was looking: the cut goes straight through the part that way. Pure: the part's picture and the view come in.
import type { Vec3 } from "../math/vec.ts";
import { add, sub, scale, dot, cross, normalize } from "../math/vec.ts";
import { squareSide } from "./slicefit.ts";

/** A line drawn: its points (measured from the body's low corner), the way the cut goes, whether it comes back to its start, and how far each open end is run on so that it leaves the part. */
export interface Stroke { d: Vec3; p: Vec3[]; c?: boolean; e?: [number, number] }
export type SnapKind = "point" | "corner" | "edge" | "angle" | "free";
export interface Snap { at: Vec3; kind: SnapKind }

export interface Picture {
  mesh: { vertices: ArrayLike<number>; triangles: ArrayLike<number> };
  /** the part's edges, each a line of points (x y z one after another) */
  edges: readonly ArrayLike<number>[];
  box: { min: readonly number[]; max: readonly number[] };
}
export interface Looking {
  project: (p: Vec3) => readonly [number, number];
  ray: (x: number, y: number) => { o: Vec3; d: Vec3 };
}

export const strokesOf = (text: unknown): Stroke[] => {
  try { const v = JSON.parse(String(text || "[]")); return Array.isArray(v) ? (v as Stroke[]) : []; } catch { return []; }
};

const corners = new WeakMap<object, Map<string, Vec3[]>>();
/** The corners of the part's triangles, three in a row (of this body alone). */
function triangles(pic: Picture): Vec3[] {
  let mine = corners.get(pic.mesh);
  if (!mine) corners.set(pic.mesh, (mine = new Map()));
  const key = `${pic.box.min.join()}:${pic.box.max.join()}`;
  let out = mine.get(key);
  if (out) return out;
  const { vertices: v, triangles: t } = pic.mesh;
  const at = (i: number): Vec3 => [v[3 * i]!, v[3 * i + 1]!, v[3 * i + 2]!];
  const inBox = (p: Vec3): boolean => [0, 1, 2].every((k) => p[k]! >= pic.box.min[k]! - 0.01 && p[k]! <= pic.box.max[k]! + 0.01);
  out = [];
  for (let i = 0; i + 2 < t.length; i += 3) {
    const three = [at(t[i]!), at(t[i + 1]!), at(t[i + 2]!)];
    if (three.every(inBox)) out.push(...three);
  }
  mine.set(key, out);
  return out;
}

/** How far along the ray the part is first met, or null. */
function hit(pic: Picture, o: Vec3, d: Vec3, anywhere = false): number | null {
  const t = triangles(pic);
  let best: number | null = null;
  for (let i = 0; i < t.length; i += 3) {
    const a = t[i]!, e1 = sub(t[i + 1]!, a), e2 = sub(t[i + 2]!, a), p = cross(d, e2), det = dot(e1, p);
    if (Math.abs(det) < 1e-12) continue;
    const s = sub(o, a), u = dot(s, p) / det;
    if (u < -1e-9 || u > 1 + 1e-9) continue;
    const q = cross(s, e1), w = dot(d, q) / det;
    if (w < -1e-9 || u + w > 1 + 1e-9) continue;
    const far = dot(e2, q) / det;
    if ((anywhere || far > 0) && (best === null || far < best)) best = far;
  }
  return best;
}

const size = (pic: Picture): number => Math.hypot(...[0, 1, 2].map((k) => pic.box.max[k]! - pic.box.min[k]!));

/**
 * The point of the part under the pointer, snapped as a sketch snaps: to a point already drawn, a corner or the middle of an edge, the middle of the part as seen, a straight direction from the last point (every
 * 15 degrees on the screen, and along the world's axes), with the edge it runs into, or an edge. Null where the pointer is not on the part and near nothing of it.
 */
export function snapAt(pic: Picture, view: Looking, x: number, y: number, drawn: readonly Vec3[], last: Vec3 | null): Snap | null {
  const onPart = (px: number, py: number): Vec3 | null => { const r = view.ray(px, py), far = hit(pic, r.o, r.d); return far === null ? null : add(r.o, scale(r.d, far)); };
  const seen = (p: Vec3): boolean => {
    const [px, py] = view.project(p), r = view.ray(px, py), far = hit(pic, r.o, r.d);
    return far === null || far >= dot(sub(p, r.o), r.d) - 0.5 - size(pic) * 0.004;
  };
  const off = (p: Vec3): number => { const [px, py] = view.project(p); return Math.hypot(px - x, py - y); };
  const nearest = (list: readonly Vec3[], reach: number): Vec3 | null =>
    list.map((p) => ({ p, far: off(p) })).filter((q) => q.far <= reach).sort((a, b) => a.far - b.far).find((q) => seen(q.p))?.p ?? null;

  const point = nearest(drawn, 10);
  if (point) return { at: point, kind: "point" };

  const sides: [Vec3, Vec3][] = [], marks: Vec3[] = [];
  for (const e of pic.edges) {
    const pts: Vec3[] = [];
    for (let i = 0; i + 2 < e.length; i += 3) pts.push([e[i]!, e[i + 1]!, e[i + 2]!]);
    if (pts.length < 2 || ![0, 1, 2].every((k) => pts[0]![k]! >= pic.box.min[k]! - 0.01 && pts[0]![k]! <= pic.box.max[k]! + 0.01)) continue;
    let whole = 0;
    for (let i = 1; i < pts.length; i++) { sides.push([pts[i - 1]!, pts[i]!]); whole += Math.hypot(...sub(pts[i]!, pts[i - 1]!)); }
    marks.push(pts[0]!, pts[pts.length - 1]!);
    for (let i = 1, run = 0; i < pts.length; i++) {
      const long = Math.hypot(...sub(pts[i]!, pts[i - 1]!));
      if (run + long >= whole / 2) { marks.push(add(pts[i - 1]!, scale(sub(pts[i]!, pts[i - 1]!), long ? (whole / 2 - run) / long : 0))); break; }
      run += long;
    }
  }
  const corner = nearest(marks, 10);
  if (corner) return { at: corner, kind: "corner" };
  const middle: Vec3 = [(pic.box.min[0]! + pic.box.max[0]!) / 2, (pic.box.min[1]! + pic.box.max[1]!) / 2, (pic.box.min[2]! + pic.box.max[2]!) / 2];
  const [mx, my] = view.project(middle);
  if (Math.hypot(mx - x, my - y) <= 10) { const at = onPart(mx, my); if (at) return { at, kind: "corner" }; }

  if (last) {
    const [lx, ly] = view.project(last), long = Math.hypot(x - lx, y - ly);
    if (long > 20) {
      const ways: [number, number][] = Array.from({ length: 24 }, (_, i) => [Math.cos((i * Math.PI) / 12), Math.sin((i * Math.PI) / 12)]);
      for (let a = 0; a < 3; a++) {
        const to: [number, number, number] = [last[0], last[1], last[2]];
        to[a] = to[a]! + size(pic) * 0.1;
        const [tx, ty] = view.project(to), n = Math.hypot(tx - lx, ty - ly);
        if (n > 4) ways.unshift([(tx - lx) / n, (ty - ly) / n], [-(tx - lx) / n, -(ty - ly) / n]); // (an axis wins over a round angle as near)
      }
      let best: { way: [number, number]; off: number; run: number } | null = null;
      for (const way of ways) {
        const run = (x - lx) * way[0] + (y - ly) * way[1], away = Math.abs((x - lx) * way[1] - (y - ly) * way[0]);
        if (run > 0 && away <= 7 && (!best || away < best.off - 0.5)) best = { way, off: away, run };
      }
      if (best) {
        // where that direction runs into an edge near the pointer, the point is on the edge
        let cross2: { at: Vec3; far: number } | null = null;
        for (const [a, b] of sides) {
          const [ax, ay] = view.project(a), [bx, by] = view.project(b), ex = bx - ax, ey = by - ay, det = best.way[0] * -ey + best.way[1] * ex;
          if (Math.abs(det) < 1e-9) continue;
          const run = ((ax - lx) * -ey + (ay - ly) * ex) / det, f = (best.way[0] * (ay - ly) - best.way[1] * (ax - lx)) / det;
          if (f < 0 || f > 1 || run <= 0) continue;
          const far = Math.hypot(lx + best.way[0] * run - x, ly + best.way[1] * run - y);
          const at = add(a, scale(sub(b, a), f));
          if (far <= 12 && (!cross2 || far < cross2.far) && seen(at)) cross2 = { at, far };
        }
        if (cross2) return { at: cross2.at, kind: "edge" };
        const at = onPart(lx + best.way[0] * best.run, ly + best.way[1] * best.run);
        if (at) return { at, kind: "angle" };
      }
    }
  }

  let edge: { at: Vec3; far: number } | null = null;
  for (const [a, b] of sides) {
    const [ax, ay] = view.project(a), [bx, by] = view.project(b), ex = bx - ax, ey = by - ay;
    const f = Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey || 1)));
    const far = Math.hypot(ax + ex * f - x, ay + ey * f - y), at = add(a, scale(sub(b, a), f));
    if (far <= 8 && (!edge || far < edge.far) && seen(at)) edge = { at, far };
  }
  if (edge) return { at: edge.at, kind: "edge" };
  const at = onPart(x, y);
  return at ? { at, kind: "free" } : null;
}

/** Along a side of a stroke: from `from` to `to`, seen along `d`: the direction run, how far, and the way square to the cut there. */
function side(from: Vec3, to: Vec3, d: Vec3): { u: Vec3; long: number; n: Vec3 } | null {
  const run = sub(to, from), flat = sub(run, scale(d, dot(run, d))), long = Math.hypot(...flat);
  if (long < 0.5) return null;
  const u = scale(flat, 1 / long);
  return { u, long, n: normalize(cross(u, d)) };
}
export const runsAway = (from: Vec3, to: Vec3, d: Vec3): boolean => !side(from, to, d);

/**
 * How far each end of an open stroke is run on: 1 mm past the point, and, where the part ends a little further on as seen (a point clicked just inside the outline of a round side), past that too.
 */
export function endsOf(pic: Picture, pts: readonly Vec3[], d: Vec3): [number, number] {
  const run = (end: Vec3, before: Vec3): number => {
    const s = side(before, end, d);
    if (!s) return 1;
    const reach = size(pic) * 0.03;
    for (let k = 1; k <= 12; k++) { const out = (reach * k) / 12; if (hit(pic, add(end, scale(s.u, out)), d, true) === null) return out + 1; }
    return 1;
  };
  return [run(pts[0]!, pts[1]!), run(pts[pts.length - 1]!, pts[pts.length - 2]!)];
}

/** The line each side of a stroke leaves on the surface, front and back, as pairs of points. */
export function traceOf(pic: Picture, pts: readonly Vec3[], d: Vec3, closed: boolean): Vec3[] {
  const out: Vec3[] = [], t = triangles(pic);
  const last = closed ? pts.length : pts.length - 1;
  for (let k = 0; k < last; k++) {
    const from = pts[k]!, s = side(from, pts[(k + 1) % pts.length]!, d);
    if (!s) continue;
    for (let i = 0; i < t.length; i += 3) {
      const h = [0, 1, 2].map((j) => dot(sub(t[i + j]!, from), s.n));
      const cut: Vec3[] = [];
      for (let j = 0; j < 3; j++) {
        const a = h[j]!, b = h[(j + 1) % 3]!;
        if ((a >= 0 && b < 0) || (a < 0 && b >= 0)) cut.push(add(t[i + j]!, scale(sub(t[i + ((j + 1) % 3)]!, t[i + j]!), a / (a - b))));
      }
      if (cut.length !== 2) continue;
      let [p, q] = cut as [Vec3, Vec3];
      let u = dot(sub(p, from), s.u), v = dot(sub(q, from), s.u);
      if (u > v) [p, q, u, v] = [q, p, v, u];
      if (v < 0 || u > s.long) continue;
      const at = (w: number): Vec3 => add(p, scale(sub(q, p), v > u ? (w - u) / (v - u) : 0));
      out.push(at(Math.max(0, u)), at(Math.min(s.long, v)));
    }
  }
  return out;
}

/** How many of the pieces do not go in a cube of side `max`, lying on any of its three ways and turned as they like on the bed. */
export function oversize(mesh: Picture["mesh"], boxes: readonly { min: readonly number[]; max: readonly number[] }[], max: number): number {
  return boxes.filter((b) => {
    if ([0, 1, 2].every((k) => b.max[k]! - b.min[k]! <= max + 0.01)) return false;
    const t = triangles({ mesh, edges: [], box: b });
    return ![0, 1, 2].some((a) => b.max[a]! - b.min[a]! <= max + 0.01 && squareSide(t.map((p) => [p[(a + 1) % 3]!, p[(a + 2) % 3]!] as const), max + 0.01) <= max + 0.01);
  }).length;
}
