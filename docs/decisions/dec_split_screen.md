---
id: dec_split_screen
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_3425, in_3427
date: 2026-12-24
depends_on:
  - dec_splitter_auto_and_manual: the screen writes its cuts into the step, and a rebuild never plans them again
  - dec_manufacturing_version: the pieces are copies and the body they are cut from is left as it is
alternative_to:
---
# The Split and key part screen

The human's design: under Fabricate, a view of its own showing only a copy of the part; give the largest piece size; it cuts automatically and shows the pieces exploded with the keys where they join. Built (`interaction/splitscreen.ts`, `ui/splitpanel.ts`, the grid mode of the `split` kernel op): ⋯, Fabricate, **Split and key part**. A width, depth and height (starting 220, 220, 250 mm) give even straight cuts along X, Y and Z, which can be typed over; **loose dowels** (5 mm, 6 mm into each side, 0.2 mm clearance, up to two on a shared face, smaller on a thin part) with their holes; the gap between pieces; a fit count; Done, Cancel, Export pieces. The History pencil reopens it.

The AI's own choices within it, not yet the human's: three sizes rather than one; loose dowels as the first key; the dowel numbers; the pieces staying in the model beside the part after Done.

**Not built:** angled cuts, choosing the printing direction, dragging cuts or keys in the view, other joint types, printer presets, a fit margin.

## Rationale

It follows the flow the human described (`in_3425`) with the smallest geometry that shows pieces and keys.
