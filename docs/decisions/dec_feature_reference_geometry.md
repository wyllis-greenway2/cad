---
id: dec_feature_reference_geometry
kind: decision
status: provisional
origin: ai-unreviewed
human_input: in_2689
date: 2026-12-13
depends_on:
  - q_sketch_planes: whether an inserted plane is a new kind of part and how it is drawn and moved decides what a referenced plane is built on
  - dec_stable_reference_mechanism: a plane or axis by reference finds its face and edge again by the lasting names of that entry
alternative_to:
---
# Reference planes by reference, a work axis, a work point

**The AI's proposal from the walkthrough of `in_2689`; not approved, nothing built.** Only what `q_sketch_planes` does not ask: a plane defined by references (at an angle to a face about an edge, through three points, midway between two faces) that follows them, a work axis and a work point as parts. The hand-placed inserted plane stays with that question and is to be answered first.

What users of other programs expect, what `app/` has today, the pieces with their sizes, what it touches and the questions for the owner are in section 7 of `docs/reviews/migrant_walkthrough_2026-12-12_features.md`.

## Rationale

A wish list from one tester; a hand-placed plane covers most of it, so the referenced kinds wait for the owner to say which are wanted. Recorded as provisional because production code needs an accepted entry behind it (`CLAUDE.md` rules 3 and 9); it waits for the owner's answers to the questions of that section.
