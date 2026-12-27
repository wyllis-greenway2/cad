// A body deformed by its cage (`dec_deform_cage`), on its triangles: they are only moved (and the long ones halved first), so what closed still closes.
import type { Manifold } from "../../../../vendor/manifold/manifold.js";
import type { KernelOp } from "../adapter.ts";
import { solidFrom, type Surfaces } from "./solid.ts";
import { deformed, readied, type Deform } from "../../../math/deform.ts";

/** The body as the step leaves it, as a new solid (the one given is left). */
export function deformedBody(body: Manifold, op: KernelOp, surfaces: Surfaces): Manifold {
  let df: Deform;
  try { df = JSON.parse(String(op.data)) as Deform; } catch { throw new Error("the cage kept in this step is damaged"); }
  const m = body.getMesh();
  const vertices = new Float32Array((m.vertProperties.length / m.numProp) * 3);
  for (let i = 0; i < vertices.length / 3; i++) for (let k = 0; k < 3; k++) vertices[3 * i + k] = m.vertProperties[i * m.numProp + k]!;
  // (corners the library keeps twice are made one again, or the two sides of an edge would not be halved alike)
  const first = vertices.length / 3, to = Array.from({ length: first }, (_, i) => i);
  for (let i = 0; i < (m.mergeFromVert?.length ?? 0); i++) to[m.mergeFromVert[i]!] = m.mergeToVert[i]!;
  const fine = readied({ vertices, triangles: Array.from(m.triVerts, (i) => to[i] ?? i) });
  return solidFrom({ vertices: deformed(df, fine), triangles: Uint32Array.from(fine.triangles) }, { kind: "mesh", op: op.id }, surfaces);
}
