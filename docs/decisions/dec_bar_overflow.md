---
id: dec_bar_overflow
kind: decision
status: provisional
origin: ai-proposed-human-approved
human_input: in_2949
date: 2026-12-16
depends_on:
  - dec_touch_targets: the buttons keep their 44 px on a finger; what does not fit goes behind a button, it is not made smaller
alternative_to:
---
# The bottom bar never spills: what does not fit goes behind "…"

The bar at the bottom of the page (`ui/toolchip.ts`) never runs off the page and never squeezes a control to nothing. When its controls do not fit the width, the least wanted ones leave it, one by one, and stand in a row above the bar that a "…" button at the bar's end opens and shuts. The sketch's name is a control of the bar like the others (it used to stand over it). A guide step that points at a control that is behind "…" points at the "…" first.

**Priority.** Each control has a starting priority (higher stays): Exit sketch 100, the operation's options 80, the cross section 60, Normal to 55, Offset plane 50, the check 30, the cross 30, the sketch's name 20 (the owner: "the sketch name, the check mark and cancel icons as lower priority", because a person has other ways to apply, cancel and rename). A press of a control is counted (`ui/baruse.ts`) and lifts its priority by up to 40 by its share of all the presses, once there are 30 presses; the counts are read when the page opens, so the bar does not shuffle under a finger.

**Where the counts live.** On this device. The owner's wish is counts of all users, so that a new person meets what most people expect; there is no server to gather them, and nothing is sent from the page. `SHARED` in `baruse.ts` is where such counts would go, put in at build time. Whether a gathering service is wanted (and what the people who use the app are told about it) is for the owner to say.

**Other changes of `in_2949`** (the keypad and the phone's keys): with the keypad up, the bottom bar and the row of X Y Z, Undo, Redo and the keys are hidden; the keypad of a box that takes sums has two pages (numbers; units, "/", brackets, plus, minus, times, `abc`), the 0 is a regular key with the minus to its left, Backspace is under the swap key at the upper right; the right-hand key of the phone's row is a trash (Delete) where Ctrl was (Ctrl's "take out" rectangle has no key on a phone now); a value bubble has no ± of its own, the keypad's ± is the one.

## Rationale

The bar held a name, a tool's controls, the operation's options and Exit sketch in one row on a 390 px screen: the name was clipped to a letter, the tool's controls were drawn over it and Exit sketch ran off the page. Hiding a control behind one button, least wanted first, keeps the page whole at any width, and press counts settle the order by use rather than by the AI's guess.
