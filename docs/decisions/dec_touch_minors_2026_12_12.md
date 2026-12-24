---
id: dec_touch_minors_2026_12_12
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_2643
date: 2026-12-12
depends_on:
  - dec_touch_targets: the same area; sizes of what a finger presses
---
# The touch minors of the walkthrough

The human asked for the touch area to be worked through (`in_2643`). Built (read and compiled, not run in a page):

- **A held ring bubble is not chosen (`touch-ring-hold-fires-action`):** a finger on a bubble for over 0.6 s reads its name; letting go does nothing. A mouse is unchanged.
- **The ring stays above the bottom row (`touch-ring-overlaps-view-buttons`):** on a touch screen with room, its centre is kept 70 px higher so it does not stand on Undo, X Y Z and Redo.
- **The way back for the axes (`touch-origin-dot-hides-axes`):** the View ring has "Hide axes and planes" / "Show axes and planes" (the dot at the origin still toggles them).
- **The history bar (`touch-history-bar-not-draggable`):** it keeps the pointer it was taken with (capture) and lets go on a cancel; its 28 px height on touch was made in `dec_touch_targets`.
- **The wheel over a button, a bubble or the bar (`touch-gestures-dead-on-overlays`, the wheel half):** it zooms the view as elsewhere, unless the pointer is over a list that scrolls, a box that is typed in or a dialog. A pinch with a finger on a button is not changed.
- **Phone wording (`touch-desktop-wording-on-phone`):** on a touch screen the tool pill says "Apply" and "Cancel", the number box says "type a number", a name "Double tap to rename", and Delete does not say "right click". The doubled prompt was mended with `dec_sketch_minors_2026_12_12`.
- **"Pans" scroll mode (`touch-pans-mode-wheel-step`):** a wheel notch moves the view by its own pixels; only a trackpad's fine steps are scaled.

**Not changed, and why:** `touch-number-bubble-covers-drag-icon` and `touch-badge-over-exit-sketch` (a layout of two things in one place: needs a look on a phone-sized page), `touch-longpress-blocked-by-bubble` (a long press on a bubble should open the menu there: how the bubble and the long press share a finger is not settled), `touch-portrait-initial-framing` (the 40 mm box is cut at the edges of a portrait screen: the start distance could follow the shape of the screen; no fit-all button, `in_2617`).

## Rationale
Each was a finger doing what a mouse does and getting the other result: a read that acted, a ring on the buttons, a hidden thing with no way back.
