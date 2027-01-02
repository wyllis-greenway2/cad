# Views to 3D model: straight-on pictures of one object into one solid

**⋯ → Views to 3D model** (`dec_scan_views`). A front and a side picture are needed; a back, the other side, a top and a bottom can be added, each on a plain background. The top is
taken with the front at the picture's foot, the bottom with the front at its head. The
solid is what the outlines allow; **Rounding** says how round its cross-section is (0 a box, 100 an ellipse), and **Done** adds it as a mesh body; the step keeps the pictures and settings, and the pencil on its History row opens it again (`dec_scan_reopen`).

The detail is Impression's (`main.ts` lends its sharpened reading and its surface): **Depth**, **Detail depth**, **Fine detail**, **Smooth all** and
**Carved lines** work as they do there, and what is finer than the broad shape is pressed onto each pictured face. The reading also cuts the object
out where colour cannot, and gives the broad shape front to back and side to side, never cutting far into what the outlines allow.
Once the model is made, **Brush** (push, pull, smooth, V chisel, round gouge) and **Edit lines** work on the solid (`compiler/retouch.ts`):
strokes are kept in the scan as places on it, in shares of its height, and put on the mesh again after each change. The lines shown are those of
the face most squarely seen. The mesh is split finer only under narrow cuts, so very fine cuts stay coarse.
Not here yet: Impression's filters and Mesh detail.

## Turned parts and line drawings
Two outlines that are alike, each mirror alike, are a **turned part** (`compiler/turned.ts`): it is built as rings along its height, round and
smooth with sharp shoulders, and the straight wide blocks it begins or ends with are square. Moving **Rounding** overrides that. A **line
drawing** (nearly no colour, mostly paper) is cut out by its outline, keeps what is paper inside it, and no depth is read from it.

**Depth** at 0 leaves the depth readings out altogether: the outlines alone shape it, smoother and plainer (for a simple rounded thing, which
a reading makes lumpy).

Where two outlines meet, the ridge is blended (more with **Rounding**, over a reach that goes with the thickness there) and the block smoothed
(**Smooth all**) before the pictures are laid on; a front reading cuts no deeper behind the side outline than the part is wide.

A fitted solid (below) is rounded only where the front's and back's surfaces meet the sides', unless **Rounding** has been moved.

When the front and the side both have their Impression, the solid is instead **fitted** from them (`compiler/fitted.ts`): each picture's whole
Impression is a sheet placed on the other view's outline, the solid lies behind every sheet, a front or back sheet overrules the flanks where
it faces its viewer, and the seams are smoothed. The carving above and the second step below are for the rest.

Then, a second step (`compiler/project.ts`): on each face of that block a picture saw, the picture's own Impression surface is laid, so what
is seen takes Impression's shape in all but its broadest part, which stays the block's. Front and back first, the flanks only where seen squarely; what
no picture says is carried on from round about and smoothed. A turned part (lathe-like) has its detail pressed on instead. While the pictures are
set up only a quick depth reading is made (to cut the object out); the sharp one waits for **Make 3D**.

## Setting up
**Line up pictures** sets the front and side level where they do not show the same total height: drag each line to the same feature in both.
A picture added stands in the world on its plane (front and back upright on XZ, the sides on YZ, top and bottom flat on XY), and the view faces it.
Its corners are dragged to keep only the object; **Straighten** and **Quarter turn** turn it (turning lets the crop go back to the whole picture).
No model is made until **Make 3D**; after that every change shows at once, and **Set up pictures** goes back.

## Limits
- The pictures must be straight on: a slant (perspective) is not undone, and the only checks are the other views' proportions against the front's and side's.
- Views are matched by height alone (top and bottom by stretching them to the front's width and the side's depth). There are no matching points to click.
- A hollow no outline passes through is filled. The cross-section is guessed. Without an other-side picture the side serves both, mirrored.
- The background is told apart by colour, or by depth where the two disagree; a floor or shadow under the object can still cling to it. The slider under each picture is the only fix.
- There is no Undo inside the window.

## Taking it out
1. Delete this folder.
2. `app/src/main.ts`: the `createScanViews` import and block, the `scan:views` lines, and the `scanViews.active` lines.
3. `app/src/interaction/appmenu.ts` (the row), `preferences.ts` (the row), `ui/scanstart.ts` and `ui/scancards/` (its card), `tools/check_layers.py` (`FEATURES`).
4. `npm run typecheck`, `python3 tools/check_layers.py`.

It borrows Scan to Impression's depth model and surface through `main.ts`; taking that folder out means giving `depth` and `impress` something else there.

## With a top picture, the outlines shape it

Front and side are needed. With a top picture too, the shape is what the three outlines allow, barely rounded, and the depth readings
only press surface detail on it (all six pictures); no fitted sheets, no carving by depth. Without one, as above. On 50 known shapes
(mean error, mm on 200): front, side, top 8.1 before, 7.4 this way; all six 8.2 before, 7.2; front and side alone would go from 9.7 to
11.9, so they keep the sheets. Soft lumpy shapes come out boxier.

## Lines set by themselves

`compiler/autolines.ts` sets the front and side lines where nobody has (`autoLevel` in `start.ts`). It matches level things (ledges, bands,
width steps); a slanted or curved feature such as a chin it mostly does not find.
