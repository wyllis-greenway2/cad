---
id: dec_keep_unsure_choice
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_3491
date: 2026-12-25
depends_on:
  - dec_stable_references: the "?" this clears is that decision's way of saying a reference may not be the one meant
alternative_to:
---
# A "?" can be answered with "Keep it"

A row or drawing dimension marked "?" has a "Keep it" button: the person says the choice shown is right. It is one
undoable step, saved with the project. It never clears a step that was left out. The mark comes back if what the
choice was made from changes and the app is unsure again.
Added with `in_3636` (the AI's, not reviewed): more steps are marked "?" rather than left to pass quietly: a cut that
takes nothing away from the body, a round or chamfer that finds only a seam line or changes nothing, a pull of a face
that another face has since joined, and a wall or half whose pieces can no longer be told apart. A cut made to take
nothing on purpose (a doubled cut) is marked too, and "Keep it" clears it.

## Rationale

The owner asked for a way to ask the person or fail gracefully where naming cannot be resolved (in_3487). Marks that
can never be cleared stop being read. The button was proposed by the AI; the owner approved keeping it (in_3491). The details above and the wording are the AI's and were not reviewed one by one.
