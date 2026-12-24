---
id: dec_feature_driven_dimensions
kind: decision
status: provisional
origin: ai-unreviewed
human_input: in_2689
date: 2026-12-13
depends_on:
  - dec_normal_cad_sketches: the sketch's dimensions, their look and the over-constrained refusal are that entry's; a driven dimension is a new state of them
alternative_to:
---
# Driven (reference) dimensions

**The AI's proposal from the walkthrough of `in_2689`; not approved, nothing built. It was put to the owner together with the projection of body edges as item F9; the owner's answers (`in_2703`, `in_2704`) speak only of the projection (`dec_feature_project_edges`), so this is not answered and stays provisional.** A sketch dimension can be marked driven: shown in brackets, following the sketch, not enforced by the solver; offered in place of a refusal when a new dimension would over-constrain.

What users of other programs expect, what `app/` has today, the pieces with their sizes, what it touches and the questions for the owner are in section 8 of `docs/reviews/migrant_walkthrough_2026-12-12_features.md`.

## Rationale

It is the standard answer to an over-constrained sketch in the testers' programs; the app's only answer today is to delete constraints. Recorded as provisional because production code needs an accepted entry behind it (`CLAUDE.md` rules 3 and 9); it waits for the owner's answers to the questions of that section.
