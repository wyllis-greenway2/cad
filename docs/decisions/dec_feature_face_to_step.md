---
id: dec_feature_face_to_step
kind: decision
status: provisional
origin: ai-unreviewed
human_input: in_2689
date: 2026-12-13
depends_on:
  - dec_face_edit_by_step: the step a face belongs to is found by that entry's mapping from a face to its step; if that mapping changes, what lights changes
  - dec_history_navigation: the lit row is that entry's chosen step, which Delete acts on; lighting a row from a face click must not change what Delete does without the owner saying so
alternative_to:
---
# A face finds the step that made it

**The AI's proposal from the walkthrough of `in_2689`; not approved, nothing built.** Selecting one face or edge of a body lights the History row of the step that made it and scrolls it into view; with the list closed, the selection offers "Edit the step that made this".

What users of other programs expect, what `app/` has today, the pieces with their sizes, what it touches and the questions for the owner are in section 2 of `docs/reviews/migrant_walkthrough_2026-12-12_features.md`.

## Rationale

The row-to-parts direction exists; the face-to-row direction is wiring of functions that exist, and it is how a person finds their way in a model. Recorded as provisional because production code needs an accepted entry behind it (`CLAUDE.md` rules 3 and 9); it waits for the owner's answers to the questions of that section.
