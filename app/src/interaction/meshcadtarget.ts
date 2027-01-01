// Which body Make CAD is offered for (`dec_mesh_to_cad`): one made by an import step that still holds its triangles (a mesh body, a faceted solid, or one Repair mesh made exact: its mesh is kept in the step).
// Beside `doctormesh.ts`, which it does not change. The tool itself is the folder `meshcad/`.
import type { Scene } from "../operation/scene.ts";
import type { Ref } from "../shared/ref.ts";
import { objectOf } from "./objects.ts";

/** The ring's item that opens Make CAD on the body selected. */
export const MESHCAD_ID = "mesh:cad";

/** The import step Make CAD would read for this selection (a body, or a face or edge of one), or why not: said on the dimmed item. */
export function meshCadTarget(scene: Scene, selection: readonly Ref[]): { ok: true; stepId: string } | { ok: false; why: string } {
  for (const ref of selection) {
    const part = scene.parts[ref];
    const body = part?.kind === "body" ? part : part?.origin === "body" ? scene.parts[objectOf(scene, ref) ?? ref] : undefined;
    if (body?.kind !== "body" || !body.id) continue;
    const made = body.id.replace(/^x_/, "").replace(/\.\d+$/, ""); // (the step that made it, as `panels.ts` `stepOfBody`)
    const step = scene.steps.find((s) => s.id === made);
    if (step?.type !== "importMesh" || !step.params.data) return { ok: false, why: "only a part imported from a mesh file can be made CAD" };
    return { ok: true, stepId: step.id };
  }
  return { ok: false, why: "select a part imported from a mesh file" };
}
