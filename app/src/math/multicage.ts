// A smooth cage over several faces (`dec_smooth_cage`): one net on each, and where two faces share an edge their nets share its points. A shared edge is sharp (as the faces were) or soft: a soft one is kept
// where the two nets' next points put it, so that the surface runs across it with one tangent. The rim of the whole stays on the faces' own edges. Pure numbers.

import { dataOf, flatNet, netLines, netMesh, netOfFace, roundData, roundNet, surfaceAt, type CageData, type Net, type RoundData, type RoundPatch, type V3 } from "./cage.ts";

/** Control points along each side of each face. */
const SIZE = 7, LAST = SIZE - 1;

/** What a face was: the four corners of a flat one (anticlockwise seen from outside), or a piece of a round one. */
export type Face = { c: V3[] } | { round: RoundPatch };
/** A face's net: what it was, its knots and weights, and which shared point stands at each place, `at[j][i]`. */
interface Patch { face: Face; U: number[]; V: number[]; W?: number[][]; at: number[][] }
/** A shared edge: its points, the row next to it on each of the two faces (in the same order), and how each place of the edge divides the way between those rows. */
interface Seam { line: number[]; a: number[]; b: number[]; share: number[] }
export interface Multi { patches: Patch[]; seams: Seam[]; pts: V3[]; soft: boolean[]; flat: V3[]; rim: boolean[]; near: number[][]; /** how far a corner stands from the middle of what is next to it, on faces that were tangent there */ off: Map<number, V3> }
export interface MultiData { faces: (CageData | RoundData)[]; soft: boolean[] }

const baseNet = (f: Face): Net => ("round" in f ? roundNet(f.round) : flatNet(f.c, SIZE));
/** Whether the edge point stands on the straight line between the points beside it, between them: the surface runs across it with one tangent. */
function inLine(a: V3, s: V3, b: V3): boolean {
  const u = [0, 1, 2].map((k) => s[k]! - a[k]!), v = [0, 1, 2].map((k) => b[k]! - s[k]!), lu = Math.hypot(...u), lv = Math.hypot(...v);
  if (lu < 1e-9 || lv < 1e-9) return false;
  const dot = (u[0]! * v[0]! + u[1]! * v[1]! + u[2]! * v[2]!) / (lu * lv);
  return dot > 0.99995;
}

const dist = (a: V3, b: V3): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const mix = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const mean = (all: readonly V3[]): V3 => [0, 1, 2].map((k) => all.reduce((s, p) => s + p[k]!, 0) / all.length) as V3;

/** The four sides of a grid, each with the row next to it inwards. */
function sides<T>(g: readonly (readonly T[])[]): { line: T[]; next: T[] }[] {
  const column = (i: number): T[] => g.map((row) => row[i]!);
  return [{ line: [...g[0]!], next: [...g[1]!] }, { line: column(LAST), next: column(LAST - 1) }, { line: [...g[LAST]!], next: [...g[LAST - 1]!] }, { line: column(0), next: column(1) }];
}

/** The nets of several faces joined: points in one place are one point. `faces`: each face as it was; `nets`: the net on each now; `soft`: which edges are, else the ones the faces run across smoothly. */
function joined(faces: readonly Face[], nets: readonly Net[], soft: readonly boolean[] | null): Multi {
  const pts: V3[] = [], flat: V3[] = [];
  const found = (p: V3): number => flat.findIndex((q) => dist(p, q) < 1e-3);
  const patches: Patch[] = faces.map((face, f) => {
    const net = nets[f]!, was = baseNet(face).P;
    const at = net.P.map((row, j) => row.map((p, i) => {
      const onRim = i === 0 || j === 0 || i === LAST || j === LAST;
      const had = onRim ? found(was[j]![i]!) : -1;
      if (had >= 0) return had;
      pts.push([...p] as V3); flat.push(was[j]![i]!);
      return pts.length - 1;
    }));
    return { face, U: [...net.U], V: [...net.V], ...(net.W ? { W: net.W } : {}), at };
  });
  const seams: Seam[] = [], smooth: boolean[] = [], open = new Map<string, { line: number[]; next: number[] }>();
  for (const p of patches) for (const s of sides(p.at)) {
    const key = [s.line[0], s.line[SIZE >> 1], s.line[LAST]].sort((x, y) => x! - y!).join();
    const other = open.get(key);
    if (!other) { open.set(key, s); continue; }
    open.delete(key);
    const turned = other.line[0] !== s.line[0], b = turned ? [...s.next].reverse() : s.next, mid = SIZE >> 1;
    const wa = dist(flat[other.line[mid]!]!, flat[other.next[mid]!]!), wb = dist(flat[other.line[mid]!]!, flat[b[mid]!]!);
    const even = wa / (wa + wb || 1);
    const tangent = other.line.map((n, i) => inLine(pts[other.next[i]!]!, pts[n]!, pts[b[i]!]!));
    const share = other.line.map((n, i) => { const da = dist(pts[n]!, pts[other.next[i]!]!), db = dist(pts[n]!, pts[b[i]!]!); return tangent[i] ? da / (da + db) : even; });
    smooth.push(tangent.slice(1, LAST).every(Boolean));
    seams.push({ line: other.line, a: other.next, b, share });
  }
  // (what is on a side that no other face shares is the rim of the whole, and stays)
  const rim = pts.map(() => false);
  for (const s of open.values()) for (const n of s.line) rim[n] = true;
  const near = pts.map(() => new Set<number>());
  for (const p of patches) p.at.forEach((row, j) => row.forEach((n, i) => {
    if (i < LAST) { near[n]!.add(row[i + 1]!); near[row[i + 1]!]!.add(n); }
    if (j < LAST) { near[n]!.add(p.at[j + 1]![i]!); near[p.at[j + 1]![i]!]!.add(n); }
  }));
  const m: Multi = { patches, seams, pts, flat, rim, near: near.map((s) => [...s]), soft: seams.map((_, i) => (soft ? !!soft[i] : smooth[i]!)), off: new Map() };
  for (const [n, met] of corners(m)) if (!m.rim[n] && met.every((e) => smooth[e.seam])) { const to = mean(met.map((e) => pts[e.next]!)); m.off.set(n, [0, 1, 2].map((k) => pts[n]![k]! - to[k]!) as V3); }
  return m;
}

/** The corners at the ends of shared edges, each with the edges that meet there and the next point along each. */
function corners(m: Multi): Map<number, { seam: number; next: number }[]> {
  const ends = new Map<number, { seam: number; next: number }[]>();
  m.seams.forEach((s, seam) => {
    for (const [end, next] of [[s.line[0]!, s.line[1]!], [s.line[LAST]!, s.line[LAST - 1]!]]) ends.set(end!, [...(ends.get(end!) ?? []), { seam, next: next! }]);
  });
  return ends;
}

export const flatMulti = (faces: readonly Face[]): Multi => joined(faces, faces.map(baseNet), null);
export const multiOf = (d: MultiData): Multi => joined(d.faces.map((f) => ("round" in f ? { round: f.round } : { c: f.c })), d.faces.map(netOfFace), d.soft);
export const netAt = (m: Multi, f: number): Net => { const p = m.patches[f]!; return { U: p.U, V: p.V, ...(p.W ? { W: p.W } : {}), P: p.at.map((row) => row.map((n) => m.pts[n]!)) }; };
export const multiData = (m: Multi): MultiData => ({ faces: m.patches.map((p, f) => ("round" in p.face ? roundData(netAt(m, f), p.face.round) : dataOf(netAt(m, f), p.face.c))), soft: [...m.soft] });

/** The points that a soft edge places are put where its neighbours say: along each soft edge, and then a corner where only soft edges meet. */
export function settle(m: Multi): void {
  m.seams.forEach((s, k) => {
    if (m.soft[k]) for (let i = 1; i < LAST; i++) if (!m.rim[s.line[i]!]) m.pts[s.line[i]!] = mix(m.pts[s.a[i]!]!, m.pts[s.b[i]!]!, s.share[i]!);
  });
  for (const [n, met] of corners(m)) if (!m.rim[n] && met.every((e) => m.soft[e.seam])) {
    const to = mean(met.map((e) => m.pts[e.next]!)), off = m.off.get(n);
    m.pts[n] = off ? [to[0] + off[0], to[1] + off[1], to[2] + off[2]] : to;
  }
}

export function multiMesh(m: Multi, fine = 40): { vertices: Float32Array; normals: Float32Array; triangles: Uint32Array; uv: Float32Array } {
  const all = m.patches.map((_, f) => netMesh(netAt(m, f), fine));
  const join = (get: (x: (typeof all)[number]) => Float32Array): Float32Array => { const out = new Float32Array(all.reduce((s, x) => s + get(x).length, 0)); let at = 0; for (const x of all) { out.set(get(x), at); at += get(x).length; } return out; };
  const triangles: number[] = [];
  let from = 0;
  for (const x of all) { for (const i of x.triangles) triangles.push(i + from); from += x.vertices.length / 3; }
  return { vertices: join((x) => x.vertices), normals: join((x) => x.normals), triangles: Uint32Array.from(triangles), uv: join((x) => x.uv) };
}

export function multiLines(m: Multi): Float32Array {
  const each = m.patches.map((_, f) => netLines(netAt(m, f))), out = new Float32Array(each.reduce((s, x) => s + x.length, 0));
  let at = 0;
  for (const x of each) { out.set(x, at); at += x.length; }
  return out;
}

/** Where each point sits on the surface. */
function homes(m: Multi): V3[] {
  const out: V3[] = [...m.pts], home = (K: readonly number[], i: number): number => (K[i + 1]! + K[i + 2]! + K[i + 3]!) / 3;
  m.patches.forEach((p, f) => { const net = netAt(m, f); p.at.forEach((row, j) => row.forEach((n, i) => { out[n] = surfaceAt(net, home(p.U, i), home(p.V, j)).p; })); });
  return out;
}

/** The way out of the surface at each point. */
function ways(m: Multi): V3[] {
  const sum: V3[] = m.pts.map(() => [0, 0, 0]), home = (K: readonly number[], i: number): number => (K[i + 1]! + K[i + 2]! + K[i + 3]!) / 3;
  m.patches.forEach((p, f) => { const net = netAt(m, f); p.at.forEach((row, j) => row.forEach((n, i) => { const way = surfaceAt(net, home(p.U, i), home(p.V, j)).n; for (let d = 0; d < 3; d++) sum[n]![d]! += way[d]!; })); });
  return sum.map((v) => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l] as V3; });
}

export type MultiBrush = "add" | "sub" | "smooth" | "flat" | "inflate" | "deflate";
export function brushMulti(m: Multi, brush: MultiBrush, places: readonly { at: V3; n: V3 }[], radius: number, strength: number): void {
  const H = homes(m), was = m.pts.map((p) => [...p] as V3);
  // (Smooth on a shared edge makes it soft)
  if (brush === "smooth") m.seams.forEach((s, k) => { if (s.line.slice(1, LAST).some((n) => places.some((p) => dist(H[n]!, p.at) < radius * 0.5))) m.soft[k] = true; });
  // (Inflate pushes each point its own way out, not the brush's; a shared point the way between its faces)
  const own = brush === "inflate" || brush === "deflate" ? ways(m) : null;
  m.pts.forEach((c, n) => {
    if (m.rim[n]) return;
    const reach = Math.max(radius, 0.8 * Math.max(...m.near[n]!.map((o) => dist(H[o]!, H[n]!))));
    let w = 0, place = places[0]!;
    for (const p of places) { const t = dist(H[n]!, p.at) / reach, k = t >= 1 ? 0 : (1 - t * t) ** 2; if (k > w) { w = k; place = p; } }
    if (!w) return;
    if (brush === "smooth") {
      const to = mean(m.near[n]!.map((o) => was[o]!));
      for (let d = 0; d < 3; d++) c[d]! += (to[d]! - c[d]!) * w * strength * 0.5;
    } else if (brush === "flat") {
      const off = [0, 1, 2].reduce((s, d) => s + (c[d]! - place.at[d]!) * place.n[d]!, 0);
      for (let d = 0; d < 3; d++) c[d]! -= place.n[d]! * off * w * strength * 0.6;
    } else if (own) {
      const by = w * radius * 0.14 * strength * (brush === "inflate" ? 1 : -1);
      for (let d = 0; d < 3; d++) c[d]! += own[n]![d]! * by;
    } else {
      const by = w * radius * 0.14 * strength * (brush === "add" ? 1 : -1);
      for (let d = 0; d < 3; d++) c[d]! += place.n[d]! * by;
    }
  });
  settle(m);
}

export interface MultiHold { pts: V3[]; held: Map<number, number> }
export function holdMulti(m: Multi, places: readonly V3[], radius: number): MultiHold {
  const H = homes(m), held = new Map<number, number>();
  places.forEach((centre, which) => {
    let nearest = -1, least = Infinity;
    H.forEach((h, n) => {
      if (m.rim[n]) return;
      const far = dist(h, centre);
      if (far < radius * 0.6) held.set(n, which);
      if (far < least) { least = far; nearest = n; }
    });
    if (nearest >= 0 && least < radius * 2) held.set(nearest, which);
  });
  return { pts: m.pts.map((p) => [...p] as V3), held };
}
/** The points held follow, the rim stays, and the rest settles with the least bending (the bending taken along each face's own lines). */
export function dragMulti(m: Multi, hold: MultiHold, moves: readonly V3[]): void {
  const N = hold.pts.length, rows: [number, number][][] = [];
  for (const p of m.patches) for (let j = 0; j <= LAST; j++) for (let i = 1; i < LAST; i++) {
    rows.push([[p.at[j]![i - 1]!, 1], [p.at[j]![i]!, -2], [p.at[j]![i + 1]!, 1]]);
    rows.push([[p.at[i - 1]![j]!, 1], [p.at[i]![j]!, -2], [p.at[i + 1]![j]!, 1]]);
  }
  const fixed = hold.pts.map((_, n) => m.rim[n]! || hold.held.has(n));
  const apply = (x: Float64Array): Float64Array => {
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
  m.pts = hold.pts.map((c, n) => [c[0] + value[0]![n]!, c[1] + value[1]![n]!, c[2] + value[2]![n]!] as V3);
  settle(m);
}

/** A Crease stroke along shared edges: each it runs along is sharp again, its line back where the edge was. False when it ran along none that was soft or moved. */
export function creaseMulti(m: Multi, stroke: readonly V3[]): boolean {
  const H = homes(m);
  let made = false;
  m.seams.forEach((s, k) => {
    const on = s.line.map((n) => H[n]!), width = dist(m.flat[s.line[3]!]!, m.flat[s.a[3]!]!) * 1.2;
    const along = stroke.filter((p) => on.some((q) => dist(p, q) < width));
    if (along.length < 2 || along.length < stroke.length * 0.5) return;
    const run = Math.max(...along.map((p) => dist(p, along[0]!)));
    if (run < width || (!m.soft[k] && s.line.every((n) => dist(m.pts[n]!, m.flat[n]!) < 1e-6))) return;
    m.soft[k] = false; made = true;
    for (const n of s.line) m.pts[n] = [...m.flat[n]!] as V3;
  });
  if (made) settle(m);
  return made;
}
