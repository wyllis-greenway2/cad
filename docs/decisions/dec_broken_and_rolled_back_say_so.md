---
id: dec_broken_and_rolled_back_say_so
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_2598
date: 2026-12-11
depends_on:
  - dec_history_navigation: its rule 3 ("the panel says so while the cursor is not at the end") is carried to the History icon while the panel is closed
---
# A rolled-back model and a broken step say so in plain words

From the walkthrough's history group (the human said to fix it, `in_2598`): `history-no-rollback-indicator`, `history-broken-step-message-and-cascade`.

1. **While the model is shown at an earlier step than the last, the History icon carries a mark** (`-3`: three steps back) and its tip says so and how to go forward (`ui/controls.ts` `behind`, called by `main.ts` every frame), so it shows with the list closed and after a file saved in that state is opened.
2. **A step that could not be made says why in plain words**, not the kernel's (`interaction/stepwords.ts` `plainError`): an edge that is not on the body any more says to open the step with its pencil and pick the edge again; a step that waits for an earlier failed one says which. The message, the History row and the refusal use it.

3. **A step that was made but is unsure which face or edge was meant stays marked** (`in_3383`: "then work on the honesty"): a small amber "?" after its row in History and Sketches, the reason on hover and when the row is chosen, and an amber "?" on the History icon when there is no red mark. It lasts as long as the doubt does. (How it looks is the AI's own, not yet seen by the human.) Still not marked: guesses by place or likeness that are silent today.

4. **Pick again** (`in_3383`): a round, chamfer or push/pull row that is broken, left out or unsure offers to choose its edges or face anew; the step keeps its size and place, one Undo takes it back, Esc leaves it as it was (`interaction/repick.ts`). (The look and the flow are the AI's own, not yet seen by the human.)

**Not done:** sketch planes cannot be picked again, and neither is done: stopping the cascade onto later steps that do not depend on the failed one (the steps are a chain by design, `dec_history_navigation`; since `in_3511` partly done, `dec_skip_broken_step`). `history-oversize-fillet-after-edit-is-silent` and `history-parameters-cannot-drive-steps` are not fixed either: the first needs the fillet's "made as a region" outcome to be said when it comes from a history edit, the second is the pencil's number field for named parameters (`dec_named_parameters` 4).

## Rationale

Redo being the only sign that the model is not at its end, and "line not found (x_s_013:end|…)" as the only account of a broken fillet, leave the person to work out what the app knows already.
