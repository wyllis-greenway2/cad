---
id: dec_history_inspect_2026_12_12
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_2670
date: 2026-12-12
depends_on:
  - dec_sketch_bodies_2026_12_12b: the same walkthrough, the history and inspect items that were put to the human
---
# History and inspect items

The AI put nine items with recommendations; the human approved them with changes (`in_2670`). Built, compiled only (no page check run):

1. **Cross section.** The wording no longer points at an icon; the plane is still chosen only from its edge. The bottom bar shows, while the plane is chosen, "Stop cutting" / "Cut the view" (`section:cut`, `frame.ts` `continueNote`).
2. **A rim of two halves is measured as one circle** ("Circle edge": length round it, radius, diameter; no "middle to middle").
3. **Fastener holes** are named by the feature in the History list ("Clearance hole M3": the step's `label` param); a second Cut at the same places says they are cut already.
4. **Limits said and flashed.** A gear Module under 0.1 is put at 0.1, the field flashes red and "Limit of 0.1 before invalid geometry (Module)" is said (typed minus at once; 0 on Enter). A fastener row spacing under the heads' least says "Limit of N mm before invalid geometry: the spacing asked for is raised to it".
5. **Undo and redo always walk the history; no step is skipped.** What an undo took away is drawn again in red and fades (lines, arcs, circles, planes, bodies' boxes: `undoghost.ts`, `view.setUndoGhost`), and the message says "Undid: <step or things>" / "Redid: ...".
6. **In sketch mode undo is capped to the sketch session** (`sketchOn.from`): past it, "nothing more to undo in this sketch: leave it (Esc) to undo what came before".
7. **Ctrl+Z during a step edit is Esc** (the edit is given up and the model goes back to the end).
8. **History rows** carry a number ("Fillet 2 mm", "Extrude 10 mm", "Push / pull", "Revolve 360°"), and a step that made no body can be renamed by double click (`names` of the scene). The order of the sketch rows after a delete is not changed: it needs a look in a page.
9. **Esc closes the History list; Delete takes out the lit step** (asking once when later steps use it).

## Rationale

Each was proposed by the AI and approved or corrected by the human (`in_2670`); the undo rule (never skip a step, show it instead) is the human's.
