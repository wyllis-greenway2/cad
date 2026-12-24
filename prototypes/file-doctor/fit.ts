// Which surface do a set of facets lie on? Planes, cylinders, cones, spheres. Pure numbers in, numbers out.
export type V = [number, number, number];
export const add = (a: V, b: V): V => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a: V, k: number): V => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a: V, b: V): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = (a: V): number => Math.hypot(a[0], a[1], a[2]);
export const unit = (a: V): V => mul(a, 1 / (len(a) || 1));

export interface Surface { type: "plane" | "cylinder" | "cone" | "sphere"; text: string; dist(p: V): number; project(p: V): V; normal(p: V): V }
export interface Facet { n: V; c: V }

/** Eigenvalues (rising) and eigenvectors of a symmetric 3x3 matrix (Jacobi turns). */
function eigen(m: number[][]): { val: number; vec: V }[] {
  const a = m.map((r) => [...r]), v = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  for (let s = 0; s < 50; s++) for (const [p, q] of [[0, 1], [0, 2], [1, 2]] as const) {
    if (Math.abs(a[p]![q]!) < 1e-15) continue;
    const th = 0.5 * Math.atan2(2 * a[p]![q]!, a[q]![q]! - a[p]![p]!), c = Math.cos(th), sn = Math.sin(th);
    for (const x of [a, v]) for (let k = 0; k < 3; k++) { const i = x[k]![p]!, j = x[k]![q]!; x[k]![p] = c * i - sn * j; x[k]![q] = sn * i + c * j; }
    for (let k = 0; k < 3; k++) { const i = a[p]![k]!, j = a[q]![k]!; a[p]![k] = c * i - sn * j; a[q]![k] = sn * i + c * j; }
  }
  return [0, 1, 2].map((i) => ({ val: a[i]![i]!, vec: [v[0]![i]!, v[1]![i]!, v[2]![i]!] as V })).sort((x, y) => x.val - y.val);
}

/** Least squares of rows · x = rhs; null when the rows do not fix x. */
function solve(rows: number[][], rhs: number[]): number[] | null {
  const n = rows[0]!.length;
  const m = Array.from({ length: n }, (_, i) => [...Array.from({ length: n }, (_, j) => rows.reduce((s, r) => s + r[i]! * r[j]!, 0)), rows.reduce((s, r, k) => s + r[i]! * rhs[k]!, 0)]);
  const big = Math.max(...m.map((r, i) => Math.abs(r[i]!)));
  for (let c = 0; c < n; c++) {
    let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(m[r]![c]!) > Math.abs(m[p]![c]!)) p = r;
    if (Math.abs(m[p]![c]!) < 1e-9 * big) return null;
    [m[c], m[p]] = [m[p]!, m[c]!];
    for (let r = 0; r < n; r++) if (r !== c) { const f = m[r]![c]! / m[c]![c]!; for (let k = c; k <= n; k++) m[r]![k]! -= f * m[c]![k]!; }
  }
  return m.map((r, i) => r[n]! / r[i]!);
}

const centre = (pts: V[]): V => mul(pts.reduce(add, [0, 0, 0]), 1 / pts.length);
const scatter = (vs: V[]): number[][] => [0, 1, 2].map((i) => [0, 1, 2].map((j) => vs.reduce((s, v) => s + v[i]! * v[j]!, 0)));
const round = (x: number): number => Math.round(x * 1000) / 1000;

export function plane(pts: V[]): Surface {
  const o = centre(pts), n = eigen(scatter(pts.map((p) => sub(p, o))))[0]!.vec;
  const off = (p: V) => dot(sub(p, o), n);
  return { type: "plane", text: "plane", dist: (p) => Math.abs(off(p)), project: (p) => sub(p, mul(n, off(p))), normal: () => n };
}

function cylinder(pts: V[], facets: Facet[]): Surface | null {
  const e = eigen(scatter(facets.map((f) => f.n)));
  if (e[1]!.val < 1e-4 * e[2]!.val) return null;
  const a = e[0]!.vec, x = e[2]!.vec, y = cross(a, x), o = centre(pts);
  const q = pts.map((p) => [dot(sub(p, o), x), dot(sub(p, o), y)] as const);
  const s = solve(q.map(([u, w]) => [2 * u, 2 * w, 1]), q.map(([u, w]) => u * u + w * w));
  if (!s) return null;
  const c = add(o, add(mul(x, s[0]!), mul(y, s[1]!))), r = Math.sqrt(s[2]! + s[0]! ** 2 + s[1]! ** 2);
  const radial = (p: V): V => { const d = sub(p, c); return sub(d, mul(a, dot(d, a))); };
  return { type: "cylinder", text: `cylinder radius ${round(r)}`, dist: (p) => Math.abs(len(radial(p)) - r), project: (p) => add(p, mul(unit(radial(p)), r - len(radial(p)))), normal: (p) => unit(radial(p)) };
}

function cone(pts: V[], facets: Facet[]): Surface | null {
  // a first guess from the facets' normals (they lean alike from the axis), then settled on the corners: the facets of a strip of triangles do not pass through the apex, the corners are on the surface
  const mean = centre(facets.map((f) => f.n));
  let a = eigen(scatter(facets.map((f) => sub(f.n, mean))))[0]!.vec;
  const o = centre(pts);
  const g = solve(facets.map((f) => f.n), facets.map((f) => dot(f.n, sub(f.c, o))));
  if (!g) return null;
  let apex = add(o, g as V);
  if (dot(sub(o, apex), a) < 0) a = mul(a, -1);
  const partsOf = (ap: V, ax: V) => (p: V) => { const d = sub(p, ap), h = dot(d, ax), side = sub(d, mul(ax, h)); return { h, side, r: len(side) }; };
  const angles = pts.map(partsOf(apex, a)).filter((q) => q.r > 1e-6).map((q) => Math.atan2(q.r, q.h));
  let t = angles.reduce((x, y) => x + y, 0) / angles.length;
  const x0 = unit(cross(a, Math.abs(a[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0])), y0 = cross(a, x0), a0 = a, ap0 = apex;
  const at = (k: number[]) => ({ ap: add(ap0, [k[0]!, k[1]!, k[2]!]), ax: unit(add(a0, add(mul(x0, k[3]!), mul(y0, k[4]!)))), t: t + k[5]! });
  const miss = (k: number[]) => { const q = at(k), f = partsOf(q.ap, q.ax); return pts.map((p) => { const w = f(p); return w.r * Math.cos(q.t) - w.h * Math.sin(q.t); }); };
  let k = [0, 0, 0, 0, 0, 0];
  for (let n = 0; n < 15; n++) { // (Gauss and Newton, slopes by small differences)
    const e = miss(k);
    if (Math.max(...e.map(Math.abs)) < 1e-9) break;
    const cols = k.map((_, i) => { const m = [...k]; m[i]! += 1e-6; return miss(m).map((v, j) => (v - e[j]!) / 1e-6); });
    const step = solve(e.map((_, j) => cols.map((c) => c[j]!)), e.map((v) => -v));
    if (!step) return null;
    k = k.map((v, i) => v + step[i]!);
  }
  const found = at(k);
  apex = found.ap; a = found.ax; t = found.t;
  if (!(t > 0.02 && t < Math.PI / 2 - 0.02)) return null;
  const parts = partsOf(apex, a);
  const project = (p: V): V => { const q = parts(p), along = Math.max(0, q.h * Math.cos(t) + q.r * Math.sin(t)); return add(apex, add(mul(a, along * Math.cos(t)), mul(unit(q.side), along * Math.sin(t)))); };
  return { type: "cone", text: `cone half angle ${round((t * 180) / Math.PI)} degrees`, dist: (p) => len(sub(p, project(p))), project, normal: (p) => unit(sub(mul(unit(parts(p).side), Math.cos(t)), mul(a, Math.sin(t)))) };
}

function sphere(pts: V[]): Surface | null {
  const o = centre(pts), q = pts.map((p) => sub(p, o));
  const s = solve(q.map((p) => [2 * p[0], 2 * p[1], 2 * p[2], 1]), q.map((p) => dot(p, p)));
  if (!s) return null;
  const rel = [s[0]!, s[1]!, s[2]!] as V, c = add(o, rel), r = Math.sqrt(s[3]! + dot(rel, rel));
  return { type: "sphere", text: `sphere radius ${round(r)}`, dist: (p) => Math.abs(len(sub(p, c)) - r), project: (p) => add(c, mul(unit(sub(p, c)), r)), normal: (p) => unit(sub(p, c)) };
}

/** The first curved surface, simplest first, that every corner lies on and every facet faces along; null when none does. */
export function curved(pts: V[], facets: Facet[], tol: number): Surface | null {
  for (const make of [cylinder, cone, sphere]) {
    const s = make(pts, facets);
    if (s && pts.every((p) => s.dist(p) <= tol) && facets.every((f) => Math.abs(dot(s.normal(f.c), f.n)) > 0.75)) return s;
  }
  return null;
}
