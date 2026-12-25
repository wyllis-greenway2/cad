// A hole that touches the line round it (or another hole) is made, and leaves a wall with no thickness: the mesh of it is not watertight (`in_3484`). Found in the drawing the kernel is given; whether the model still has such a wall is read from its mesh (`pinchedEdges`).
import type { KernelOp } from "./kernel/adapter.ts";

export const ZERO_WALL = "a hole touches a line here, leaving a wall with no thickness: an STL of it is not watertight";

type P = [number, number];
/** A straight piece, or an arc from the angle `from` counter-clockwise over `span` (a whole circle has no ends). */
type Piece = { a: P; b: P } | { c: P; r: number; from: number; span: number; ends: P[] };
const EPS = 1e-5, TURN = 2 * Math.PI;
const dist = (p: P, q: P): number => Math.hypot(p[0] - q[0], p[1] - q[1]);
const angle = (c: P, p: P): number => Math.atan2(p[1] - c[1], p[0] - c[0]);

function piece(a: P, m: P | null, b: P): Piece {
  if (!m) return { a, b };
  const d = 2 * (a[0] * (m[1] - b[1]) + m[0] * (b[1] - a[1]) + b[0] * (a[1] - m[1]));
  if (Math.abs(d) < 1e-9) return { a, b };
  const sq = (p: P): number => p[0] * p[0] + p[1] * p[1];
  const c: P = [(sq(a) * (m[1] - b[1]) + sq(m) * (b[1] - a[1]) + sq(b) * (a[1] - m[1])) / d, (sq(a) * (b[0] - m[0]) + sq(m) * (a[0] - b[0]) + sq(b) * (m[0] - a[0])) / d];
  const ccw = (m[0] - a[0]) * (b[1] - a[1]) - (m[1] - a[1]) * (b[0] - a[0]) > 0;
  const from = angle(c, ccw ? a : b), to = angle(c, ccw ? b : a);
  return { c, r: dist(c, a), from, span: (((to - from) % TURN) + TURN) % TURN, ends: [a, b] };
}
/** The pieces of a sketch of the graph: a circle, or a polygon whose sides may be arcs. */
function outline(op: KernelOp): Piece[] {
  const o = op as unknown as { shape?: string; at?: P; radius?: number; points?: P[]; mids?: (P | null)[] };
  if (o.shape === "circle" && o.at && o.radius) return [{ c: o.at, r: o.radius, from: 0, span: TURN, ends: [] }];
  const pts = o.shape === "polygon" ? o.points ?? [] : [];
  return pts.map((p, i) => piece(p, o.mids?.[i] ?? null, pts[(i + 1) % pts.length]!));
}
const inSweep = (q: Extract<Piece, { c: P }>, p: P): boolean => q.span >= TURN || (((angle(q.c, p) - q.from) % TURN) + TURN) % TURN <= q.span + 1e-7;
const on = (p: P, q: Piece): boolean => {
  if ("c" in q) return Math.abs(dist(q.c, p) - q.r) <= EPS && inSweep(q, p);
  const dx = q.b[0] - q.a[0], dy = q.b[1] - q.a[1], t = Math.max(0, Math.min(1, ((p[0] - q.a[0]) * dx + (p[1] - q.a[1]) * dy) / (dx * dx + dy * dy || 1)));
  return dist(p, [q.a[0] + t * dx, q.a[1] + t * dy]) <= EPS;
};
const ends = (q: Piece): P[] => ("c" in q ? q.ends : [q.a, q.b]);
function touch(p: Piece, q: Piece): boolean {
  if (ends(p).some((e) => on(e, q)) || ends(q).some((e) => on(e, p))) return true;
  if ("c" in p && "c" in q) {
    const d = dist(p.c, q.c);
    if (d <= EPS) return false;
    const at = (s: number): P => [p.c[0] + ((q.c[0] - p.c[0]) / d) * p.r * s, p.c[1] + ((q.c[1] - p.c[1]) / d) * p.r * s];
    return [1, -1].some((s) => on(at(s), p) && on(at(s), q));
  }
  const [arc, seg] = "c" in p ? [p, q] : [q, p];
  if (!("c" in arc) || "c" in seg) return false; // (two straight pieces that meet do so at an end of one)
  const dx = seg.b[0] - seg.a[0], dy = seg.b[1] - seg.a[1], t = ((arc.c[0] - seg.a[0]) * dx + (arc.c[1] - seg.a[1]) * dy) / (dx * dx + dy * dy || 1);
  const foot: P = [seg.a[0] + t * dx, seg.a[1] + t * dy];
  return t >= 0 && t <= 1 && on(foot, arc);
}

/** A piece or a whole loop with the box round it (an arc's is its whole circle's): what is apart cannot touch, and is not looked at. Without this, a plate of many many-sided holes took seconds at every compile. */
type Box = readonly [number, number, number, number];
const boxOf = (q: Piece): Box => ("c" in q ? [q.c[0] - q.r, q.c[1] - q.r, q.c[0] + q.r, q.c[1] + q.r] : [Math.min(q.a[0], q.b[0]), Math.min(q.a[1], q.b[1]), Math.max(q.a[0], q.b[0]), Math.max(q.a[1], q.b[1])]);
const near = (a: Box, b: Box): boolean => a[0] <= b[2] + EPS && b[0] <= a[2] + EPS && a[1] <= b[3] + EPS && b[1] <= a[3] + EPS;
interface Loop { box: Box; pieces: { q: Piece; box: Box }[] }
function loopOf(pieces: Piece[]): Loop {
  const boxed = pieces.map((q) => ({ q, box: boxOf(q) }));
  const box = boxed.reduce<Box>((a, { box: b }) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])], [Infinity, Infinity, -Infinity, -Infinity]);
  return { box, pieces: boxed };
}
function loopsTouch(l: Loop, m: Loop): boolean {
  if (!near(l.box, m.box)) return false;
  const theirs = m.pieces.filter((p) => near(p.box, l.box));
  return l.pieces.some((p) => near(p.box, m.box) && theirs.some((t) => near(p.box, t.box) && touch(p.q, t.q)));
}

/** How far a circle may run past what it touches and still be taken as only touching it (mm): the rounding of corners and crossings, far below what anyone draws. */
const PAST = 1e-4;
/** How far a corner between two straight sides may stand off the line of its neighbours and still be a point on that one side (mm): a side split where a hole touches it, the point rounded. */
const KINK = 5e-6;
/** The polygon with each end of a curved side that is a few millionths off a hole's circle put on it: the joint of two arcs where the hole touches them, rounded. A corner of two straight sides is left (it stays on its line). */
function onCircle(op: KernelOp, c: P, r: number): KernelOp {
  const o = op as unknown as Sketch;
  if (o.shape !== "polygon" || !o.points) return op;
  const pts = o.points.slice(), n = pts.length;
  let moved = false;
  for (let i = 0; i < n; i++) {
    if (!o.mids?.[i] && !o.mids?.[(i + n - 1) % n]) continue;
    const p = pts[i]!, d = dist(c, p);
    if (Math.abs(d - r) > 1e-10 && Math.abs(d - r) <= KINK) { pts[i] = [c[0] + ((p[0] - c[0]) * r) / d, c[1] + ((p[1] - c[1]) * r) / d]; moved = true; }
  }
  return moved ? ({ ...op, points: pts } as KernelOp) : op;
}

/** How far the circle of middle `c` and radius `r` runs past the piece `q` (more than 0: it crosses it). Only a place on the piece counts. */
function past(c: P, r: number, q: Piece): number {
  if ("c" in q) {
    const d = dist(c, q.c);
    if (d <= EPS) return 0;
    // (from outside it, the two radii past their distance apart; from inside it, the far side of the circle past its rim)
    const at = angle(q.c, c), on = !q.ends.length || (((at - q.from) % TURN) + TURN) % TURN <= q.span;
    const over = [on ? (d >= q.r ? r + q.r - d : d + r - q.r) : 0, ...q.ends.map((e) => r - dist(c, e))];
    return Math.max(0, ...over.filter((x) => x <= PAST));
  }
  const dx = q.b[0] - q.a[0], dy = q.b[1] - q.a[1], len = dx * dx + dy * dy;
  const t = len ? Math.max(0, Math.min(1, ((c[0] - q.a[0]) * dx + (c[1] - q.a[1]) * dy) / len)) : 0;
  const over = r - dist(c, [q.a[0] + t * dx, q.a[1] + t * dy]);
  return over <= PAST ? Math.max(0, over) : 0;
}

type Sketch = { shape?: string; at?: P; radius?: number; points?: P[]; mids?: (P | null)[]; exacts?: unknown[] };
/** The polygon with each corner that stands a hair off the straight run of its two straight sides put on it; the same object when there is none. */
function straightened(op: KernelOp): KernelOp {
  const o = op as unknown as Sketch;
  if (o.shape !== "polygon" || !o.points) return op;
  const pts = o.points.slice(), n = pts.length;
  const curved = (i: number): boolean => !!(o.mids?.[i] || o.exacts?.[i]);
  let moved = false;
  for (let i = 0; n > 2 && i < n; i++) {
    if (curved(i) || curved((i + n - 1) % n)) continue;
    const a = pts[(i + n - 1) % n]!, p = pts[i]!, b = pts[(i + 1) % n]!;
    const dx = b[0] - a[0], dy = b[1] - a[1], len = dx * dx + dy * dy;
    const t = len ? ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len : -1;
    const foot: P = [a[0] + t * dx, a[1] + t * dy], off = dist(p, foot);
    if (t > 0 && t < 1 && off > 1e-10 && off <= KINK) { pts[i] = foot; moved = true; }
  }
  return moved ? ({ ...op, points: pts } as KernelOp) : op;
}

/**
 * A hole drawn to touch the line round it, or another hole, comes with numbers a few millionths of a mm out (crossings are rounded, a corner on a rim is moved onto it), and the kernel could not take that:
 * a round hole that ran past a side made a face whose boundaries cross, drawn and exported with no top and bottom; a side split at the touch and left a hair bent made the holed figure no solid.
 * The point is put back on its straight side (or, where arcs meet, onto the circle), and such a circle is made that hair smaller, so that it only touches. What is worked out is found in figures with holes,
 * and then given to every sketch of the graph that has that point or that circle on that plane: the disc that fills the hole stays the size of the hole (a disc left larger than it was taken as cutting the ring away).
 */
export function easeTouching(ops: KernelOp[]): KernelOp[] {
  const at = new Map(ops.map((o, i) => [o.id, i]));
  const points = new Map<string, P>(), radii = new Map<string, number>();
  const plane = (op: KernelOp): string => JSON.stringify((op as unknown as { frame?: unknown }).frame ?? null);
  const pointKey = (op: KernelOp, p: P): string => `${plane(op)}${p[0]},${p[1]}`;
  const circleKey = (op: KernelOp): string => { const c = op as unknown as Sketch; return `${plane(op)}${c.at},${c.radius}`; };
  const ease = (f: { profile?: string; holes?: string[] }): void => {
    if (!f.holes?.length || !f.profile) return;
    const ids = [f.profile, ...f.holes].flatMap((id) => { const i = at.get(id); return i === undefined ? [] : [i]; });
    const loops = ids.map((i) => straightened(ops[i]!));
    for (let h = 1; h < loops.length; h++) {
      const c = loops[h] as unknown as Sketch;
      if (c.shape !== "circle" || !c.at || typeof c.radius !== "number") continue;
      for (let k = 0; k < loops.length; k++) if (k !== h) loops[k] = onCircle(loops[k]!, c.at, c.radius);
      let r = c.radius;
      for (let k = 0; k < loops.length; k++) if (k !== h) for (const q of outline(loops[k]!)) r -= past(c.at, r, q);
      if (r < c.radius) { loops[h] = { ...loops[h]!, radius: r } as KernelOp; const key = circleKey(ops[ids[h]!]!); radii.set(key, Math.min(r, radii.get(key) ?? r)); }
    }
    ids.forEach((i, k) => {
      const was = (ops[i] as unknown as Sketch).points, now = (loops[k] as unknown as Sketch).points;
      was?.forEach((p, n) => { const q = now![n]!; if (q !== p) points.set(pointKey(ops[i]!, p), q); });
    });
  };
  for (const o of ops) { const f = o as unknown as { profile?: string; holes?: string[]; also?: { profile?: string; holes?: string[] }[] }; ease(f); f.also?.forEach(ease); }
  if (!points.size && !radii.size) return ops;
  return ops.map((op) => {
    if (op.type !== "sketch") return op;
    const o = op as unknown as Sketch;
    if (o.shape === "circle") { const r = radii.get(circleKey(op)); return r === undefined ? op : ({ ...op, radius: r } as KernelOp); }
    if (!o.points?.some((p) => points.has(pointKey(op, p)))) return op;
    return { ...op, points: o.points.map((p) => points.get(pointKey(op, p)) ?? p) } as KernelOp;
  });
}

/** The ids of the operations made from a figure that has a hole touching its outline or another of its holes. */
export function touchingHoles(ops: readonly KernelOp[]): string[] {
  const sketches = new Map(ops.filter((o) => o.type === "sketch").map((o) => [o.id, o]));
  const shape = (id: string): Loop => { const sk = sketches.get(id); return loopOf(sk ? outline(sk) : []); };
  const touches = (f: { profile?: string; holes?: string[] }): boolean => {
    if (!f.holes?.length || !f.profile) return false;
    const loops = [f.profile, ...f.holes].map(shape);
    return loops.some((l, i) => loops.slice(i + 1).some((m) => loopsTouch(l, m)));
  };
  return ops.filter((o) => { const f = o as unknown as { profile?: string; holes?: string[]; also?: { profile?: string; holes?: string[] }[] }; return touches(f) || !!f.also?.some(touches); }).map((o) => o.id);
}
