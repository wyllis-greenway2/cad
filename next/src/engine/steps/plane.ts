// Where a sketch lies: pure (no kernel), so the page can use it as well as the engine.
import type { RV3 } from "../../geometry/vec.ts";
import { cross, unit } from "../../geometry/vec.ts";
export type PlaneName = "XY" | "XZ" | "YZ";

/** where a sketch lies: a named plane, moved along its normal; local (x, y) become world points */
export function planeOf(p: Record<string, any>): {
  name: PlaneName;
  offset: number;
  normal: RV3;
  at(x: number, y: number): RV3;
} {
  if (p.frame) {
    // any plane: an origin, the way local x runs, and the normal; local y is the normal across x
    const f = p.frame as { origin: RV3; xDir: RV3; normal: RV3 },
      n = unit(f.normal),
      x = unit(f.xDir),
      y = cross(n, x),
      o: RV3 = f.origin;
    return {
      name: "XY",
      offset: 0,
      normal: n,
      at: (u, v) => [o[0] + x[0] * u + y[0] * v, o[1] + x[1] * u + y[1] * v, o[2] + x[2] * u + y[2] * v],
    };
  }
  const name = (p.plane as PlaneName | undefined) ?? "XY",
    offset = typeof p.offset === "number" ? p.offset : 0;
  if (name === "XY") return { name, offset, normal: [0, 0, 1], at: (x, y) => [x, y, offset] };
  if (name === "XZ") return { name, offset, normal: [0, -1, 0], at: (x, y) => [x, offset, y] };
  if (name === "YZ") return { name, offset, normal: [1, 0, 0], at: (x, y) => [offset, x, y] };
  throw new Error(`there is no plane ${String(name)}`);
}
