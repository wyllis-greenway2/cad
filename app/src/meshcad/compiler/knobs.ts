// The knobs with their defaults filled in from the mesh itself (`types.ts` `Knobs`): every builder is handed the result, never the raw knobs.
import type { Knobs } from "./types.ts";
import type { Prepared } from "./prepare.ts";

/** The mean length of a triangle's side, mm (taking the triangles as equal sided). */
export function edgeOf(m: Prepared): number {
  return m.nt > 0 ? Math.sqrt((4 * m.area) / (m.nt * Math.sqrt(3))) : 0;
}

/** What the caller knows of the mesh that the mesh does not say itself. `scan`: it comes from the video scanner (a skin cut from a grid of distances and smoothed). */
export interface Hint { scan?: boolean }

/** What a scanner of that kind does to a part, in sides of its triangles (the grid it cuts its skin from shows in the mesh: a triangle's side is about one cell, 1.3 to 1.4 mm on the twelve
 * scans measured). Its skin is smooth (roughness 0.008 to 0.034 mm) and still stands 1 to 5 mm from the part: walls swollen, edges rounded by about a cell, tops cut flat. So its roughness says
 * nothing of how far the part may stand from the mesh.
 * - `within`: that distance, the one plans are judged with. Measured on the twelve scans: a pulled plate and a nut pass from 0.63 and 0.67 on (their p95 to the skin is 2.0 and 2.2 mm), a
 *   turned shaft and a bottle from 0.2 on; at 1 a block passes too, and stands a fifth further from the true part than its scan does.
 * - `detail`: what is smaller is the scanner's rounding. At 3 the nut's hexagon is no longer made out.
 * - `snap`: how far a snap may move the part. More is a bet that loses as often as it wins (at all of `within`: the nut 1.95 to 2.14 mm from the true part, the plate 2.74 to 2.65). */
export const SCAN = { within: 0.75, detail: 1.5, snap: 0.25 };

/** The knobs as used: `within` from the roughness and the size, `detail` from the roughness and the grain of the mesh, `size` by the size of the part. With `hint.scan`, `within` and `detail`
 * are, where the person left them to the mesh, at least what the scanner itself gets wrong (`SCAN`).
 * - A knob that is no finite number counts as left to the mesh, and no distance asked is more than the part's size (a `within` of Infinity kept `surfaces.ts` busy beyond two minutes).
 * - The part of `within` that comes from the size alone is at most a tenth of how thick the part is on the average (twice its volume over its area, on a closed mesh) and a hundredth of
 *   its size: a plate 1000 x 1000 x 1 got 1.41 mm, more than it is thick, and a part of half a millimetre 0.02, a twenty-fifth of it. No part of the corpus is thin enough to be touched.
 * - `detail` on a clean mesh is 0.05 mm only from 10 mm of size on, under that a two-hundredth of the size (a plate of 0.66 mm lost its holes of 0.04). */
export function resolved(m: Prepared, knobs: Knobs, hint?: Hint): Knobs {
  const rough = m.noise > 0.002 * Math.max(m.size, 1e-9) ? m.noise : 0;
  const edge = edgeOf(m), scan = hint?.scan === true, most = m.size > 0 ? m.size : Infinity;
  const asked = (x: number): number => (Number.isFinite(x) && x >= 0 ? Math.min(x, most) : -1);
  const thin = m.open === 0 && m.volume > 0 && m.area > 0 ? (2 * m.volume) / m.area : Infinity;
  const base = m.size > 0 ? Math.min(Math.max(0.02, 0.001 * m.size), 0.1 * thin, 0.01 * m.size) : 0.02;
  const w = asked(knobs.within), d = asked(knobs.detail), a = asked(knobs.angle), z = Number.isFinite(knobs.size) && knobs.size >= 0 ? knobs.size : -1;
  const within = w >= 0 ? w : Math.max(base, 3 * rough, scan ? SCAN.within * edge : 0);
  const detail = d >= 0 ? d : Math.max(rough > 0 ? Math.max(1, 2 * edge, 6 * rough) : Math.max(Math.min(0.05, 0.005 * m.size), 0.002 * m.size), scan ? SCAN.detail * edge : 0);
  const angle = a >= 0 ? Math.min(a, 180) : 3;
  const size = z >= 0 ? z : m.size > 60 ? 1 : 0.5;
  return { within, angle, size, detail, mirror: knobs.mirror ? 1 : 0, repeat: knobs.repeat ? 1 : 0, off: [...knobs.off], level: knobs.level };
}
