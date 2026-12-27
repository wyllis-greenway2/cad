---
id: dec_scan_area_filled
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_3541
date: 2026-12-25
---
# Scan: choose an area, and filled shapes with closed outlines

On the Scan screen, **Choose area** takes a box dragged on the picture, and only that is traced, in every mode (**Whole picture** undoes
it). **Scan as → Filled shapes** draws the outline of each dark area as closed splines, so they can be extruded or cut; one **Darkness**
dial says how light a tone still counts (`scan2d/compiler/linetrace.ts` `traceFilled`).

The AI's choices while building, **not asked**: dark is the shape, unless the picture's edge is mostly dark; specks are dropped; the eraser
removes an outline whole, so none is left open; the outlines carry no constraints.

**Not run in the app.** Only type, translation and layer checks. Unknown: whether every outline gives a region the app can extrude, and how
long the app takes to find the regions of many outlines.

## Rationale

Line art follows the lines, which often do not close. An outline round a dark area is closed by construction. An area chosen first gives
fewer curves and says which part of the picture is meant (a later repeat needs that too).
