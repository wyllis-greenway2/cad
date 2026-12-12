---
id: dec_small_fixes_2026_12_12
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_2680
date: 2026-12-12
depends_on:
  - dec_files_windows_2026_12_12: the same walkthrough, its last small items
---
# Small fixes from the walkthrough

The human told the AI to go ahead (`in_2680`). Built, compiled only:
- **bodies-05, files-07:** a step the kernel's answer takes back (a refused Boolean, a failed import) is not kept for Redo (`session.ts` `dropRedo`, used in `afterTakenBack`).
- **sketch-double-click-junk:** a rectangle side or a circle radius under 0.05 mm is not a figure (`tools.ts` `MIN_FIGURE`). A line of 0.006 mm is not yet stopped.
- **files-08:** the STEP header names no author or organisation and no scratch file (`stepout.mjs` `plainHeader`); the product names and the zip names were already the bodies' names.
- **touch-gestures-dead-on-overlays:** a second finger that lands on a button, bubble or the bottom bar while one is on the view takes part in the pinch (`dom-input.ts`); the wheel over them already zoomed.

## Rationale

Each is a defect with one obvious answer, so none was put to the human first.
