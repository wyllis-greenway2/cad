---
id: dec_feature_history_rows
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_2689, in_2703, in_2704
date: 2026-12-13
depends_on:
  - dec_history_navigation: suppress and reorder act on that entry's rows and its list of commands, and its rationale gave a reason a suppressed view was not built; a change there changes both parts of this
  - dec_insert_step: reorder remakes the tail of the history the way an inserted step does and keeps failures the same way
alternative_to:
---
# History rows: suppress by an icon, reorder by dragging the row

**Where it came from.** Proposed by the AI from the walkthrough of `in_2689` (section 3 of `docs/reviews/migrant_walkthrough_2026-12-12_features.md`). The owner (`in_2703`): "F3 sure is this a feature you think many cad users would want? maybe we should make extra icons to handle suppress and reorder?" and (`in_2704`): "F3 okay we can do reposition rows, and supression, why dont we add a suppression icon, and reposition is done with dragging instead of an icon, probably specifically a right click and drag?"

**Decided.**
- **Suppress.** A step can be switched off without being deleted, and on again. It is done by a **suppress icon on the step's row**. A suppressed step stays in the list and is left out when the model is made; later steps that need what it made fail in words, as failed steps do now, and come back when it is switched on again.
- **Reorder.** A step can be moved to another place in the list by **dragging its row**. There is no icon for it. The later steps are made again, and a step that can no longer be made stays in the list, red, with why (`dec_insert_step`).

**Not settled.**
- **Which button drags a row.** The owner's words are "probably specifically a right click and drag?", with a question mark: a right drag is the first thing to try, it is not fixed. What a finger does on a touch screen is not said.
- **The right-click menu on a row** (Edit, Edit sketch, Rename, Roll to here, Delete) of the AI's proposal. `in_2703` said "F3 sure" to the item as a whole; `in_2704` speaks only of suppress and reorder and gives the right button on a row to the drag. The menu is not built until the owner says it is wanted beside the row's icons.
- What a move that puts a step before something it needs does: refused in words, or kept and shown failed.
- The section's other questions (a double click on a row; where a typed number goes while a row is lit) were not answered.

`dec_history_navigation` is edited so the two agree.

**Not built (2026-12-13).** Both parts change the compiler or the command list, which undo, redo, insert and open all go through: a testing session is to be asked for when they are built.

## Rationale

Switching a step off to see the model without it, and moving a step, are what a person who has used another CAD program's history looks for first. An icon on the row is seen without a menu and works by touch; a drag needs no control at all (the owner: rely on the screen, avoid clutter).
