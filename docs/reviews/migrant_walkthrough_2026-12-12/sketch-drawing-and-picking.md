# sketch-drawing-and-picking (19: 10 major, 9 minor)

Part of `docs/reviews/migrant_walkthrough_2026-12-12.md` (`in_2689`): read its "Limits" and "How to use" first.


## precise-ring-offbody-closes-sketch

**Inside an open sketch on a face, a right click off the body > Sketch > Line closes the sketch and starts a new one on the ground plane (z=0)**

- **Is:** major, bug, owner decides first; recorded as fixed, still seen (`gaps-05`); second tester: confirmed-with-correction; issue `ring-sketch-closes-open-sketch`
- **After the retry:** With a face sketch open and nothing selected, a right click off the body > Sketch > Line closes it and starts a new sketch on the ground plane at z=0; this is the recorded rule ('the open sketch is closed when its plane is left'), not a regression of the gaps-05 fix.
- **Steps:** Build the block and the pocket as in precise-sketch-dims-locked-after-cut. Click the pocket floor (650,520), right click it > Sketch > Circle, click (916,274), move, type 12 Enter, right click once (tool off), click blank (400,700) so nothing is selected (bar: 'Sketch 3'). Now right click on blank canvas left of the body at (400,650) > Sketch > Line, click (798,352), click (1092,156). Compare with the right click made on the pocket floor at (1053,323) instead.
- **Expected:** The drawing tool joins the sketch that is open ('Sketch 3'); where the ring happened to be opened should not decide the plane. In Inventor the active sketch stays active until Finish Sketch.
- **What happened:** Right click off the body: the bar flashes 'Sketch 3 closed', then 'New sketch'; the line is stored in sketch k_004 on plane w/XY at z=0 (corners 10,10,0 and 40,30,0) and History gains 'Sketch 4'. In the straight top view it looks exactly as if it were on the pocket floor at z=7. Right click on the face: the line goes into k_003 at z=7 as intended. Nothing was selected in either case, so this is not the 'figure still selected' half that was fixed.
- **Evidence:** prototypes/walkthrough-2026-12-12/precise/f15.mjs run with 'out' and 'in' (parts list with plane and z), f14.mjs + f14c.png (first time it happened by accident)
- **Second tester:** v5.mjs 'out': Sketch 3 (circle on pocket floor z=7) open, nothing selected, right click at (400,650) (candidatesAt = w/XY) > Sketch > Line: bar shows 'Sketch 3 closed' then 'New sketch'; the line is stored in k_004 on plane w/XY at 10,10,0 and 40,30,0; History gains 'Sketch 4'. I did not run the 'in' control. Correction on the record label: this is not a regression of the gaps-05 fix. dec_sketch_typed_sizes_hold item 5 only covers 'while a figure of the open sketch is selected' and states 'the open sketch is closed when its plane is left'. So the nothing-selected case is the recorded rule working as written (BY-DESIGN-BUT-HURTS / the unfixed half of gaps-05), and it still silently puts geometry on z=0 that looks right in the top view.
- **Where (sure, size S):** app/src/interaction/control/modal.ts:643-648 ('sketch:open'); app/src/interaction/controller.ts:196; app/src/interaction/control/pointer.ts:959-966 (doMenu: `under`, the world plane behind when off the body)
- **Cause:** A right click off the body puts w/XY in `menu.plane`; with nothing selected 'sketch:open' takes it as the plane, turnToPlane selects it and controller.ts:196 closes the open face sketch ('Sketch 3 closed'). The line then begins a new sketch at z=0. The code does what the recorded rule says.
- **Question:** Same owner question as sw-ring-sketch-closes-open-sketch. A narrower choice if the rule is to stay: when the right click was on the background (an infinite world plane, or nothing) while a sketch is open, keep the open sketch; only a right click on another face or a selected plane leaves it.
- **Touches:** dec_sketch_typed_sizes_hold item 5 (gaps-05, in_2586); dec_normal_cad_sketches stage 1 (in_2143)
- **Same cause as:** `sw-ring-sketch-closes-open-sketch`
- **Existing test:** app/test/sketchcut.test.ts
- **Replay:** `prototypes/walkthrough-2026-12-12/precise/` and `precise-verify/`

## sw-origin-corner-click-toggles-axes

**Clicking a sketch corner that sits on the origin hides the axes and planes instead of selecting the corner**

- **Is:** major, bug, mend; recorded as fixed, still seen (`solids-origin-click-hides-axes (fixed only for a tool being on); inspect-origin-dot-invisible-button (partly-fixed)`); second tester: confirmed; issue `origin-dot-takes-the-click`
- **After the retry:** With no tool on, clicking a sketch corner that sits on the origin hides the axes and planes instead of selecting the corner, because the origin dot takes the click; the earlier fix covers only the case of a tool being on.
- **Steps:** Fresh /. Right click (1100,200) > Sketch; wheel out 6 notches at (900,600); right click (1100,200) > Sketch > Rectangle; click (702,452) (the origin), move to (900,350), type 80 Tab 50 Enter; Esc once (tool off, sketch still open). Click the rectangle's corner at the origin (700,450). Scripts f7.mjs (sketch open) and f6.mjs (after leaving the sketch).
- **Expected:** Every SolidWorks sketch starts on the origin. Clicking that corner selects the point so I can add Fix / Coincident or read its relations.
- **What happened:** The axes and the three plane panes vanish and an eye button replaces the origin dot; the corner is not selected (selection unchanged). candidatesAt lists d/e_001.p0 first, but the origin dot takes the click. The only way I found to fix that corner is to arm Constraints > Fix first and then click it (f8.mjs), which works.
- **Evidence:** f7-fix.png (axes gone after the click), f6-corner.png (eye icon at the corner), f6.mjs titled list 'Show the axes and the planes @700,450'
- **Second tester:** Own script v2.mjs: 80x50 rectangle from the origin, Esc once (tool off, sketch open), click (700,450). candidatesAt lists d/e_001.p0 first, yet the selection did not change (still the loop) and the titled list changed from 'Hide the axes and the planes @700,450' to 'Show the axes and the planes @700,450': the axes were toggled off. REGRESSED-OR-NOT-FIXED stands for the no-tool case, which is the normal state when selecting a corner.
- **Where (sure, size S):** app/src/main.ts:1003 (worldOrb.passive(...)); app/src/ui/worldorb.ts:22-23, 27 (pointerdown/click stopPropagation, passive)
- **Cause:** The origin dot is a DOM element above the canvas that stops pointerdown and click and toggles 'world:toggle'. It is made passive only while a tool, an operation, a waiting pick or `awaiting` is on, so with no tool it takes the click meant for a sketch corner lying on the origin.
- **Mend:** In main.ts:1003 also make the dot passive when something that is not of the world is under the origin (candidatesAt at the projected origin has a part with origin !== 'world', the same test as paneUnder in pointer.ts:383-390), or simply while `state.sketchOn`. The axes can still be hidden from the View ring.
- **Touches:** dec_solids_minors_2026_12_12 (solids-origin-click-hides-axes); in_463
- **Existing test:** app/test/in463.test.ts
- **Replay:** `prototypes/walkthrough-2026-12-12/sw/` and `sw-verify/`

## change-z-view-key-leaves-ground-plane-selected-sketch-lands-on-it

**Pressing Z for the top view selects the ground plane; the next right click on a face > Sketch then draws on the ground plane, not on the face**

- **Is:** major, bug, mend; new; second tester: confirmed-with-correction
- **After the retry:** Pressing Z selects the ground plane (likely on purpose), and the next right click on a face > Sketch then draws on the ground plane instead of the face; the only sign is 'Sketch 1 is already on this plane'.
- **Steps:** Ctrl+O E.cad.json (part with base top at z=10). Press Z. Right click the base's top face at world (-24,-16,10) > Sketch > Circle. Click at (-24,-12), type 4, Enter, Esc. Right click the disc > Repeat > Mirror copy, type -17, Enter. Exit sketch.
- **Expected:** Right click on a face > Sketch sketches on that face, as it does when nothing is selected (and as in every CAD program). A view key should not change the selection.
- **What happened:** After Z the selection is w/XY. The circle is stored on plane w/XY at z=0, under the solid, and nothing in the sketch view shows that; only after Exit the bar says 'Sketch 6, on the XY plane'. The sketch is invisible inside the body and a typed -10 would cut downward into nothing. Also in this state the mirrored copy is drawn as a bare dot with no circle (on a face sketch the copy is a circle).
- **Evidence:** c16.mjs and c17.mjs (same result twice: addPart plane 'w/XY', at [-24,-12,0]); c17a.png (mirror copy is only a dot), c17b.png; compare c18.mjs / c18b.png on the face proper
- **Second tester:** v06.mjs on E.cad.json: after Z the selection is ["w/XY"]. Right click on the top face (candidatesAt there gives only b/body/f@0,0,1,10) > Sketch > Circle: selection stays w/XY and the bar says 'A new sketch begins here. Sketch 1 is already on this plane | Edit Sketch 1 | New sketch', i.e. the ground plane, not the face. Without the Z key the same right click selects the face (v07.mjs: sel b/body/f@0,0,1,10, plane d/p_016). Correction: there is one indirect sign before drawing ('Sketch 1 is already on this plane'), which a user will not read as 'you are on the ground plane'. The Z button's own title ('The selected plane lies across Z') suggests the view-selects-plane part is deliberate; I found no decision covering the right click on a face not overriding it. Mirror-copy-as-a-dot part not replayed.
- **Where (sure, size S):** app/src/interaction/control/viewing.ts:95-98 (doLook0 selects the world plane); app/src/interaction/control/modal.ts:641-643 ('sketch:open': `selectionOf(...).length === 1 && sel ? sel : s.menu?.plane ...`); app/src/interaction/control/modal.ts:86 (sketchPlane, same order for the tools)
- **Cause:** Z, X or Y outside a sketch select that world plane on purpose (in_190). 'sketch:open' and sketchPlane then prefer the one selected plane over the surface the right click was on (in_2201, made for an Offset plane just created), so the face under the right click is ignored and the sketch begins on w/XY. frame.ts:510 then says 'Sketch 1 is already on this plane'.
- **Mend:** In modal.ts:643 and modal.ts:86 let a selected world plane give way when the right click was on a flat face of a body or a drawn plane (`menu.plane` / `over` with origin !== 'world'); a selected drawn or offset plane keeps winning, so in_2201 holds. Worth telling the owner, since it narrows in_2201 and in_169.
- **Touches:** in_2201; in_169; in_190 (the view key selects the plane); dec_ui_plane_selection
- **Existing test:** app/test/sketchcut.test.ts
- **Replay:** `prototypes/walkthrough-2026-12-12/change/` and `change-verify/`

## multi-two-circles-in-one-sketch-cut-one

**A sketch with two hole circles: 'type a number to make a solid' cuts only the last-drawn circle and hides the other with the sketch; selecting both is fiddly and fails silently**

- **Is:** major, ux, mend; known, still open (`gaps-06 (partly-fixed, two-figure case 'not done'); gaps-07 (untouched: small circle disc cannot be picked)`); second tester: confirmed-with-correction; issue `exit-sketch-number-takes-last-figure`
- **After the retry:** With two hole circles in one sketch the number typed after Exit sketch cuts only the last-drawn circle and hides the other with the sketch; picking both from their middles takes centre points and the typed depth then fails without a message.
- **Steps:** Build the 100x60x8 plate (build.mjs plate()). Click the top face, right-click > Sketch > Circle, wheel out, draw Ø8 at (20,30) and (80,30) (click centre, type 8, Enter, twice), Exit sketch. A) Type -8, Enter (b2.mjs). B) Instead click the middle of circle 1, Shift+click the middle of circle 2, type -8, Enter (first b3.mjs run). C) Click 2 mm off-centre in each (second b3.mjs run).
- **Expected:** Extruded Cut of a sketch takes every closed profile in it: two through holes (volume 47195.8).
- **What happened:** A) Only the second circle is cut (volume 47597.9 = one hole); the other circle disappears with 'Sketch hidden after extrude | Show'. B) The clicks take the two centre points; '-8' becomes a 'Distance' field showing 8 (minus dropped) and Enter says 'Nothing is made: that number makes nothing here'. C) On the far, smaller-on-screen circle the click takes the circle line, not its disc; with one line and one disc selected the bar still says 'Pull its arrow or type a number to make a solid' and '-8 Enter' does nothing with no message. It only worked by aiming 16-17 px off-centre in both discs (build.mjs cut()).
- **Evidence:** b2.mjs: 'v=47597.9'; b3.mjs runs: sel ['d/e_017.c','d/e_019.c'] msg 'nothing is made...'; sel ['d/e_017.k','d/disk@e_019.k'] unchanged; b4.mjs: 'v=47195.8'. Screenshots b2g.png, b3c.png.
- **Second tester:** Built the plate from scratch (t14.mjs). After Exit sketch the selection is only the last circle's disc (d/disk@e_019.k) and the bar says 'Sketch 2, on a plane. Pull its arrow or type a number to make a solid'; -8 Enter gives v=47597.9 (one hole) and 'Sketch hidden after extrude | Show'. A confirmed. B (t16.mjs): a click in the middle of circle 1 takes its centre point (d/e_017.c, rank 0 over the disc); correction: in my run the Shift+click on the second centre did not add anything (selection stayed the one point), '-8' opened no field at all and Enter did nothing with NO message (the reporter got a Distance field and 'Nothing is made'). Either way the cut fails from centre clicks. C (line vs disc on the far circle) not replayed.
- **Where (sure, size S):** A: app/src/interaction/control/modal.ts:284-292 (commitFigure), app/src/interaction/controller.ts:382 (exitSketch), app/src/interaction/frame.ts:525 (the bar). B and C: app/src/interaction/control/modal.ts:374-387 (doTyped), app/src/interaction/operations.ts:735 (autoOp)
- **Cause:** A: after Exit sketch only the last circle's disc is selected (in_080) while the bar names the sketch; the typed -8 extrudes that one disc, and the step hides the whole sketch with the other circle (recorded in dec_normal_cad_sketches stage 1). B: centre points are selected, and the number falls through doTyped. C: a line plus a disc is neither 'all faces' for autoOp nor a dimension, so the number is dropped silently while the bar still offers 'type a number'.
- **Mend:** A: the frame.ts:525 wording of print-exit-sketch-selects-last-figure ('1 of 2 figures'), or, as an owner choice, Exit sketch leaves every closed figure of the sketch selected when they do not overlap. B and C: the doTyped message of onshape-circle-centre-outranks-disc-silent; also make the bar's 'type a number' clause (frame.ts:525) require that every selected part is a face, not `sel.some`.
- **Touches:** gaps-06 (docs/reviews/walkthrough_audit_2026-12-12.md, two-figure case 'not done'); dec_interaction_spec (in_080); dec_normal_cad_sketches
- **Same cause as:** `print-exit-sketch-selects-last-figure`
- **Existing test:** app/test/sketchmode.test.ts
- **Replay:** `prototypes/walkthrough-2026-12-12/multi/` and `multi-verify/`

## precise-no-construction-geometry

**Centring a hole by constraint needs a real diagonal line, which then splits the hole profile: the first cut removed the wrong region**

- **Is:** major, migration-friction, missing feature; known, still open (`sketch-missing-tools`); second tester: opinion-stands
- **After the retry:** There is no construction geometry and edge midpoints cannot be picked, so centring a hole by constraint needs a real line that splits the profile; Symmetric and Vertical between a centre and wall edges are not applied.
- **Steps:** On the pocket floor sketch (circle d=12 drawn off centre at about 22,18): try Constraints > Symmetric with the centre and the two side walls selected; try Vertical with the centre and the front wall selected; try Midpoint with the centre and the front wall. Then the app's way: Sketch > Line from (13,12) to (37,27); select an end + the pocket corner > Coincident (twice); select the centre + the line > Midpoint. Exit sketch, click inside the circle at (640,500) in the tilted view, type -7 Enter.
- **Expected:** Inventor: a construction line (or a midpoint snap / Vertical between the centre and an edge midpoint, or Symmetric about two lines) centres the circle and takes no part in the profile; one click on the circle cuts the hole.
- **What happened:** Symmetric: 'Select two points and the straight line to mirror them in first'. Vertical: 'Select a line, two points, or a face or an axis of a body first'. Midpoint puts the centre on the wall's middle. There is no construction toggle and edge midpoints cannot be picked. The diagonal + 2 Coincident + Midpoint does hold the centre (a drag is refused), but it is 4 commands and about 14 clicks, and the diagonal is real geometry: it cuts the floor and the circle into regions. My click took the triangle-minus-half-disc region and Enter cut that (volume 29495.84 instead of 30408.32). The hole has to be made by Shift-selecting both half discs from the top view, which gave 30408.3186 (expected 30408.3187). Also a line drawn exactly corner to corner gets no coincidence unless the small amber offer is clicked.
- **Evidence:** prototypes/walkthrough-2026-12-12/precise/f13.mjs (three refusals), f16.mjs + f16e.png (line not tied: the drag moves it), f17.mjs (held), f18.mjs + f18c.png (wrong region, 29495.84), f19.mjs (two halves, 30408.3186)
- **Second tester:** Factual part checked: grep of app/src finds 'construction' only in spiral.ts and sprocket.ts (no sketch construction toggle); the Constraints ring holds Horizontal, Vertical, Parallel, Perpendicular, Angle, Coincident, Collinear, Tangent, Concentric, Equal, Dimension, Midpoint, Symmetric, Fix, Collide and nothing for construction. v12.mjs: Symmetric with circle centre + two pocket-wall edges, and Vertical with centre + front wall edge, are not applied (the item falls into 'Symmetric: Click it' / 'Vertical: Click it' mode). I did not replay the diagonal + coincident + midpoint route or the wrong-region cut (29495.84). The audit lists the construction toggle as untouched (sketch-missing-tools), so STILL-OPEN is right.
- **Where (sure, size L):** not found as a feature. Nearest code: app/src/interaction/constraintlist.ts:15-16, 27 (what Vertical and Symmetric accept); app/src/interaction/hold.ts:69-74 (the 'mid' hold of a line or body edge); app/src/operation/loops.ts and app/src/operation/regions.ts (every drawn line bounds figures)
- **Cause:** No drawn part has a construction flag ('construction' appears only in spiral.ts and sprocket.ts), so every line takes part in the loops and regions. Symmetric takes only two points and a straight line, Vertical only a line, two points, or a face or axis of a body. The middle of an edge exists only as a snap while a point is placed, not as a part that can be selected.
- **Pieces:** Pieces: (1) a `construction` flag on drawn lines and circles in operation/part.ts, saved with the sketch; (2) loops.ts and regions.ts leave such parts out of figures while the solver, snaps and constraints still use them; (3) a dashed look and a toggle in the Sketch ring or the bar; (4) export and Offset skip them; (5) optionally the middle of a body edge as a pickable point, and Symmetric about two lines. Already there: Midpoint, Coincident, Symmetric about a line, the midpoint snap in hold.ts, body edges as anchors (operation/anchors.ts). Needs an accepted decision first (rule 9).
- **Touches:** sketch-missing-tools (docs/reviews/customer_walkthrough_2026-12-11.md); dec_scope_real_cad
- **Replay:** `prototypes/walkthrough-2026-12-12/precise/` and `precise-verify/`

## precise-straight-view-picks-bottom-edge

**In a straight top view a click on the part's outline takes the bottom edge on one side and the top edge on the others; the chamfer goes onto an edge that cannot be seen**

- **Is:** major, bug, mend; new (`camera-10 (no select-other) is the nearest recorded item`); second tester: confirmed-with-correction
- **After the retry:** In a straight top view a click on the part's outline takes the hidden bottom edge (on a plain block all four times), so a chamfer goes onto edges that cannot be seen; coincident edges tie and the far one wins.
- **Steps:** Open the finished block with pocket, hole and slot in the straight +Z view (60 x 40 x 15, origin corner at screen (700,450), 9.8 px/mm). Click the front outline (994,450), then Shift+click the right (1288,254), back (994,58) and left (700,254) outlines. Click 'Chamfer' in the bar, type 2, Enter.
- **Expected:** Top view, clicking the outline: the visible (top, z=15) edge on all four sides, or a way to choose between coincident edges. Inventor offers 'Select Other' when edges coincide.
- **What happened:** Selection is three top edges (…,15) and one bottom edge: b/body/e@0,40,0~0,0,0~0,20,0 for the left side. The chamfer is applied to that mix (volume 29586.83, not the 29592.16 four top edges would give) and nothing in the top view shows that one of them is underneath. The same left edge was also taken at z=0 when I dimensioned the pocket to it. candidatesAt lists both edges with the same score.
- **Evidence:** prototypes/walkthrough-2026-12-12/precise/f27.mjs (selection printed), f07.mjs and f09.mjs (distance relation to b/body/e@0,40,0~0,0,0), f06.mjs ('under block edge' shows both edges, score 0)
- **Second tester:** v6.mjs on a plain 60x40x15 block in the straight +Z view: candidatesAt lists bottom and top edge with the same score at all four outline points, bottom first; clicking front, then Shift+right, back, left selected FOUR BOTTOM edges (z=0), not a mix; Chamfer 2 Enter gave vol 35610.67 on edges that cannot be seen from the top. In v3.mjs (sketch on the top face open) the left outline gave the z=0 edge and the front outline the z=15 edge, which is the reporter's mix. So it is worse than described: on a plain block the hidden bottom edge wins every time. camera-10 (no select-other) was answered by the human as 'navigate round the part', but that answer does not cover a coincident-edge tie going to the far edge.
- **Where (plausible, size S):** app/src/interaction/picking.ts:191 (the sort's last key, `a.ref < b.ref`) and 127-139 (`visible`)
- **Cause:** In a straight top view the top and bottom outline edges fall on the same pixels and get the same score. The sort has no depth key for corners and lines, so the tie goes to the ref string order, and '...,0~...' sorts before '...,15~...': the bottom edge wins. I read the sort; that `visible` does not hide the bottom edge (the ray runs along the side face and the rim of the top face, so no face is counted in front) is inferred from the testers' candidate lists, not traced.
- **Mend:** Carry the depth along the ray of each corner or line candidate (the point `at` already found at lines 145-146) and use it as the tie-break before the ref order: of two edges within about half a pixel of each other, the one nearer the eye first. The far one is then the second click, as selection.click already cycles.
- **Touches:** dec_clean_engine_design section 4; dec_untouched_items_2026_12_12 (camera-10, 'navigate round the part' does not cover this tie)
- **Existing test:** app/test/picking.test.ts
- **Replay:** `prototypes/walkthrough-2026-12-12/precise/` and `precise-verify/`

## print-exit-sketch-selects-last-figure

**After Exit sketch the last-drawn figure is selected, so 'type a number to make a solid' turns the hole circle into a peg instead of the plate**

- **Is:** major, ux, mend; new; second tester: confirmed; issue `exit-sketch-number-takes-last-figure`
- **After the retry:** After Exit sketch the last figure drawn stays selected while the bar says 'Sketch 1 ... type a number to make a solid', so a number extrudes the hole circle into a peg instead of the plate.
- **Steps:** Empty page 1400x900. Ring > Sketch > Rectangle, click 500,500, move 600,450, type 60 Tab 20 Enter, right-click empty. Ring > Sketch > Circle, click 560,380, move, type 4 Enter, right-click empty. Click 'Exit sketch'. Read the bar, type 3 Enter.
- **Expected:** The bar says 'Sketch 1, on the XY plane. Pull its arrow or type a number to make a solid'. A newcomer expects the plate (outline minus hole), or nothing selected and a prompt to click the area wanted.
- **What happened:** The selection after Exit is d/disk@e_015.k (the 4 mm circle), with the arrow on it. Typing 3 makes a 4 mm x 3 mm peg (volume 37.7, bbox 4 x 4 x 3) and hides the sketch ('Sketch hidden after extrude [Show]'). The persona has to undo, click inside the big region and type again; that then gives the right plate (3562.3 mm3).
- **Evidence:** p08f.png (arrow on the small circle, bar text), p08h.png; model() volume 37.699
- **Second tester:** Seen in two fresh runs: after rectangle + circle, Exit sketch leaves selection d/disk@e_015.k with the arrow on the small circle while the bar says 'Sketch 1, on the XY plane. Pull its arrow or type a number to make a solid' (a1_exit.png). With only the rectangle drawn the selection is the rectangle's loop, so it is 'the last figure drawn'. I did not type 3 on the disc myself (I pressed Esc and clicked the big region, which gave the 3562.3 mm3 plate), so the 37.7 mm3 peg is the tester's number, consistent with what is selected. No decision found that says the last figure should be selected on exit.
- **Where (sure, size S):** app/src/interaction/control/modal.ts:284-292 (commitFigure selects `fin.select`); app/src/interaction/controller.ts:382 ('exitSketch' keeps the selection); app/src/interaction/frame.ts:525-526 (continueNote)
- **Cause:** Each tool leaves its new closed figure selected (recorded, in_080). exitSketch only clears sketchOn and the tool, so the last figure drawn is still selected. continueNote then names the whole sketch ('Sketch 1, on the XY plane') and adds 'Pull its arrow or type a number to make a solid' because a drawn face is selected. The number goes through autoOp to that one figure.
- **Mend:** Smallest: in frame.ts:525 word the sentence for what is selected when the sketch holds more closed figures than are selected, e.g. 'Sketch 1 ... 1 of 2 figures is selected: type a number to make a solid of it, or click the area you want'. The other choice, which needs the owner because it changes in_080 at the moment of leaving: exitSketch clears the selection when the sketch has more than one closed figure.
- **Touches:** dec_interaction_spec (in_069, in_079, in_080); dec_normal_cad_sketches (in_2632, firstrun-04)
- **Existing test:** app/test/sketchmode.test.ts
- **Replay:** `prototypes/walkthrough-2026-12-12/print/` and `print-verify/`

## print-no-text-no-primitives

**No Text tool and no ready-made box/cylinder: the name tag cannot carry a name**

- **Is:** major, missing-feature, missing feature; known, still open (`sketch-missing-tools (partly-fixed), inspect-missing-pro-features`); second tester: opinion-stands
- **After the retry:** There is no Text tool and no ready-made box or cylinder anywhere in the rings or the menu.
- **Steps:** Open the ring and every sub-ring (Sketch, Shape, Models, Move, Repeat, Select, View) and read every tooltip; open the '...' menu.
- **Expected:** Tinkercad: drag a Box, Cylinder or Text from the shapes panel. Shapr3D / Fusion: a sketch Text tool. A name tag is the first thing a printing hobbyist makes.
- **What happened:** Sketch has Rectangle, Circle, Polygon, Line, Curve, Spline, Trim, Offset, Offset plane. Models has only Gears, Bearings, Drives, 'Wheels, shafts'. No Text anywhere, no primitive solids.
- **Evidence:** p10_Models.png, p10_Shape.png; tooltip list printed by the ring-enumeration script
- **Second tester:** Enumerated the ring and every sub-ring on a fresh page (b15.js). Sketch: Rectangle, Circle, Polygon, Line, Curve, Spline, Trim, Offset, Offset plane. Models: Gears, Bearings, Drives, 'Wheels, shafts'. Shape: Push pull, Fillet chamfer, Hollow, Revolve, Loft, Sweep, Scale, Boolean, Fabricate. '...' menu: Import, Export, Projects, Fabricate, Open tutorial, Settings. No Text tool and no primitive solids anywhere; no text tool in app/src either. Matches the record (sketch-missing-tools: text 'no trace'). Side note for the persona: a ruler does exist (View > Tape measure).
- **Where (sure, size L):** not found as a feature. The ring is app/src/interaction/control/pointer.ts:189 (Sketch items) and the Models group beside it; model tools start in app/src/interaction/control/modal.ts:118 (beginTool) and app/src/operation/modelkinds.ts
- **Cause:** The Sketch ring lists rect, circle, polygon, line, arc, spline, trim, offset and offset plane; Models holds gears, bearings, drives, wheels and shafts. No text tool and no box or cylinder maker exists anywhere in app/src.
- **Pieces:** Primitives: a Box and a Cylinder entry that run what exists (a rectangle or circle on the selected plane plus an extrude, as one tool with size fields like the model tools in modelkinds.ts and beginTool); pieces are the ring entries, icons, one number box, and one batch command. Text: a font outline source (a licence row in docs/licenses.md first, rule 10), glyph outlines to sketch lines and splines (operation/splinering.ts makes closed spline loops), a text box and size field, and letters with holes as regions (regions.ts handles them). Both need an accepted decision first (rule 9).
- **Touches:** sketch-missing-tools; inspect-missing-pro-features; dec_scope_real_cad
- **Replay:** `prototypes/walkthrough-2026-12-12/print/` and `print-verify/`

## sw-ring-sketch-closes-open-sketch

**Right click > Sketch inside an open sketch on a face closes it and starts a new sketch on the world XY plane; the next circle lands 6 mm below the face**

- **Is:** major, bug, owner decides first; new (`sketch-offset-loses-selection (partly-fixed: 'the Sketch ring selecting the plane ... left for the human')`); second tester: confirmed; issue `ring-sketch-closes-open-sketch`
- **After the retry:** With a sketch on a face open and nothing selected, right click > Sketch > Circle closes it and starts a new sketch on the ground plane, so the circle lands 6 mm under the face while the top view looks the same; only the 'figure selected' case was mended and this half was left to the human.
- **Steps:** Build plate 80x50x6 and flange (build.mjs bracket()). Click plate top face (600,570), right click it > Sketch (view goes top-down, bar 'New sketch'), right click (1150,700) > Sketch > Circle, click a centre, type 6.5 Enter, Esc: bar says 'Sketch 4'. Click blank (300,750). Right click (1150,700) > Sketch bubble > Circle bubble (click the ring bubbles themselves). Click at about model (64,35), move, type 6.5, Enter. Script f25.mjs (and f24.mjs step by step).
- **Expected:** In SolidWorks picking another sketch tool while a sketch is open keeps me in that sketch. The second circle belongs to Sketch 4 on the plate's top face (z=6).
- **What happened:** Clicking the ring's Sketch bubble shows 'Sketch 4 closed', the selection becomes w/XY and the bar says 'New sketch'. The circle is added as Sketch 5 with plane w/XY at [64.03,35.02,0], i.e. on the ground under the plate. The top-down view looks identical so nothing tells me. (Pressing the C key instead keeps Sketch 4.)
- **Evidence:** f25.mjs output: msg 'Sketch 4 closed', sel ["w/XY"], addPart plane 'w/XY' at [64.03,35.02,0] sketch k_005, bar 'Sketch 5'
- **Second tester:** Own script v8.mjs (my own saved bracket, Sketch 4 opened with its pencil, History closed, click blank, right click (1150,700) > Sketch > Circle): message 'Sketch 4 closed', selection ['w/XY'], bar 'New sketch'; the 6.5 circle was added with plane 'w/XY' at [64.03,35.02,0] in sketch k_005 (bar 'Sketch 5'), 6 mm under the plate top. Correction to the record tag: this is the unselected remainder of gaps-05 (rule 5 keeps the sketch only when a figure of it is selected), so STILL-OPEN/partly-fixed rather than wholly NEW. I entered the sketch by the pencil, not by face > Sketch; same result.
- **Where (sure, size S):** app/src/interaction/control/modal.ts:635-650 (doRunAction 'sketch:open'); app/src/interaction/controller.ts:196 (the 'Sketch N closed' rule); app/src/interaction/control/modal.ts:81-88 (sketchPlane) and 137-143 (beginTool)
- **Cause:** Opening the ring's Sketch item runs 'sketch:open'. With nothing selected `pl` is the plane the right click was on (`s.menu.plane`, here w/XY); line 646 keeps the open sketch only when it was opened by its pencil (`sketchOn.edit`) and the plane is the same. turnToPlane then selects w/XY and moves sketchOn to it, and controller.ts:196 clears sketchNow and says 'Sketch N closed' because no figure of the open sketch was selected (the only case gaps-05 mended).
- **Question:** Owner question: while a sketch is open and nothing is selected, should the ring's Sketch item and its tools always go on in the open sketch wherever the right click landed (leaving only by Exit sketch, Esc, a step, or a deliberately selected other plane), instead of 'a sketch ends when its plane is left'? If yes: in 'sketch:open' return `s` when `s.sketchOn` and the selection is empty, and in beginTool arm the tool on `s.sketchOn.ref` for any open sketch, not only `sketchOn.edit`.
- **Touches:** dec_sketch_typed_sizes_hold item 5 (in_2586); dec_normal_cad_sketches stage 1 (in_2143); dec_sketch_minors_2026_12_12 ('the Sketch ring selecting the plane' left to the human)
- **Existing test:** app/test/sketchcut.test.ts
- **Replay:** `prototypes/walkthrough-2026-12-12/sw/` and `sw-verify/`

## sw-thin-figure-on-face-picks-face

**A sketch rectangle drawn on a face along its edge cannot be picked at normal zoom: clicks take the face, the Extrude tool and History selection do not help**

- **Is:** major, bug, mend; new (`camera-03 (by-design: repeated clicks do not cycle past the edge), solids-overlap-figure-unpickable (fixed, other case)`); second tester: confirmed
- **After the retry:** A thin rectangle sketched on a face along its edge cannot be picked at normal zoom: clicks take the face and then the body edge, nothing is selected after Exit sketch, and Extrude waiting for 'a closed figure' still takes the face; only zooming in six notches works.
- **Steps:** Fresh /. Build the 80x50x6 plate (build.mjs plate()). Click top face (650,540), right click > Sketch, right click (1100,650) > Sketch > Rectangle, click the plate corner at the origin, type 6 Tab 50 Enter, Esc, Exit sketch. In the 3D view click the 6 mm strip at (760,462). Then: (a) click again 3 more times, (b) press E and click the strip, (c) History > click 'Sketch 2' row, type 34 Enter. Scripts f12.mjs, f13.mjs, f15.mjs, f16.mjs, f14.mjs, f17.mjs.
- **Expected:** The most common SolidWorks move: sketch on a face, Extruded Boss. The new figure should be selected when I leave the sketch (as it is for a rectangle on the ground plane), or one click inside it should take it; with Extrude armed and asking for 'a closed figure' a click inside the figure must take the figure.
- **What happened:** After drawing on a face nothing is selected (on the ground plane the figure is). The click selects the whole top face b/body/f@0,0,1,6 (whole face lit teal, f12-strip.png): a typed 34 would thicken the whole plate. Second click goes to the body edge ('2 of 4 here') and stays there for every later click; typing 34 then made a 34 mm fillet that cut the plate to volume 17731 with bbox x from 14.7 (f13). E says 'Select a closed figure first', a click on the strip still selects the face and the prompt stays. History > Sketch 2 selects its four lines; typing 34 + Enter does nothing and says nothing. Only wheel-zooming in six notches until the strip is far wider than the edge tolerance makes the click take the figure (f17, f18).
- **Evidence:** f12.mjs: sel [b/body/f@0,0,1,6] then 'msg 2 of 4 here'; f13.mjs: vol 17731.12 bbox min x 14.71; f16.mjs: bar 'Select a closed figure first' with sel face; f14.mjs: sel 4 lines, steps unchanged; f17.mjs candidates: loop first only after zoom; f12-strip.png
- **Second tester:** Own script v3.mjs (own build of the 80x50x6 plate, 6x50 rectangle on its top face from the origin corner, Exit sketch). Nothing selected after Exit. Click on the strip at (760,462): selection b/body/f@0,0,1,6 (whole top face teal, v3-strip.png); click 2: body edge with '2 of 4 here'; click 3: same edge. candidatesAt there lists the face first and the loop last with the same rank and score. E: 'Select a closed figure first'; a click on the strip while it waits still takes the face and the prompt stays. A scan of the screen found the loop only as a lower candidate. I did not replay the History-row + 34 Enter variant or the 34 mm fillet accident (f13), and I did confirm the workaround (wheel in 6 notches, then the click takes the loop) in my own flange build.
- **Where (plausible, size S):** app/src/interaction/picking.ts:193-198 (candidatesAt, the `camera-04` strip rule); app/src/interaction/control/pointer.ts:680-682 (doClick while an operation waits)
- **Cause:** Inside a 6 mm strip every pointer position is within lineTol (8 px) of two lines and more than 2 px from both, so the camera-04 rule fires. It moves the first rank-2 candidate whose origin is 'body' to the front, which is the plate's top face, and the drawn loop flush with it stays behind the lines (the verifier saw face first, loop last). The next click cycles to the edge (camera-03). While Extrude waits, pointer.ts:682 takes the first candidate it can use, again the body face. 'Nothing selected after Exit sketch' was not found in code: exitSketch (controller.ts:382) keeps the selection, so it was probably lost earlier (Esc deselects first inside a sketch, modal.ts:554; the verifier's script also clicked blank).
- **Mend:** In the strip rule take the first surface in sorted order instead of the first body face (drop `origin === "body"`, or prefer a drawn face flush with it): ORIGIN_ORDER already puts a drawn figure before the face it lies on. Then a click in a thin figure takes the figure, and the waiting Extrude gets it too.
- **Touches:** dec_clean_engine_design section 4 (picking order); camera-04, camera-03
- **Existing test:** app/test/picking.test.ts
- **Replay:** `prototypes/walkthrough-2026-12-12/sw/` and `sw-verify/`

## f360-origin-first-corner-refused

**R in the 3D view, then a click on the origin: 'click on a surface to draw on' (the origin cannot be the first corner unless a sketch is already open)**

- **Is:** minor, bug, mend; recorded as fixed, still seen (`solids-origin-click-hides-axes (audit: fixed)`); second tester: confirmed-with-correction; issue `origin-dot-takes-the-click`
- **After the retry:** With the rectangle tool on in the 3D view a click on the origin answers 'Click on a surface to draw on' and no sketch starts, because the origin dot now lets the click through and nothing under it counts as a surface; a gap left by the earlier fix, not the old symptom.
- **Steps:** Open /. Move to (700,300), press R, move to (700,450) (the origin dot; under() says w/O corner), click. Script f04.mjs (also f03.mjs). Control: right click > Sketch > Rectangle first (view turns top-down), then the same click works and the corner is 0,0,0 (f06.mjs).
- **Expected:** Fusion: every sketch starts at the origin; the first click there is the first corner on the ground plane (the Z plane is the lit one).
- **What happened:** Bar: 'click on a surface to draw on'; tool has no plane and no point. Typing 70 Tab 45 Enter after it does nothing. Clicking 70 px lower works but puts the corner at 7.97,7.97 (f02.mjs).
- **Evidence:** f04.mjs output (tool plane null, msg 'click on a surface to draw on'); f04b.png
- **Second tester:** a2.mjs: empty page, R, pointer on (700,450) (under() = w/O corner), click: bar 'Click on a surface to draw on', tool.plane null, no point; 70 Tab 45 Enter after it does nothing. A click 12 px away starts the rectangle on w/XY at 0.76, 2.17. Correction on the class: the recorded bug (the click hid the axes) is fixed as written; the dot now 'lets the click through to the view' (dec_solids_minors), and this refusal is what that leaves behind, since nothing under the dot counts as a surface. So it is a remaining gap of that fix, not the old symptom coming back.
- **Where (sure, size S):** app/src/interaction/control/pointer.ts:545-548 (clickWithTool); app/src/interaction/picking.ts:186 (candidatesAt: `if (!out.length) out.push(...background)`); app/src/ui/worldorb.ts:27 + app/src/main.ts:1003 (passive)
- **Cause:** With a tool on, the dot is passive and the click reaches clickWithTool. At the origin candidatesAt returns the world corner w/O, and the infinite world planes are added only when nothing else is under the pointer, so `refs` holds no plane. drawingPlane(sc, refs) and drawingPlane(selection) are both null and line 548 answers 'click on a surface to draw on'.
- **Mend:** In clickWithTool line 545 add a last fallback: when everything under the click is a world part (the origin corner), use the world plane that is on, `worldRef(base.world)`. Do the same in the hover branch at pointer.ts:422 so the cursor shows there.
- **Touches:** dec_solids_minors_2026_12_12 (solids-origin-click-hides-axes); in_194
- **Existing test:** app/test/tools.test.ts
- **Replay:** `prototypes/walkthrough-2026-12-12/f360/` and `f360-verify/`

## change-sketch-click-snaps-to-point-nothing-shows

**A sketch click near a filleted corner lands 0.76 mm away from the click on a point nothing on screen marks**

- **Is:** minor, bug, mend; new; second tester: confirmed-with-correction
- **After the retry:** A sketch click near a filleted corner snaps 0.76 mm onto the unseen continuation of the fillet's circle; the arc turns amber and a small hint bubble shows, but no word says where the point went.
- **Steps:** Ctrl+O D.cad.json (corner (30,20) filleted R5, arc centre (25,15)). Right click the base top at world (24,16,10) > Sketch > Circle. Click exactly at world (22,12,10) (grid crossing), type 4, Enter.
- **Expected:** The centre goes where I clicked, or a snap is shown with a mark and a word (SolidWorks and Fusion show the inference icon) so I can refuse it.
- **What happened:** The centre is stored at (21.4645, 11.4645): the far side of the fillet's full circle (25-5·cos45). Nothing announced it. The hole and its repeat were cut there; I only saw it in the saved file. Same in every run.
- **Evidence:** c11.mjs, c13.mjs; E.cad.json: addPart d/e_045.c at [21.464466, 11.464466, 10]
- **Second tester:** v07.mjs on D.cad.json: hovering at world (22,12,10) the tool cursor is already (21.4645,11.4645) with hint 'onCircle'; the click stores the centre there (d/e_045.c at [21.464466,11.464466,10]). Correction: it is not unmarked. v07c.png shows the R5 fillet arc turning amber and a small round hint bubble (circle with a dot) next to the pointer. What is missing is any word, and the snapped point lies on the invisible continuation of the arc's full circle, inside the face, about 3 px from the pointer, so the mark does not explain where the point went or why.
- **Where (sure, size M):** app/src/interaction/hints.ts:32 (roundsOf: body rounds pushed with no `arc`), 53-54 (withinArc: `if (!r.arc) return true`), 113-141 (outlineSnap, on a circle); app/src/operation/anchors.ts:107 (anchorRounds)
- **Cause:** A circular edge of the body is offered to the snap as { ref, center, radius } with no arc span, and withinArc treats a round with no `arc` as a whole circle. A fillet's quarter arc therefore snaps a point within snapPx of any part of its full circle, here the far side inside the face. The mark is the lit arc and a small onCircle icon; no word is shown.
- **Mend:** Give body arcs their span: in anchorRounds / roundsOf fill `arc: { a, b, ccw }` from the edge's end corners when `p.a !== p.b` (the turn from the edge's `mid`), so withinArc refuses the unseen part. If snapping to the continuation is wanted, then instead add the hint's name to the bubble ('on circle') and draw the dashed full circle as the concentric guides are drawn.
- **Touches:** in_308 (body rounds as anchors); q_snap_suggestions; q_unified_snapping
- **Existing test:** app/test/snaplines.test.ts
- **Replay:** `prototypes/walkthrough-2026-12-12/change/` and `change-verify/`

## change-small-hole-disc-cannot-be-picked-typed-depth-lost

**An 8 mm hole circle at the default 3D zoom cannot be picked as a region; the typed depth then opens something else**

- **Is:** minor, bug, mend; known, still open (`gaps-07`); second tester: confirmed-with-correction; issue `small-circle-disc-unpickable`
- **After the retry:** Re-picking an 8 mm circle at the default zoom takes its line or centre, and the typed depth then opens a dimension box or does nothing silently; right after Exit sketch the disc is already selected, so the trap is only after clicking away.
- **Steps:** Build base + boss, sketch a Ø8 circle on the boss top at (3,2), Exit sketch (view turns to the 3D home angle). Click inside the circle at world (5,4,25) (screen about (690,187)), type -25, Enter. Then try the exact centre (3,2,25), type -25, Enter.
- **Expected:** A click inside a closed figure takes the figure (profile pick), then -25 cuts.
- **What happened:** Inside click takes the circle line (5 px away outranks the disc): typing -25 opens a dimension box showing '25' (minus dropped), Enter says 'Nothing is made: that number makes nothing here'. The centre click takes the point: typed numbers do nothing and say nothing. Only a click 10 to 40 px sideways of the centre in the flattened ellipse takes the disc. I lost three attempts on the first hole.
- **Evidence:** c09.mjs (both variants), c08.mjs first run
- **Second tester:** v13.mjs from an empty page. Click at world (5,4,25) (screen 690,187): candidates are the circle line (rank 1, 5.2 px) before the disc, selection d/e_021.k; typed -25 shows a box with '25' at the bottom bar, Enter: 'Nothing is made: that number makes nothing here'. Click on the centre takes the point d/e_021.c; typed -25 + Enter does nothing and says nothing (bar shows only 'Sketch 3, on a plane | Edit sketch'). Points 1.5 to 2 mm off centre along x or y do take the disc. Correction that softens it: right after Exit sketch the disc is already selected (sel d/disk@e_021.k), so typing the depth immediately works; the trap is only when the user clicks away and re-picks.
- **Where (plausible, size S):** app/src/interaction/control/modal.ts:374-387 (doTyped) and 319-323 (commitOp: 'nothing is made: that number makes nothing here'); app/src/interaction/operations.ts typeOp (the minus dropped for a dimension); picking order in app/src/interaction/picking.ts:190
- **Cause:** With the circle's line selected doTyped starts a dimension (diameter) and typeOp takes '-25' as 25; the commit then makes nothing (commitOp's general words; I did not trace why a diameter of 25 is refused, possibly the diameter already held by the typed size) . With the centre selected nothing starts and nothing is said. The rim (rank 1, 5 px) outranking the disc is the recorded order.
- **Mend:** The doTyped message of onshape-circle-centre-outranks-disc-silent covers the centre. For the line: when the first key typed is '-' and the selection is a closed circle's line, say 'a diameter is above 0: to cut, click inside the circle and type the depth' instead of opening the diameter box (a minus has no meaning for a dimension).
- **Touches:** dec_typing_standard (in_235); dec_untouched_items_2026_12_12 (gaps-07)
- **Same cause as:** `onshape-circle-centre-outranks-disc-silent`
- **Existing test:** app/test/refusal.test.ts
- **Replay:** `prototypes/walkthrough-2026-12-12/change/` and `change-verify/`

## laptop-extrude-takes-last-figure-not-sketch

**After Exit sketch, the typed number extrudes only the last figure drawn, though the bar says 'Sketch 1 ... type a number to make a solid'**

- **Is:** minor, ux, mend; new; second tester: confirmed-with-correction; issue `exit-sketch-number-takes-last-figure`
- **After the retry:** After Exit sketch the bar names the whole sketch ('Sketch 1 ... type a number to make a solid') while the number goes to the one figure left selected (visibly lit, a recorded selection rule), so the wording or the chosen figure is what to mend.
- **Steps:** 1400x900, / (empty). Right click (850,600) > Sketch > Rectangle. Click (500,600), move to (700,500), type 60 Tab 40 Enter. Press C, click (700,450), move to (730,450), type 10 Enter. Esc. Click 'Exit sketch' on the bottom bar. Type 10, Enter.
- **Expected:** Fusion and Onshape: after finishing a sketch nothing is extruded until I pick the profile; a plate with a hole is one click in the outer region. If the bar names 'Sketch 1', the number should make the plate with its hole, or ask which figure.
- **What happened:** The bar reads 'Sketch 1, on the XY plane. Pull its arrow or type a number to make a solid', but the selection is still the disk (d/disk@e_015.k). 10 + Enter makes a Ø10 x 10 cylinder (volume 785.4, bbox 25..35 x 15..25 x 0..10). The sketch is then hidden ('Sketch hidden after extrude / Show'), so the plate profile is gone from view and must be shown again from History. The right way (click the outer region first, then 10 Enter) gives the plate with the hole, volume 23214.6.
- **Evidence:** prototypes/walkthrough-2026-12-12/laptop/f3.mjs (f3c.png, f3e.png); correct route in f7.mjs. Seen again in the first cond.mjs runs at 1024x600 and 390x844.
- **Second tester:** Replayed at 1400x900 from an empty page (laptop-verify/v1.mjs, v1b.png). After Exit sketch the selection is still d/disk@e_015.k, the bar reads 'Sketch 1, on the XY plane. Pull its arrow or type a number to make a solid', and 10 + Enter gives a 10 mm cylinder (volume 785.4, 3 faces), then 'Sketch hidden after extrude / Show'. Corrections: (1) the disc is visibly the selected thing (teal fill, the pull arrow stands on it), so the cue exists; the defect is the bar naming the whole sketch while the number goes to one figure. (2) That a tool leaves the new closed figure selected is recorded design (dec_interaction_spec line 41, in_069/in_079/in_080); the bar sentence was added by dec_normal_cad_sketches (in_2632). So the fix is the wording, or which figure is chosen, not the selection rule. My cylinder landed at the origin (bbox -5..5), not 25..35: the click at (700,450) is the origin at this window size.
- **Where (sure, size S):** app/src/interaction/frame.ts:525-526 (continueNote); app/src/interaction/controller.ts:382 (exitSketch keeps the selection)
- **Cause:** continueNote builds the sentence from the sketch of what is selected ('Sketch 1, on the XY plane') and adds the 'type a number to make a solid' clause whenever any selected part is a drawn face. The number goes through autoOp to the one selected disc, which is the figure the tool left selected (in_080).
- **Mend:** Change the words at frame.ts:525, not the selection rule: when the sketch has other closed figures, say which is selected ('the circle of Sketch 1 is selected (1 of 2 figures): type a number to make a solid of it, or click the area you want').
- **Touches:** dec_interaction_spec (in_080); dec_normal_cad_sketches (in_2632)
- **Same cause as:** `print-exit-sketch-selects-last-figure`
- **Existing test:** app/test/sketchmode.test.ts
- **Replay:** `prototypes/walkthrough-2026-12-12/laptop/` and `laptop-verify/`

## onshape-circle-centre-outranks-disc-silent

**Clicking the six bolt circles near their middles selects six centre points; the typed depth then does nothing and says nothing**

- **Is:** minor, ux, mend; known, still open (`gaps-07`); second tester: confirmed; issue `small-circle-disc-unpickable`
- **After the retry:** Clicks near the middles of small circles select their centre points (the recorded picking order), and the depth typed next does nothing and says nothing; the silent refusal is the open part.
- **Steps:** Six 9 mm circles on the bolt circle in Sketch 2 (see onshape-sketch-round-repeat-centre-hidden, way c). Click the first circle at its centre (1104,450), Shift+click the other five at their centres ((902,100),(498,100),(296,450),(498,800),(902,800)). Type -10, Enter.
- **Expected:** A click inside a small circle takes its region; or the bar says points cannot be extruded.
- **What happened:** Selection is six centre corners; -10 + Enter changes nothing (volume 74612.83, history unchanged) with no message. Clicking 28 px off-centre in each circle selects the six discs and the cut works (volume 70795.79).
- **Evidence:** f34.mjs first run (centres) and second run (offset clicks).
- **Second tester:** Own replay (v6.mjs): six circles made with the round repeat; candidates at a circle's middle are corner d/e_020.c (rank 0) ahead of the disc (rank 2). Click + five Shift+clicks at the centres selects six centre corners; typing -10 opens no number box and Enter changes nothing (volume 74612.83, history 25/25), no message. Audit lists gaps-07 as untouched (picking.ts RANK), so still-open is right; the silent refusal of the typed number is the new part.
- **Where (sure, size S):** app/src/interaction/control/modal.ts:374-387 (doTyped)
- **Cause:** For a digit typed with a selection, doTyped tries startOp(..., 'dimension') when everything selected is a drawn corner, line or circle, then autoOp (operations.ts:728). With centre points only, the dimension is not ok (one point, or six) and autoOp has no kind for corners, so the `if` block ends with nothing returned: no box, no message. The dimension's own `why` is thrown away.
- **Mend:** At the end of that block, when the selection is not empty and neither `dim` nor `a` started, return a message: `dim.why` if there is one, else words such as 'a number does nothing for what is selected: click inside the figure (away from its centre point) to pull it'. One place mends every silent typed-number finding in this list.
- **Touches:** dec_typing_standard (in_235); solids-invalid-numbers-ignored-silently (same intent, modal.ts:320)
- **Existing test:** app/test/refusal.test.ts
- **Replay:** `prototypes/walkthrough-2026-12-12/onshape/` and `onshape-verify/`

## precise-sketch-drawn-through-solid

**After Exit sketch the sketch is drawn through the solid, but clicks take the face in front; a number typed with a mixed selection does nothing**

- **Is:** minor, ux, mend; new; second tester: confirmed-with-correction
- **After the retry:** Drawing and picking disagree about what is in front of a closed sketch (a click on a face can select the hidden part of a circle behind it), and a number typed with a disc and a body face selected does nothing without a message; the 'drawn through the solid' picture came from an open extrude preview.
- **Steps:** Pocket-floor sketch with the circle and the diagonal, Exit sketch (tilted view). The circle is visible whole at about (655,565). Click its left half (630,560), Shift+click where its right half is drawn (700,565), type -7, Enter.
- **Expected:** Either the hidden part of the sketch is not drawn (or drawn dashed), or what is drawn can be picked.
- **What happened:** The right half of the circle and most of the diagonal are drawn on top of the pocket wall and top face as if nothing were in front, but candidatesAt at (690,570) and (700,565) gives only the top face b/body/f@0,0,1,15. The selection becomes [half disc, top face]; the bar loses its 'Pull its arrow or type a number' line and -7 Enter does nothing with no message. With [half disc, the diagonal line] selected the bar still says 'type a number to make a solid' and Enter again does nothing.
- **Evidence:** prototypes/walkthrough-2026-12-12/precise/f18c.png (sketch over the solid), f19.mjs (three variants; candidates printed)
- **Second tester:** v12.mjs (d=12 circle on the pocket floor, Exit sketch, tilted view; v12b.png, v12d.png): in my page the circle is NOT drawn through the solid; it is clipped correctly by the pocket wall and top face, also when selected. The reporter's f18c.png is taken during an open extrude preview, where the sketch is drawn on top. What I saw is the reverse mismatch: at (740,545), on the top face where the hidden part of the rim would be, candidatesAt ranks d/e_035.k first, hover shows it and a click selects the invisible circle instead of the visible face. The silent no-op half is confirmed: disc + a body face selected, the bar loses 'Pull its arrow or type a number', typing -7 shows no box and Enter does nothing with no message. So: drawing and picking disagree about what is in front, direction depends on state; plus a silent ignored number.
- **Where (plausible, size S):** app/src/interaction/picking.ts:145-146 (candidatesAt: `o.shape === "circle" ? o.center`) with `visible` at 127-139; app/src/interaction/control/modal.ts:374-387 (doTyped) and app/src/interaction/operations.ts:733-739 (autoOp)
- **Cause:** Whether a drawn circle is hidden is asked at its centre only, not at the point of the rim under the pointer, so with the centre in view the hidden part of the rim behind a wall or the top face is still a rank-1 candidate and beats the visible face. The view clips it correctly, hence the mismatch. The number: with a disc and a body face selected autoOp has no kind (neither all drawn faces nor all body faces), so doTyped falls through silently.
- **Mend:** For a circle, ask `visible` at the rim point nearest the pointer (the ray's meeting with the circle's plane, pushed out to the radius) instead of the centre. The silent number is mended by the doTyped message of onshape-circle-centre-outranks-disc-silent. The picture drawn over the solid during an open extrude preview is a separate, smaller matter not looked into.
- **Touches:** in_2149 (the comment at picking.ts:135 on the centre and the rim having different rays); dec_typing_standard
- **Same cause as:** `onshape-circle-centre-outranks-disc-silent`
- **Existing test:** app/test/sketchthrough.test.ts
- **Replay:** `prototypes/walkthrough-2026-12-12/precise/` and `precise-verify/`

## print-small-circle-click-picks-centre

**Clicking a small sketch circle picks its centre point; a typed height then does nothing, silently**

- **Is:** minor, bug, mend; known, still open (`gaps-07 (untouched)`); second tester: confirmed; issue `small-circle-disc-unpickable`
- **After the retry:** A click on a small sketch circle picks its centre point (recorded picking order, no change), and a height typed next does nothing and says nothing; only the silent number is open.
- **Steps:** Plate sketch with the 4 mm circle, 3D view, sketch shown. Click the circle at 848,432. Type 3, Enter.
- **Expected:** The circle's area is picked and extruded, or a message says a point cannot be pulled.
- **What happened:** Selection is d/e_015.c (the centre point). 3 + Enter does nothing and says nothing. A following Ctrl+Z then removes the previous real change instead.
- **Evidence:** script output: selection ["d/e_015.c"], history unchanged; under(843,427) lists corner rank 0 ahead of the disk
- **Second tester:** Replayed (b13.js) on the 4 mm circle in the default 3D view: a click at 848,432 or 834,430 selects d/e_015.c (the centre point; candidatesAt lists corner rank 0 ahead of the disc rank 2); a click at 857,426 selects the circle's line; the disc itself is pickable only in a band a few pixels wide. With the centre selected, 3 + Enter does nothing: no field, no message, the bar still says 'Sketch 1, on the XY plane'. Ctrl+Z after that removes the circle (5 -> 4 commands). The picking order is a recorded 'no change' (the human was asked; zoom in to reach the disc), so only the silent typed number is open: a number typed on a point should say why nothing happened.
- **Where (sure, size S):** app/src/interaction/control/modal.ts:374-387 (doTyped); the picking order is app/src/interaction/picking.ts:36, 190
- **Cause:** The centre point (rank 0, with the corner bonus) sorts before the disc (rank 2), by the recorded order. With one corner selected the dimension start is not ok and autoOp returns null, so doTyped returns nothing: no field, no message. The Ctrl+Z after it undoes the last real command because nothing was made.
- **Mend:** The doTyped message of onshape-circle-centre-outranks-disc-silent; for a centre point of a circle the words can name the way out ('a point has no number: click inside the circle to pull it').
- **Touches:** dec_typing_standard; dec_untouched_items_2026_12_12 (gaps-07, picking order unchanged)
- **Same cause as:** `onshape-circle-centre-outranks-disc-silent`
- **Existing test:** app/test/refusal.test.ts
- **Replay:** `prototypes/walkthrough-2026-12-12/print/` and `print-verify/`

## sw-esc-leaves-the-sketch

**Esc with nothing selected leaves the sketch**

- **Is:** minor, migration-friction, owner decides first; new (`constraints-13 (fixed: Esc now deselects first)`); second tester: by-design
- **After the retry:** Esc with no tool on and nothing selected leaves the sketch with no message; this is the recorded rule (in_1376), and a SolidWorks user who presses Esc by reflex leaves sketches by accident.
- **Steps:** Fresh /, draw the 80x50 rectangle, press Esc three times and read the bar each time (f6.mjs). Also in the hole sketch: after a refused drag press Esc once (f23.mjs).
- **Expected:** In SolidWorks Esc drops the tool or the selection and never exits the sketch; I hit Esc constantly.
- **What happened:** Esc 1 puts the tool away, Esc 2 keeps 'Sketch 1 | Exit sketch', Esc 3 removes the sketch bar: the sketch is closed with no message. With nothing selected a single Esc closes it (f23: the next 'Exit sketch' click found no button). Combined with sw-origin-corner-click-toggles-axes my next click then hid the axes.
- **Evidence:** f6.mjs bar lines esc1/esc2/esc3; f23.mjs error 'no visible element titled Exit sketch' right after one Esc
- **Second tester:** Replayed in v2.mjs: with the tool off and nothing selected one Esc removed 'Sketch 1 | Exit sketch' from the bar with no message; with a figure selected the first Esc only deselects (constraints-13 fix holds). It also bit me while scripting (an Esc after the Export panel closed my open sketch). This is a recorded choice, but a SolidWorks user presses Esc reflexively and will leave sketches by accident without being told: by design but hurts.
- **Where (sure, size S):** app/src/interaction/control/modal.ts:554-555 (doEscape)
- **Cause:** Line 554 lets a selection go first; line 555 `if (s.sketchOn) return { ...s, sketchOn: null }` leaves sketch mode on the next Esc with no message. This is the recorded rule.
- **Question:** Owner question: should Esc with nothing else open still leave the sketch (in_1376)? Options: (a) keep it and say so ('Sketch 1 closed (Esc). Edit sketch opens it again'), a one-line message at line 555; (b) Esc never leaves a sketch, only Exit sketch, the pencil or a step does (delete line 555, bring the Escape test in sketchmode.test.ts up to date).
- **Touches:** dec_sketch_keys_and_fields (in_1376); dec_normal_cad_sketches ('Out: ... Escape with nothing else open')
- **Existing test:** app/test/sketchmode.test.ts
- **Replay:** `prototypes/walkthrough-2026-12-12/sw/` and `sw-verify/`

## sw-small-circle-centre-swallows-typed-depth

**Clicking inside a 6.5 or 10 mm circle takes its centre point; the typed depth then does nothing or becomes a centre-to-centre dimension**

- **Is:** minor, ux, owner decides first; a recorded choice that still trips (`gaps-07 (dec_untouched_items_2026_12_12: no change, 'zooming in already reaches the disc')`); second tester: by-design; issue `small-circle-disc-unpickable`
- **After the retry:** At the default distance no pixel inside a 6.5 mm circle takes its disc, a click takes the centre point or the rim, and a typed depth then does nothing and says nothing; the picking order was left unchanged by the human (gaps-07).
- **Steps:** Finished hole sketch, Exit sketch, default 3D view (dist 371.7). Click inside circle 1 at (520,547) or (528,547), Ctrl+click inside circle 2 (597,594) or (605,594), type -6, Enter (f26.mjs). Flange circle of 10 mm: click (749,413), type -6, Enter (first f30.mjs run).
- **Expected:** A click inside a closed circle selects the region to cut, as it does for a rectangle.
- **What happened:** Both clicks select the centre points d/e_033.c, d/e_037.c even 8 px off centre (the disc is about 24 x 12 px). Typing -6 starts a 'dimension' between the two centres and answers 'Nothing is made: that number makes nothing here'; a positive number would have set the distance between my holes. With one centre selected (flange hole) -6 Enter does nothing and says nothing. I had to wheel in 5 notches and click near the rim (f27.mjs), and then it cut correctly (33801.80).
- **Evidence:** f26.mjs: sel centres, op kind dimension typed -6, msg 'nothing is made...'; f30 first run: sel [d/e_044.c], steps unchanged, no msg
- **Second tester:** Replayed in v13.mjs (my own file, 6.5 mm circle, 3D view at dist 371.7, disc about 36x36 px on screen): scanning every 4 px, the top candidate inside the circle is the rim (62 points) or the centre (18 points) and never the disc; a click 6 px off centre selected d/e_033.c; '-6' Enter then did nothing and said nothing (steps unchanged, no message). So at the default distance there is no pixel that takes the region. Recorded as no change, but the silent no-op on a typed depth is the part that hurts; I did not replay the two-centres 'dimension' variant.
- **Where (sure, size M):** app/src/interaction/picking.ts:36 (RANK) and 190-191 (cornerBonusPx, lines before surfaces); app/src/interaction/control/modal.ts:374-387 (doTyped)
- **Cause:** A corner or a line within pointTol 10 px / lineTol 8 px always sorts before any surface, so inside a circle about 36 px across every pixel is within reach of the rim or the centre and the disc is never first. The typed number then falls through doTyped (see onshape-circle-centre-outranks-disc-silent).
- **Question:** Owner question: gaps-07 was answered 'no change, zoom in'. Does that stand now that at the default distance no pixel of a 6.5 mm hole takes its disc? Options: (a) keep the order and only mend the silent number; (b) a click inside a closed figure more than about 3 px from its rim or centre takes the disc (shrink the tolerances to a fraction of the figure's size on screen); (c) a number typed with only a circle's centre point selected goes to that circle's disc.
- **Touches:** dec_untouched_items_2026_12_12 (gaps-07); dec_clean_engine_design section 4; dec_typing_standard
- **Same cause as:** `onshape-circle-centre-outranks-disc-silent`
- **Existing test:** app/test/picking.test.ts
- **Replay:** `prototypes/walkthrough-2026-12-12/sw/` and `sw-verify/`

