// What is said of a mate whose face is lost or not sure (`dec_stable_references`: never silently), in one place: the constraint list, the mate's bubble and the message after a change.
import type { MateState } from "../operation/mates.ts";

export const MATE_LOST = "A mate lost its face: pick it again";
export const MATE_UNSURE = "A mate may be on the wrong face: check it";
/** Why this mate is lost or unsure, for its row; null when it is neither. */
export function mateDoubtWords(m: MateState): string | null {
  if (m.state === "lost") return m.why === "body" ? "its face is on another body now: pick it again" : "its face is gone: pick it again";
  return m.unsure ? "it may be on the wrong face" : null;
}
