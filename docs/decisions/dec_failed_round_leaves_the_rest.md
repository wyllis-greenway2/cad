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

**What is built:** every round and chamfer (`edgeMod`) that the kernel cannot make hands on the body it was to be made on, so the steps after it (another round on another edge, a Move, a hollow) build as before. The step is marked "left out, the model goes on without it" in the History and said when it happens. A **new** round or chamfer that cannot be made is still refused when it is made (`run` in `session.ts`), not kept. So is a size typed into a round, chamfer or hollow that is already made and that it cannot take (`in_3176`, question 7): the step keeps the size it had; leaving it out is for what a change elsewhere breaks. Steps that really need the lost step's result (a sketch on a face it made) still fail, with why.

**Not built:** the same for other kinds of step (a cut, a hollow, a loft that fails). Those change the part more than a round does; they stay as they were until the human says. A move, turn or scale whose body is gone is now skipped too (`dec_skip_broken_step`, `in_3502`).

## Rationale

A fillet whose edge has gone says nothing about a fillet on another edge or a Move; failing all of them hid what was still good (review `history-broken-step-message-and-cascade`). The kernel already built independent steps; what chained them was that each step takes the one before it as its body.

## Addition (`in_2640`): a round wider than the face beside it says so

A fillet or chamfer made by the kernel itself can use up a flat face that is narrower (across the edge) than the size, and the kernel calls the result valid (a 3 mm fillet on the edge of a 2 mm wall). The step now carries a note: "the fillet of 3 mm is wider than the face beside the edge (2 mm), so that face is used up and the round goes on into the next one: use a size below 2 mm to keep it". The round is still made (it is what was asked); only faces of straight sides are measured (`narrowFace` in `interpreter.mjs`), so a curved face is never taken for a narrow one. The note shows after an edit of an earlier step by the fresh-note path of `in_2634`.
