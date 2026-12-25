---
id: dec_feature_driven_dimensions
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_2689, in_3488
date: 2026-12-25
depends_on:
  - dec_normal_cad_sketches: the sketch's dimensions, their look and the over-constrained refusal are that entry's; a driven dimension is a new state of them
alternative_to:
---
# Driven (reference) dimensions

Approved by the owner (`in_3488`, question 19: "yes, and also red if clashing highlight the clash").

1. **A dimension that clashes can be added as read-only.** When a new dimension of a sketch would over-constrain it (a number that cannot hold, or one that other constraints already set), it is still not made as a driving one; beside what clashes a button, **Add as read-only**, adds it as a number that follows the drawing. It stands in brackets, is not typed over, and the solver does not enforce it. Its padlock makes it drive again when nothing clashes with it, and is refused as any new dimension when something does.
2. **What clashes is shown red.** The constraints and dimensions in the way flash red, as before; those that already set a number are red too. Relations the solver cannot hold together (after a parameter or an older file) stay red for as long as they clash, and are shown while their sketch is open.

Kept as `Relation.driven` with `locked: false`; a file saved before has none and opens unchanged.

The AI's choices, not yet reviewed: the button's words; the padlock as the way back to a driving dimension, and, when other constraints already set it, it stays read-only and they flash red with no delete button (that button would delete all of them); only the fewest numbers that must go are red when a number is refused (`constraints-02`), not every constraint of the conflict; a very large sketch (over 80 constraints on a plane) says an already-set number in words without marking what sets it; on a narrow screen the buttons stand over or under the red bubble instead of beside it.

## Rationale

It is the standard answer to an over-constrained sketch in the programs testers come from; before, the only answer was to delete constraints.
