---
id: q_sketch_mode_state
kind: question
status: open
origin: ai-unreviewed
human_input: in_2397
date: 2026-12-10
depends_on:
  - dec_normal_cad_sketches: a sketch is a thing of its own that is opened, drawn in and closed; this is about the states between open and closed
---
# Sketch mode: one state, and what every other operation does to it

Audit of the bad states (read from the code, none run) and a proposal. Nothing here is decided: the rules in `in_2397` are the human's; the rest is a recommendation to answer.

## The state today

Sketch mode is not one thing. It is four fields that are set in different places and can disagree: `sketchOn` (the plane, its cut, and `edit` when it was opened with Edit sketch), `session.sketchNow` (the sketch drawn in), `sketchBack` (the sketch put aside while an extrude is open) and `tool`. A sketch drawn straight from a tool has `sketchOn` with no `edit`, so every question "is this the open sketch" that asked `sketchOn.edit?.id` answered no for it.

## Bad states found

1. **Edit sketch offered for the open sketch** (`continueNote`, `frame.ts`): compared with `sketchOn.edit` only, so a sketch just drawn (no `edit`) offered "Edit sketch" next to Exit sketch. *Fixed* in this session: it compares with the open sketch whichever way it was opened.
2. **The bar did not say which sketch is open.** *Fixed*: the name stands next to Exit sketch, and the button breathes blue.
3. **The eye did nothing visible in sketch mode** (`view:eye` in `modal.ts`): in sketch mode it only turned the sketch's own cut on and off, so a cross section could not be started and nothing said why. *Fixed for the case with something selected*: it puts the cross section plane on it, and sketch mode stays. With nothing selected it still turns the sketch's cut.
4. **Going 3D drops the selection while sketch mode stays** (`viewing.ts`, the buttons that turn the view): not changed, to be looked at with the human: the view leaving the plane should not clear a selection.
5. **Other operations in sketch mode, not yet audited one by one**: the History row, Move/Rotate of a body, Offset plane, Delete of the sketch's plane or of the open sketch, Undo past the sketch's first figure, opening a file, a second tool. For each the question is the same (below).

## Proposal: one rule instead of exceptions

Every operation declares how it relates to the open sketch, in one table, and one place (`controller.ts`, where `ENDS_SKETCH` is now) reads it:

- **leaves** the sketch (extrude, revolve, loft, sweep, push/pull, a new sketch on another plane, Edit sketch on another sketch, opening a file): sketch mode ends first, then the operation runs.
- **keeps** the sketch (view, selection, cross section, hide and show, measure, Normal to, cut icon): runs, and the open sketch, the bar and the name stay.
- **refuses with a reason** (only what would break the sketch's plane under it: deleting the plane being drawn on): says why on the bar, never silent.

The table is the only list of exceptions; a new operation has to choose one of three, and a check can fail the build if one has none.

## Questions for the human

- Is Move or Rotate of a body a "keeps"? (the sketch's plane would be unmoved unless the sketch is on that body's face)
- Deleting the open sketch's plane: leave sketch mode and delete, or refuse?
- Selecting something and starting a tool that has nothing to do with the sketch (a gear, a model): leave sketch mode, or keep it?
- Going 3D with the view buttons: should selection be kept? (recommended: yes)

## Rationale

The bad states came from "is a sketch open" being answered from different fields in different places. The remedy is one definition of open and one table of what each operation does to it, so a new operation does not need a new edge case.
