---
id: dec_feature_project_edges
kind: decision
status: provisional
origin: ai-unreviewed
human_input: in_2689
date: 2026-12-13
depends_on:
  - dec_body_edge_pieces: that entry chose independent copies of body edges for regions; a tied projection is the other choice and would reopen it
  - dec_no_sketch_isolation: body corners and lines are already outside anchors of a sketch's solve by that entry; a projected edge is such an anchor made visible and usable in a profile
alternative_to:
---
# Body edges projected into a sketch

**The AI's proposal from the walkthrough of `in_2689`; not approved, nothing built.** A Project entry: picked body edges become parts of the open sketch tied to the edge's lasting name, redrawn when the body changes, usable in a profile, not draggable. Today a face's edges can only be copied, and the copy does not follow.

What users of other programs expect, what `app/` has today, the pieces with their sizes, what it touches and the questions for the owner are in section 9 of `docs/reviews/migrant_walkthrough_2026-12-12_features.md`.

## Rationale

Asked for by the toolmaker tester, and it may also answer a deferred finding about a flange sketch that cannot be edited. Recorded as provisional because production code needs an accepted entry behind it (`CLAUDE.md` rules 3 and 9); it waits for the owner's answers to the questions of that section.
