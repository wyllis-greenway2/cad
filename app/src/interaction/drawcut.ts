// Cuts drawn on the part (`dec_split_screen`): where a pointer meets the part, what it snaps to, the line a drawn cut leaves on the surface, and whether a piece fits. A stroke is points on the surface and the way
// the person was looking: the cut goes straight through the part that way. Pure: the part's picture and the view come in.
import type { Vec3 } from "../math/vec.ts";
import { add, sub, scale, dot, cross, normalize } from "../math/vec.ts";
import { squareSide } from "./slicefit.ts";
import type { Preview } from "./tools.ts";
import { settings } from "../shared/settings.ts";

/** A line drawn: its points (measured from the body's low corner), the way the cut goes, whether it comes back to its start, and how far each open end is run on so that it leaves the part. */
export interface Stroke { d: Vec3; p: Vec3[]; c?: boolean; e?: [number, number]; /** drawn round the part: the way each side was looked at, the line on the surface the cut is stretched across, and its normal where it lies flat */ ds?: Vec3[]; loop?: Vec3[]; n?: Vec3 }
export type SnapKind = "point" | "corner" | "mid" | "edge" | "angle" | "free";
/** Why a direction is taken: along a world axis, parallel or square to an edge. */
export type SnapTag = "X" | "Y" | "Z" | "\u2225" | "\u22a5";
export interface Snap { at: Vec3; kind: SnapKind; tag?: SnapTag; /** the points it is lined up with */ from?: Vec3[]; /** the edge it is parallel or square to */ ref?: [Vec3, Vec3] }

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
export function snapAt(pic: Picture, view: Looking, x: number, y: number, drawn: readonly Vec3[], last: Vec3 | null, before: Vec3 | null = null): Snap | null {
  const onPart = (px: number, py: number): Vec3 | null => { const r = view.ray(px, py), far = hit(pic, r.o, r.d); return far === null ? null : add(r.o, scale(r.d, far)); };
  const seen = (p: Vec3): boolean => {
    const [px, py] = view.project(p), r = view.ray(px, py), far = hit(pic, r.o, r.d);
    return far === null || far >= dot(sub(p, r.o), r.d) - 0.5 - size(pic) * 0.004;
  };
  const off = (p: Vec3): number => { const [px, py] = view.project(p); return Math.hypot(px - x, py - y); };
  const nearest = (list: readonly Vec3[], reach: number): Vec3 | null =>
    list.map((p) => ({ p, far: off(p) })).filter((q) => q.far <= reach).sort((a, b) => a.far - b.far).find((q) => seen(q.p))?.p ?? null;

  // (the sketch's rules and reach: its points first, then a direction and what it lines up with, then an edge; with snapping off the point is where the pointer is)
  const free = (): Snap | null => { const at = onPart(x, y); return at ? { at, kind: "free" } : null; };
  if (!settings.sketch.snapOn) return free();
  const reach = settings.sketch.snapPx, align = settings.sketch.alignPx, turn = Math.tan((settings.sketch.hintDeg * Math.PI) / 180);
  const point = nearest(drawn, reach);
  if (point) return { at: point, kind: "point" };

  const sides: [Vec3, Vec3][] = [], straight: [Vec3, Vec3][] = [], corners: Vec3[] = [], mids: Vec3[] = [];
  for (const e of pic.edges) {
    const pts: Vec3[] = [];
    for (let i = 0; i + 2 < e.length; i += 3) pts.push([e[i]!, e[i + 1]!, e[i + 2]!]);
    if (pts.length < 2 || ![0, 1, 2].every((k) => pts[0]![k]! >= pic.box.min[k]! - 0.01 && pts[0]![k]! <= pic.box.max[k]! + 0.01)) continue;
    let whole = 0;
    for (let i = 1; i < pts.length; i++) { sides.push([pts[i - 1]!, pts[i]!]); whole += Math.hypot(...sub(pts[i]!, pts[i - 1]!)); }
    const first = pts[0]!, end = pts[pts.length - 1]!, chord = Math.hypot(...sub(end, first));
    if (chord > 0.5 && whole - chord < 0.01) straight.push([first, end]);
    if (chord > 0.01) corners.push(first, end);
    for (let i = 1, run = 0; i < pts.length; i++) {
      const long = Math.hypot(...sub(pts[i]!, pts[i - 1]!));
      if (run + long >= whole / 2) { mids.push(add(pts[i - 1]!, scale(sub(pts[i]!, pts[i - 1]!), long ? (whole / 2 - run) / long : 0))); break; }
      run += long;
    }
  }
  const corner = nearest(corners, reach);
  if (corner) return { at: corner, kind: "corner" };
  const middle: Vec3 = [(pic.box.min[0]! + pic.box.max[0]!) / 2, (pic.box.min[1]! + pic.box.max[1]!) / 2, (pic.box.min[2]! + pic.box.max[2]!) / 2];
  const mid = nearest(mids, reach);
  if (mid) return { at: mid, kind: "mid" };
  const [mx, my] = view.project(middle);
  if (Math.hypot(mx - x, my - y) <= reach) { const at = onPart(mx, my); if (at) return { at, kind: "mid" }; }

  // a line on the screen through `from`, running `u`
  interface Guide { from: Vec3; o: readonly [number, number]; u: readonly [number, number]; off: number; tag?: SnapTag; ref?: [Vec3, Vec3] }
  const guide = (from: Vec3, ux: number, uy: number, tag?: SnapTag, ref?: [Vec3, Vec3]): Guide | null => {
    const n = Math.hypot(ux, uy), o = view.project(from);
    if (n < 1e-6 || Math.hypot(x - o[0], y - o[1]) <= 14) return null;
    const u: [number, number] = [ux / n, uy / n];
    return { from, o, u, off: Math.abs((x - o[0]) * u[1] - (y - o[1]) * u[0]), ...(tag ? { tag } : {}), ...(ref ? { ref } : {}) };
  };
  const towards = (from: Vec3, d: Vec3, tag?: SnapTag, ref?: [Vec3, Vec3]): Guide | null => {
    const [fx, fy] = view.project(from), [tx, ty] = view.project(add(from, scale(normalize(d), size(pic) * 0.1)));
    return Math.hypot(tx - fx, ty - fy) > 4 ? guide(from, tx - fx, ty - fy, tag, ref) : null; // (a direction seen end on says nothing)
  };
  const AXES: [Vec3, SnapTag][] = [[[1, 0, 0], "X"], [[0, 1, 0], "Y"], [[0, 0, 1], "Z"]];
  // the way the line from the last point runs: along an axis, on from the line before, parallel to a straight edge, square to the edge it starts on
  const ways: (Guide | null)[] = [], lined: (Guide | null)[] = [];
  if (last) {
    for (const [d, tag] of AXES) ways.push(towards(last, d, tag));
    if (before) ways.push(towards(last, sub(last, before)));
    const [lx, ly] = view.project(last);
    for (const [a, b] of straight) {
      const d = normalize(sub(b, a));
      if (!d.some((v) => Math.abs(v) > 0.999)) ways.push(towards(last, d, "\u2225", [a, b]));
      const [ax, ay] = view.project(a), [bx, by] = view.project(b), ex = bx - ax, ey = by - ay, f = Math.max(0, Math.min(1, ((lx - ax) * ex + (ly - ay) * ey) / (ex * ex + ey * ey || 1)));
      if (Math.hypot(ax + ex * f - lx, ay + ey * f - ly) <= 4) ways.push(guide(last, -ey, ex, "\u22a5", [a, b]));
    }
  }
  // level and upright (along an axis) with the other points drawn and the part's corners
  for (const q of [...drawn, ...corners]) if (!last || Math.hypot(...sub(q, last)) > 1e-6) for (const [d, tag] of AXES) lined.push(towards(q, d, tag));
  const way = ways.filter((g): g is Guide => !!g && (x - g.o[0]) * (g.u[0]) + (y - g.o[1]) * g.u[1] !== 0 && g.off <= Math.max(align, Math.hypot(x - g.o[0], y - g.o[1]) * turn))
    .sort((a, b) => a.off / Math.hypot(x - a.o[0], y - a.o[1]) - b.off / Math.hypot(x - b.o[0], y - b.o[1]))[0];
  const level = lined.filter((g): g is Guide => !!g && g.off <= align).sort((a, b) => a.off - b.off).filter((g) => seen(g.from));

  const meet = (a: Guide, b: Guide): [number, number] | null => {
    const det = a.u[0] * b.u[1] - a.u[1] * b.u[0];
    if (Math.abs(det) < 0.2) return null;
    const k = ((b.o[0] - a.o[0]) * b.u[1] - (b.o[1] - a.o[1]) * b.u[0]) / det, to: [number, number] = [a.o[0] + a.u[0] * k, a.o[1] + a.u[1] * k];
    return Math.hypot(to[0] - x, to[1] - y) <= reach ? to : null;
  };
  const onEdge = (main: Guide | undefined): { at: Vec3; far: number } | null => {
    let met: { at: Vec3; far: number } | null = null;
    for (const [a, b] of sides) {
      const [ax, ay] = view.project(a), [bx, by] = view.project(b), ex = bx - ax, ey = by - ay;
      let f: number, far: number;
      if (main) { // (where the direction runs into the edge)
        const det = main.u[0] * -ey + main.u[1] * ex;
        if (Math.abs(det) < 1e-9) continue;
        const k = ((ax - main.o[0]) * -ey + (ay - main.o[1]) * ex) / det;
        f = (main.u[0] * (ay - main.o[1]) - main.u[1] * (ax - main.o[0])) / det;
        if (f < 0 || f > 1) continue;
        far = Math.hypot(main.o[0] + main.u[0] * k - x, main.o[1] + main.u[1] * k - y);
      } else {
        f = Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey || 1)));
        far = Math.hypot(ax + ex * f - x, ay + ey * f - y);
      }
      const at = add(a, scale(sub(b, a), f));
      if (far <= reach && (!met || far < met.far) && seen(at)) met = { at, far };
    }
    return met;
  };
  const taken = (main: Guide, to: [number, number], others: Guide[], kind: SnapKind): Snap | null => {
    const at = onPart(to[0], to[1]);
    return at ? { at, kind, ...(main.tag ? { tag: main.tag } : {}), ...(main.ref ? { ref: main.ref } : {}), from: [main.from, ...others.map((g) => g.from)] } : null;
  };
  const along = (g: Guide): [number, number] => { const k = (x - g.o[0]) * g.u[0] + (y - g.o[1]) * g.u[1]; return [g.o[0] + g.u[0] * k, g.o[1] + g.u[1] * k]; };
  const main = way ?? level[0];
  if (main) {
    for (const g of level) { if (g === main) continue; const to = meet(main, g); if (to) { const got = taken(main, to, [g], "angle"); if (got) return got; } }
  }
  if (way) {
    const met = onEdge(way);
    if (met) return { at: met.at, kind: "edge", ...(way.tag ? { tag: way.tag } : {}), ...(way.ref ? { ref: way.ref } : {}), from: [way.from] };
    const got = taken(way, along(way), [], "angle");
    if (got) return got;
  }
  const edge = onEdge(undefined);
  if (edge) return { at: edge.at, kind: "edge" };
  if (level[0]) { const got = taken(level[0], along(level[0]), [], "angle"); if (got) return got; }
  return free();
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

/** A line being drawn: its points, and the way the cut goes once the second is down. */
export interface Pen { pts: Vec3[]; d: Vec3 | null; /** the way each side was looked at: the first one's, unless the view was turned right away from it */ ds?: Vec3[] }
export interface Line { pts: Vec3[]; d: Vec3; closed: boolean; ds?: Vec3[] }
export interface Penned { pen: Pen | null; /** the line that was ended */ done?: Line; /** why the point was not taken */ refused?: string }

/** The way looked: along an axis where the view is within two degrees of one. */
export function wayOf(forward: Vec3): Vec3 {
  const a = forward.findIndex((v) => Math.abs(v) > 0.9994);
  return a < 0 ? forward : ([0, 1, 2].map((k) => (k === a ? Math.sign(forward[a]!) : 0)) as unknown as Vec3);
}
export const samePoint = (a: Vec3, b: Vec3): boolean => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 0.01;

/**
 * Whether a point of the part is seen from here, and not hidden behind it. The triangles are sorted once into squares of the screen, so that each point is tried against those in front of it alone.
 */
export function seenFrom(pic: Picture, view: Looking): (p: Vec3) => boolean {
  const t = triangles(pic), cell = 24, grid = new Map<string, number[]>(), wide: number[] = [], near = 0.5 + size(pic) * 0.004;
  for (let i = 0; i < t.length; i += 3) {
    const a = view.project(t[i]!), b = view.project(t[i + 1]!), c = view.project(t[i + 2]!);
    const x0 = Math.floor(Math.min(a[0], b[0], c[0]) / cell), x1 = Math.floor(Math.max(a[0], b[0], c[0]) / cell);
    const y0 = Math.floor(Math.min(a[1], b[1], c[1]) / cell), y1 = Math.floor(Math.max(a[1], b[1], c[1]) / cell);
    if (!((x1 - x0 + 1) * (y1 - y0 + 1) <= 200)) { wide.push(i); continue; }
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) { const key = `${x},${y}`, list = grid.get(key); if (list) list.push(i); else grid.set(key, [i]); }
  }
  return (p) => {
    const [px, py] = view.project(p), r = view.ray(px, py), far = dot(sub(p, r.o), r.d) - near;
    const hides = (i: number): boolean => {
      const a = t[i]!, e1 = sub(t[i + 1]!, a), e2 = sub(t[i + 2]!, a), q = cross(r.d, e2), det = dot(e1, q);
      if (Math.abs(det) < 1e-12) return false;
      const s = sub(r.o, a), u = dot(s, q) / det;
      if (u < 0 || u > 1) return false;
      const w = cross(s, e1), v = dot(r.d, w) / det;
      if (v < 0 || u + v > 1) return false;
      const at = dot(e2, w) / det;
      return at > 0 && at < far;
    };
    return !wide.some(hides) && !(grid.get(`${Math.floor(px / cell)},${Math.floor(py / cell)}`) ?? []).some(hides);
  };
}

const TURNED = Math.cos(Math.PI / 6);
/** The way a side is looked at: the line's first way while the view is within 30 degrees of it, else the way it is now. */
export function sideWay(pen: Pen | null, forward: Vec3): Vec3 {
  const first = pen?.d, now = wayOf(forward);
  return first && dot(first, now) >= TURNED ? first : now;
}
/** Whether the view was turned while the line was drawn: it then goes round the part, and the cut is stretched across it. */
export const goesRound = (ds: readonly Vec3[] | undefined): boolean => !!ds && ds.some((d) => dot(d, ds[0]!) < TURNED);
const CLOSE_IT = "finish on the first dot to close the line";

/** The line ended, where it has a side to it; one that goes round is ended only by closing it. */
export function penEnd(pen: Pen | null, closed = false): Penned {
  if (!pen || !pen.d || pen.pts.length < (closed ? 3 : 2)) return { pen: null };
  if (!closed && goesRound(pen.ds)) return { pen, refused: CLOSE_IT };
  return { pen: null, done: { pts: pen.pts, d: pen.d, closed, ...(pen.ds ? { ds: pen.ds } : {}) } };
}

/** A click at `snap`: the next dot; on the last dot or a double click the line ends, on the first it closes. */
export function penClick(pen: Pen | null, snap: Snap | null, forward: Vec3, count: number): Penned {
  if (!snap) return count >= 2 ? penEnd(pen) : { pen };
  const pts = pen?.pts ?? [], last = pts.at(-1);
  if (!last) return { pen: { pts: [snap.at], d: null, ds: [] } };
  if (count >= 2 || samePoint(snap.at, last)) return penEnd(pen);
  const way = sideWay(pen, forward), ds = [...(pen!.ds ?? []), way], d = pen!.d ?? way;
  if (pts.length >= 3 && samePoint(snap.at, pts[0]!)) return penEnd({ pts, d, ds }, true);
  if (runsAway(last, snap.at, way)) return { pen, refused: "turn the view: that line runs away from you" };
  return { pen: { pts: [...pts, snap.at], d, ds } };
}
export const penBack = (pen: Pen): Pen | null => (pen.pts.length > 1 ? { pts: pen.pts.slice(0, -1), d: pen.pts.length > 2 ? pen.d : null, ds: (pen.ds ?? []).slice(0, pen.pts.length - 2) } : null);

interface On { at: Vec3; n: Vec3 }
const paths = new WeakMap<object, Map<string, On[] | null>>();
/**
 * The line across the surface from one dot to another, as seen along `d`: the shortest way over the part in the flat of that view (the side facing the person before the far side), each point with the way out of
 * the surface there. Null where the two are not joined by the surface.
 */
export function pathOn(pic: Picture, from: Vec3, to: Vec3, d: Vec3): On[] | null {
  const s = side(from, to, d);
  if (!s) return null;
  let mine = paths.get(pic.mesh);
  if (!mine) paths.set(pic.mesh, (mine = new Map()));
  const key = JSON.stringify([from, to, d, pic.box.min]);
  const known = mine.get(key);
  if (known !== undefined) return known;
  const t = triangles(pic), nodes: Vec3[] = [], cells = new Map<string, number>(), links: { to: number; cost: number; n: Vec3 }[][] = [], cuts: { a: number; b: number; n: Vec3 }[] = [];
  const node = (p: Vec3): number => {
    const c = p.map((v) => Math.round(v / 0.02));
    for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) { const n = cells.get(`${c[0]! + x},${c[1]! + y},${c[2]! + z}`); if (n !== undefined && Math.hypot(...sub(nodes[n]!, p)) < 0.03) return n; }
    cells.set(c.join(), nodes.length); links.push([]);
    return nodes.push(p) - 1;
  };
  const link = (a: number, b: number, n: Vec3): void => {
    const cost = Math.hypot(...sub(nodes[a]!, nodes[b]!)) * (dot(n, d) > 0.01 ? 4 : 1); // (the far side only where there is no near way)
    links[a]!.push({ to: b, cost, n }); links[b]!.push({ to: a, cost, n });
  };
  for (let i = 0; i < t.length; i += 3) {
    const h = [0, 1, 2].map((j) => dot(sub(t[i + j]!, from), s.n));
    const cut: Vec3[] = [];
    for (let j = 0; j < 3; j++) { const a = h[j]!, b = h[(j + 1) % 3]!; if ((a >= 0 && b < 0) || (a < 0 && b >= 0)) cut.push(add(t[i + j]!, scale(sub(t[i + ((j + 1) % 3)]!, t[i + j]!), a / (a - b)))); }
    if (cut.length !== 2) continue;
    const n = normalize(cross(sub(t[i + 1]!, t[i]!), sub(t[i + 2]!, t[i]!))), a = node(cut[0]!), b = node(cut[1]!);
    if (a === b) continue;
    link(a, b, n); cuts.push({ a, b, n });
  }
  const put = (p: Vec3): number => {
    let best: { c: (typeof cuts)[number]; far: number } | null = null;
    for (const c of cuts) {
      const a = nodes[c.a]!, run = sub(nodes[c.b]!, a), f = Math.max(0, Math.min(1, dot(sub(p, a), run) / dot(run, run))), far = Math.hypot(...sub(add(a, scale(run, f)), p)) + (dot(c.n, d) > 0.01 ? 0.01 : 0);
      if (!best || far < best.far) best = { c, far };
    }
    if (!best || best.far > 1 + size(pic) * 0.01) return -1;
    nodes.push(p); links.push([]);
    const me = nodes.length - 1;
    link(me, best.c.a, best.c.n); link(me, best.c.b, best.c.n);
    return me;
  };
  const start = put(from), end = put(to);
  let out: On[] | null = null;
  if (start >= 0 && end >= 0) {
    const cost = nodes.map(() => Infinity), back: ({ from: number; n: Vec3 } | null)[] = nodes.map(() => null), open = new Set([start]);
    cost[start] = 0;
    while (open.size) {
      let at = -1;
      for (const k of open) if (at < 0 || cost[k]! < cost[at]!) at = k;
      if (at === end) break;
      open.delete(at);
      for (const l of links[at]!) if (cost[at]! + l.cost < cost[l.to]!) { cost[l.to] = cost[at]! + l.cost; back[l.to] = { from: at, n: l.n }; open.add(l.to); }
    }
    if (back[end]) {
      out = [];
      for (let k = end; k !== start; k = back[k]!.from) out.push({ at: nodes[k]!, n: back[k]!.n });
      out.push({ at: nodes[start]!, n: out.at(-1)!.n });
      out.reverse();
    }
  }
  if (mine.size > 400) mine.clear();
  mine.set(key, out);
  return out;
}

/** Fewer points for the same line, to within `tol`. */
function thin(pts: Vec3[], tol: number): Vec3[] {
  if (pts.length < 3) return pts;
  const a = pts[0]!, run = sub(pts[pts.length - 1]!, a), long = dot(run, run);
  let far = 0, at = 0;
  for (let i = 1; i < pts.length - 1; i++) { const f = long ? Math.max(0, Math.min(1, dot(sub(pts[i]!, a), run) / long)) : 0, d = Math.hypot(...sub(pts[i]!, add(a, scale(run, f)))); if (d > far) { far = d; at = i; } }
  return far <= tol ? [a, pts[pts.length - 1]!] : [...thin(pts.slice(0, at + 1), tol).slice(0, -1), ...thin(pts.slice(at), tol)];
}

/**
 * The rim the cut is stretched across, of a line drawn round the part: the line on the surface, moved out of the part by a hair so that the cut goes right through the skin, and laid flat where it is nearly so.
 */
function rimOf(pic: Picture, line: Line): { loop: Vec3[]; n?: Vec3 } | null {
  const all: On[] = [];
  for (let k = 0; k < line.pts.length; k++) {
    const way = pathOn(pic, line.pts[k]!, line.pts[(k + 1) % line.pts.length]!, line.ds![k]!);
    if (!way) return null;
    all.push(...way);
  }
  const out: Vec3[] = [];
  for (let i = 0; i < all.length; ) {
    let j = i;
    const faces: Vec3[] = [];
    for (; j < all.length && samePoint(all[j]!.at, all[i]!.at); j++) if (!faces.some((f) => dot(f, all[j]!.n) > 0.99)) faces.push(all[j]!.n);
    for (const f of i === 0 ? [all.at(-1)!.n] : []) if (!faces.some((g) => dot(g, f) > 0.99)) faces.push(f);
    let push: Vec3 = [0, 0, 0]; // (out of every face that meets there)
    for (let n = 0; n < 8; n++) for (const f of faces) { const short = 1 - dot(push, f); if (short > 0) push = add(push, scale(f, short)); }
    const p = add(all[i]!.at, scale(push, 0.6));
    if (!out.length || Math.hypot(...sub(p, out.at(-1)!)) > 0.05) out.push(p);
    i = j;
  }
  if (out.length > 1 && Math.hypot(...sub(out[0]!, out.at(-1)!)) <= 0.05) out.pop();
  if (out.length < 3) return null;
  const mid = scale(out.reduce((a, p) => add(a, p), [0, 0, 0] as Vec3), 1 / out.length);
  const normal = normalize(out.reduce((a, p, i) => add(a, cross(sub(p, mid), sub(out[(i + 1) % out.length]!, mid))), [0, 0, 0] as Vec3));
  const on = all.map((q) => q.at), at = scale(on.reduce((a, p) => add(a, p), [0, 0, 0] as Vec3), 1 / on.length); // (the flat is through the line drawn, not the rim moved out of it)
  const flat = on.every((p) => Math.abs(dot(sub(p, at), normal)) <= Math.max(1, size(pic) * 0.005));
  const loop = thin([...out, out[0]!], 0.15).slice(0, -1);
  return flat ? { loop: loop.map((p) => sub(p, scale(normal, dot(sub(p, at), normal)))), n: normal } : { loop };
}

/** The dot under the pointer, by its place in the list, or -1. */
export function dotAt(view: Looking, dots: readonly Vec3[], x: number, y: number): number {
  let best = -1, far = 11;
  dots.forEach((p, i) => { const [px, py] = view.project(p), d = Math.hypot(px - x, py - y); if (d < far) { far = d; best = i; } });
  return best;
}

/** The line as it is kept; null where one drawn round the part cannot follow the surface. */
export function strokeOf(pic: Picture, line: Line): Stroke | null {
  const low = pic.box.min, near = (p: Vec3): Vec3 => [p[0] - low[0]!, p[1] - low[1]!, p[2] - low[2]!];
  if (line.closed && goesRound(line.ds)) {
    const rim = rimOf(pic, line);
    return rim && { d: line.d, p: line.pts.map(near), c: true, ds: line.ds!, loop: rim.loop.map(near), ...(rim.n ? { n: rim.n } : {}) };
  }
  return { d: line.d, p: line.pts.map(near), ...(line.closed ? { c: true } : { e: endsOf(pic, line.pts, line.d) }) };
}
export const lineOf = (stroke: Stroke, low: readonly number[]): Line => ({ pts: stroke.p.map((p): Vec3 => [p[0] + low[0]!, p[1] + low[1]!, p[2] + low[2]!]), d: stroke.d, closed: !!stroke.c, ...(stroke.ds ? { ds: stroke.ds } : {}) });

/** A line that goes round, side by side on the surface, as pairs of points. */
function over(pic: Picture, pts: readonly Vec3[], ds: readonly Vec3[]): Vec3[] {
  const out: Vec3[] = [];
  ds.forEach((d, k) => { const way = pathOn(pic, pts[k]!, pts[(k + 1) % pts.length]!, d); if (way) for (let i = 1; i < way.length; i++) out.push(way[i - 1]!.at, way[i]!.at); });
  return out;
}

const traces = new WeakMap<object, Map<string, Vec3[]>>();
/** The lines as a sketch's are drawn (`Preview`): each where it meets the surface, its dots, the line being drawn and on to the pointer, and the dashed lines to what that lines up with. */
export function previewLines(pic: Picture, lines: readonly Line[], pen: Pen | null, snap: Snap | null, forward: Vec3, view: Looking): Preview {
  let mine = traces.get(pic.mesh);
  if (!mine) traces.set(pic.mesh, (mine = new Map()));
  const segments: Vec3[] = [], dots: Vec3[] = [], put = (list: readonly Vec3[]): void => { for (const p of list) segments.push(p); };
  for (const line of lines) {
    const key = JSON.stringify([line, pic.box.min]);
    let t = mine.get(key);
    if (!t) { if (mine.size > 400) mine.clear(); mine.set(key, (t = goesRound(line.ds) ? over(pic, line.pts, line.ds!) : traceOf(pic, line.pts, line.d, line.closed))); }
    put(t);
    dots.push(...line.pts);
  }
  const pts = pen?.pts ?? [], last = pts.at(-1), way = sideWay(pen, forward);
  const to = last && snap && !samePoint(last, snap.at) ? snap.at : null;
  const ds = [...(pen?.ds ?? []), ...(to ? [way] : [])], all = to ? [...pts, to] : pts;
  if (goesRound(ds)) put(over(pic, all, ds.slice(0, all.length - 1)));
  else {
    if (pts.length > 1) put(traceOf(pic, pts, pen!.d!, false));
    if (to) put(traceOf(pic, [last!, to], way, false));
  }
  dots.push(...pts);
  // only what is seen is drawn: the cut goes on through the part, its line on the far side is shown when the view is turned to it
  const seen = seenFrom(pic, view), front: Vec3[] = [], step = size(pic) / 60;
  for (let i = 0; i + 1 < segments.length; i += 2) {
    const a = segments[i]!, run = sub(segments[i + 1]!, a), n = Math.max(1, Math.min(60, Math.ceil(Math.hypot(...run) / step)));
    for (let k = 0; k < n; k++) if (seen(add(a, scale(run, (k + 0.5) / n)))) front.push(add(a, scale(run, k / n)), add(a, scale(run, (k + 1) / n)));
  }
  const pairs = (list: readonly Vec3[]): [Vec3, Vec3][] => Array.from({ length: list.length / 2 }, (_, i): [Vec3, Vec3] => [list[2 * i]!, list[2 * i + 1]!]);
  return { segments: pairs(front), points: dots.filter(seen), guides: pairs([...(snap?.from ?? []).flatMap((p) => [p, snap!.at]), ...(snap?.ref ?? [])]), circle: null, cursor: snap?.at ?? null };
}
