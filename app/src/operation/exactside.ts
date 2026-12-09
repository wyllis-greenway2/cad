// An exact side (`dec_sketch_exact_curve`, stage 1): a drawn line that is a conic or a spline curve with the curve's own numbers, not its chord. The numbers are relative to the chord from `a` to `b`
// (`t` along it, `u` out from it to the left, both as a fraction of the chord's length), the way `Line.spline` is, so the curve goes with its ends when they are moved, turned or stretched.
// Pure maths on 2D numbers; nothing here knows the scene (`curveOf` in `part.ts` puts the samples in the world).
import type { Vec3 } from "../math/vec.ts";
import { sub, dot, cross, length, normalize } from "../math/vec.ts";
import type { ExactCurve, ExactSide } from "./part.ts";

type V2 = [number, number];

/** one more turn of the ellipse is this many samples, and a span of a spline this many */
const ELLIPSE_STEPS = 96;
const SPAN_STEPS = 24;

const sampled = new WeakMap<ExactSide, V2[]>();
/** The curve as points in its chord's terms (the first at the chord's start, the last at its end, for a curve that runs from `a` to `b`). One function for every consumer (drawing, picking, the regions), cached by the numbers: a part is a new object when it changes. */
export function exactSamples(e: ExactSide): V2[] {
  const hit = sampled.get(e);
  if (hit) return hit;
  const out = e.kind === "ellipse" ? ellipseSamples(e) : splineSamples(e);
  sampled.set(e, out);
  return out;
}

function ellipseSamples(e: Extract<ExactSide, { kind: "ellipse" }>): V2[] {
  const n = Math.max(8, Math.ceil((Math.abs(e.last - e.first) / (2 * Math.PI)) * ELLIPSE_STEPS));
  const [cs, sn] = [Math.cos(e.angle), Math.sin(e.angle)];
  const out: V2[] = [];
  for (let i = 0; i <= n; i++) {
    const th = e.first + ((e.last - e.first) * i) / n;
    const [x, y] = [e.major * Math.cos(th), e.minor * Math.sin(th)];
    out.push([e.centre[0] + x * cs - y * sn, e.centre[1] + x * sn + y * cs]);
  }
  return out;
}

/** the knot vector with each knot as many times as its multiplicity says */
const expandKnots = (knots: readonly number[], mults: readonly number[]): number[] => knots.flatMap((k, i) => Array<number>(mults[i] ?? 1).fill(k));

/** A point of a (rational) B-spline at the parameter `u` (the NURBS Book, A2.1 and A2.2). */
function splineAt(e: Extract<ExactSide, { kind: "spline" }>, U: readonly number[], u: number): V2 {
  const p = e.degree, n = e.poles.length - 1;
  const uu = Math.min(U[n + 1]!, Math.max(U[p]!, u));
  let k = p;
  while (k < n && uu >= U[k + 1]!) k++;
  const N = [1], left: number[] = [], right: number[] = [];
  for (let j = 1; j <= p; j++) {
    left[j] = uu - U[k + 1 - j]!; right[j] = U[k + j]! - uu;
    let saved = 0;
    for (let r = 0; r < j; r++) { const d = right[r + 1]! + left[j - r]!; const tmp = d === 0 ? 0 : N[r]! / d; N[r] = saved + right[r + 1]! * tmp; saved = left[j - r]! * tmp; }
    N[j] = saved;
  }
  let [x, y, w] = [0, 0, 0];
  for (let i = 0; i <= p; i++) {
    const q = e.poles[k - p + i]!, wt = e.weights?.[k - p + i] ?? 1, b = N[i]! * wt;
    x += b * q[0]; y += b * q[1]; w += b;
  }
  return w === 0 ? [e.poles[0]![0], e.poles[0]![1]] : [x / w, y / w];
}

function splineSamples(e: Extract<ExactSide, { kind: "spline" }>): V2[] {
  const U = expandKnots(e.knots, e.mults);
  if (e.poles.length < e.degree + 1 || U.length !== e.poles.length + e.degree + 1) return e.poles.map((q): V2 => [q[0], q[1]]); // (not a well formed curve: its poles, so it is still drawn)
  const [lo, hi] = [Math.min(e.first, e.last), Math.max(e.first, e.last)];
  const cuts = [...new Set([lo, ...e.knots.filter((k) => k > lo && k < hi), hi])].sort((a, b) => a - b);
  const out: V2[] = [];
  for (let s = 0; s + 1 < cuts.length; s++) for (let i = 0; i < SPAN_STEPS; i++) out.push(splineAt(e, U, cuts[s]! + ((cuts[s + 1]! - cuts[s]!) * i) / SPAN_STEPS));
  out.push(splineAt(e, U, hi));
  return e.first <= e.last ? out : out.reverse();
}

/** The same curve as seen in a mirror along the chord (`u` becomes `-u`): a part turned over by a mirrored repeat. */
export function mirroredExact(e: ExactSide): ExactSide {
  if (e.kind === "ellipse") return { ...e, centre: [e.centre[0], -e.centre[1]], angle: -e.angle, first: -e.first, last: -e.last };
  return { ...e, poles: e.poles.map(([t, u]): V2 => [t, -u]) };
}

/** Whether these numbers are a curve one can draw (finite, a size, a sensible spline): what a file read back must pass. */
export function exactValid(e: ExactSide): boolean {
  const fin = (...xs: number[]) => xs.every(Number.isFinite);
  if (e.kind === "ellipse") return fin(e.centre[0], e.centre[1], e.angle, e.major, e.minor, e.first, e.last) && e.major > 1e-9 && e.minor > 1e-9 && e.first !== e.last;
  return e.degree >= 1 && e.poles.length > e.degree && e.knots.length === e.mults.length && e.mults.reduce((s, m) => s + m, 0) === e.poles.length + e.degree + 1 && (!e.weights || e.weights.length === e.poles.length)
    && e.poles.every((q) => fin(q[0], q[1])) && fin(...e.knots, ...(e.weights ?? []), e.first, e.last) && e.first !== e.last;
}

/**
 * The stored form of a kernel's curve on the plane with this normal, for a side from `a` to `b` (`ExactCurve` in the world to `ExactSide` along and out from the chord). Null when the curve is not in that plane, the ends are one
 * point, or the kind is one a side cannot hold yet (a hyperbola). The curve is turned round when it runs from `b` to `a`, so the stored one always starts at the side's first end.
 */
export function exactStored(curve: ExactCurve, a: Vec3, b: Vec3, normal: Vec3): ExactSide | null {
  const chord = sub(b, a), len = length(chord);
  if (len < 1e-9) return null;
  const nn = normalize(normal), along = normalize(chord), perp = cross(nn, along);
  const to2 = (q: Vec3): V2 => { const d = sub(q, a); return [dot(d, along) / len, dot(d, perp) / len]; };
  const tol = 1e-6 * Math.max(len, 1);
  let side: ExactSide;
  if (curve.kind === "ellipse") {
    if (Math.abs(dot(curve.n, nn)) < 1 - 1e-6 || Math.abs(dot(sub(curve.centre, a), nn)) > tol) return null;
    const flip = dot(curve.n, nn) < 0;
    side = { kind: "ellipse", centre: to2(curve.centre), angle: Math.atan2(dot(curve.x, perp), dot(curve.x, along)), major: curve.major / len, minor: curve.minor / len, first: flip ? -curve.first : curve.first, last: flip ? -curve.last : curve.last };
  } else if (curve.kind === "spline") {
    if (curve.poles.some((q) => Math.abs(dot(sub(q, a), nn)) > tol)) return null;
    side = { kind: "spline", degree: curve.degree, poles: curve.poles.map(to2), ...(curve.weights ? { weights: [...curve.weights] } : {}), knots: [...curve.knots], mults: [...curve.mults], first: curve.first, last: curve.last };
  } else return null;
  if (!exactValid(side)) return null;
  const pts = exactSamples(side);
  const [s, e] = [pts[0]!, pts[pts.length - 1]!];
  return Math.hypot(s[0], s[1]) + Math.hypot(e[0] - 1, e[1]) <= Math.hypot(s[0] - 1, s[1]) + Math.hypot(e[0], e[1]) ? side : reversedExact(side);
}

/** The same curve walked from its other end. */
export function reversedExact(e: ExactSide): ExactSide {
  if (e.kind === "ellipse") return { ...e, first: e.last, last: e.first };
  const K = e.knots[0]! + e.knots[e.knots.length - 1]!;
  return { ...e, poles: [...e.poles].reverse(), ...(e.weights ? { weights: [...e.weights].reverse() } : {}), knots: e.knots.map((k) => K - k).reverse(), mults: [...e.mults].reverse(), first: K - e.last, last: K - e.first };
}

/** the parameter of the curve (the kernel's own) at `tau`, 0 to 1 along it from its first end to its last */
const nativeAt = (e: ExactSide, tau: number): number => e.first + tau * (e.last - e.first);
const knotsOf = new WeakMap<ExactSide, number[]>();
/** The point of the curve at `tau` (0 at its first end, 1 at its last; not even in length) in its chord's terms. The exact curve, not the samples: what the crossings of a line with it are found on. */
export function exactAt(e: ExactSide, tau: number): V2 {
  const th = nativeAt(e, tau);
  if (e.kind === "ellipse") {
    const [x, y] = [e.major * Math.cos(th), e.minor * Math.sin(th)];
    const [cs, sn] = [Math.cos(e.angle), Math.sin(e.angle)];
    return [e.centre[0] + x * cs - y * sn, e.centre[1] + x * sn + y * cs];
  }
  let U = knotsOf.get(e);
  if (!U) { U = expandKnots(e.knots, e.mults); knotsOf.set(e, U); }
  if (e.poles.length < e.degree + 1 || U.length !== e.poles.length + e.degree + 1) return e.poles[0] ?? [0, 0];
  return splineAt(e, U, th);
}

/**
 * The part of a curve between two of its places (`t1` to `t2`, as `exactAt` takes them) as a side of its own, in the terms of the chord between its own two ends: the same curve, its numbers turned and scaled to that chord. (A spline keeps its poles
 * and all its knots, with the parameters of the new ends: the part of a B-spline between two parameters is that B-spline with those ends.) Null when the two places are one point.
 */
export function exactPiece(e: ExactSide, t1: number, t2: number): ExactSide | null {
  const [p, q] = [exactAt(e, t1), exactAt(e, t2)];
  const d: V2 = [q[0] - p[0], q[1] - p[1]];
  const L2 = d[0] * d[0] + d[1] * d[1];
  if (L2 < 1e-24) return null;
  const L = Math.sqrt(L2), turn = Math.atan2(d[1], d[0]);
  const map = (z: readonly [number, number]): [number, number] => { const w: V2 = [z[0] - p[0], z[1] - p[1]]; return [(w[0] * d[0] + w[1] * d[1]) / L2, (w[1] * d[0] - w[0] * d[1]) / L2]; }; // (z - p) / d as complex numbers
  const [first, last] = [nativeAt(e, t1), nativeAt(e, t2)];
  if (e.kind === "ellipse") return { kind: "ellipse", centre: map(e.centre), angle: e.angle - turn, major: e.major / L, minor: e.minor / L, first, last };
  return { ...e, poles: e.poles.map(map), first, last };
}

/** What the kernel's pen is given for a side that is an exact curve, in the sketch's own coordinates (`dec_sketch_exact_curve` stage 4): an arc of an ellipse (the radii, the turn of its major axis in degrees, which way it goes, whether it is more than half a turn), or Bezier pieces (each piece the control points between its ends, and its end, all as offsets from where the side starts). */
export type SketchSide = { kind: "ellipse"; rx: number; ry: number; rot: number; ccw: boolean; large: boolean } | { kind: "beziers"; pieces: [number, number][][] };

/** B-spline poles cut into Bezier pieces, one for each span of its knots between `first` and `last` (by blossoming, exact); null for a rational spline, which a Bezier piece is not. */
export function splineBeziers(e: Extract<ExactSide, { kind: "spline" }>): V2[][] | null {
  if (e.weights && e.weights.some((w) => Math.abs(w - e.weights![0]!) > 1e-12)) return null;
  const U = expandKnots(e.knots, e.mults), p = e.degree, n = e.poles.length - 1;
  if (p < 1 || n < p || U.length !== n + p + 2) return null;
  const [lo, hi] = [Math.min(e.first, e.last), Math.max(e.first, e.last)];
  const cuts = [...new Set([lo, ...e.knots.filter((k) => k > lo && k < hi), hi])].sort((a, b) => a - b);
  const blossom = (k: number, args: number[]): V2 => {
    const d = e.poles.slice(k - p, k + 1).map((q): V2 => [q[0], q[1]]);
    for (let r = 1; r <= p; r++) for (let j = p; j >= r; j--) {
      const i = k - p + j, den = U[i + p - r + 1]! - U[i]!, al = den === 0 ? 0 : (args[r - 1]! - U[i]!) / den;
      d[j] = [(1 - al) * d[j - 1]![0] + al * d[j]![0], (1 - al) * d[j - 1]![1] + al * d[j]![1]];
    }
    return d[p]!;
  };
  const out: V2[][] = [];
  for (let s = 0; s + 1 < cuts.length; s++) {
    const [a, b] = [cuts[s]!, cuts[s + 1]!];
    let k = p;
    while (k < n && a >= U[k + 1]!) k++;
    out.push(Array.from({ length: p + 1 }, (_, j) => blossom(k, [...Array<number>(p - j).fill(a), ...Array<number>(j).fill(b)])));
  }
  return e.first <= e.last ? out : out.reverse().map((pc) => [...pc].reverse());
}

/**
 * The numbers for the pen of a side whose chord runs from `a` to `b` in the sketch's coordinates (the curve's own frame: `u` out to the left of that chord; `mirrored` when the sketch's coordinates turn the other way from the plane's),
 * walked from `a` to `b` or, with `reverse`, from `b` to `a`. Null when the pen cannot draw it exactly (a rational spline), and the arcs that stand for it are used.
 */
export function sketchSide(e: ExactSide, a: V2, b: V2, mirrored: boolean, reverse: boolean): SketchSide | null {
  const d: V2 = [b[0] - a[0], b[1] - a[1]];
  const L = Math.hypot(d[0], d[1]);
  if (L < 1e-9) return null;
  const turn = Math.atan2(d[1], d[0]);
  if (e.kind === "ellipse") {
    const ang = turn + (mirrored ? -e.angle : e.angle);
    const ccw = (e.last > e.first) !== mirrored;
    return { kind: "ellipse", rx: e.major * L, ry: e.minor * L, rot: (ang * 180) / Math.PI, ccw: reverse ? !ccw : ccw, large: Math.abs(e.last - e.first) > Math.PI };
  }
  const bz = splineBeziers(e);
  if (!bz) return null;
  const at = (q: V2): V2 => { const u = mirrored ? -q[1] : q[1]; return [a[0] + (q[0] * d[0] - u * d[1]), a[1] + (q[0] * d[1] + u * d[0])]; };
  const abs = bz.map((pc) => pc.map(at));
  const ordered = reverse ? abs.map((pc) => [...pc].reverse()).reverse() : abs;
  const start = reverse ? b : a;
  return { kind: "beziers", pieces: ordered.map((pc) => pc.slice(1).map((q): V2 => [q[0] - start[0], q[1] - start[1]])) };
}
