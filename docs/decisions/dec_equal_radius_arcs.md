---
id: dec_equal_radius_arcs
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_3434
date: 2026-12-24
---
# Equal radius works on arcs

Equal radius is offered and solved for any two of: circle, arc, round edge of a body. Of two arcs, **Equal** means the radius;
Equal length (of the chords) is no longer offered for two arcs. A sketch saved with it keeps it.

## Rationale

Stage 0 of `docs/photo_to_sketch_plan.md` (`prototypes/photo-solve`) found that four matched corner arcs came apart after one edit:
the solver took Equal radius for two circles only. The AI proposed adding it (after `in_3429`) and the human approved. That two
arcs no longer offer equal chord length is the AI's choice made while building it: not asked, to be said to the owner.
