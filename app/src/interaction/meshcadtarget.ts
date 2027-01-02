// Which body Make CAD is offered for (`dec_mesh_to_cad`): one made by an import step that still holds its triangles (a mesh body, a faceted solid, or one Repair mesh made exact: its mesh is kept in the step),
// and where that body stands now: the step holds the mesh as the file had it, and the body may have been moved, turned or scaled by steps after it.
// Beside `doctormesh.ts`, which it does not change. The tool itself is the folder `meshcad/`.
import type { Scene, Step } from "../operation/scene.ts";
import { isSuppressed } from "../operation/scene.ts";
import type { Ref } from "../shared/ref.ts";
import { NONE, compose, leftAlone, motionOf, type Rigid } from "../operation/frames.ts";
import { objectOf } from "./objects.ts";
import { decodeMesh, unpackShells } from "./enginefiles.ts";

/** The ring's item that opens Make CAD on the body selected. */
export const MESHCAD_ID = "mesh:cad";

/** The triangles an import step holds, its shells joined into one mesh: a mesh body keeps them packed, a faceted solid (and one Repair mesh made exact) as plain text, a shell after a bar. */
export function meshOfStep(step: Step): { vertices: Float32Array; triangles: Uint32Array } | null {
  if (step.type !== "importMesh") return null;
  const data = String(step.params.data ?? "");
  let shells: { vertices: ArrayLike<number>; triangles: ArrayLike<number> }[] | null = null;
  try { shells = step.params.mesh ? unpackShells(data) : data.split("|").filter((x) => x).map((x) => decodeMesh(x)); } catch { shells = null; }
  if (!shells?.length) return null;
  const vertices = new Float32Array(shells.reduce((n, m) => n + m.vertices.length, 0)), triangles = new Uint32Array(shells.reduce((n, m) => n + m.triangles.length, 0));
  let v = 0, k = 0;
  for (const m of shells) {
    vertices.set(m.vertices, v);
    for (let i = 0; i < m.triangles.length; i++) triangles[k++] = m.triangles[i]! + v / 3;
    v += m.vertices.length;
  }
  return triangles.length >= 3 ? { vertices, triangles } : null;
}

/** Whether an import step holds a scan of the video scanner (`scanvideo/start.ts` brings its model in as the mesh body "scan.stl"; a step a scan tool keeps its scan in says so itself, `params.scan`). */
export const isScan = (step: Step): boolean => typeof step.params.scan === "string" || (!!step.params.mesh && /^scan\.stl$/i.test(String(step.params.name ?? "")));

/** Why Make CAD is not offered for a part that steps after its import changed. */
const CHANGED = "this part was changed after it was imported: undo that first";
const APART = "pieces of this part were moved one by one: undo that first";

/** Where the body of an import stands against the mesh its step holds, and the steps that put it there.
 * `motion`: the moves, turns and scales of the body after the import, one after another (a point of the file's mesh goes to where the body has it).
 * `carried`: the ids of those steps that are left with nothing to work on once the import is switched off (they name its body, or are of the whole model with no other body before them): Make CAD switches
 * them off with the import, in the same command, since the part it makes is made where the body stands (a step that names a body whose step is suppressed cannot be made, `compiler/graph.ts`). */
export interface Standing { motion: Rigid; carried: string[] }

/**
 * How the body of import step `stepId` stands, or why Make CAD cannot tell: a later step that is not suppressed and
 * - moves, turns or scales the whole body (by its name, or the whole model with this body in it) is followed (`motionOf`), unless it turns or scales about a point that was not recorded;
 * - moves one piece of an import of several alone, or changes the body by its name in any other way (a cut, a round, a sculpt, a repeat, a join): refused, the mesh in the step is no longer the part.
 * A later step that names no body (a cut drawn on a face, a push of a face) cannot be told from here: the page lays the mesh against the body's box before it opens (`meshcad/start.ts`).
 */
export function meshCadStanding(scene: Scene, stepId: string): ({ ok: true } & Standing) | { ok: false; why: string } {
  const steps = scene.steps, at = steps.findIndex((s) => s.id === stepId), name = `x_${stepId}`;
  if (at < 0) return { ok: false, why: CHANGED };
  const mine = (body: string): boolean => body === name || body.startsWith(`${name}.`);
  const names = new RegExp(`(^|[^A-Za-z0-9_])${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^A-Za-z0-9_]|$)`);
  const pieces = Object.values(scene.parts).filter((p) => p.kind === "body" && !!p.id && mine(p.id)).length;
  /** whether a body made by another step stands before step i in the list: a step of the whole model still has something to work on without this import */
  const others = (i: number): boolean => steps.slice(0, i).some((s) => s.id !== stepId && !isSuppressed(s) && Object.values(scene.parts).some((p) => p.kind === "body" && (p.id === `x_${s.id}` || !!p.id?.startsWith(`x_${s.id}.`))));
  let motion = NONE;
  const carried: string[] = [];
  for (let i = at + 1; i < steps.length; i++) {
    const st: Step = steps[i]!;
    if (isSuppressed(st)) continue;
    const body = typeof st.params.body === "string" ? st.params.body : "";
    const placing = st.type === "move" || st.type === "rotate" || st.type === "scale";
    if (placing) {
      if (body ? !mine(body) : leftAlone(steps, st, name)) continue; // (another body's, or this one is left as it is)
      if (body && (body !== name || pieces > 1)) return { ok: false, why: APART };
      const m = motionOf(st);
      if (!m || !(m.k > 0) || !Number.isFinite(m.k)) return { ok: false, why: CHANGED };
      motion = compose(motion, m);
      if (body || !others(i)) carried.push(st.id);
      continue;
    }
    if (body ? mine(body) : [...st.parts.map(String), ...Object.values(st.params).filter((v): v is string => typeof v === "string" && v.length < 200)].some((v) => names.test(v))) return { ok: false, why: CHANGED };
  }
  return { ok: true, motion, carried };
}

/** The import step Make CAD would read for this selection (a body, or a face or edge of one), or why not: said on the dimmed item. */
export function meshCadTarget(scene: Scene, selection: readonly Ref[]): { ok: true; stepId: string } | { ok: false; why: string } {
  for (const ref of selection) {
    const part = scene.parts[ref];
    const body = part?.kind === "body" ? part : part?.origin === "body" ? scene.parts[objectOf(scene, ref) ?? ref] : undefined;
    if (body?.kind !== "body" || !body.id) continue;
    const made = body.id.replace(/^x_/, "").replace(/\.\d+$/, ""); // (the step that made it, as `panels.ts` `stepOfBody`)
    const step = scene.steps.find((s) => s.id === made);
    if (step?.type !== "importMesh" || !step.params.data) return { ok: false, why: "only a part imported from a mesh file can be made CAD" };
    const stands = meshCadStanding(scene, step.id);
    if (!stands.ok) return { ok: false, why: stands.why };
    return { ok: true, stepId: step.id };
  }
  return { ok: false, why: "select a part imported from a mesh file" };
}
