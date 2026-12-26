// Which imported meshes the file doctor is offered for, and the triangles it works on (`dec_mesh_restore`). A mesh body keeps its triangles packed (`dec_mesh_bodies`): the doctor reads the plain form an ordinary
// mesh import keeps, so they are converted. Pure data in, data out.
import type { Scene, Step } from "../operation/scene.ts";
import type { Ref } from "../shared/ref.ts";
import { objectOf } from "./objects.ts";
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

/** The ring's item that opens the file doctor on the body selected. */
export const REPAIR_ID = "mesh:repair";

/** The import step the doctor would work on for this selection (a body, or a face or edge of one), or why it cannot: said on the dimmed item, so that it is never just missing. */
export function repairTarget(scene: Scene, selection: readonly Ref[]): { ok: true; stepId: string } | { ok: false; why: string } {
  for (const ref of selection) {
    const part = scene.parts[ref];
    const body = part?.kind === "body" ? part : part?.origin === "body" ? scene.parts[objectOf(scene, ref) ?? ref] : undefined;
    if (body?.kind !== "body" || !body.id) continue;
    const made = body.id.replace(/^x_/, "").replace(/\.\d+$/, ""); // (the step that made it, as `panels.ts` `stepOfBody`)
    const step = scene.steps.find((s) => s.id === made);
    if (step?.type !== "importMesh") return { ok: false, why: "only a part imported from a mesh file can be repaired" };
    if (step.params.restore) return { ok: false, why: "this part has already been repaired" };
    if (doctorData(step) !== null) return { ok: true, stepId: step.id };
    if (Number(step.params.crumbs ?? 0) || Number(step.params.smooth ?? 0) || step.params.orig) return { ok: false, why: "a mesh that was cleaned or smoothed cannot be repaired: undo that first" };
    return { ok: false, why: "this mesh has too many triangles to repair: import it again with fewer" };
  }
  return { ok: false, why: "select a part imported from a mesh file" };
}
