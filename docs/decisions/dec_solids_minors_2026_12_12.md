---
id: dec_solids_minors_2026_12_12
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_2649
date: 2026-12-12
depends_on:
  - dec_touch_minors_2026_12_12: the same walkthrough, the next area
---
# The solids minors of the walkthrough

The human asked for the next area (`in_2649`); the AI took solids (it can make wrong geometry). Built (read and compiled, not run in a page):

- **A number that makes nothing is said (`solids-invalid-numbers-ignored-silently`):** Enter on an operation with a typed 0 (extrude, push pull, scale, revolve) leaves it open with "nothing is made: ..." and the reason. A revolve past 360 is not changed (it goes on round by design); the huge and tiny distances are not limited.
- **A right click on a part, then an operation (`solids-right-click-does-not-take-the-face`):** with nothing selected, the part the ring was opened on is taken when the operation can start from it.
- **The dot at the origin with a tool on (`solids-origin-click-hides-axes`):** with a sketch tool, an operation or a waiting pick, the dot lets the click through to the view (it was taking the click and hiding the axes). The way back for the axes is in the View ring (`dec_touch_minors_2026_12_12`).

**Not changed, and why:** `solids-fillet-silently-degrades-on-edit` (said now by the note of `dec_failed_round_leaves_the_rest`, `in_2634`); `solids-push-through-flips-body` (a push past the other face puts the body on the other side: no notice built, and whether it should stop or flip is for the human); `solids-number-meaning-not-shown` and `solids-edge-length-field-next-to-fillet-arrow` (what number a field means: needs a look at the chip); `solids-handles-and-origin-marks-overlap` (polish); `solids-no-tool-shortcuts` (the README lists E F M T K that do nothing; letter keys are "to be chosen later", `in_131`); `solids-holes-are-anonymous-revolves` (a Hole step with its own name is a feature, not a fix).

## Rationale
A silent no-op, an ignored right click and a dot that ate the click are all a user doing the plain thing and being told nothing.
