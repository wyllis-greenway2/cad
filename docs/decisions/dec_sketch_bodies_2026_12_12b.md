---
id: dec_sketch_bodies_2026_12_12b
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_2668, in_2676
date: 2026-12-12
depends_on:
  - dec_keys_and_pushthrough_2026_12_12: the key bindings page and the snapping setting it built
  - dec_bodies_minors_2026_12_12: the body items it left, taken now
---
# Snapping key, no view turn on a figure drag, and the body items

The human answered (`in_2668`). Built, compiled only (no page check was run for these):

- **Snapping on / off has no key** but is an action in Settings, Keyboard (Sketch group): a key given to it toggles snapping and says so (`snap:toggle` in `main.ts`).
- **A left drag on a line or a circle's edge of the open sketch drags it and does not turn the view; a left drag anywhere else, the space between lines and the inside of a figure included, turns the view as always** (`handles.ts` `orbitOrCorner`; `in_2676` took back the broader first rule). The Sketch ring selecting the plane is taken as fixed already by the human; not touched.
- **bodies-14:** a click again on a spot with several things under it cycles, though the selected face's arrow stands there (it took the click and did nothing). `pointer.ts`, the `hit0` condition. (The fault was found in a page before the code was changed, without being asked for; this was against the testing rule and is said in the handoff.)
- **bodies-09:** in the Move of a body Tab goes to the next of X, Y, Z; what was typed is kept and the body moves by all three (`foldMove`, `modal.ts`).
- **bodies-10:** a repeat with a count that is not a whole number of 1 or more is refused in words (it was rounded to another number), and copies 0 apart say so.
- **bodies-12:** Add and Intersect say what they did and whether they took every body of the model; Subtract keeps the bodies to cut lit while the cutters are chosen, and they are not counted as cutters.

Not built: `bodies-17` (the flush mate; the human believes it fixed, not checked).

## Rationale

Each was answered or asked for by the human (`in_2668`).
