---
id: dec_scan_line_art
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_3518
date: 2026-12-25
---
# The Scan screen also makes line art

**Scan part** has a **Scan as** choice: a part outline (`dec_scan_part`), line art from a photo, or line art from a drawing. Line art keeps
the lines inside the picture as free curves: a **Detail** dial, painting over the picture to erase, the width, **Make sketch**. Each line
is one spline of the sketch (two points: a straight line), with no constraints (`compiler/linetrace.ts`, `interaction/scan.ts`).

The AI's choices while building, **not asked**: Detail starts at 30; the "more detail here" brush of the prototype is left out; the
subject cut-out is left out until its model's licence has been read (`docs/licenses.md`); a sharp turn ends one spline and starts the next.

**Not run in the app.** Only type, translation and layer checks. Above all unknown: how a sketch of several hundred splines behaves
(making it, moving the view, editing).

## Rationale

The human asked for it after trying the prototype (`prototypes/line-art`). Perfecting shapes would harm a picture of a face or a cat, so it
is its own path, sharing the screen.
