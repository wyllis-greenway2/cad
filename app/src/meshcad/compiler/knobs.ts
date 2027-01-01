// The knobs with their defaults filled in from the mesh itself (`types.ts` `Knobs`): every builder is handed the result, never the raw knobs.
import type { Knobs } from "./types.ts";
import type { Prepared } from "./prepare.ts";

/** The mean length of a triangle's side, mm (taking the triangles as equal sided). */
export function edgeOf(m: Prepared): number {
  return m.nt > 0 ? Math.sqrt((4 * m.area) / (m.nt * Math.sqrt(3))) : 0;
}

/** The knobs as used: `within` from the roughness and the size, `detail` from the roughness and the grain of the mesh, `size` by the size of the part. */
export function resolved(m: Prepared, knobs: Knobs): Knobs {
  const rough = m.noise > 0.002 * Math.max(m.size, 1e-9) ? m.noise : 0;
  const edge = edgeOf(m);
  const within = knobs.within >= 0 ? knobs.within : Math.max(0.02, 0.001 * m.size, 3 * rough);
  const detail = knobs.detail >= 0 ? knobs.detail : rough > 0 ? Math.max(1, 2 * edge, 6 * rough) : Math.max(0.05, 0.002 * m.size);
  const angle = knobs.angle >= 0 ? knobs.angle : 3;
  const size = knobs.size >= 0 ? knobs.size : m.size > 60 ? 1 : 0.5;
  return { within, angle, size, detail, mirror: knobs.mirror ? 1 : 0, repeat: knobs.repeat ? 1 : 0, off: [...knobs.off], level: knobs.level };
}
