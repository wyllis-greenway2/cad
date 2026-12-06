// What an extrusion cannot be, from where it is (`in_2090`, narrowed after a testing session): a figure drawn on a face of the body stands on a plane whose normal points out of the material (a plane copied from a face,
// `planeForDrawing`), and a depth is along that normal, so a positive depth goes out into the open: it cannot take material away. A cut of such a step was only ever a wrong reading of a volume that fell for another
// reason (a late, stale or failed answer). The reverse is not said: a negative depth goes into the material only where the figure is over the face (a figure drawn on the face's plane but beside the body is apart
// from it and makes a body of its own), so the volume still tells a cut from a new piece there.
import type { Scene, Step } from "./scene.ts";
import { figuresOf, figureDepths } from "./scene.ts";

/** Whether every figure of the step stands on a face of a body and goes out of it (a positive depth, one side only): such a step adds or makes a piece, it never cuts. */
export function cannotCut(scene: Scene, st: Step): boolean {
  if (st.type !== "extrude" || Number(st.params.both ?? 0) === 1) return false;
  const figs = figuresOf(st);
  const depths = figureDepths(st);
  return figs.length > 0 && figs.every((f, i) => {
    const plane = f.outer.map((r) => scene.parts[r]).map((p) => (p && "plane" in p ? p.plane : null)).find((pl) => !!pl);
    const pl = plane ? scene.parts[plane] : undefined;
    return !!pl && pl.kind === "plane" && !!pl.onBody && !!pl.body && depths[i]! > 1e-9;
  });
}
