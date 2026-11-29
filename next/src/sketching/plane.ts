// Between a sketch plane's own two axes and the world (what is drawn is kept in the plane's axes, so it goes with the plane when the plane is moved). The figures themselves are the engine's definition (`interaction/drawing.ts`).
import { TOL } from "../geometry/tolerance.ts";
import type { Frame } from "../view/planes.ts";
import { vOf } from "../view/planes.ts";
import { add, dot, scale, sub, type V3, type V2 } from "../geometry/vec.ts";

export type ToolKind = "line" | "rect" | "circle" | "arc" | "trim";
export const to3 = (f: Frame, p: V2): V3 => add(f.origin, add(scale(f.u, p[0]), scale(vOf(f), p[1])));
export const to2 = (f: Frame, q: V3): V2 => {
  const d = sub(q, f.origin);
  return [dot(d, f.u), dot(d, vOf(f))];
};
/** Where a ray meets the plane (null: it never does). */
export function onPlane(f: Frame, o: V3, d: V3): V3 | null {
  const den = dot(d, f.normal);
  if (Math.abs(den) < TOL.tight) return null;
  return add(o, scale(d, dot(sub(f.origin, o), f.normal) / den));
}
