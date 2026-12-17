// The last word of the guide (`dec_guide_never_silent`, `in_3028`): while the tutorial runs and lessons are left, it always says something. When no step of any lesson fits what the page shows (the solid is gone, a list tab the lessons do not know is open, a tool the step does not expect is in hand, a part the step points at is out of sight), this says what is wrong and the way back, from the facts only. It is not part of the order of teaching: `learn.ts` takes it only when `pick` finds nothing and the way out of a sketch is not what is needed.
import type { Facts } from "./facts.ts";
import { needOf } from "./fixtures.ts";
import type { Env, Lesson, Sequence } from "./lessons.ts";

const still: Lesson["demo"]["track"] = [[0, 120, 66], [1, 120, 66]];
const make = (id: string, title: string, say: string, keys: readonly string[]): Lesson => ({ id: "notice:" + id, name: "Notice", title, say, done: [], when: () => false, demo: { track: still, scene: { kind: "keys", keys } } });

/** the sequence a notice stands in (not one of the course: it is never learned or put away) */
export const NOTICE_SEQ: Sequence = { id: "notice", name: "Notice", steps: [], done: [], after: [] };
export const isNotice = (l: { id: string }): boolean => l.id.startsWith("notice:");

/**
 * What to say now. `left`: the sequences not learned or put away, in the order of teaching. Null only when none is left (the course is over: silence is right then).
 * The first that holds of: a tool or menu in the way; the part the next step points at is out of sight; the solid the next lessons stand on is gone; Redo has nothing to redo; and last, anything else (undo, or the bar).
 */
export function noticeFor(f: Facts, env: Env, left: readonly Sequence[], order: readonly string[]): Lesson | null {
  const next = left.find((q) => q.after.every((a) => !left.some((r) => r.id === a))) ?? left[0];
  if (!next) return null;
  const finger = env === "touch",
    undo = finger ? "the Undo button" : "Ctrl + Z",
    redo = finger ? "the Redo button" : "Ctrl + Y";
  if (f.tool !== null || f.ring.open)
    return make("away", "Put this away first", finger ? "Put the tool or menu away first (the cross at the bottom, or tap an empty spot); the lesson then continues." : "Press Esc to put the tool or menu away; the lesson then continues.", ["Esc"]);
  if (next.steps.some((s) => s.when(f)))
    return make("hidden", "Bring the part into view", finger ? "The lesson points at a part you cannot see now. Turn the view with one finger, or pinch to zoom, until the body is in sight." : "The lesson points at a part you cannot see now. Turn the view, move it or zoom until the body is in sight.", []);
  if ((f.pending || f.arrow) && f.pick.flat >= 1) return make("flatPull", "That pulls the top", "A flat face changes the height, not the diameter. Apply it or take it back, then click the curved side.", []);
  if (f.panel !== null) return make("panel", "Close the list first", "A list is open that this lesson does not use. Click its icon again to close it; the lesson then continues.", []);
  const fx = needOf(order, next.id)?.fixture;
  if ((fx === "body" || fx === "pair") && f.bodies === 0)
    return f.redoable
      ? make("bodyBack", "Your solid is gone", `The lessons that follow need the solid. Press ${redo} to bring it back, or draw a circle and pull it up again.`, ["Ctrl", "Y"])
      : make("bodyGone", "Make a solid first", "The lessons that follow need a solid: draw a circle and pull it up. Or drag the mark of the bar back to the start of that lesson.", []);
  if (next.id === "solid" && f.bodies >= 1) return make("solidHave", "You already have a solid", `This lesson makes one. Take back a step with ${undo} to make it again, or drag the mark of the bar past this lesson.`, ["Ctrl", "Z"]);
  if (next.id === "redo" && !f.redoable) return make("redoFirst", "Undo first", `Redo needs something taken back: press ${undo}, then ${redo}.`, ["Ctrl", "Z"]);
  return make("out", "This lesson cannot go on from here", `Take back a step with ${undo}, or drag the mark of the bar to pick a lesson up again.`, ["Ctrl", "Z"]);
}
