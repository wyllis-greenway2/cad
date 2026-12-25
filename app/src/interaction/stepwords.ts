// What a step that could not be made says, in the words of the person and not of the kernel (`history-broken-step-message-and-cascade`, `in_2598`).
import type { History } from "../operation/history.ts";
import type { Scene } from "../operation/scene.ts";
import { stepRowName } from "./panels.ts";

const LOST_EDGE = "an edge this step works on is not on the body any more";
const LOST_FACE = "a face this step works on cannot be found on the body any more";
const DIVIDED_AGAIN = "a cut added earlier in the history divided this face again: choose the face again"; // (the kernel's own words, `interpreter.mjs`)
const DIVIDED = "a cut added earlier in the history divided this face again"; // (as said where nothing can be chosen: `brokenError` adds what to do)

/** `plainError` for a step that stands broken, on its row and when the row is chosen: a lost edge or face also says how to put it right. */
export function brokenError(why: string | undefined, /** the step's row offers Pick again (`canRepick`) */ again = false, /** names the step this one waits for */ scene?: Scene): string | undefined {
  const said = plainError(why, scene);
  if (said === LOST_EDGE) return again ? "an edge this step works on is not on the body any more (an earlier step changed it): press Pick again, or change the earlier step back" : "an edge this step works on is not on the body any more (an earlier step changed it): delete this step and make it again, or change the earlier step back";
  if (said === LOST_FACE) return again ? "a face this step works on cannot be found on the body any more (an earlier step changed it): press Pick again, or change the earlier step back" : "a face this step works on cannot be found on the body any more (an earlier step changed it): delete this step and make it again, or change the earlier step back";
  if (said === DIVIDED) return again ? "a cut added earlier in the history divided this face again: press Pick again to choose the face" : "a cut added earlier in the history divided this face again: delete this step and make it again";
  return said;
}

/**
 * The words of a step the model is built on without (`dec_skip_broken_step`, `outcome.passed`): on its row (`skippedRow`), and by its name in the bar and when its row is chosen (`skippedNamed`); `undo` when the
 * change that did it has just been made. And what a file made from the model says of every step that is not in it (`leftOutOfFile`), so it is never silent.
 */
export const skippedRow = (why: string, scene?: Scene): string => `skipped, the model is built without this step: ${plainError(why, scene)}. Delete this row, or change the earlier step back`;
export function skippedNamed(scene: Scene, ids: readonly string[], why: string, undo = false): string {
  const names = ids.map((id) => stepRowName(scene, id)).join(", "), said = plainError(why, scene);
  return undo ? `skipped, the model is built without ${names}: ${said}; undo takes the change back` : `skipped, the model is built without ${names}: ${said}`;
}
export function leftOutOfFile(scene: Scene, outcome: { errors: Record<string, string>; skipped?: Record<string, string> }): string | null {
  const out = new Set([...Object.keys(outcome.errors), ...Object.keys(outcome.skipped ?? {})]);
  const names = scene.steps.filter((st) => out.has(st.id)).map((st) => stepRowName(scene, st.id));
  return names.length ? `this file is made without the steps that could not be built: ${[...new Set(names)].join(", ")}` : null;
}
/** The message of a file made, with what is not in it put first: on a finger a long line shows its first sentence only (`ui/longhint.ts`), and the warning is not to be the part behind "more". */
export const withLeftOut = (made: string, without: string | null): string => (without ? `${without}. Also: ${made}` : made);

/** The kernel's own words for why a step failed, put plainly; what it does not know is left as it is. */
export function plainError(why: string | undefined, /** names the step a waiting one waits for: without it, or where it is not found, no name is said (never an id) */ scene?: Scene): string | undefined {
  if (why === undefined) return why;
  if (why === DIVIDED_AGAIN) return DIVIDED;
  if (/is not an edge of the body any more|line not found/.test(why)) return LOST_EDGE; // (no advice here: a refused change has nothing to put right, and a step left out is given its own; `brokenError` adds it)
  if (/face not found \(/.test(why)) return LOST_FACE; // (flat, round or any face: the kernel's words carry the step's own ids, or say only that the model changed)
  const up = /^upstream (\S+) failed$/.exec(why);
  if (up) {
    const op = up[1]!; // (the kernel names its own op: `s_003`, `x_s_003`, `s_s_003_f0`, a repeat's copy `x_s_003_r1`)
    const st = scene?.steps.find((x) => op === x.id || [`x_${x.id}`, `s_${x.id}`].some((k) => op === k || op.startsWith(`${k}_`) || op.startsWith(`${k}.`)));
    return st ? `waits for the step before it that could not be made (${stepRowName(scene!, st.id)}): put that one right and this one is made again` : "waits for the step before it that could not be made: put that one right and this one is made again";
  }
  if (/invalid solid/i.test(why)) return "the shape it would make is not a solid: parts of it touch or cross each other"; // (the kernel's own words said nothing to the person, `in_2689`, `change-kernel-words-on-refused-sketch-edit`)
  return why;
}

/** Whether the edges or the faces of a step can be picked anew (`repick.ts`): a round, a chamfer, a push / pull, a split or a hollow with faces, with the history at its end. The sentences that say so ask this. A sketch or a gear on a face is asked by `repickplace.ts`. */
export function canRepick(h: History, id: string): boolean {
  const st = h.scene.steps.find((x) => x.id === id);
  if (!st || h.inserting || h.cursor < h.commands.length || st.suppressed || st.params.gear !== undefined) return false;
  return st.type === "edgeMod" || (st.type === "split" && st.params.xs === undefined) || (st.type === "hollow" && st.params.mode !== "closed") || (st.type === "pushPull" && Number(st.params.cmove) !== 1); // (not a wall the Mover carried sideways: that is a move)
}
