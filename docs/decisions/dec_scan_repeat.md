---
id: dec_scan_repeat
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_3567
date: 2026-12-25
---
# Scan: a repeated shape, combined only when that is shown to help

**Scan as → Repeated shape**: one copy is boxed (**Choose area**), the app finds the others, a press on a found box leaves it out or puts
it back, and the copies are combined pixel by pixel by their middle value. Its outlines (as Filled shapes, `dec_scan_area_filled`) become
the sketch: one unit (`scan2d/compiler/repeat.ts`).

**The check:** with four or more copies, the others combined must predict a left-out copy better than one other copy does (edges compared),
and the copies must resemble each other above chance. If not, nothing is combined: the boxed copy alone is traced, and the screen says why.
Nothing is made symmetrical.

The AI's choices while building, **not asked**: the limits (4 copies; resemblance over 0.15; a gain over 0.03; search matches over 0.47),
taken from one panel; symmetry as a design choice is left out; the combined unit is not patterned (the app's repeat tools do that).

**Not run.** Only type, translation and layer checks: how many copies it finds, whether the check decides well, and the outlines are untried.

**Tried by the owner (`in_3572`): not what was meant.** Meant: filters like Cleanup, over the whole picture (**enhance repeats**, **enhance
symmetry**), that find the repeats themselves, rebuild the shape from many copies (one filling another's broken parts) and put it in place
of every match. Not built. Also blank paper was matched, and the check passed it (55 "copies", a washed-out result): a copy must now have
detail where the boxed one has it. That fix is not run.

## Rationale

Averaging that does not fit the data makes noise (`q_photo_to_cad`, the measurement on the carved panel). A test on data left out tells the
two apart without guessing.
