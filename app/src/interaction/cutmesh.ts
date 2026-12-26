// The Part cutter on a surface with no flat plane (`dec_part_cutter`): a round face, an imported mesh, a sculpted part. Worked from
// the mesh that is shown: the point under the pointer, and the straightest way over the surface from one point to another.
import type { Vec3 } from "../math/vec.ts";
import { add, sub, scale, dot, cross, normalize, dist } from "../math/vec.ts";

export interface Mesh { vertices: ArrayLike<number>; normals: ArrayLike<number>; triangles: ArrayLike<number> }
export interface Spot { at: Vec3; n: Vec3 }

const corner = (a: ArrayLike<number>, i: number): Vec3 => [a[3 * i]!, a[3 * i + 1]!, a[3 * i + 2]!];

/** The point of the surface under a ray, nearest first, with the way out there. */
export function surfaceHit(m: Mesh, o: Vec3, d: Vec3): Spot | null {
  let best = Infinity, found: Spot | null = null;
  for (let t = 0; t + 2 < m.triangles.length; t += 3) {
    const i = m.triangles[t]!, j = m.triangles[t + 1]!, k = m.triangles[t + 2]!, a = corner(m.vertices, i);
    const e1 = sub(corner(m.vertices, j), a), e2 = sub(corner(m.vertices, k), a), p = cross(d, e2), det = dot(e1, p);
    if (Math.abs(det) < 1e-12) continue;
    const s = sub(o, a), u = dot(s, p) / det, q = cross(s, e1), v = dot(d, q) / det, far = dot(e2, q) / det;
    if (u < -1e-7 || v < -1e-7 || u + v > 1 + 1e-7 || far <= 0 || far >= best) continue;
    best = far;
    const n = add(add(scale(corner(m.normals, i), 1 - u - v), scale(corner(m.normals, j), u)), scale(corner(m.normals, k), v));
    found = { at: add(o, scale(d, far)), n: normalize(n) };
  }
  return found;
}

/** The way out of the surface at a point on it (of several faces that meet there, between them); null off the surface. */
export function normalAt(m: Mesh, p: Vec3): Vec3 | null {
  let sum: Vec3 = [0, 0, 0], any = false;
  for (let t = 0; t + 2 < m.triangles.length; t += 3) {
    const a = corner(m.vertices, m.triangles[t]!), e1 = sub(corner(m.vertices, m.triangles[t + 1]!), a), e2 = sub(corner(m.vertices, m.triangles[t + 2]!), a);
    const raw = cross(e1, e2), size = Math.hypot(...raw);
    if (size < 1e-12) continue;
    const n = scale(raw, 1 / size), w = sub(p, a);
    if (Math.abs(dot(w, n)) > 0.02) continue;
    const u = dot(cross(w, e2), n) / size, v = dot(cross(e1, w), n) / size;
    if (u < -1e-3 || v < -1e-3 || u + v > 1 + 1e-3) continue;
    sum = add(sum, n);
    any = true;
  }
  return any && Math.hypot(...sum) > 1e-6 ? normalize(sum) : null;
}

/**
 * The way over the surface between two points on it: along where the surface is cut by the plane that holds both and the way out between them, the shorter way round. Null where that does not join them.
 */
export function surfacePath(m: Mesh, from: Spot, to: Spot): Vec3[] | null {
  const along = sub(to.at, from.at);
  if (Math.hypot(...along) < 1e-6) return null;
  let out = add(from.n, to.n);
  if (Math.hypot(...cross(along, out)) < 1e-6) out = Math.abs(from.n[2]) < 0.9 ? cross(along, [0, 0, 1]) : cross(along, [1, 0, 0]); // (the two sides face opposite ways: any plane through both)
  const plane = normalize(cross(along, out));
  const points: Vec3[] = [], ids = new Map<string, number>(), next: [number, number][][] = [];
  const node = (p: Vec3): number => {
    const key = p.map((x) => Math.round(x * 500)).join(",");
    let id = ids.get(key);
    if (id === undefined) { id = points.push(p) - 1; ids.set(key, id); next.push([]); }
    return id;
  };
  const join = (a: number, b: number): void => { if (a === b) return; const d = dist(points[a]!, points[b]!); next[a]!.push([b, d]); next[b]!.push([a, d]); };
  const start = node(from.at), end = node(to.at);
  for (let t = 0; t + 2 < m.triangles.length; t += 3) {
    const tri = [0, 1, 2].map((k) => corner(m.vertices, m.triangles[t + k]!)), side = tri.map((p) => dot(sub(p, from.at), plane));
    const cut: Vec3[] = [];
    for (let k = 0; k < 3; k++) {
      const a = side[k]!, b = side[(k + 1) % 3]!;
      if (Math.abs(a) < 1e-6) cut.push(tri[k]!);
      else if (a * b < 0 && Math.abs(b) >= 1e-6) cut.push(add(tri[k]!, scale(sub(tri[(k + 1) % 3]!, tri[k]!), a / (a - b))));
    }
    if (cut.length < 2) continue;
    for (let i = 0; i < cut.length; i++) for (let j = i + 1; j < cut.length; j++) {
      const p = cut[i]!, q = cut[j]!, g = sub(q, p), len = dot(g, g);
      if (len < 1e-10) continue;
      // the two ends stand on the pieces they are on
      const on = [start, end].map((id) => ({ id, u: dot(sub(points[id]!, p), g) / len })).filter((e) => e.u > -1e-6 && e.u < 1 + 1e-6 && dist(points[e.id]!, add(p, scale(g, e.u))) < 0.02).sort((a, b) => a.u - b.u);
      const run = [node(p), ...on.map((e) => e.id), node(q)];
      for (let k = 0; k + 1 < run.length; k++) join(run[k]!, run[k + 1]!);
    }
  }
  const far = points.map(() => Infinity), back = points.map(() => -1), open = new Set<number>([start]);
  far[start] = 0;
  while (open.size) {
    let at = -1;
    for (const k of open) if (at < 0 || far[k]! < far[at]!) at = k;
    open.delete(at);
    if (at === end) break;
    for (const [k, d] of next[at]!) if (far[at]! + d < far[k]!) { far[k] = far[at]! + d; back[k] = at; open.add(k); }
  }
  if (back[end]! < 0) return null;
  const path: Vec3[] = [];
  for (let k = end; k >= 0; k = back[k]!) path.push(points[k]!);
  return thinned(path.reverse(), 0.1);
}

/** The points of a run that are needed to stay within `off` of it. */
export function thinned(run: readonly Vec3[], off: number): Vec3[] {
  if (run.length < 3) return [...run];
  const a = run[0]!, g = sub(run[run.length - 1]!, a), len = dot(g, g) || 1;
  let far = 0, at = 0;
  for (let k = 1; k < run.length - 1; k++) {
    const u = Math.max(0, Math.min(1, dot(sub(run[k]!, a), g) / len)), d = dist(run[k]!, add(a, scale(g, u)));
    if (d > far) { far = d; at = k; }
  }
  return far <= off ? [a, run[run.length - 1]!] : [...thinned(run.slice(0, at + 1), off).slice(0, -1), ...thinned(run.slice(at), off)];
}
