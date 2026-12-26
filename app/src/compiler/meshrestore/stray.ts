// How far a restored solid strays from the mesh it was made from (`dec_mesh_restore`). The other checks hold a solid to the surfaces the doctor itself recognised, so a flat read as round passes all of them; this one
// holds it to what came in. Pure numbers in, numbers out.
import { add, sub, mul, dot, len, type V } from "./fit.ts";

export interface Triangles { vertices: ArrayLike<number>; triangles: ArrayLike<number> }

/** The point of the triangle nearest `p`, as a distance. */
function toTriangle(p: V, a: V, b: V, c: V): number {
  const ab = sub(b, a), ac = sub(c, a), ap = sub(p, a), d1 = dot(ab, ap), d2 = dot(ac, ap);
  if (d1 <= 0 && d2 <= 0) return len(ap);
  const bp = sub(p, b), d3 = dot(ab, bp), d4 = dot(ac, bp);
  if (d3 >= 0 && d4 <= d3) return len(bp);
  const cp = sub(p, c), d5 = dot(ab, cp), d6 = dot(ac, cp);
  if (d6 >= 0 && d5 <= d6) return len(cp);
  const vc = d1 * d4 - d3 * d2, vb = d5 * d2 - d1 * d6, va = d3 * d6 - d5 * d4;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) return len(sub(p, add(a, mul(ab, d1 / (d1 - d3)))));
  if (vb <= 0 && d2 >= 0 && d6 <= 0) return len(sub(p, add(a, mul(ac, d2 / (d2 - d6)))));
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) return len(sub(p, add(b, mul(sub(c, b), (d4 - d3) / (d4 - d3 + d5 - d6)))));
  const k = 1 / (va + vb + vc);
  return len(sub(p, add(add(a, mul(ab, vb * k)), mul(ac, vc * k))));
}

/** A lookup of the distance from a point to a mesh, and which triangle is nearest: the triangles sorted into boxes of a grid, searched outwards from the point. */
function nearest(m: Triangles): (p: V) => { d: number; t: number } {
  const n = m.triangles.length / 3;
  const corner = (i: number): V => [m.vertices[3 * i]!, m.vertices[3 * i + 1]!, m.vertices[3 * i + 2]!];
  const T = Array.from({ length: n }, (_, t) => [0, 1, 2].map((k) => corner(m.triangles[3 * t + k]!)) as [V, V, V]);
  const lo: V = [Infinity, Infinity, Infinity], hi: V = [-Infinity, -Infinity, -Infinity];
  for (const t of T) for (const p of t) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k]!, p[k]!); hi[k] = Math.max(hi[k]!, p[k]!); }
  const size = Math.max(...[0, 1, 2].map((k) => hi[k]! - lo[k]!)) || 1, side = Math.min(48, Math.max(1, Math.round(Math.cbrt(n)))), step = size / side;
  const at = (x: number, k: number) => Math.min(side - 1, Math.max(0, Math.floor((x - lo[k]!) / step)));
  const cells = new Map<number, number[]>();
  T.forEach((t, i) => {
    const from = [0, 1, 2].map((k) => at(Math.min(t[0][k]!, t[1][k]!, t[2][k]!), k)), to = [0, 1, 2].map((k) => at(Math.max(t[0][k]!, t[1][k]!, t[2][k]!), k));
    for (let x = from[0]!; x <= to[0]!; x++) for (let y = from[1]!; y <= to[1]!; y++) for (let z = from[2]!; z <= to[2]!; z++) {
      const key = (x * side + y) * side + z;
      (cells.get(key) ?? cells.set(key, []).get(key)!).push(i);
    }
  });
  const seen = new Int32Array(n);
  let asked = 0;
  return (p) => {
    asked++;
    const home = [0, 1, 2].map((k) => at(p[k]!, k));
    let d = Infinity, best = -1;
    for (let r = 0; r < side && !(d <= (r - 1) * step); r++) {
      for (let x = Math.max(0, home[0]! - r); x <= Math.min(side - 1, home[0]! + r); x++) for (let y = Math.max(0, home[1]! - r); y <= Math.min(side - 1, home[1]! + r); y++) {
        const edge = Math.abs(x - home[0]!) === r || Math.abs(y - home[1]!) === r;
        for (let z = home[2]! - r; z <= home[2]! + r; z += edge ? 1 : Math.max(1, 2 * r)) {
          if (z < 0 || z >= side) continue;
          for (const i of cells.get((x * side + y) * side + z) ?? []) {
            if (seen[i] === asked) continue;
            seen[i] = asked;
            const got = toTriangle(p, ...T[i]!);
            if (got < d) { d = got; best = i; }
          }
        }
      }
    }
    return { d, t: best };
  };
}

/** At most `most` of them, evenly through the list. */
const some = (n: number, most: number): number[] => Array.from({ length: Math.min(n, most) }, (_, i) => (n <= most ? i : Math.floor((i * n) / most)));

export interface Stray {
  /** how far the solid's surface gets from the mesh, as a share of the part's size */ out: number;
  /** the same, as a share of the longest side of the mesh triangle it is nearest (a curve cut in coarse steps bulges past its flats by a small share of their length) */ bulge: number;
  /** how far a corner of the mesh is from the solid, as a share of the part's size (the corners lie on the true surface) */ lost: number;
}

/** Whether that is further than cutting a curve into flats explains. Measured: good conversions of exact parts stayed within 0.9 % of the size, ten- and twelve-sided balls and rounds reached 2.7 %, and a chamfered end
 * read as an arc stood 4.4 % out. The second line takes the smaller bulges that are steeper than any curve the doctor reads is cut (past about 50 degrees a step). */
export const strays = (s: Stray): boolean => s.out > 0.03 || (s.out > 0.012 && s.bulge > 0.115) || s.lost > 0.02;

/** `solid`: the triangles the solid is drawn with. */
export function stray(mesh: Triangles, solid: Triangles): Stray {
  const point = (m: Triangles, i: number): V => [m.vertices[3 * i]!, m.vertices[3 * i + 1]!, m.vertices[3 * i + 2]!];
  const lo: V = [Infinity, Infinity, Infinity], hi: V = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < mesh.vertices.length / 3; i++) point(mesh, i).forEach((v, k) => { lo[k] = Math.min(lo[k]!, v); hi[k] = Math.max(hi[k]!, v); });
  const size = len(sub(hi, lo)) || 1;
  const toMesh = nearest(mesh), toSolid = nearest(solid);
  const longest = (t: number) => { const [a, b, c] = [0, 1, 2].map((k) => point(mesh, mesh.triangles[3 * t + k]!)) as [V, V, V]; return Math.max(len(sub(a, b)), len(sub(b, c)), len(sub(c, a))); };
  let out = 0, bulge = 0, lost = 0;
  const look = (p: V) => { const { d, t } = toMesh(p); if (d > 1e-5 * size) { out = Math.max(out, d / size); bulge = Math.max(bulge, d / longest(t)); } };
  for (const i of some(solid.vertices.length / 3, 4000)) look(point(solid, i));
  for (const t of some(solid.triangles.length / 3, 4000)) look(mul(add(add(point(solid, solid.triangles[3 * t]!), point(solid, solid.triangles[3 * t + 1]!)), point(solid, solid.triangles[3 * t + 2]!)), 1 / 3));
  for (const i of some(mesh.vertices.length / 3, 4000)) lost = Math.max(lost, toSolid(point(mesh, i)).d / size);
  return { out, bulge, lost };
}
