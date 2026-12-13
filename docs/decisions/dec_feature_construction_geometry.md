---
id: dec_feature_construction_geometry
kind: decision
status: provisional
origin: ai-unreviewed
human_input: in_2689
date: 2026-12-13
depends_on:
  - dec_normal_cad_sketches: it is one more piece of sketches as usual CAD programs have them; that entry's staged plan and its rules for what a sketch shows decide where the toggle and the look go
  - dec_sketch_whole_after_extrude: what an extrude takes from a sketch is decided there; construction parts are the first drawn parts an extrude never takes
alternative_to:
---
# Construction geometry in a sketch

**The AI's proposal from the walkthrough of `in_2689`; not approved, nothing built.** A drawn line, arc or circle can be switched to construction: saved, drawn dashed, used by the solver, snaps and constraints as before, left out of regions and so out of every profile and export.

What users of other programs expect, what `app/` has today, the pieces with their sizes, what it touches and the questions for the owner are in section 6 of `docs/reviews/migrant_walkthrough_2026-12-12_features.md`.

## Rationale

Centring by a diagonal or a centre line is the usual habit in every program the testers came from, and today the line splits the profile. Recorded as provisional because production code needs an accepted entry behind it (`CLAUDE.md` rules 3 and 9); it waits for the owner's answers to the questions of that section.
