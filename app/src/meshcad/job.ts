// Make CAD (`dec_mesh_to_cad`): one ask of the engine, as the thread and the page both run it: the mesh measured and its plans found, and each plan's part as triangles to look at.
import { convert } from "./compiler/convert.ts";
import { tessellate } from "./compiler/tessellate.ts";
import type { Answer, Knobs, Mesh, Recipe } from "./compiler/types.ts";
import { decimate } from "../compiler/meshrepair.ts";

/** A plan's part as triangles, for the view. */
export interface Preview { positions: Float32Array; triangles: Uint32Array }
/** What an ask answers: the engine's answer, a preview for each plan (null where it has no recipe), how many triangles the mesh has, and whether it was brought down to be measured. */
export interface Result { answer: Answer; previews: (Preview | null)[]; triangles: number; reduced: boolean }
/** Why an ask failed: `empty` a mesh of no triangles, `failed` the engine stopped (`detail` is for a help request, not shown). */
export interface Failure { error: "empty" | "failed"; detail: string }

/** The most triangles the engine is given, and the most a preview has. */
export const MOST_MEASURED = 200000, MOST_SHOWN = 150000;

/** The mesh as the engine is given it: one of more than `MOST_MEASURED` triangles is brought down first (one that cannot be, an open one, is given as it is). */
export function readied(mesh: Mesh): { mesh: Mesh; reduced: boolean } {
  if (mesh.triangles.length / 3 <= MOST_MEASURED) return { mesh, reduced: false };
  try {
    const less = decimate({ vertices: Float32Array.from(mesh.vertices), triangles: Uint32Array.from(mesh.triangles) }, MOST_MEASURED);
    return less.triangles.length < mesh.triangles.length ? { mesh: less, reduced: true } : { mesh, reduced: false };
  } catch { return { mesh, reduced: false }; }
}

/** A recipe as triangles: the sag is taken from the part's size (a four-thousandth of it, never finer than 0.02 mm) and widened until there are no more than `MOST_SHOWN`. */
export function previewOf(recipe: Recipe, size: number): Preview | null {
  try {
    let chord = Math.max(0.02, size / 4000), mesh = tessellate(recipe, chord);
    for (let round = 0; round < 5 && recipe.kind !== "surfaces" && mesh.triangles.length / 3 > MOST_SHOWN; round++) mesh = tessellate(recipe, (chord *= 2));
    if (mesh.triangles.length < 3) return null;
    return { positions: Float32Array.from(mesh.vertices), triangles: Uint32Array.from(mesh.triangles) };
  } catch { return null; }
}

export function solve(mesh: Mesh, reduced: boolean, knobs: Knobs): Result | Failure {
  if (mesh.triangles.length < 3) return { error: "empty", detail: "" };
  try {
    const answer: Answer = convert(mesh, knobs);
    return { answer, previews: answer.plans.map((p) => (p.recipe ? previewOf(p.recipe, answer.size) : null)), triangles: mesh.triangles.length / 3, reduced };
  } catch (e) { return { error: "failed", detail: String(e) }; }
}
