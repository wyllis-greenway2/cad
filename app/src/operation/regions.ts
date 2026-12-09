// Regions (`in_178`, `in_183`): lines, arcs and circles drawn on one plane that cross, touch or end on each other cut the plane into pieces, and each piece is a face of its own.
// The drawing is split at every crossing and every place where an end of one curve lies on another, and the faces are found by walking round what is left.
// The pieces and the crossing points are derived parts (`derived`: made when the faces are, never saved, not picked), so a face is a loop of ordinary parts and an extrude names them like any other.
import type { Ref } from "../shared/ref.ts";
import { ref as mkRef } from "../shared/ref.ts";
import type { Vec3 } from "../math/vec.ts";
import { sub, dot } from "../math/vec.ts";
import type { Lookup, Face, Part, Line, Corner, Plane, Circle } from "./part.ts";
import { pointOf, normalOfPlane, loopPoints } from "./part.ts";
import type { Scene } from "./scene.ts";
import { figureRefs, usesFigures } from "./scene.ts";

export type V2 = [number, number];
export type Curve =
  | { k: "seg"; ref: Ref; a: Ref; b: Ref; p: V2; q: V2 }
  | { k: "arc"; ref: Ref; a: Ref; b: Ref; centre: Ref; c: V2; r: number; a0: number; sweep: number; p: V2; q: V2 }
  | { k: "circle"; ref: Ref; centre: Ref; c: V2; r: number };
interface Node { ref: Ref; at: V2; part?: Corner }
interface Piece { curve: Curve; from: Ref; to: Ref; ref: Ref; arc: boolean; ccw: boolean; whole: boolean }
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
  if (Math.abs(dist(cu.c, pt) - cu.r) > TOL) return null;
  if (cu.k === "circle") return mod(ang(cu.c, pt));
  const turn = cu.sweep > 0 ? mod(ang(cu.c, pt) - cu.a0) : mod(cu.a0 - ang(cu.c, pt));
  const e = TOL / cu.r;
  const d = turn > TAU - e ? turn - TAU : turn; // (just before the start is the start)
  const f = d / Math.abs(cu.sweep);
  const slack = e / Math.abs(cu.sweep);
  return f >= -slack && f <= 1 + slack ? Math.min(1, Math.max(0, f)) : null;
}

/** The points where two curves meet (as whole lines and circles; `along` then says which of them are on the real curves). */
export function meet(x: Curve, y: Curve): V2[] {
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
    const c = (line(x) ? y : x) as Exclude<Curve, { k: "seg" }>;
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
  const [a, b] = [x as Exclude<Curve, { k: "seg" }>, y as Exclude<Curve, { k: "seg" }>];
  const D = dist(a.c, b.c);
  if (D < 1e-9 || D > a.r + b.r + TOL || D < Math.abs(a.r - b.r) - TOL) return [];
  const l = (a.r * a.r - b.r * b.r + D * D) / (2 * D);
  const h = Math.sqrt(Math.max(0, a.r * a.r - l * l));
  const m: V2 = [a.c[0] + ((b.c[0] - a.c[0]) * l) / D, a.c[1] + ((b.c[1] - a.c[1]) * l) / D];
  const n: V2 = [-(b.c[1] - a.c[1]) / D, (b.c[0] - a.c[0]) / D];
  return h < 1e-9 ? [m] : [[m[0] + n[0] * h, m[1] + n[1] * h], [m[0] - n[0] * h, m[1] - n[1] * h]];
}

/** The curves drawn on a plane (sides, arcs, circles), in the plane's own coordinates; what is in `spent` is left out. */
export function curvesOn(s: Scene, plRef: Ref, spent: ReadonlySet<Ref> = new Set(), withBody = false): { curves: Curve[]; pl: Plane; flat: (q: Vec3) => V2; /** the centres of the body's arcs, as parts of their own (the pieces of an arc name their centre) */ extra: Map<Ref, Part> } | null {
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
    if (p.kind === "circle") {
      const c = pos(p.center);
      if (c && p.radius > TOL) curves.push({ k: "circle", ref: p.ref, centre: p.center, c, r: p.radius });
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

/** A round edge of the body that lies in a plane drawn on, with nothing drawn across it (a hole's mouth): the circle and its centre as parts of their own, made into a face only where a drawn figure round it makes it a hole (`derivedFaces`, `in_2088`). */
export interface Rim { plane: Ref; circle: Circle; centre: Corner }
export interface Regions { faces: Face[]; parts: Part[]; taken: Set<Ref>; rims: Rim[] }

/** The faces of the plane's drawing wherever the curves cross, touch or end on each other (anything that is not just separate closed shapes). */
export function regionsOf(s: Scene): Regions {
  const res: Regions = { faces: [], parts: [], taken: new Set(), rims: [] };
  const get: Lookup = (r) => s.parts[r];
  // what an extrude has used up is out of the drawing: a new circle drawn over a circle that was extruded is not cut by it
  // (a piece of a cut shape is made of sides that other pieces still use: such a step says `cut`, or names derived parts; its circles are still used up)
  const spent = new Set<Ref>(s.steps.flatMap((st) => {
    if (!usesFigures(st)) return [];
    const refs = figureRefs(st);
    const cut = st.params.cut !== undefined || refs.some((r) => r.includes("@"));
    return cut ? refs.filter((r) => s.parts[r]?.kind === "circle") : refs;
  }));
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
  for (const p of Object.values(s.parts)) if ((p.kind === "line" || p.kind === "circle") && p.origin === "drawn" && p.plane && !(p.kind === "line" && p.derived)) planes.add(p.plane);
  for (const plRef of planes) {
    const built = curvesOn(s, plRef, spent, !oldPieces.has(plRef));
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
    const box = curves.map((c): [number, number, number, number] => c.k === "seg" ? [Math.min(c.p[0], c.q[0]) - 2 * TOL, Math.min(c.p[1], c.q[1]) - 2 * TOL, Math.max(c.p[0], c.q[0]) + 2 * TOL, Math.max(c.p[1], c.q[1]) + 2 * TOL] : [c.c[0] - c.r - 2 * TOL, c.c[1] - c.r - 2 * TOL, c.c[0] + c.r + 2 * TOL, c.c[1] + c.r + 2 * TOL]);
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
        pieces.push({ curve: cu, from: e.ref, to: nx.ref, ref: whole ? cu.ref : mkRef(`d/${arc ? "arc" : "seg"}@${cu.ref.slice(2)}@${e.ref.slice(2)}@${nx.ref.slice(2)}`), arc, ccw: cu.k === "arc" ? cu.sweep > 0 : true, whole });
      }
    }
    // two curves drawn one over the other make the same piece twice: one of them is enough
    const seenPiece = new Set<string>();
    const unique = pieces.filter((p) => {
      const cu = p.curve;
      const [x, y] = p.from < p.to ? [p.from, p.to] : [p.to, p.from];
      const shape = cu.k === "seg" ? "s" : `a${cu.c[0].toFixed(3)},${cu.c[1].toFixed(3)},${cu.r.toFixed(3)},${(p.from < p.to) === p.ccw ? "+" : "-"}`; // (an arc is the same arc if it has the same circle and runs the same way between the same two points)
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
    for (const p of live) if (!p.whole || p.curve.k === "circle" || (deg.get(p.from) ?? 0) > 2 || (deg.get(p.to) ?? 0) > 2) complex.add(root(p.from));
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
        made.set(p.ref, { origin: "drawn", movable: false, plane: plRef, derived: true, ref: p.ref, kind: "line", a: p.from, b: p.to, ...(cu.k !== "seg" ? { center: cu.centre, ccw: p.ccw } : {}) } as Line);
        if (cu.k !== "seg" && extra.has(cu.centre)) made.set(cu.centre, extra.get(cu.centre)!);
      }
      res.taken.add(p.curve.ref);
    }
    const look: Lookup = (r) => made.get(r) ?? s.parts[r];
    // the faces: walk round the pieces keeping the face on the left
    const halves: Half[] = [];
    for (const p of live) {
      const [a, b] = [nodeMap.get(p.from)!.at, nodeMap.get(p.to)!.at];
      const cu = p.curve;
      const arcDir = (at: V2, forward: boolean) => ang((cu as Exclude<Curve, { k: "seg" }>).c, at) + (p.ccw === forward ? Math.PI / 2 : -Math.PI / 2);
      const out = p.arc ? arcDir(a, true) : Math.atan2(b[1] - a[1], b[0] - a[0]);
      const back = p.arc ? arcDir(b, false) : Math.atan2(a[1] - b[1], a[0] - b[0]);
      const i = halves.length;
      const k = p.arc ? (p.ccw ? 1 : -1) / (cu as Exclude<Curve, { k: "seg" }>).r : 0;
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
      res.faces.push({ origin: "drawn", movable: true, ref: mkRef(`d/loop@${[...loop].map((r) => r.slice(2)).sort().join("+")}`), kind: "face", plane: plRef, loop, corners, pieces: true });
    }
    res.parts.push(...made.values());
  }
  return res;
}
