// Every straight line and circle of the scene that is drawn, whatever its origin, as flat pairs of points: the lists the view draws its lines from. Pure: no three.js.
import type { Ref } from "../shared/ref.ts";
import type { Scene } from "../operation/scene.ts";
import { lookup } from "../operation/scene.ts";
import { outlineOf, isConstruction } from "../operation/part.ts";
import { isReference } from "../operation/projection.ts";
import { sketchIdOf } from "../operation/ownership.ts";
import { ringPoints } from "../math/ring.ts";

export function linePairs(s: Scene, skip: ReadonlySet<Ref>): number[] { return [...linePairsBySketch(s, skip).values()].flat(); }
/** The sketch a part was drawn in (a piece cut from a drawn line by a body's edge: that of the line it was cut from); "" for none. */
export function sketchKeyOf(s: Scene, ref: Ref): string { const p = s.parts[ref]; return p?.origin === "drawn" ? p.sketch ?? sketchIdOf(s, ref) ?? "" : ""; }
/** The same pairs, in a list for each sketch they were drawn in (the key is the sketch's id; "" for what belongs to none), so one sketch can be drawn on its own way (`in_2151`). */
/**
 * `which`: every line (as before), or only the ordinary ones, or only the construction geometry, which the view draws dashed (`dec_feature_construction_geometry`, `in_2704`), or only the lines of the reference
 * projections, which are construction geometry too but are drawn their own way and so are not among "construction" here (`dec_feature_project_edges`).
 */
export function linePairsBySketch(s: Scene, skip: ReadonlySet<Ref>, which: "all" | "ordinary" | "construction" | "reference" = "all"): Map<string, number[]> {
  const get = lookup(s);
  const by = new Map<string, number[]>();
  for (const p of Object.values(s.parts)) {
    const key = p.origin === "drawn" ? p.sketch ?? sketchIdOf(s, p.ref) ?? "" : ""; // (a piece cut from a drawn line by an edge of the body has no sketch of its own: that of the line it was cut from, `in_2177`; else it would stay solid over a sketch that is faded)
    let out = by.get(key);
    if (!out) by.set(key, (out = []));
    if (skip.has(p.ref) || p.origin === "world" || p.origin === "body") continue; // the world is drawn by ui/world.ts; the body's lines come from its mesh
    if (which !== "all" && (isReference(p) ? "reference" : isConstruction(p) ? "construction" : "ordinary") !== which) continue;
    const o = outlineOf(get, p);
    if (o.shape === "segment") out.push(...o.a, ...o.b);
    else if (o.shape === "polyline") for (let i = 0; i + 1 < o.pts.length; i++) out.push(...o.pts[i]!, ...o.pts[i + 1]!); // a drawn arc: the same black line as the others
    else if (o.shape === "circle") {
      const ring = ringPoints(o.center, o.radius, o.normal);
      for (let i = 0; i + 5 < ring.length; i += 3) out.push(ring[i]!, ring[i + 1]!, ring[i + 2]!, ring[i + 3]!, ring[i + 4]!, ring[i + 5]!);
    }
  }
  return by;
}
