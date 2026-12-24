// The sketch planes that contain given points (`in_2073`, `in_2079`): a shape whose sides are all edges of the body has no plane of its own, but a sketch plane or a face of the body that all its corners lie in says where it is.
import type { Vec3 } from "../math/vec.ts";
import type { Scene } from "./scene.ts";
import type { Plane } from "./part.ts";
import { normalOfPlane } from "./part.ts";

/** The planes of the scene (not the world's) that every one of the points lies in, drawn ones first. */
export function planesContaining(scene: Scene, pts: readonly Vec3[]): Plane[] {
  if (pts.length < 3) return [];
  const lies = (pl: Plane): boolean => { const n = normalOfPlane(pl); return pts.every((q) => Math.abs((q[0] - pl.at[0]) * n[0] + (q[1] - pl.at[1]) * n[1] + (q[2] - pl.at[2]) * n[2]) < 1e-4); };
  const planes = Object.values(scene.parts).filter((q): q is Plane => q.kind === "plane" && q.origin !== "world" && !!q.u && !!q.v && lies(q));
  return [...planes.filter((q) => q.origin === "drawn"), ...planes.filter((q) => q.origin !== "drawn")];
}
