---
id: dec_keys_and_pushthrough_2026_12_12
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_2660, in_2661
date: 2026-12-12
depends_on:
  - dec_review_rest_2026_12_12: the left-over items of the same walkthrough that the human answered
  - dec_edits_saturate: a push that would leave nothing was refused in words; for a push all the way through a block it now erases the body
---
# Letter keys, snapping setting, portrait start, push through, long press on a bubble

The human answered the AI's proposals (`in_2660`, `in_2661`). Built, compiled only (no page check run):

- **Letter keys as most CAD programs have them:** R rectangle, C circle, L line, E extrude, F fillet / chamfer, M move (`settings.input.keys`). Rotate and scale have no usual letter and have none until set; T, K and D (the README said so) did nothing and are gone from it; W A S D stay game mode. Every key is changeable in Settings, Keyboard (already built: chips, ×, "Set a key").
- **Sketch snapping** is a Settings row (Sketching, Snapping On / Off, kept in the browser). Off: the point is where the pointer is; typed sizes are unchanged. (`hints.ts` early returns.)
- **Start distance on a tall screen** is the home distance times height / width (at most 2.5).
- **"Made of" is "Drawn with"** and says a round face is several pieces (the count is of the picture's records).
- **A push all the way through a block erases the body** (`pushedThrough` in `operations.ts`, used by `commitOp`): the face is a whole end of the body's box, the push is as deep as the body is thick; the message says Ctrl+Z brings it back. A pocket floor or a boss (a face that does not reach across) still cuts and stops at the far side. Only the committed push (typed or released); the preview while dragging still shows the face moving past.
- **A finger held on a bubble** opens the ring there (`bubbles.ts` `longPress`, `touch-longpress-blocked-by-bubble`).

## Rationale

The human asked for each (`in_2661`); a body with nothing left is erased, not turned inside out, and the step stays undoable.
