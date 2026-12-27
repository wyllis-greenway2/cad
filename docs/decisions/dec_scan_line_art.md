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
is one spline of the sketch (two points: a straight line), with no constraints (`scan2d/compiler/linetrace.ts`, `scan2d/interaction/scan.ts`).

The AI's choices while building, **not asked**: Detail starts at 30; the "more detail here" brush of the prototype is left out; the
subject cut-out is left out until its model's licence has been read (`docs/licenses.md`); a sharp turn ends one spline and starts the next.

**Page check 2026-12-25** (`in_3523`; headless Chromium with software drawing, the owner's five pictures): tracing and the dial answer in
under half a second, erasing and undo work, Make sketch takes under half a second, a part scan still works. It found that a sketch of about
1300 curves crashed the sketch's name label (`interaction/sketchnames.ts`, a whole point list passed to `Math.min`): mended.

**Editing sped up (`in_3535`, same day).** Two causes, in code older than line art: the keyway check looked through the whole model once for
every selected part (`operation/roundbody.ts`), and each through point of a selected spline was an object of its own
(`ui/view/highlight.ts`); large sets of dots also get fewer sides (`ui/view/pen.ts`). Longest freeze, before and after, headless Chromium
with software drawing:

| Curves | Selecting | Opening | Pointer over it |
|---|---|---|---|
| 241 | 0.8 → 0.4 s | 0.5 → 0.3 s | 0.7 → 0.5 s |
| 508 | 1.3 → 0.5 s | 0.8 → 0.4 s | 1.2 → 0.6 s |
| 1291 | 2.8 → 0.8 s | 2.4 → 0.6 s | 4.0 → 0.9 s |

**Dots (`in_3537`):** when more than 300 end and through points are selected, their dots are not drawn (`ui/view/highlight.ts`); a point
pointed at, and a small selection, show them as before. The limit is the AI's choice. Not looked at on screen. The pointer still stutters.

## Rationale

The human asked for it after trying the prototype (`prototypes/line-art`). Perfecting shapes would harm a picture of a face or a cat, so it
is its own path, sharing the screen.
