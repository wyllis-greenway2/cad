---
id: dec_feature_face_to_step
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_2689, in_2703
date: 2026-12-13
depends_on:
  - dec_face_edit_by_step: the step a face belongs to is found by that entry's mapping from a face to its step; if that mapping changes, what lights changes
  - dec_history_navigation: the lit row is that entry's chosen step, which Delete acts on; lighting a row from a face click must not change what Delete does without the owner saying so
alternative_to:
---
# A face finds the step that made it

**Proposed by the AI from the walkthrough of `in_2689` (section 2 of `docs/reviews/migrant_walkthrough_2026-12-12_features.md`); approved by the owner (`in_2703`: "F2 sure").**

**Decided.** Selecting one face or edge of a body lights the History row of the step that made it and scrolls it into view. With the list closed, the selection offers "Edit the step that made this" (an offer, nothing is opened by itself).

**Not settled (the section's two questions were not answered):** whether a row lit this way is only shown, so that Delete still acts on the face's body as it does now, or becomes the chosen step that Delete takes; whether the step's name also shows while the list is closed. Until the owner says, the row is only shown and Delete does what it does today.

**Not built (2026-12-13).**

## Rationale

The row-to-parts direction exists; the face-to-row direction is wiring of functions that exist, and it is how a person finds their way in a model.
