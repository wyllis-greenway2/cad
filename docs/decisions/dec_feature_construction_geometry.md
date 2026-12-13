---
id: dec_feature_construction_geometry
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_2689, in_2703, in_2704
date: 2026-12-13
depends_on:
  - dec_normal_cad_sketches: it is one more piece of sketches as usual CAD programs have them; that entry's staged plan and its rules for what a sketch shows decide where the toggle and the look go
  - dec_sketch_whole_after_extrude: what an extrude takes from a sketch is decided there; construction parts are the first drawn parts an extrude never takes
alternative_to:
---
# Construction geometry in a sketch

**Proposed by the AI from the walkthrough of `in_2689` (section 6 of `docs/reviews/migrant_walkthrough_2026-12-12_features.md`). The owner asked what it is (`in_2703`: "F4 what are construction lines? dashed lines for reference but don't contribute to an enclosed sketch? Do cad users expect this?") and then approved it (`in_2704`: "F4 okay approved.").**

**Decided.** A drawn line, arc or circle can be switched to construction: it is saved, drawn dashed, and used by the solver, the snaps and the constraints as before, and it is left out of regions, so out of every profile and export.

**Not settled:** where the switch is (a button on the sketch's bar, a ring item, a key) and how a construction part is told from the other dashed lines the app draws. The section's questions were not answered one by one; the switch is to be on the screen first, with no new key unless the owner asks for one.

**Not built (2026-12-13).**

## Rationale

Centring by a diagonal or a centre line is the usual habit in every program the testers came from, and today the line splits the profile.
