// Which imported meshes the file doctor is offered for, and the triangles it works on (`dec_mesh_restore`). A mesh body keeps its triangles packed (`dec_mesh_bodies`): the doctor reads the plain form an ordinary
// mesh import keeps, so they are converted. Pure data in, data out.
import type { Step } from "../operation/scene.ts";
import { encodeMesh, unpackShells } from "./enginefiles.ts";

/** The largest mesh body the doctor is offered for. Meshes of exact parts came out solids up to about 70,000 triangles, many in seconds; above this it mostly did not finish or took a minute to say no. */
export const MOST_DOCTORED = 40000;

const converted = new Map<string, string | null>(); // packed data -> plain (the history panel asks at every frame)

/** The mesh of an import step in the form the doctor reads, or null when the doctor is not offered for it: a mesh body is offered up to `MOST_DOCTORED` triangles; and not one whose crumbs or smoothing were set, which are the mesh body's own. */
export function doctorData(step: Step): string | null {
  if (step.type !== "importMesh" || step.params.restore) return null;
  const data = String(step.params.data ?? "");
  if (!step.params.mesh) return data;
  if (Number(step.params.crumbs ?? 0) || Number(step.params.smooth ?? 0) || step.params.orig) return null;
  let plain = converted.get(data);
  if (plain === undefined) {
    const shells = unpackShells(data);
    plain = shells && shells.reduce((n, m) => n + m.triangles.length / 3, 0) <= MOST_DOCTORED ? shells.map((m) => encodeMesh(m)).join("|") : null;
    if (converted.size > 8) converted.clear();
    converted.set(data, plain);
  }
  return plain;
}
