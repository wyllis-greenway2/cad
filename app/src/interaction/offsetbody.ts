// Offset of the edges of the body (`in_199`): the edges of a flat face (or a face selected whole) are copied as a sketch on that face, moved in (or out) by a distance. The edges can be straight and circular
// (an arc of a rim): the copy of a straight edge is a parallel line, of an arc an arc about the same centre with its radius made smaller or larger, and where two meet the new ends are where the new edges meet.
import type { Ref } from "../shared/ref.ts";
import type { Vec3 } from "../math/vec.ts";
import { add, scale, sub, dot } from "../math/vec.ts";
import type { Scene } from "../operation/scene.ts";
import { nextId } from "../operation/scene.ts";
import { formatId, drawnRef } from "../shared/ref.ts";
import type { Command } from "../operation/commands.ts";
import type { Part, Line } from "../operation/part.ts";
import { pointOf, normalOfPlane, localOf, liftOf } from "../operation/part.ts";
import { planeForDrawing } from "./tools.ts";
import { apply } from "../operation/commands.ts";

type V2 = [number, number];
export type Edge2 =
  | { k: "seg"; p: V2; q: V2 }
  | { k: "arc"; c: V2; r: number; p: V2; q: V2; ccw: boolean };
export interface Outline { kind: "outline"; plane: Ref; edges: Edge2[]; closed: boolean; /** +1: the inside of the face is to the left of the way the chain runs, -1: to the right */ side: 1 | -1; origin: Vec3; normal: Vec3 }

const near2 = (a: V2, b: V2, t = 1e-6) => Math.hypot(a[0] - b[0], a[1] - b[1]) < t;
const norm2 = (v: V2): V2 => { const l = Math.hypot(v[0], v[1]) || 1; return [v[0] / l, v[1] / l]; };

/** The edges of a flat face of the body: the lines that lie on the boundary of its triangles. */
export function faceEdges(scene: Scene, face: Extract<Part, { kind: "plane" }>): Ref[] {
  // kept for each face of a scene: the highlight of a selected face asks at every move of the pointer, and finding them (every edge against every side of the outline) took a tenth of a second
  let of = EDGES.get(scene);
  if (!of) EDGES.set(scene, (of = new Map()));
  let got = of.get(face);
  if (!got) of.set(face, (got = findFaceEdges(scene, face)));
  return [...got];
}
const EDGES = new WeakMap<Scene, Map<Part, Ref[]>>();
function findFaceEdges(scene: Scene, face: Extract<Part, { kind: "plane" }>): Ref[] {
  const m = face.mesh;
  if (!m) return [];
  // only the body's lines that lie in the face's own box can be on it, and a mesh has none: nothing else is worked out for it
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < m.length; i++) { const k = i % 3; if (m[i]! < lo[k]!) lo[k] = m[i]!; if (m[i]! > hi[k]!) hi[k] = m[i]!; }
  const near = (p: Vec3 | null | undefined): boolean => !!p && [0, 1, 2].every((k) => p[k]! >= lo[k]! - 0.2 && p[k]! <= hi[k]! + 0.2);
  const lines = Object.values(scene.parts).filter((l): l is Line => l.kind === "line" && l.origin === "body" && near(pointOf((r) => scene.parts[r], l.a)) && near(pointOf((r) => scene.parts[r], l.b)));
  if (!lines.length) return [];
  // each corner of the triangles gets a number (found by its place to a thousandth), and a side is the two numbers: no words are made of them (a face of hundreds of thousands of triangles took half a second)
  const xs = new Map<number, Map<number, Map<number, number>>>(), at: number[] = [];
  const corner = (i: number): number => {
    const x = Math.round(m[i]! * 1e3), y = Math.round(m[i + 1]! * 1e3), z = Math.round(m[i + 2]! * 1e3);
    let ys = xs.get(x);
    if (!ys) xs.set(x, (ys = new Map()));
    let zs = ys.get(y);
    if (!zs) ys.set(y, (zs = new Map()));
    let n = zs.get(z);
    if (n === undefined) zs.set(z, (n = at.push(i) - 1));
    return n;
  };
  const count = new Map<number, number>(), SIDE = 2 ** 26;
  for (let i = 0; i + 8 < m.length; i += 9) {
    const c = [corner(i), corner(i + 3), corner(i + 6)];
    for (let j = 0; j < 3; j++) {
      const a = c[j]!, b = c[(j + 1) % 3]!, k = a < b ? a * SIDE + b : b * SIDE + a;
      count.set(k, (count.get(k) ?? 0) + 1);
    }
  }
  const place = (n: number): Vec3 => { const i = at[n]!; return [m[i]!, m[i + 1]!, m[i + 2]!]; };
  const boundary: { a: Vec3; b: Vec3 }[] = [];
  for (const [k, n] of count) if (n === 1) boundary.push({ a: place(Math.floor(k / SIDE)), b: place(k % SIDE) });
  const onBoundary = (p: Vec3, tol = 2e-3): boolean => boundary.some((e) => { const d = sub(e.b, e.a); const l2 = dot(d, d) || 1; const t = Math.min(1, Math.max(0, dot(sub(p, e.a), d) / l2)); const q = add(e.a, scale(d, t)); return Math.hypot(...sub(p, q)) < tol; });
  return lines.filter((l) => !!onBoundaryEdge(scene, l, onBoundary)).map((l) => l.ref);
}
const onBoundaryEdge = (scene: Scene, l: Line, on: (p: Vec3, tol?: number) => boolean): boolean => {
  const [a, b] = [pointOf((r) => scene.parts[r], l.a), pointOf((r) => scene.parts[r], l.b)];
  if (!a || !b) return false;
  return on(a) && on(b) && (l.mid ? on(l.mid, 0.2) /* (the triangles of a curve are chords: its middle is a little off them) */ : on([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]));
};

/** The lines joined end to end at their shared corners, in the order they are walked and where each leaves from, and whether the last comes back to the first; null when there is a branch or more than one chain. One walk for a face's edges and a drawn outline (`in_282`). */
function walkChain(lines: readonly Line[]): { order: { l: Line; from: Ref }[]; closed: boolean } | null {
  const at = new Map<Ref, Line[]>();
  for (const l of lines) for (const r of [l.a, l.b]) at.set(r, [...(at.get(r) ?? []), l]);
  if ([...at.values()].some((v) => v.length > 2)) return null;
  const start = [...at.entries()].find(([, v]) => v.length === 1)?.[0] ?? lines[0]!.a;
  const order: { l: Line; from: Ref }[] = [];
  const used = new Set<Ref>();
  let cur = start;
  for (let step = 0; step < lines.length; step++) {
    const l = (at.get(cur) ?? []).find((x) => !used.has(x.ref));
    if (!l) break;
    used.add(l.ref);
    order.push({ l, from: cur });
    cur = l.a === cur ? l.b : l.a;
  }
  if (order.length !== lines.length) return null;
  return { order, closed: order.length > 1 && cur === start };
}

/** The outline a selection of body edges (or one flat face) gives, or null if it is not edges of one flat face that make one chain. */
export function bodyOutline(scene: Scene, parts: Part[], ins?: (p: V2) => boolean): Outline | null {
  const get = (r: Ref) => scene.parts[r];
  let face: Extract<Part, { kind: "plane" }> | null = null;
  let refs: Ref[];
  const only = parts.length === 1 ? parts[0]! : null;
  if (only?.kind === "plane" && only.origin === "body" && !only.curved && !only.rounded && only.mesh) { face = only; refs = faceEdges(scene, only); }
  else if (parts.length && parts.every((p) => p.kind === "line" && p.origin === "body")) refs = parts.map((p) => p.ref);
  else return null;
  const edges = refs.map((r) => get(r)).filter((l): l is Line => l?.kind === "line");
  if (!edges.length) return null;
  // the flat face they lie on (the one given, or one that holds every edge)
  const flats = Object.values(scene.parts).filter((p): p is Extract<Part, { kind: "plane" }> => p.kind === "plane" && p.origin === "body" && !p.curved && !p.rounded && !!p.mesh && p.mesh.length >= 9);
  const holds = (f: Extract<Part, { kind: "plane" }>) => { const n = normalOfPlane(f); return edges.every((l) => [pointOf(get, l.a), pointOf(get, l.b), l.mid ?? null].every((p) => !p || Math.abs(dot(n, sub(p, f.at))) < 1e-3)); };
  face = face ?? flats.find(holds) ?? null;
  if (!face || !holds(face)) return null;
  const pl = face;
  // the middle of the face, to know which side is in
  const m = face.mesh!;
  let cx = 0, cy = 0, cn = 0;
  for (let i = 0; i + 2 < m.length; i += 3) { const q = localOf(pl, [m[i]!, m[i + 1]!, m[i + 2]!]); cx += q[0]; cy += q[1]; cn++; }
  const mid: V2 = [cx / cn, cy / cn];
  // a whole rim on its own: a circle. The kernel may keep it as two half circles or more: arcs of one circle that close on themselves are that circle, and are offset as one (not as two halves)
  const ring = edges[0]!.circle;
  const oneCircle = !!ring && edges.every((l) => !!l.circle && Math.abs(l.circle.radius - ring.radius) < 1e-3 && Math.hypot(...sub(l.circle.center, ring.center)) < 1e-3);
  if (oneCircle && (edges.length === 1 ? edges[0]!.a === edges[0]!.b : !!walkChain(edges)?.closed)) {
    const c = localOf(pl, edges[0]!.circle!.center);
    const r = edges[0]!.circle!.radius;
    const p: V2 = [c[0] + r, c[1]];
    // (a hole of a face with holes: the face's middle says nothing, a point just inside the circle is asked whether it is in the face, `in_228`)
    const within = ins ? ins([c[0] + r - 0.1 * r, c[1]]) : Math.hypot(mid[0] - c[0], mid[1] - c[1]) < r;
    return { kind: "outline", plane: pl.ref, edges: [{ k: "arc", c, r, p, q: p, ccw: true }], closed: true, side: within ? 1 : -1, origin: liftOf(pl, p), normal: pl.u };
  }
  if (edges.some((l) => l.a === l.b)) return null;
  if (edges.some((l) => l.mid && !l.circle)) return null; // (an edge that is neither straight nor part of a circle is not offset: it is not made of lines and arcs, `in_375`)
  // the chain: edges joined end to end at shared corners
  const chain = walkChain(edges);
  if (!chain) return null; // (branches, or more than one chain)
  const { order, closed } = chain;
  const out: Edge2[] = order.map(({ l, from }): Edge2 => {
    const [pa, pb] = [pointOf(get, from), pointOf(get, l.a === from ? l.b : l.a)];
    const [p, q] = [localOf(pl, pa!), localOf(pl, pb!)];
    if (!l.mid) return { k: "seg", p, q };
    const c = localOf(pl, l.circle!.center);
    const mm = localOf(pl, l.mid);
    const ccw = (p[0] - c[0]) * (mm[1] - c[1]) - (p[1] - c[1]) * (mm[0] - c[0]) > 0;
    return { k: "arc", c, r: l.circle!.radius, p, q, ccw };
  });
  // the side the face is on: the way most of the edges have the middle of the face to their left
  let vote = 0;
  for (const e of out) {
    const mp: V2 = [(e.p[0] + e.q[0]) / 2, (e.p[1] + e.q[1]) / 2];
    const t = tangent(e, 0.5);
    const left: V2 = [-t[1], t[0]];
    vote += Math.sign((mid[0] - mp[0]) * left[0] + (mid[1] - mp[1]) * left[1]);
  }
  if (closed && out.length) { /* a closed chain: the same count says it */ }
  // a loop of a face with holes: the middle of the face says nothing about a hole's side, so a point just to the left of the first edge is asked whether it is in the face (`in_228`)
  let side: 1 | -1 = vote >= 0 ? 1 : -1;
  if (ins) {
    const e0 = out[0]!;
    const m0 = pointAt(e0, 0.5);
    const t0 = tangent(e0, 0.5);
    const depth = Math.max(1e-3, 0.02 * Math.hypot(e0.q[0] - e0.p[0], e0.q[1] - e0.p[1])); // (the triangles of a curve are chords: deep enough to be past them)
    side = ins([m0[0] - t0[1] * depth, m0[1] + t0[0] * depth]) ? 1 : -1;
  }
  const first = out[0]!;
  const fm: V2 = [(first.p[0] + first.q[0]) / 2, (first.p[1] + first.q[1]) / 2];
  const t0 = tangent(first, 0.5);
  const left: V2 = [-t0[1], t0[0]];
  const outward: V2 = [-side * left[0], -side * left[1]];
  return { kind: "outline", plane: pl.ref, edges: out, closed, side, origin: liftOf(pl, first.k === "seg" ? fm : first.p), normal: add(scale(pl.u, outward[0]), scale(pl.v, outward[1])) };
}

/**
 * The outline of drawn lines and arcs (`in_232`): the sides of a closed figure, or a chain of lines and arcs joined end to end, on one plane. The same outline as for the edges of a face of the body, so it is
 * offset the same way: straight sides moved parallel, arcs about their own centres with the radius made smaller or larger, and the new ends where neighbouring ones meet. A closed figure has its inside to the
 * left of the way it runs when it turns counter-clockwise; an open chain has no inside (positive is out to the right of it).
 */
export function drawnOutline(scene: Scene, lines: Line[]): Outline | null {
  const get = (r: Ref) => scene.parts[r];
  if (!lines.length || lines.some((l) => !l.plane || l.plane !== lines[0]!.plane || l.a === l.b || l.bulge)) return null;
  const pl = get(lines[0]!.plane!);
  if (!pl || pl.kind !== "plane") return null;
  const chain = walkChain(lines);
  if (!chain) return null; // (branches, or more than one chain)
  const { order, closed } = chain;
  const edges: Edge2[] = [];
  for (const { l, from } of order) {
    const [pa, pb] = [pointOf(get, from), pointOf(get, l.a === from ? l.b : l.a)];
    if (!pa || !pb) return null;
    const [p, q] = [localOf(pl, pa), localOf(pl, pb)];
    if (!l.center) { edges.push({ k: "seg", p, q }); continue; }
    const cp = pointOf(get, l.center);
    if (!cp) return null;
    const c = localOf(pl, cp);
    edges.push({ k: "arc", c, r: Math.hypot(p[0] - c[0], p[1] - c[1]), p, q, ccw: from === l.a ? l.ccw !== false : l.ccw === false });
  }
  // which side the inside is on: a closed figure that turns counter-clockwise has it to the left
  let side: 1 | -1 = 1;
  if (closed) {
    const poly: V2[] = edges.flatMap((e) => Array.from({ length: e.k === "arc" ? 32 : 1 }, (_, i) => pointAt(e, i / (e.k === "arc" ? 32 : 1))));
    const area = poly.reduce((sum, a, i) => { const b = poly[(i + 1) % poly.length]!; return sum + (a[0] * b[1] - b[0] * a[1]); }, 0);
    side = area >= 0 ? 1 : -1;
  } else side = 1; // (an open chain: out is to its right, as the arrow of a line points)
  const first = edges[0]!;
  const fm: V2 = [(first.p[0] + first.q[0]) / 2, (first.p[1] + first.q[1]) / 2];
  const t0 = tangent(first, 0.5);
  const left: V2 = [-t0[1], t0[0]];
  const outward: V2 = [-side * left[0], -side * left[1]];
  const ori = first.k === "seg" ? fm : pointAt(first, 0.5);
  return { kind: "outline", plane: pl.ref, edges, closed, side, origin: liftOf(pl, ori), normal: add(scale(pl.u, outward[0]), scale(pl.v, outward[1])) };
}

/** The angle about its centre that an arc has reached at a fraction of the way along it (a whole circle sweeps all the way round). One working for the direction and the point (`in_282`). */
function angleAt(e: Extract<Edge2, { k: "arc" }>, t: number): number {
  const a0 = Math.atan2(e.p[1] - e.c[1], e.p[0] - e.c[0]);
  const a1 = Math.atan2(e.q[1] - e.c[1], e.q[0] - e.c[0]);
  let sweep = e.ccw ? (a1 - a0 + 4 * Math.PI) % (2 * Math.PI) : -((a0 - a1 + 4 * Math.PI) % (2 * Math.PI));
  if (Math.abs(sweep) < 1e-9) sweep = e.ccw ? 2 * Math.PI : -2 * Math.PI;
  return a0 + sweep * t;
}
/** The direction an edge runs in at a fraction of the way along (0 the start, 1 the end). */
function tangent(e: Edge2, t: number): V2 {
  if (e.k === "seg") return norm2([e.q[0] - e.p[0], e.q[1] - e.p[1]]);
  const a = angleAt(e, t);
  return e.ccw ? [-Math.sin(a), Math.cos(a)] : [Math.sin(a), -Math.cos(a)];
}
/** The point at a fraction of the way along an edge. */
function pointAt(e: Edge2, t: number): V2 {
  if (e.k === "seg") return [e.p[0] + (e.q[0] - e.p[0]) * t, e.p[1] + (e.q[1] - e.p[1]) * t];
  const a = angleAt(e, t);
  return [e.c[0] + Math.cos(a) * e.r, e.c[1] + Math.sin(a) * e.r];
}

/** A moved copy of an edge: straight, shifted; an arc, with the radius changed by `d` (towards the inside of the face, `inward` positive) when its centre is on the inside, the other way when it is not. */
function moved(e: Edge2, inward: number, side: 1 | -1): { edge: Edge2; line: { p: V2; d: V2 } | null; circle: { c: V2; r: number } | null } {
  const t = tangent(e, 0.5);
  const nIn: V2 = [-side * t[1], side * t[0]];
  if (e.k === "seg") {
    const [p, q]: [V2, V2] = [[e.p[0] + nIn[0] * inward, e.p[1] + nIn[1] * inward], [e.q[0] + nIn[0] * inward, e.q[1] + nIn[1] * inward]];
    return { edge: { k: "seg", p, q }, line: { p, d: t }, circle: null };
  }
  const mp = pointAt(e, 0.5);
  const centreIn = (e.c[0] - mp[0]) * nIn[0] + (e.c[1] - mp[1]) * nIn[1] > 0;
  const r = e.r + (centreIn ? -inward : inward);
  return { edge: { ...e, r }, line: null, circle: { c: e.c, r } };
}

/** The points where two moved edges meet (their lines or circles), nearest to `guess`. */
function meetAt(a: ReturnType<typeof moved>, b: ReturnType<typeof moved>, guess: V2): V2 | null {
  const pts: V2[] = [];
  if (a.line && b.line) {
    const cr = a.line.d[0] * b.line.d[1] - a.line.d[1] * b.line.d[0];
    if (Math.abs(cr) < 1e-9) return null;
    const t = ((b.line.p[0] - a.line.p[0]) * b.line.d[1] - (b.line.p[1] - a.line.p[1]) * b.line.d[0]) / cr;
    pts.push([a.line.p[0] + a.line.d[0] * t, a.line.p[1] + a.line.d[1] * t]);
  } else if (a.line || b.line) {
    const l = (a.line ?? b.line)!;
    const c = (a.circle ?? b.circle)!;
    const f: V2 = [l.p[0] - c.c[0], l.p[1] - c.c[1]];
    const B = 2 * (f[0] * l.d[0] + f[1] * l.d[1]);
    const C = f[0] * f[0] + f[1] * f[1] - c.r * c.r;
    const disc = B * B - 4 * C;
    if (disc >= -1e-9) for (const s of [-1, 1]) { const t = (-B + s * Math.sqrt(Math.max(0, disc))) / 2; pts.push([l.p[0] + l.d[0] * t, l.p[1] + l.d[1] * t]); }
  } else if (a.circle && b.circle) {
    const [x, y] = [a.circle, b.circle];
    const D = Math.hypot(y.c[0] - x.c[0], y.c[1] - x.c[1]);
    if (D > 1e-9 && D <= x.r + y.r + 1e-9 && D >= Math.abs(x.r - y.r) - 1e-9) {
      const l = (x.r * x.r - y.r * y.r + D * D) / (2 * D);
      const h = Math.sqrt(Math.max(0, x.r * x.r - l * l));
      const m: V2 = [x.c[0] + ((y.c[0] - x.c[0]) * l) / D, x.c[1] + ((y.c[1] - x.c[1]) * l) / D];
      const n: V2 = [-(y.c[1] - x.c[1]) / D, (y.c[0] - x.c[0]) / D];
      pts.push([m[0] + n[0] * h, m[1] + n[1] * h], [m[0] - n[0] * h, m[1] - n[1] * h]);
    }
  }
  if (!pts.length) return null;
  return pts.sort((u, v) => Math.hypot(u[0] - guess[0], u[1] - guess[1]) - Math.hypot(v[0] - guess[0], v[1] - guess[1]))[0]!;
}

/** The command that draws the outline moved `v` out (negative: in) as a sketch on the face, or null when it cannot be (an arc that has gone to nothing, edges that turn round). */
export function outlineCommand(scene: Scene, src: Outline, v: number, exact = false): Command | null {
  const pl = scene.parts[src.plane];
  if (!pl || pl.kind !== "plane" || (!exact && Math.abs(v) < 1e-9)) return null;
  const inward = exact ? 0 : -v; // (exact: a copy of the outline as it is, `q_revolve_body_face`)
  const n = src.edges.length;
  // a whole rim on its own: a concentric circle
  if (n === 1 && src.closed && src.edges[0]!.k === "arc" && near2(src.edges[0]!.p, src.edges[0]!.q)) {
    const e = src.edges[0]!;
    const r = e.r + (src.side === 1 ? -inward : inward);
    if (!(r > 1e-6)) return null;
    const draw = planeForDrawing(scene, src.plane);
    const id = nextId(scene, "e");
    const [cRef, kRef] = [drawnRef(`${id}.c`), drawnRef(`${id}.k`)];
    const base = { origin: "drawn" as const, plane: draw.plane, movable: true };
    return { type: "batch", commands: [...(draw.command ? [draw.command] : []), { type: "addPart", part: { ...base, ref: cRef, kind: "corner", at: liftOf(pl, e.c) } }, { type: "addPart", part: { ...base, ref: kRef, kind: "circle", center: cRef, radius: r } }] };
  }
  const mv = src.edges.map((e) => moved(e, inward, src.side));
  if (mv.some((m) => m.edge.k === "arc" && !(m.edge.r > 1e-6))) return null;
  // the new ends: where neighbouring moved edges meet; an end that is only an edge's own (the ends of an open chain, and edges that run on tangentially) is the old one moved along the inward normal there
  const joints: V2[] = [];
  const count = src.closed ? n : n + 1;
  for (let k = 0; k < count; k++) {
    const [ia, ib] = [(k + n - 1) % n, k % n];
    const open = !src.closed && (k === 0 || k === n);
    if (exact) { joints.push(k < n ? src.edges[k]!.p : src.edges[n - 1]!.q); continue; } // (a copy keeps the ends the edges have)
    if (open) {
      const e = k === 0 ? src.edges[0]! : src.edges[n - 1]!;
      const tt = tangent(e, k === 0 ? 0 : 1);
      const nIn: V2 = [-src.side * tt[1], src.side * tt[0]];
      const point = k === 0 ? e.p : e.q;
      const m = mv[k === 0 ? 0 : n - 1]!;
      // an arc's end moves along its radius, a straight edge's along its normal
      if (m.edge.k === "arc") { const c = m.edge.c; const u = norm2([point[0] - c[0], point[1] - c[1]]); joints.push([c[0] + u[0] * m.edge.r, c[1] + u[1] * m.edge.r]); }
      else joints.push([point[0] + nIn[0] * inward, point[1] + nIn[1] * inward]);
      continue;
    }
    const [ea, eb] = [src.edges[ia]!, src.edges[ib]!];
    const [ta, tb] = [tangent(ea, 1), tangent(eb, 0)];
    const joint = ea.q;
    const nIn: V2 = [-src.side * ta[1], src.side * ta[0]];
    const continuous = Math.abs(ta[0] * tb[1] - ta[1] * tb[0]) < 2e-3 // (the body gives its points to four places: edges that run on tangentially differ by a hair)
       && ta[0] * tb[0] + ta[1] * tb[1] > 0;
    if (continuous) { joints.push([joint[0] + nIn[0] * inward, joint[1] + nIn[1] * inward]); continue; }
    const guess: V2 = [joint[0] + nIn[0] * inward, joint[1] + nIn[1] * inward];
    const hit = meetAt(mv[ia]!, mv[ib]!, guess);
    if (!hit) return null;
    joints.push(hit);
  }
  // each moved edge must still run the way it did (an edge squeezed out by the move turns round)
  for (let i = 0; i < n; i++) {
    const [a, b] = [joints[i]!, joints[(i + 1) % joints.length]!];
    const e = src.edges[i]!;
    const t = tangent(e, 0.5);
    if (e.k === "seg" && (b[0] - a[0]) * t[0] + (b[1] - a[1]) * t[1] <= 1e-9) return null;
  }
  const draw = planeForDrawing(scene, src.plane);
  const id = nextId(scene, "e");
  const base = { origin: "drawn" as const, plane: draw.plane, movable: true };
  const commands: Command[] = draw.command ? [draw.command] : [];
  const corners = joints.map((_, i) => drawnRef(`${id}.p${i}`));
  joints.forEach((j, i) => commands.push({ type: "addPart", part: { ...base, ref: corners[i]!, kind: "corner", at: liftOf(pl, j) } }));
  let rid = scene.counter;
  src.edges.forEach((e, i) => {
    const [a, b] = [corners[i]!, corners[(i + 1) % corners.length]!];
    const line = drawnRef(`${id}.s${i}`);
    if (e.k === "seg") { commands.push({ type: "addPart", part: { ...base, ref: line, kind: "line", a, b } }); return; }
    const centre = drawnRef(`${id}.c${i}`);
    const m = mv[i]!.edge as Extract<Edge2, { k: "arc" }>;
    commands.push({ type: "addPart", part: { ...base, ref: centre, kind: "corner", at: liftOf(pl, m.c) } });
    commands.push({ type: "addPart", part: { ...base, ref: line, kind: "line", a, b, center: centre, ccw: e.ccw } });
    commands.push({ type: "addRelation", relation: { id: formatId("r", ++rid), kind: "arcEnds", parts: [line, centre] } });
  });
  return { type: "batch", commands };
}

/** The outlines of every loop of a flat face of the body, outer and holes, each with the side the material is on, so offsetting the face moves all of them (`in_228`). Null unless the selection is one flat face with more than one loop. */
export function bodyOutlines(scene: Scene, parts: Part[]): { loops: Outline[] } | null {
  const only = parts.length === 1 ? parts[0]! : null;
  if (only?.kind !== "plane" || only.origin !== "body" || only.curved || only.rounded || !only.mesh) return null;
  const refs = faceEdges(scene, only);
  const lines = refs.map((r) => scene.parts[r]).filter((l): l is Line => l?.kind === "line");
  // the loops: edges joined at shared corners
  const parent: number[] = lines.map((_, i) => i);
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i]!)));
  const at = new Map<Ref, number>();
  lines.forEach((l, i) => { for (const c of [l.a, l.b]) { const j = at.get(c); if (j === undefined) at.set(c, i); else parent[find(i)] = find(j); } });
  const groups = new Map<number, Line[]>();
  lines.forEach((l, i) => groups.set(find(i), [...(groups.get(find(i)) ?? []), l]));
  if (groups.size < 2) return null;
  const pl = only;
  const tris: [V2, V2, V2][] = [];
  const m = only.mesh;
  for (let i = 0; i + 8 < m.length; i += 9) tris.push([localOf(pl, [m[i]!, m[i + 1]!, m[i + 2]!]), localOf(pl, [m[i + 3]!, m[i + 4]!, m[i + 5]!]), localOf(pl, [m[i + 6]!, m[i + 7]!, m[i + 8]!])]);
  const inside = (p: V2): boolean => tris.some(([a, b, c]) => { const d = (u: V2, v: V2, w: V2) => (u[0] - w[0]) * (v[1] - w[1]) - (v[0] - w[0]) * (u[1] - w[1]); const [d1, d2, d3] = [d(p, a, b), d(p, b, c), d(p, c, a)]; return !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0)); });
  const loops: Outline[] = [];
  for (const g of groups.values()) { const o = bodyOutline(scene, g, inside); if (!o) return null; loops.push(o); }
  return { loops };
}

/** Where on the outline the arrow stands when the pointer was at `p` (a point on the plane): the nearest point of the nearest edge, and the way out there (`in_244`). */
export function outlineNear(scene: Scene, o: Outline, p: Vec3): { origin: Vec3; normal: Vec3; dist: number } | null {
  const pl = scene.parts[o.plane];
  if (!pl || pl.kind !== "plane") return null;
  const q = localOf(pl, p);
  let best: { at: V2; t: number; e: Edge2; d: number } | null = null;
  for (const e of o.edges) {
    let t: number;
    if (e.k === "seg") {
      const d: V2 = [e.q[0] - e.p[0], e.q[1] - e.p[1]];
      t = Math.min(1, Math.max(0, ((q[0] - e.p[0]) * d[0] + (q[1] - e.p[1]) * d[1]) / (d[0] * d[0] + d[1] * d[1] || 1)));
    } else {
      // along the arc: the angle of the pointer from the centre, as a fraction of the sweep (clamped to the arc's ends)
      const a0 = Math.atan2(e.p[1] - e.c[1], e.p[0] - e.c[0]);
      const a1 = Math.atan2(e.q[1] - e.c[1], e.q[0] - e.c[0]);
      let sweep = e.ccw ? (a1 - a0 + 4 * Math.PI) % (2 * Math.PI) : -((a0 - a1 + 4 * Math.PI) % (2 * Math.PI));
      if (Math.abs(sweep) < 1e-9) sweep = e.ccw ? 2 * Math.PI : -2 * Math.PI;
      const ap = Math.atan2(q[1] - e.c[1], q[0] - e.c[0]);
      const k = e.ccw ? (ap - a0 + 4 * Math.PI) % (2 * Math.PI) : (a0 - ap + 4 * Math.PI) % (2 * Math.PI);
      t = k / Math.abs(sweep);
      if (t > 1) t = k - Math.abs(sweep) < 2 * Math.PI - k ? 1 : 0;
    }
    const at = pointAt(e, t);
    const d = Math.hypot(at[0] - q[0], at[1] - q[1]);
    if (!best || d < best.d) best = { at, t, e, d };
  }
  if (!best) return null;
  const left: V2 = [-tangent(best.e, best.t)[1], tangent(best.e, best.t)[0]];
  const outward: V2 = [-o.side * left[0], -o.side * left[1]];
  return { origin: liftOf(pl, best.at), normal: add(scale(pl.u, outward[0]), scale(pl.v, outward[1])), dist: best.d };
}

/**
 * A flat face of the body as a sketch of its own: every loop of its outline (the outer one and the holes) drawn exactly, on a drawn plane that goes with the body (`dec_revolve_body_face`), so what is made of a drawn figure
 * (a revolve) can be made of the face. Null when the face is not flat or its edges are not lines and arcs.
 */
export function faceSketchCommand(scene: Scene, parts: Part[]): Command | null {
  const multi = bodyOutlines(scene, parts);
  const loops = multi ? multi.loops : [bodyOutline(scene, parts)];
  if (!loops.length || loops.some((o) => !o || !o.closed)) return null;
  let sc = scene;
  const commands: Command[] = [];
  for (const loop of loops as Outline[]) {
    const c = outlineCommand(sc, loop, 0, true);
    if (!c) return null;
    const next = apply(sc, c);
    if (!next.ok) return null;
    commands.push(c);
    sc = next.value;
  }
  return { type: "batch", commands };
}
