# The render ladder: the requirements (Phase A of `dec_render_ladder`)

Status: **provisional** (`dec_render_ladder`, `in_1782`; the first measurements are in `render_measurements.md`). This section is the display side only: the kernel builds everything exactly as before, and the ladder decides what is drawn of each body and how much. What is built so far (step 2): the governor, the importance of a body, the working-of-the-view tracker, a simplified lower surface, and the page drawing a body at its lower level. Not built yet: proxies and lines rungs, progress marks, the worker pair, the request queue, operation previews on the ladder (steps 3 to 5), and the adaptive ceiling.

How to read a row: as in `world_view_requirements.md` (Inputs, Contracts, Test kind `unit` / `browser` / `hand` / `later`, Status).

## Contracts of this section
- `Governor` (`src/render/governor.ts`): `govern`, the level to draw of each body from what each level costs and how much each body matters, within a budget (pure).
- `Importance` (`src/render/importance.ts`): `importanceOf`, how much a body matters now from its box on the screen (pure).
- `Activity` (`src/render/activity.ts`): whether the view is being worked, with a settle time (pure, the time is given).
- `Simplify` (`src/render/simplify.ts`): `cluster` and `coarsen`, a lower surface of a body by vertex clustering, with its error (pure).
- `LadderWire` (`src/app/ladderwire.ts`): `createLadder`: reads the pointer on the canvas, the bodies' costs and the camera, and gives the set of bodies to draw at their lower level.
- `BodiesDrawing` (`src/draw/bodydraw.ts`): `BodiesDrawing.coarse`: the bodies drawn at their lower level (a simplified surface, no outline).
- `settings` (`src/settings.ts`): group `ladder`.

## Inputs this section claims
None: the ladder has no input of its own; it only watches pointer presses, releases and the wheel on the canvas, and takes none of them.

## Rows
| ID | Requirement | Source | Inputs | Contracts | Test | Status |
|---|---|---|---|---|---|---|
| R1 | **Budget fill:** every body is drawn at its cheapest level at least; the more important are given a higher level first, each the highest that fits what is left of the budget; so the total of the levels drawn is never more than the budget unless the cheapest levels alone are (a body is never left out), and the same inputs always give the same table. | in_1782 in_1780 | | `Governor` | unit | built |
| R2 | **Working the view lowers the budget at once** to a share of the whole and it comes back only a settle time after the last release or wheel; two presses held count as one working until both are let go. | in_1782 in_1780 | | `Activity` | unit | built |
| R3 | **Importance** is how big a body looks, more if it is near the middle of the view; a body outside the view or wholly behind the eye is worth nothing and stays at its cheapest level. | in_1782 in_1780 | | `Importance` | unit | built |
| R4 | **A lower surface** has about the share of triangles asked for (never more than half as many again), carries an error (a cell's diagonal), every point of it is within that error of a point of the original, a flat body the kernel meshed at every tolerance is made lighter all the same, and a surface that is already no bigger than the target is not changed. | in_1782 | | `Simplify` | unit | built |
| R5 | **A small body is never simplified** (below `settings.ladder.minTriangles`) and has one level; a bigger one has two, the lower costing its share of triangles with no outline and the other its triangles plus its outline's segments at `segmentCost` each. | in_1782 | | `LadderWire` | unit | built |
| R6 | **In the page:** when the bodies together cost more than the budget, the ones that matter least are drawn at their lower level, and while the view is worked the share allowed is smaller; when the hand has stopped (and after the settle) the bodies come back to the higher level the budget allows; picking and marking use the whole mesh at all times. | in_1782 in_1780 | left press, drag and wheel on the canvas | `LadderWire` `BodiesDrawing` | browser | built |
| R7 | **The governor is cheap enough to run every picture:** a table for 20 000 bodies is made in the time of one picture (well under a second here) and the page asks it only when the bodies, the camera, the size or the working changed. | in_1782 | | `Governor` | unit | built |
| R8 | **A body at its lower level has no outline** (fat lines cost 8 to 11 times a triangle each) and gets it back with its surface. | in_1782 | | `BodiesDrawing` | browser | built |
