# extrude-pushpull-holes-revolve (15: 1 blocker, 10 major, 4 minor)

Part of `docs/reviews/migrant_walkthrough_2026-12-12.md` (`in_2689`): read its "Limits" and "How to use" first.


## print-pushpull-hits-other-body

**Typed push/pull on a filleted plate's top face changes the hole in a different body (or wipes the whole model), plate unchanged, no message**

- **Is:** blocker, bug, mend; new; second tester: confirmed
- **After the retry:** A size typed on the top face of a filleted plate changes the depth of a hole in a different body, leaves the plate unchanged and says nothing; History shows the push/pull as if it worked (the 'both bodies vanish' variant was not replayed).
- **Steps:** 1400x900, http://localhost:5173/ (Cancel the Restore prompt if shown). Replay: FILLET=1 node r.mjs repro.js (needs the CDP helper srv.mjs running). By hand: right-click 300,650 > Sketch > Rectangle, click 500,500, move to 600,450, type 60 Tab 20 Enter, right-click empty; ring > Sketch > Circle, click 560,380, move, type 4 Enter, right-click empty; Exit sketch; Esc; click 450,650 (the plate region), type 3 Enter. Click the vertical edge at 366,770, type 5 Enter (fillet). '...' > Import > cube20_ascii.stl (20 mm cube, defaults) > Import. Click cube top 760,340; ring > Sketch > Circle, click 819,331, move, type 8 Enter, right-click empty, Exit sketch, type -10 Enter (hole in cube). Click plate top 500,650 (selection b/body/f@0,0,1,3), type 5 Enter. Click it again, type 2 Enter.
- **Expected:** Tinkercad / Shapr3D: the plate goes from 3 to 5 mm thick (volume up about 2,360 mm3), then to 2 mm. At worst a refusal with a reason.
- **What happened:** The plate stays 3 mm thick. Volume goes 11043.55 -> 11144.08 (+100.53 = pi*4^2*2, the cube's 8 mm hole got 2 mm shallower), then 11093.82 (hole floor moved 1 mm the other way). History shows 'Push / pull 2 mm' and 'Push / pull 1 mm' as if they worked; kernel errors empty; no message. In the first project (same route but three filleted corners and the cube moved and undone) typing 2 on the plate top made BOTH bodies disappear (kernel volume/bbox null, History rows lost their 'Body 1 ·' labels, still no message); after Ctrl+Z, typing 5 added 'Push / pull 2 mm' with no change at all. The vanish was seen once; the wrong-body result was reproduced from scratch. Without the fillet the same route works; before the cut on the cube it works (it edits the extrude via setStepParams).
- **Evidence:** repro.js (FILLET=1 output: steps s_024/s_025 pushPull parts b/body/f@0,0,1,3 fname x_s_017:end extend 1); repro_5.png (plate still 3 mm); p20b.png (empty scene after typed 2), p20c.png / p20g.png (History says Push / pull, body unchanged)
- **Second tester:** Replayed from a fresh browser with my own script (prototypes/walkthrough-2026-12-12/print-verify/a1.mjs), same route. Numbers match exactly: after the cube cut the volume is 11043.55; click plate top (selection b/body/f@0,0,1,3), type 5 Enter -> 11144.08 (+100.53), bbox unchanged, plate still 3 mm thick in a1_after5.png; type 2 -> 11093.82. Steps s_024/s_025 are pushPull with fname x_s_017:end, depth 2 then -1; kernel errors empty, no message. The 'both bodies vanish' variant was not tried and not seen by me. Cause not verified: the step carries both a face name and a normal/distance/point (app/src/interaction/operations.ts:881 stableName, app/src/compiler/graph.ts:468); I did not check which step s_017 is, so the tester's 'ids shift by one' guess is unproven. Nothing in docs/decisions makes this intended.
- **Where (plausible, size M):** app/src/compiler/kernel/occt/interpreter.mjs:3207-3232 (LOCAL and run: the body is chosen by lumpAt(from.shape, op.ref.point)); app/src/compiler/kernel/occt/bodies.mjs:40-44 (boxHolding: the box that holds the point, nearest box middle) and :111-116 (lumpAt); interpreter.mjs:321-329 (namedRef reads the names of the whole target through ctx.peek) and :348-380 (findFace, third fallback 'nearest face facing the same way'); second defect interpreter.mjs:3230 and :1341-1368 (faceExtend region against convex round walls)
- **Cause:** With several bodies a face step is run on one body alone, chosen as the body whose bounding box holds the step's stored point, nearest box middle winning. In the saved file (walk/print/out/nametag.cad.json) the 20 mm cube stands at 0..20 over the plate and the point (1.63, 7.48, 3) is inside both boxes and nearer the cube's middle (11.2 against 11.8), so faceExtend gets the cube alone; namedRef still resolves 'x_s_017:end' from the whole model's names (d = 3, the plate top's middle), findFace finds no such face on the cube and falls back to the nearest +Z face under that point, the hole floor at z = 10, with no error. The fillet matters only because it shifts the face's mesh middle into the cube's box (the arithmetic fits +100.53 and -50.27 exactly; not run). The 'both bodies vanish' variant fits two other lines: faceExtend intersects the slab with every convex round wall's cylinder (three fillets: empty region, so a pull does nothing and a push returns kind empty), and run() returns that empty value without the other bodies.
- **Mend:** In run(): pick the body by the face, not by the box: resolve the name first (namedRef on the full target) and take the lump that has a flat face on that plane holding the point (findFace's first loop per lump), falling back to boxHolding only when none has; and make findFace refuse the 'nearest face' fallback when the ref came from a name that exists (throw 'face not found'). Separately: when a LOCAL op on one lump returns empty, give back the rest (`makeCompound(here.rest)`), and in faceExtend do not intersect the region with a convex round wall whose axis runs along the push (bound it by the corner instead). The kernel is shared by everything: say so in the handoff.
- **Touches:** dec_independent_bodies (in_270: a face pull changes its own body alone); dec_stable_reference_mechanism ('a name the body no longer has is an error, not another face'); dec_one_pull_push
- **Existing test:** app/test/bodies.test.ts (in_270, a face pulled on one of several bodies); app/test/perbody.test.ts; app/test/facenames.test.ts
- **Replay:** `prototypes/walkthrough-2026-12-12/print/` and `print-verify/`

## change-typed-number-on-a-face-is-not-the-feature-size

**With a pocket floor selected, typing the wanted pocket depth is refused as 'a distance of 0'; the number means the thickness left under the floor**

- **Is:** major, ux, owner decides first; recorded as fixed, still seen (`solids-number-meaning-not-shown (audit: fixed by 'a word beside the typed number', compiled only)`); second tester: confirmed-with-correction; issue `typed-push-is-total-size`
- **After the retry:** With a pocket floor selected a typed 6 is refused as 'a distance of 0' because the number is the thickness left under the floor; the recorded word 'Size' is shown but does not say what is measured, and no current value shows before typing.
- **Steps:** Ctrl+O G.cad.json (pocket 4 mm deep in a 10 mm base, floor at z=6). Click the pocket floor at world (20,-12,6). Type 6, Enter.
- **Expected:** Either the pocket becomes 6 deep, or the current value and what it measures are shown before I type (SolidWorks shows the feature's own dimension).
- **What happened:** 'Nothing is made: a distance of 0 makes nothing: type a number above or below 0'. The typed number is the height of the floor above the bottom (6 is what it already is); to get a 6 mm pocket I must type 4. The only hint is the word 'Size' beside the box; no current value is drawn on the selected face.
- **Evidence:** c43.mjs ('pocket 6?' line), c43e.png
- **Second tester:** v09.mjs: pocket floor selected, typed 6: a box 'Size 6' with a lock beside the face; Enter: 'Nothing is made: a distance of 0 makes nothing: type a number above or below 0'. Correction on the record label: the recorded fix (in_2682, a word beside the typed number) is present and visible in the page ('Size'), so it is not regressed; it is that the word does not say what is measured and no current value is shown before typing, so the fix does not solve the problem it was for.
- **Where (sure, size M):** app/src/interaction/operations.ts:830-858 (measuredAt: dim.base is what lies behind the clicked spot, straight back to where the body ends, in_2042..in_2045); :793-794 (valueOf); app/src/interaction/control/modal.ts:320-323 (commitOp: 'nothing is made: a distance of 0 makes nothing'); app/src/interaction/entry.ts:60 ('Size')
- **Cause:** For a pocket floor the measured base is the material under the floor (6 mm), not the pocket's depth (4 mm). Typing 6 gives typed minus base = 0, runOp makes no step, and commitOp answers with the zero-distance message, which speaks of a distance although the user typed a size.
- **Question:** Owner question: dec_solids_minors_2026_12_12 left solids-number-meaning-not-shown as 'needs a look at the chip' and in_2682 added only the word. For a floor of a pocket or the top of a boss should the number be the feature's own depth / height (the step that made the face, as the History pencil shows) rather than the thickness behind it, and should the current value be drawn on the selected face? Small mends that need no decision: when typed equals the current size say 'it is already 6 mm thick here' instead of 'a distance of 0' (modal.ts:322, a few lines).
- **Touches:** dec_solids_minors_2026_12_12 (solids-number-meaning-not-shown, not changed); dec_untouched_items_2026_12_12 (gaps-08); in_2042..in_2045
- **Same cause as:** `precise-typed-push-is-total-size`
- **Existing test:** app/test/typedconflict.test.ts
- **Replay:** `prototypes/walkthrough-2026-12-12/change/` and `change-verify/`

## change-no-through-all-hole-goes-blind-when-boss-grows

**No through-all end condition: the 'through' hole becomes a blind hole when the boss is made taller**

- **Is:** major, migration-friction, missing feature; new; second tester: confirmed-with-correction; issue `no-through-all`
- **After the retry:** A sketch-driven cut has no through-all end, so a through hole becomes blind when the boss is made taller and nothing says so; the Fastener hole panel does have a through depth.
- **Steps:** Ctrl+O G.cad.json (hole cut by typing -25 through a 25 mm stack). History, pencil on 'Extrude 15 mm', type 40, Enter.
- **Expected:** Extrude Cut with Through All / To Next (SolidWorks, Fusion 'All', Onshape 'Through all') so the hole stays through after any height change.
- **What happened:** Only a typed depth exists (plus a 'cut through both ways' toggle on a selected figure). After the edit the hole is 25 deep in a 50 mm stack: volume 34391.76 equals the blind-hole value. Nothing says the hole no longer goes through.
- **Evidence:** c26.mjs ('boss=40'), hand check of the volume in the run notes
- **Second tester:** v10.mjs: pencil on 'Extrude 15 mm', 40, Enter: bbox z to 50, no message, the hole is no longer through (v10e.png). My volume is 34140.43, not 34391.76: 26286.45 + pi*100*25 = 34140.43, i.e. the hole still removes exactly 25 mm, now all inside the boss (the report's figure is 251.33 higher, probably from the other file). Correction to 'no through-all': the Fastener hole panel has it (app/src/ui/holepanel.ts: depth 'empty goes right through'); an extrude cut has only a typed depth and the 'cut through both ways' toggle (bar.ts:38). So the gap is on sketch-driven cuts, and the silence when a through cut stops being through.
- **Where (sure, size L):** app/src/compiler/graph.ts:274-298 (case "extrude": the cut's length is the stored depth, or the depth both ways); app/src/interaction/bar.ts:38 (cut:both, the only end option); app/src/ui/holepanel.ts:23,29 (the fastener hole's 'empty goes right through')
- **Cause:** The hole is an extrude step with depth -25 and mode cut; when the boss's extrude is edited to 40 the cut is replayed with the same 25 mm tool, which now ends inside the taller stack, and no note is made because the step succeeded.
- **Pieces:** Feature, the same as sw-no-through-all: a through flag on a cut step (bar icon or empty depth), the graph and the kernel making the tool as long as the body along its direction, the ghost and the History label reading it; and, cheaper, a note when a cut that reached the far side before a replay no longer does.
- **Touches:** dec_cut_tools; no decision on a through end
- **Same cause as:** `sw-no-through-all`
- **Existing test:** app/test/cutboth.test.ts
- **Replay:** `prototypes/walkthrough-2026-12-12/change/` and `change-verify/`

## f360-no-new-body-in-extrude

**The lid cannot be made in place as its own body: an extrude that touches the box always joins it**

- **Is:** major, migration-friction, owner decides first; a recorded choice that still trips (`dec_independent_bodies; solids-missing-pro-features (join/cut option)`); second tester: by-design; issue `extrude-always-joins`
- **After the retry:** Extrude has no join / new-body choice, so a lid sketched on the box joins it where it touches; this is the recorded rule (dec_independent_bodies), the fused lid itself was not reproduced, and picking the right sketch regions over a body face is extra friction.
- **Steps:** Load s9.cad.json, Z (twice if the first lands underneath). Click the rim face, press R, click the outer corner, type 70 Tab 45 Enter, Esc, click inside the rectangle (850,250), E, 2, Enter. History > Bodies. Script f43.mjs. Workaround that worked: f45.mjs (rectangle on the ground at y = -60, E 2 gives Body 2) then f47.mjs/f48.mjs (double click it, M, click the Y arrow, 60 Enter, M again or click the Z arrow, 25 Enter).
- **Expected:** Fusion: Extrude dialog, Operation = New Body; sketch on the rim with Project (P) of the outline.
- **What happened:** Bodies list still shows only 'Body 1'; volume 16527 -> 22620: the lid is fused on and the enclosure is closed. Also on the way: the first corner cannot be put on 0,0 because the pointer snaps to the 3 mm round (cursor 0.88,0.88, hint 'onCircle'), there is no Project/outline tool, and the finished rectangle is not selected after Enter (E answers 'Select a closed figure first') because the body's edges cut it into regions.
- **Evidence:** f43.mjs output (bodies 'Body 1' only, volume 22620.37); f43c.png
- **Second tester:** The decision states it outright: 'an extrusion that touches a body joins it (as now)', new bodies only where the extrusion does not touch. With E active I found no join / new-body choice among the titled controls. I did not reproduce the fused lid itself: in my own run (a19.mjs, s3, rectangle on the rim from above) the region that got selected was only the opening (2..68 x 3..42); E 2 gave 'Body 2 · Extrude 2 mm' and Bodies listed Body 1 and Body 2 (it touches the box only along edges). When I tried to add the rim strip (a20.mjs) the click picked the body face, not a sketch region, and E answered 'Select a closed figure first' plus 'Click it now (Esc to leave)'. So: by design, an incoming CAD user will trip on it, and selecting the right regions over a body face is its own friction.
- **Where (sure, size M):** app/src/compiler/graph.ts:296 (case "extrude": mode is the step's add/cut/new, else "cutOrAdd"); app/src/compiler/kernel/occt/interpreter.mjs:1172-1178 (extrude: cutOrAdd / new / cut / fuseInto); app/src/interaction/bar.ts:30-42 (barOf: only the cut-both icon, no mode choice)
- **Cause:** A first extrude of a figure is sent to the kernel as mode cutOrAdd: the kernel cuts if volume falls, else joins what it touches or makes a piece of its own, and the step then keeps that mode. Nothing in the bar or the operation lets the user set mode "new", although the step parameter and the kernel branch for "new" exist (gears and models use it).
- **Question:** Owner question: dec_independent_bodies rule 2 says 'an extrusion that touches a body joins it' and dec_extrude_cut_or_add_rule says 'nothing overrides it'. Do you want a 'New body' choice on an open extrude (a toggle in the bar that writes mode: "new" on the step), or at least a notice when an extrude was joined to a body? If yes, the plumbing is small: a bar icon like cut:both, and params.mode = "new" in opCommand (operations.ts:1129).
- **Touches:** dec_independent_bodies; dec_extrude_cut_or_add_rule
- **Same cause as:** `onshape-extrude-fuses-no-new-body-choice`
- **Existing test:** app/test/extrudemode.test.ts; app/test/extrudecut.test.ts
- **Replay:** `prototypes/walkthrough-2026-12-12/f360/` and `f360-verify/`

## laptop-typed-number-on-face-is-absolute-size

**A number typed on a selected face sets the absolute Size, not a pull distance: 5 on the top of a 20 mm block makes it 5 mm**

- **Is:** major, migration-friction, owner decides first; a recorded choice that still trips (`gaps-08 (by_design); dec_nothing_taken_away_unasked`); second tester: by-design; issue `typed-push-is-total-size`
- **After the retry:** A number typed on a face sets the absolute size (5 on a 20 mm block makes it 5 mm) and the current size is not shown before the first digit; by design (gaps-08), and dec_typing_standard still says 'push or pull distance'.
- **Steps:** 1280x720, /?demo=box (40 x 20 x 20). Click the top face (about 620,160). Type 5, Enter. Same result after pressing E first.
- **Expected:** Fusion Press Pull (Q) and Onshape Move face / Extrude: a typed distance is an offset from where the face is, so 5 gives a 25 mm block and -5 gives 15 mm. At least the current 20 should be shown before I type.
- **What happened:** With the face selected nothing shows the current 20. After the first digit a bubble 'Size 5' appears at the old arrow position (579..663, 68) and the preview shrinks; Enter gives volume 4000, bbox z 0..5. The word 'Size' is the only cue, and it appears only once typing has started.
- **Evidence:** f16.mjs (f16a.png, f16b.png, f16c.png); first hit in f11.mjs at deviceScaleFactor 2 and 1.25.
- **Second tester:** Behaviour reproduced (v3.mjs, v3a/v3b.png, 1280x720 demo box): top face selected shows no number and no field; after typing 5 a 'Size 5' field with a lock appears at (579..663,51) and the preview drops; Enter gives volume 4000, bbox z 0..5. It is deliberate in code (interaction/entry.ts:60 labels a pushpull with op.dim 'Size'; operations.ts sizeShown = base + value) and the record already has it as gaps-08 (by_design); dec_nothing_taken_away_unasked item 1 speaks of 'a typed size' on a push / pull. Two things worth passing on: an incoming Fusion/Onshape user will read 5 as an offset and shrink the part, and nothing shows the current 20 before the first digit; and dec_typing_standard (provisional, ai-unreviewed) still says a face takes a 'push or pull distance', which no longer matches what is built.
- **Where (sure, size M):** app/src/interaction/operations.ts:793-794 (valueOf), :859 (sizeShown = base + value); app/src/interaction/entry.ts:60 ('Size'); app/src/interaction/control/modal.ts:375-386 (doTyped opens the operation on the first digit); docs/decisions/dec_typing_standard.md:26 (table row 'a face of the body | push or pull distance')
- **Cause:** Same code as the other rows: the number is the wanted size, the face moves by the difference, and the field with 'Size' exists only once the first digit has opened the operation. The provisional, AI-unreviewed dec_typing_standard still says 'distance', which is not what is built.
- **Question:** Owner question, one answer for all four rows: is a plain number typed on a face a size (as built, gaps-08 'no change') or a distance (as dec_typing_standard's table and every incoming CAD user expect)? Whichever way, dec_typing_standard line 26 is brought into line and put to the owner for approval, and if size stays, the current value and the word are shown on selection, before typing.
- **Touches:** dec_typing_standard (provisional, ai-unreviewed, table out of date); dec_untouched_items_2026_12_12 (gaps-08); dec_nothing_taken_away_unasked
- **Same cause as:** `precise-typed-push-is-total-size`
- **Existing test:** app/test/typedconflict.test.ts; app/test/pullface.test.ts
- **Replay:** `prototypes/walkthrough-2026-12-12/laptop/` and `laptop-verify/`

## onshape-extrude-fuses-no-new-body-choice

**A second part sketched on the mating face fuses into the first: Extrude has no New / Add choice**

- **Is:** major, migration-friction, owner decides first; known, still open (`solids-missing-pro-features, bodies-13`); second tester: by-design; issue `extrude-always-joins`
- **After the retry:** A second part extruded from a sketch touching the first joins it with no New / Add choice and no notice, so bolt holes go blind; this is the human-approved rule (dec_extrude_cut_or_add_rule: 'nothing overrides it').
- **Steps:** Open the finished flange (dl/flange.cad.json via Ctrl+O). Press Z until the view is +Z (XY plane selected), C, click origin (700,450), move, type 90, Enter; click origin, move, type 40, Enter; Esc. Click blank, press Z (bottom view), click the ring region at about (1013,279), press E (bar shows only check and cross), type -3, Enter.
- **Expected:** Onshape Extrude dialog: New / Add / Remove / Intersect, and a Part Studio keeps touching parts separate when New is chosen. A gasket under a flange is the standard case.
- **What happened:** One body: bodies 1, volume 86227.85 = flange + ring, bbox z -3..25; the six bolt holes are now blind from below. No option and no message that it was joined. The way that worked: Sketch > Offset plane -13, draw there, extrude 3 (step mode 'new', 2 bodies), then double click the gasket, M, click the up arrow, type 10, Enter (the bodies stay separate when moved into contact).
- **Evidence:** f40.mjs (mode add, body/body 1), f66.mjs (extrude bar titles: Apply, Cancel only), f42.mjs and f45.mjs (workaround, body/body 2).
- **Second tester:** Behaviour reproduced (v12.mjs): ring 90/40 on XY under the finished flange, E shows only Apply/Cancel, -3 + Enter gives step mode 'add', body/body 1, volume 86227.85, bbox z -3..25, no message. It is a recorded, human-approved rule: dec_extrude_cut_or_add_rule (in_2291/in_2292) 'a figure that only touches a body ... joins what it touches' and 'nothing overrides it'; the audit lists the missing New/Add choice as solids-missing-pro-features / bodies-13 (no decision yet on adding one). An Onshape user making a gasket under a flange will still trip on it, and the silent join (bolt holes become blind) is the part that hurts most: at least a notice that it was joined is missing.
- **Where (sure, size M):** app/src/compiler/graph.ts:296 (extrude mode cutOrAdd); app/src/compiler/kernel/occt/interpreter.mjs:1172-1178 (cutOrAdd, fuseInto); app/src/interaction/bar.ts:30-42 (no mode control); no notice anywhere for used === "add"
- **Cause:** Same rule as the lid case: a figure that only touches a body is fused into it by the kernel's cutOrAdd, the step records mode add, and no message is made for a join, so the six bolt holes are silently closed by the new material.
- **Question:** Owner question (dec_extrude_cut_or_add_rule, 'nothing overrides it', in_2291/in_2292; audit items solids-missing-pro-features and bodies-13 have no decision): should an extrude that only touches a body offer New body / Join, and failing that should a join at least say so ('joined to Body 1', with a way to make it its own body)? The notice alone is S (a message when the kernel's `used` is add on a first extrude onto an existing body).
- **Touches:** dec_extrude_cut_or_add_rule; dec_independent_bodies
- **Same cause as:** `f360-no-new-body-in-extrude`
- **Existing test:** app/test/extrudemode.test.ts; app/test/extrudecut.test.ts
- **Replay:** `prototypes/walkthrough-2026-12-12/onshape/` and `onshape-verify/`

## onshape-revolve-leaves-hidden-sketch-armed

**After Revolve the hidden profile stays selected: the next typed number + Enter cuts the profile through the new body**

- **Is:** major, bug, mend; new; second tester: confirmed
- **After the retry:** After a Revolve the hidden profile stays selected and the bar still offers to make a solid, so a stray number + Enter cuts the profile through the new body.
- **Steps:** 1400x900, URL /. Build the flange (recipe R, used by other findings): click the left grey plane pane (640,400); press L; for each segment click start, move to end, type the length, Enter: (819,450)->(1235,450) 35; (1235,450)->(1235,331) 10; (1235,331)->(938,331) 25; (938,331)->(938,153) 15; (938,153)->(819,153) 10; then click (819,153) and click (819,450) to close. Esc, click blank (300,600). Right click (300,250) > Constraints > Dimension, click (819,450), Shift+click the origin (700,450), click the 9.99 bubble (758,450), Ctrl+A, 10, Enter. For each line (H: (1027,450),(1086,331),(878,153); V: (1235,391),(938,242),(819,301)): click it, right click (300,250) > Constraints > Horizontal or Vertical (the ring bubble, not the dimmed offer bubble). Click blank, click the face (1057,391), right click (300,250) > Shape > Revolve, click the Z axis (700,250), type 360, Enter. Now, without clicking anything, type 5 and press Enter.
- **Expected:** After a revolve is applied (Onshape: green check) nothing is armed; a stray number does nothing or asks what it is for. The bar should not offer to extrude a sketch that was just hidden.
- **What happened:** The bar still reads 'Sketch 1, on the XZ plane. Pull its arrow or type a number to make a solid' next to the toast 'Sketch hidden after revolve'. Typing 5 opens a field at (690,860), and Enter adds an extrude step with mode 'cut', depth 5, of the hidden profile: volume 74612.83 -> 72133.24 (a 5 mm slot through the flange). Seen in two runs of the same recipe (f13 bar text, f61 with the typed 5).
- **Evidence:** f61.mjs (after-revolve text, op kind extrude, last command addStep extrude mode cut, volume before/after); f13-a.png shows the bar text and the 'Sketch hidden' toast together.
- **Second tester:** Own replay (v1.mjs, fresh page, flange with H/V, revolve 360 about Z): after Enter the selection is still d/loop@e_001.s0, bar reads 'Sketch 1, on the XZ plane. Pull its arrow or type a number to make a solid' beside the toast 'Sketch hidden after revolve'. Typing 5 opens a box at (690,860); Enter adds addStep extrude depth 5 mode cut of the six profile lines, volume 74612.83 -> 72133.24. No decision found that makes this intended (dec_normal_cad_sketches only says the sketch is put away with a notice). Screenshot prototypes/walkthrough-2026-12-12/onshape-verify/v1-rev1.png.
- **Where (sure, size S):** app/src/interaction/control/modal.ts:331 (commitOp, last line); app/src/interaction/control/modal.ts:375-386 (doTyped: a digit with a selection opens autoOp and types into it)
- **Cause:** commitOp empties the selection only for kind extrude or pushpull ('the other steps keep what was selected so they can go on'); a revolve falls in the others, so the profile's loop stays selected although its sketch has just been put away. doTyped then treats the next digit as 'a handle is showing for the selection' and autoOp opens an extrude on the hidden figure; Enter commits it, and since it now goes into the new body it is a cut.
- **Mend:** In commitOp line 331 treat revolve like extrude: `s.op.kind === "extrude" || s.op.kind === "pushpull" || s.op.kind === "revolve"` clears click.selection and hover (sweep and loft, which also use their sketch up, deserve the same look). Optional belt: autoOp / the bar should not offer an extrude for a figure whose sketch is hidden.
- **Touches:** dec_normal_cad_sketches (the sketch is put away with a notice; nothing says the selection is kept)
- **Existing test:** app/test/revolve.test.ts
- **Replay:** `prototypes/walkthrough-2026-12-12/onshape/` and `onshape-verify/`

## precise-missing-reference-and-extents

**Not found: angled work plane, work axis, work point, projected edges, 'to face / through all' extents, driven dimensions, tolerances**

- **Is:** major, missing-feature, missing feature; known, still open (`inspect-missing-pro-features, solids-missing-pro-features, sketch-missing-tools`); second tester: opinion-stands
- **After the retry:** Not built: angled work plane, work axis and point, projected edges, 'to face / through all' extents, driven dimensions and tolerances; only the offset plane exists (a wish list that would be better split).
- **Steps:** Looked through the ring (Sketch, Constraints, Shape, Models, Move, Repeat, Select, View), the sketch bottom bar, the '...' menu and the Settings page while building the part. Boss: Sketch > Offset plane, type 20, circle 10, Exit sketch, type -20.
- **Expected:** Inventor: Plane (offset, angle to face about an edge, three points), Axis, Point, Project Geometry; Extrude with To / To Next / Through All; driven (reference) dimensions when a dimension would over-constrain; tolerance on a dimension; precision setting.
- **What happened:** Only the offset plane exists (it works: typed 20, the sketch is at z=35). The boss reaches the block only because I typed -20 myself; the hole is 'through' only because I typed -7. A redundant dimension is refused rather than added as a reference, so the slot's overall 25 cannot be shown on the sketch. Settings has Millimetres / Inches and nothing about decimals or tolerances. There is no section-view preset beyond 'Cross section' (not tried here).
- **Evidence:** prototypes/walkthrough-2026-12-12/precise/f34.mjs, f35.mjs (offset plane and boss), f25.mjs (redundant dimension refused), f40.mjs and f41.mjs (ring, menu and Settings contents printed)
- **Second tester:** Factual part: the Sketch ring and sketch bar offer only 'Offset plane: sketch on a plane at a distance from this one' (v11.mjs titles); grep of app/src (non-test) for through-all / to-next / to-face extents, driven or reference dimensions, a work axis or an angled plane finds nothing but mate code (mate:axisToFace, solveDriven for joints); 'tolerance' has no dimension meaning. Settings was not re-read by me. The audit lists these groups as untouched with no decision, so the list is a fair STILL-OPEN summary for a toolmaker persona; it is a feature wish-list rather than one defect, so splitting it would help triage.
- **Where (sure, size L):** not found as code (nothing to find): only the offset plane exists, app/src/interaction/control/modal.ts:176-191 (beginOp offsetplane, viewOffsetPlane, doBegin) and startOp's offsetplane branch in app/src/interaction/operations.ts; extents: app/src/compiler/graph.ts:274-298 (depth and both only)
- **Cause:** These are features that were never built: the second tester's grep and mine find no angled plane, work axis or point, projected edges, to-face / through extents, driven dimensions or tolerances outside mate code. A redundant dimension is refused instead of being kept as a reference.
- **Pieces:** Split into separate feature rows before triage: (1) through / to-face extents for cuts (same as sw-no-through-all; partial pieces exist); (2) angled and three-point planes (the offset plane's step and plane part are the model to copy); (3) work axis and point (the revolve's RevAxis in revolve.ts and section planes are the nearest things); (4) project body edges into a sketch (faceSketchCommand, used by faceToFigure in modal.ts:151-163, already copies a face's edges as a sketch); (5) driven dimensions (the solver's relation needs a 'reference' flag, shown not enforced); (6) tolerances and decimals in Settings. Each needs its own decision entry.
- **Touches:** none accepted; audit groups inspect-missing-pro-features, solids-missing-pro-features, sketch-missing-tools (docs/reviews/walkthrough_audit_2026-12-12.md)
- **Existing test:** app/test/offsetplane.test.ts
- **Replay:** `prototypes/walkthrough-2026-12-12/precise/` and `precise-verify/`

## precise-negative-or-zero-push-erases-body

**Typing 0 or -5 on a selected face erases the whole body**

- **Is:** major, ux, owner decides first; a recorded choice that still trips (`dec_keys_and_pushthrough_2026_12_12 (against dec_nothing_taken_away_unasked point 1; solids-zero-size-deletes-body is marked fixed)`); second tester: by-design
- **After the retry:** Typing 0 or -5 on a selected face erases the whole body ('the push goes all the way through'); the later push-through decision does this on purpose but contradicts the still accepted refusal of a typed size of nothing, so the two entries need reconciling.
- **Steps:** /?demo=box (40 x 20 x 20). Click the top face (624,200), type -5, Enter. Again on a fresh page with 0.
- **Expected:** Inventor: a negative distance flips the direction (the face goes 5 mm in, block 15 high). Or a refusal, as dec_nothing_taken_away_unasked point 1 says: 'that size would leave nothing of the body', operation stays open.
- **What happened:** The box shows '5' (the sign is not displayed), Enter removes the body: 'The push goes all the way through: nothing of the body is left, so it is erased (Ctrl+Z brings it back)'. Ctrl+Z does restore it. The typed number is the new total size along the push, not a distance, so -5 and 0 both mean 'nothing left'.
- **Evidence:** prototypes/walkthrough-2026-12-12/precise/f37.mjs push runs ('-5', '0', '-0'), repeated on a fresh page
- **Second tester:** Seen (v2.mjs, fresh pages): demo box, top face, '-5' (box shows 'Size 5', no sign) Enter and '0' Enter both erase the body with 'the push goes all the way through: nothing of the body is left, so it is erased (Ctrl+Z brings it back)'. dec_keys_and_pushthrough_2026_12_12 (in_2661, the later entry) says a push all the way through a block erases the body; it depends_on dec_edits_saturate and replaces the refusal. But dec_nothing_taken_away_unasked point 1 ('a typed size of nothing (or less) on a push / pull is refused in words') is still accepted and now contradicted for a typed 0 or negative: the two entries need reconciling, and a typed -5 (which in Inventor means 5 mm inward) deleting the part is real friction. I did not check Ctrl+Z.
- **Where (sure, size S):** app/src/interaction/control/modal.ts:307-313 (commitOp: pushedThrough before nothingLeft); app/src/interaction/operations.ts:1398-1417 (pushedThrough); :790-794 (valueOf: typed size minus dim.base); :860-865 (nothingLeft)
- **Cause:** A number typed on a face is a size, so valueOf turns 0 into -20 and -5 into -25 on a 20 mm block. pushedThrough sees a push at least as deep as the body on a whole end face and commitOp runs Delete on the body before it reaches nothingLeft, whose refusal ('that size would leave nothing of the body') is therefore dead for exactly the typed 0 or negative it was written for. The field shows '5' because entry drops the sign.
- **Question:** Owner question: dec_keys_and_pushthrough_2026_12_12 (in_2661, erase on a push right through) and dec_nothing_taken_away_unasked point 1 (in_2578, a typed size of nothing or less is refused in words) are both accepted and contradict each other. Should the erase apply only to a push made by dragging (and to a typed size > 0 that is... never), with a typed size <= 0 refused as before? If yes the mend is one condition: skip pushedThrough when `s.op.dim && s.op.typed !== ""` (or call nothingLeft first), and one of the two entries is edited. Second question: should a typed negative mean 'that far inward' as in Inventor?
- **Touches:** dec_keys_and_pushthrough_2026_12_12; dec_nothing_taken_away_unasked (point 1); dec_edits_saturate
- **Existing test:** app/test/pushthrough.test.ts (kernel side, in_2071); no test of pushedThrough in commitOp found
- **Replay:** `prototypes/walkthrough-2026-12-12/precise/` and `precise-verify/`

## print-typed-number-is-total-size

**A number typed on a face is the new total size, not the distance pulled: 3 on the end of a 40 mm box makes it 3 mm long**

- **Is:** major, migration-friction, owner decides first; a recorded choice that still trips (`gaps-08 (by_design); dec_typed_numbers_are_read`); second tester: by-design; issue `typed-push-is-total-size`
- **After the retry:** A number typed on a face is the new total size, so 3 on the end of a 40 mm box makes it 3 mm long, and the word 'Size' appears only after the first digit; recorded choice (dec_face_edit_by_step, gaps-08 no change).
- **Steps:** http://localhost:5173/?demo=box, 1400x900, Cancel the Restore prompt. Click the top face at 700,230, type 25 Enter. Click the side face at 500,400 (b/body/f@1,0,0,20), type 3 Enter.
- **Expected:** Shapr3D, Fusion press-pull, Tinkercad: a number typed while a face is grabbed is how far the face moves (+3 gives 43 mm). If it is a size, the label and current value should be on screen before typing.
- **What happened:** 25 sets the height to 25 (bbox z 0..25). 3 on the +X face makes the 40 mm box 3 mm long (bbox x -20..-17, volume 20000 -> 1500). The word 'Size' and the field appear only after the first digit is typed; nothing shows the current size or which side stays put.
- **Evidence:** p21b.png; model() after each Enter (script lines in conversation: bbox max [20,10,25] then [-17,10,25])
- **Second tester:** Behaviour replayed on ?demo=box (a2.mjs): 25 on the top gives bbox z 0..25; 3 on the +X face gives x -20..-17, volume 1500; the History label for it is 'Push / pull 37 mm'. The 'Size' box only appears after the first digit (a2_typing.png), and the body previews live at the typed size. Recorded choice: a typed number on a face edits the size of the step that made it (dec_face_edit_by_step, accepted), and the human left gaps-08 unchanged (dec_untouched_items_2026_12_12). The tester cited dec_typed_numbers_are_read, which is about decimal commas and sums, not this. An incoming Fusion/Shapr3D/Tinkercad user will still trip: nothing shows the current size or the word 'Size' before typing, and 3 destroys a 40 mm part in one Enter.
- **Where (sure, size M):** app/src/interaction/operations.ts:793-794 (valueOf), :830-859 (measuredAt, sizeShown); app/src/interaction/entry.ts:60 (label 'Size'); app/src/interaction/control/modal.ts:375-386 (doTyped: the operation, and so its field, opens on the first digit)
- **Cause:** Same code as the other 'total size' rows: the typed number is the size along the face's normal and the face moves by typed minus current. Before the first digit there is only the automatic handle (autoOp, auto: true); the field with the word 'Size' belongs to the opened operation, which doTyped creates on the first key.
- **Question:** Owner question, as precise-typed-push-is-total-size: keep 'size' (dec_face_edit_by_step, gaps-08 no change) but show the current size and the word on the selected face before typing, or change a plain number to a distance? Showing the value first means an entry for the auto operation (entry.ts / frame.ts), nothing in the engine.
- **Touches:** dec_untouched_items_2026_12_12 (gaps-08); dec_face_edit_by_step; dec_typing_standard
- **Same cause as:** `precise-typed-push-is-total-size`
- **Existing test:** app/test/typedconflict.test.ts; app/test/pullface.test.ts
- **Replay:** `prototypes/walkthrough-2026-12-12/print/` and `print-verify/`

## sw-no-through-all

**Holes are blind cuts of a typed depth: making the plate 8 mm thick leaves 6 mm deep pockets and nothing says so**

- **Is:** major, missing-feature, missing feature; new (`solids-holes-are-anonymous-revolves (partly-fixed), solids-missing-pro-features`); second tester: confirmed; issue `no-through-all`
- **After the retry:** A sketch-driven cut has only a typed depth, so holes cut 6 mm deep become blind pockets when the plate is made 8 mm thick and nothing says so; a 'through' depth exists only in the fastener hole panel.
- **Steps:** Open bracket3.cad.json. History, pencil on 'Body 1 - Extrude 6 mm' (258,127), type 8, Enter. Script f38.mjs.
- **Expected:** Cut-Extrude 'Through All' (or Hole Wizard): holes stay through when the thickness changes. Also a cut should be named a cut.
- **What happened:** The holes were made by selecting the circles and typing -6 (the only way I found); the steps are 'Extrude 6 mm' with depth -6, mode cut. After the plate becomes 8 mm: volume 49405.67, bbox z 42, faces 18 instead of 16 (two hole bottoms). No notice. I found no 'through' end condition while typing the depth.
- **Evidence:** f38.mjs: 'after 8 ... vol 49405.67 bbox [100,50,42] f/e 18 39'; f27.mjs command dump: params depth -6, mode cut
- **Second tester:** Own script v11.mjs: pencil on 'Body 1 - Extrude 6 mm', typed 8, Enter: row 'Body 1 - Extrude 8 mm', volume 49405.67, bbox z 42, faces 18 (was 16): the two plate holes are now 6 mm blind pockets, no notice. Code check: no 'through all' end condition for an extrude cut anywhere in app/src (only a both-ways toggle on a cut, bar.ts:38, and a 'through' depth in the fastener hole panel, holepanel.ts:23). Cut rows are labelled 'Extrude 6 mm'. A fair caveat: the fastener/hole tool (Shape > Models > Fasteners) may give through holes; the tester did not find it and neither did a newcomer's route.
- **Where (sure, size L):** app/src/compiler/graph.ts:274-298 (case "extrude": distance is only the typed depth, `both` is the one option); app/src/interaction/bar.ts:38 (cut:both icon); app/src/interaction/operations.ts:1129 (extrude step params: depth only); through logic that exists: app/src/compiler/kernel/occt/interpreter.mjs:1196-1206 (faceExtrude pushes past the far side), app/src/ui/holepanel.ts:23,29 (Depth 'empty goes right through')
- **Cause:** An extrude cut step stores a number (`depth`) and optionally `both`; the graph hands that number to the kernel as the tool's length. When the plate is later made thicker the 6 mm tool is replayed as it is, so the hole ends inside the plate, and no note is produced because nothing failed.
- **Pieces:** Feature. Pieces: a step param (say through: 1) set by a second bar icon next to cut:both or by an empty depth; graph.ts passes it; the kernel extrude in mode cut makes the tool as long as the target's extent along the direction plus a margin (the same arithmetic as faceExtrude's `deepest`); the cut ghost (cutghost.ts) and the History label ('Cut through') read it. Cheaper first step: a note on a cut step whose end face lies inside the body after a replay when it did not before.
- **Touches:** dec_cut_tools (both ways only, nothing on through); no decision on a through end
- **Same cause as:** `change-no-through-all-hole-goes-blind-when-boss-grows`
- **Existing test:** app/test/cutboth.test.ts; app/test/extrudecut.test.ts
- **Replay:** `prototypes/walkthrough-2026-12-12/sw/` and `sw-verify/`

## change-boss-height-by-its-face-refused-after-chamfer

**Changing the boss height from its top face is refused once the boss has a chamfer, with a kernel-flavoured reason that does not point to the step**

- **Is:** minor, ux, mend; new; second tester: confirmed
- **After the retry:** Changing a boss's height from its top face is refused once it has a chamfer, with a kernel-flavoured reason that does not point to the History pencil, which does the same change.
- **Steps:** Ctrl+O G.cad.json. Click the boss top face at world (-4,-5,25). Type 20, Enter.
- **Expected:** The boss becomes 20 high and the chamfer follows (the History pencil on 'Extrude 15 mm' does exactly this), or the message sends me there.
- **What happened:** While typing: 'That size cannot be made: this face cannot be repositioned: a face next to it is a cone, sphere, torus or free-form surface, and only flat and round-wall (cylinder) neighbours can be carried on until they meet it'. The operation stays open. The same change through History > pencil on 'Extrude 15 mm' > 40 works and everything follows (volume 34391.76, checked by hand).
- **Evidence:** c43.mjs ('typed 20', 'boss 20'), c26.mjs (pencil route works)
- **Second tester:** v09.mjs: boss top face selected, typed 20: 'That size cannot be made: this face cannot be repositioned: a face next to it is a cone, sphere, torus or free-form surface, and only flat and round-wall (cylinder) neighbours can be carried on until they meet it'; Enter repeats it, the op stays open, volume unchanged 26286.45. History > pencil on 'Extrude 15 mm' > 40 works (v10.mjs, bbox z to 50).
- **Where (plausible, size S):** app/src/interaction/operations.ts:882-889 (inOrder: the depth edit is dropped once a later step built on it) and :598 (its use for a flat face); :1140-1150 (the pushPull step with extend: 1); app/src/compiler/kernel/occt/interpreter.mjs:1273 (faceExtend sideOf: the message); app/src/interaction/frame.ts:742 ('that size cannot be made: ' + previewProblem)
- **Cause:** The boss top was made by 'Extrude 15 mm', but a later step that is not a move or a round (the hole cut in G.cad.json; I did not open the file) makes inOrder drop the edit of that step's depth, as dec_face_edit_by_step says, so the pull becomes a pushPull step at the end. faceExtend must then carry the top's neighbours on, and the chamfer of a round boss is a cone, which sideOf refuses with kernel wording. The History pencil edits the extrude's depth directly, so it works.
- **Mend:** Smallest: where the message is put together (frame.ts:742 and the commit path in runop.ts) add the way out when the face has a maker step: '... change the number of its step in History (the pencil on Extrude 15 mm) instead', and reword the kernel sentence at interpreter.mjs:1273 in plain words. A real mend (mark the pull early before trailing rounds even when a cut follows, or carry a cone on) is engine work and touches dec_rounds_belong_to_edges.
- **Touches:** dec_face_edit_by_step (in_2032/in_2033: a pull is a step at the end once a later step built on it); dec_one_pull_push; dec_rounds_belong_to_edges
- **Existing test:** app/test/chamferwhy.test.ts; app/test/refusal.test.ts
- **Replay:** `prototypes/walkthrough-2026-12-12/change/` and `change-verify/`

## f360-no-hole-command

**No Hole command: H does nothing, and the Fastener tool refuses the boss top ('the face has no straight or curved edges to follow') and starts at M3**

- **Is:** minor, missing-feature, missing feature; known, still open (`solids-holes-are-anonymous-revolves (partly-fixed)`); second tester: opinion-stands
- **After the retry:** There is no Hole command for a free diameter on a picked centre: H does nothing, and the Fastener tool refuses a round boss top ('no straight or curved edges to follow') and offers only M3 to M8.
- **Steps:** Load s5.cad.json (boss without hole). Click the boss top (711,399). Press H, Q, I, J (nothing, no message). Right click (900,300) > Shape > Fabricate > Fastener tool. Scripts f20.mjs, f21.mjs.
- **Expected:** Fusion: H, pick the face and the centre, type 2.2 mm, depth.
- **What happened:** The panel says 'the face has no straight or curved edges to follow' for a round face (which has one circular edge); sizes are M3 to M8 only, no free diameter. The working way is a sketch circle on the boss top + E + -21 (good: negative cuts, volume exact), but that hole is not tied to the boss (see f360-concentric-hole-left-behind).
- **Evidence:** f21.mjs output; f21a.png; f22.mjs
- **Second tester:** Facts checked (a15.mjs on s5): boss top selected, H, Q, I, J each do nothing (no tool, no op, no message, camera unchanged); no binding for them found in src. Shape > Fabricate > Fastener tool on the round boss top: panel says 'the face has no straight or curved edges to follow' (pathmaps.ts:86), sizes M3, M4, M5, M6, M8 only, default type Countersunk. So there is no free-diameter hole on a picked centre; the sketch-circle-and-cut route is the only one.
- **Where (plausible, size M):** app/src/shared/settings.ts:40-46 (settings.input.keys: no hole action, no H/Q/I/J); app/src/operation/pathmaps.ts:84-86 (readFaceOutline); app/src/interaction/addpart.ts:204 and :450 (flatSurface, callers); app/src/operation/fasteners.ts:15 (FASTENER_SIZES M3..M8); app/src/ui/holepanel.ts:23 (Size is a choiceSelect, no free diameter)
- **Cause:** There is no hole operation at all: the key table has only R C L E F M O X Y Z, and the only hole maker is the Fastener tool, whose size is a fixed list M3 to M8. On a round boss top readFaceOutline keeps only edges with `p.a !== p.b`; a full circle edge starts and ends on the same corner, so the list is empty and it answers 'the face has no straight or curved edges to follow' (I read the filter; I did not confirm that the circle edge of the face has a === b, hence plausible).
- **Pieces:** Feature. Pieces: (1) readFaceOutline accepting a closed circle edge as an outline (S, and it alone would let the Fastener tool work on a boss top); (2) a free diameter in the hole panel (a 'Custom' size beside FASTENER_SIZES, the drill field already exists); (3) a Hole entry / key that opens the panel on the picked face with one hole at the picked centre. Already there: the hole panel with depth 'empty goes right through', holerows/holepreview/holemove, the kernel hole making.
- **Touches:** dec_parts_fastener_pilot (sizes M3 to M8); dec_solids_minors_2026_12_12 (solids-holes-are-anonymous-revolves); dec_keys_and_pushthrough_2026_12_12 (letter keys, in_2661)
- **Existing test:** app/test/pathholes.test.ts (readFaceOutline); app/test/fasteners.test.ts
- **Replay:** `prototypes/walkthrough-2026-12-12/f360/` and `f360-verify/`

## onshape-revolve-defaults

**Revolve starts at 90 degrees about the profile's longest line, and the view stays edge-on after it is applied**

- **Is:** minor, migration-friction, mend; new; second tester: confirmed-with-correction
- **After the retry:** Revolve starts at 90 degrees about the profile's longest line and the view stays edge-on after it is applied; the reported teal line through the origin was the still-selected hidden profile, not a new mark.
- **Steps:** Recipe R up to Shape > Revolve; read the field and the prompt before clicking the axis. After Enter look at the view.
- **Expected:** Onshape Revolve: full 360 by default, axis field waiting for a pick, result seen in 3D.
- **What happened:** Field shows 90; the prompt 'Turning about the longest straight line: click another line, a point or a face to move the orb there, or click the orb to turn it any way' means the default axis is the profile's own 35 mm bottom line. Clicking the world Z axis works (the record still lists that as not possible). After Enter the camera stays straight along Y, so the new solid looks like a flat picture of the profile mirrored; a thin teal vertical line through the origin also appears there.
- **Evidence:** f05-c.png, f06.mjs (frame [0,0,1] after the axis click), f13-a.png.
- **Second tester:** Own replay (v1.mjs): on Shape > Revolve the fields read 90 and 0 and the prompt is 'Turning about the longest straight line: click another line, a point or a face to move the orb there, or click the orb to turn it any way'; clicking the Z axis at (700,250) then 360 + Enter gives the full flange (74612.83). The camera stays straight along +Y afterwards (v1-rev1.png: looks like the mirrored profile). Correction: in my screenshot there is no teal line through the origin; the teal lines are the still-selected hidden profile's edges at the right (x 938 and 1235), which is the same leftover selection as onshape-revolve-leaves-hidden-sketch-armed. No decision found fixing 90 or the longest line as the default.
- **Where (sure, size S):** app/src/interaction/operations.ts:496 (startOp, kind revolve: `value: 90`); app/src/interaction/revolve.ts:19-30 (revolveStart: longest straight line of the first figure, in_438); app/src/interaction/control/modal.ts:175 (the prompt) and :303-332 (commitOp leaves the camera as it is); the teal lines are the leftover selection of modal.ts:331
- **Cause:** The revolve operation is created with value 90 and its orb on the figure's longest straight side (a recorded choice, in_438). commitOp never changes the camera, so a profile drawn in a straight view of its plane is still seen edge-on after the solid is made; the teal lines are the still-selected hidden profile.
- **Mend:** Change the start value to 360 at operations.ts:496 (one number; revolve.test.ts and any check reading the first field need bringing up to date). For the view: in commitOp, when the op is a revolve and s.cam.straight, animate to the home azimuth/elevation as exitSketch does (controller.ts:382). The axis default is in_438 and should be asked before it is changed. The teal lines go with the fix of onshape-revolve-leaves-hidden-sketch-armed.
- **Touches:** dec_spiral_extrude (revolve's two numbers); in_438 (orb starts on the longest line); no entry fixes 90
- **Existing test:** app/test/revolve.test.ts
- **Replay:** `prototypes/walkthrough-2026-12-12/onshape/` and `onshape-verify/`

## precise-typed-push-is-total-size

**A number typed on a face sets the body's total size along that direction, not how far the face moves, and the field does not say which**

- **Is:** minor, migration-friction, owner decides first; a recorded choice that still trips (`gaps-08 (dec_untouched_items_2026_12_12: no change)`); second tester: by-design; issue `typed-push-is-total-size`
- **After the retry:** A number typed on a face is the body's total size along that direction, not how far the face moves, and the label 'Size' does not say total; recorded as no change (gaps-08).
- **Steps:** /?demo=box. Click the top face (624,200), type 12/2, Enter.
- **Expected:** Inventor / FreeCAD: the number is the distance the face moves (6 mm out, block 26 high).
- **What happened:** The block becomes 6 mm high (bbox z 0 to 6, volume 4800). The box's tooltip is only 'Size (mm): type a number and press Enter'; nothing on screen shows what the size is measured from until the box is clicked. To add 5 mm I have to type 20+5.
- **Evidence:** prototypes/walkthrough-2026-12-12/precise/f37.mjs push '12/2', '25.4/2', '10+5'
- **Second tester:** Seen (v2.mjs): top face of the 20 mm demo box, '12/2' Enter gives bbox z 0..6, vol 4800. The box does carry a visible label 'Size' and tooltip 'Size (mm): type a number and press Enter'. dec_untouched_items_2026_12_12 records gaps-08 as 'No change' (an amber arrow to the face it is measured from shows when the box is clicked). By design; still the opposite of every push/pull or Extrude distance an incoming user knows, and 'Size' alone does not say total.
- **Where (sure, size M):** app/src/interaction/operations.ts:793-794 (valueOf: 'a typed size is the size you want'), :830-858 (measuredAt sets dim.base to the thickness behind the spot), :859 (sizeShown); app/src/interaction/entry.ts:60 (label 'Size' for a pushpull with op.dim)
- **Cause:** A push / pull of a flat body face carries dim = { base: thickness behind the face, scale: 1 }; valueOf reads the typed number as the wanted size and moves the face by typed minus base. The field's label is the single word 'Size'.
- **Question:** Owner question: gaps-08 was answered 'no change' in dec_untouched_items_2026_12_12, and four testers coming from Fusion, Onshape, Inventor and Shapr3D each read the number as a distance and shrank the part. Keep size, and then (a) show the current size and the measured-from arrow as soon as the face is selected, and (b) word it 'Thickness here' or 'Total size'? Or make a plain number a distance and keep size behind '='? (a) and (b) are small changes in entry.ts and frame.ts; switching the meaning is valueOf plus every test that types on a face.
- **Touches:** dec_untouched_items_2026_12_12 (gaps-08); dec_face_edit_by_step; dec_typing_standard (provisional, says 'push or pull distance')
- **Existing test:** app/test/typedconflict.test.ts; app/test/pullface.test.ts
- **Replay:** `prototypes/walkthrough-2026-12-12/precise/` and `precise-verify/`

