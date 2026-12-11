---
id: dec_touch_targets
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_2631
date: 2026-12-11
depends_on:
  - dec_ui_unification: the round button and the number pill are the two shapes everything is made of, so one rule in them reaches every control
---
# With a finger, what is pressed is 44 px

**What is built (`in_2631`, `touch-hit-targets-too-small`, `touch-stuck-handle-drag`):** when the pointer is coarse (`matchMedia("(pointer: coarse)")`, a phone or tablet), every live round button is at least 44 px (`roundButton`, `ui/look.ts`; a mark that is only shown keeps its size), the ring's bubbles are 44 px, the History, ⋯, X, Y, Z, Undo and Redo buttons are 44 px, a pill's choices have taller padding, a number bubble is 40 px with its field filling it, and the history bar is 28 px tall. The desktop sizes are unchanged. A second finger landing during a drag of an arrow or ring (or an orbit), and a cancelled touch, end the drag (`dragEnd`), so the next one-finger drag orbits.

**Not built:** the lock toggle, the sign key, the origin dot and the constraint badge keep their sizes; `touch-no-onboarding-empty-start` and `firstrun-01` (a new person with nothing to go on) are left to the learn guide (`dec_learn_guide`), which asks how the person works and teaches the long press.

## Rationale

A finger covers about 44 px; targets of 17 to 34 px with 6 px gaps are hit by mistake. Keeping the sizes of the mouse unchanged and raising them in the two shapes everything is built from makes the change small and the same everywhere.
