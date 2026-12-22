// Words that suit the device (`in_2808`, `in_2809` item 4): one place (`shared/words.ts`) says an instruction in the words of the device in use. A mouse keeps its words byte for byte (the default device, which every test sees);
// a finger says tap, press and hold, the check, the cross, Undo and the Repeat ring where the mouse says click, right click, Enter, Esc, Ctrl+Z and Ctrl+V. Written to be run later in a testing session.
import test from "node:test";
import assert from "node:assert/strict";
import { VERBS, verb, say, device, isTouch, setDevice, forDevice, touchWords } from "../src/shared/words.ts";

/** Mouse words as the app writes them today, and what a finger says of each. */
const PAIRS: [string, string][] = [
  ["Click it now (Esc to leave)", "Tap it now (the cross leaves)"],
  ["x: Enter or a right click makes it, Esc gives it up", "x: the pulsing button makes it, the cross gives it up"],
  ["Gap for \"a\": 3 mm. Enter sets it, Esc gives it up", "Gap for \"a\": 3 mm. The pulsing button sets it, the cross gives it up"],
  ["type the number of copies and press Enter", "type the number of copies and tap the pulsing button"],
  ["click a second thing to measure to, or press Enter (or click empty space) for this one's own size", "tap a second thing to measure to, or tap the pulsing button (or tap empty space) for this one's own size"],
  ["Sweep: shape and 3 paths picked. Press the pulsing button or Enter for the options (click more path lines to lengthen it)", "Sweep: shape and 3 paths picked. Press the pulsing button for the options (tap more path lines to lengthen it)"],
  ["Intersect: Enter or the pulsing button makes it (Esc to leave)", "Intersect: the pulsing button makes it (the cross leaves)"],
  ["Project: finish what is open first (Enter or Esc)", "Project: finish what is open first (the pulsing button or the cross)"],
  ["apply it (Enter) or leave it (Esc) before Redo", "apply it (the pulsing button) or leave it (the cross) before Redo"],
  ["the sketch is deleted: Ctrl+Z brings it back", "the sketch is deleted: Undo brings it back"],
  ["joined into one: Ctrl+Z undoes it", "joined into one: Undo takes it back"],
  ["copied: Ctrl+V pastes it beside the original", "copied: Paste in the Repeat ring pastes it beside the original"],
  ["nothing is copied: select something and press Ctrl+C", "nothing is copied: select something and choose Copy in the Repeat ring"],
  ["select something to delete, or right click on it", "select something to delete, or press and hold on it"],
  ["select a plane or a face, or right-click on one, to sketch on", "select a plane or a face, or press and hold on one, to sketch on"],
  ["Right click opens the ring", "Press and hold opens the ring"],
  ["Double click to rename", "Double tap to rename"],
  ["select the body (double-click it) or a face", "select the body (double tap it) or a face"],
  ["put where you clicked, standing on that point", "put where you tapped, standing on that point"],
  ["working out the wheel… (Esc cancels)", "working out the wheel…"],
  ["Back to the assembled view (Esc)", "Back to the assembled view (the cross)"],
  ["Apply (Enter or right click)", "Apply (the pulsing button)"],
  ["the exploded view: the cross on its bar, or Esc, goes back", "the exploded view: the cross on its bar, goes back"],
  ["the first along the face that is lit, the second along the other (Tab goes between them)", "the first along the face that is lit, the second along the other"],
];
/** Words that name a key or a mouse action with no control on a touch screen: they are left as they are. */
const KEPT = ["select all the copies of that repeat (Shift + click)", "a Shift with a letter types a number"];

test("the default device is the mouse: every text comes back byte for byte, and say() gives the mouse's", () => {
  assert.equal(device(), "mouse");
  assert.equal(isTouch(), false);
  for (const [mouse] of PAIRS) assert.equal(forDevice(mouse), mouse);
  assert.equal(say("click", "tap"), "click");
  assert.equal(verb("click"), "click");
  assert.equal(forDevice(""), "");
});

test("a finger says tap, press and hold, the check, the cross, Undo and Paste in the Repeat ring (`in_2809` item 4)", () => {
  try {
    setDevice("touch");
    assert.equal(isTouch(), true);
    for (const [mouse, touch] of PAIRS) assert.equal(forDevice(mouse), touch, mouse);
    assert.equal(say("click", "tap"), "tap");
    assert.equal(verb("rightClick"), "press and hold");
  } finally { setDevice("mouse"); }
});

test("a pen keeps the mouse words, the same choice the frame and the chips make", () => {
  try { setDevice("pen"); assert.equal(isTouch(), false); assert.equal(forDevice("click it (Esc to leave)"), "click it (Esc to leave)"); } finally { setDevice("mouse"); }
});

test("the table of verbs", () => {
  assert.deepEqual(VERBS.click, { mouse: "click", touch: "tap" });
  assert.deepEqual(VERBS.rightClick, { mouse: "right click", touch: "press and hold" });
  assert.deepEqual(VERBS.doubleClick, { mouse: "double click", touch: "double tap" });
  assert.deepEqual(VERBS.enter, { mouse: "Enter", touch: "the pulsing button" });
  assert.deepEqual(VERBS.esc, { mouse: "Esc", touch: "the cross" });
  assert.deepEqual(VERBS.undo, { mouse: "Ctrl+Z", touch: "Undo" });
  assert.deepEqual(VERBS.paste, { mouse: "Ctrl+V", touch: "Paste in the Repeat ring" });
  assert.equal(verb("click", true), "tap");
  assert.equal(verb("click", false), "click");
});

test("touchWords is always a finger's, says a text only once, and leaves a key with no control on the screen alone", () => {
  for (const [mouse, touch] of PAIRS) assert.equal(touchWords(touch), touch, `said twice: ${mouse}`);
  for (const text of KEPT) assert.equal(touchWords(text), text);
  assert.equal(touchWords("nothing to change here"), "nothing to change here");
});
