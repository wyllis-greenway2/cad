// What an extrusion does, from where it is (`in_2090`): a figure drawn on a face of the body stands on a plane whose normal points out of the material (a plane copied from a face, `planeForDrawing`), and a depth is
// along that normal, so a positive depth goes out into the open (the piece joins the body: add) and a negative one goes into the material (cut). Known from the step alone, before the kernel answers, so a late, stale
// or failed answer cannot turn an add into a cut (it used to be worked out from whether the volume fell). Null for what the place does not say: a figure on a plane that is not a face of the body, a two-sided or
// mixed step; those are still told by the volume.
import type { Scene, Step } from "./scene.ts";
import { figuresOf, figureDepths } from "./scene.ts";

export function modeFromFace(scene: Scene, st: Step): "add" | "cut" | null {
  if (st.type !== "extrude" || Number(st.params.both ?? 0) === 1) return null;
  const signs = new Set<number>();
  const figs = figuresOf(st);
  const depths = figureDepths(st);
  for (let i = 0; i < figs.length; i++) {
    const plane = figs[i]!.outer.map((r) => scene.parts[r]).map((p) => (p && "plane" in p ? p.plane : null)).find((pl) => !!pl);
    const pl = plane ? scene.parts[plane] : undefined;
    if (!pl || pl.kind !== "plane" || !pl.onBody || !pl.body) return null; // (not a face of a body)
    if (Math.abs(depths[i]!) < 1e-9) return null;
    signs.add(Math.sign(depths[i]!));
  }
  return signs.size === 1 ? (signs.has(1) ? "add" : "cut") : null;
}
