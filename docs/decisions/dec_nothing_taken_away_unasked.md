---
id: dec_nothing_taken_away_unasked
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_2578, in_2691, in_2692
date: 2026-12-11
depends_on:
  - dec_edits_saturate: it keeps a refusal for an edit that would leave nothing of the body; these are the other ways a body or a step went without being asked for
  - dec_history_navigation: point 4 there says one undo takes a change of a step's number back; the History edits did not
---
# A body or a step is not lost without being asked for

From the walkthrough's `solids-zero-size-deletes-body`, `inspect-delete-edge-destroys-body`, `bodies-03`, `history-undo-after-step-edit-removes-last-feature` and `history-move-edit-not-undoable`; the human said to fix them (`in_2578`).

1. **A typed size of nothing (or less) on a push / pull is refused in words** ("that size would leave nothing of the body"), the operation stays open. Deleting a body is Delete on the body. **Made exact by `in_2691`, `in_2692` (questions 9 and 10 of `docs/reviews/migrant_walkthrough_2026-12-12_questions.md`):** a positive number typed on a face is the total size; a **negative** one is a cut that far inward from the face ("10 a yes, because cutting should just be total cutting distance from where it starts"), so "or less" in the heading of this point now means only a negative that would go right through the body; a typed 0, or such a negative, is refused in words; **only a drag pushed all the way through erases the body** (`dec_keys_and_pushthrough_2026_12_12`, which said a typed push through erases too and is narrowed to the drag: the two entries contradicted each other and no longer do). Not built yet (2026-12-12): a typed 0 or negative still erases the body.
2. **Delete with only an edge, a face or a corner of a body selected does nothing but say so**; it never takes the body (or its sketch) with it.
3. **A body other bodies were repeated from (a copy and paste, a linear or circular repeat) is not deleted while its copies stay**: the copies are made from it. It says which step, and deleting the copies with it is allowed.
4. **Ctrl+Z after changing a number of an earlier step takes that change back** (the History remembers where the change went in, `lastAt`), and after a Move, turn or scale was opened again and made again it **puts the old step back** (`replaced`); Ctrl+Y does the change again.

## Rationale

Undo and a refusal are the two things that make an edit safe to try; a change that cannot be undone, or that takes more than it was asked to, makes people stop trying.
