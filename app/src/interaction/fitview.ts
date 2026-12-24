// What a surface clearance makes of the view (`dec_clearance_tool`): at rest the model is drawn with its clearances in it, and the true faces (the reference) are not seen; with something in hand the true model is
// drawn, as it is edited, with the clearance as a ghost beside it. Display only: no body is changed, and a measure or an export is of the true one.
// Pure.
import type { Ref } from "../shared/ref.ts";
import type { Scene } from "../operation/scene.ts";
import type { Vec3 } from "../math/vec.ts";
import type { AppState } from "./control/state.ts";
import type { Gizmo } from "./gizmo.ts";
import { adjusted } from "./fitmesh.ts";
import { builtBodies, clearanceOf } from "./fits.ts";
import { sizeShown, valueOf, type Op } from "./operations.ts";
import { scene as sceneOf, selection as selectionOf } from "./session.ts";

interface Mesh { vertices: Float32Array; normals: Float32Array; triangles: Uint32Array }

/** Nothing is in hand: no part selected, no tool or operation, nothing being dragged but the view. */
export function atRest(s: AppState): boolean {
  return !selectionOf(s.session).length && !s.op && !s.tool && !s.repeat && !s.fitting && !s.motion && !s.sketchOn && !s.picking && !s.awaiting && !s.cut && !s.box && s.exploded === null && (!s.drag || "camera" in s.drag);
}

const triangleKey = (at: (i: number) => number): string => { let k = ""; for (let i = 0; i < 9; i++) k += `${at(i)},`; return k; };

/** the faces that move, each with its triangles where the clearances put them */
const movedFaces = new WeakMap<Scene, { scene: Scene; places: Map<string, number[]> } | null>();
function moved(scene: Scene): { scene: Scene; places: Map<string, number[]> } | null {
  let out = movedFaces.get(scene);
  if (out !== undefined) return out;
  const parts = { ...scene.parts };
  const places = new Map<string, number[]>(); // (a triangle as it is, by its nine numbers, to the same one moved: the faces' triangles are copies of the drawn mesh's)
  if (scene.fits) for (const { surface, faces } of builtBodies(scene)) {
    const amounts = faces.map((f) => clearanceOf(scene, f));
    if (!amounts.some((a) => a !== 0)) continue;
    const at = adjusted(surface, amounts);
    faces.forEach((f, i) => {
      const { start, count } = surface.faces[i]!;
      const mesh: number[] = [];
      for (let k = start; k < start + count; k++) { const v = surface.indices[k]!; mesh.push(at[3 * v]!, at[3 * v + 1]!, at[3 * v + 2]!); }
      const was = f.mesh!;
      let changed = false;
      for (let t = 0; t * 9 < mesh.length; t++) {
        const to = mesh.slice(9 * t, 9 * t + 9);
        if (!to.some((x, j) => Math.abs(x - was[9 * t + j]!) > 1e-4)) continue;
        places.set(triangleKey((j) => Math.fround(was[9 * t + j]!)), to);
        changed = true;
      }
      if (changed) parts[f.ref] = { ...f, mesh };
    });
  }
  out = places.size ? { scene: { ...scene, parts }, places } : null;
  movedFaces.set(scene, out);
  return out;
}

/** The scene whose faces stand where the clearances put them: what is drawn and pointed at while nothing is in hand. */
export const sceneWithClearances = (scene: Scene): Scene => moved(scene)?.scene ?? scene;
/** The scene a click or a hover is asked of: what is seen there. The names are the true faces', so what is picked is the reference. */
export const pickedScene = (s: AppState): Scene => (atRest(s) ? sceneWithClearances(sceneOf(s.session)) : sceneOf(s.session));

const movedMeshes = new WeakMap<Mesh, { scene: Scene; mesh: Mesh }>();
/** The body's mesh with its clearances in it (the sharp edges are found again for it). */
export function meshWithClearances<M extends Mesh>(scene: Scene, mesh: M): M {
  const to = moved(scene);
  if (!to) return mesh;
  const kept = movedMeshes.get(mesh);
  if (kept?.scene === scene) return kept.mesh as M;
  const vertices = new Float32Array(mesh.vertices);
  const t = mesh.triangles;
  for (let k = 0; k + 2 < t.length; k += 3) {
    const at = to.places.get(triangleKey((j) => mesh.vertices[3 * t[k + Math.floor(j / 3)]! + (j % 3)]!));
    if (at) for (let j = 0; j < 9; j++) vertices[3 * t[k + Math.floor(j / 3)]! + (j % 3)] = at[j]!;
  }
  const out: Mesh & { sharp?: unknown; sharpDeg?: unknown } = { ...mesh, vertices };
  delete out.sharp;
  delete out.sharpDeg;
  movedMeshes.set(mesh, { scene, mesh: out });
  return out as M;
}

/** The face selected with a clearance, whose pull arrow is up: where its true surface and its clearance are pointed at, and the size the clearance surface has (in mm). Null otherwise. */
export function faceWithClearance(scene: Scene, selection: readonly Ref[], op: Op | null, gizmo: Gizmo | null): { reference: Vec3; clearance: Vec3; size: number } | null {
  if (op?.kind !== "pushpull" || op.parts.length !== 1 || selection.length !== 1 || selection[0] !== op.parts[0]) return null;
  const face = scene.parts[selection[0]!];
  const amount = face && face.kind === "plane" ? clearanceOf(scene, face) : 0;
  const [from, to] = gizmo?.handles[0]?.points ?? [];
  if (!amount || !from || !to) return null;
  const length = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]) || 1;
  const out = [0, 1, 2].map((i) => from[i]! + ((to[i]! - from[i]!) / length) * amount) as unknown as Vec3;
  return { reference: from, clearance: out, size: sizeShown({ ...op, value: (valueOf(op) ?? 0) + amount, typed: "" }) ?? amount };
}
