---
id: dec_join_offered_on_drop
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_2617
date: 2026-12-11
depends_on:
  - dec_hints_place_only: a snap only places and makes no constraint; the join is offered, not made
---
# A corner let go on another corner is offered "Join corners"

**What the human said (`in_2617`, with `in_2586`):** constraints are never applied by themselves, only offered. When the figure is closed a face is offered; when it is open the face is no longer there to extrude.

**What is built:** when a dragged corner is let go exactly on another corner of the drawing (not the other end of its own line), the offer "Join corners" (Coincident) is shown with the other offers of that drag. Taking it ties the two together, so the figure stays closed when a corner is dragged later. Not taking it leaves two corners side by side; a later drag can open the figure, and then it has no face to extrude (as before). Nothing is joined by itself.

## Rationale

The drop looked joined and filled a face, then silently opened on the next drag (review `sketch-drag-closed-not-joined`). Offering the join keeps `dec_hints_place_only` and the human's rule that constraints are only offered.
