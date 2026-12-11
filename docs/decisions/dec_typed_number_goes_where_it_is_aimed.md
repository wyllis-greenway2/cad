---
id: dec_typed_number_goes_where_it_is_aimed
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_2582
date: 2026-12-11
depends_on:
  - dec_typing_standard: that standard says what a typed number is for when something is selected; this says when it is not for the selection
---
# A typed number goes where the person aimed it, or nowhere

From the walkthrough's `bodies-01`, `bodies-02`, `solids-fillet-prompt-typed-moves-body` and `inspect-fastener-typed-number-resizes-body` (the human said to fix them, `in_2582`):

1. **While an operation waits for what to select** (the fillet's "select lines or flat faces first", any `picking` or `awaiting`), a number typed is not for the body that happens to be selected: it is not taken.
2. **While the fastener panel is open**, a number typed outside its boxes is not taken (it started a push / pull of the selected face, and Enter then cut the holes as well).
3. **A move arrow that was clicked is the axis a typed number is for** (the box beside it said Y and the body moved along X).
4. **A move, turn or scale of several bodies is of all of them**, a turn or scale about the middle of them all (it was of the first selected only, the others staying lit).

## Rationale

A number typed with something selected is the quickest way to size or move it (`dec_typing_standard`); that only works while what the number does is what the screen says it does.
