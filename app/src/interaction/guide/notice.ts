// The last word of the guide (`dec_guide_never_silent`, `in_3028`): while the tutorial runs and lessons are left, it always says something. When no step of any lesson fits what the page shows (the solid is gone, a list tab the lessons do not know is open, a tool the step does not expect is in hand, a part the step points at is out of sight), this says what is wrong and the way back, from the facts only. It is not part of the order of teaching: `learn.ts` takes it only when `pick` finds nothing and the way out of a sketch is not what is needed.
import type { Facts } from "./facts.ts";
import { settings } from "../../shared/settings.ts";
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
export function noticeFor(f: Facts, env: Env, left: readonly Sequence[], order: readonly string[], there: (l: Lesson) => boolean = () => true): Lesson | null {
  const next = left.find((q) => q.after.every((a) => !left.some((r) => r.id === a))) ?? left[0];
  if (!next) return null;
  const away = next.steps.some((s) => s.when(f) && there(s)); // (`there`: what the step points at exists, so it can be out of sight; a button that is not on the page or a circle that is no plain circle any more is not "bring it into view", `in_4151`)
  const finger = env === "touch",
    buttons = finger || env === "pen", // (the lessons of both say Undo and Redo as buttons)
    undo = buttons ? "the Undo button" : "Ctrl + Z",
    redo = buttons ? "the Redo button" : "Ctrl + Y",
    fitKey = settings.input.keys.fitAll?.[0],
    fit = fitKey ? fitKey.split("+").map((k) => k.charAt(0).toUpperCase() + k.slice(1)).join(" + ") : "";
  if (f.typing) return make("typing", "Type the number", finger ? "Type the number and tap Enter on the keypad; the lesson then continues." : "Type the number and press Enter, or press Esc to leave the field; the lesson then continues.", ["Enter"]);
  if (f.tool === "circle" && !f.sketching && f.circles === 0 && !f.pulled)
    return make("noPlane", "No plane to draw on", finger ? "The circle needs a plane to draw on, and none is under the finger in this view. Put the tool away (the cross at the bottom), turn the view from above, and begin again." : "The circle needs a plane to draw on, and none is under the pointer in this view. Press Esc, turn the view to look from above, and begin again.", ["Esc"]);
  if (f.panel === "sketches" && next.steps.some((s) => s.when(f)))
    return make("sketchGone", "The sketch is gone from this list", `The lesson is about the sketch's row, and there is none. Take it back with ${undo}, or draw a circle and pull it up again.`, ["Ctrl", "Z"]);
  if (next.id === "solid" && f.circles === 0 && f.bodies === 0) { // (the circle lesson put away: what a solid starts from is said before "put this away", for the tool and the ring are the way there, `in_3061`)
    const open = finger ? "press and hold an empty spot" : env === "pen" ? "side-button tap an empty spot" : "right-click an empty spot";
    return f.tool === "circle" ? make("drawFirst", "Draw a circle", "Click for the centre of the circle, then click for its size. Or type the diameter.", []) : f.ring.open ? make("drawFirst", "Draw a circle first", "Pick the pencil in the menu, then Circle, and click for the centre and for the size.", []) : make("drawFirst", "Draw a circle first", `The solid starts from a circle: ${open}, pick the pencil, then Circle, and click for the centre and for the size. Or drag the mark of the bar back to the circle lesson.`, []);
  }
  if (f.tool !== null || f.ring.open)
    return make("away", "Put this away first", finger ? "Put the tool or menu away first (the cross at the bottom, or tap an empty spot); the lesson then continues." : "Press Esc to put the tool or menu away; the lesson then continues.", ["Esc"]);
  if (away && f.bodies === 0 && f.circles === 0)
    return make("hiddenEmpty", "Bring the origin into view", finger ? "The place the lesson points at is out of sight. Tap the Z button at the bottom to look from above." : `The place the lesson points at is out of sight. Press ${(settings.input.keys.lookZ?.[0] ?? "z").toUpperCase()}, or the Z button at the bottom, to look from above.`, []);
  if (away)
    return make("hidden", "Bring the part into view", finger // (whole sentences, each translated as one)
      ? f.straight ? "The lesson points at a part you cannot see now. You look straight at it: drag the view up or down a good way to turn out of it (sideways only spins it flat; one of the two ways is shut at the pole), or pinch to zoom, until it is in sight." : "The lesson points at a part you cannot see now. Turn the view with one finger, or pinch to zoom, until it is in sight."
      : f.straight ? "The lesson points at a part you cannot see now. You look straight at it: drag the view up or down a good way to turn out of it (sideways only spins it flat; one of the two ways is shut at the pole), or zoom, until it is in sight." : fit ? `The lesson points at a part you cannot see now. Press ${fit} to fit the model in the window, or turn the view, move it or zoom until it is in sight.` : "The lesson points at a part you cannot see now. Turn the view, move it or zoom until it is in sight.", []);
  if ((f.pending || f.arrow) && (f.pick.flat >= 1 || f.flatPull)) return make("flatPull", "That pulls the top", "A flat face changes the height, not the diameter. Apply it or take it back, then click the curved side.", []);
  if (next.id === "history" && (f.panel === "history" || f.panel === "bodies")) return make("panel", "Click Sketches", "This lesson is about the sketches: click Sketches in the list.", []);
  if (f.panel !== null) return make("panel", "Close the list first", "A list is open that this lesson does not use. Click its icon again to close it; the lesson then continues.", []);
  const fx = needOf(order, next.id)?.fixture;
  if ((fx === "body" || fx === "pair") && f.bodies === 0)
    return f.redoable
      ? make("bodyBack", "Your solid is gone", `The lessons that follow need the solid. Press ${redo} to bring it back, or draw a circle and pull it up again.`, ["Ctrl", "Y"])
      : f.cursor > 0
        ? make("bodyGone", "Your solid is gone", `The lessons that follow need the solid. Press ${undo} to take the delete back, or draw a circle and pull it up again.`, ["Ctrl", "Z"])
        : make("bodyGone", "Make a solid first", "The lessons that follow need a solid: draw a circle and pull it up. Or drag the mark of the bar back to the start of that lesson.", []);
  if (next.id === "solid" && f.bodies >= 1) return make("solidHave", "You already have a solid", `This lesson makes one. Take back a step with ${undo} to make it again, or drag the mark of the bar past this lesson.`, ["Ctrl", "Z"]);
  if (next.id === "redo" && !f.redoable) return make("redoFirst", "Undo first", `Redo needs something taken back: press ${undo}, then ${redo}.`, ["Ctrl", "Z"]);
  if (f.cursor === 0 && f.redoable) return make("out", "This lesson cannot go on from here", `Nothing is left to take back. Press ${redo} to bring a step back, or drag the mark of the bar to pick a lesson up again.`, ["Ctrl", "Y"]);
  if (f.cursor === 0) return make("out", "This lesson cannot go on from here", "Nothing is made yet to take back: drag the mark of the bar to pick a lesson up again.", []);
  return make("out", "This lesson cannot go on from here", `Take back a step with ${undo}, or drag the mark of the bar to pick a lesson up again.`, ["Ctrl", "Z"]);
}

/** the last word of a mini lesson when no step fits the page: what is in the way, or how to start the part again */
export function stuckFor(f: Facts, env: Env): Lesson {
  const finger = env === "touch";
  if (f.bar !== null || f.ring.open) return make("away", "Put this away first", finger ? "Put the tool or menu away first (the cross at the bottom, or tap an empty spot); the lesson then continues." : "Press Esc to put the tool or menu away; the lesson then continues.", ["Esc"]);
  return make("again", "Start this part again", "Drag the mark of the bar at the top to start this part again.", []);
}
