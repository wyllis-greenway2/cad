---
id: dec_sketch_minors_2026_12_12
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_2641, in_3174
date: 2026-12-12
depends_on:
  - dec_sketch_keys_and_fields: the same walkthrough group; Escape and number fields follow it
---
# The sketch minors of the walkthrough

The human asked for the sketch minors to be worked through (`in_2641`). Built (read and compiled, not run in a page):

- **Paste goes on, not on top:** each Ctrl+V of the same copy lands one step further along (`sketch-paste-stacks-copies`).
- **A double click makes no figure:** a second click within half the pick radius of the first, with nothing typed, is not a point; the bar says so (`sketch-double-click-junk`).
- **Edges of a polygon:** only whole numbers up to 64 can be typed there, and the field shows the count drawn when it is not the active one; a field without a unit has no empty brackets in its tooltip (`sketch-polygon-edges-field-lies`).
- **Numbers:** a dimension under 0.01 mm is refused where it is typed; Enter on a rectangle, circle, line or polygon that would make nothing says why (`sketch-invalid-number-silent`).
- **Width and Height in a rotated view:** a drawing tool with its first point placed keeps the numbers; the arrow of a face that is selected no longer takes the chip (`sketch-rotated-view-wrong-size-chip`).
- **Prompts said once:** a waiting item (Offset, Fillet chamfer) says what it needs in its bubble; the bar only says "Click it (Esc to leave)" (`sketch-offset-loses-selection`, the doubled sentence only). Since `in_3174` the two are one line: what is needed, then "(Esc to leave)".
- **Ctrl+Z with a figure half drawn** takes back the point placed, not the figure before it (`sketch-undo-mid-figure`).
- **Deleting the open sketch from History** ends sketch mode and says Ctrl+Z brings it back (`sketch-delete-open-sketch`).

**Not changed, put to the human:** `sketch-snap-cannot-be-overridden` (which key turns the snap off: not chosen), `sketch-view-turns-on-figure` (a drag inside a figure orbits; a click on a selected figure returns the view), `sketch-no-shortcuts-icon-only-ring` (letter keys are "to be chosen later", `in_131`; the README lists keys that do nothing), the Sketch ring selecting the plane (so Offset loses the figure), `sketch-hint-marks-hidden` (polish, needs a look).

## Rationale
Each one was a silent surprise: a stack of coincident copies, an invisible figure, a field that read other than what was drawn, a lost point of undo.
