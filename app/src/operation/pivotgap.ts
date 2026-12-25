// A turn (or a scale) is made about a point kept from the middle of the body (`rx`, `compiler/graph.ts`): when the middle changes, the body turns about another point (`ux`) than the one the drawings on its
// faces were carried by (`px`). The body is right; the drawings may show off their faces. Here: which they are, for the "?" that says so. Nothing is moved: a drawing put back is read back wrong once a
// later turn is deleted, and a body pivot and a mate's face are carried by the recorded point too.
import type { Vec3 } from "../math/vec.ts";
import type { Scene, Step } from "./scene.ts";
import { laterMotion, motionOf, applyPoint, applyDir, inverse } from "./frames.ts";
import { sketchesOfStep } from "./ownership.ts";
import { normalOfPlane } from "./part.ts";
import { motionUsed } from "./holehost.ts";

const moved = (a: number | string | undefined, b: number | string | undefined): boolean => a !== undefined && Math.abs(Number(a) - Number(b)) > 1e-4;
/** A turn or a scale made about another point than its recorded one. */
export const astray = (st: Step): boolean => !!motionOf(st) && (moved(st.params.ux, st.params.px) || moved(st.params.uy, st.params.py) || moved(st.params.uz, st.params.pz));
/** The steps with the points they were really made about. */
const stepsAsMade = (steps: readonly Step[]): Step[] => steps.map((st) => (st.params.ux !== undefined && motionOf(st) && motionUsed(st) ? { ...st, params: { ...st.params, px: st.params.ux!, py: st.params.uy!, pz: st.params.uz! } } : st));

/** The sketches on a face that are off it along the face for that reason (across it the drawing is brought back by itself, `onFaces`). */
export function offPivot(scene: Scene): Set<string> {
  const out = new Set<string>();
  if (!scene.steps.some(astray)) return out;
  const used = stepsAsMade(scene.steps);
  for (const p of Object.values(scene.parts)) {
    if (p.kind !== "corner" || p.origin !== "drawn" || !p.sketch || !p.plane || out.has(p.sketch)) continue;
    const plane = scene.parts[p.plane];
    if (plane?.kind !== "plane" || plane.onBody !== true) continue;
    const at = scene.steps.findIndex((st) => sketchesOfStep(scene, st).includes(p.sketch!));
    if (at < 0) continue;
    const mine = (body: string): boolean => plane.body === body;
    const recorded = laterMotion(scene.steps, at, mine, false, plane.body), real = laterMotion(used, at, mine, false, plane.body);
    const gap = applyPoint(real, applyPoint(inverse(recorded), p.at)).map((v, i) => v - p.at[i]!) as unknown as Vec3;
    const n = applyDir(real, applyDir(inverse(recorded), normalOfPlane(plane))), along = gap[0] * n[0] + gap[1] * n[1] + gap[2] * n[2];
    if (Math.hypot(gap[0] - n[0] * along, gap[1] - n[1] * along, gap[2] - n[2] * along) > 1e-3) out.add(p.sketch);
  }
  return out;
}
