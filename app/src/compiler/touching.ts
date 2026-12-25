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
