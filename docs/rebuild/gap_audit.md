# What the old prototype can do that `next/` cannot yet (a gap audit)

Made by reading `next/src` (the file headers, the registries and searches for each ability) against the old prototype's list (`prototype_behaviours.md`), as asked in `in_1846` and `in_1847`. It replaces the first grouping of the old rows (`feature_families.md`, removed): that was built from the old rows and their old statuses and so repeated the old prototype's duplication, and it proposed structure `next/` already has. The unit here is an **ability**, not a row. Sketching, the body engine, history, the render ladder and the one orb are already redone and are not in this list unless something is missing from them.

**How sure.** *there*: read in the code. *missing*: searched for and not found (a search can miss; a hit is checked before the ability is built). *partly*: some of it is there, said in the evidence. Nothing was run.

## The abilities

| # | Ability | In `next/` | Evidence | What adding it takes |
|---|---|---|---|---|
| S1 | Line, rectangle, circle, arc, trim | there | `interaction/toolspec.ts` | nothing |
| S2 | Polygon (`dec_polygon_tool`, the number of edges as a field, equal sides) | missing | no `polygon` in `toolspec.ts` or `tools.ts` | a draw entry, a number field, and the equal-length relation (S4) |
| S3 | Spline | missing | no `spline` in the sketch definition or the tools | a figure in the sketch's engine definition, then a draw entry |
| S4 | Relations as tools, with marks and offers (the relation table) | there, with gaps | `solver.ts` has fixed, symmetric, coincident, horizontal, vertical, parallel, perpendicular, on, midpoint, tangent, the numbers; **no equal length, no concentric** | a row each in the relation table; the menu, marks, offers and helpers follow with no code (`dec_three_surfaces`, `dec_helpers_one_rule`) |
| S5 | Marks on the parts, one lock, offers | there | `interaction/marks.ts`, `offers.ts`, `sketching/marks.ts` | nothing |
| S6 | Typed numbers while drawing and on a part | there | `interaction/typing.ts` | nothing |
| S7 | Dragging through the solver, refusals | there | `sketching/drag.ts`, `interaction/dragrules.ts` | nothing |
| S8 | Snaps and guides while drawing | there as one rule | `engine/sketch/helpers.ts` reads the relation table: a relation that is applicable and within reach | each new relation (S4) gives its own snap and guide |
| S9 | Offset of a figure, a face's edges | missing | no sketch offset; the engine's `offsetFace` is a body step | an engine function, then an operation entry (sketch target) |
| S10 | Mirror, linear and circular repeat, copy and paste of figures | missing | the engine has `sketchCopy` (`sketchstep.ts`, not read for fit); no page use | an operation entry with the sketch as target |
| S11 | Sketch on a plane or a face, plane placed by the orb | there | `app/sketchplane.ts` | nothing |
| B1 | Extrude (add, cut), push/pull and its kinds, round, chamfer | there | `interaction/operations.ts`, `controllers/bodyops.ts` | nothing |
| B2 | Move and turn a body by the orb; copy arrow | there for one body | `interaction/bodymove.ts`; its `which` takes several bodies, the page does not | the page names the bodies |
| B3 | Hollow, revolve, loft, sweep, pattern, mirror, hole | engine only | step kinds `shell`, `revolve`, `loft`, `sweep`, `pattern`, `mirror`, `hole` exist; **no page code names any of them** | an operation entry each (and pick types for a path and a profile list) |
| B4 | Scale | missing | no engine kind, no page | an engine step kind, then an entry |
| B5 | Variable fillet, two-distance chamfer, radius of a round wall | missing | `engine/kernel/rounds.ts` has no size law; the page's round takes one number | named numbers (below), and the engine's law for a variable size |
| B6 | Boolean of two bodies as a tool (add, subtract, intersect) | engine only | `combine` is made only through an extrude's add or cut | an operation entry with two needs |
| B7 | Direct shape edit of a corner or an edge | missing | face moves exist (`moveFace`, used by the face pull) | an operation entry; the engine's face move reused |
| L1 | Pick on bodies (corner, edge, face, body), Shift, double click for the whole body, box, all faces/edges/corners | there | `interaction/pick.ts` (vertices are picked), `controllers/bodyselect.ts`, `boxselect.ts`, the ring's Select group | nothing |
| L2 | Select similar | missing | no hit | a way to fill the selection (an entry of the Select group) |
| L3 | Cycling through things under one spot ("2 of 4") | partly | a third click takes `all` candidates (`bodyselect.ts`); no cycling in the sketch | one rule in `candidates.ts` |
| L4 | Groups | missing | only the menu's tool groups | not decided; low use |
| M1 | Step list, numbers edited in place, undo and redo, files, export, real preview, render ladder | there | `interaction/steplist.ts`, `undo.ts`, `filemenu.ts`, R18 to R20 | nothing |
| M2 | Named parameters and formulas (`dec_named_parameters`) | missing | no hit outside the dev hooks | a field's value that may be a name (named numbers help) |
| M3 | Insert a step in the middle, view an earlier step (`dec_insert_step`, `dec_history_navigation`) | not found | no page code found | read the engine side first |
| M4 | Bodies list, measuring (tape, volumes) | missing | no hit | a view over the engine's answers |
| V1 | Camera, game mode, square to a plane, orthographic, reset | there | `view/*` | nothing |
| V2 | Cross section | partly | the orb handles a cut plane (`controllers/orbcontrol.ts`); the hatched face and the controls are not checked | check |
| V3 | Looks (solid, see-through, marked) | partly | wireframe only (`menuitems.ts`); `q_lean_ui` proposes three | a setting and a draw option |
| V4 | Cut tool as parts, show cuts (`dec_cut_tools`) | missing | no hit | after boolean (B6) |
| I1 | Touch: one click/drag rule, camera by touch, long press for the ring | partly | `gesture.ts`, `view/input.ts`; drag icons and tap-to-apply not found | a layer over the same intents |
| X | Mates, joints, gears, cam, fabricate | out of scope so far | the old list's own 3l | not built |

## Count

32 abilities: **12 there** (S1, S5 to S8, S11, B1, B2 for one body, L1, M1, V1, and S4 with its gaps), **4 partly** (L3, V2, V3, I1), **12 missing**, **2 that exist only in the engine** (B3, B6), one not found (M3) and one out of scope (X). In plain words: sketching and the body engine are complete for what they do; the gaps are in a few places.

The gaps by what they take:
- **Entries only (no new code, once the base below is in):** B3's seven engine-backed operations (hollow, revolve, loft, sweep, pattern, mirror, hole), B6, the sketch offset/mirror/repeat/copy (S9, S10), L2, and the relations equal and concentric (S4), which also give S2's equal sides and more snaps (S8).
- **Entries plus an engine piece:** scale (B4), variable fillet and two distances (B5), spline (S3), a sketch offset function (S9).
- **A change to the shared base:** named numbers in place of the single number of an operation (B5, B3's counts and angles, M2); pick types for a path and for a profile list (B3); several bodies named by the page (B2).
- **Separate features:** parameters (M2), insert step (M3), the bodies list and measuring (M4), looks (V3), the cut tool (V4), touch (I1).

So the old list's 129 "missing" rows were mostly **not** missing: the old statuses were out of date, and the new sketching already covers the old drawing, drag, constraint, mark and helper rows by fewer pieces. What is left is about a dozen operations, a few engine pieces, and five separate features.
