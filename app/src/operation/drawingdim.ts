// DIMENSIONS ON A SHEET (`dec_drawings`, `in_2717`): picking the things of a view to measure (a line, a curve, a corner), what each pick or pair of picks measures, how a dimension is drawn (witness lines, a dashed
// line with arrows, the number: the same marks as the sketch's dimensions), and finding the things again when the views are made again from a changed model. Pure data in, data out: the page puts the marks on
// the sheet as SVG (`opsToSvg`) and the PDF and DXF writers take the same operations.
//
// A dimension is stored as what it measures and where it was set down, in the view's own frame (`DimRef`, `Dimension`). The kernel gives the lines of a view no lasting names, so when the views are made again
// each thing is looked for again: the nearest of the same kind within a tenth of the view's size (a dimension whose thing is not there any more is drawn red and says "lost" in place of its number: the
// old number is not true any more; Pick again takes what it measures anew).
import type { DimRef, Dimension, Drawing, Note, Placed, ViewPiece, ViewPieces } from "./drawing.ts";
import { extentOf, inkOf, layout, sheetMm, styleOf } from "./drawing.ts";
import { SHEET } from "../shared/style.ts";
import type { Op, P, Pen } from "./sheetops.ts";
import { circleThrough, opsToSvg } from "./sheetops.ts";
import { t, type Say } from "../shared/i18n.ts";
import { formatLength, formatLengthWithUnit, styleNow, type NumberStyle } from "../shared/units.ts";
import { fxn, decimals, angleFormat, dmsText } from "../shared/numbers.ts";

const NOTE: string = SHEET.note, TEAL: string = SHEET.teal, LOST: string = SHEET.lost;
const TAU = Math.PI * 2;
const norm = (a: number): number => ((a % TAU) + TAU) % TAU;
const sub = (a: P, b: P): P => [a[0] - b[0], a[1] - b[1]];
const add = (a: P, b: P): P => [a[0] + b[0], a[1] + b[1]];
const mul = (a: P, k: number): P => [a[0] * k, a[1] * k];
const dot = (a: P, b: P): number => a[0] * b[0] + a[1] * b[1];
const crs = (a: P, b: P): number => a[0] * b[1] - a[1] * b[0];
const len = (a: P): number => Math.hypot(a[0], a[1]);
const unit = (a: P): P => { const l = len(a) || 1; return [a[0] / l, a[1] / l]; };
const left = (a: P): P => [-a[1], a[0]];

// ---- the things of a view ----
interface Curve { c: P; r: number; full: boolean; pts: P[] }
interface Geo { lines: { a: P; b: P }[]; curves: Curve[]; points: P[] }
function arcSample(a: P, mid: P, b: P, c: P): P[] {
  const [ta, tm, tb] = [Math.atan2(a[1] - c[1], a[0] - c[0]), Math.atan2(mid[1] - c[1], mid[0] - c[0]), Math.atan2(b[1] - c[1], b[0] - c[0])];
  const up = norm(tm - ta) < norm(tb - ta);
  const span = up ? norm(tb - ta) : -norm(ta - tb);
  const r = Math.hypot(a[0] - c[0], a[1] - c[1]);
  return Array.from({ length: 25 }, (_, i) => { const t = ta + (span * i) / 24; return [c[0] + r * Math.cos(t), c[1] + r * Math.sin(t)] as P; });
}
/** The lines, curves and corners of a view's pieces (the hidden ones too when the view shows them). */
export function geoOf(l: ViewPieces | undefined, withHidden: boolean): Geo {
  const g: Geo = { lines: [], curves: [], points: [] };
  if (!l || l.pending) return g; // (the boxes that stand for a view still being made are nothing to measure)
  const each = (q: ViewPiece): void => {
    if (q.k === "line") { g.lines.push({ a: q.a, b: q.b }); g.points.push(q.a, q.b); }
    else if (q.k === "arc") { const c = circleThrough(q.a, q.mid, q.b); if (c) g.curves.push({ c: c.c, r: c.r, full: false, pts: arcSample(q.a, q.mid, q.b, c.c) }); g.points.push(q.a, q.b); }
    else if (q.k === "circle") { g.curves.push({ c: q.c, r: q.r, full: true, pts: Array.from({ length: 49 }, (_, i) => [q.c[0] + q.r * Math.cos((TAU * i) / 48), q.c[1] + q.r * Math.sin((TAU * i) / 48)] as P) }); g.points.push(q.c); }
    else if (q.pts.length) g.points.push(q.pts[0]!, q.pts[q.pts.length - 1]!);
  };
  l.visible.forEach(each);
  if (withHidden) l.hidden.forEach(each);
  return g;
}
const toSheet = (p: Placed) => (q: readonly [number, number]): P => [p.at[0] + (q[0] - p.centre[0]) * p.view.scale, p.at[1] + (q[1] - p.centre[1]) * p.view.scale];
const toView = (p: Placed, s: readonly [number, number]): P => [p.centre[0] + (s[0] - p.at[0]) / p.view.scale, p.centre[1] + (s[1] - p.at[1]) / p.view.scale];
const distSeg = (q: P, a: P, b: P): number => { const ab = sub(b, a), t = Math.max(0, Math.min(1, dot(sub(q, a), ab) / (dot(ab, ab) || 1))); return len(sub(q, add(a, mul(ab, t)))); };

/** What the pointer is over: a thing of a view (as a reference), and the polyline of a curve for drawing it lit. */
export interface Picked { view: string; ref: DimRef; pts?: P[] }
/**
 * The thing of a view nearest the point of the sheet (millimetres): a line or a curve within `tol`, and, with `corners` (Shift), a corner within a little more, which wins over the line it is on.
 */
export function pickAt(d: Drawing, lines: Record<string, ViewPieces>, p: readonly [number, number], corners: boolean, tol = 2.5): Picked | null {
  const s = tol / 2.5; // (the helps below shrink with the reach: zoomed in, the pointer can stand between things)
  // (the nearest thing wins, but a corner is helped by 1.5 mm and a curve by 0.8 mm over a line: a corner is where its lines end, so it would never be nearer than they are, and a small round between two lines is
  // never nearer than they are either; without the help neither could be picked, `in_2732`: the page check found a round of 0.5 mm that no click could take)
  let best: Picked | null = null, bs = Infinity;
  const placed = layout(d, lines);
  const take = (pk: Picked, dist: number, help: number, reach: number): void => { if (dist <= reach && dist - help < bs) { best = pk; bs = dist - help; } };
  for (const pl of placed) {
    const g = geoOf(lines[pl.view.id], pl.view.hidden), q = toView(pl, p), k = pl.view.scale;
    if (corners) for (const pt of g.points) take({ view: pl.view.id, ref: { k: "point", p: pt } }, len(sub(q, pt)) * k, 1.5 * s, tol + 1.5 * s);
    for (const l of g.lines) take({ view: pl.view.id, ref: { k: "line", a: l.a, b: l.b } }, distSeg(q, l.a, l.b) * k, 0, tol);
    for (const c of g.curves) {
      let dd = Infinity;
      for (let i = 1; i < c.pts.length; i++) dd = Math.min(dd, distSeg(q, c.pts[i - 1]!, c.pts[i]!));
      take({ view: pl.view.id, ref: { k: "curve", c: c.c, r: c.r, full: c.full }, pts: c.pts }, dd * k, 0.8 * s, tol);
    }
  }
  return best;
}
// ---- finding a thing again ----
/** How far apart two things of one kind are, as a thing is looked for again. */
function apartRefs(q: DimRef, r: DimRef): number {
  if (q.k === "point" && r.k === "point") return len(sub(q.p, r.p));
  if (q.k === "line" && r.k === "line") return Math.min(Math.max(len(sub(q.a, r.a)), len(sub(q.b, r.b))), Math.max(len(sub(q.a, r.b)), len(sub(q.b, r.a))));
  if (q.k === "curve" && r.k === "curve") return q.full === r.full ? len(sub(q.c, r.c)) + Math.abs(q.r - r.r) : Infinity;
  return Infinity;
}
/** Every thing of a view of the kind of `r`. */
const ofKind = (r: DimRef, g: Geo): DimRef[] => r.k === "point" ? g.points.map((p) => ({ k: "point", p })) : r.k === "line" ? g.lines.map((l) => ({ k: "line", a: l.a, b: l.b })) : g.curves.map((c) => ({ k: "curve", c: c.c, r: c.r, full: c.full }));
/** How near a thing is looked for again: a tenth of the view's size. */
const reachIn = (pieces: ViewPieces, hidden: boolean): number => { const e = extentOf(pieces, hidden); return Math.max(0.5, e ? 0.1 * Math.hypot(e.max[0] - e.min[0], e.max[1] - e.min[1]) : 1); };
/** The most of the other things near one that a dimension keeps. */
const OTHERS_MOST = 8;
/**
 * The other things that stand within reach of each end of a dimension (`Dimension.others`): the views' lines have no names, so this is what says later that the thing taken is not the one measured but one that was
 * already there beside it. Nothing while the view is not made.
 */
function withOthers(m: Dimension, pieces: ViewPieces | undefined, hidden: boolean): Dimension {
  const { others: _was, ...rest } = m;
  if (!pieces || pieces.pending) return rest;
  const g = geoOf(pieces, hidden), tol = reachIn(pieces, hidden);
  const near = (r: DimRef): DimRef[] => {
    const out: DimRef[] = [];
    for (const q of ofKind(r, g).filter((q) => apartRefs(q, r) > 1e-3 && apartRefs(q, r) <= tol).sort((x, y) => apartRefs(x, r) - apartRefs(y, r))) if (out.length < OTHERS_MOST && !out.some((o) => apartRefs(o, q) <= 1e-3)) out.push(q);
    return out;
  };
  const a = near(m.a), b = m.b ? near(m.b) : [];
  return a.length || b.length ? { ...rest, others: { ...(a.length ? { a } : {}), ...(b.length ? { b } : {}) } } : rest;
}
/** `tie`: another thing fits about as well; `near`: another is comparably close, though the one taken fits better. */
interface Found { ref: DimRef; tie: boolean; near: boolean }
function resolveRef(r: DimRef, g: Geo, tol: number): Found | null {
  const all: { ref: DimRef; d: number }[] = [];
  if (r.k === "point") for (const p of g.points) all.push({ ref: { k: "point", p }, d: len(sub(p, r.p)) });
  else if (r.k === "line") for (const l of g.lines) all.push({ ref: { k: "line", a: l.a, b: l.b }, d: Math.min(Math.max(len(sub(l.a, r.a)), len(sub(l.b, r.b))), Math.max(len(sub(l.a, r.b)), len(sub(l.b, r.a)))) });
  else for (const c of g.curves) if (c.full === r.full) all.push({ ref: { k: "curve", c: c.c, r: c.r, full: c.full }, d: len(sub(c.c, r.c)) + Math.abs(c.r - r.r) });
  let best: { ref: DimRef; d: number } | null = null;
  for (const x of all) if (x.d <= tol && (!best || x.d <= best.d)) best = x;
  if (!best) return null;
  // (the same thing drawn twice, as the two rims of a hole seen along it, is one thing)
  const same = (q: DimRef): boolean => q.k === "point" && best.ref.k === "point" ? len(sub(q.p, best.ref.p)) <= 1e-3 : q.k === "line" && best.ref.k === "line" ? Math.min(Math.max(len(sub(q.a, best.ref.a)), len(sub(q.b, best.ref.b))), Math.max(len(sub(q.a, best.ref.b)), len(sub(q.b, best.ref.a)))) <= 1e-3 : q.k === "curve" && best.ref.k === "curve" && len(sub(q.c, best.ref.c)) + Math.abs(q.r - best.ref.r) <= 1e-3;
  const rival = (k: number): boolean => best.d > 1e-3 && all.some((x) => !same(x.ref) && x.d <= best.d * k);
  // (how far the one taken has moved says nothing by itself: a size made larger moves it as far, `in_3487`)
  return { ref: best.ref, tie: rival(1.2), near: rival(1.5) };
}
/** A dimension with its things found again in the views as they are now; `lost` when one is not there or two fit alike, `unsure` when another thing was nearly as close as the one taken, `waiting` while the view is not made yet (nothing is known, so no number is said). */
function resolveDim(m: Dimension, lines: Record<string, ViewPieces>, d: Drawing): { dim: Dimension; lost: boolean; unsure: boolean; waiting?: true } {
  const view = d.views.find((v) => v.id === m.view);
  const pieces = lines[m.view];
  if (!view || !pieces || pieces.pending) return { dim: m, lost: false, unsure: false, waiting: true }; // (the views are not made yet: it stands where it was)
  const tol = reachIn(pieces, view.hidden);
  const g = geoOf(pieces, view.hidden);
  const a = resolveRef(m.a, g, tol), b = m.b ? resolveRef(m.b, g, tol) : null;
  // (two ends that were apart and are now found as one thing: one of them is gone and the other stood in for it)
  if (!a || (m.b && !b) || a.tie || b?.tie || (b && m.b && JSON.stringify(a.ref) === JSON.stringify(b.ref) && JSON.stringify(m.a) !== JSON.stringify(m.b))) return { dim: m, lost: true, unsure: false };
  // (not where it was, and where one of the others stood when the dimension was made)
  const stoodIn = (found: DimRef, was: DimRef, others: DimRef[] | undefined): boolean => apartRefs(found, was) > 1e-3 && !!others?.some((o) => apartRefs(found, o) <= 1e-3);
  const unsure = a.near || !!b?.near || stoodIn(a.ref, m.a, m.others?.a) || (!!b && stoodIn(b.ref, m.b!, m.others?.b));
  return { dim: { ...m, a: a.ref, ...(b ? { b: b.ref } : {}) }, lost: false, unsure };
}

// ---- what a dimension measures ----
type Seg = { a: P; b: P };
type Shape =
  | { kind: "aligned"; A: P; B: P; between?: true; /** the line each end stands on, when it does not stand on the end of one (its witness line starts at that line) */ wa?: Seg; wb?: Seg }
  | { kind: "angle"; V: P; l1: Seg; l2: Seg }
  | { kind: "curve"; c: P; r: number; full: boolean };
const footOn = (p: P, a: P, b: P): P => { const u = unit(sub(b, a)); return add(a, mul(u, dot(sub(p, a), u))); };
const nearOn = (p: P, a: P, b: P): P => { const ab = sub(b, a), t = Math.max(0, Math.min(1, dot(sub(p, a), ab) / (dot(ab, ab) || 1))); return add(a, mul(ab, t)); };
/** What the refs measure, in the frame they are in; null for a pair that measures nothing (a curve with another thing, a corner alone). */
function shapeOf(a: DimRef, b: DimRef | undefined, at: P): Shape | null {
  if (!b) { if (a.k === "line") return { kind: "aligned", A: a.a, B: a.b }; if (a.k === "curve") return { kind: "curve", c: a.c, r: a.r, full: a.full }; return null; }
  if (a.k === "curve" || b.k === "curve") return null;
  if (a.k === "point" && b.k === "point") return { kind: "aligned", A: a.p, B: b.p };
  if (a.k === "point" && b.k === "line") return { kind: "aligned", A: a.p, B: footOn(a.p, b.a, b.b), wb: { a: b.a, b: b.b } };
  if (a.k === "line" && b.k === "point") return { kind: "aligned", A: b.p, B: footOn(b.p, a.a, a.b), wb: { a: a.a, b: a.b } };
  if (a.k === "line" && b.k === "line") {
    const [u1, u2] = [unit(sub(a.b, a.a)), unit(sub(b.b, b.a))];
    if (Math.abs(crs(u1, u2)) < 0.02) return { kind: "aligned", A: footOn(at, a.a, a.b), B: footOn(at, b.a, b.b), between: true, wa: { a: a.a, b: a.b }, wb: { a: b.a, b: b.b } };
    const t = crs(sub(b.a, a.a), u2) / crs(u1, u2);
    return { kind: "angle", V: add(a.a, mul(u1, t)), l1: { a: a.a, b: a.b }, l2: { a: b.a, b: b.b } };
  }
  return null;
}
/** The kind a pick or pair of picks makes (for what is said as it is placed). */
export const kindOf = (a: DimRef, b?: DimRef): "length" | "distance" | "angle" | "radius" | "diameter" | null => {
  const s = shapeOf(a, b, [0, 0]);
  if (!s) return null;
  return s.kind === "curve" ? (s.full ? "diameter" : "radius") : s.kind === "angle" ? "angle" : b ? "distance" : "length";
};

// ---- drawing it ----
const arrow = (tip: P, along: P, color: string, faded?: boolean, k = 1): Op => { const n = left(along), back = add(tip, mul(along, 3.1 * k)); return { k: "fill", pts: [tip, add(back, mul(n, 0.65 * k)), add(tip, mul(along, 2.4 * k)), add(back, mul(n, -0.65 * k))], color, layer: "dim", ...(faded ? { faded } : {}) }; };
const degrees = (v: number): string => (angleFormat.kind === "dms" ? dmsText(v) : `${fxn(v, 1)}°`); // (degrees-minutes-seconds when Settings say so, `in_3034`)
interface Look { /** how a length is written on the sheet (`Drawing.style`, `dec_length_formats`); absent: as Settings has it */ fmt?: NumberStyle; /** the words, arrows and stand-offs, and the weight of the lines, as multiples of the usual (`Drawing.ink`) */ k?: number; w?: number; color: string; faded?: boolean; /** the words stay level (ASME / ANSI, third angle) instead of lying along the dimension line (ISO, first angle) */ level?: boolean }
const pensOf = (o: Look): { thin: Pen; dash: Pen; f: { faded?: true } } => { const f = o.faded ? { faded: true as const } : {}, w = o.w ?? 1; return { f, thin: { w: 0.2 * w, color: o.color, layer: "dim", ...f }, dash: { w: 0.25 * w, dash: [1.6, 0.8], color: o.color, layer: "dim", ...f } }; };

/** The marks of one dimension in sheet millimetres (`S` takes a point of the view's frame to the sheet), and the number it says. */
/** The tolerance as it is written beside a measure: "±0.1" when the two are the same, else "+0.2/−0.1" ("+0.2/0" when one is zero; a unit is the measure's). Nothing when there is none. */
export function tolText(tol: { plus: number; minus: number } | undefined, fmt: NumberStyle): string {
  if (!tol || (tol.plus === 0 && tol.minus === 0)) return "";
  const v = (x: number): string => (x === 0 ? "0" : formatLength(x, fmt, decimals.places));
  return tol.plus === tol.minus ? ` ±${v(tol.plus)}` : ` +${v(tol.plus)}/${tol.minus === 0 ? "" : "−"}${v(tol.minus)}`; // (a zero is written bare, "+0.2/0": the minus sign is only for a size)
}
/** The dimension with a tolerance, or without when `tol` is null. */
export const withTolerance = (d: Drawing, id: string, tol: { plus: number; minus: number } | null): Drawing => ({ ...d, dims: (d.dims ?? []).map((m) => { if (m.id !== id) return m; const { tol: _old, ...rest } = m; return tol ? { ...rest, tol: { ...tol } } : rest; }) });
/**
 * The end of a leader: a short level shoulder from the words to an elbow (a dragged one, `elbowAt` or `bend` from the words; else `usual` or one level step out), where the line to the place pointed at begins.
 */
function shoulder(words: P, right: boolean, K: number, bend: readonly [number, number] | undefined, elbowAt: P | undefined, usual?: P): { elbow: P; end: P; home: P } {
  const end: P = [words[0] + (right ? -1 : 1), words[1] + 1.1 * K];
  const home: P = usual ?? [end[0] + (right ? -4 : 4) * K, end[1]];
  return { end, home, elbow: elbowAt ?? (bend ? add(words, [bend[0], bend[1]]) : home) };
}
interface Marks { ops: Op[]; text: string; /** where the words stand and where the leader bends, when there is a leader (sheet mm) */ words?: P; elbow?: P; /** what a drag of the elbow snaps to: the shoulder's end, the elbow's usual place, what the leader runs from */ end?: P; home?: P; tips?: P[]; /** a length's dimension line, and the size of the marks */ line?: { a: P; b: P; k: number } }
function marksOf(m: Dimension, scale: number, S: (q: readonly [number, number]) => P, o: Look, elbowAt?: P): Marks {
  const shape = shapeOf(m.a, m.b, m.at);
  const at = S(m.at);
  const ops: Op[] = [];
  const { thin, dash, f } = pensOf(o), K = o.k ?? 1;
  const word = (center: P, text: string, rot = 0, anchor: "start" | "middle" | "end" = "middle"): void => { ops.push({ k: "text", at: center, text, size: 3.2 * K, anchor, color: o.color === NOTE ? SHEET.ink : o.color, layer: "dim", halo: true, ...(rot ? { rot } : {}), ...f }); };
  if (!shape) return { ops, text: "" };
  if (shape.kind === "aligned") {
    const [A, B] = [S(shape.A), S(shape.B)];
    const L = len(sub(B, A));
    const u = L > 1e-6 ? unit(sub(B, A)) : ([1, 0] as P), n = left(u);
    const h = shape.between ? 0 : dot(sub(at, A), n);
    const [A2, B2] = [add(A, mul(n, h)), add(B, mul(n, h))];
    // (a witness line starts a little off the thing measured, at the nearest point of the line that end stands on, and runs a little past the dimension line)
    for (const [E, E2, w] of [[A, A2, shape.wa], [B, B2, shape.wb]] as const) {
      const from = w ? nearOn(E, S(w.a), S(w.b)) : E;
      const gap = sub(E2, from);
      if (len(gap) > 0.3) { const dir = unit(gap); ops.push({ k: "line", a: add(from, mul(dir, 1)), b: add(E2, mul(dir, 1.5)), ...thin }); }
    }
    ops.push({ k: "line", a: A2, b: B2, ...dash });
    if (L > 1e-6) ops.push(arrow(A2, u, o.color, o.faded, K), arrow(B2, mul(u, -1), o.color, o.faded, K));
    const text = formatLengthWithUnit(L / scale, o.fmt ?? styleNow(), decimals.places) + tolText(m.tol, o.fmt ?? styleNow());
    const t = dot(sub(at, A), u); // (where the pointer is along the line, from its first end)
    let ang = Math.atan2(u[1], u[0]);
    if (ang > Math.PI / 2 + 1e-9 || ang <= -Math.PI / 2 + 1e-9) ang += ang > 0 ? -Math.PI : Math.PI;
    const read: P = o.level ? [1, 0] : [Math.cos(ang), Math.sin(ang)], up: P = [-read[1], read[0]];
    const rot = o.level ? 0 : (ang * 180) / Math.PI;
    if (L >= 6 && (t < -1 || t > L + 1)) {
      // pulled out past an arrow: the dashed line goes on in line with the arrow to an elbow, and a level shoulder leads to the words (`in_2721`)
      const s: P = t < 0 ? mul(u, -1) : u, E = t < 0 ? A2 : B2;
      const reach = t < 0 ? Math.min(t, -5) : Math.max(t, L + 5);
      const P0 = add(A2, mul(u, reach)), right = s[0] >= -0.01;
      const words: P = [P0[0] + (right ? 1 : -1) * (4 * K + 1), P0[1] - 1.1 * K];
      const { elbow, end, home } = shoulder(words, right, K, m.bend, elbowAt, P0);
      ops.push({ k: "line", a: E, b: elbow, ...dash }, { k: "line", a: elbow, b: end, ...dash });
      word(words, text, 0, right ? "start" : "end");
      return { ops, text, words, elbow, end, home, tips: [E], line: { a: A2, b: B2, k: K } };
    }
    const tt = L < 6 ? L / 2 : Math.max(3, Math.min(L - 3, t));
    if (o.level) { // (level words stand off to the upper side of the line; beside an upright line they clear it by half their width)
      const nn: P = n[1] < -1e-9 || (Math.abs(n[1]) <= 1e-9 && n[0] < 0) ? mul(n, -1) : n, half = (text.length * 3.2 * K * 0.55) / 2;
      word(add(add(A2, mul(u, tt)), mul(nn, 2.4 * K + Math.abs(nn[0]) * (half + 0.5))), text, 0);
    } else word(add(add(A2, mul(u, tt)), mul(up, 2.4 * K)), text, rot);
    return { ops, text, line: { a: A2, b: B2, k: K } };
  }
  if (shape.kind === "angle") {
    const V = S(shape.V), l1 = { a: S(shape.l1.a), b: S(shape.l1.b) }, l2 = { a: S(shape.l2.a), b: S(shape.l2.b) };
    const [t1, t2] = [Math.atan2(l1.b[1] - l1.a[1], l1.b[0] - l1.a[0]), Math.atan2(l2.b[1] - l2.a[1], l2.b[0] - l2.a[0])];
    const rays = [norm(t1), norm(t1 + Math.PI), norm(t2), norm(t2 + Math.PI)].sort((x, y) => x - y);
    const w = norm(Math.atan2(at[1] - V[1], at[0] - V[0]));
    let i = rays.length - 1;
    for (let k = 0; k < rays.length; k++) if (w >= rays[k]! && (k === rays.length - 1 || w < rays[k + 1]!)) i = k;
    const [r0, r1] = [rays[i]!, rays[(i + 1) % rays.length]!];
    const sector = norm(r1 - r0);
    const R = Math.max(len(sub(at, V)), 7);
    ops.push({ k: "arc", c: V, r: R, a0: (r0 * 180) / Math.PI, a1: (r1 * 180) / Math.PI, ...dash });
    for (const [ray, l] of [[r0, l1], [r1, l2]] as const) {
      const dir: P = [Math.cos(ray), Math.sin(ray)];
      const reach = Math.max(dot(sub(l.a, V), dir), dot(sub(l.b, V), dir));
      if (reach < R) ops.push({ k: "line", a: add(V, mul(dir, Math.max(reach, 0) + 1)), b: add(V, mul(dir, R + 1.5)), ...thin });
    }
    const [p0, p1] = [add(V, mul([Math.cos(r0), Math.sin(r0)], R)), add(V, mul([Math.cos(r1), Math.sin(r1)], R))];
    ops.push(arrow(p0, [-Math.sin(r0), Math.cos(r0)], o.color, o.faded, K), arrow(p1, [Math.sin(r1), -Math.cos(r1)], o.color, o.faded, K));
    const text = degrees((sector * 180) / Math.PI);
    const mid = r0 + sector / 2;
    word(add(V, mul([Math.cos(mid), Math.sin(mid)], R + 3.6)), text);
    return { ops, text };
  }
  const c = S(shape.c), r = shape.r * scale;
  let dir: P = sub(at, c);
  dir = len(dir) < 1e-6 ? [Math.SQRT1_2, Math.SQRT1_2] : unit(dir);
  const out = len(sub(at, c)) > r;
  const text = `${shape.full ? "Ø" : "R"} ${formatLengthWithUnit((shape.full ? 2 : 1) * shape.r, o.fmt ?? styleNow(), decimals.places)}${tolText(m.tol, o.fmt ?? styleNow())}`;
  const right = at[0] >= c[0];
  const lead = out ? shoulder(at, right, K, m.bend, elbowAt) : null;
  if (lead && len(sub(lead.elbow, c)) > 1e-6) dir = unit(sub(lead.elbow, c)); // (the line leaves the circle toward the elbow)
  const tip = add(c, mul(dir, r)), from = shape.full ? add(c, mul(dir, -r)) : c;
  ops.push({ k: "line", a: from, b: tip, ...dash }, arrow(tip, mul(dir, -1), o.color, o.faded, K));
  if (shape.full) ops.push(arrow(from, dir, o.color, o.faded, K));
  else ops.push({ k: "dot", c, r: 0.5, color: o.color, layer: "dim", ...f });
  if (lead) {
    ops.push({ k: "line", a: tip, b: lead.elbow, ...dash }, { k: "line", a: lead.elbow, b: lead.end, ...dash });
    word(at, text, 0, right ? "start" : "end");
    return { ops, text, words: at, elbow: lead.elbow, end: lead.end, home: lead.home, tips: [c] };
  }
  word(add(add(c, mul(dir, r * 0.5)), mul(left(dir), 2)), text);
  return { ops, text };
}

/**
 * The marks of a note: its words (a line for each line typed), kept on the sheet, a level shoulder to an elbow, and from there a dashed line with an arrow to each place noted. `typing`: the words are in the box.
 */
function noteMarks(n: Note, S: (q: readonly [number, number]) => P, o: Look, sheet: readonly [number, number], typing = false, elbowAt?: P): Marks {
  const tips = [n.tip, ...(n.more ?? [])].map(S), at = S(n.at), { dash, f } = pensOf(o), K = o.k ?? 1;
  const size = 3.5 * K, high = size * 1.25, rows = n.text ? n.text.split("\n") : [];
  const wide = Math.max(0, ...rows.map((t) => t.length)) * size * 0.55, right = at[0] >= tips[0]![0];
  const within = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(Math.max(lo, hi), v));
  const words: P = [right ? within(at[0], 2, sheet[0] - 2 - wide) : within(at[0], 2 + wide, sheet[0] - 2), within(at[1], 2 + Math.max(0, rows.length - 1) * high, sheet[1] - 2 - size)];
  const { elbow, end, home } = shoulder(words, right, K, n.bend, elbowAt);
  const ops: Op[] = [{ k: "line", a: elbow, b: end, ...dash }];
  for (const tip of tips) if (len(sub(elbow, tip)) > 1) ops.push({ k: "line", a: tip, b: elbow, ...dash }, arrow(tip, unit(sub(elbow, tip)), o.color, o.faded, K));
  if (!typing) rows.forEach((t, i) => { if (t) ops.push({ k: "text", at: [words[0], words[1] - i * high], text: t, size, anchor: right ? "start" : "end", color: o.color === NOTE ? SHEET.ink : o.color, layer: "dim", halo: true, ...f }); });
  return { ops, text: n.text, words, elbow, end, home, tips };
}

export interface DimItem { /** the view it is on (it moves with it) */ view: string; /** the dimension's or the note's id ("draft" for what is being set down) */ id: string; ops: Op[]; text: string; lost: boolean; /** another thing was nearly as close: a "?" stands after its number */ unsure?: boolean; words?: P; elbow?: P; end?: P; home?: P; tips?: P[]; line?: { a: P; b: P; k: number } }
/**
 * The marks of every dimension and note of the drawing, `selected` in the teal; a dimension or a note being set down (`draft`, `noteDraft`: its place in sheet millimetres) faded. Under the third angle
 * (ANSI) the words of a dimension stay level; under the first (ISO) they lie along the dimension line.
 */
/** The dimensions of a drawing whose numbers last stood with a "?" (for the ring's "Keep it", which has no views at hand). */
const unsureDims = new WeakMap<Drawing, Set<string>>();
export const dimensionUnsure = (d: Drawing, id: string): boolean => unsureDims.get(d)?.has(id) ?? false;
/** The dimensions of a drawing that last stood as lost (for the ring's "Pick again" and what is said when one is selected). */
const lostDims = new WeakMap<Drawing, Set<string>>();
export const dimensionLost = (d: Drawing, id: string): boolean => lostDims.get(d)?.has(id) ?? false;
/**
 * A lost dimension taken again (Pick again): the same dimension, measuring what was picked now. The bend of its leader and what stood near before go; its tolerance stays only when it measures the same kind of thing.
 */
export function withRepicked(d: Drawing, id: string, view: string, a: DimRef, b: DimRef | undefined, at: P, lines?: Record<string, ViewPieces>): Drawing {
  const hidden = !!d.views.find((v) => v.id === view)?.hidden;
  return { ...d, dims: (d.dims ?? []).map((m) => (m.id !== id ? m : withOthers({ id, view, a, ...(b ? { b } : {}), at, ...(m.tol && kindOf(m.a, m.b) === kindOf(a, b) ? { tol: m.tol } : {}) }, lines?.[view], hidden))) };
}
/** "Keep it" on a dimension with a "?": the things it took are recorded as what it measures, so it is sure until another comes as near. A dimension that is lost or sure is left as it is. */
export function withKept(d: Drawing, id: string, lines: Record<string, ViewPieces>): Drawing {
  return { ...d, dims: (d.dims ?? []).map((m) => { if (m.id !== id) return m; const r = resolveDim(m, lines, d); return r.unsure && !r.lost ? withOthers(r.dim, lines[m.view], !!d.views.find((v) => v.id === m.view)?.hidden) : m; }) };
}
export function dimensionItems(d: Drawing, lines: Record<string, ViewPieces>, o: { selected?: string | null; draft?: { view: string; a: DimRef; b?: DimRef; at: P } | null; noteDraft?: { view: string; tip: [number, number]; more?: [number, number][]; at: P; text?: string } | null; /** the note whose words are in the box */ editing?: string | null; drag?: { id: string; at: P; elbow?: boolean } | null; /** how the word for a lost one is said (a PDF may have to be in English) */ say?: Say } = {}): DimItem[] {
  const placed = new Map(layout(d, lines).map((p) => [p.view.id, p]));
  const items: DimItem[] = [];
  const level = d.angle === "third", ink = inkOf(d), ik = { k: ink.text, w: ink.line, fmt: styleOf(d) }, sheet = sheetMm(d);
  const doubted = new Set<string>();
  unsureDims.set(d, doubted);
  const gone = new Set<string>(), say = o.say ?? t;
  lostDims.set(d, gone);
  for (const m0 of d.dims ?? []) {
    const p = placed.get(m0.view);
    if (!p) continue;
    const { dim, lost, unsure, waiting } = resolveDim(m0, lines, d);
    if (unsure) doubted.add(m0.id);
    if (lost) gone.add(m0.id);
    const m = o.drag?.id === m0.id && !o.drag.elbow ? { ...dim, at: toView(p, o.drag.at) } : dim;
    const r = marksOf(m, p.view.scale, toSheet(p), { color: lost ? LOST : m0.id === o.selected ? TEAL : NOTE, level, ...ik }, o.drag?.id === m0.id && o.drag.elbow ? o.drag.at : undefined);
    // (a lost one says the word and no number, one of a view still being made says neither: the old number is not known to be true, and a file has no red to warn with)
    const word = lost ? say("lost") : waiting ? "…" : null;
    const ops = word !== null ? r.ops.map((q): Op => (q.k === "text" ? { ...q, text: word } : q)) : unsure ? r.ops.map((q): Op => (q.k === "text" ? { ...q, text: `${q.text} ?` } : q)) : r.ops;
    items.push({ ...r, ops, view: m0.view, id: m0.id, text: lost ? "lost" : waiting ? "…" : unsure ? `${r.text} ?` : r.text, lost, ...(unsure ? { unsure } : {}) });
  }
  for (const n0 of d.notes ?? []) {
    const p = placed.get(n0.view);
    if (!p) continue;
    const n = o.drag?.id === n0.id && !o.drag.elbow ? { ...n0, at: toView(p, o.drag.at) } : n0;
    items.push({ ...noteMarks(n, toSheet(p), { color: n0.id === o.selected ? TEAL : NOTE, ...ik }, sheet, o.editing === n0.id, o.drag?.id === n0.id && o.drag.elbow ? o.drag.at : undefined), view: n0.view, id: n0.id, text: n0.text, lost: false });
  }
  if (o.draft) {
    const p = placed.get(o.draft.view);
    if (p) { const r = marksOf({ id: "draft", view: o.draft.view, a: o.draft.a, ...(o.draft.b ? { b: o.draft.b } : {}), at: toView(p, o.draft.at) }, p.view.scale, toSheet(p), { color: NOTE, faded: true, level, ...ik }); items.push({ view: o.draft?.view ?? "", id: "draft", ops: r.ops, text: r.text, lost: false }); }
  }
  if (o.noteDraft) {
    const p = placed.get(o.noteDraft.view);
    if (p) items.push({ view: o.noteDraft.view, id: "draft", ops: noteMarks({ id: "draft", view: o.noteDraft.view, tip: o.noteDraft.tip, ...(o.noteDraft.more ? { more: o.noteDraft.more } : {}), at: toView(p, o.noteDraft.at), text: o.noteDraft.text ?? "" }, toSheet(p), { color: NOTE, ...ik }, sheet, true).ops, text: "", lost: false });
  }
  return items;
}
/** The dimensions as operations, for the files. */
export const dimensionOps = (d: Drawing, lines: Record<string, ViewPieces>, say: Say = t): Op[] => dimensionItems(d, lines, { say }).flatMap((i) => i.ops);

/** The lit things (the one the pointer is over, the ones picked), as operations in sheet millimetres. A corner is a dot only while it is one of them. */
export function pickOps(d: Drawing, lines: Record<string, ViewPieces>, picks: readonly Picked[], hover: Picked | null): Op[] {
  const placed = new Map(layout(d, lines).map((p) => [p.view.id, p]));
  const ops: Op[] = [];
  for (const pk of [...picks, ...(hover ? [hover] : [])]) {
    const p = placed.get(pk.view);
    if (!p) continue;
    const S = toSheet(p), r = pk.ref;
    const pen = { w: 0.7, color: TEAL, layer: "dim" as const };
    if (r.k === "point") ops.push({ k: "dot", c: S(r.p), r: 1.4, px: 9, color: TEAL, layer: "dim" });
    else if (r.k === "line") ops.push({ k: "line", a: S(r.a), b: S(r.b), ...pen });
    else if (pk.pts) ops.push({ k: "poly", pts: pk.pts.map((q) => S(q)), ...pen });
    else ops.push({ k: "circle", c: S(r.c), r: r.r * p.view.scale, ...pen });
  }
  return ops;
}

/** The dimensions as SVG over the sheet (the page's own: each is a group that can be pressed, `data-dim`, with a wide invisible line over each of its lines so a thin one is easy to take hold of). */
export function dimensionOverlay(items: readonly DimItem[], extra: readonly Op[], H: number, selected: string | null = null): string {
  // (the elbow of a leader is a point to drag: shown under the pointer, and on the mark that is selected)
  const out: string[] = ["<style>[data-elbow]{opacity:0}[data-dim]:hover [data-elbow],[data-elbow].on{opacity:1}</style>"];
  for (const it of items) {
    const hit = it.ops.flatMap((o) => (o.k === "line" ? [`<path d="M${o.a[0]} ${H - o.a[1]}L${o.b[0]} ${H - o.b[1]}" stroke="transparent" stroke-width="3.5" fill="none" pointer-events="stroke"/>`] : o.k === "arc" ? [`<path d="${arcD(o, H)}" stroke="transparent" stroke-width="3.5" fill="none" pointer-events="stroke"/>`] : o.k === "text" ? [`<rect x="${o.anchor === "start" ? o.at[0] : o.anchor === "end" ? o.at[0] - o.text.length * o.size * 0.6 : o.at[0] - o.text.length * o.size * 0.3}" y="${H - o.at[1] - o.size}" width="${o.text.length * o.size * 0.6}" height="${o.size * 1.4}" fill="transparent" pointer-events="all"/>`] : [])).join("");
    out.push(it.id === "draft" ? `<g pointer-events="none">${opsToSvg(it.ops, H)}</g>` : `<g data-dim="${it.id}" data-dview="${it.view}" style="cursor:move">${opsToSvg(it.ops, H)}${hit}${it.elbow ? `<path data-elbow${it.id === selected ? ' class="on"' : ""} d="M${it.elbow[0]} ${H - it.elbow[1]}h0" stroke="${TEAL}" stroke-width="10" stroke-linecap="round" vector-effect="non-scaling-stroke" pointer-events="stroke"/>` : ""}</g>`);
  }
  if (extra.length) out.push(`<g data-extra pointer-events="none">${opsToSvg(extra, H)}</g>`);
  return out.join("");
}
const arcD = (o: Extract<Op, { k: "arc" }>, H: number): string => {
  const [s, e] = [(o.a0 * Math.PI) / 180, (o.a1 * Math.PI) / 180];
  return `M${o.c[0] + o.r * Math.cos(s)} ${H - (o.c[1] + o.r * Math.sin(s))}A${o.r} ${o.r} 0 ${norm(e - s) > Math.PI ? 1 : 0} 0 ${o.c[0] + o.r * Math.cos(e)} ${H - (o.c[1] + o.r * Math.sin(e))}`;
};

/** A dimension's id in a drawing that is not used yet. */
const nextDimId = (d: Drawing): string => { let n = 1; const ids = new Set((d.dims ?? []).map((m) => m.id)); while (ids.has(`dim${n}`)) n++; return `dim${n}`; };
/** A dimension put on the drawing, its place given in the view's frame. */
export function withDimension(d: Drawing, view: string, a: DimRef, b: DimRef | undefined, at: P, lines?: Record<string, ViewPieces>): Drawing {
  return { ...d, dims: [...(d.dims ?? []), withOthers({ id: nextDimId(d), view, a, ...(b ? { b } : {}), at }, lines?.[view], !!d.views.find((v) => v.id === view)?.hidden)] };
}
/** A dimension or a note taken off the sheet. */
export const withoutDimension = (d: Drawing, id: string): Drawing => {
  const dims = (d.dims ?? []).filter((m) => m.id !== id), notes = (d.notes ?? []).filter((m) => m.id !== id);
  const { dims: _a, notes: _b, ...rest } = d;
  return { ...rest, ...(dims.length ? { dims } : {}), ...(notes.length ? { notes } : {}) };
};
/** A dimension or a note moved to where it was dragged (the view's frame). */
export const withDimensionAt = (d: Drawing, id: string, at: P): Drawing => ({ ...d, ...(d.dims?.some((m) => m.id === id) ? { dims: d.dims.map((m) => (m.id === id ? { ...m, at } : m)) } : {}), ...(d.notes?.some((m) => m.id === id) ? { notes: d.notes.map((m) => (m.id === id ? { ...m, at } : m)) } : {}) });
/** A note put on the sheet (`in_2721`), its id not used yet. */
/** The elbow of a dimension's or a note's leader put where it was dragged (from the words, sheet mm). */
export const withBend = (d: Drawing, id: string, bend: P | null): Drawing => {
  const put = <T extends { id: string; bend?: [number, number] }>(m: T): T => { if (m.id !== id) return m; const { bend: _old, ...rest } = m; return (bend ? { ...rest, bend } : rest) as T; };
  return { ...d, ...(d.dims?.some((m) => m.id === id) ? { dims: d.dims.map(put) } : {}), ...(d.notes?.some((m) => m.id === id) ? { notes: d.notes.map(put) } : {}) };
};
/** A note given one more place to point at (of its own view). */
export const withNoteTip = (d: Drawing, id: string, tip: [number, number]): Drawing => ({ ...d, notes: (d.notes ?? []).map((m) => (m.id === id ? { ...m, more: [...(m.more ?? []), tip] } : m)) });
export function withNote(d: Drawing, view: string, tip: [number, number], at: P, text: string, more: [number, number][] = []): Drawing {
  const ids = new Set([...(d.dims ?? []).map((m) => m.id), ...(d.notes ?? []).map((m) => m.id)]);
  let n = 1; while (ids.has(`note${n}`)) n++;
  return { ...d, notes: [...(d.notes ?? []), { id: `note${n}`, view, tip, at, text, ...(more.length ? { more } : {}) }] };
}
export const withNoteText = (d: Drawing, id: string, text: string): Drawing => ({ ...d, notes: (d.notes ?? []).map((m) => (m.id === id ? { ...m, text } : m)) });
/** A point of the sheet as a point of the view's frame. */
export const viewPoint = (d: Drawing, lines: Record<string, ViewPieces>, view: string, p: readonly [number, number]): P | null => { const pl = layout(d, lines).find((x) => x.view.id === view); return pl ? toView(pl, p) : null; };
/** A point of the view's frame as a point of the sheet. */
export const sheetPoint = (d: Drawing, lines: Record<string, ViewPieces>, view: string, p: readonly [number, number]): P | null => { const pl = layout(d, lines).find((x) => x.view.id === view); return pl ? toSheet(pl)(p) : null; };
