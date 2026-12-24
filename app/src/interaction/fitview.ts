// What a surface clearance makes of the view (`dec_clearance_tool`): the model is always drawn with its clearances in it, whatever is in hand, so it does not move under the pointer; the true faces (the
// reference) are what is edited, and the difference between the two is the ghost. Display only: no body is changed.
// Pure.
import type { Ref } from "../shared/ref.ts";
import type { Scene } from "../operation/scene.ts";
import type { Vec3 } from "../math/vec.ts";
import type { AppState } from "./control/state.ts";
import type { Gizmo } from "./gizmo.ts";
import { adjusted } from "./fitmesh.ts";
import { builtBodies, clearanceOf } from "./fits.ts";
import { sizeShown, valueOf, type Op } from "./operations.ts";
import { scene as sceneOf } from "./session.ts";

interface Mesh { vertices: Float32Array; normals: Float32Array; triangles: Uint32Array }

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
export const pickedScene = (s: AppState): Scene => sceneWithClearances(sceneOf(s.session));

const movedMeshes = new WeakMap<Mesh, { scenes: readonly Scene[]; mesh: Mesh }>();
/**
 * The body's mesh with its clearances in it (the sharp edges are found again for it). `scenes`: those whose faces the mesh may be made of (the model, and the picture of an operation under way, which
 * draws the body as it was or as it will be).
 */
export function meshWithClearances<M extends Mesh>(scenes: readonly Scene[], mesh: M): M {
  const kept = movedMeshes.get(mesh);
  if (kept && kept.scenes.length === scenes.length && kept.scenes.every((x, i) => x === scenes[i])) return kept.mesh as M;
  const maps = [...new Set(scenes)].flatMap((x) => moved(x)?.places ?? []);
  if (!maps.length) return mesh;
  const vertices = new Float32Array(mesh.vertices);
  const t = mesh.triangles;
  for (let k = 0; k + 2 < t.length; k += 3) {
    const key = triangleKey((j) => mesh.vertices[3 * t[k + Math.floor(j / 3)]! + (j % 3)]!);
    let at: number[] | undefined;
    for (const places of maps) if ((at = places.get(key))) break;
    if (at) for (let j = 0; j < 9; j++) vertices[3 * t[k + Math.floor(j / 3)]! + (j % 3)] = at[j]!;
  }
  const out: Mesh & { sharp?: unknown; sharpDeg?: unknown } = { ...mesh, vertices };
  delete out.sharp;
  delete out.sharpDeg;
  movedMeshes.set(mesh, { scenes, mesh: out });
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
