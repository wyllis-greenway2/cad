---
id: dec_phone_sweep_2026_12_14
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_2748, in_2749
date: 2026-12-14
depends_on:
  - dec_touch_targets: the fixes below keep to its finger sizes (44 px) and add pads and a scroll cue to meet them
  - dec_game_mode_hold_space: game mode is begun from the keyboard (Space), which is why it leaves the ring
alternative_to:
---
# The phone sweep of 2026-12-14: what was mended

The owner had every operation of the ring driven by an emulated phone (Pixel 7, iPhone SE) and answered the findings (`in_2748`), then approved the AI's five recommendations (`in_2749`). Built, in `app/`:

**From `in_2748` (the owner's own directives).**
1. **Game mode leaves the ring** (View). It is begun from the keyboard only (`dec_game_mode_hold_space`); `view:game` and its two handlers are gone.
2. **Number bubbles stand clear** of the arrow tips, the finger's drag icons, each other, the screen's edge and the History and ⋯ buttons (`standClear`, `interaction/bubbleplace.ts`).
3. **A press on a ring bubble over the X Y Z row, Undo or Redo is the bubble's alone** (the click that followed fell through to the control under it); a mouse is not affected.
4. **Every tool and operation ends with the check and the x of the bottom bar**: a figure half drawn (spline, line chain, polygon, rect, circle, arc) shows both (the check finishes the figure, the x gives the tool up); Add mode, tape measure, drag select and Align's body rows have the check. Esc, Enter and a right click are never the only way.
5. **The polygon's side count is typed by a tap on its bubble** (whole number 3 to 64, no sign chip); the same for the other counts (`whole` fields in `interaction/entry.ts`).
6. **Tips of the ring are not washed out** (`LAYER.tip` above the ring's blur).
7. **Rows of chips that run past the edge fade at the edge that has more** (`scrollCue`, `ui/look.ts`); the Learn guide's bar and card fit a 320 px screen; a dialog's title is not read under the ⋯ button.

**From `in_2749` (the AI's recommendations, approved).**
8. **Pull pads**: on touch every pull arrow and turning ring gets a 48 px pad at its tip from the moment it shows (`touchHelperOf`, `handleTip`); pads are kept 50 px apart and are avoided by the number bubbles.
9. **Scale**: zero, negative and below 0.001 are refused with a notice and the operation stays open; the ball at the pivot no longer divides by a near-zero start (`scaleRefusal`, `settings.op.scaleMin`, `scaleBaseFraction`). Scaling to zero is bad because it leaves no solid: the faces and edges later steps point at stop existing.
10. **Long instructions** wrap and, on touch, show their first sentence with a "more" control (`ui/longhint.ts`); the Subtract prompt is shown once.
11. **Words by device**: `shared/words.ts` holds the device (mouse, touch, pen) and turns "click", "right click", "Enter", "Esc", "Ctrl+Z", "Ctrl+V" into the touch words at the places that show text; the mouse text is unchanged.
12. **Settings**: on a touch screen "Mouse and trackpad" and "Keyboard" (with the Space choice) sit behind one control, "Keyboard and mouse settings"; the device is the touch screen when the pointer last used was not a mouse.

Not decided (left to the owner): whether the x on a half drawn figure should give up only the figure and keep the tool; deleting the now unfed Add-mode pill (`ui/addchip.ts`); words for "Shift" multi-select hints, which touch has no way to do.

## Rationale

Written down because production code needs an accepted entry behind it (`CLAUDE.md` rule 9) and because later entries change the ring (`dec_game_menu_in_space` no longer has a ring item). Items 1 to 7 are the owner's own words (`in_2748`); items 8 to 12 are the AI's recommendations, which the owner approved without having them written out in chat first (`in_2749` says so), so the owner may still correct them.
