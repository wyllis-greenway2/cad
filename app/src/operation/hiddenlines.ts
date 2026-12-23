// A view's hidden lines without what a visible line already draws (ISO 128: where a hidden and a visible edge fall on one another the visible one is drawn). The kernel answers with both, so a box seen from the front had its
// outline dashed under the solid line, on the sheet and as a second set of lines in the files. Lines, the pieces of polylines, arcs and circles; what only partly falls on a visible one keeps the rest. Pure.
import type { ViewPiece } from "./drawing.ts";
import { circleThrough } from "./sheetops.ts";

type P = [number, number];
type Span = [number, number];
const NEAR = 0.001; // (mm of the model)
const TAU = Math.PI * 2;
const wrap = (a: number): number => ((a % TAU) + TAU) % TAU;

/** What is left of 0..length with the spans taken out. */
function left(length: number, taken: Span[], near: number): Span[] {
  const out: Span[] = [];
  let at = 0;
  for (const [a, b] of [...taken].sort((x, y) => x[0] - y[0])) {
    if (a - at > near && at < length) out.push([at, Math.min(a, length)]);
    at = Math.max(at, b);
  }
  if (length - at > near) out.push([at, length]);
  return out.filter(([a, b]) => b - a > near);
}

/** The parts of a segment no visible segment lies over. */
function segmentLeft(a: P, b: P, visible: readonly [P, P][]): [P, P][] {
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (length <= NEAR) return [];
  const u: P = [(b[0] - a[0]) / length, (b[1] - a[1]) / length];
  const along = (p: P): number => (p[0] - a[0]) * u[0] + (p[1] - a[1]) * u[1];
  const off = (p: P): number => Math.abs((p[0] - a[0]) * u[1] - (p[1] - a[1]) * u[0]);
  const taken = visible.filter(([p, q]) => off(p) < NEAR && off(q) < NEAR).map(([p, q]): Span => [Math.min(along(p), along(q)), Math.max(along(p), along(q))]);
  const point = (t: number): P => [a[0] + u[0] * t, a[1] + u[1] * t];
  return left(length, taken, NEAR).map(([s, e]) => [s <= NEAR ? a : point(s), e >= length - NEAR ? b : point(e)]);
}

interface Round { c: P; r: number; from: number; sweep: number }
/** An arc or a circle as its centre, radius, first angle and how far round it goes (anticlockwise); null for another piece. */
function roundOf(q: ViewPiece): Round | null {
  if (q.k === "circle") return { c: q.c, r: q.r, from: 0, sweep: TAU };
  if (q.k !== "arc") return null;
  const c = circleThrough(q.a, q.mid, q.b);
  if (!c) return null;
  const angle = (p: P): number => Math.atan2(p[1] - c.c[1], p[0] - c.c[0]);
  const up = wrap(angle(q.mid) - angle(q.a)) < wrap(angle(q.b) - angle(q.a));
  const from = angle(up ? q.a : q.b);
  return { c: c.c, r: c.r, from, sweep: wrap(angle(up ? q.b : q.a) - from) };
}

export function uncovered(hidden: readonly ViewPiece[], visible: readonly ViewPiece[]): ViewPiece[] {
  const segments: [P, P][] = [];
  const rounds: Round[] = [];
  for (const q of visible) {
    if (q.k === "line") segments.push([q.a, q.b]);
    else if (q.k === "poly") for (let i = 1; i < q.pts.length; i++) segments.push([q.pts[i - 1]!, q.pts[i]!]);
    else { const r = roundOf(q); if (r) rounds.push(r); else if (q.k === "arc") segments.push([q.a, q.b]); }
  }
  const out: ViewPiece[] = [];
  for (const q of hidden) {
    if (q.k === "line") { for (const [a, b] of segmentLeft(q.a, q.b, segments)) out.push({ k: "line", a, b }); continue; }
    if (q.k === "poly") {
      let run: P[] = [];
      const end = (): void => { if (run.length > 1) out.push({ k: "poly", pts: run }); run = []; };
      for (let i = 1; i < q.pts.length; i++) {
        for (const [a, b] of segmentLeft(q.pts[i - 1]!, q.pts[i]!, segments)) {
          if (run[run.length - 1] !== a) { end(); run = [a]; }
          run.push(b);
        }
      }
      end();
      continue;
    }
    const h = roundOf(q);
    if (!h) { if (q.k === "arc") for (const [a, b] of segmentLeft(q.a, q.b, segments)) out.push({ k: "line", a, b }); continue; }
    const near = NEAR / Math.max(h.r, NEAR);
    const taken = rounds.filter((v) => Math.hypot(v.c[0] - h.c[0], v.c[1] - h.c[1]) < NEAR && Math.abs(v.r - h.r) < NEAR).flatMap((v): Span[] => { const s = wrap(v.from - h.from); return [[s, s + v.sweep], [s - TAU, s - TAU + v.sweep]]; });
    if (!taken.length) { out.push(q); continue; }
    const at = (t: number): P => [h.c[0] + h.r * Math.cos(h.from + t), h.c[1] + h.r * Math.sin(h.from + t)];
    for (const [s, e] of left(h.sweep, taken, near)) out.push({ k: "arc", a: at(s), mid: at((s + e) / 2), b: at(e) });
  }
  return out;
}
