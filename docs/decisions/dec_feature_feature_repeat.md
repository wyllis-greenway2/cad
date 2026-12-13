---
id: dec_feature_feature_repeat
kind: decision
status: provisional
origin: ai-unreviewed
human_input: in_2689
date: 2026-12-13
depends_on:
  - dec_repeat_parameters: a feature repeat keeps its numbers and reopens as that entry's repeats do
  - q_copies_linked_or_independent: whether copies are tied to their seed, and the finding that the compiler works on one running shape, decide how far this can go
alternative_to:
---
# Repeat or mirror one feature (a hole, a boss)

**The AI's proposal from the walkthrough of `in_2689`; not approved, nothing built.** In order: say and show what exists (a hole is repeated by repeating its circle in the sketch; sketch repeats listed in History); allow a mirror of a sketch repeat; then a repeat of one extrude (add or cut) by copying its tool body to the places. A feature with its rounds replayed at each place is not proposed until `q_copies_linked_or_independent` is answered.

What users of other programs expect, what `app/` has today, the pieces with their sizes, what it touches and the questions for the owner are in section 5 of `docs/reviews/migrant_walkthrough_2026-12-12_features.md`.

## Rationale

It is the largest item of the walkthrough and meets the same limit of the compiler that the copies question found; the cheap parts are useful alone. Recorded as provisional because production code needs an accepted entry behind it (`CLAUDE.md` rules 3 and 9); it waits for the owner's answers to the questions of that section.
