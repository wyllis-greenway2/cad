---
id: dec_bodies_minors_2026_12_12
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_2652
date: 2026-12-12
depends_on:
  - dec_solids_minors_2026_12_12: the same walkthrough, the next area
---
# The bodies minors of the walkthrough

The human asked for the next area (`in_2652`); the AI took bodies. Built (read and compiled, not run in a page):

- **Ctrl+V twice (`bodies-04`):** a copied body is kept by its own id (a lone body is `b/body/o`, with others `b/<id>/o`: the first paste changed the name and the clipboard lost it). When the kernel has built the copy, the next paste copies that copy, so each stands beside the one before.
- **A refused step stays refused (`bodies-05`, also `files-07`):** a step the kernel refuses after it was shown is taken back for good: Redo does not put it in again.
- **What Ctrl+C says (`bodies-07`):** a body's message says "a copy beside it, each next one beside the one before"; the "onto a face" words stay for drawn figures only.
- **Counts (`bodies-10`, in part):** the tooltips of the repeat's counts no longer say "(mm)". Zero, one, negative and fractional counts are not changed.
- **A hidden body (`bodies-15`):** hiding says how it comes back, and the View ring has "Show hidden bodies" while any is hidden.

**Not changed, and why:** `bodies-09` (Tab between X, Y and Z in Move: a design of the Move box), `bodies-12` (the Boolean tools' picks and preview), `bodies-14` (clicks on a face two bodies share: which body a repeated click reaches), `bodies-17` (a flush mate floats the body: mates are the human's design), the repeat counts' range.

## Rationale
A clipboard that forgets, a refused step that comes back and a body that vanishes with no way back are each a quiet loss.
