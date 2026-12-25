// The originals of the meshes that were reduced on import, and which bodies of an export are still their simplified copies (`dec_import_mesh`, `in_3488`): for those the file gets the original's triangles.
import type { Scene } from "../operation/scene.ts";
import { isSuppressed } from "../operation/scene.ts";
import { decodeMesh, unpackShells, placings, samePlace, placedMesh } from "./enginefiles.ts";
import type { Mesh, Placing } from "./enginefiles.ts";

export interface Original { /** the file's name */ name: string; original: Mesh; copy: Mesh; /** a step of the model could have turned or mirrored a body */ turnable: boolean }
const TURNS = new Set(["move", "rotate", "scale", "pattern"]);

/** The reduced meshes of the model as it is shown (suppressed imports left out). */
export function originalsOf(scene: Scene): Original[] {
  const turnable = scene.steps.some((st) => !isSuppressed(st) && TURNS.has(st.type));
  return scene.steps.flatMap((st) => {
    if (st.type !== "importMesh" || isSuppressed(st) || !st.params.orig) return [];
    const full = unpackShells(String(st.params.orig));
    const copies = st.params.mesh ? unpackShells(String(st.params.data ?? "")) ?? [] : String(st.params.data ?? "").split("|").filter(Boolean).map(decodeMesh);
    if (!full || full.length !== copies.length) return [];
    return full.map((original, i) => ({ name: String(st.params.name ?? "mesh"), original, copy: copies[i]!, turnable }));
  });
}

const still = (t: Placing): boolean => !t.mirrored && Math.abs(t.scale - 1) < 1e-6 && t.R.every((row, i) => Math.abs(row[i]! - 1) < 1e-6) && t.from.every((x, i) => Math.abs(x - t.to[i]!) < 1e-3);

const middle = (v: ArrayLike<number>): number[] => [0, 1, 2].map((k) => { let lo = Infinity, hi = -Infinity; for (let i = k; i < v.length; i += 3) { if (v[i]! < lo) lo = v[i]!; if (v[i]! > hi) hi = v[i]!; } return (lo + hi) / 2; });

/** The original in the place of this body, when the body is still its simplified copy and which way round is certain; else null.
 *  Of several copies that fit (the same part twice in a file, or a file brought in twice) one no body has had yet (`taken`) goes first, then the nearest: else one original is written twice and the other said to be changed. */
export function originalFor(originals: readonly Original[], body: { vertices: ArrayLike<number>; triangles: ArrayLike<number> }, taken: ReadonlySet<Original> = new Set()): { of: Original; mesh: Mesh } | null {
  const at = middle(body.vertices);
  const far = new Map(originals.map((o) => [o, Math.hypot(...middle(o.copy.vertices).map((x, i) => x - at[i]!))]));
  for (const o of [...originals].sort((a, b) => Number(taken.has(a)) - Number(taken.has(b)) || far.get(a)! - far.get(b)!)) {
    const ways = placings(o.copy, body);
    if (!ways.length) continue;
    const as = o.turnable ? undefined : ways.find(still); // (nothing in the model turns a body: it stands as it came)
    const t = as ?? (ways.every((w) => w === ways[0] || samePlace(o.original, ways[0]!, w)) ? ways[0]! : null);
    if (t) return { of: o, mesh: placedMesh(o.original, t) };
  }
  return null;
}
