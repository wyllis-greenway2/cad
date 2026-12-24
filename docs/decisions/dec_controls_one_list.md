---
id: dec_controls_one_list
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_3461, in_3462
date: 2026-12-24
depends_on:
  - dec_first_setup_presets: the presets set the middle button, the wheel and the keys that the list is made from; new kinds of setting there would have to enter the list
alternative_to:
---
# One list of controls, read by the app and by the lessons

The tutorial stays in step with the settings (`in_3461`) by one list of controls that both the app and the lessons read (`in_3462`, "Build it", on the proposal):

- one list says what to do for each action under the current settings;
- the lessons name actions, and the words, the instruction card's animation and the cursor are made from the list;
- numbers in lessons follow the person's units;
- a test guards against the two drifting apart.

## Rationale

The lessons had the gestures written into them, so a changed setting (SolidWorks' controls) left them teaching what no longer works. With one source there is nothing to keep in step by hand.

## As built (the AI's choices, not reviewed)

- The list is `app/src/interaction/bindings.ts`; `input/mouse.ts` and `input/scroll.ts` read its rules; the finger's gestures and the keys are checked against it by `app/test/bindings.test.ts` (written, not yet run).
- The scrolling setting is one value (`settings.input.scrollMode`); the recogniser had kept a second copy.
- With the middle button set to rotate, the lesson on turning the view teaches the middle drag first.
- A lesson is written once in the usual keys, a mouse and millimetres; `guide/said.ts` reads those as action names each time it is shown and says and draws them from the list, so default settings show the words as written.
- In inches a length to be typed is given with its unit ("40mm"), so the practice part keeps its sizes. The gear and ready-model boxes read plain millimetres in every unit system, so their numbers are left as written.
