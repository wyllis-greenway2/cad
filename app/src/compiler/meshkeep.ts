// The original of a mesh that was reduced on import (`dec_import_mesh`, `in_3488`): kept packed in the import step beside the simplified copy the app builds from, and written by a mesh export in place of
// the copy wherever the body is still that copy, moved, turned, mirrored or evenly scaled. Which it is, is read from the geometry and not from the history: a body a step has changed has a corner the copy
// does not have, or another volume or area. Pure data in, data out.
import { packBytes, unpackBytes } from "./kernel/occt/pack.mjs";
import type { Mesh } from "./meshfile.ts";

// ---------- packing ----------
/** The bytes of 32 bit words by their place in the word (all first bytes, then all second ones...): neighbours are then alike and deflate well. */
const shuffled = (b: Uint8Array): Uint8Array => { const n = b.length / 4, out = new Uint8Array(b.length); for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) out[k * n + i] = b[4 * i + k]!; return out; };
const unshuffled = (b: Uint8Array): Uint8Array => { const n = b.length / 4, out = new Uint8Array(b.length); for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) out[4 * i + k] = b[k * n + i]!; return out; };

/** The shells as one string: deflated and in base64. Each shell is its counts, its points (32 bit floats) and its triangles (each number as the step from the one before it). */
export function packShells(shells: readonly Mesh[]): string {
  const size = 4 + shells.reduce((a, m) => a + 8 + 4 * (m.vertices.length + m.triangles.length), 0);
  const words = new Uint32Array(size / 4), floats = new Float32Array(words.buffer);
  words[0] = shells.length;
  let at = 1;
  for (const m of shells) {
    words[at++] = m.vertices.length / 3; words[at++] = m.triangles.length / 3;
    floats.set(m.vertices, at); at += m.vertices.length;
    let last = 0;
    for (const t of m.triangles) { const d = t - last; last = t; words[at++] = d >= 0 ? 2 * d : -2 * d - 1; }
  }
  return packBytes(shuffled(new Uint8Array(words.buffer)));
}
/** The shells `packShells` kept, or null when the text is damaged. */
export function unpackShells(text: string): Mesh[] | null {
  try {
    const words = new Uint32Array(unshuffled(unpackBytes(text)).buffer), floats = new Float32Array(words.buffer);
    const shells: Mesh[] = [];
    let at = 1;
    for (let s = 0; s < words[0]!; s++) {
      const nv = words[at++]!, nt = words[at++]!;
      if (at + 3 * (nv + nt) > words.length) return null;
      const vertices = floats.slice(at, at + 3 * nv); at += 3 * nv;
      const triangles = new Uint32Array(3 * nt);
      for (let i = 0, last = 0; i < triangles.length; i++) { const z = words[at++]!; last += z % 2 ? -(z + 1) / 2 : z / 2; triangles[i] = last; }
      shells.push({ vertices, triangles });
    }
    return shells;
  } catch { return null; }
}

// ---------- is this body still that copy ----------
type V = [number, number, number];
const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: V, b: V): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a: V): number => Math.hypot(a[0], a[1], a[2]);
const point = (v: ArrayLike<number>, i: number): V => [v[3 * i]!, v[3 * i + 1]!, v[3 * i + 2]!];
type Body = { vertices: ArrayLike<number>; triangles: ArrayLike<number> };

/** Volume, area and the middle of the volume: the same however the faces are cut into triangles. */
function measures(m: Body): { volume: number; area: number; middle: V } {
  let volume = 0, area = 0;
  const mid: V = [0, 0, 0], o = point(m.vertices, 0); // (about a point of the mesh: far from the origin the sums lose their last figures)
  for (let t = 0; t + 2 < m.triangles.length; t += 3) {
    const a = sub(point(m.vertices, m.triangles[t]!), o), b = sub(point(m.vertices, m.triangles[t + 1]!), o), c = sub(point(m.vertices, m.triangles[t + 2]!), o);
    const v = dot(a, cross(b, c)) / 6;
    volume += v;
    area += len(cross(sub(b, a), sub(c, a))) / 2;
    for (let k = 0; k < 3; k++) mid[k] = mid[k]! + (v * (a[k]! + b[k]! + c[k]!)) / 4;
  }
  return { volume, area, middle: [o[0] + mid[0] / volume, o[1] + mid[1] / volume, o[2] + mid[2] / volume] };
}

/** The points near a point, by a grid of cells `cell` wide. */
function grid(vertices: ArrayLike<number>, cell: number): (p: V) => boolean {
  const cells = new Map<string, V[]>();
  const key = (x: number, y: number, z: number) => `${x},${y},${z}`;
  for (let i = 0; i < vertices.length / 3; i++) {
    const p = point(vertices, i), k = key(Math.floor(p[0] / cell), Math.floor(p[1] / cell), Math.floor(p[2] / cell));
    (cells.get(k) ?? cells.set(k, []).get(k)!).push(p);
  }
  return (p) => {
    const [x, y, z] = [Math.floor(p[0] / cell), Math.floor(p[1] / cell), Math.floor(p[2] / cell)];
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) if (cells.get(key(x + i, y + j, z + k))?.some((q) => len(sub(p, q)) <= cell)) return true;
    return false;
  };
}

/** How a point of the copy goes to where the body is: `to + scale · R (p − from)`; R is by rows and may mirror. */
export interface Placing { from: V; to: V; scale: number; R: [V, V, V]; mirrored: boolean }
export const placed = (t: Placing, p: V): V => { const d = sub(p, t.from); return [t.to[0] + t.scale * dot(t.R[0], d), t.to[1] + t.scale * dot(t.R[1], d), t.to[2] + t.scale * dot(t.R[2], d)]; };
const unplaced = (t: Placing, q: V): V => { const d = sub(q, t.to); return [0, 1, 2].map((k) => t.from[k]! + (t.R[0][k]! * d[0] + t.R[1][k]! * d[1] + t.R[2][k]! * d[2]) / t.scale) as V; };
const frame = (a: V, b: V): [V, V, V] => { const e1 = a.map((x) => x / len(a)) as V, n = cross(a, b), e3 = n.map((x) => x / len(n)) as V; return [e1, cross(e3, e1), e3]; };

/** Every way found (at most 48) the copy lies on the body: none when the body is not the copy any more. */
export function placings(copy: Mesh, body: Body): Placing[] {
  if (!body.triangles.length || !copy.triangles.length) return [];
  const a = measures(copy), b = measures(body);
  if (!(a.volume > 0) || !(b.volume > 0)) return [];
  const scale = Math.cbrt(b.volume / a.volume);
  if (Math.abs(b.area / (a.area * scale * scale) - 1) > 1e-4) return [];
  const corners = [...new Set(Array.from(body.triangles))].map((i) => point(body.vertices, i));
  const arm = corners.map((p) => sub(p, b.middle));
  const b1 = arm.reduce((x, y) => (len(y) > len(x) ? y : x));
  const b2 = arm.reduce((x, y) => (len(cross(b1, y)) > len(cross(b1, x)) ? y : x));
  const tol = 1e-3 + 1e-6 * len(b1), near = grid(copy.vertices, tol / Math.min(1, scale));
  const rs = Array.from({ length: copy.vertices.length / 3 }, (_, i) => sub(point(copy.vertices, i), a.middle));
  const like = (x: number, y: number) => Math.abs(x * scale - y) <= 2 * tol;
  const firsts = rs.filter((r) => like(len(r), len(b1)));
  const seconds = rs.filter((r) => like(len(r), len(b2)));
  const fb = frame(b1, b2), out: Placing[] = [];
  const same: Placing = { from: a.middle, to: b.middle, scale, R: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], mirrored: false }; // (as it came, or only moved and evenly scaled: tried first, so a ball, where the search runs out of tries, is still found, `in_4151`)
  if (corners.every((q) => near(unplaced(same, q)))) out.push(same);
  let tried = 0;
  for (const r1 of firsts) for (const r2 of seconds) {
    if (!like(len(sub(r1, r2)), len(sub(b1, b2)))) continue;
    if (++tried > 4000 || out.length >= 48) return out;
    const fr = frame(r1, r2);
    for (const side of [1, -1]) {
      const R = [0, 1, 2].map((i) => [0, 1, 2].map((j) => fb[0][i]! * fr[0][j]! + fb[1][i]! * fr[1][j]! + side * fb[2][i]! * fr[2][j]!) as V) as [V, V, V];
      const t: Placing = { from: a.middle, to: b.middle, scale, R, mirrored: side < 0 };
      if (!corners.every((q) => near(unplaced(t, q)))) continue;
      if (out.some((o) => o.mirrored === t.mirrored && R.every((row, i) => len(sub(row, o.R[i]!)) < 1e-3))) continue;
      out.push(t);
    }
  }
  return out;
}

/** The distance from a point to a triangle. */
function toTriangle(p: V, a: V, b: V, c: V): number {
  const n = cross(sub(b, a), sub(c, a)), nn = dot(n, n);
  if (nn > 0 && [[a, b], [b, c], [c, a]].every(([u, v]) => dot(cross(sub(v!, u!), sub(p, u!)), n) >= 0)) return Math.abs(dot(sub(p, a), n)) / Math.sqrt(nn);
  return Math.min(...[[a, b], [b, c], [c, a]].map(([u, v]) => { const e = sub(v!, u!), w = sub(p, u!), s = Math.max(0, Math.min(1, dot(w, e) / (dot(e, e) || 1))); return len(sub(w, [e[0] * s, e[1] * s, e[2] * s])); }));
}
/** Whether a point lies on the mesh (within 0.01): its corners first, then the triangles of the cell the point is in, filed once for each mesh, so a mesh of 300,000 triangles is not looked through for every point. */
const filed = new WeakMap<Mesh, (q: V) => boolean>();
function onMesh(m: Mesh): (q: V) => boolean {
  const made = filed.get(m);
  if (made) return made;
  const near = 0.01, corner = grid(m.vertices, near);
  let span = 0;
  for (let k = 0; k < 3; k++) { let lo = Infinity, hi = -Infinity; for (let i = k; i < m.vertices.length; i += 3) { if (m.vertices[i]! < lo) lo = m.vertices[i]!; if (m.vertices[i]! > hi) hi = m.vertices[i]!; } span = Math.max(span, hi - lo); }
  const cell = Math.max(span / 40, 4 * near), cells = new Map<string, number[]>();
  for (let t = 0; t + 2 < m.triangles.length; t += 3) {
    const a = point(m.vertices, m.triangles[t]!), b = point(m.vertices, m.triangles[t + 1]!), c = point(m.vertices, m.triangles[t + 2]!);
    const lo = [0, 1, 2].map((k) => Math.floor((Math.min(a[k]!, b[k]!, c[k]!) - near) / cell)), hi = [0, 1, 2].map((k) => Math.floor((Math.max(a[k]!, b[k]!, c[k]!) + near) / cell));
    for (let x = lo[0]!; x <= hi[0]!; x++) for (let y = lo[1]!; y <= hi[1]!; y++) for (let z = lo[2]!; z <= hi[2]!; z++) { const key = `${x},${y},${z}`; (cells.get(key) ?? cells.set(key, []).get(key)!).push(t); }
  }
  const on = (q: V): boolean => corner(q) || (cells.get(q.map((x) => Math.floor(x / cell)).join(","))?.some((t) => toTriangle(q, point(m.vertices, m.triangles[t]!), point(m.vertices, m.triangles[t + 1]!), point(m.vertices, m.triangles[t + 2]!)) <= near) ?? false);
  filed.set(m, on);
  return on;
}
/** Whether two placings put the original in the same place (a symmetrical copy lies on the body several ways, which matters only where the original is not as symmetrical): a sample of its points, put one way and taken back the other, lies on it. */
export function samePlace(original: Mesh, one: Placing, two: Placing): boolean {
  const n = original.vertices.length / 3, step = Math.max(1, Math.floor(n / 200)), on = onMesh(original);
  for (let i = 0; i < n; i += step) if (!on(unplaced(two, placed(one, point(original.vertices, i))))) return false;
  return true;
}

/** The original put where the body is (mirrored: its triangles turned round, to face out still). */
export function placedMesh(original: Mesh, t: Placing): Mesh {
  const vertices = new Float32Array(original.vertices.length);
  for (let i = 0; i < vertices.length / 3; i++) vertices.set(placed(t, point(original.vertices, i)), 3 * i);
  const triangles = Uint32Array.from(original.triangles);
  if (t.mirrored) for (let i = 0; i + 2 < triangles.length; i += 3) { const s = triangles[i + 1]!; triangles[i + 1] = triangles[i + 2]!; triangles[i + 2] = s; }
  return { vertices, triangles };
}
