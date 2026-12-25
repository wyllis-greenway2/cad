// Regions (`in_178`, `in_183`): lines, arcs and circles drawn on one plane that cross, touch or end on each other cut the plane into pieces, and each piece is a face of its own.
// The drawing is split at every crossing and every place where an end of one curve lies on another, and the faces are found by walking round what is left.
// The pieces and the crossing points are derived parts (`derived`: made when the faces are, never saved, not picked), so a face is a loop of ordinary parts and an extrude names them like any other.
import type { Ref } from "../shared/ref.ts";
import { ref as mkRef } from "../shared/ref.ts";
import type { Vec3 } from "../math/vec.ts";
import { sub, dot } from "../math/vec.ts";
import type { Lookup, Face, Part, Line, Corner, Plane, Circle, ExactSide } from "./part.ts";
import { exactAt, exactPiece } from "./exactside.ts";
import { pointOf, normalOfPlane, loopPoints, isConstruction } from "./part.ts";
import type { Scene } from "./scene.ts";
import { figureRefs, usesFigures } from "./scene.ts";

export type V2 = [number, number];
export type Curve =
  | { k: "seg"; ref: Ref; a: Ref; b: Ref; p: V2; q: V2 }
  | { k: "arc"; ref: Ref; a: Ref; b: Ref; centre: Ref; c: V2; r: number; a0: number; sweep: number; p: V2; q: V2 }
  | { k: "circle"; ref: Ref; centre: Ref; c: V2; r: number }
  /** an exact side (`Line.exact`, `dec_sketch_exact_curve` stage 3): `at(tau)` is the point of the curve from its first end (0) to its last (1), in the plane's own coordinates */
  | { k: "exact"; ref: Ref; a: Ref; b: Ref; p: V2; q: V2; side: ExactSide; at: (tau: number) => V2 };
interface Node { ref: Ref; at: V2; part?: Corner }
interface Piece { curve: Curve; from: Ref; to: Ref; ref: Ref; arc: boolean; ccw: boolean; whole: boolean; /** an exact curve: where along it the piece begins and ends */ t0?: number; t1?: number }
interface Half { from: Ref; to: Ref; piece: Piece; dir: number; twin: number; /** which way it curves as it leaves (1/radius turning left, minus turning right, 0 straight): told apart when two leave a point the same way, as a line does where it is tangent to a circle */ curv: number }

const TOL = 1e-4;
export const TAU = 2 * Math.PI;
export const mod = (x: number) => ((x % TAU) + TAU) % TAU;
export const dist = (a: V2, b: V2) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export const ang = (c: V2, p: V2) => Math.atan2(p[1] - c[1], p[0] - c[0]);

/** Where along the curve a point is (0 to 1 for a side or an arc, the angle for a circle), or null if it is not on it. */
export function along(cu: Curve, pt: V2): number | null {
  if (cu.k === "seg") {
    const d: V2 = [cu.q[0] - cu.p[0], cu.q[1] - cu.p[1]];
    const len2 = d[0] * d[0] + d[1] * d[1];
    if (len2 < 1e-18) return null;
    const t = ((pt[0] - cu.p[0]) * d[0] + (pt[1] - cu.p[1]) * d[1]) / len2;
    const foot: V2 = [cu.p[0] + d[0] * t, cu.p[1] + d[1] * t];
    return dist(foot, pt) <= TOL && t >= -TOL / Math.sqrt(len2) && t <= 1 + TOL / Math.sqrt(len2) ? Math.min(1, Math.max(0, t)) : null;
  }
  if (cu.k === "exact") return alongExact(cu, pt);
  if (Math.abs(dist(cu.c, pt) - cu.r) > TOL) return null;
  if (cu.k === "circle") return mod(ang(cu.c, pt));
  const turn = cu.sweep > 0 ? mod(ang(cu.c, pt) - cu.a0) : mod(cu.a0 - ang(cu.c, pt));
  const e = TOL / cu.r;
  const d = turn > TAU - e ? turn - TAU : turn; // (just before the start is the start)
  const f = d / Math.abs(cu.sweep);
  const slack = e / Math.abs(cu.sweep);
  return f >= -slack && f <= 1 + slack ? Math.min(1, Math.max(0, f)) : null;
}

/** a curve that is a line, an arc or a circle */
type Plain = Exclude<Curve, { k: "exact" }>;
/** Where along an exact curve a point is (0 to 1, from its first end), or null if it is not on it: the nearest of 256 places on it, then the exact curve closed in on that place. */
function alongExact(cu: Extract<Curve, { k: "exact" }>, pt: V2): number | null {
  const N = 256;
  let best = 0, bd = Infinity;
  for (let i = 0; i <= N; i++) { const d = dist(cu.at(i / N), pt); if (d < bd) { bd = d; best = i; } }
  let [lo, hi] = [Math.max(0, (best - 1) / N), Math.min(1, (best + 1) / N)];
  const g = (t: number) => dist(cu.at(t), pt);
  const phi = (Math.sqrt(5) - 1) / 2;
  for (let it = 0; it < 70; it++) { // (golden section on the distance: a curve is not far from a straight line this close)
    const [m1, m2] = [hi - phi * (hi - lo), lo + phi * (hi - lo)];
    if (g(m1) < g(m2)) hi = m2; else lo = m1;
  }
  const t = (lo + hi) / 2;
  return g(t) <= TOL ? Math.min(1, Math.max(0, t)) : null;
}
/** The places where an exact curve crosses another curve (taken as a whole line or circle, as `meet` does): a change of side found on 256 places along it, then closed in by halving on the exact curve. Two exact curves are not met yet. */
function meetExact(x: Extract<Curve, { k: "exact" }>, y0: Curve): V2[] {
  if (y0.k === "exact") return [];
  const y: Plain = y0;
  const f = (q: V2): number => {
    if (y.k === "seg") { const d: V2 = [y.q[0] - y.p[0], y.q[1] - y.p[1]]; return (d[0] * (q[1] - y.p[1]) - d[1] * (q[0] - y.p[0])) / (Math.hypot(d[0], d[1]) || 1); }
    return dist(q, y.c) - y.r;
  };
  const N = 256, out: V2[] = [];
  let [t0, f0] = [0, f(x.at(0))];
  for (let i = 1; i <= N; i++) {
    const [t1, f1] = [i / N, f(x.at(i / N))];
    if (f0 === 0 && i === 1) out.push(x.at(0));
    if ((f0 < 0 && f1 > 0) || (f0 > 0 && f1 < 0)) {
      let [lo, hi, flo] = [t0, t1, f0];
      for (let it = 0; it < 60; it++) { const m = (lo + hi) / 2, fm = f(x.at(m)); if ((fm < 0) === (flo < 0) && fm !== 0) { lo = m; flo = fm; } else hi = m; }
      out.push(x.at((lo + hi) / 2));
    } else if (f1 === 0 && i < N) out.push(x.at(t1));
    [t0, f0] = [t1, f1];
  }
  return out;
}

/** The points where two curves meet (as whole lines and circles; `along` then says which of them are on the real curves). */
export function meet(x0: Curve, y0: Curve): V2[] {
  if (x0.k === "exact") return meetExact(x0, y0);
  if (y0.k === "exact") return meetExact(y0, x0);
  const [x, y]: [Plain, Plain] = [x0, y0];
  const line = (c: Curve): c is Extract<Curve, { k: "seg" }> => c.k === "seg";
  if (line(x) && line(y)) {
    const d1: V2 = [x.q[0] - x.p[0], x.q[1] - x.p[1]];
    const d2: V2 = [y.q[0] - y.p[0], y.q[1] - y.p[1]];
    const den = d1[0] * d2[1] - d1[1] * d2[0];
    if (Math.abs(den) < 1e-12) return [];
    const t = ((y.p[0] - x.p[0]) * d2[1] - (y.p[1] - x.p[1]) * d2[0]) / den;
    return [[x.p[0] + d1[0] * t, x.p[1] + d1[1] * t]];
  }
  if (line(x) !== line(y)) {
    const s = (line(x) ? x : y) as Extract<Curve, { k: "seg" }>;
    const c = (line(x) ? y : x) as Exclude<Plain, { k: "seg" }>;
    const d: V2 = [s.q[0] - s.p[0], s.q[1] - s.p[1]];
    const len = Math.hypot(d[0], d[1]);
    if (len < 1e-9) return [];
    // by distances, not by the discriminant: a line made tangent by the solver is a hair off exactly tangent, and must still touch (it is tangent within the tolerance, not "no intersection")
    const t0 = ((c.c[0] - s.p[0]) * d[0] + (c.c[1] - s.p[1]) * d[1]) / (len * len); // the foot of the centre on the line
    const foot: V2 = [s.p[0] + d[0] * t0, s.p[1] + d[1] * t0];
    const h = Math.hypot(foot[0] - c.c[0], foot[1] - c.c[1]);
    if (h > c.r + TOL) return [];
    if (h >= c.r - TOL) return [foot];
    const half = Math.sqrt(c.r * c.r - h * h) / len;
    return [[foot[0] - d[0] * half, foot[1] - d[1] * half], [foot[0] + d[0] * half, foot[1] + d[1] * half]];
  }
  const [a, b] = [x as Exclude<Plain, { k: "seg" }>, y as Exclude<Plain, { k: "seg" }>];
  const D = dist(a.c, b.c);
  if (D < 1e-9 || D > a.r + b.r + TOL || D < Math.abs(a.r - b.r) - TOL) return [];
  const l = (a.r * a.r - b.r * b.r + D * D) / (2 * D);
  const h = Math.sqrt(Math.max(0, a.r * a.r - l * l));
  const m: V2 = [a.c[0] + ((b.c[0] - a.c[0]) * l) / D, a.c[1] + ((b.c[1] - a.c[1]) * l) / D];
  const n: V2 = [-(b.c[1] - a.c[1]) / D, (b.c[0] - a.c[0]) / D];
  return h < 1e-9 ? [m] : [[m[0] + n[0] * h, m[1] + n[1] * h], [m[0] - n[0] * h, m[1] - n[1] * h]];
}

/** The curves drawn on a plane (sides, arcs, circles), in the plane's own coordinates; what is in `spent` is left out. */
export function curvesOn(s: Scene, plRef: Ref, spent: ReadonlySet<Ref> = new Set(), withBody = false, withExact = false, /** construction geometry too (Trim cuts at it and can cut it); the profiles leave it out (`dec_feature_construction_geometry`) */ withConstruction = false): { curves: Curve[]; pl: Plane; flat: (q: Vec3) => V2; /** the centres of the body's arcs, as parts of their own (the pieces of an arc name their centre) */ extra: Map<Ref, Part> } | null {
  const get: Lookup = (r) => s.parts[r];
  const pl = get(plRef);
  if (!pl || pl.kind !== "plane") return null;
  const n = normalOfPlane(pl);
  const flat = (q: Vec3): V2 => [dot(sub(q, pl.at), pl.u), dot(sub(q, pl.at), pl.v)];
  const pos = (r: Ref): V2 | null => { const q = pointOf(get, r); return q && Math.abs(dot(sub(q, pl.at), n)) < 1e-6 ? flat(q) : null; };
  // the curves
  const curves: Curve[] = [];
  for (const p of Object.values(s.parts)) {
    if (p.origin !== "drawn" || p.plane !== plRef || spent.has(p.ref)) continue;
    if (!withConstruction && isConstruction(p)) continue; // (a construction line crosses a figure without cutting it in two, and closes nothing)
    if (p.kind === "circle") {
      const c = pos(p.center);
      if (c && p.radius > TOL) curves.push({ k: "circle", ref: p.ref, centre: p.center, c, r: p.radius });
    } else if (p.kind === "line" && p.exact && withExact && !p.derived && !p.center && !p.bulge && !p.spline) { // (an exact side cuts what it crosses, and is cut: its crossings are found on the exact curve, `dec_sketch_exact_curve` stage 3)
      const [a, b] = [pos(p.a), pos(p.b)];
      if (!a || !b || p.a === p.b || dist(a, b) < TOL) continue;
      const d: V2 = [b[0] - a[0], b[1] - a[1]];
      const side = p.exact;
      curves.push({ k: "exact", ref: p.ref, a: p.a, b: p.b, p: a, q: b, side, at: (tau) => { const [t, u] = exactAt(side, tau); return [a[0] + t * d[0] - u * d[1], a[1] + t * d[1] + u * d[0]]; } });
    } else if (p.kind === "line" && !p.derived && !p.bulge && !p.spline && !p.exact) { // (a spline does not cut the shapes it crosses, yet: `dec_spline_and_cams`)
      const [a, b] = [pos(p.a), pos(p.b)];
      if (!a || !b || p.a === p.b) continue;
      if (!p.center) { curves.push({ k: "seg", ref: p.ref, a: p.a, b: p.b, p: a, q: b }); continue; }
      const c = pos(p.center);
      if (!c) continue;
      const [a0, a1] = [ang(c, a), ang(c, b)];
      const sweep = p.ccw === false ? -mod(a0 - a1) : mod(a1 - a0);
      if (Math.abs(sweep) < 1e-9) continue;
      curves.push({ k: "arc", ref: p.ref, a: p.a, b: p.b, centre: p.center, c, r: dist(c, a), a0, sweep, p: a, q: b });
    }
  }
  // a sketch on a face of the body: the edges of the body that lie in the plane are lines like any other (`in_1338`), so what is drawn across the face cuts it into faces up to its edge
  const extra = new Map<Ref, Part>();
  const bodyCurves: Curve[] = [];
  if (withBody) {
    for (const p of Object.values(s.parts)) {
      if (p.kind === "line" && p.origin === "body" && p.exact && withExact && !spent.has(p.ref)) { // (a curve of the cut: one exact side, `dec_sketch_exact_curve` stage 6)
        const [a, b] = [pos(p.a), pos(p.b)];
        if (!a || !b || dist(a, b) < TOL) continue;
        const d: V2 = [b[0] - a[0], b[1] - a[1]], side = p.exact;
        bodyCurves.push({ k: "exact", ref: p.ref, a: p.a, b: p.b, p: a, q: b, side, at: (tau) => { const [t, u] = exactAt(side, tau); return [a[0] + t * d[0] - u * d[1], a[1] + t * d[1] + u * d[0]]; } });
        continue;
      }
      if (p.kind !== "line" || p.origin !== "body" || spent.has(p.ref) || p.path || p.spline || p.bulge) continue;
      const [a, b] = [pos(p.a), pos(p.b)];
      if (!a || !b) continue;
      if (!p.circle) { if (p.a !== p.b && dist(a, b) > TOL) bodyCurves.push({ k: "seg", ref: p.ref, a: p.a, b: p.b, p: a, q: b }); continue; }
      const rim = { center: p.circle.exact?.center ?? p.circle.center, radius: p.circle.exact?.radius ?? p.circle.radius }; // (the circle as the kernel has it, not rounded to a ten-thousandth: a figure closed on a rim meets it, `in_2243`)
      const cen = flat(rim.center);
      if (Math.abs(dot(sub(rim.center, pl.at), n)) > 1e-6 || Math.abs(Math.abs(dot(p.circle.normal, n)) - 1) > 1e-6) continue; // (a round edge that is not across this plane's facing)
      const centre = mkRef(`d/rimc@${p.ref.slice(2)}`);
      extra.set(centre, { origin: "drawn", movable: false, plane: plRef, derived: true, ref: centre, kind: "corner", at: rim.center } as Corner);
      if (p.a === p.b || dist(a, b) < TOL) { bodyCurves.push({ k: "circle", ref: p.ref, centre, c: cen, r: rim.radius }); continue; }
      const mid = p.mid ? flat(p.mid) : null;
      if (!mid) continue;
      const [a0, a1] = [ang(cen, a), ang(cen, b)];
      const ccw = mod(ang(cen, mid) - a0) < mod(a1 - a0);
      bodyCurves.push({ k: "arc", ref: p.ref, a: p.a, b: p.b, centre, c: cen, r: rim.radius, a0, sweep: ccw ? mod(a1 - a0) : -mod(a0 - a1), p: a, q: b });
    }
  }
  // a plane of the world that a body stands on (the base of an extruded circle) is cut by the body's round edges only where a line drawn on it really crosses one (a line across the base cuts it into pieces up to the rim, `in_1359`);
  // a curve that meets an edge only at an end, or lies along it (a circle drawn over the one that was extruded), leaves the drawing as it was
  const interior = (c: Curve, q: V2): boolean => { const t = along(c, q); return t !== null && (c.k === "circle" || (t > 1e-6 && t < 1 - 1e-6)); };
  if (bodyCurves.length && (pl.onBody || curves.some((c) => bodyCurves.some((b) => meet(c, b).some((q) => interior(c, q) && interior(b, q)))))) curves.push(...bodyCurves);
  curves.sort((x, y) => (x.ref < y.ref ? -1 : 1));
  return { curves, pl, flat, extra };
}

/** the box of an exact curve (a little wider than its samples, which are a hair inside it) */
function exactBox(c: Extract<Curve, { k: "exact" }>): [number, number, number, number] {
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (let i = 0; i <= 128; i++) { const q = c.at(i / 128); x0 = Math.min(x0, q[0]); y0 = Math.min(y0, q[1]); x1 = Math.max(x1, q[0]); y1 = Math.max(y1, q[1]); }
  const pad = 2 * TOL + 2e-3 * Math.max(x1 - x0, y1 - y0);
  return [x0 - pad, y0 - pad, x1 + pad, y1 + pad];
}
/** how far along an exact curve a place is nudged to see which way it leaves a node, and how it bends there */
const NUDGE = 1e-4;
/** The way an exact piece leaves a node (the angle of its tangent) and how it bends there (1/radius, turning left positive), walking from `t` towards `to`. */
function leaving(cu: Extract<Curve, { k: "exact" }>, t: number, to: number): { dir: number; curv: number } {
  const h = (to - t) * NUDGE;
  const [p0, p1, p2] = [cu.at(t), cu.at(t + h), cu.at(t + 2 * h)];
  const [u, v, w] = [dist(p0, p1), dist(p1, p2), dist(p0, p2)];
  const cross = (p1[0] - p0[0]) * (p2[1] - p1[1]) - (p1[1] - p0[1]) * (p2[0] - p1[0]);
  return { dir: Math.atan2(p1[1] - p0[1], p1[0] - p0[0]), curv: u * v * w > 1e-30 ? (2 * cross) / (u * v * w) : 0 };
}

/** A round edge of the body that lies in a plane drawn on, with nothing drawn across it (a hole's mouth): the circle and its centre as parts of their own, made into a face only where a drawn figure round it makes it a hole (`derivedFaces`, `in_2088`). */
export interface Rim { plane: Ref; circle: Circle; centre: Corner }
/** A closed outline of the body's own edges on a sketch's plane that nothing drawn touches: a boundary of the drawing where it goes round a drawn figure or lies inside one (`loops.ts`). */
export interface Outline { plane: Ref; lines: Ref[] }
export interface Regions { faces: Face[]; parts: Part[]; taken: Set<Ref>; rims: Rim[]; outlines: Outline[]; spent: ReadonlySet<Ref> }

/** The faces of the plane's drawing wherever the curves cross, touch or end on each other (anything that is not just separate closed shapes). */
export function regionsOf(s: Scene): Regions {
  let materialOf: Map<Ref, [V2, V2, V2][] | null> | undefined;
  const res: Regions = { faces: [], parts: [], taken: new Set(), rims: [], outlines: [], spent: new Set() };
  // what an extrude has used up is out of the drawing: a new circle drawn over a circle that was extruded is not cut by it
  // (a piece of a cut shape is made of sides that other pieces still use: such a step says `cut`, or names derived parts; its circles are still used up)
  const spent = new Set<Ref>(s.steps.flatMap((st) => {
    if (!usesFigures(st)) return [];
    const refs = figureRefs(st);
    const cut = st.params.cut !== undefined || refs.some((r) => r.includes("@"));
    return cut ? refs.filter((r) => s.parts[r]?.kind === "circle") : refs;
  }));
  res.spent = spent;
  // a circle that only touches a side (a line tangent to it) still marks the touching point once it is used up (a hole of the piece beside that side, or extruded itself in a later step): a step that names the side's
  // pieces by that point must find them when it is made again
  const stillMarks = new Set<Ref>();
  const marked = s.steps.flatMap((st) => (usesFigures(st) ? figureRefs(st).filter((r) => r.includes("@x@")) : []));
  if (marked.length) for (const c of spent) if (s.parts[c]?.kind === "circle" && marked.some((r) => r.includes(`@${c.slice(2)}@`))) stillMarks.add(c);
  const cutting = stillMarks.size ? new Set([...spent].filter((r) => !stillMarks.has(r))) : spent;
  // a plane where an extrude of pieces was made before the body's edges cut the drawing (no `rim` in its step) keeps its pieces as they were named: the edges are left out there, or the step would lose its parts (`in_1338`)
  const oldPieces = new Set<Ref>();
  for (const st of s.steps) {
    // (a step marked `rim` that names no edge of the body was made before there was a body: its pieces are named by the drawing's own corners, and with the body's edges let in they are named by the body's
    // vertices, which are the first nodes there: the step finds no figure, and nothing made after it can be made, `in_2063`: "there is no body yet")
    if (!usesFigures(st) || (st.params.rim === "1" && figureRefs(st).some((r) => r.includes("body/")))) continue;
    for (const r of figureRefs(st)) {
      const m = /^d\/(?:seg|arc)@([^@]+)@/.exec(r);
      const src = m ? s.parts[`d/${m[1]}` as Ref] : undefined;
      const pl = src && "plane" in src ? src.plane : null;
      if (pl) oldPieces.add(pl);
    }
  }
  const planes = new Set<Ref>();
  for (const p of Object.values(s.parts)) if ((p.kind === "line" || p.kind === "circle") && p.origin === "drawn" && p.plane && !(p.kind === "line" && p.derived) && !p.construction) planes.add(p.plane);
  for (const plRef of planes) {
    const built = curvesOn(s, plRef, cutting, !oldPieces.has(plRef), true);
    if (!built) continue;
    const { curves, flat, pl, extra } = built;
    if (curves.length < 2) continue;
    // the nodes: the ends of the curves, the places where curves cross, and the places where an end of one lies on another
    const nodes: Node[] = [];
    // (a node is found by the grid cell it is in and the ones round it, not by looking at them all: the first one made that is near enough is the one, as before)
    const grid = new Map<number, number[]>();
    const keyOf = (cx: number, cy: number) => (cx + 16777216) * 134217728 + (cy + 16777216); // (a cell of the grid as one number)
    const nodeAt = (pt: V2, ref?: Ref, make?: () => Corner): Node => {
      const [cx, cy] = [Math.floor(pt[0] / TOL), Math.floor(pt[1] / TOL)];
      let have = -1;
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
        const here = grid.get(keyOf(cx + dx, cy + dy));
        if (here) for (const k of here) if ((have < 0 || k < have) && dist(nodes[k]!.at, pt) <= TOL) have = k;
      }
      if (have >= 0) return nodes[have]!;
      const node: Node = { ref: ref!, at: pt, ...(make ? { part: make() } : {}) };
      const key = keyOf(cx, cy);
      const list = grid.get(key);
      if (list) list.push(nodes.length); else grid.set(key, [nodes.length]);
      nodes.push(node);
      return node;
    };
    const ends = new Map<Ref, V2>();
    for (const c of curves) if (c.k !== "circle") { ends.set(c.a, c.p); ends.set(c.b, c.q); }
    for (const [r, at] of [...ends].sort((x, y) => (x[0] < y[0] ? -1 : 1))) nodeAt(at, r);
    const cuts = new Map<Ref, Map<Ref, number>>(); // curve -> node -> where along it
    const cutAt = (cu: Curve, node: Node, t: number) => { const m = cuts.get(cu.ref) ?? new Map<Ref, number>(); if (!m.has(node.ref)) m.set(node.ref, t); cuts.set(cu.ref, m); };
    for (const c of curves) if (c.k !== "circle") { cutAt(c, nodeAt(c.p), 0); cutAt(c, nodeAt(c.q), 1); }
    // where each curve lies (its box, a little wider than the tolerance): only curves that can reach a node, or each other, are looked at closely
    const box = curves.map((c): [number, number, number, number] => c.k === "exact" ? exactBox(c) : c.k === "seg" ? [Math.min(c.p[0], c.q[0]) - 2 * TOL, Math.min(c.p[1], c.q[1]) - 2 * TOL, Math.max(c.p[0], c.q[0]) + 2 * TOL, Math.max(c.p[1], c.q[1]) + 2 * TOL] : [c.c[0] - c.r - 2 * TOL, c.c[1] - c.r - 2 * TOL, c.c[0] + c.r + 2 * TOL, c.c[1] + c.r + 2 * TOL]);
    // (a grid of the curves' boxes: a node looks only at the curves whose box covers its cell, and the few big ones)
    const size = Math.max(1e-3, 2 * (box.reduce((a, b) => a + Math.max(b[2] - b[0], b[3] - b[1]), 0) / box.length));
    const cells = new Map<number, number[]>();
    const big: number[] = [];
    box.forEach((b, ci) => {
      const [x0, y0, x1, y1] = [Math.floor(b[0] / size), Math.floor(b[1] / size), Math.floor(b[2] / size), Math.floor(b[3] / size)];
      if ((x1 - x0 + 1) * (y1 - y0 + 1) > 64) { big.push(ci); return; }
      for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) { const k = keyOf(x, y); const l = cells.get(k); if (l) l.push(ci); else cells.set(k, [ci]); }
    });
    for (const nd of [...nodes]) {
      for (const ci of [...(cells.get(keyOf(Math.floor(nd.at[0] / size), Math.floor(nd.at[1] / size))) ?? []), ...big]) {
        const b = box[ci]!;
        if (nd.at[0] < b[0] || nd.at[0] > b[2] || nd.at[1] < b[1] || nd.at[1] > b[3]) continue;
        const c = curves[ci]!;
        const t = along(c, nd.at);
        if (t !== null) cutAt(c, nd, t);
      }
    }
    // the pairs of curves that could meet (their boxes overlap), found by sweeping along x, then taken in the order they always were
    const order = curves.map((_, i) => i).sort((a, b) => box[a]![0] - box[b]![0]);
    const pairs: number[] = [];
    for (let oi = 0; oi < order.length; oi++) {
      const i = order[oi]!;
      for (let oj = oi + 1; oj < order.length; oj++) {
        const j = order[oj]!;
        if (box[j]![0] > box[i]![2]) break;
        if (box[j]![1] > box[i]![3] || box[j]![3] < box[i]![1]) continue;
        pairs.push(Math.min(i, j) * curves.length + Math.max(i, j));
      }
    }
    pairs.sort((a, b) => a - b);
    for (const pr of pairs) {
      const [i, j] = [Math.floor(pr / curves.length), pr % curves.length];
      const [x, y] = [curves[i]!, curves[j]!];
      const pts = meet(x, y).filter((q) => along(x, q) !== null && along(y, q) !== null).sort((u, v) => u[0] - v[0] || u[1] - v[1]);
      pts.forEach((q, k) => {
        const name = mkRef(`d/x@${x.ref.slice(2)}@${y.ref.slice(2)}@${k}`);
        const at3: Vec3 = [pl.at[0] + pl.u[0] * q[0] + pl.v[0] * q[1], pl.at[1] + pl.u[1] * q[0] + pl.v[1] * q[1], pl.at[2] + pl.u[2] * q[0] + pl.v[2] * q[1]];
        const node = nodeAt(q, name, () => ({ origin: "drawn", movable: false, plane: plRef, derived: true, ref: name, kind: "corner", at: at3 }));
        const t1 = along(x, q), t2 = along(y, q);
        cutAt(x, node, t1!);
        cutAt(y, node, t2!);
      });
    }
    // the pieces between neighbouring nodes along each curve
    const pieces: Piece[] = [];
    for (const cu of curves) {
      const list = [...(cuts.get(cu.ref) ?? [])].map(([ref, t]) => ({ ref, t })).sort((u, v) => u.t - v.t);
      if (cu.k === "circle") {
        if (list.length < 2) continue;
        list.forEach((e, i) => { const nx = list[(i + 1) % list.length]!; pieces.push({ curve: cu, from: e.ref, to: nx.ref, ref: mkRef(`d/arc@${cu.ref.slice(2)}@${e.ref.slice(2)}@${nx.ref.slice(2)}`), arc: true, ccw: true, whole: false }); });
        continue;
      }
      for (let i = 0; i + 1 < list.length; i++) {
        const [e, nx] = [list[i]!, list[i + 1]!];
        const whole = list.length === 2 && e.ref === cu.a && nx.ref === cu.b;
        const arc = cu.k === "arc";
        pieces.push({ curve: cu, from: e.ref, to: nx.ref, ref: whole ? cu.ref : mkRef(`d/${arc ? "arc" : "seg"}@${cu.ref.slice(2)}@${e.ref.slice(2)}@${nx.ref.slice(2)}`), arc, ccw: cu.k === "arc" ? cu.sweep > 0 : true, whole, ...(cu.k === "exact" ? { t0: e.t, t1: nx.t } : {}) });
      }
    }
    // two curves drawn one over the other make the same piece twice: one of them is enough
    const seenPiece = new Set<string>();
    const unique = pieces.filter((p) => {
      const cu = p.curve;
      const [x, y] = p.from < p.to ? [p.from, p.to] : [p.to, p.from];
      const shape = cu.k === "seg" ? "s" : cu.k === "exact" ? `x${cu.ref}` : `a${cu.c[0].toFixed(3)},${cu.c[1].toFixed(3)},${cu.r.toFixed(3)},${(p.from < p.to) === p.ccw ? "+" : "-"}`; // (an arc is the same arc if it has the same circle and runs the same way between the same two points)
      const key = `${x}|${y}|${shape}`;
      if (seenPiece.has(key)) return false;
      seenPiece.add(key);
      return true;
    });
    // a piece that leads nowhere cuts nothing: take away the pieces with an end that nothing else touches
    let live = unique.filter((p) => p.from !== p.to);
    for (let changed = true; changed;) {
      const deg = new Map<Ref, number>();
      for (const p of live) for (const r of [p.from, p.to]) deg.set(r, (deg.get(r) ?? 0) + 1);
      const keep = live.filter((p) => (deg.get(p.from) ?? 0) >= 2 && (deg.get(p.to) ?? 0) >= 2);
      changed = keep.length !== live.length;
      live = keep;
    }
    // separate closed shapes with nothing crossing them are left to the plain way (a loop of lines, a disk)
    const deg = new Map<Ref, number>();
    for (const p of live) for (const r of [p.from, p.to]) deg.set(r, (deg.get(r) ?? 0) + 1);
    const comp = new Map<Ref, Ref>();
    const root = (r: Ref): Ref => { let x = r; while (comp.get(x) && comp.get(x) !== x) x = comp.get(x)!; return x; };
    for (const p of live) { for (const r of [p.from, p.to]) if (!comp.has(r)) comp.set(r, r); comp.set(root(p.from), root(p.to)); }
    const complex = new Set<Ref>();
    // (the body's edges meeting each other are no drawing: cut into pieces by that alone, they stood lined and hatched as a sketch after an extrusion)
    const drawnIn = new Set(live.filter((p) => !p.curve.ref.startsWith("b/")).map((p) => root(p.from)));
    for (const p of live) if (drawnIn.has(root(p.from)) && (!p.whole || p.curve.k === "circle" || (deg.get(p.from) ?? 0) > 2 || (deg.get(p.to) ?? 0) > 2)) complex.add(root(p.from));
    // (a loop of the body's edges alone, with nothing on it, is kept aside as it is)
    const alone = new Map<Ref, Piece[]>();
    for (const p of live) if (!complex.has(root(p.from))) { const k = root(p.from); const list = alone.get(k); if (list) list.push(p); else alone.set(k, [p]); }
    for (const list of alone.values()) if (list.every((p) => p.curve.ref.startsWith("b/"))) res.outlines.push({ plane: plRef, lines: list.map((p) => p.curve.ref).sort() });
    live = live.filter((p) => complex.has(root(p.from)));
    // a round edge of the body that nothing drawn crosses (a hole's mouth, a post's rim): kept to be a hole of the figure drawn round it, as a circle drawn there would be (`in_2088`)
    for (const cu of curves) if (cu.k === "circle" && cu.ref.startsWith("b/") && !live.some((p) => p.curve === cu) && extra.has(cu.centre)) {
      const circle: Circle = { origin: "drawn", movable: false, plane: plRef, derived: true, ref: mkRef(`d/rim@${cu.ref.slice(2)}`), kind: "circle", center: cu.centre, radius: cu.r };
      res.rims.push({ plane: plRef, circle, centre: extra.get(cu.centre) as Corner });
    }
    if (!live.length) continue;
    // the parts that stand for the nodes and the pieces
    const nodeMap = new Map(nodes.map((m) => [m.ref, m]));
    const made = new Map<Ref, Part>();
    for (const p of live) {
      for (const r of [p.from, p.to]) { const nd = nodeMap.get(r); if (nd?.part) made.set(nd.ref, nd.part); }
      if (!p.whole) {
        const cu = p.curve;
        made.set(p.ref, { origin: "drawn", movable: false, plane: plRef, derived: true, ref: p.ref, kind: "line", a: p.from, b: p.to, ...(cu.k === "exact" ? (() => { const e = exactPiece(cu.side, p.t0!, p.t1!); return e ? { exact: e } : {}; })() : cu.k !== "seg" ? { center: cu.centre, ccw: p.ccw } : {}) } as Line);
        if (cu.k !== "seg" && cu.k !== "exact" && extra.has(cu.centre)) made.set(cu.centre, extra.get(cu.centre)!);
      }
      res.taken.add(p.curve.ref);
    }
    const look: Lookup = (r) => made.get(r) ?? s.parts[r];
    // the faces: walk round the pieces keeping the face on the left
    const halves: Half[] = [];
    for (const p of live) {
      const [a, b] = [nodeMap.get(p.from)!.at, nodeMap.get(p.to)!.at];
      const cu = p.curve;
      const arcDir = (at: V2, forward: boolean) => ang((cu as Exclude<Plain, { k: "seg" }>).c, at) + (p.ccw === forward ? Math.PI / 2 : -Math.PI / 2);
      if (cu.k === "exact") { // (the tangent and the bend at each end of the piece, from the exact curve)
        const [o, bk] = [leaving(cu, p.t0!, p.t1!), leaving(cu, p.t1!, p.t0!)];
        const j = halves.length;
        halves.push({ from: p.from, to: p.to, piece: p, dir: o.dir, twin: j + 1, curv: o.curv }, { from: p.to, to: p.from, piece: p, dir: bk.dir, twin: j, curv: bk.curv });
        continue;
      }
      const out = p.arc ? arcDir(a, true) : Math.atan2(b[1] - a[1], b[0] - a[0]);
      const back = p.arc ? arcDir(b, false) : Math.atan2(a[1] - b[1], a[0] - b[0]);
      const i = halves.length;
      const k = p.arc ? (p.ccw ? 1 : -1) / (cu as Exclude<Plain, { k: "seg" }>).r : 0;
      halves.push({ from: p.from, to: p.to, piece: p, dir: out, twin: i + 1, curv: k }, { from: p.to, to: p.from, piece: p, dir: back, twin: i, curv: -k });
    }
    const around = new Map<Ref, number[]>();
    halves.forEach((h, i) => around.set(h.from, [...(around.get(h.from) ?? []), i]));
    for (const l of around.values()) l.sort((u, v) => {
      const d = mod(halves[u]!.dir) - mod(halves[v]!.dir);
      return Math.abs(d) < 1e-7 || Math.abs(Math.abs(d) - TAU) < 1e-7 ? halves[u]!.curv - halves[v]!.curv : d; // (leaving the same way: the one that curves further left is the later one round the point)
    });
    const next = (i: number): number => {
      const l = around.get(halves[i]!.to)!;
      return l[(l.indexOf(halves[i]!.twin) - 1 + l.length) % l.length]!; // the first one clockwise from the way back: the face stays on its left
    };
    // the straight-sided figures drawn on this plane that close by themselves (a rectangle or a polygon: every corner has two sides): a region inside one of them is that figure's own, even where the body is not under it (`solids-overlap-figure-unpickable`)
    const figures = ((): V2[][] => {
      const sides = Object.values(s.parts).filter((q): q is Extract<Part, { kind: "line" }> => q.kind === "line" && q.origin === "drawn" && !q.derived && !q.construction && q.plane === plRef && !q.center && !q.circle && !q.spline && !q.exact && !q.mid);
      const bySketch = new Map<string, typeof sides>();
      for (const q of sides) bySketch.set(q.sketch ?? "", [...(bySketch.get(q.sketch ?? "") ?? []), q]);
      const out: V2[][] = [];
      for (const group of bySketch.values()) {
        const next = new Map<Ref, Ref[]>();
        for (const q of group) { next.set(q.a, [...(next.get(q.a) ?? []), q.b]); next.set(q.b, [...(next.get(q.b) ?? []), q.a]); }
        const done = new Set<Ref>();
        for (const start of next.keys()) {
          if (done.has(start)) continue;
          const ring: Ref[] = [start];
          let prev: Ref | null = null, cur = start, ok = true;
          for (;;) {
            done.add(cur);
            const nb = next.get(cur)!;
            if (nb.length !== 2) { ok = false; break; }
            const to: Ref = nb[0] !== prev || nb[0] === nb[1] ? nb[0]! : nb[1]!;
            if (to === start) break;
            if (ring.includes(to)) { ok = false; break; }
            ring.push(to); prev = cur; cur = to;
          }
          const pts = ring.map((r) => { const c = s.parts[r]; return c?.kind === "corner" ? flat(c.at) : null; });
          if (ok && ring.length >= 3 && pts.every((x): x is V2 => !!x)) out.push(pts);
        }
      }
      return out;
    })();
    const withinFigure = (poly: V2[]): boolean => {
      if (!figures.length || poly.length < 3) return false;
      const [a, b] = [poly[0]!, poly[1]!];
      const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
      const n = Math.hypot(dx, dy) || 1;
      const e = 1e-4 * Math.max(1, n); // (a point just inside the region, to the left of its first side: the region turns counter-clockwise)
      const pt: V2 = [(a[0] + b[0]) / 2 - (dy / n) * e, (a[1] + b[1]) / 2 + (dx / n) * e];
      return figures.some((f) => { let inside = false; for (let i = 0, j = f.length - 1; i < f.length; j = i++) { const [p, q] = [f[i]!, f[j]!]; if ((p[1] > pt[1]) !== (q[1] > pt[1]) && pt[0] < ((q[0] - p[0]) * (pt[1] - p[1])) / (q[1] - p[1]) + p[0]) inside = !inside; } return inside; });
    };
    const seen = new Set<number>();
    for (let i = 0; i < halves.length; i++) {
      if (seen.has(i)) continue;
      const cycle: number[] = [];
      for (let j = i; !seen.has(j); j = next(j)) { seen.add(j); cycle.push(j); }
      if (cycle.length < 2 || next(cycle[cycle.length - 1]!) !== cycle[0]) continue;
      const loop = cycle.map((j) => halves[j]!.piece.ref);
      const corners = cycle.map((j) => halves[j]!.from);
      if (new Set(loop).size !== loop.length) continue;
      const poly = loopPoints(look, loop, corners).map(flat);
      const area = poly.reduce((acc, p, k) => acc + (p[0] * poly[(k + 1) % poly.length]![1] - poly[(k + 1) % poly.length]![0] * p[1]), 0) / 2;
      if (!(area > 1e-9)) continue; // (the outside of a figure turns the other way round)
      // a region the body's edges helped to close is kept only over the material of the face (`in_2455`): the air of a hole (the middle of a ring) or past the face's edge is no region; a figure closed by the drawing alone is kept wherever it is
      if (cycle.some((j) => halves[j]!.piece.curve.ref.startsWith("b/"))) {
        const tris = (materialOf ??= new Map()).get(plRef) ?? (materialOf.set(plRef, materialTris(s, pl, flat)), materialOf.get(plRef)!);
        if (tris && !overMaterial(poly, area, tris) && !withinFigure(poly)) continue;
      }
      res.faces.push({ origin: "drawn", movable: true, ref: mkRef(`d/loop@${[...loop].map((r) => r.slice(2)).sort().join("+")}`), kind: "face", plane: plRef, loop, corners, pieces: true });
    }
    res.parts.push(...made.values());
  }
  return res;
}

/** The triangles of the flat faces of the body that lie in this plane (in the plane's own coordinates): where there is material under the sketch. Null when no face of a body lies in the plane. */
function materialTris(s: Scene, pl: Plane, flat: (q: Vec3) => V2): [V2, V2, V2][] | null {
  const n = normalOfPlane(pl), off = dot(pl.at, n);
  const out: [V2, V2, V2][] = [];
  let any = false;
  for (const f of Object.values(s.parts)) {
    if (f.kind !== "plane" || f.origin !== "body" || f.cap || f.curved || f.rounded || !f.mesh || f.mesh.length < 9) continue;
    const fn = normalOfPlane(f);
    if (Math.abs(Math.abs(dot(fn, n)) - 1) > 1e-6 || Math.abs(dot(f.at, n) - off) > 1e-4) continue;
    any = true;
    const m = f.mesh;
    for (let i = 0; i + 8 < m.length; i += 9) out.push([flat([m[i]!, m[i + 1]!, m[i + 2]!]), flat([m[i + 3]!, m[i + 4]!, m[i + 5]!]), flat([m[i + 6]!, m[i + 7]!, m[i + 8]!])]);
  }
  return any ? out : null;
}
/** Is a point of the region inside the polygon `poly` and over the material `tris`? A point is taken just inside the middle of each side in turn (the face is on the left of the side), the first that is inside the polygon decides. */
function overMaterial(poly: V2[], area: number, tris: [V2, V2, V2][]): boolean {
  const inPoly = (q: V2): boolean => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [a, b] = [poly[i]!, poly[j]!]; if ((a[1] > q[1]) !== (b[1] > q[1]) && q[0] < ((b[0] - a[0]) * (q[1] - a[1])) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
  const inTri = (q: V2, [a, b, c]: [V2, V2, V2]): boolean => {
    const d = (p: V2, u: V2, v: V2) => (p[0] - v[0]) * (u[1] - v[1]) - (u[0] - v[0]) * (p[1] - v[1]);
    const [d1, d2, d3] = [d(q, a, b), d(q, b, c), d(q, c, a)];
    return !((d1 < -1e-9 || d2 < -1e-9 || d3 < -1e-9) && (d1 > 1e-9 || d2 > 1e-9 || d3 > 1e-9));
  };
  const eps = 0.05 * Math.sqrt(area);
  for (let i = 0; i < poly.length; i++) {
    const [a, b] = [poly[i]!, poly[(i + 1) % poly.length]!];
    const len = dist(a, b);
    if (len < 1e-9) continue;
    // (left of a -> b is (-dy, dx): the inside of a polygon that turns counter-clockwise)
    const inside: V2 = [(a[0] + b[0]) / 2 - ((b[1] - a[1]) / len) * eps, (a[1] + b[1]) / 2 + ((b[0] - a[0]) / len) * eps];
    if (inPoly(inside)) return tris.some((tr) => inTri(inside, tr));
  }
  return true; // (no point found inside: the region is left as it was)
}
