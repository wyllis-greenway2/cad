# The render ladder: the requirements (Phase A of `dec_render_ladder`)

Status: **provisional** (`dec_render_ladder`, `in_1782`; the first measurements are in `render_measurements.md`). This section is the display side only: the kernel builds everything exactly as before, and the ladder decides what is drawn of each body and how much. What is built so far: step 2 (the governor, the importance of a body, the working-of-the-view tracker, a simplified lower surface, the page drawing a body at its lower level) and step 3 (the proxy and lines forms, selection and an operation's need in the importance, bodies governed one by one, "Making… step i of n · t s", one line of what is simplified for good). Not built yet: the Cancel button and the soft limit (they need the worker pair), the progress mark on the part, "usually about X s" from remembered durations, the worker for the simplification, the request queue, operation previews on the ladder (steps 4 and 5), and the adaptive ceiling.

How to read a row: as in `world_view_requirements.md` (Inputs, Contracts, Test kind `unit` / `browser` / `hand` / `later`, Status).

## Contracts of this section
- `Governor` (`src/render/governor.ts`): `govern`, the level to draw of each body from what each level costs and how much each body matters, within a budget (pure).
- `Importance` (`src/render/importance.ts`): `importanceOf`, how much a body matters now from its box on the screen (pure).
- `Activity` (`src/render/activity.ts`): whether the view is being worked, with a settle time (pure, the time is given).
- `Simplify` (`src/render/simplify.ts`): `cluster` and `coarsen`, a lower surface of a body by vertex clustering, with its error (pure).
- `Levels` (`src/render/levels.ts`): `levelsOf`, `levelsNeeding`, `bodyKey`: the forms a body can be drawn in (proxy, simplified surface, lines, whole) and what each costs (pure).
- `LadderWire` (`src/app/ladderwire.ts`): `createLadder`, `itemsOf`, `levelsFor`: reads the pointer on the canvas, each body's cost and place, the camera, the selection and what an operation needs, and gives the bodies to draw at a lower form and which; the one line of what is simplified.
- `PageNotices` (`src/app/pagenotices.ts`): `makingText`, and the notice of what the ladder has simplified.
- `BodiesDrawing` (`src/draw/bodydraw.ts`): `BodiesDrawing.lower`: the bodies drawn at a lower form (a box, a simplified surface with no outline, or only their edges as plain lines).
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
| R5 | **A body has the levels it is worth:** a proxy (a box, `settings.ladder.proxyTriangles`) unless the body is hardly dearer than one; a simplified surface only when it has at least `minTriangles` (its share of the triangles, no outline); and the whole (its triangles plus its outline's segments at `segmentCost` each); each dearer than the one below. | in_1782 | | `Levels` `LadderWire` | unit | built |
| R6 | **In the page:** when the bodies together cost more than the budget, the ones that matter least are drawn at a lower form, and while the view is worked the share allowed is smaller; when the hand has stopped (and after the settle) the bodies come back to the higher level the budget allows; picking and marking use the whole mesh at all times. | in_1782 in_1780 | left press, drag and wheel on the canvas | `LadderWire` `BodiesDrawing` | browser | built |
| R7 | **The governor is cheap enough to run every picture:** a table for 20 000 bodies is made in the time of one picture (well under a second here) and the page asks it only when the bodies, the camera, the size or the working changed. | in_1782 | | `Governor` | unit | built |
| R8 | **A body at its lower level has no outline** (fat lines cost 8 to 11 times a triangle each) and gets it back with its surface. | in_1782 | | `BodiesDrawing` | browser | built |
| R9 | **What matters comes in this order:** what an operation needs, then what is selected (even out of the view), then how big a body looks. A need is the body's lines or its whole, never a proxy or a simplified surface (plain lines cost one triangle a segment); a body needed is kept at lines when the budget cannot give it more, ahead of a bigger one that is not. | in_1782 in_1778 | | `Levels` `Importance` `Governor` | unit | built |
| R10 | **The bodies of one answer are governed one by one,** each by the step's id and its own name, with its own triangles, outline segments and place; an answer with one body or none is one thing. | in_1782 | | `LadderWire` | unit | built |
| R11 | **"Making…" says how it goes:** only that at first, and once one step has taken `progressAfterMs` which step of how many and for how long (the time is the step's own, so a recipe of many quick steps never says it). The page also says in one line how many bodies are simplified for good (not for the working of the view). | in_1782 in_1777 | | `PageNotices` | unit | built |
| R12 | **In the page, a body with almost no budget is a proxy:** a box of its bounds, with no outline, and whole again when there is room. | in_1782 in_1776 | | `BodiesDrawing` | browser | built |
| R13 | **In the page, a body an operation needs the lines of is its edges only** (plain lines, no surface, no fat outline) when the budget cannot give it more, and goes back to its level when the need goes. | in_1782 in_1778 | | `BodiesDrawing` `LadderWire` | browser | built |
