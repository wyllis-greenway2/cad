// A mesh with more or fewer triangles (`dec_mesh_detail`): the preview and the History step run this same function.
import { decimate } from "./meshrepair.ts";
import type { Mesh } from "./meshfile.ts";

/** What can be chosen, in percent of the triangles the mesh has now. Above 100 every triangle is split into four, once or twice. */
export const DETAIL_STOPS = [5, 10, 20, 35, 50, 70, 100, 400, 1600] as const;

/** Every triangle split into four at the middles of its sides: the same shape, and what closed still closes. */
function split(mesh: Mesh): Mesh {
  const V = Array.from(mesh.vertices), T = mesh.triangles, out = new Uint32Array(T.length * 4), halves = new Map<number, number>();
  const n = mesh.vertices.length / 3;
  const half = (a: number, b: number): number => {
    const key = a < b ? a * n + b : b * n + a;
    let m = halves.get(key);
    if (m === undefined) { m = V.length / 3; V.push((V[3 * a]! + V[3 * b]!) / 2, (V[3 * a + 1]! + V[3 * b + 1]!) / 2, (V[3 * a + 2]! + V[3 * b + 2]!) / 2); halves.set(key, m); }
    return m;
  };
  for (let t = 0; t < T.length; t += 3) {
    const a = T[t]!, b = T[t + 1]!, c = T[t + 2]!, ab = half(a, b), bc = half(b, c), ca = half(c, a);
    out.set([a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca], t * 4);
  }
  return { vertices: Float32Array.from(V), triangles: out };
}

export function detailed(mesh: Mesh, percent: number): Mesh {
  if (percent < 100) return decimate(mesh, Math.max(4, Math.round(((mesh.triangles.length / 3) * percent) / 100)));
  let made = mesh;
  for (let k = percent; k >= 400; k /= 4) made = split(made);
  return made;
}
