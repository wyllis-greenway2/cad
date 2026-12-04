// The path of a sweep and where its shape stands (`dec_sweep`, `dec_sweep_modes`, the old prototype's `walkPath`, `sweepCarry`): a path is the open sketch's lines and arcs in any order they were drawn, chained by where they meet; the shape is carried
// from the end of the path nearer its plane, either from where it is drawn (`sketch`) or standing square on the start of the path with the middle of its box on it (`path`, the default of a new sweep). Pure: points in, points out.
import { TOL } from "../../geometry/tolerance.ts";
import { type RV3, cross, dot, scale, sub, unit } from "../../geometry/vec.ts";
import type { Line, Sketch } from "./steps.ts";

/** one piece of the path, from `a` to `b` (through `mid` when it is an arc); `from` names the sketch line it is */
export interface Leg {
  a: RV3;
  b: RV3;
  mid?: RV3;
  from: Line["id"];
}
const dist = (p: RV3, q: RV3): number => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
const add3 = (p: RV3, q: RV3): RV3 => [p[0] + q[0], p[1] + q[1], p[2] + q[2]];

/** the lines chained end to end from one end of the path to the other, each turned to run the way the path goes; or why they do not make one path */
export function orderPath(lines: readonly Line[]): { legs: Leg[] } | { why: string } {
  if (!lines.length) return { why: "the path has no lines" };
  const tol = Math.max(TOL.tight, 1e-6 * Math.max(1, ...lines.flatMap((l) => [...l.a, ...l.b].map(Math.abs)))),
    same = (p: RV3, q: RV3) => dist(p, q) < tol;
  const left = lines.map((l) => ({ a: l.a, b: l.b, ...(l.mid ? { mid: l.mid } : {}), from: l.id }) as Leg);
  const ends = (p: RV3) => left.reduce((n, l) => n + (same(l.a, p) ? 1 : 0) + (same(l.b, p) ? 1 : 0), 0);
  // the start is a point that only one line has (the line may run the other way, and is turned); a closed loop has none, and starts anywhere
  const flip = (l: Leg): Leg => ({ ...l, a: l.b, b: l.a });
  let start = left.find((l) => ends(l.a) === 1),
    turned = false;
  if (!start) {
    start = left.find((l) => ends(l.b) === 1);
    turned = !!start;
  }
  start ??= left[0]!;
  const out: Leg[] = [turned ? flip(start) : start],
    rest = new Set(left);
  rest.delete(start);
  while (rest.size) {
    const tail = out[out.length - 1]!.b;
    const nxt = [...rest].find((l) => same(l.a, tail) || same(l.b, tail));
    if (!nxt) return { why: "the lines of the path do not join up into one path: one is left apart" };
    rest.delete(nxt);
    out.push(same(nxt.a, tail) ? nxt : { ...nxt, a: nxt.b, b: nxt.a });
  }
  for (let i = 0; i < out.length; i++) {
    const p = out[i]!.b;
    if (ends(p) > 2) return { why: "the path branches: three lines meet at one point" };
  }
  return { legs: out };
}

/** the centre, radius and the plane's unit normal of the arc through three points; null when they are in a line */
function circleOf(a: RV3, m: RV3, b: RV3): { c: RV3; r: number; n: RV3 } | null {
  const v1 = sub(m, a),
    v2 = sub(b, a),
    n = cross(v1, v2),
    nn = dot(n, n);
  if (nn < 1e-18) return null;
  const p = cross(v2, n),
    q = cross(n, v1),
    k1 = dot(v1, v1),
    k2 = dot(v2, v2),
    c: RV3 = [
      a[0] + (k1 * p[0] + k2 * q[0]) / (2 * nn),
      a[1] + (k1 * p[1] + k2 * q[1]) / (2 * nn),
      a[2] + (k1 * p[2] + k2 * q[2]) / (2 * nn),
    ];
  return { c, r: dist(a, c), n: unit(n) };
}

/** points along a leg, the first and last included (an arc is sampled: `steps` pieces) */
export function samples(l: Leg, steps = 24): RV3[] {
  const lerp = (t: number): RV3 => [l.a[0] + (l.b[0] - l.a[0]) * t, l.a[1] + (l.b[1] - l.a[1]) * t, l.a[2] + (l.b[2] - l.a[2]) * t];
  const ci = l.mid ? circleOf(l.a, l.mid, l.b) : null;
  if (!ci) return Array.from({ length: steps + 1 }, (_, i) => lerp(i / steps)); // (a line, or three points in a line)
  const e1 = unit(sub(l.a, ci.c)),
    e2 = cross(ci.n, e1),
    ang = (x: RV3) => {
      const d = sub(x, ci.c);
      return Math.atan2(dot(d, e2), dot(d, e1));
    };
  let tb = ang(l.b);
  const tm0 = ang(l.mid!),
    tm = tm0 < 0 ? tm0 + 2 * Math.PI : tm0;
  if (tb < 0) tb += 2 * Math.PI;
  const sweep = tm <= tb ? tb : tb - 2 * Math.PI; // (the way round that passes the middle point)
  return Array.from({ length: steps + 1 }, (_, i): RV3 => {
    const th = (sweep * i) / steps;
    return add3(ci.c, add3(scale(e1, ci.r * Math.cos(th)), scale(e2, ci.r * Math.sin(th))));
  });
}

/** the way the path runs at its start */
export function startTangent(l: Leg): RV3 {
  const ci = l.mid ? circleOf(l.a, l.mid, l.b) : null;
  if (!ci) return unit(sub(l.b, l.a));
  const t = unit(cross(ci.n, sub(l.a, ci.c)));
  return dot(t, sub(l.mid!, l.a)) >= 0 ? t : scale(t, -1);
}

/** the legs turned about so the path starts at the end nearer the shape's plane (the kernel carries the shape from the start) */
export function fromNearEnd(legs: readonly Leg[], plane: { point: RV3; normal: RV3 }): Leg[] {
  const off = (q: RV3) => Math.abs(dot(sub(q, plane.point), plane.normal));
  if (off(legs[legs.length - 1]!.b) < off(legs[0]!.a)) return [...legs].reverse().map((l) => ({ ...l, a: l.b, b: l.a }));
  return [...legs];
}

const rotate = (v: RV3, axis: RV3, rad: number): RV3 => {
  const c = Math.cos(rad),
    s = Math.sin(rad),
    k = cross(axis, v),
    d = dot(axis, v) * (1 - c);
  return [v[0] * c + k[0] * s + axis[0] * d, v[1] * c + k[1] * s + axis[1] * d, v[2] * c + k[2] * s + axis[2] * d];
};
const mapSketch = (sk: Sketch, f: (p: RV3) => RV3, turn: (v: RV3) => RV3): Sketch =>
  ({
    ...sk,
    normal: turn(sk.normal),
    lines: sk.lines.map((l) => ({ ...l, a: f(l.a), b: f(l.b), ...(l.mid ? { mid: f(l.mid) } : {}) })),
    ...(sk.circle ? { circle: { ...sk.circle, c: f(sk.circle.c), normal: turn(sk.circle.normal) } } : {}),
    ...(sk.inner ? { inner: sk.inner.map((q) => mapSketch(q, f, turn)) } : {}),
  }) as Sketch;

/** the middle of the shape's box: the middle of the box round its corners (a circle's centre) */
export function boxMiddle(sk: Sketch): RV3 {
  if (sk.circle) return sk.circle.c;
  const pts = sk.lines.flatMap((l) => [l.a, l.b]);
  const lo = [0, 1, 2].map((k) => Math.min(...pts.map((p) => p[k]!))),
    hi = [0, 1, 2].map((k) => Math.max(...pts.map((p) => p[k]!)));
  return [0, 1, 2].map((k) => (lo[k]! + hi[k]!) / 2) as unknown as RV3;
}

/** the shape standing square on the start of the path, its box's middle on it (`dec_sweep_modes`: "along the line"): moved there, and turned so its normal runs along the path */
export function standOnPath(sk: Sketch, start: RV3, tangent: RV3): Sketch {
  const mid = boxMiddle(sk),
    n = unit(sk.normal),
    t = unit(tangent),
    ax = cross(n, t),
    s = Math.hypot(...ax);
  let axis: RV3, rad: number;
  if (s < 1e-9) {
    // already along it, or exactly against it: turn half a turn about any way across
    axis = unit(Math.abs(n[0]) < 0.9 ? cross(n, [1, 0, 0]) : cross(n, [0, 1, 0]));
    rad = dot(n, t) > 0 ? 0 : Math.PI;
  } else {
    axis = [ax[0] / s, ax[1] / s, ax[2] / s];
    rad = Math.atan2(s, dot(n, t));
  }
  const turn = (v: RV3) => (rad === 0 ? v : rotate(v, axis, rad)),
    at = (p: RV3): RV3 => add3(start, turn(sub(p, mid)));
  return mapSketch(sk, at, turn);
}
