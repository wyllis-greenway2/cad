---
id: dec_split_screen
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_3425, in_3427, in_3453, in_3457
date: 2026-12-24
depends_on:
  - dec_splitter_auto_and_manual: the screen writes its cuts into its record, and a rebuild never plans them again
  - dec_drawings: the screen is a mode of its own made the way the drawing is
  - dec_manufacturing_version: the pieces are copies and the body they are cut from is left as it is
alternative_to:
---
# The Split and key part screen

The human's design: under Fabricate, a view of its own showing only a copy of the part; give the largest piece size; it cuts automatically and shows the pieces exploded with the keys where they join. Built (`interaction/splitscreen.ts`, `ui/splitpanel.ts`, the grid mode of the `split` kernel op): ⋯, Fabricate, **Split and key part**. A width, depth and height (starting 220, 220, 250 mm) give even straight cuts along X, Y and Z, which can be typed over; **loose dowels** (5 mm, 6 mm into each side, 0.2 mm clearance, up to two on a shared face, smaller on a thin part) with their holes; the gap between pieces; a fit count; Export pieces.

**A mode of its own, as a drawing is** (the last input): a **Back to modeling** button in the bottom bar; no ground, origin or model; the corner icon and the panel's cross show and put away the panel; Esc does not leave. **Its work is apart from the model:** a split is kept in `Scene.splits` (`addSplit`, `setSplit`, `updateSplit`), never a step of the model; Undo and Redo on the screen reach only these. A split keeps **the model as it was** when made or last updated, so the pieces stay until asked: when the model has changed, the bottom line says so with **Update split**, which keeps the typed cuts. (A drawing remakes its views by itself on entry and offers only for a change made while it is open; the split offers in both cases, as the input asks.)

**Typed values wait for Apply** (or Enter); nothing is worked out while typing. **It starts with one cut in the middle of each side**, eight pieces, more where the halves would not fit; a side under 20 mm is not halved. At most 512 pieces (a guard against a slip in typing).

The AI's own choices within it, not yet the human's: three sizes rather than one; loose dowels as the first key; the dowel numbers; one split for each body; the kept copy of the model, which makes the project file larger (much larger for a big imported mesh).

**Not built:** angled cuts, choosing the printing direction, dragging cuts or keys in the view, other joint types, printer presets, a fit margin.

## Rationale

It follows the flow the human described (`in_3425`) with the smallest geometry that shows pieces and keys.
