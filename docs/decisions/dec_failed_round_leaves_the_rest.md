---
id: dec_failed_round_leaves_the_rest
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_2617
date: 2026-12-11
depends_on:
  - dec_history_navigation: a step that can no longer be made stays in the list, red, with why; this entry says what the steps after it do
  - dec_rounds_belong_to_edges: its `lenient` leaving-out of a round (`in_2050`) is made the rule for every round and chamfer
---
# A round or chamfer that cannot be made is left out, and the steps after it that do not need it still build

**What the human said (`in_2617`):** later steps that do not depend on a failed step should still be built.

**What is built:** every round and chamfer (`edgeMod`) that the kernel cannot make hands on the body it was to be made on, so the steps after it (another round on another edge, a Move, a hollow) build as before. The step is marked "left out, the model goes on without it" in the History and said when it happens. A **new** round or chamfer that cannot be made is still refused when it is made (`run` in `session.ts`), not kept. Steps that really need the lost step's result (a sketch on a face it made) still fail, with why.

**Not built:** the same for other kinds of step (a cut, a hollow, a loft that fails). Those change the part more than a round does; they stay as they were until the human says.

## Rationale

A fillet whose edge has gone says nothing about a fillet on another edge or a Move; failing all of them hid what was still good (review `history-broken-step-message-and-cascade`). The kernel already built independent steps; what chained them was that each step takes the one before it as its body.
