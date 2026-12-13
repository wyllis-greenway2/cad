---
id: dec_feature_history_rows
kind: decision
status: provisional
origin: ai-unreviewed
human_input: in_2689
date: 2026-12-13
depends_on:
  - dec_history_navigation: the menu's items are that entry's actions on a row, and suppress and reorder go against the reasoning in its rationale; a change there changes all three parts of this
  - dec_insert_step: reorder would remake the tail of the history the way an inserted step does and keep failures the same way
alternative_to:
---
# History rows: a right-click menu, then reorder and suppress

**The AI's proposal from the walkthrough of `in_2689`; not approved, nothing built.** A right-click (and long-press) menu on a History row with Edit, Edit sketch, Rename, Roll to here and Delete, each calling what exists. Suppressing a step and reordering steps are proposed separately and later: each changes the compiler or the command list, and `dec_history_navigation` gives a reason a suppressed view was not built, which only the owner can reopen.

What users of other programs expect, what `app/` has today, the pieces with their sizes, what it touches and the questions for the owner are in section 3 of `docs/reviews/migrant_walkthrough_2026-12-12_features.md`.

## Rationale

Three testers looked for the menu; it costs hours. Reorder and suppress are large and touch what undo, redo, insert and open all go through. Recorded as provisional because production code needs an accepted entry behind it (`CLAUDE.md` rules 3 and 9); it waits for the owner's answers to the questions of that section.
