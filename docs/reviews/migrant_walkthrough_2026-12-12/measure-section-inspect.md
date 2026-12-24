# measure-section-inspect (8: 2 major, 4 minor, 2 polish)

Part of `docs/reviews/migrant_walkthrough_2026-12-12.md` (`in_2689`): read its "Limits" and "How to use" first.


## onshape-section-no-off-switch

**Cross section: the message says 'the bar below turns the cut off' but the bar holds only that message; choosing Cross section again adds a second plane**

- **Is:** major, bug, mend; recorded as fixed, still seen (`inspect-section-plane-undiscoverable`); second tester: confirmed; issue `section-no-way-off`
- **After the retry:** Cross section shows only its message, which covers the 'Stop cutting' button it points to (frame.ts builds the button only when no message shows); Esc leaves the view cut, and choosing Cross section again adds a second plane step.
- **Steps:** Ctrl+O dl/asm.cad.json, Esc. Right-drag (1000,640)->(900,700), wheel down 400 at (700,400). Right click (150,200) > View > Cross section. Wait 6 s. Esc. Right click (150,200) > View > Cross section again. Ctrl+Z.
- **Expected:** Onshape section view: a dialog with flip and a check/x to leave. The record says the bar has 'Stop cutting / Cut the view'.
- **What happened:** The cut itself is good (hatched faces through the middle). The bar shows only the two-line message; no button with a title exists (titles listed: view buttons, undo/redo, the mover). After Esc the view stays sliced with an empty bar and nothing saying so. The second Cross section adds another plane (history 43 -> 44) instead of turning it off. The only way out found is Ctrl+Z ('Undid: 1 plane'), or finding the plane's edge, a thin line at the far left of the window. The plane is a model step, so the section sits in the undo stack between real edits.
- **Evidence:** f54.mjs (all titles while the plane is chosen), f55.mjs (history counts, 'Undid: 1 plane'), f55-a.png, f53-b.png (sliced, empty bar).
- **Second tester:** Own replay (v8.mjs, asm.cad.json): View > Cross section adds a plane step (history 42 -> 43), selects it and shows only the long message '...the bar below turns the cut off...'; no element titled or labelled Stop cutting / Cut the view exists then or 6 s later (all titles listed: views, undo/redo, the mover, 'Put this away'). Esc: selection empty, bar empty, view still sliced. Cross section again: a second plane (44). Ctrl+Z: 'Undid: 1 plane'. Cause visible in code: frame.ts:515 builds the status with the 'Stop cutting' action only when no session message is showing, and section.ts:183 sets that message at the same moment, so the button the message promises is covered by the message itself.
- **Where (sure, size S):** app/src/interaction/control/section.ts:161-184 (doPlaneNew: always `addPart` a new section plane, then sets the message); app/src/interaction/notice.ts:22-23; app/src/interaction/frame.ts:515; app/src/interaction/control/modal.ts:650-653 and :718 (view:eye / view:section call doPlaneNew), :719-723 (section:cut)
- **Cause:** Same cover-up as f360-section-no-way-off: the message set by doPlaneNew takes the bar's place from the 'Stop cutting' status. Esc and a blank click only drop the selection, the plane keeps `cut: true`, and nothing on screen says a cut is on. doPlaneNew never looks for a plane that already cuts, so Cross section again runs another addPart (a second plane step in the history).
- **Mend:** 1) doPlaneNew: no message (see the other id), so the button shows. 2) In doPlaneNew (or at modal.ts:653/718), when nothing flat is selected and a cutting section plane exists, select that plane (or turn its cut off through the section:cut path) instead of adding one. Whether the second choice of Cross section should turn the cut off or add a plane is an owner question, since dec_sheet_planes allows any number of sheets.
- **Touches:** dec_history_inspect_2026_12_12 item 1 (in_2670); dec_cross_section / dec_sheet_planes (in_459, in_460: any number of sheets may cut)
- **Same cause as:** `f360-section-no-way-off`
- **Existing test:** app/test/notices.test.ts; app/test/sectionorb.test.ts
- **Replay:** `prototypes/walkthrough-2026-12-12/onshape/` and `onshape-verify/`

## f360-measure-touching-says-interfering

**Measure says the lid and the box 'go into each other' when the lid only rests on top**

- **Is:** major, bug, mend; new (`dec_measure_report`); second tester: confirmed
- **After the retry:** Measure says a lid resting on the box and the box 'go into each other' although their faces only meet at Z 25; the decision's own wording for that case is 'touching'.
- **Steps:** Load s12.cad.json (Body 1 z 0..25, Body 2 lid z 25..27). Right click (300,600) > View > Tape measure. Double click the lid (900,300). Read the row 'To Body 1'. Same from Body 1 with the lid hidden (f50.mjs). Scripts f50.mjs, f51.mjs.
- **Expected:** Fusion Inspect > Interference: no interference; the bodies touch (distance 0).
- **What happened:** 'To Body 1 | they go into each other' (and 'To Body 2 | they go into each other' from the other side). The report itself says Body 2 lowest Z 25 and Body 1 highest Z 25. The rest of the report is right (volume 16527.11, thinnest wall 1.4 mm at the boss, size 70 x 45 x 25).
- **Evidence:** f51.mjs and f50.mjs outputs; f50b.png
- **Second tester:** a11.mjs on s12: View > Tape measure, double click the lid: report for Body 2 reads 'Lowest, highest | Z 25 to 27 mm' and 'To Body 1 | they go into each other'. Body 1 tops out at Z 25. The decision itself distinguishes 'they go into each other' (surfaces cross) from 'touching', so this is wrong by the app's own rule; clearance.ts works from the drawn triangles, and coplanar contact is evidently read as crossing.
- **Where (sure, size S):** app/src/operation/collide.ts:57-77 (crosses, the `slack = -mode.edge * nl` edge test) and :91-92 (triCross / apart), DEEPMODE at :15; called from app/src/interaction/clearance.ts:23 (clearanceBetween: `collides(ma.tris, mb.tree, 0, false, true)`); worded at app/src/interaction/measure.ts:154 (clearanceWords)
- **Cause:** The 'deep' crossing test counts a segment that crosses a triangle's plane exactly on that triangle's edge as a crossing (the edge slack is +1e-4, so e = 0 passes). A lid's flat bottom lying on the rim of a hollow box has bottom-triangle edges that run from over the cavity to over the wall, so they cross each inner wall triangle's plane exactly at its top edge (z 25); `apart` does not reject the pair because the wall's top corners are at distance 0 from the lid's plane, so clearanceBetween returns 'overlap' before the 'touching' test is reached. The unit test only puts two boxes face to face (edges coincide, none crosses a wall plane), so it passes.
- **Mend:** In triCross for the deep mode, also require the pierced triangle to really straddle the other's plane (some corner more than eps on each side), not merely 'not apart'; a wall that only reaches up to the lid's plane is then no crossing, and clearance.ts falls through to 'touching'. collide.ts is shared with the hard bodies' 'overlaps' warning (in_484), so say it in the handoff. Add a lid-on-hollow-box case to the tests.
- **Touches:** dec_measure_report (touching vs go into each other); dec_hard_bodies / in_484 (the DEEP mode)
- **Existing test:** app/test/measure.test.ts ("two bodies: the nearest distance between their surfaces, touching, and inside each other"); app/test/collide.test.ts
- **Replay:** `prototypes/walkthrough-2026-12-12/f360/` and `f360-verify/`

## f360-section-no-way-off

**Cross section: the message points to 'the bar below' to turn it off, but there is no bar or button; the view stays sliced**

- **Is:** minor, ux, mend; recorded as fixed, still seen (`inspect-section-plane-undiscoverable (audit: partly-fixed, 'Stop cutting/Cut the view in bar')`); second tester: confirmed-with-correction; issue `section-no-way-off`
- **After the retry:** Cross section's message points to 'the bar below' to turn the cut off, but the message itself covers the Stop cutting button; the button only shows after clicking the faint outline of the plane, and the cut surface is drawn white like the page.
- **Steps:** Load s12.cad.json. Right click (300,600) > View > Cross section. Wait 7 s. Click blank (300,700). Script f58.mjs (also f51.mjs).
- **Expected:** Fusion: Section Analysis sits in the browser with an eye to switch it off; here at least the 'Stop cutting' button the audit describes.
- **What happened:** Message: 'Sliced: ... the bar below turns the cut off...'. The bottom bar holds only that sentence; the list of titled elements has no stop button. After a blank click the plane's handles go and the model is still cut, with nothing on screen to restore it (f58b.png). The cut surface is drawn white with faint dots, the same as the page, so the wall section is hard to read. The plane defaults to a horizontal slice even though nothing was selected.
- **Evidence:** f58.mjs output (titles before and after); f51a.png, f58b.png
- **Second tester:** a11.mjs on s12: View > Cross section: the bar holds only the sentence 'Sliced: ... the bar below turns the cut off ...' (still there after 7 s), no button among the titled elements although the plane is chosen and its handles are shown. After a blank click the model stays cut and the bar is empty (a11_sec2.png). Correction: there is a way off. A thin grey outline of the plane stays; clicking its edge (a12.mjs, 1000,152) brings 'This plane cuts the view ... | Stop cutting' to the bar. So the button exists but is hidden behind the message at the one moment the message points to it, and afterwards needs a click on a faint outline. Cut surface drawn white with dots: seen too.
- **Where (sure, size S):** app/src/interaction/control/section.ts:183 (doPlaneNew sets session.message '...the bar below turns the cut off...'); app/src/interaction/notice.ts:22-23 (noticesOf: `else if (f.message) ... else if (cont)`); app/src/interaction/frame.ts:515 (continueNote builds the 'Stop cutting' status); cut face look: app/src/ui/view.ts:~254-345 (sectionGroup, hatch, in_2147/in_2169)
- **Cause:** noticesOf shows the session message or the continue note, never both; doPlaneNew sets a message in the same state in which the plane is selected, so the status with the 'Stop cutting' button is not built while the message that points to it shows. The message does not time out (still there after 7 s); a blank click clears selection and message together, so sectionNow is null and the button never appears until the plane's faint edge is clicked. The white cut face is the hatch colouring in view.ts (not read line by line: plausible only for that part).
- **Mend:** In doPlaneNew set `message: null` (or move the useful words into continueNote's text at frame.ts:515) so the status with 'Stop cutting' / 'Cut the view' shows at once. The cut face colour was tuned by the owner (in_2147, in_2169): ask before darkening it.
- **Touches:** dec_history_inspect_2026_12_12 item 1 (in_2670); dec_cross_section
- **Existing test:** app/test/notices.test.ts (noticesOf); app/test/sectionorb.test.ts
- **Replay:** `prototypes/walkthrough-2026-12-12/f360/` and `f360-verify/`

## onshape-measure-ignores-body-names

**Measure lists 'Body 1' and 'Body 2' after the bodies were renamed**

- **Is:** minor, bug, mend; new; second tester: confirmed
- **After the retry:** The Measure report names renamed bodies 'Body 1' and 'Body 2' and counts a hidden body in the overall size without marking it.
- **Steps:** Ctrl+O dl/named.cad.json (bodies renamed 'Flange DN20' and 'Gasket' in History > Bodies; Gasket hidden). Right click (150,300) > View > Tape measure.
- **Expected:** The names given in the Bodies list are used wherever a body is named (Onshape parts list names appear in Mass properties and Measure).
- **What happened:** The panel reads 'Body 1 ... To Body 2: touching ... Body 2 ...'. The hidden Gasket is also counted in 'Size, all together 90 x 90 x 28' with no mark that it is hidden.
- **Evidence:** f51.mjs 'measure open' text.
- **Second tester:** Own replay (v10.mjs): History > Bodies lists 'Flange DN20' and 'Gasket'; View > Tape measure panel reads 'Bodies 2 ... Size, all together 90 x 90 x 28 mm ... Body 1 ... To Body 2: touching ... Body 2 ...'. The hidden gasket is counted with no mark.
- **Where (sure, size S):** app/src/interaction/measure.ts:74 (`To Body ${index+1}`), :172 (section titles `Body ${i + 1}` / "Body 1"), :190 (title of a selected body); overall size at :164-170 (all bodies, no look at scene.hiddenBodies). The name helper is app/src/interaction/panels.ts:64 (bodyLabel, reads scene.names)
- **Cause:** The report builds every body title and 'To Body N' label from the body's index and never reads scene.names, which the Bodies list and export use through bodyLabel. The model section sums and boxes every body in scene.parts and never consults scene.hiddenBodies, so a hidden body is counted unmarked.
- **Mend:** Use bodyLabel(scene, ref) at the three places (panels.ts imports measure.ts, so move bodyLabel/bodyNumber to a small shared module or read scene.names in measure.ts to avoid a cycle), and add '(hidden)' to the title of a body in scene.hiddenBodies plus a word on the 'Bodies' line ('2, 1 hidden'). Whether hidden bodies should be left out of 'Size, all together' instead of marked is a small owner question. measure.test.ts keys on 'Body 1|To Body 2' for unnamed bodies, which stays as is.
- **Touches:** dec_measure_report; dec_hidden_bodies
- **Existing test:** app/test/measure.test.ts
- **Replay:** `prototypes/walkthrough-2026-12-12/onshape/` and `onshape-verify/`

## onshape-measure-mode-typed-number-fillets

**With the Tape measure on, clicking an edge arms Fillet: a typed number + Enter rounds the edge being measured**

- **Is:** minor, bug, mend; new; second tester: confirmed
- **After the retry:** With the Tape measure on, clicking an edge still arms Fillet, so a typed number + Enter rounds the edge being measured.
- **Steps:** Ctrl+O dl/flange.cad.json, top view (Z). Right click (150,300) > View > Tape measure. Click a bolt hole rim at (1158,450). Type 2, Enter.
- **Expected:** While measuring, nothing edits the model (Onshape's Measure is read-only).
- **What happened:** The bar shows 'Fillet | Chamfer | Constant | Variable' under the Measure panel; 2 + Enter fillets the hole rim (volume 70912.59 -> 70885.91) while the Measure panel stays open.
- **Evidence:** f66.mjs last line; f51-c.png shows the Fillet bar under the Measure panel.
- **Second tester:** Own replay (v10.mjs, flange.cad.json, bottom view after Z): Tape measure on, click hole rim at (1158,450): bar shows 'Fillet | Chamfer | Constant | Variable' with the Measure panel showing the edge (length 28.27, diameter 9). Typing 2 opens a box at (1051,450); Enter adds edgeMod fillet 2, volume 70912.59 -> 70885.91, Measure panel still open. dec_typed_number_goes_where_it_is_aimed has no rule for the measure mode. I would rate it nearer major than minor: a look-only mode that edits the model.
- **Where (sure, size S):** app/src/interaction/control/modal.ts:375-387 (doTyped: digit with a selection starts autoOp for it); app/src/interaction/operations.ts:728 (autoOp gives the fillet for a body edge); app/src/interaction/controller.ts:258 (tape goes false on the selection change while panel stays "measure"); app/src/interaction/control/modal.ts:735 (tape:measure)
- **Cause:** doTyped's guard is only `!s.op && !s.tool && !s.picking && !s.awaiting`; neither `s.tape` nor `s.panel === "measure"` is looked at, so with the Measure panel open a digit starts the selection's automatic operation (fillet for an edge) and Enter applies it. Note that the click on the edge itself sets `tape` false (controller.ts:258), so the guard has to be on the panel, not on `tape`. The Fillet / Chamfer bar is shown by the same automatic operation for the selection.
- **Mend:** Add `&& s.panel !== "measure"` (and `!s.tape`) to the condition at modal.ts:375, as item 2 of the decision did for the fastener panel; decide with the owner whether the automatic Fillet bar and handles should also be put away while the Measure panel is open (that is in the frame's auto-op path, a larger change). Add the rule as an item to the decision.
- **Touches:** dec_typed_number_goes_where_it_is_aimed (in_2582: has no rule for the measure mode; a new item needs the owner's word)
- **Existing test:** none found on typed numbers with the Measure panel; app/test/measure.test.ts is the nearest
- **Replay:** `prototypes/walkthrough-2026-12-12/onshape/` and `onshape-verify/`

## precise-measure-areas-from-mesh

**Measure: volume is exact but face areas are a little off, and a hole reports only radius and diameter**

- **Is:** minor, ux, owner decides first; a recorded choice that still trips (`dec_measure_report`); second tester: by-design
- **After the retry:** Measure gives face areas from the triangles (about 0.04 % off, with no 'about') beside an exact volume, and a hole reports only radius and diameter; both are recorded in dec_measure_report.
- **Steps:** Finished part. Right click blank > View > Tape measure. Click the pocket floor; click the top face; click the hole wall; click the boss wall.
- **Expected:** Inventor's Measure and iProperties give exact area, and for a cylinder its area, axis position and length. Hand values: pocket floor 600 - 36 pi = 486.903 mm2; top face 56*36 - 600 - (114 + 9 pi) - 25 pi = 1195.186 mm2.
- **What happened:** Pocket floor 487.09 mm2 (+0.19), top face 1195.36 mm2 (+0.17). Hole wall: 'Radius 6 mm, Diameter 12 mm' only (no area, no depth, no centre position). Boss wall: 'Radius 5 mm, Diameter 10 mm'. Volume 31162.96 mm3, size 60 x 40 x 35, floor-to-top distance 8 mm, top-to-side angle 90 degrees are all right. Weight is given only in grams, also in inch mode.
- **Evidence:** prototypes/walkthrough-2026-12-12/precise/f42.mjs, f43.mjs, f46.mjs (panel text printed)
- **Second tester:** Seen (v10.mjs on part4): pocket floor 487.09 mm2 (exact 486.903), top face 1195.36 mm2, hole wall 'Radius 6 mm, Diameter 12 mm' only, boss wall 'Radius 5 mm, Diameter 10 mm' only; volume 31162.96, size 60 x 40 x 35. dec_measure_report item 3-4 says areas are the sum of the faces' triangles and a round face reports radius and diameter; 'Left out, not guessed'. By design, but a 0.04 % area error next to a kernel-exact volume, with no 'about' on the figure, and no area/depth/axis position for a cylinder, is what a toolmaker will notice. Weight in grams in inch mode not checked.
- **Where (sure, size L):** app/src/interaction/tape.ts:58-70 (readingsOf: a round face returns radius and diameter only; a flat face's area is the sum of its triangles); app/src/interaction/measure.ts:27-37 (areaOf) and :58 (Surface area), :190-197 (face section)
- **Cause:** Areas are summed from the drawn triangles (tape.ts readingsOf, measure.ts areaOf), so a face bounded by arcs is off by the chord error, and the figure carries no 'about'; the volume comes from the kernel (body.volume). For a round face readingsOf returns as soon as it has a radius, so no area, depth or axis position is given. Both are as dec_measure_report items 3, 4 and 7 say.
- **Question:** Question for the owner: should face and surface areas (a) come from the kernel exactly (a new kernel query per face, as volume has: crosses the engine, L), or (b) stay from the mesh but be marked 'about' (S, in readingsOf/areaOf's lines)? And should a hole or post also report its area, its depth/length and where its axis is (roundAxis at measure.ts:81 already has the axis; length needs the face's extent along it: M)? Also unchecked: weight shown in grams in inch mode.
- **Touches:** dec_measure_report (items 3, 4, 7; accepted, so it is a question to the owner, not a quiet change); dec_measure_is_of_the_body
- **Existing test:** app/test/measure.test.ts
- **Replay:** `prototypes/walkthrough-2026-12-12/precise/` and `precise-verify/`

## precise-measure-panel-blocks-picks

**With the tape measure on and nothing selected, the top face of the boss (top left of the view) cannot be hovered or selected**

- **Is:** polish, bug, mend; new (`inspect-panel-white-strip-and-header-overlap is the nearest`); second tester: confirmed-with-correction
- **After the retry:** With the Tape measure on, its fixed 320 x 470 panel covers the top left of the view, so a face under it cannot be seen or picked; the panel cannot be moved and the view is not shifted aside.
- **Steps:** Finished part in the tilted view (boss top at about (330,340)). Right click (1250,300) > View > Tape measure. Click blank (1250,760), then click the boss's top face at (330,340) or (300,330); double click it too. Compare with the tape off.
- **Expected:** The face is selected and the report shows its area, as for every other face.
- **What happened:** Tape on: hover is null, selection stays empty, the report stays on 'The model' (three clicks at two points, and a double click). Tape off: the same clicks select b/body/f@0,0,1,35 and a double click the body. candidatesAt says the face is there in both cases. Most likely the long 'The model' report panel at the top left lies over that part of the view and takes the pointer; the panel cannot be moved and the model is not shifted aside.
- **Evidence:** prototypes/walkthrough-2026-12-12/precise/f46.mjs, f47.mjs (part4.cad.json with and without 'tape'), f46a.png
- **Second tester:** v9.mjs on part4: tape off, clicks at (330,340) and (300,330) select b/body/f@0,0,1,35. Tape on: hover null, selection empty. Cause confirmed, not a pick bug: document.elementFromPoint there is a DIV/SPAN of the Measure panel, an opaque card at x 12..332, y 12..482 (v9a.png). The panel visibly covers the boss top, so the face cannot be seen either; candidatesAt still reports it only because that reads the scene under the panel. Real issue is smaller than stated: a fixed 320x470 panel that cannot be moved and a view that is not shifted aside when it opens; orbiting or panning gets round it.
- **Where (sure, size M):** app/src/ui/panel.ts:11 (the panel element: `position:fixed;left:SLOT.left;top:SLOT.top;width:SLOT.width;max-height:SLOT.maxHeight`, z-index 9) and :67 (sections drawn); app/src/ui/slot.ts:7 (SLOT = width 320, maxHeight 70vh); content from app/src/interaction/measure.ts:161-172 (with nothing selected: 'The model' plus a full section per body); opened by app/src/interaction/control/modal.ts:735
- **Cause:** The Measure report is drawn in the one fixed left window (320 px wide, up to 70vh high, opaque, over the canvas); with nothing selected it lists the model and every body in full, so it is tall. Nothing moves the camera or the window when it opens and the window has no drag, so what is under it cannot be seen or clicked.
- **Mend:** Smallest: make the nothing-selected report short (the 'The model' section only, bodies as one line each or folded) so the window is a third as tall; measure.ts:172. Fuller: let the left window be dragged by its header or shift the view's centre by the window's width when it opens (panelkit/slot and the camera: M, and touches in_2074's 'one window on the left'). Ask the owner which.
- **Touches:** dec_model_panel (the report is the Measure tab of that panel), in_2074 (one window on the left, same place and size)
- **Existing test:** app/test/measure.test.ts (the report's content only; nothing on the window's place)
- **Replay:** `prototypes/walkthrough-2026-12-12/precise/` and `precise-verify/`

## precise-thin-wall-red-fan

**The 'under 0.8 mm' marking is drawn as a spiky red fan across the top face**

- **Is:** polish, ux, owner decides first; new; second tester: by-design
- **After the retry:** The 'under 0.8 mm' mark is drawn as long red slivers across the top face because whole triangles with one thin sample are marked, a limit the decision states.
- **Steps:** Finished part (slot wall 2 mm from the back edge, 2 mm chamfer there). View > Tape measure, click the pocket floor or nothing.
- **Expected:** The thin strip between the slot and the chamfer marked red where it is thin.
- **What happened:** Long red slivers run from the slot's end across the top face to the block's bottom corner (about (920,515) to (450,850)), and short red combs stand at both slot ends. It reads as a rendering fault or as a large thin area. The report line itself ('Thinnest wall 0.47 mm, near 25.67, 38.33, 14.67'; '0.64 % of the surface') is plausible.
- **Evidence:** prototypes/walkthrough-2026-12-12/precise/f46a.png
- **Second tester:** Seen (v9a.png): long red slivers from the slot's end across the chamfered top face down to about (450,850), and red combs at both slot ends; report says thinnest wall 0.47 mm, 0.64 % under 0.8 mm. dec_measure_report states the limit: 'The marks are the whole triangles that have a thin sample, so a large triangle that is thin only in part is marked whole.' So it is recorded, but on a planar face triangulated into long fans it reads as a rendering fault and marks far more than is thin: by design but hurts.
- **Where (sure, size M):** app/src/operation/thickness.ts:74-93 (wallThickness: four samples per triangle, line 92 pushes the whole triangle into thinTris when any sample is under the minimum); app/src/interaction/measure.ts:133-145 (thinPlacesOf); app/src/interaction/frame.ts:667 (`thin`), drawn by view.setThin
- **Cause:** A triangle is marked whole when any of its four sample points has less than the minimum behind it (thickness.ts:92), and a flat face is triangulated into long fans, so one thin sample near the slot paints a sliver that runs across the face. The decision states this limit in its 'Marked in the picture (in_643)' paragraph.
- **Question:** Question for the owner: keep whole-triangle marks, or mark only where it is thin? The second needs the marked triangles cut down: e.g. subdivide a triangle that has both thin and thick samples (to a size limit) and mark only the thin pieces, in wallThickness, or mark a small patch round each thin sample; the 'thinShare' percentage would then also be truer. One module (thickness.ts) plus its tests.
- **Touches:** dec_measure_report (the paragraph 'Marked in the picture (in_643)': 'a large triangle that is thin only in part is marked whole')
- **Existing test:** app/test/measure.test.ts (wall thickness cases)
- **Replay:** `prototypes/walkthrough-2026-12-12/precise/` and `precise-verify/`

