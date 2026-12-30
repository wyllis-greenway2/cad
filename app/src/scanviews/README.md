# Views to 3D model: straight-on pictures of one object into one solid

**⋯ → Views to 3D model** (`dec_scan_views`). A front and a side picture, a back and a top if there are any, each on a plain background. The
solid is what the outlines allow; **Rounding** says how round its cross-section is (0 a box, 100 an ellipse), and **Surface detail** presses on
what the depth model finds standing out in the front, side and back pictures. **Done** adds it as a mesh body.

## Limits
- The pictures must be straight on: a turned one is not undone, and the only checks are the back's and top's proportions against the others.
- Views are matched by height alone (the top by stretching it to the front's width and the side's depth). There are no matching points to click.
- A hollow no outline passes through is filled. The cross-section is guessed. One side picture serves both sides, mirrored.
- The background is told apart by colour; a shadow or a busy background spoils the cut. The slider under each picture is the only fix.
- Pictures are not kept with the project, and there is no Undo inside the window.

## Taking it out
1. Delete this folder.
2. `app/src/main.ts`: the `createScanViews` import and block, the `scan:views` lines, and the `scanViews.active` lines.
3. `app/src/interaction/appmenu.ts` (the row), `preferences.ts` (the row), `ui/scanart.ts` (its picture), `tools/check_layers.py` (`FEATURES`).
4. `npm run typecheck`, `python3 tools/check_layers.py`.

It borrows Scan to Impression's depth model through `main.ts`; taking that folder out means giving `depth` something else there.
