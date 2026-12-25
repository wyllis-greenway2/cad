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

**Page check 2026-12-25** (`in_3523`; headless Chromium with software drawing, the owner's five pictures): tracing and the dial answer in
under half a second, erasing and undo work, Make sketch takes under half a second, a part scan still works. It found that a sketch of about
1300 curves crashed the sketch's name label (`interaction/sketchnames.ts`, a whole point list passed to `Math.min`): mended.

**Still slow (not mended):** longest freeze on opening the sketch, and on moving the pointer over it:

| Curves | Opening | Pointer |
|---|---|---|
| 116 | 0.6 s | 0.5 s |
| 241 | 1.5 s | 1.2 s |
| 508 | 2.7 s | 2.0 s |
| 1291 | 5.5 s | 6.2 s |

Also an open sketch shows every curve's end points, which bury the drawing.

## Rationale

The human asked for it after trying the prototype (`prototypes/line-art`). Perfecting shapes would harm a picture of a face or a cat, so it
is its own path, sharing the screen.
