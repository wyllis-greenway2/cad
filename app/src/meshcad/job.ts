// Make CAD (`dec_mesh_to_cad`): one ask of the engine, as the thread and the page both run it: the mesh measured and its plans found, and each plan's part as triangles to look at.
import { convert } from "./compiler/convert.ts";
import { tessellate } from "./compiler/tessellate.ts";
import type { Answer, Knobs, Mesh, Recipe } from "./compiler/types.ts";
import { decimate } from "../compiler/meshrepair.ts";
import { openEdges } from "../compiler/stl.ts";

/** A plan's part as triangles, for the view. */
export interface Preview { positions: Float32Array; triangles: Uint32Array }
/** What an ask answers: the engine's answer, a preview for each plan (null where it has no recipe), how many triangles the mesh has, and whether it was brought down to be measured. */
export interface Result { answer: Answer; previews: (Preview | null)[]; triangles: number; reduced: boolean }
/** Why an ask failed: `empty` a mesh of no triangles, `failed` the engine stopped (`detail` is for a help request, not shown). */
export interface Failure { error: "empty" | "failed"; detail: string }
/** What the engine is told of where the mesh came from (`convert`'s third word). `scan`: it was made by the video scanner. */
export type { Hint } from "./compiler/knobs.ts";
import type { Hint } from "./compiler/knobs.ts";

/** The most triangles the engine is given, and the most a preview has. */
export const MOST_MEASURED = 200000, MOST_SHOWN = 150000;

const boxOf = (v: ArrayLike<number>): number[] => { const b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]; for (let i = 0; i < v.length; i++) { const c = i % 3, x = v[i]!; if (x < b[c]!) b[c] = x; if (x > b[c + 3]!) b[c + 3] = x; } return b; };

/**
 * A mesh brought down to `most` triangles or fewer by its corners being gathered cell by cell of a grid (each cell's corners become one, at their middle; a triangle left with two corners in one cell is
 * dropped, and so is a second triangle on the same three). For what `decimate` cannot take: an open mesh (it is for closed ones: on a tube of 480,000 triangles with open ends it left 4). Coarser than
 * `decimate` (nothing is kept sharp), and it keeps gaps as gaps.
 */
export function gathered(mesh: Mesh, most: number): Mesh {
  const V = mesh.vertices, T = mesh.triangles, nv = Math.floor(V.length / 3), nt = Math.floor(T.length / 3), b = boxOf(V);
  let area = 0;
  for (let t = 0; t < nt; t++) {
    const a = 3 * T[3 * t]!, c = 3 * T[3 * t + 1]!, d = 3 * T[3 * t + 2]!, ux = V[c]! - V[a]!, uy = V[c + 1]! - V[a + 1]!, uz = V[c + 2]! - V[a + 2]!, wx = V[d]! - V[a]!, wy = V[d + 1]! - V[a + 1]!, wz = V[d + 2]! - V[a + 2]!;
    area += Math.hypot(uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx) / 2;
  }
  if (!(area > 0) || !b.every((x) => Number.isFinite(x))) return mesh;
  let out: Mesh = mesh;
  // (a surface of this area has about area / cell² cells with a corner in them, and twice as many triangles as corners)
  for (let round = 0, cell = Math.sqrt((2.2 * area) / most); round < 8; round++, cell *= 1.3) {
    const nx = Math.floor((b[3]! - b[0]!) / cell) + 1, ny = Math.floor((b[4]! - b[1]!) / cell) + 1, of = new Map<number, number>(), to = new Int32Array(nv), sum: number[] = [], count: number[] = [];
    for (let i = 0; i < nv; i++) {
      const x = V[3 * i]!, y = V[3 * i + 1]!, z = V[3 * i + 2]!, key = Math.floor((x - b[0]!) / cell) + nx * (Math.floor((y - b[1]!) / cell) + ny * Math.floor((z - b[2]!) / cell));
      let k = of.get(key);
      if (k === undefined) { k = count.length; of.set(key, k); sum.push(0, 0, 0); count.push(0); }
      sum[3 * k]! += x; sum[3 * k + 1]! += y; sum[3 * k + 2]! += z; count[k]!++; to[i] = k;
    }
    const n = count.length, tri: number[] = [], had = new Set<number>();
    for (let t = 0; t < nt; t++) {
      const a = to[T[3 * t]!]!, c = to[T[3 * t + 1]!]!, d = to[T[3 * t + 2]!]!;
      if (a === c || c === d || d === a) continue;
      const lo = Math.min(a, c, d), hi = Math.max(a, c, d), mid = a + c + d - lo - hi, key = (lo * n + mid) * n + hi; // (under 2^53 for the hundred thousand corners there are at most)
      if (had.has(key)) continue;
      had.add(key); tri.push(a, c, d);
    }
    if (tri.length / 3 > most) continue;
    const vertices = new Float32Array(3 * n);
    for (let k = 0; k < n; k++) for (let j = 0; j < 3; j++) vertices[3 * k + j] = sum[3 * k + j]! / count[k]!;
    out = { vertices, triangles: Uint32Array.from(tri) };
    break;
  }
  return out;
}

/** The mesh as the engine is given it: one of more than `MOST_MEASURED` triangles is brought down first. A closed one by `decimate` (which keeps edges sharp and flats flat), an open one, and one `decimate`
 * made smaller as a whole or threw on, by `gathered`. What comes of it is only taken when it is still the part: its box within a hundredth of the size of the one it had. */
export function readied(mesh: Mesh): { mesh: Mesh; reduced: boolean } {
  if (mesh.triangles.length / 3 <= MOST_MEASURED) return { mesh, reduced: false };
  const was = boxOf(mesh.vertices), size = Math.hypot(was[3]! - was[0]!, was[4]! - was[1]!, was[5]! - was[2]!);
  const good = (m: Mesh): boolean => { const b = boxOf(m.vertices); return m.triangles.length >= 12 && m.triangles.length < mesh.triangles.length && b.every((x, i) => Math.abs(x - was[i]!) <= 0.01 * size); };
  let open = true;
  try { open = openEdges(mesh.vertices, mesh.triangles) > 0; } catch { open = true; }
  if (!open) try {
    const less = decimate({ vertices: Float32Array.from(mesh.vertices), triangles: Uint32Array.from(mesh.triangles) }, MOST_MEASURED);
    if (good(less)) return { mesh: less, reduced: true };
  } catch { /* (the coarser way below) */ }
  try { const less = gathered(mesh, MOST_MEASURED); if (good(less)) return { mesh: less, reduced: true }; } catch { /* (as it is) */ }
  return { mesh, reduced: false };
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

export function solve(mesh: Mesh, reduced: boolean, knobs: Knobs, hint: Hint = {}): Result | Failure {
  if (mesh.triangles.length < 3) return { error: "empty", detail: "" };
  try {
    const answer: Answer = convert(mesh, knobs, hint);
    return { answer, previews: answer.plans.map((p) => (p.recipe ? previewOf(p.recipe, answer.size) : null)), triangles: mesh.triangles.length / 3, reduced };
  } catch (e) { return { error: "failed", detail: String(e) }; }
}
