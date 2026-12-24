---
id: dec_feature_reference_geometry
kind: decision
status: provisional
origin: ai-unreviewed
human_input: in_2689, in_2703, in_2704
date: 2026-12-13
depends_on:
  - q_sketch_planes: what a plane for a sketch on a curve is built on is still asked there; a plane by reference would be built on the same part
  - dec_stable_reference_mechanism: a plane or axis by reference finds its face and edge again by the lasting names of that entry
  - dec_sheet_planes: the owner's answer is that the cross section plane (a sheet) is the app's reference plane; a plane by reference would be a sheet placed by references
alternative_to:
---
# Reference planes by reference, a work axis, a work point

**The AI's proposal from the walkthrough of `in_2689` (section 7 of `docs/reviews/migrant_walkthrough_2026-12-12_features.md`, item F10). Not approved as proposed, and nothing of it as proposed is built. What the owner asked for in its place, the cross section plane as the reference plane, is built (2026-12-13, not run; `dec_sheet_planes`).**

**The owner's answer.** `in_2703`: "F10 I dont understand what this is." `in_2704`: "F10 yes we already have this too, they are called cross section planes, we just need to make it so there cutting is turned on and off and you can sketch on them after clicking to select them (by clicking their border edge),"

So the reference plane is the cross section plane the app has, and what was to be built, and has been, is recorded there (`dec_sheet_planes`, "The cross section plane is the reference plane"): its cutting switched on and off, and sketching on it after selecting it by its border.

**What stays proposed here, not answered:** a plane defined by references that follows them (at an angle to a face about an edge, through three points, midway between two faces), a work axis and a work point as parts. The owner's answer does not speak of these. They are not built, and are put to the owner again only if a need for them shows.

## Rationale

A wish list from one tester. The owner's answer is that the plane the app has covers it; a hand-placed cross section plane does cover most of the list, so the referenced kinds wait.
