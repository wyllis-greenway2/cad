// Mesh to CAD (`dec_mesh_to_cad`): the sums every step shares. Vectors and frames, small linear algebra, a damped least squares minimiser, robust statistics, exact surfaces and fits of them to noisy points.
// Pure numbers in, plain data out.
import type { V3, V2, Frame, Shape } from "./types.ts";
import { add, sub, mul, dot, cross, len, unit } from "../../compiler/meshrestore/fit.ts";
export { add, sub, mul, dot, cross, len, unit };

// ---------- vectors ----------
export const add2 = (a: V2, b: V2): V2 => [a[0] + b[0], a[1] + b[1]];
export const sub2 = (a: V2, b: V2): V2 => [a[0] - b[0], a[1] - b[1]];
export const mul2 = (a: V2, k: number): V2 => [a[0] * k, a[1] * k];
export const dot2 = (a: V2, b: V2): number => a[0] * b[0] + a[1] * b[1];
/** The z of the cross product: positive when `b` lies to the left of `a`. */
export const cross2 = (a: V2, b: V2): number => a[0] * b[1] - a[1] * b[0];
export const len2 = (a: V2): number => Math.sqrt(a[0] * a[0] + a[1] * a[1]);
export const unit2 = (a: V2): V2 => mul2(a, 1 / (len2(a) || 1));
export const dist = (a: V3, b: V3): number => len(sub(a, b));
export const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** A direction square to `z`: always the same one for the same `z`. */
export function square(z: V3): V3 {
  const ax = Math.abs(z[0]), ay = Math.abs(z[1]), az = Math.abs(z[2]);
  const k: V3 = ax <= ay && ax <= az ? [1, 0, 0] : ay <= az ? [0, 1, 0] : [0, 0, 1]; // (the world axis furthest from z, so the cross product is never small)
  return unit(cross(k, z));
}
/** A frame whose z is `z` (made a unit), at `o`. Its x is picked by `square`. */
export function frameFrom(z: V3, o: V3 = [0, 0, 0]): Frame {
  const zu = unit(z), x = square(zu);
  return { o: [o[0], o[1], o[2]], x, y: cross(zu, x), z: zu };
}
/** `p` of the world, in the frame's own x y z. */
export function toFrame(f: Frame, p: V3): V3 { const d = sub(p, f.o); return [dot(d, f.x), dot(d, f.y), dot(d, f.z)]; }
/** `q` of the frame, in the world. */
export function fromFrame(f: Frame, q: V3): V3 {
  return [f.o[0] + f.x[0] * q[0] + f.y[0] * q[1] + f.z[0] * q[2], f.o[1] + f.x[1] * q[0] + f.y[1] * q[1] + f.z[1] * q[2], f.o[2] + f.x[2] * q[0] + f.y[2] * q[1] + f.z[2] * q[2]];
}

// ---------- small linear algebra ----------
/** Eigenvalues (rising) and unit eigenvectors of a symmetric matrix of any small size (Jacobi turns). */
export function eigen(m: number[][]): { val: number; vec: number[] }[] {
  const n = m.length, a = m.map((r) => [...r]), v = m.map((_, i) => m.map((_, j): number => (i === j ? 1 : 0)));
  let scale = 0;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) scale += a[i]![j]! * a[i]![j]!;
  for (let s = 0; s < 60; s++) {
    let off = 0;
    for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) off += a[p]![q]! * a[p]![q]!;
    if (off <= 1e-30 * scale) break;
    for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) {
      const apq = a[p]![q]!;
      if (apq === 0) continue;
      const th = (a[q]![q]! - a[p]![p]!) / (2 * apq), t = (th >= 0 ? 1 : -1) / (Math.abs(th) + Math.sqrt(th * th + 1)), c = 1 / Math.sqrt(t * t + 1), sn = t * c;
      for (let k = 0; k < n; k++) { const i = a[k]![p]!, j = a[k]![q]!; a[k]![p] = c * i - sn * j; a[k]![q] = sn * i + c * j; }
      for (let k = 0; k < n; k++) { const i = a[p]![k]!, j = a[q]![k]!; a[p]![k] = c * i - sn * j; a[q]![k] = sn * i + c * j; }
      for (let k = 0; k < n; k++) { const i = v[k]![p]!, j = v[k]![q]!; v[k]![p] = c * i - sn * j; v[k]![q] = sn * i + c * j; }
    }
  }
  return m.map((_, i) => ({ val: a[i]![i]!, vec: v.map((r) => r[i]!) })).sort((x, y) => x.val - y.val);
}
/** The same for a 3 by 3 matrix, its vectors typed as such. */
export const eigen3 = (m: number[][]): { val: number; vec: V3 }[] => eigen(m) as { val: number; vec: V3 }[];

/** x of m · x = b for a square m (Gauss, the largest pivot first); null when m does not fix x. */
export function linsolve(m: number[][], b: number[]): number[] | null {
  const n = m.length, a = m.map((r, i) => [...r, b[i]!]);
  let big = 0;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) big = Math.max(big, Math.abs(a[i]![j]!));
  if (!(big > 0)) return null;
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(a[r]![c]!) > Math.abs(a[p]![c]!)) p = r;
    if (!(Math.abs(a[p]![c]!) > 1e-12 * big)) return null;
    const row = a[p]!; a[p] = a[c]!; a[c] = row;
    for (let r = 0; r < n; r++) if (r !== c) { const f = a[r]![c]! / row[c]!; if (f !== 0) for (let k = c; k <= n; k++) a[r]![k]! -= f * row[k]!; }
  }
  return a.map((r, i) => r[n]! / r[i]!);
}

/** Least squares of rows · x = rhs (each row may carry a weight); null when the rows do not fix x. */
export function solve(rows: ArrayLike<number>[], rhs: ArrayLike<number>, weights?: ArrayLike<number>): number[] | null {
  if (!rows.length) return null;
  const n = rows[0]!.length, m: number[][] = Array.from({ length: n }, () => new Array<number>(n).fill(0)), b = new Array<number>(n).fill(0);
  for (let k = 0; k < rows.length; k++) {
    const r = rows[k]!, w = weights ? weights[k]! : 1, y = rhs[k]!;
    for (let i = 0; i < n; i++) { const wi = w * r[i]!; b[i]! += wi * y; for (let j = i; j < n; j++) m[i]![j]! += wi * r[j]!; }
  }
  // the columns are brought to one size first, so that a column in millimetres squared does not pass for nothing next to one of ones
  const s = m.map((r, i) => Math.sqrt(r[i]!) || 1);
  for (let i = 0; i < n; i++) for (let j = i; j < n; j++) { m[i]![j] = m[i]![j]! / (s[i]! * s[j]!); m[j]![i] = m[i]![j]!; }
  const x = linsolve(m, b.map((v, i) => v / s[i]!));
  return x && x.map((v, i) => v / s[i]!);
}

export interface SettleOpts { /** the most rounds (40) */ rounds?: number; /** it stops when a round gains less than this share of the cost (1e-12) */ tol?: number; /** the step the slopes are measured over, as a share of the number's size or of 1 (1e-6) */ step?: number }
/** The numbers that make the sum of the squares of `residuals` least, from a first guess (Levenberg and Marquardt: Gauss and Newton steps, damped more when a step does not help; slopes by small
 * differences). `cost` is that sum at the answer. It never comes back worse than it started. */
export function settle(residuals: (k: number[]) => ArrayLike<number>, start: number[], opts: SettleOpts = {}): { k: number[]; cost: number } {
  const rounds = opts.rounds ?? 40, tol = opts.tol ?? 1e-12, rel = opts.step ?? 1e-6, n = start.length;
  const size = (e: ArrayLike<number>): number => { let s = 0; for (let i = 0; i < e.length; i++) s += e[i]! * e[i]!; return s; };
  let k = [...start], e = residuals(k), cost = size(e), damp = 1e-3;
  if (!(cost >= 0)) return { k, cost: Infinity }; // (not a number: nothing to go down)
  const jtj: number[][] = Array.from({ length: n }, () => new Array<number>(n).fill(0)), jte = new Array<number>(n).fill(0), cols: Float64Array[] = [];
  for (let round = 0; round < rounds && cost > 1e-300; round++) {
    const count = e.length;
    for (let i = 0; i < n; i++) {
      const h = rel * Math.max(1, Math.abs(k[i]!)), moved = [...k];
      moved[i] = k[i]! + h;
      const f = residuals(moved), c = cols[i] && cols[i]!.length === count ? cols[i]! : (cols[i] = new Float64Array(count));
      for (let j = 0; j < count; j++) c[j] = (f[j]! - e[j]!) / h;
    }
    for (let i = 0; i < n; i++) {
      const ci = cols[i]!;
      let g = 0;
      for (let j = 0; j < count; j++) g += ci[j]! * e[j]!;
      jte[i] = -g;
      for (let q = i; q < n; q++) { const cq = cols[q]!; let s = 0; for (let j = 0; j < count; j++) s += ci[j]! * cq[j]!; jtj[i]![q] = s; jtj[q]![i] = s; }
    }
    let better = false, gained = 0;
    for (let tries = 0; tries < 30 && damp < 1e12; tries++) {
      const step = linsolve(jtj.map((r, i) => r.map((v, j) => (i === j ? v * (1 + damp) + 1e-300 : v))), jte);
      if (step) {
        const next = k.map((v, i) => v + step[i]!), got = residuals(next), c = size(got);
        if (c < cost) { gained = cost - c; k = next; e = got; cost = c; damp = Math.max(damp / 4, 1e-12); better = true; break; }
      }
      damp *= 5;
    }
    if (!better || gained <= tol * cost) break;
  }
  return { k, cost };
}

// ---------- statistics that a few wild values do not spoil ----------
/** The value below which the share `q` (0 to 1) of the values lie; between two values it is drawn straight. 0 for no values. The values are not changed. */
export function quantile(values: ArrayLike<number>, q: number): number {
  const n = values.length;
  if (!n) return 0;
  const s = Float64Array.from(values as ArrayLike<number>).sort(), at = Math.min(1, Math.max(0, q)) * (n - 1), i = Math.floor(at), f = at - i;
  return i + 1 < n ? s[i]! * (1 - f) + s[i + 1]! * f : s[i]!;
}
export const median = (values: ArrayLike<number>): number => quantile(values, 0.5);
/** The spread of the values as a standard deviation, from the middle of their distances to their median (times 1.4826: that of a bell curve), so a few wild ones count for nothing. */
export function sigma(values: ArrayLike<number>): number {
  const m = median(values), d = new Float64Array(values.length);
  for (let i = 0; i < d.length; i++) d[i] = Math.abs(values[i]! - m);
  return 1.4826 * median(d);
}
/** The same for misses that should be about nothing: from the middle of their sizes. */
export function sigma0(values: ArrayLike<number>): number {
  const d = new Float64Array(values.length);
  for (let i = 0; i < d.length; i++) d[i] = Math.abs(values[i]!);
  return 1.4826 * median(d);
}
export function rmsOf(values: ArrayLike<number>): number {
  let s = 0;
  for (let i = 0; i < values.length; i++) s += values[i]! * values[i]!;
  return values.length ? Math.sqrt(s / values.length) : 0;
}

/** Numbers from 0 up to 1 that look random and are the same for the same seed (mulberry32). */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/** Numbers of a bell curve about 0 with spread 1, from such a generator. */
export function bell(random: () => number): () => number {
  return () => Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());
}

// ---------- exact surfaces ----------
/** How far (x, y, z) stands off the surface, with a sign: plus on the side the normal points to (off a plane along `a`, outside a ball, away from the axis of a cylinder or cone, outside a ring's tube).
 * A cone is the one sheet that opens along `a` from its apex. */
export function signedAt(s: Shape, x: number, y: number, z: number): number {
  const dx = x - s.o[0], dy = y - s.o[1], dz = z - s.o[2];
  if (s.type === "sphere") return Math.sqrt(dx * dx + dy * dy + dz * dz) - s.r!;
  const a = s.a!, h = dx * a[0] + dy * a[1] + dz * a[2];
  if (s.type === "plane") return h;
  const out = Math.sqrt(Math.max(0, dx * dx + dy * dy + dz * dz - h * h));
  if (s.type === "cylinder") return out - s.r!;
  if (s.type === "torus") { const u = out - s.r!; return Math.sqrt(u * u + h * h) - s.small!; }
  const c = Math.cos(s.half!), sn = Math.sin(s.half!);
  return h * c + out * sn < 0 ? Math.sqrt(out * out + h * h) : out * c - h * sn; // (behind the apex the apex itself is the nearest point)
}
export const signedTo = (s: Shape, p: V3): number => signedAt(s, p[0], p[1], p[2]);
/** The distance of `p` from the surface, never negative. */
export const distTo = (s: Shape, p: V3): number => Math.abs(signedAt(s, p[0], p[1], p[2]));

/** Height along the axis and the unit direction away from it (a fixed one for a point on the axis). */
function parts(s: Shape, p: V3): { h: number; out: number; side: V3 } {
  const d = sub(p, s.o), h = dot(d, s.a!), w = sub(d, mul(s.a!, h)), out = len(w);
  return { h, out, side: out > 1e-12 * (1 + Math.abs(h)) ? mul(w, 1 / out) : square(s.a!) };
}
/** The way the surface faces at the point nearest `p` (unit; the side `signedTo` counts as plus). */
export function normalAt(s: Shape, p: V3): V3 {
  if (s.type === "plane") return unit(s.a!);
  if (s.type === "sphere") { const d = sub(p, s.o); return len(d) > 0 ? unit(d) : [0, 0, 1]; }
  const q = parts(s, p);
  if (s.type === "cylinder") return q.side;
  if (s.type === "cone") return unit(sub(mul(q.side, Math.cos(s.half!)), mul(s.a!, Math.sin(s.half!))));
  const d = sub(p, add(s.o, mul(q.side, s.r!)));
  return len(d) > 0 ? unit(d) : q.side;
}
/** The point of the surface nearest `p`. */
export function projectTo(s: Shape, p: V3): V3 {
  if (s.type === "plane") return sub(p, mul(s.a!, signedTo(s, p)));
  if (s.type === "sphere") return add(s.o, mul(normalAt(s, p), s.r!));
  const q = parts(s, p);
  if (s.type === "cylinder") return add(add(s.o, mul(s.a!, q.h)), mul(q.side, s.r!));
  if (s.type === "torus") return add(add(s.o, mul(q.side, s.r!)), mul(normalAt(s, p), s.small!));
  const c = Math.cos(s.half!), sn = Math.sin(s.half!), along = q.h * c + q.out * sn; // (how far up the slanted side)
  return along <= 0 ? [s.o[0], s.o[1], s.o[2]] : add(s.o, add(mul(s.a!, along * c), mul(q.side, along * sn)));
}

// ---------- fits ----------
/** Points as x y z one after another, or as a list of triples. (Flat points in 2D: x y one after another.) */
export type Points = ArrayLike<number> | ArrayLike<ArrayLike<number>>;
export interface Fitted { shape: Shape; /** root mean square distance of all the points given from the surface */ rms: number }
export interface FitOpts {
  /** Points further off than this many spreads count less and less (Huber); 0, the default, counts all alike. 1.5 is a good value against lumps and strays. */
  huber?: number;
  /** The most points the true-distance rounds look at (2000); more are thinned evenly. `rms` is over all of them all the same. */
  most?: number;
}

function flat(points: Points, each: number): Float64Array {
  if (!points.length || typeof points[0] === "number") return points instanceof Float64Array ? points : Float64Array.from(points as ArrayLike<number>);
  const list = points as ArrayLike<ArrayLike<number>>, out = new Float64Array(list.length * each);
  for (let i = 0; i < list.length; i++) for (let j = 0; j < each; j++) out[i * each + j] = list[i]![j]!;
  return out;
}
/** Every so manyeth point, so that at most `most` are left. */
function thinned(p: Float64Array, each: number, most: number): { p: Float64Array; pick: Int32Array } {
  const n = p.length / each, m = Math.min(n, Math.max(1, most)), out = new Float64Array(m * each), pick = new Int32Array(m);
  for (let i = 0; i < m; i++) { const j = Math.min(n - 1, Math.floor(((i + 0.5) * n) / m)); pick[i] = j; for (let c = 0; c < each; c++) out[i * each + c] = p[j * each + c]!; }
  return { p: out, pick };
}
function picked(v: Float64Array | null, each: number, pick: Int32Array): Float64Array | null {
  if (!v) return null;
  const out = new Float64Array(pick.length * each);
  for (let i = 0; i < pick.length; i++) for (let c = 0; c < each; c++) out[i * each + c] = v[pick[i]! * each + c]!;
  return out;
}
function centroid(p: Float64Array, w?: ArrayLike<number> | null): V3 {
  let x = 0, y = 0, z = 0, s = 0;
  for (let i = 0, k = 0; i < p.length; i += 3, k++) { const wi = w ? w[k]! : 1; x += wi * p[i]!; y += wi * p[i + 1]!; z += wi * p[i + 2]!; s += wi; }
  return s > 0 ? [x / s, y / s, z / s] : [0, 0, 0];
}
/** The sum of v vᵀ over the triples of `p`, each less `c`. */
function scatter(p: Float64Array, c: V3, w?: ArrayLike<number> | null): number[][] {
  let xx = 0, xy = 0, xz = 0, yy = 0, yz = 0, zz = 0;
  for (let i = 0, k = 0; i < p.length; i += 3, k++) {
    const wi = w ? w[k]! : 1, x = p[i]! - c[0], y = p[i + 1]! - c[1], z = p[i + 2]! - c[2];
    xx += wi * x * x; xy += wi * x * y; xz += wi * x * z; yy += wi * y * y; yz += wi * y * z; zz += wi * z * z;
  }
  return [[xx, xy, xz], [xy, yy, yz], [xz, yz, zz]];
}
function rmsTo(s: Shape, p: Float64Array): number {
  let sum = 0;
  for (let i = 0; i < p.length; i += 3) { const d = signedAt(s, p[i]!, p[i + 1]!, p[i + 2]!); sum += d * d; }
  return Math.sqrt(sum / Math.max(1, p.length / 3));
}
/** The weight of each miss: 1 up to `huber` spreads, then falling as one over the miss. */
function reweigh(miss: Float64Array, huber: number, w: Float64Array): void {
  const cut = huber * Math.max(sigma0(miss), 1e-12);
  for (let i = 0; i < miss.length; i++) { const a = Math.abs(miss[i]!); w[i] = a <= cut ? 1 : cut / a; }
}
/** The true-distance rounds all the curved fits share. `at(k)` gets the numbers ready and gives the miss of point i. With `huber` it is done three times, the weights from the misses of the time before. */
function refine(count: number, at: (k: number[]) => (i: number) => number, start: number[], huber: number): { k: number[]; cost: number } {
  const w = new Float64Array(count).fill(1), root = new Float64Array(count).fill(1);
  const all = (k: number[]): Float64Array => { const f = at(k), e = new Float64Array(count); for (let i = 0; i < count; i++) e[i] = root[i]! * f(i); return e; };
  let got = settle(all, start);
  for (let round = 0; huber > 0 && round < 2; round++) {
    const f = at(got.k), miss = new Float64Array(count);
    for (let i = 0; i < count; i++) miss[i] = f(i);
    reweigh(miss, huber, w);
    for (let i = 0; i < count; i++) root[i] = Math.sqrt(w[i]!);
    got = settle(all, got.k);
  }
  return got;
}
/** The unit direction `a` leant by u along x and v along y. */
const leant = (a: V3, x: V3, y: V3, u: number, v: number): V3 => unit([a[0] + u * x[0] + v * y[0], a[1] + u * x[1] + v * y[1], a[2] + u * x[2] + v * y[2]]);
/** Of the two ways an axis can point, always the same one: its largest part is positive. (`like`: the way of a start, kept.) */
function steady(a: V3, like?: V3): V3 {
  if (like) return dot(a, like) < 0 ? mul(a, -1) : a;
  const k = Math.abs(a[0]) >= Math.abs(a[1]) && Math.abs(a[0]) >= Math.abs(a[2]) ? 0 : Math.abs(a[1]) >= Math.abs(a[2]) ? 1 : 2;
  return a[k]! < 0 ? mul(a, -1) : a;
}

/** The plane nearest the points (least squares of true distances; `weights` one per point). `a` is not told which of its two ways is outward. Null for fewer than three points or points in a line. */
export function fitPlane(points: Points, weights?: ArrayLike<number> | null, opts: FitOpts = {}): Fitted | null {
  const p = flat(points, 3), n = p.length / 3;
  if (n < 3) return null;
  let w: Float64Array | null = weights ? Float64Array.from(weights) : null, shape: Shape | null = null;
  for (let round = 0; round < (opts.huber ? 3 : 1); round++) {
    const o = centroid(p, w), e = eigen3(scatter(p, o, w));
    if (!(e[1]!.val > 1e-18 * (e[2]!.val || 1))) return null;
    shape = { type: "plane", o, a: steady(e[0]!.vec) };
    if (opts.huber) {
      const miss = new Float64Array(n), next = new Float64Array(n);
      for (let i = 0; i < n; i++) miss[i] = signedAt(shape, p[3 * i]!, p[3 * i + 1]!, p[3 * i + 2]!);
      reweigh(miss, opts.huber, next);
      if (weights) for (let i = 0; i < n; i++) next[i]! *= weights[i]!;
      w = next;
    }
  }
  return shape && { shape, rms: rmsTo(shape, p) };
}

/** The ball nearest the points: a start from one linear solve, then true distances. Null when the points do not fix one (all in a plane). */
export function fitSphere(points: Points, opts: FitOpts = {}): Fitted | null {
  const all = flat(points, 3);
  if (all.length < 12) return null;
  const { p } = thinned(all, 3, opts.most ?? 2000), n = p.length / 3, c0 = centroid(p);
  // |q|² = 2 c · q + (r² - |c|²), q the point less the middle of them all
  const rows: number[][] = [], rhs: number[] = [];
  for (let i = 0; i < n; i++) { const x = p[3 * i]! - c0[0], y = p[3 * i + 1]! - c0[1], z = p[3 * i + 2]! - c0[2]; rows.push([2 * x, 2 * y, 2 * z, 1]); rhs.push(x * x + y * y + z * z); }
  const s = solve(rows, rhs);
  if (!s || !(s[3]! + s[0]! * s[0]! + s[1]! * s[1]! + s[2]! * s[2]! > 0)) return null;
  const got = refine(n, (k) => (i) => { const x = p[3 * i]! - c0[0] - k[0]!, y = p[3 * i + 1]! - c0[1] - k[1]!, z = p[3 * i + 2]! - c0[2] - k[2]!; return Math.sqrt(x * x + y * y + z * z) - k[3]!; },
    [s[0]!, s[1]!, s[2]!, Math.sqrt(s[3]! + s[0]! * s[0]! + s[1]! * s[1]! + s[2]! * s[2]!)], opts.huber ?? 0).k;
  if (!(got[3]! > 0) || !Number.isFinite(got[3]!)) return null;
  const shape: Shape = { type: "sphere", o: [c0[0] + got[0]!, c0[1] + got[1]!, c0[2] + got[2]!], r: got[3]! };
  return { shape, rms: rmsTo(shape, all) };
}

/** The axis a turned shape (cylinder, cone, ring, any lathe work) turns about, from points and the way the surface faces at each: every such normal, drawn as a line, meets the axis
 * (Pottmann and Randrup). `o` is the point of the axis nearest the middle of the points; `miss` is how far, root mean square, the normal lines pass the axis (in units of the points' spread: 0 is exact).
 * Null when nothing fixes an axis. A ball has none (any line through its centre does), a plane neither: look at `miss` and at the shape before trusting it. */
export function fitAxis(points: Points, normals: Points): { o: V3; a: V3; miss: number } | null { return axes(flat(points, 3), flat(normals, 3))[0] ?? null; }
/** The best axis, then the two next best: on a rough patch the right one is sometimes second. */
function axes(p: Float64Array, nn: Float64Array): { o: V3; a: V3; miss: number }[] {
  const n = p.length / 3;
  if (n < 6 || nn.length !== p.length) return [];
  const c0 = centroid(p);
  let spread = 0;
  for (let i = 0; i < n; i++) { const x = p[3 * i]! - c0[0], y = p[3 * i + 1]! - c0[1], z = p[3 * i + 2]! - c0[2]; spread += x * x + y * y + z * z; }
  spread = Math.sqrt(spread / n) || 1;
  // a line with direction l and moment m (= point × l) meets the axis (a, b) when a · m + b · l = 0
  const A = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], B = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], C = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (let i = 0; i < n; i++) {
    const x = (p[3 * i]! - c0[0]) / spread, y = (p[3 * i + 1]! - c0[1]) / spread, z = (p[3 * i + 2]! - c0[2]) / spread;
    const l = [nn[3 * i]!, nn[3 * i + 1]!, nn[3 * i + 2]!], m = [y * l[2]! - z * l[1]!, z * l[0]! - x * l[2]!, x * l[1]! - y * l[0]!];
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) { A[r]![c]! += m[r]! * m[c]!; B[r]![c]! += m[r]! * l[c]!; C[r]![c]! += l[r]! * l[c]!; }
  }
  // b that is best for a given a: b = -C⁺ Bᵀ a (C has no inverse when the normals all lie in a plane, as a cylinder's do)
  const ec = eigen3(C), top = ec[2]!.val;
  if (!(top > 0)) return [];
  const inv = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (const e of ec) if (e.val > 1e-9 * top) for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) inv[r]![c]! += (e.vec[r]! * e.vec[c]!) / e.val;
  const times = (x: number[][], y: number[][]): number[][] => x.map((r) => [0, 1, 2].map((c) => r[0]! * y[0]![c]! + r[1]! * y[1]![c]! + r[2]! * y[2]![c]!));
  const Bt = [0, 1, 2].map((r) => [0, 1, 2].map((c) => B[c]![r]!)), CB = times(inv, Bt), BCB = times(B, CB);
  const S = A.map((r, i) => r.map((v, j) => v - (BCB[i]![j]! + BCB[j]![i]!) / 2));
  return eigen3(S).map((e) => {
    const a = steady(e.vec), b: V3 = [0, 1, 2].map((r) => -(CB[r]![0]! * a[0] + CB[r]![1]! * a[1] + CB[r]![2]! * a[2])) as V3, q = cross(a, b); // (q: the point of the axis nearest the middle, in spreads)
    return { o: [c0[0] + q[0] * spread, c0[1] + q[1] * spread, c0[2] + q[2] * spread] as V3, a, miss: Math.sqrt(Math.max(0, e.val) / n) };
  });
}

/** The circle through flat points by one linear solve (its radius comes out small on a short noisy arc: a start, no more). */
function circleStart(u: Float64Array, v: Float64Array, w?: ArrayLike<number> | null): { cx: number; cy: number; r: number } | null {
  let mu = 0, mv = 0;
  const n = u.length;
  for (let i = 0; i < n; i++) { mu += u[i]!; mv += v[i]!; }
  mu /= n; mv /= n;
  const rows: number[][] = [], rhs: number[] = [];
  for (let i = 0; i < n; i++) { const x = u[i]! - mu, y = v[i]! - mv; rows.push([2 * x, 2 * y, 1]); rhs.push(x * x + y * y); }
  const s = solve(rows, rhs, w ?? undefined);
  if (!s) return null;
  const r2 = s[2]! + s[0]! * s[0]! + s[1]! * s[1]!;
  return r2 > 0 ? { cx: mu + s[0]!, cy: mv + s[1]!, r: Math.sqrt(r2) } : null;
}

/** The cylinder nearest the points. `normals` (the way the surface faces at each point, any length of sides, may be rough) give the first guess of the axis; without them (null) the three main
 * directions of the points are each tried. `start` (a cylinder about right) is used in place of either. Then true distances. `o` is the point of the axis nearest the middle of the points. */
export function fitCylinder(points: Points, normals: Points | null, start?: Shape | null, opts: FitOpts = {}): Fitted | null {
  const all = flat(points, 3);
  if (all.length < 15) return null;
  const { p, pick } = thinned(all, 3, opts.most ?? 2000), n = p.length / 3, c0 = centroid(p), nn = picked(normals ? flat(normals, 3) : null, 3, pick);
  const tries: V3[] = start?.a ? [unit(start.a)] : nn && nn.length === p.length ? [eigen3(scatter(nn, [0, 0, 0]))[0]!.vec] : eigen3(scatter(p, c0)).map((e) => e.vec);
  const u = new Float64Array(n), v = new Float64Array(n);
  let best: { k: number[]; cost: number; a: V3; x: V3; y: V3 } | null = null;
  for (const a of tries) {
    const x = square(a), y = cross(a, x);
    let from: number[];
    if (start?.a && start.r) { const d = sub(start.o, c0); from = [dot(d, x), dot(d, y), 0, 0, start.r]; }
    else {
      for (let i = 0; i < n; i++) { const dx = p[3 * i]! - c0[0], dy = p[3 * i + 1]! - c0[1], dz = p[3 * i + 2]! - c0[2]; u[i] = dx * x[0] + dy * x[1] + dz * x[2]; v[i] = dx * y[0] + dy * y[1] + dz * y[2]; }
      const c = circleStart(u, v);
      if (!c) continue;
      from = [c.cx, c.cy, 0, 0, c.r];
    }
    const got = refine(n, (k) => {
      const ax = leant(a, x, y, k[2]!, k[3]!), ox = c0[0] + k[0]! * x[0] + k[1]! * y[0], oy = c0[1] + k[0]! * x[1] + k[1]! * y[1], oz = c0[2] + k[0]! * x[2] + k[1]! * y[2], r = k[4]!;
      return (i) => { const dx = p[3 * i]! - ox, dy = p[3 * i + 1]! - oy, dz = p[3 * i + 2]! - oz, h = dx * ax[0] + dy * ax[1] + dz * ax[2]; return Math.sqrt(Math.max(0, dx * dx + dy * dy + dz * dz - h * h)) - r; };
    }, from, opts.huber ?? 0);
    if (!best || got.cost < best.cost) best = { ...got, a, x, y };
  }
  if (!best || !(best.k[4]! > 0) || !best.k.every(Number.isFinite)) return null;
  const k = best.k, a = leant(best.a, best.x, best.y, k[2]!, k[3]!), on = add(c0, add(mul(best.x, k[0]!), mul(best.y, k[1]!)));
  const shape: Shape = { type: "cylinder", o: add(on, mul(a, dot(sub(c0, on), a))), a: steady(a, start?.a), r: k[4]! };
  return { shape, rms: rmsTo(shape, all) };
}

/** The cone nearest the points. `normals` must all face the same way (all out or all in) and may be rough. `start`: a cone about right, used in place of them. `o` is the apex, `a` points from it
 * into the cone, `half` is between 0 and a quarter turn. Null when it comes out a cylinder (no apex) or a plane. */
export function fitCone(points: Points, normals: Points | null, start?: Shape | null, opts: FitOpts = {}): Fitted | null {
  const all = flat(points, 3);
  if (all.length < 18) return null;
  const { p, pick } = thinned(all, 3, opts.most ?? 2000), n = p.length / 3, c0 = centroid(p), nn = picked(normals ? flat(normals, 3) : null, 3, pick);
  // a first guess is an axis (a point of it and its direction); the radius at the middle and the slope then come from a straight line through (height, distance from the axis)
  const tries: { o: V3; a: V3 }[] = [];
  if (start?.a && start.half !== undefined) tries.push({ o: start.o, a: unit(start.a) });
  else if (nn && nn.length === p.length) {
    // a cone's normals all make one angle with its axis: their tips lie in a plane square to it. And every plane touching a cone passes through its apex.
    const a = eigen3(scatter(nn, centroid(nn)))[0]!.vec, rows: number[][] = [], rhs: number[] = [];
    for (let i = 0; i < n; i++) { rows.push([nn[3 * i]!, nn[3 * i + 1]!, nn[3 * i + 2]!]); rhs.push(nn[3 * i]! * (p[3 * i]! - c0[0]) + nn[3 * i + 1]! * (p[3 * i + 1]! - c0[1]) + nn[3 * i + 2]! * (p[3 * i + 2]! - c0[2])); }
    const apex = solve(rows, rhs);
    if (apex) tries.push({ o: [c0[0] + apex[0]!, c0[1] + apex[1]!, c0[2] + apex[2]!], a });
    tries.push(...axes(p, nn).slice(0, 2));
  }
  let best: { k: number[]; cost: number; a: V3; x: V3; y: V3; o: V3 } | null = null;
  for (const t of tries) {
    const a = t.a, x = square(a), y = cross(a, x), o = add(t.o, mul(a, dot(sub(c0, t.o), a))); // (the point of the axis level with the middle)
    let sh = 0, sr = 0, shh = 0, shr = 0;
    for (let i = 0; i < n; i++) { const dx = p[3 * i]! - o[0], dy = p[3 * i + 1]! - o[1], dz = p[3 * i + 2]! - o[2], h = dx * a[0] + dy * a[1] + dz * a[2], r = Math.sqrt(Math.max(0, dx * dx + dy * dy + dz * dz - h * h)); sh += h; sr += r; shh += h * h; shr += h * r; }
    const den = n * shh - sh * sh, slope = den > 0 ? (n * shr - sh * sr) / den : 0, r0 = (sr - slope * sh) / n;
    const got = refine(n, (k) => {
      const ax = leant(a, x, y, k[2]!, k[3]!), ox = o[0] + k[0]! * x[0] + k[1]! * y[0], oy = o[1] + k[0]! * x[1] + k[1]! * y[1], oz = o[2] + k[0]! * x[2] + k[1]! * y[2], r = k[4]!, c = Math.cos(k[5]!), s = Math.sin(k[5]!);
      return (i) => { const dx = p[3 * i]! - ox, dy = p[3 * i + 1]! - oy, dz = p[3 * i + 2]! - oz, h = dx * ax[0] + dy * ax[1] + dz * ax[2]; return (Math.sqrt(Math.max(0, dx * dx + dy * dy + dz * dz - h * h)) - r) * c - h * s; };
    }, [0, 0, 0, 0, r0, Math.atan(slope)], opts.huber ?? 0);
    if (!best || got.cost < best.cost) best = { ...got, a, x, y, o };
  }
  if (!best || !best.k.every(Number.isFinite)) return null;
  const k = best.k;
  let a = leant(best.a, best.x, best.y, k[2]!, k[3]!), half = Math.atan(Math.tan(k[5]!)); // (brought back between minus and plus a quarter turn)
  const on = add(best.o, add(mul(best.x, k[0]!), mul(best.y, k[1]!))), r = k[4]!;
  if (half < 0) { a = mul(a, -1); half = -half; }
  if (!(r > 0) || half < 1e-4 || half > Math.PI / 2 - 1e-4) return null;
  const shape: Shape = { type: "cone", o: sub(on, mul(a, r / Math.tan(half))), a, half };
  return { shape, rms: rmsTo(shape, all) };
}

/** The ring (torus) nearest the points: the axis from the normals (`fitAxis`), the tube's circle from the points turned into one half plane, then true distances. `start`: a ring about right, used
 * in place of the normals. `o` is the centre, `r` the radius of the tube's middle circle, `small` that of the tube. A patch that is a small part of a ring is poorly fixed: read `rms` and compare. */
export function fitTorus(points: Points, normals: Points | null, start?: Shape | null, opts: FitOpts = {}): Fitted | null {
  const all = flat(points, 3);
  if (all.length < 24) return null;
  const { p, pick } = thinned(all, 3, opts.most ?? 2000), n = p.length / 3, nn = picked(normals ? flat(normals, 3) : null, 3, pick);
  const tries: { o: V3; a: V3; from: number[] }[] = [];
  if (start?.a && start.r && start.small) tries.push({ o: start.o, a: unit(start.a), from: [0, 0, 0, 0, 0, start.r, start.small] });
  else if (nn && nn.length === p.length) for (const axis of axes(p, nn)) {
    const u = new Float64Array(n), v = new Float64Array(n), { o, a } = axis;
    for (let i = 0; i < n; i++) { const dx = p[3 * i]! - o[0], dy = p[3 * i + 1]! - o[1], dz = p[3 * i + 2]! - o[2], h = dx * a[0] + dy * a[1] + dz * a[2]; u[i] = Math.sqrt(Math.max(0, dx * dx + dy * dy + dz * dz - h * h)); v[i] = h; }
    const c = circleStart(u, v);
    if (c && Math.abs(c.cx) > 0) tries.push({ o: add(o, mul(a, c.cy)), a, from: [0, 0, 0, 0, 0, Math.abs(c.cx), c.r] });
  }
  let best: { k: number[]; cost: number; o: V3; a: V3; x: V3; y: V3 } | null = null;
  for (const { o, a, from } of tries) {
    const x = square(a), y = cross(a, x);
    const got = refine(n, (q) => {
      const ax = leant(a, x, y, q[3]!, q[4]!), ox = o[0] + q[0]!, oy = o[1] + q[1]!, oz = o[2] + q[2]!, big = q[5]!, small = q[6]!;
      return (i) => { const dx = p[3 * i]! - ox, dy = p[3 * i + 1]! - oy, dz = p[3 * i + 2]! - oz, h = dx * ax[0] + dy * ax[1] + dz * ax[2], w = Math.sqrt(Math.max(0, dx * dx + dy * dy + dz * dz - h * h)) - big; return Math.sqrt(w * w + h * h) - small; };
    }, from, opts.huber ?? 0);
    if (got.k.every(Number.isFinite) && got.k[5]! > 0 && got.k[6]! > 0 && (!best || got.cost < best.cost)) best = { ...got, o, a, x, y };
  }
  if (!best) return null;
  const k = best.k, shape: Shape = { type: "torus", o: [best.o[0] + k[0]!, best.o[1] + k[1]!, best.o[2] + k[2]!], a: steady(leant(best.a, best.x, best.y, k[3]!, k[4]!), start?.a), r: k[5]!, small: k[6]! };
  return { shape, rms: rmsTo(shape, all) };
}

// ---------- flat fits ----------
/** The straight line nearest flat points (true distances): `o` the middle of the points, `d` its unit direction. Null for fewer than two points or all in one spot. */
export function fitLine2(points: Points, weights?: ArrayLike<number> | null): { o: V2; d: V2; rms: number } | null {
  const p = flat(points, 2), n = p.length / 2;
  if (n < 2) return null;
  let mx = 0, my = 0, sw = 0;
  for (let i = 0; i < n; i++) { const w = weights ? weights[i]! : 1; mx += w * p[2 * i]!; my += w * p[2 * i + 1]!; sw += w; }
  if (!(sw > 0)) return null;
  mx /= sw; my /= sw;
  let xx = 0, xy = 0, yy = 0;
  for (let i = 0; i < n; i++) { const w = weights ? weights[i]! : 1, x = p[2 * i]! - mx, y = p[2 * i + 1]! - my; xx += w * x * x; xy += w * x * y; yy += w * y * y; }
  if (!(xx + yy > 0)) return null;
  const th = 0.5 * Math.atan2(2 * xy, xx - yy), d: V2 = [Math.cos(th), Math.sin(th)];
  let s = 0;
  for (let i = 0; i < n; i++) { const e = (p[2 * i]! - mx) * d[1] - (p[2 * i + 1]! - my) * d[0]; s += e * e; }
  return { o: [mx, my], d, rms: Math.sqrt(s / n) };
}

/** The circle nearest flat points: a start by one linear solve, then true distances (so a short noisy arc does not come out too small). Null for fewer than three points or points in a line. */
export function fitCircle2(points: Points, weights?: ArrayLike<number> | null): { c: V2; r: number; rms: number } | null {
  const p = flat(points, 2), n = p.length / 2;
  if (n < 3) return null;
  const u = new Float64Array(n), v = new Float64Array(n), root = new Float64Array(n);
  for (let i = 0; i < n; i++) { u[i] = p[2 * i]!; v[i] = p[2 * i + 1]!; root[i] = weights ? Math.sqrt(Math.max(0, weights[i]!)) : 1; }
  const s = circleStart(u, v, weights);
  if (!s) return null;
  const k = settle((q) => { const e = new Float64Array(n); for (let i = 0; i < n; i++) { const x = u[i]! - q[0]!, y = v[i]! - q[1]!; e[i] = root[i]! * (Math.sqrt(x * x + y * y) - q[2]!); } return e; }, [s.cx, s.cy, s.r]).k;
  if (!k.every(Number.isFinite) || !(k[2]! > 0)) return null;
  let sum = 0;
  for (let i = 0; i < n; i++) { const x = u[i]! - k[0]!, y = v[i]! - k[1]!, e = Math.sqrt(x * x + y * y) - k[2]!; sum += e * e; }
  return { c: [k[0]!, k[1]!], r: k[2]!, rms: Math.sqrt(sum / n) };
}
