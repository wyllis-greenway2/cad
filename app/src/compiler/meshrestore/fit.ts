// Which surface do a set of facets lie on? Planes, cylinders, cones, spheres, ring-shaped rounds (`dec_mesh_restore`). Pure numbers in, numbers out.
export type V = [number, number, number];
export const add = (a: V, b: V): V => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a: V, k: number): V => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a: V, b: V): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = (a: V): number => Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]); // (Math.hypot is many times slower, and a fit asks this millions of times)
export const unit = (a: V): V => mul(a, 1 / (len(a) || 1));

export interface Surface { type: "plane" | "cylinder" | "cone" | "sphere" | "torus"; text: string; dist(p: V): number; project(p: V): V; normal(p: V): V; /** a point of the plane, or of the axis (the apex of a cone, the centre of a sphere or of a ring) */ o: V; /** the normal of the plane, or the axis */ a?: V; /** the radius; of a ring, of its circle round the axis, `small` the radius of its cross-section */ r?: number; small?: number; /** a cone: the half angle, radians */ half?: number }
export interface Facet { n: V; c: V; /** its corners */ at: V[] }
/** Whether the facet faces the way the surface does there, at its middle. A small round on a wide circle is the exception: the middle of its facet lies inside the circle, past the whole round, so it is asked at the
 * corners, and a facet whose corners all lie on one circle about the axis (the flat end the round runs into) is not of it. */
export function facing(s: Surface, f: Facet): boolean {
  let n = s.normal(f.c);
  if (s.type === "torus" && s.small! < 0.1 * s.r!) {
    const at = f.at.map((p) => { const d = sub(p, s.o), h = dot(d, s.a!); return [h, len(sub(d, mul(s.a!, h)))] as const; });
    if (at.every((q) => Math.hypot(q[0] - at[0]![0], q[1] - at[0]![1]) < 0.05 * s.small!)) return false;
    n = unit(f.at.reduce((m, p) => add(m, s.normal(p)), [0, 0, 0] as V));
  }
  // a ball is asked at the corners too: two rims of a tall cylinder lie on a ball, which faces as the cylinder does at its middle and well away from it at its ends
  if (s.type === "sphere" && !f.at.every((p) => Math.abs(dot(s.normal(p), f.n)) > 0.85)) return false;
  // a cylinder's or cone's own facets face as it does at their middles to within a few degrees; a band of a small round running off it leans further, and is not taken in
  return Math.abs(dot(n, f.n)) > (s.type === "cylinder" || s.type === "cone" ? 0.98 : 0.75);
}

/** Eigenvalues (rising) and eigenvectors of a symmetric matrix (Jacobi turns). */
function eigen(m: number[][]): { val: number; vec: number[] }[] {
  const n = m.length, a = m.map((r) => [...r]), v = m.map((_, i) => m.map((_, j) => (i === j ? 1 : 0)));
  for (let s = 0; s < 60; s++) for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) {
    if (Math.abs(a[p]![q]!) < 1e-15) continue;
    const th = 0.5 * Math.atan2(2 * a[p]![q]!, a[q]![q]! - a[p]![p]!), c = Math.cos(th), sn = Math.sin(th);
    for (const x of [a, v]) for (let k = 0; k < n; k++) { const i = x[k]![p]!, j = x[k]![q]!; x[k]![p] = c * i - sn * j; x[k]![q] = sn * i + c * j; }
    for (let k = 0; k < n; k++) { const i = a[p]![k]!, j = a[q]![k]!; a[p]![k] = c * i - sn * j; a[q]![k] = sn * i + c * j; }
  }
  return m.map((_, i) => ({ val: a[i]![i]!, vec: v.map((r) => r[i]!) })).sort((x, y) => x.val - y.val);
}
const eigen3 = (m: number[][]): { val: number; vec: V }[] => eigen(m) as { val: number; vec: V }[];

const MOST_FITTED = 300;

/** The numbers that make every value of `miss` nothing, from a first guess `k` (Gauss and Newton, slopes by small differences, the step shortened until it helps); null when the slopes do not fix them. */
function settle(miss: (k: number[]) => number[], k: number[]): number[] | null {
  const size = (e: number[]) => e.reduce((s, v) => s + v * v, 0);
  let e = miss(k);
  for (let n = 0; n < 30 && Math.max(...e.map(Math.abs)) > 1e-9; n++) {
    const cols = k.map((_, i) => { const m = [...k]; m[i]! += 1e-6; return miss(m).map((v, j) => (v - e[j]!) / 1e-6); });
    const step = solve(e.map((_, j) => cols.map((c) => c[j]!)), e.map((v) => -v));
    if (!step) return n ? k : null;
    let f = 1, next = k, got = e;
    for (; f > 1e-3; f /= 2) { next = k.map((v, i) => v + f * step[i]!); got = miss(next); if (size(got) < size(e)) break; }
    if (f <= 1e-3) break;
    const gained = size(e) - size(got);
    k = next; e = got;
    if (gained < 1e-6 * size(e)) break; // (corners off any such surface: it stops getting nearer, and the rounds left would only be waited for)
  }
  return k;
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
  const o = centre(pts), n = eigen3(scatter(pts.map((p) => sub(p, o))))[0]!.vec;
  const off = (p: V) => dot(sub(p, o), n);
  return { type: "plane", text: "plane", o, a: n, dist: (p) => Math.abs(off(p)), project: (p) => sub(p, mul(n, off(p))), normal: () => n };
}

function cylinder(pts: V[], facets: Facet[]): Surface | null {
  const e = eigen3(scatter(facets.map((f) => f.n)));
  if (e[1]!.val < 1e-4 * e[2]!.val) return null;
  const a = e[0]!.vec, x = e[2]!.vec, y = cross(a, x), o = centre(pts);
  const q = pts.map((p) => [dot(sub(p, o), x), dot(sub(p, o), y)] as const);
  const s = solve(q.map(([u, w]) => [2 * u, 2 * w, 1]), q.map(([u, w]) => u * u + w * w));
  if (!s) return null;
  const c = add(o, add(mul(x, s[0]!), mul(y, s[1]!))), r = Math.sqrt(s[2]! + s[0]! ** 2 + s[1]! ** 2);
  const radial = (p: V): V => { const d = sub(p, c); return sub(d, mul(a, dot(d, a))); };
  // a curve is cut in steps much alike. A wide flat with a narrow strip each side of it also lies on a huge cylinder, exactly, and was bent: one facet taking up nearly all the turn says so
  const m = unit(radial(o)), side = cross(a, m), turn = (p: V) => Math.atan2(dot(radial(p), side), dot(radial(p), m));
  const all = pts.map(turn), total = Math.max(...all) - Math.min(...all);
  if (total < Math.PI / 12 && facets.some((f) => { const t = f.at.map(turn); return Math.max(...t) - Math.min(...t) > 0.55 * total; })) return null;
  return { type: "cylinder", o: c, a, r, text: `cylinder radius ${round(r)}`, dist: (p) => Math.abs(len(radial(p)) - r), project: (p) => add(p, mul(unit(radial(p)), r - len(radial(p)))), normal: (p) => unit(radial(p)) }; // i18n:ok not shown to people
}

/** At most `n` of the list, evenly through it. */
const spread = <T>(list: T[], n: number): T[] => (list.length <= n ? list : Array.from({ length: n }, (_, i) => list[Math.floor((i * list.length) / n)]!));

function cone(all: V[], facets: Facet[]): Surface | null {
  const pts = spread(all, MOST_FITTED); // (the settling below goes over every corner hundreds of times: a few hundred fix a cone as well as tens of thousands, and whatever is found is held to all of them after)
  // a first guess from the facets' normals (they lean alike from the axis), then settled on the corners: the facets of a strip of triangles do not pass through the apex, the corners are on the surface
  const mean = centre(facets.map((f) => f.n));
  let a = eigen3(scatter(facets.map((f) => sub(f.n, mean))))[0]!.vec;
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
  const k = settle(miss, [0, 0, 0, 0, 0, 0]);
  if (!k) return null;
  const found = at(k);
  apex = found.ap; a = found.ax; t = found.t;
  if (!(t > 0.02 && t < Math.PI / 2 - 0.02)) return null;
  const parts = partsOf(apex, a);
  const project = (p: V): V => { const q = parts(p), along = Math.max(0, q.h * Math.cos(t) + q.r * Math.sin(t)); return add(apex, add(mul(a, along * Math.cos(t)), mul(unit(q.side), along * Math.sin(t)))); };
  return { type: "cone", o: apex, a, half: t, text: `cone half angle ${round((t * 180) / Math.PI)} degrees`, dist: (p) => len(sub(p, project(p))), project, normal: (p) => unit(sub(mul(unit(parts(p).side), Math.cos(t)), mul(a, Math.sin(t)))) }; // i18n:ok not shown to people
}

function sphere(pts: V[]): Surface | null {
  const o = centre(pts), q = pts.map((p) => sub(p, o));
  const s = solve(q.map((p) => [2 * p[0], 2 * p[1], 2 * p[2], 1]), q.map((p) => dot(p, p)));
  if (!s) return null;
  const rel = [s[0]!, s[1]!, s[2]!] as V, c = add(o, rel), r = Math.sqrt(s[3]! + dot(rel, rel));
  return { type: "sphere", o: c, r, text: `sphere radius ${round(r)}`, dist: (p) => Math.abs(len(sub(p, c)) - r), project: (p) => add(c, mul(unit(sub(p, c)), r)), normal: (p) => unit(sub(p, c)) }; // i18n:ok not shown to people
}

/** The ring-shaped surface about the axis through `f.p`: a circle of radius `r`, centred `z` along the axis and `R` out from it. */
function ringOf(f: { p: V; a: V }, R: number, z: number, r: number): Surface {
  const spine = (q: V): V => { const v = sub(q, f.p), h = dot(v, f.a), side = sub(v, mul(f.a, h)); return add(f.p, add(mul(f.a, z), mul(unit(side), R))); };
  return { type: "torus", o: add(f.p, mul(f.a, z)), a: f.a, r: R, small: r, text: `ring round radius ${round(r)} at radius ${round(R)}`, dist: (q) => Math.abs(len(sub(q, spine(q))) - r), project: (q) => add(spine(q), mul(unit(sub(q, spine(q))), r)), normal: (q) => unit(sub(q, spine(q))) }; // i18n:ok not shown to people
}

/** A ring-shaped round about an axis already known (that of the cylinder or cone it runs off): only the circle of its cross section is sought, which the corners of even a few facets fix. */
export function ringAbout(pts: V[], facets: Facet[], tol: number, p: V, a: V): Surface | null {
  const at = pts.map((q) => { const v = sub(q, p), h = dot(v, a); return [len(sub(v, mul(a, h))), h] as const; });
  const mr = at.reduce((s, q) => s + q[0], 0) / at.length, mh = at.reduce((s, q) => s + q[1], 0) / at.length, near = at.map(([r, h]) => [r - mr, h - mh] as const);
  const c = solve(near.map(([r, h]) => [2 * r, 2 * h, 1]), near.map(([r, h]) => r * r + h * h));
  if (!c) return null;
  const R = mr + c[0]!, z = mh + c[1]!, r = Math.sqrt(c[2]! + c[0]! ** 2 + c[1]! ** 2);
  if (!(R > 1e-3 && r > 1e-3 && r < R)) return null;
  // three rings of corners lie on some circle whatever they were cut from: four at least are evidence
  const levels: (readonly [number, number])[] = [];
  for (const w of at) if (!levels.some((u) => Math.hypot(u[0] - w[0], u[1] - w[1]) < 0.02 * r)) levels.push(w);
  if (levels.length < 4) return null;
  const s = ringOf({ p, a }, R, z, r);
  return pts.every((q) => s.dist(q) <= tol) && facets.every((f) => facing(s, f)) ? s : null;
}

// A ring-shaped round: a circle swept round an axis
function torus(pts: V[], facets: Facet[]): Surface | null {
  // the line each facet faces along passes through the axis (near enough): the line that all of them cross best
  const o = centre(pts);
  const rows = facets.map((f) => [...cross(sub(f.c, o), f.n), ...f.n]);
  const m = Array.from({ length: 6 }, (_, i) => Array.from({ length: 6 }, (_, j) => rows.reduce((s, r) => s + r[i]! * r[j]!, 0)));
  const guesses: [V, V][] = eigen(m).slice(0, 2).flatMap(({ vec }): [V, V][] => { const d = vec.slice(0, 3) as V, l = len(d); return l < 1e-6 ? [] : [[unit(d), add(o, cross(unit(d), mul(vec.slice(3) as V, 1 / l)))]]; }); // (two tries: a shallow patch leaves more than one line near)
  // a ring all the way round: the axis is a direction the facets are even about, through the middle of the corners. A very small round on a wide circle has facets whose lines pass well beside the axis
  for (const { vec } of eigen3(scatter(facets.map((f) => f.n)))) guesses.push([vec, o]);
  { // a piece of one: the normals lean alike from the axis (as a cone's do), and the corners go round it
    const mean = centre(facets.map((f) => f.n)), d = eigen3(scatter(facets.map((f) => sub(f.n, mean))))[0]!.vec, x = unit(cross(d, Math.abs(d[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0])), y = cross(d, x);
    const q = pts.map((p) => [dot(sub(p, o), x), dot(sub(p, o), y)] as const), c = solve(q.map(([u, w]) => [2 * u, 2 * w, 1]), q.map(([u, w]) => u * u + w * w));
    if (c) guesses.push([d, add(o, add(mul(x, c[0]!), mul(y, c[1]!)))]);
  }
  // each guess is first looked at as it stands; only the four nearest are settled, which is the slow part
  const starts = guesses.flatMap(([a0, p0]) => {
    const x0 = unit(cross(a0, Math.abs(a0[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0])), y0 = cross(a0, x0);
    const frame = (k: number[]) => ({ p: add(p0, add(mul(x0, k[0]!), mul(y0, k[1]!))), a: unit(add(a0, add(mul(x0, k[2]!), mul(y0, k[3]!)))) });
    const profile = (f: { p: V; a: V }, q: V): [number, number] => { const v = sub(q, f.p), h = dot(v, f.a); return [len(sub(v, mul(f.a, h))), h]; };
    const flat = pts.map((q) => profile(frame([0, 0, 0, 0]), q));
    // (about their own middle: a small round on a wide circle is lost in the squares of the radius)
    const mr = flat.reduce((s, q) => s + q[0], 0) / flat.length, mh = flat.reduce((s, q) => s + q[1], 0) / flat.length, near = flat.map(([r, h]) => [r - mr, h - mh] as const);
    const c = solve(near.map(([r, h]) => [2 * r, 2 * h, 1]), near.map(([r, h]) => r * r + h * h));
    if (!c || !(c[2]! + c[0]! ** 2 + c[1]! ** 2 > 0)) return [];
    const missOf = (some: V[]) => (k: number[]) => { const f = frame(k); return some.map((q) => { const [r, h] = profile(f, q); return Math.hypot(r - k[4]!, h - k[5]!) - k[6]!; }); };
    // (settled on a spread of the corners, then asked of all of them: a wide patch has hundreds)
    const miss = missOf(pts), few = pts.length > 80 ? missOf(Array.from({ length: 80 }, (_, i) => pts[Math.floor((i * pts.length) / 80)]!)) : miss;
    const from = [0, 0, 0, 0, mr + c[0]!, mh + c[1]!, Math.sqrt(c[2]! + c[0]! ** 2 + c[1]! ** 2)];
    return [{ frame, profile, miss, few, from, off: miss(from).reduce((s, v) => s + v * v, 0) }];
  });
  // (two guesses that start the same settle the same)
  for (const { frame, profile, miss, few, from } of starts.sort((a, b) => a.off - b.off).filter((q, i, l) => !i || q.off - l[i - 1]!.off > 1e-9 * q.off).slice(0, 4)) {
    const k = settle(few, from);
    if (!k) continue;
    const f = frame(k), R = k[4]!, z = k[5]!, r = Math.abs(k[6]!);
    if (!(R > 1e-3 && r > 1e-3 && Math.max(...miss(k).map(Math.abs)) < 0.05 * r)) continue;
    // three rings of corners lie on some circle whatever they were cut from: four at least are evidence
    const levels: [number, number][] = [];
    for (const q of pts) { const w = profile(f, q); if (!levels.some((u) => Math.hypot(u[0] - w[0], u[1] - w[1]) < 0.02 * r)) levels.push(w); }
    if (levels.length < 4) continue;
    return ringOf(f, R, z, r);
  }
  return null;
}

/** A curve is cut into steps of about one width. One facet spanning far more of the way round than the others is a flat whose ends happen to lie on a circle with its neighbours' (the four corners of an end with both
 * corners cut off always do: read as an arc it bulged far past the part). */
function evenly(s: Surface, facets: Facet[]): boolean {
  if (s.type === "torus" || s.type === "plane") return true;
  // (on a sphere, corners in one plane lie on one circle: many of them on facets facing one way are a flat round end, not part of the ball, and taken for it the end came out domed)
  if (s.type === "sphere") {
    const flats = new Map<string, Set<string>>();
    for (const f of facets) {
      const way = f.n.map((x) => Math.round(x * 1e4)).join();
      const corners = flats.get(way) ?? flats.set(way, new Set()).get(way)!;
      for (const p of f.at) corners.add(p.join());
      if (corners.size > 8) return false;
    }
  }
  const spans: number[] = [];
  const a = s.a, side = a && unit(cross(a, Math.abs(a[0]!) < 0.9 ? [1, 0, 0] : [0, 1, 0])), up = a && cross(a, side!);
  for (const f of facets) {
    const from = f.at.map((p) => sub(p, s.o));
    let span = 0;
    if (s.type === "sphere") { // (as seen from the centre)
      for (let i = 0; i < from.length; i++) for (let j = i + 1; j < from.length; j++) span = Math.max(span, Math.acos(Math.min(1, Math.max(-1, dot(unit(from[i]!), unit(from[j]!))))));
    } else { // (the way round the axis: all of the circle but the widest gap between the corners)
      const at = from.filter((d) => len(sub(d, mul(a!, dot(d, a!)))) > 1e-6).map((d) => Math.atan2(dot(d, up!), dot(d, side!))).sort((x, y) => x - y);
      if (at.length > 1) span = 2 * Math.PI - Math.max(...at.map((x, i) => (i ? x - at[i - 1]! : x + 2 * Math.PI - at[at.length - 1]!)));
    }
    if (span > 1e-3) spans.push(span);
  }
  spans.sort((x, y) => x - y);
  return !spans.length || spans.at(-1)! < 0.5 || spans.at(-1)! <= 3 * spans[spans.length >> 1]!;
}

/** The first curved surface, simplest first, that every corner lies on and every facet faces along; null when none does. */
export function curved(pts: V[], facets: Facet[], tol: number, makers = [cylinder, cone, sphere, torus]): Surface | null {
  for (const make of makers) {
    const s = make(pts, facets);
    // a round many times the size of the piece it was found on is a flat or a straight thing read as round
    const wide = Math.hypot(...[0, 1, 2].map((k) => Math.max(...pts.map((p) => p[k]!)) - Math.min(...pts.map((p) => p[k]!))));
    if (s && s.type !== "cone" && Math.max(s.r ?? 0, s.small ?? 0) > 20 * wide) continue;
    if (s && pts.every((p) => s.dist(p) <= tol) && facets.every((f) => facing(s, f)) && evenly(s, facets)) return s;
  }
  return null;
}
export const ringOnly = [torus], straight = [cylinder, cone, sphere];
