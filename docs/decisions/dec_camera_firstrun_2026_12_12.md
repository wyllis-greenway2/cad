---
id: dec_camera_firstrun_2026_12_12
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_2671
date: 2026-12-12
depends_on:
  - dec_history_inspect_2026_12_12: the same walkthrough, the camera and first-run items put to the human next
---
# Camera and first-run items

Approved with changes (`in_2671`). Built (compiled only, no page check run): a box select takes whole bodies whose box lies inside the drawn box (`boxselect.ts`); status messages start with a capital and a refusal is shown red (`ui/notices.ts`); the restore offer says when the last change was made (`main.ts`).

No change: camera-03 and firstrun-15 (already covered), camera-14 (no special zoom rules), camera-17 (the tutorial system shows gestures), firstrun-07 (a click on a world pane orthos to the plane and the panes then go), firstrun-11 (no units in bubbles). Keyboard use of the ring, arrow keys and X/Y/Z (firstrun-14) is open until the human confirms.

## Rationale

The human answered each item; items declined are not built so that the app keeps one rule per gesture.
