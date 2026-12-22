// The history lesson goes to the Bodies and Sketches lists twice (`in_3153`): the body is hidden, the sketch looked at, the body shown again. The page looks the same on the way out as on the way back
// (body shown, sketch put away), so how far it has come is remembered here, from what the page has been through. Pure.
import type { Facts } from "./facts.ts";

export interface Pass {
  /** a sketch has been shown while the body was hidden */ sketchSeen: boolean;
  /** and put away again, the body still hidden */ sketchPutAway: boolean;
  /** after that, the body was shown again */ bodyShownAgain: boolean;
}
export const PASS_NONE: Pass = { sketchSeen: false, sketchPutAway: false, bodyShownAgain: false };

export function passSet(p: Pass, f: Pick<Facts, "steps" | "hiddenBodies" | "shown">): Pass {
  if (!f.steps.some((s) => s.kind === "extrude")) return PASS_NONE;
  const sketchSeen = p.sketchSeen || (f.shown && f.hiddenBodies > 0),
    sketchPutAway = p.sketchPutAway || (p.sketchSeen && !f.shown && f.hiddenBodies > 0),
    bodyShownAgain = p.bodyShownAgain || (p.sketchPutAway && f.hiddenBodies === 0);
  return sketchSeen === p.sketchSeen && sketchPutAway === p.sketchPutAway && bodyShownAgain === p.bodyShownAgain ? p : { sketchSeen, sketchPutAway, bodyShownAgain };
}
