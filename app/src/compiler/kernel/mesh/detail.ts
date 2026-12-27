// A mesh body with its triangles made fewer or more (`dec_mesh_detail`).
import type { Manifold } from "../../../../vendor/manifold/manifold.js";
import { solidFrom, type Surfaces } from "./solid.ts";
import { detailed } from "../../meshdetail.ts";

/** The body at `percent` of its triangles, as a new solid (the one given is left). */
export function detailedBody(body: Manifold, percent: number, op: string, surfaces: Surfaces): Manifold {
  if (!(percent > 0 && percent <= 1600)) throw new Error("the mesh detail kept in this step is damaged");
  const m = body.getMesh();
  const all = new Float32Array((m.vertProperties.length / m.numProp) * 3);
  for (let i = 0; i < all.length / 3; i++) for (let k = 0; k < 3; k++) all[3 * i + k] = m.vertProperties[i * m.numProp + k]!;
  // (corners the library keeps twice are made one again, or the surface would not be one)
  const to = Array.from({ length: all.length / 3 }, (_, i) => i);
  for (let i = 0; i < (m.mergeFromVert?.length ?? 0); i++) to[m.mergeFromVert[i]!] = m.mergeToVert[i]!;
  const number = new Int32Array(to.length).fill(-1), vertices: number[] = [];
  const triangles = Uint32Array.from(m.triVerts, (i) => {
    const v = to[i] ?? i;
    if (number[v]! < 0) { number[v] = vertices.length / 3; vertices.push(all[3 * v]!, all[3 * v + 1]!, all[3 * v + 2]!); }
    return number[v]!;
  });
  return solidFrom(detailed({ vertices: Float32Array.from(vertices), triangles }, percent), { kind: "mesh", op }, surfaces);
}
