// The smooth cage (`dec_smooth_cage`): a face of a part made a cubic B-spline surface, shaped through its net of control points. The rim of the net stays on the face's own edges, so the surface still meets
// the sides of the part. The app draws it from these numbers and the kernel builds the exact surface from the same ones. Pure numbers.

export type V3 = [number, number, number];
/** The net: `U` runs from the first corner to the second, `V` from the first to the fourth; `P[j][i]`, i across, j along. */
export interface Net { U: number[]; V: number[]; P: V3[][]; /** the weight of each control point, on a round face; all one when not said */ W?: number[][] }
/** A piece of a round face as the kernel tells it: the points at the ends and middles of its two ways (`s[3 * j + i]`), and each way's middle weight (one along a straight way). */
export interface RoundPatch { kind: string; s: V3[]; wu: number; wv: number }
/** What a step keeps of a round face: the piece it was made on, and how far each control point stands from where it was. */
export interface RoundData { round: RoundPatch; o: V3[][] }
/** What a step keeps: the four corners of the face it was made on (anticlockwise seen from outside), the knots, and how far each control point stands from where it was flat (along the face's two ways and out of it). */
export interface CageData { c: V3[]; U: number[]; V: number[]; o: V3[][] }

const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: V3): V3 => mul(a, 1 / (Math.hypot(...a) || 1));
const dist = (a: V3, b: V3): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** The face's own directions: `x` from the first corner to the second, `n` out of the face, `y` square to both. */
export function frameOf(c: readonly V3[]): { x: V3; y: V3; n: V3 } {
  const n = unit(cross(sub(c[2]!, c[0]!), sub(c[3]!, c[1]!))), x = unit(sub(c[1]!, c[0]!));
  return { x, y: cross(n, x), n };
}

const clamped = (n: number): number[] => [0, 0, 0, 0, ...Array.from({ length: n - 4 }, (_, i) => (i + 1) / (n - 3)), 1, 1, 1, 1];
/** Where control point `i` belongs along the knots (its Greville place). */
const home = (K: readonly number[], i: number): number => (K[i + 1]! + K[i + 2]! + K[i + 3]!) / 3;
/** The point of the flat four-cornered face at (u, v). */
function flat(c: readonly V3[], u: number, v: number): V3 {
  return add(mul(add(mul(c[0]!, 1 - u), mul(c[1]!, u)), 1 - v), mul(add(mul(c[3]!, 1 - u), mul(c[2]!, u)), v));
}

export function netOf(d: CageData): Net {
  const { x, y, n } = frameOf(d.c);
  return { U: [...d.U], V: [...d.V], P: d.o.map((row, j) => row.map((o, i) => add(flat(d.c, home(d.U, i), home(d.V, j)), add(mul(x, o[0]), add(mul(y, o[1]), mul(n, o[2])))))) };
}
export function dataOf(net: Net, c: readonly V3[]): CageData {
  const { x, y, n } = frameOf(c), r = (v: number): number => Math.round(v * 1e6) / 1e6;
  return { c: c.map((p) => [...p] as V3), U: [...net.U], V: [...net.V], o: net.P.map((row, j) => row.map((p, i) => { const d = sub(p, flat(c, home(net.U, i), home(net.V, j))); return [r(dot(d, x)), r(dot(d, y)), r(dot(d, n))] as V3; })) };
}
/** A flat net on a face, with `size` control points each way. */
export function flatNet(c: readonly V3[], size = 7): Net {
  const K = clamped(size);
  return { U: K, V: [...K], P: Array.from({ length: size }, (_, j) => Array.from({ length: size }, (_, i) => flat(c, home(K, i), home(K, j)))) };
}
export const copyNet = (s: Net): Net => ({ U: [...s.U], V: [...s.V], P: s.P.map((row) => row.map((p) => [...p] as V3)), ...(s.W ? { W: s.W.map((row) => [...row]) } : {}) });

/** A curve of four points (in weighted coordinates) given the knots at the quarters (Boehm): seven points, the same curve. */
function quartered(curve: number[][]): number[][] {
  let K = [0, 0, 0, 0, 1, 1, 1, 1], row = curve;
  for (const u of [0.25, 0.5, 0.75]) {
    const k = span(K, row.length, u), from = row;
    row = Array.from({ length: from.length + 1 }, (_, i) => {
      if (i <= k - 3) return from[i]!;
      if (i > k) return from[i - 1]!;
      const a = (u - K[i]!) / (K[i + 3]! - K[i]!);
      return from[i]!.map((v, d) => from[i - 1]![d]! * (1 - a) + v * a);
    });
    K = [...K, u].sort((a, b) => a - b);
  }
  return row;
}
/** The net of a piece of a round face, exactly the face: the arc through its three points each way, made cubic and given the knots every net has. */
export function roundNet(p: RoundPatch): Net {
  const middleOf = (a: V3, m: V3, b: V3, w: number): V3 => [0, 1, 2].map((d) => (m[d]! * (2 + 2 * w) - a[d]! - b[d]!) / (2 * w)) as V3;
  const rows = [0, 1, 2].map((j) => [p.s[3 * j]!, middleOf(p.s[3 * j]!, p.s[3 * j + 1]!, p.s[3 * j + 2]!, p.wu), p.s[3 * j + 2]!]);
  const columns = [0, 1, 2].map((i) => [rows[0]![i]!, middleOf(rows[0]![i]!, rows[1]![i]!, rows[2]![i]!, p.wv), rows[2]![i]!]);
  const cubic = (c: number[][]): number[][] => [c[0]!, c[0]!.map((v, d) => v / 3 + (2 * c[1]![d]!) / 3), c[2]!.map((v, d) => v / 3 + (2 * c[1]![d]!) / 3), c[2]!];
  const along = columns.map((col, i) => quartered(cubic(col.map((q, j) => { const w = (i === 1 ? p.wu : 1) * (j === 1 ? p.wv : 1); return [q[0] * w, q[1] * w, q[2] * w, w]; }))));
  const all = along[0]!.map((_, j) => quartered(cubic(along.map((col) => col[j]!))));
  const K = clamped(7);
  return { U: K, V: [...K], P: all.map((row) => row.map((h) => [h[0]! / h[3]!, h[1]! / h[3]!, h[2]! / h[3]!] as V3)), W: all.map((row) => row.map((h) => h[3]!)) };
}
/** The net a kept face has, flat or round. */
export function netOfFace(d: CageData | RoundData): Net {
  if (!("round" in d)) return netOf(d);
  const net = roundNet(d.round);
  return { ...net, P: net.P.map((row, j) => row.map((p, i) => add(p, d.o[j]![i]!))) };
}
export function roundData(net: Net, round: RoundPatch): RoundData {
  const was = roundNet(round).P;
  return { round, o: net.P.map((row, j) => row.map((p, i) => sub(p, was[j]![i]!).map((v) => Math.round(v * 1e7) / 1e7) as V3)) };
}

// ---------- the surface ----------

function span(K: readonly number[], n: number, u: number): number { let k = 3; while (k < n - 1 && u >= K[k + 1]!) k++; return k; }
interface Basis { k: number; N: number[]; D: number[] }
/** The four basis values (and their slopes) that count at u. */
function basis(K: readonly number[], n: number, u: number): Basis {
  const k = span(K, n, u), N = [1, 0, 0, 0], left: number[] = [], right: number[] = [];
  let lower: number[] = [];
  for (let d = 1; d <= 3; d++) {
    if (d === 3) lower = N.slice(0, 3);
    left[d] = u - K[k + 1 - d]!; right[d] = K[k + d]! - u;
    let saved = 0;
    for (let r = 0; r < d; r++) {
      const den = right[r + 1]! + left[d - r]!, t = den ? N[r]! / den : 0;
      N[r] = saved + right[r + 1]! * t; saved = left[d - r]! * t;
    }
    N[d] = saved;
  }
  const D = [0, 1, 2, 3].map((r) => {
    const i = k - 3 + r, da = K[i + 3]! - K[i]!, db = K[i + 4]! - K[i + 1]!;
    return 3 * ((r > 0 && da ? lower[r - 1]! / da : 0) - (r < 3 && db ? lower[r]! / db : 0));
  });
  return { k, N, D };
}
function at(s: Net, bu: Basis, bv: Basis): { p: V3; n: V3 } {
  const p: V3 = [0, 0, 0], du: V3 = [0, 0, 0], dv: V3 = [0, 0, 0];
  const weight = (a: number, b: number): number => s.W?.[bv.k - 3 + b]![bu.k - 3 + a]! ?? 1;
  let all = 0;
  for (let b = 0; b < 4; b++) for (let a = 0; a < 4; a++) {
    const c = s.P[bv.k - 3 + b]![bu.k - 3 + a]!, w = weight(a, b) * bu.N[a]! * bv.N[b]!;
    all += w;
    for (let d = 0; d < 3; d++) p[d]! += c[d]! * w;
  }
  for (let d = 0; d < 3; d++) p[d]! /= all;
  // (the slopes, each but for one positive factor, which the direction does not mind)
  for (let b = 0; b < 4; b++) for (let a = 0; a < 4; a++) {
    const c = s.P[bv.k - 3 + b]![bu.k - 3 + a]!, w = weight(a, b);
    for (let d = 0; d < 3; d++) {
      du[d]! += (c[d]! - p[d]!) * w * bu.D[a]! * bv.N[b]!;
      dv[d]! += (c[d]! - p[d]!) * w * bu.N[a]! * bv.D[b]!;
    }
  }
  return { p, n: unit(cross(du, dv)) };
}
const inRange = (u: number): number => Math.min(1 - 1e-4, Math.max(1e-4, u)); // (off the very corners: a round end's two ways run into one there, and have no way out between them)
export const surfaceAt = (s: Net, u: number, v: number): { p: V3; n: V3 } => at(s, basis(s.U, s.P[0]!.length, inRange(u)), basis(s.V, s.P.length, inRange(v)));

/** Sample places along one way, every knot among them; each is seen from the left and from the right, so that a crease stays sharp. */
function samples(K: readonly number[], n: number, total: number): { u: number; left: Basis; right: Basis }[] {
  const breaks = [...new Set(K)], out: number[] = [];
  for (let s = 0; s + 1 < breaks.length; s++) {
    const a = breaks[s]!, b = breaks[s + 1]!, steps = Math.max(3, Math.round(total * (b - a)));
    for (let t = out.length ? 1 : 0; t <= steps; t++) out.push(a + ((b - a) * t) / steps);
  }
  return out.map((u) => ({ u, left: basis(K, n, inRange(u - 1e-7)), right: basis(K, n, inRange(u + 1e-7)) }));
}

/** The surface as triangles, each with where it is on the surface (two numbers a corner). */
export function netMesh(s: Net, fine = 64): { vertices: Float32Array; normals: Float32Array; triangles: Uint32Array; uv: Float32Array } {
  const su = samples(s.U, s.P[0]!.length, fine), sv = samples(s.V, s.P.length, fine);
  const quads = (su.length - 1) * (sv.length - 1);
  const vertices = new Float32Array(quads * 12), normals = new Float32Array(quads * 12), uv = new Float32Array(quads * 8), triangles = new Uint32Array(quads * 6);
  let q = 0;
  for (let j = 0; j + 1 < sv.length; j++) for (let i = 0; i + 1 < su.length; i++) {
    const a = su[i]!, b = su[i + 1]!, c = sv[j]!, d = sv[j + 1]!;
    const corners: [Basis, Basis, number, number][] = [[a.right, c.right, a.u, c.u], [b.left, c.right, b.u, c.u], [b.left, d.left, b.u, d.u], [a.right, d.left, a.u, d.u]];
    corners.forEach(([bu, bv, u, v], k) => { const m = at(s, bu, bv); vertices.set(m.p, q * 12 + k * 3); normals.set(m.n, q * 12 + k * 3); uv.set([u, v], q * 8 + k * 2); });
    triangles.set([0, 1, 2, 0, 2, 3].map((k) => q * 4 + k), q * 6);
    q++;
  }
  return { vertices, normals, triangles, uv };
}

/** The net's lines, as pairs of ends. */
export function netLines(s: Net): Float32Array {
  const out: number[] = [];
  s.P.forEach((row, j) => row.forEach((c, i) => {
    if (i + 1 < row.length) out.push(...c, ...row[i + 1]!);
    if (j + 1 < s.P.length) out.push(...c, ...s.P[j + 1]![i]!);
  }));
  return Float32Array.from(out);
}

// ---------- lines and creases ----------

/** A knot added to one line of control points (Boehm): the curve keeps its shape. */
function inserted(K: readonly number[], row: readonly V3[], u: number): V3[] {
  const k = span(K, row.length, u);
  return Array.from({ length: row.length + 1 }, (_, i) => {
    if (i <= k - 3) return [...row[i]!] as V3;
    if (i > k) return [...row[i - 1]!] as V3;
    const a = (u - K[i]!) / (K[i + 3]! - K[i]!);
    return add(mul(row[i - 1]!, 1 - a), mul(row[i]!, a));
  });
}
const knotAdded = (K: readonly number[], u: number): number[] => [...K, u].sort((a, b) => a - b);
function addKnot(s: Net, across: boolean, u: number): void {
  if (across) { s.P = s.P.map((row) => inserted(s.U, row, u)); s.U = knotAdded(s.U, u); return; }
  const cols = s.P[0]!.map((_, i) => inserted(s.V, s.P.map((row) => row[i]!), u));
  s.P = cols[0]!.map((_, j) => cols.map((col) => col[j]!));
  s.V = knotAdded(s.V, u);
}
/** A line added to the net (`across`: a line of one u), or a crease: the line three times over, and the control line that is then on the surface raised by `lift`. False when there is one there already. */
export function makeLine(s: Net, across: boolean, t: number, crease: boolean, lift: number): boolean {
  const knots = (): number[] => (across ? s.U : s.V);
  const u = knots().find((k) => k > 0 && k < 1 && Math.abs(k - t) < 0.03) ?? Math.min(0.97, Math.max(0.03, t));
  const had = knots().filter((k) => k === u).length;
  if (!crease) { if (had) return false; addKnot(s, across, u); return true; }
  if (had >= 3) return false;
  for (let m = had; m < 3; m++) addKnot(s, across, u);
  const i = knots().indexOf(u) - 1; // (of three equal knots, the control line before them is the one on the surface)
  const line = across ? s.P.map((row) => row[i]!) : s.P[i]!;
  const ways = line.map((_, k) => { const w = k / Math.max(1, line.length - 1); return surfaceAt(s, across ? u - 1e-4 : w, across ? w : u - 1e-4).n; });
  line.forEach((c, k) => { if (k > 0 && k < line.length - 1) for (let d = 0; d < 3; d++) c[d]! += ways[k]![d]! * lift; }); // (its ends are on the rim, which stays)
  return true;
}

// ---------- the brushes ----------

/** Where each control point sits on the surface. */
function homes(s: Net): V3[][] { return s.P.map((row, j) => row.map((_, i) => surfaceAt(s, home(s.U, i), home(s.V, j)).p)); }
const inside = (s: Net, j: number, i: number): boolean => i > 0 && j > 0 && j < s.P.length - 1 && i < s.P[0]!.length - 1;

export type CageBrush = "add" | "sub" | "smooth" | "flat" | "inflate" | "deflate";
/** One touch of a brush at places on the surface (two when mirrored), each with the surface's outward way there. */
export function brushNet(s: Net, brush: CageBrush, places: readonly { at: V3; n: V3 }[], radius: number, strength: number): void {
  const H = homes(s), was = copyNet(s).P;
  // (Inflate pushes each point its own way out, not the brush's)
  const own = brush === "inflate" || brush === "deflate" ? s.P.map((row, j) => row.map((_, i) => surfaceAt(s, home(s.U, i), home(s.V, j)).n)) : null;
  s.P.forEach((row, j) => row.forEach((c, i) => {
    if (!inside(s, j, i)) return; // (the rim stays on the face's edges)
    const around: [number, number][] = [[j - 1, i], [j + 1, i], [j, i - 1], [j, i + 1]];
    // (a brush smaller than the net still moves the points nearest it)
    const reach = Math.max(radius, 0.8 * Math.max(...around.map(([b, a]) => dist(H[b]![a]!, H[j]![i]!))));
    let w = 0, place = places[0]!;
    for (const p of places) { const t = dist(H[j]![i]!, p.at) / reach, k = t >= 1 ? 0 : (1 - t * t) ** 2; if (k > w) { w = k; place = p; } }
    if (!w) return;
    if (brush === "smooth") {
      const mean = mul(around.reduce((m, [b, a]) => add(m, was[b]![a]!), [0, 0, 0] as V3), 1 / 4);
      for (let d = 0; d < 3; d++) c[d]! += (mean[d]! - c[d]!) * w * strength * 0.5;
    } else if (brush === "flat") {
      const off = dot(sub(c, place.at), place.n);
      for (let d = 0; d < 3; d++) c[d]! -= place.n[d]! * off * w * strength * 0.6;
    } else if (own) {
      const by = w * radius * 0.14 * strength * (brush === "inflate" ? 1 : -1);
      for (let d = 0; d < 3; d++) c[d]! += own[j]![i]![d]! * by;
    } else {
      const by = w * radius * 0.14 * strength * (brush === "add" ? 1 : -1);
      for (let d = 0; d < 3; d++) c[d]! += place.n[d]! * by;
    }
  }));
}

/** Dragging under tension: the points held follow, the rim stays, and the rest settles with the least bending. */
export interface Hold { net: Net; held: Map<number, number> }
export function holdNet(s: Net, places: readonly V3[], radius: number): Hold {
  const H = homes(s), nu = s.P[0]!.length, held = new Map<number, number>();
  places.forEach((centre, which) => {
    let nearest = -1, least = Infinity;
    H.forEach((row, j) => row.forEach((h, i) => {
      if (!inside(s, j, i)) return;
      const far = dist(h, centre);
      if (far < radius * 0.6) held.set(j * nu + i, which);
      if (far < least) { least = far; nearest = j * nu + i; }
    }));
    if (nearest >= 0) held.set(nearest, which);
  });
  return { net: copyNet(s), held };
}
/** `moves`: how far each held place is drawn. */
export function dragNet(s: Net, hold: Hold, moves: readonly V3[]): void {
  const P0 = hold.net.P, nv = P0.length, nu = P0[0]!.length, N = nu * nv;
  const rows: [number, number][][] = [];
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const n = j * nu + i;
    if (i > 0 && i < nu - 1) rows.push([[n - 1, 1], [n, -2], [n + 1, 1]]);
    if (j > 0 && j < nv - 1) rows.push([[n - nu, 1], [n, -2], [n + nu, 1]]);
  }
  const fixed = Array.from({ length: N }, (_, n) => hold.held.has(n) || n % nu === 0 || n % nu === nu - 1 || n < nu || n >= N - nu);
  const apply = (x: Float64Array): Float64Array => { // (bending, then back: the matrix of the least squares; with a little pull back to where it was)
    const out = x.map((v) => 0.02 * v);
    for (const r of rows) { let t = 0; for (const [n, k] of r) t += k * x[n]!; for (const [n, k] of r) out[n]! += k * t; }
    return out;
  };
  const value = [0, 1, 2].map((d) => {
    const x = new Float64Array(N);
    for (const [n, which] of hold.held) x[n] = moves[which]![d]!;
    const r = apply(x).map((v, n) => (fixed[n] ? 0 : -v)), dir = r.slice();
    let rr = r.reduce((t, v) => t + v * v, 0);
    for (let it = 0; it < 120 && rr > 1e-8; it++) {
      const q = apply(dir).map((v, n) => (fixed[n] ? 0 : v));
      const a = rr / dir.reduce((t, v, n) => t + v * q[n]!, 0);
      let next = 0;
      for (let n = 0; n < N; n++) { x[n]! += a * dir[n]!; r[n]! -= a * q[n]!; next += r[n]! * r[n]!; }
      for (let n = 0; n < N; n++) dir[n] = r[n]! + (next / rr) * dir[n]!;
      rr = next;
    }
    return x;
  });
  s.P = P0.map((row, j) => row.map((c, i) => [c[0] + value[0]![j * nu + i]!, c[1] + value[1]![j * nu + i]!, c[2] + value[2]![j * nu + i]!] as V3));
}

// ---------- the face it starts from ----------

/** The four corners of a flat face, from its triangles: anticlockwise seen from outside, the first side the one most along x. Null when the face has a hole or is not four-cornered. */
export function cornersOf(vertices: ArrayLike<number>, triangles: readonly number[]): V3[] | null {
  const point = (i: number): V3 => [vertices[3 * i]!, vertices[3 * i + 1]!, vertices[3 * i + 2]!];
  const key = (p: V3): string => p.map((v) => Math.round(v * 1000)).join();
  const sides = new Map<string, { from: V3; to: V3 }>();
  for (let t = 0; t + 2 < triangles.length; t += 3) for (let e = 0; e < 3; e++) {
    const from = point(triangles[t + e]!), to = point(triangles[t + ((e + 1) % 3)]!), a = key(from), b = key(to);
    if (a === b) continue;
    if (sides.has(`${b}|${a}`)) sides.delete(`${b}|${a}`);
    else sides.set(`${a}|${b}`, { from, to });
  }
  const next = new Map([...sides.values()].map((s) => [key(s.from), s]));
  if (!sides.size || next.size !== sides.size) return null;
  const loop: V3[] = [];
  let s = [...sides.values()][0]!;
  const first = key(s.from);
  do { loop.push(s.from); const on = next.get(key(s.to)); if (!on) return null; s = on; } while (key(s.from) !== first && loop.length <= sides.size);
  if (loop.length !== sides.size) return null;
  const corners = loop.filter((p, i) => Math.hypot(...cross(unit(sub(p, loop[(i + loop.length - 1) % loop.length]!)), unit(sub(loop[(i + 1) % loop.length]!, p)))) > 0.02);
  if (corners.length !== 4) return null;
  // (an arrow-shaped one, with a corner pointing inwards, takes no net)
  const turns = [0, 1, 2, 3].map((k) => cross(sub(corners[(k + 1) % 4]!, corners[k]!), sub(corners[(k + 2) % 4]!, corners[(k + 1) % 4]!)));
  if (turns.some((t) => dot(t, turns[0]!) <= 0)) return null;
  let best = 0, score = -Infinity;
  for (let k = 0; k < 4; k++) { const w = unit(sub(corners[(k + 1) % 4]!, corners[k]!)), v = w[0] + 0.01 * w[1] + 0.0001 * w[2]; if (v > score) { score = v; best = k; } }
  return [0, 1, 2, 3].map((k) => corners[(best + k) % 4]!);
}
