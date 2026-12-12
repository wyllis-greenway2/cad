# bodies-move-align-copies-booleans (33: 16 major, 16 minor, 1 polish)

Part of `docs/reviews/migrant_walkthrough_2026-12-12.md` (`in_2689`): read its "Limits" and "How to use" first.


## multi-make-independent-flow

**Make independent: as a tool it ignores the click it asks for; it reports 'Made 0 independent copies'; the History row becomes 'Import Copy'; undo removes the copies instead of returning to the linked repeat**

- **Is:** major, bug, mend; recorded as fixed, still seen (`q_copies_linked_or_independent ('The three missing pieces built', in_2687, compiled only)`); second tester: confirmed
- **After the retry:** Make independent as a tool ignores the click it asks for, reports 'Made 0 independent copies' when it made some, names the row 'Import Copy', and its undo removes the copies instead of giving the linked repeat back.
- **Steps:** Open rep.cad.json (post + 'Linear repeat (linked)' of 3, last step). A) Nothing selected: right-click empty > Repeat > Make independent. Bar: 'Make independent: Click it (Esc to leave)' / 'Select a body of the repeat'. Click a copy (30,-30,25); double-click a copy. (r7.mjs, r8.mjs) B) Double-click a copy first, then Repeat > Make independent. Then Ctrl+Z once. (r8.mjs, r9.mjs) C) Round repeat with 'Independent' chosen on the bar, Enter (k2.mjs).
- **Expected:** Like 'Dissolve pattern' / 'Make independent': click an instance when asked, get a sentence with the true count, a History row that still says what it is, and one undo that gives the linked pattern back.
- **What happened:** A) A single click only selects the face and the prompt stays; a double-click silently leaves the tool with the body selected; nothing is made independent either way. B) Works, but the message is 'Made 0 independent copies: they no longer follow the original' (2 were made), the row reads 'Import Copy' (not '... copy (independent)' as the pasted copy's row does), and Ctrl+Z says 'Undid: Import Copy' and leaves only the original: the linked repeat is gone from the undo chain (hist 14 > 13, 2 bodies). C) 'Made 0 independent copies: they do not follow the original' with 3 made.
- **Evidence:** r7.mjs 'click copy: ... msg=Make independent: Click it' unchanged; r9.mjs 'made: ... msg=Made 0 independent copies' then 'undo1 2 bodies msg=Undid: Import Copy'; HIST '... | Body 2 · Extrude 40 mm | Import Copy | Body 3 | Body 4'; k2.mjs 'Made 0 independent copies'. Screenshots r7a.png, r8b.png, k2b.png.
- **Second tester:** t3.mjs (rep.cad.json) and t4.mjs. A) With nothing selected the tool says 'Make independent: Click it (Esc to leave)' / 'Select a body of the repeat'; a single click on a copy only selects its round face and the prompt stays; a double-click leaves the tool with the body selected and nothing made independent. B) With a copy pre-selected it works but says 'Made 0 independent copies: they no longer follow the original', hist count stays 14, History reads '... Body 2 · Extrude 40 mm | Import Copy | Body 3 | Body 4', and one Ctrl+Z says 'Undid: Import Copy' and leaves 2 bodies (the linked repeat is not restored). C) Round repeat with Independent: 'Made 0 independent copies: they do not follow the original' with 3 made. All four parts seen.
- **Where (sure, size M):** app/src/main.ts:236 and :702-712 (ring callback -> independentFlow); app/src/interaction/control/pointer.ts:212-218 (settleAwaiting -> doRunAction) and :242; app/src/interaction/frozencopy.ts:58-64 (whyNoIndependent), :66-79 (independentOfLast: undoUser then frozenRepeat), :27 and :46 (fresh); app/src/interaction/panels.ts:44 (step label)
- **Cause:** Four separate things. (A) 'repeat:independent' is handled only in main's ring callback; chosen while disabled it becomes an awaiting item, and when a body is selected settleAwaiting calls doRunAction inside the reducer, which has no case for it, so the tool just closes; a single click selects a face, which has no id, so whyNoIndependent still says no. (B) The count is r.fresh.length, and fresh is empty in the page (bodies appear only when the kernel answers; see multi-paste-works-once). (C) The row label tests /copy$/ (lower case) but independentOfLast and multi-body repeats name the step 'Copy', so it reads 'Import Copy'. (D) independentOfLast undoes the repeat and adds the import on top, so the linked repeat is cut out of the history and one undo leaves only the original.
- **Mend:** (A) Handle runAction 'repeat:independent' in main.dispatch (as clipboard:paste is at main.ts:736) or set a state flag in doRunAction that dispatch picks up like freezeRepeat; in whyNoIndependent map each selected ref through objectOf so a face of a copy counts. (B) Say places.length (known before the kernel answers). (C) Make the test /copy$/i or name the step '<body> copy'. (D) Keep the history: run one batch [removeStep(pattern), addStep(import)] on the present session instead of undoUser, so one undo gives the linked repeat back.
- **Touches:** q_copies_linked_or_independent (in_2686, in_2687; its line 28 still says 'Not built' and needs bringing up to date)
- **Existing test:** app/test/independent.test.ts, app/test/awaiting.test.ts
- **Replay:** `prototypes/walkthrough-2026-12-12/multi/` and `multi-verify/`

## multi-touching-flips-twists-and-floats

**Align 'Touching' between two faces flips the part about a diagonal: the bar lands twisted about 50 degrees in plan and nowhere near the face it should touch**

- **Is:** major, bug, mend; recorded as fixed, still seen (`bodies-17 (audit: needs-page-look, 'human believes it fixed'); dec_body_alignment section 2 ('smallest motion ... turns only when it must')`); second tester: confirmed; issue `align-touching-result`
- **After the retry:** 'Touching' between two faces flips the bar and also turns it about 50 degrees in plan, leaving it floating away from the face; this contradicts the recorded 'smallest motion' rule.
- **Steps:** Open asm3.cad.json (plate, two posts on the holes, bar 100x12x8 lying at [0,-40,0..100,-28,8]; made by c3.mjs). Right-click empty > Move > Align. Click the bar's top face (world 50,-34,8), then the top face of post 1 (20,30,48). Hover 'Touching' (ghost), click it. Script d3.mjs; by plain selection (click, Shift+click, bubble) in d4.mjs: identical numbers.
- **Expected:** A coincident mate in SolidWorks / a planar joint in Fusion: the bar's face comes onto the post's top with the least motion, staying square to the plate (a flip about its own long axis), and at least over the post so I can see the contact.
- **What happened:** The bar ends at bbox [13.4,-76.27,48..86.6,8.27,56]: its 100x12 footprint now spans 73.2 x 84.5, i.e. it was turned about 50 degrees in the plane as well as flipped, and it floats beside the assembly touching nothing. The ghost shows exactly this, so the ghost is honest, the motion is the problem. 'Centred' afterwards brings its middle over the post (bbox [-16.6,-12.27..56.6,72.27]) but keeps the twist. I gave up and used Move with typed 0 / 64 / 48.
- **Evidence:** d3.mjs and d4.mjs outputs (same bbox in both runs); screenshots d3a.png (ghost), d3b.png (result), d4a.png (after Centred).
- **Second tester:** t5.mjs on asm3.cad.json, by plain selection (click bar top face, Shift+click post top face, 'Touching' bubble): bar went from [0,-40,0..100,-28,8] to [13.4,-76.27,48..86.6,8.27,56], exactly the reported numbers. Screenshot t5c.png shows the bar turned in plan and hanging in the air away from both posts and the plate. The 73.2 x 84.5 footprint of a 100x12 bar means a turn in plan (about 50 to 60 degrees) on top of the flip, which contradicts the recorded 'smallest motion' rule; not by design. I did not go through the Align tool route, only the selection route.
- **Where (sure, size M):** app/src/operation/aligntable.ts:62-65 (faceTurn) used by :86 (row 'touching') and :87 (row 'level')
- **Cause:** When the two normals are exactly opposite to what is wanted (a half turn, here top face onto top face) faceTurn turns the body 180 degrees about the in-face line from the moving face's middle toward the target face's middle. That line is at about 115 degrees in plan here ((-30,64,0)), so the bar's long axis is mirrored about it and ends about 50 degrees off (a 100 x 12 bar gets a 73 x 84 footprint, the numbers reported). The pivot a.at stays put and only the normal offset is closed, so it also does not come over the post.
- **Mend:** Choose the half-turn axis from the moving body, not from the line between the middles: carry the face's own in-plane directions on the plane AlignPart (alignparts.ts partFrom: longest straight edge direction, or the face's u/v) and in faceTurn turn about whichever of those needs the smaller travel toward b.at (falls back to the world axis in the face, then to the present line). The floating part is the plane-only meaning of Touching (see print-align-touching-leaves-diagonal).
- **Touches:** dec_body_alignment section 2 ('smallest motion ... turns only when it must'); its own 'Only a run can tell' list names this half turn
- **Existing test:** none in app/test for aligntable (tools/check_snaps.py reads the table); mate.test.ts covers turnBetween
- **Replay:** `prototypes/walkthrough-2026-12-12/multi/` and `multi-verify/`

## multi-typed-number-after-align-pushes-faces

**A number typed after an alignment bubble is not the gap: it push/pulls the selected faces and thickens the part**

- **Is:** major, bug, mend; recorded as fixed, still seen (`dec_body_alignment section 4 rule 6 ('A typed number is the gap of the alignment just applied, at either stage')`); second tester: confirmed-with-correction
- **After the retry:** A number typed after an alignment bubble is not the gap the record says it is: it push/pulls both selected faces, thickening the bar and the post.
- **Steps:** Continue from the previous finding (bar top face + post top face selected, 'Touching' applied, its padlock bubble showing). Type 5, Enter. Scripts d3.mjs and d4.mjs.
- **Expected:** As a distance mate / offset on a planar joint: the bar moves 5 mm off the post's face. The record says exactly this.
- **What happened:** The bar's bottom bar switches to 'Push / pull' with a 'Distance (mm)' field; Enter changes the bar's geometry: in d3 volume 9600 > 15600 (z 43..56, 13 mm thick), in d4 (after Centred too) 9600 > 21600 (z 43..61, 18 mm thick). Undo reads 'Undid: Push / pull 5 mm, Push / pull 5 mm'. The post is untouched although its face was one of the two selected. Nothing on screen says a gap can be typed anywhere.
- **Evidence:** d3.mjs: 'gap 5? #44 [13.4,-76.27,43..86.6,8.27,56] v=15600.0'; d4.mjs: 'after 5 Enter #44 [-16.6,-12.27,43..56.6,72.27,61] v=21600.0'. Screenshots d3c.png, d4b.png.
- **Second tester:** t5.mjs: after 'Touching' (lock bubble showing), typed 5: a number field '5' with a padlock appeared on the POST with up/down arrows and the push/pull icon on the bottom bar (t5d.png); Enter gave bar v 9600 > 15600 (z 43..56). Correction: in my run the post was NOT untouched, it also grew 5 mm (z 8..48 > 8..53, v 4523.9 > 5089.4), so both selected faces are pulled, which is worse than reported. Contradicts the recorded rule 6, so REGRESSED-OR-NOT-FIXED stands.
- **Where (sure, size M):** app/src/interaction/control/modal.ts:375-387 (doTyped: autoOp of two selected flat faces = pushpull at operations.ts:732-736); app/src/interaction/align.ts:163-168 (Aligned.gap: 'no number is typed for an alignment yet')
- **Cause:** Rule 6 was never built: the decision's own 'Not built' list says a digit with nothing open already opens Push / Pull or Move for the selection. After the bubble the two faces are still selected, autoOp sees flat body faces and starts a push/pull of both, so the number thickens both bodies.
- **Mend:** The record leaves this to the owner ('which of the two a digit means is the human's to say'). If rule 6 is confirmed: in doTyped, before the autoOp branch, when s.aligned's last entry is a row with hasGap (touching, parallelAt) and its bodies are still selected, collect the digits as a gap and on Enter replace the alignment's steps by alignCommand(scene, row, mover, target, gap) (align.ts:68 already takes a gap; alignedAfter stores it).
- **Touches:** dec_body_alignment rule 6 and its 'Not built' first bullet; dec_typed_number_goes_where_it_is_aimed; dec_typing_standard
- **Existing test:** app/test/pullface.test.ts (the push/pull side); none for alignment gaps
- **Replay:** `prototypes/walkthrough-2026-12-12/multi/` and `multi-verify/`

## change-no-feature-repeat-or-mirror-and-mirror-of-repeat-refused-with-id

**A hole cannot be repeated or mirrored as a feature; sketch-level repeat works but a mirror of repeated circles is refused with an internal id**

- **Is:** major, migration-friction, missing feature; known, still open (`gaps-09`); second tester: confirmed-with-correction; issue `no-feature-pattern`
- **After the retry:** A hole cannot be repeated or mirrored as a feature; a sketch repeat works but has no History row, and a mirror of repeated circles is refused with an internal id ('D/e_045.c is already repeated ...').
- **Steps:** (a) Ctrl+O E.cad.json, click the wall of a Ø4 hole, right click > Repeat > Line repeat. (b) Ctrl+O D.cad.json, sketch a Ø4 circle on the base top, Exit sketch, right click the disc > Repeat > Line repeat, set count 3 and distance -6, Enter. Click the first disc, Shift+click the two copies, right click > Repeat > Mirror copy, type 0, Enter.
- **Expected:** SolidWorks / Fusion / Onshape: Linear Pattern and Mirror take features (the hole), and a pattern can be mirrored. They appear as one row in the tree with editable count and spacing.
- **What happened:** (a) Clear refusal: 'A repeat copies whole bodies, and a hole is not one: a row of holes is made with the Fastener tool'. (b) The sketch repeat works, but the mirror says 'D/e_045.k is already repeated by another repeat or is a copy' (an internal id, capitalised) and stays open. One Enter on three selected discs makes three separate 'Extrude 10 mm' rows; the repeat itself has no History row, and I found no way to change its count or spacing afterwards (clicking a copy offers only a diameter measurement; deleting one copy leaves a red step 'A part of this step is gone').
- **Evidence:** c12.mjs, c13.mjs, c15.mjs, c45.mjs, c46.mjs; c13a.png, c14c.png
- **Second tester:** (b) v14.mjs on D.cad.json: Ø4 circle on the base top, Exit, right click > Repeat > Line repeat, 3 copies at 6: works, no History row for the repeat (list ends at 'Sketch 5'). Three picked + Repeat > Mirror copy, 0, Enter: 'D/e_045.c is already repeated by another repeat or is a copy', op stays open (my picks were the centre points, hence .c not .k; same message from app/src/operation/repeat.ts:129). (a) Not replayed in a page: the hole wall was not visible from the file's saved view; the refusal text is in app/src/interaction/operations.ts:651, so the audit's 'ignored without a word' is out of date. Editing count/spacing afterwards and the three separate Extrude rows not replayed. Factual core stands: no feature-level pattern/mirror.
- **Where (sure, size M):** app/src/operation/repeat.ts:125-131 (addPattern: err(`${r} is already repeated by another repeat or is a copy`)); app/src/interaction/operations.ts:651 (hole refusal) and :433 (mirror); app/src/interaction/panels.ts:44-55 (rows are made from scene.steps only)
- **Cause:** A repeat of drawn parts is a PatternRecord in scene.patterns, not a step, so the History list (built from steps) has no row for it and no place to reopen its count and spacing. A mirror of drawn parts is another pattern record, and addPattern refuses any part that is already a seed or a copy of a repeat, printing the raw part ref. A hole cannot be the seed of either because repeats take only drawn figures or whole bodies.
- **Pieces:** Small mends: in addPattern (or where its error is shown) say it in words without the ref ('one of these circles is a copy made by a repeat: mirror the original, or break the repeat first'), and list sketch repeats as rows under their sketch in History with a pencil that calls the existing reopen (editPattern). Feature: mirror of a repeat (allow a pattern whose seeds are another pattern's copies, or mirror seed + repeat together) and the feature-level repeat of f360-no-feature-pattern-mirror.
- **Touches:** dec_repeat_parameters; walkthrough gaps-09; in_2684
- **Same cause as:** `f360-no-feature-pattern-mirror`
- **Existing test:** app/test/repeat.test.ts, app/test/pattern.test.ts, app/test/mirror.test.ts
- **Replay:** `prototypes/walkthrough-2026-12-12/change/` and `change-verify/`

## f360-no-feature-pattern-mirror

**Bosses cannot be patterned or mirrored: Line repeat calls the boss 'a hole' and refuses, Mirror copy takes the whole enclosure without saying so**

- **Is:** major, missing-feature, missing feature; known, still open (`gaps-09 (untouched)`); second tester: confirmed; issue `no-feature-pattern`
- **After the retry:** A boss cannot be patterned or mirrored: Line repeat calls its wall 'a hole' and refuses, and Mirror copy silently takes the whole body instead of the selected boss.
- **Steps:** Load s6.cad.json, wheel out 4 notches at (700,450), right drag (1100,300)->(1000,150). Click the boss's outer wall (683,328) (under(): b/body/c@2,8,8,2,2.5,2,23). Right click (400,600) > Repeat > Line repeat. Esc, select the boss wall again, Repeat > Mirror copy. Script f24.mjs.
- **Expected:** Fusion: Create > Pattern > Rectangular (or Mirror) with Type = Features, pick the boss and hole in the timeline, 2 x 2.
- **What happened:** Line repeat: 'A repeat copies whole bodies, and a hole is not one: a row of holes is made with the Fastener tool...' (the selection is a boss, not a hole, and the Fastener tool cannot make bosses). Mirror copy: starts at once and previews a second whole enclosure across x = 70 (f24c.png); the selected boss is ignored silently. I ended with one boss; the only route is four circles in the sketch by hand.
- **Evidence:** f24.mjs output; f24b.png, f24c.png
- **Second tester:** a16.mjs on s6: with the boss wall selected (b/body/c@2,8,8,2,2.5,2,23), Repeat > Line repeat: 'A repeat copies whole bodies, and a hole is not one: a row of holes is made with the Fastener tool...' (operations.ts:651 treats any curved body face as a hole). a14.mjs: with the same wall selected, Repeat > Mirror copy starts at once with op.parts = b/body/o and previews a second whole enclosure across X = 70 (a14_mirror.png); nothing says the boss was ignored. One more thing seen: with a nearby edge selected instead of the wall, Line repeat opened a 'Linked | Independent' bar with no refusal.
- **Where (sure, size L):** app/src/interaction/operations.ts:651 (startOpBare, linear/circular refusal); app/src/interaction/operations.ts:433-442 (startOpBare, mirror: bodyPart/objectOf); app/src/interaction/pattern.ts:22 (patternStart)
- **Cause:** A repeat or mirror knows only two things to copy: a drawn figure or a whole body. Line 651 refuses any selection made only of curved body faces with the fixed 'a hole is not one' sentence (it never looks at curved.convex, so a boss wall is called a hole); the mirror branch has no such check and takes objectOf(the face) = the whole body, treating a single flat face as the mirror plane only.
- **Pieces:** Feature needs: (1) a way to name a feature = the steps that made it (extrude/cut + its rounds) from a picked face (faceEdit/figureBehindFace already map a face to its step and sketch circle); (2) a pattern/mirror step that re-runs those steps at placements (operation/repeat.ts placements(), the 'pattern' step and graph.ts already do this for whole bodies; sketch-figure repeats exist as PatternRecord); (3) a History row with count/spacing. Small mends meanwhile: at 651 use curved.convex to say 'boss' vs 'hole', and give Mirror the same refusal instead of silently mirroring the body.
- **Touches:** dec_repeat_parameters, dec_path_repeat (gaps-09 in the walkthrough record); needs a new accepted entry before production code
- **Existing test:** app/test/repeat.test.ts, app/test/mirror.test.ts
- **Replay:** `prototypes/walkthrough-2026-12-12/f360/` and `f360-verify/`

## multi-assembly-vocabulary-gaps

**What an assembly user looks for and does not find: insert component, a mates list, face-to-face mates that stay square, patterns of mated parts, exploded view, isolate, bolts**

- **Is:** major, missing-feature, missing feature; known, still open (`bodies-18 (gap-product-decision); dec_body_alignment; q_copies_linked_or_independent`); second tester: opinion-stands
- **After the retry:** Missing for assembly work: insert component, a mates list, patterns of mated parts, exploded view, isolate, bolts, and alignment bubbles for two whole bodies; the Touching / Same axis wording itself is a recorded choice.
- **Steps:** Whole session on asm4.cad.json: ring > Models (Gears, Bearings, Drives, Wheels/shafts), Shape > Fabricate > Fastener tool, Move > Align / Play / Link joints / Pivot / Glue, Constraints ring, View ring (f3.mjs, n1.mjs, d1.mjs).
- **Expected:** Insert Component / New Component, Mate (coincident, concentric, distance, angle) with a Mates folder, Linear / Circular Component Pattern and Mirror Components that keep instances, Interference Detection, Exploded View, Isolate, Toolbox hardware.
- **What happened:** A second part is made by sketching elsewhere and extruding (anything sketched on the plate fuses with it, so a post cannot be modelled in place). The words are Touching / Level with it / Same axis / Together / Middle to middle / Centred plus a padlock, not mates; the ring's Constraints bubbles (Coincident, Concentric) are bare one-word tooltips. Two whole bodies selected get no alignment bubbles at all (only face/edge pairs do; the body-level rows are in the Align tool only). The Fastener tool makes holes (clearance, countersunk, tapped; it would have made my two 8 mm holes as 'Clearance hole M8'), not bolts; Models has gears and bearings only. No exploded view, isolate, transparency, per-body colour, suppress. Mirror copy and Path repeat were not exercised.
- **Evidence:** f3.mjs ring listing; n1.mjs Fastener panel text; d1.mjs 'bar+plate' selection with empty offers; screenshot d1a.png.
- **Second tester:** Facts checked (t15.mjs ring listings and grep of app/src): the rings hold Models = Gears, Bearings, Drives, Wheels/shafts (no bolts/screws); Move = Move, Rotate, Align, Play, Link joints, Pivot, Glue; View = Cross section, Normal to, Wireframe, Hide body, All constraints, Show cuts, Tape measure, Game mode, Hide axes and planes, Groups; Repeat = Copy, Paste, Mirror copy, Line/Round/Path repeat, Make independent. No exploded view, isolate, per-body transparency, suppress or interference command in any ring, and no 'explod', 'isolate', 'suppress', 'interferen' strings in app/src. Two whole bodies selected (bar + plate) produce no alignment bubbles at all, only 'Group (2 bodys)' (t15.mjs). No mates list in History (t6/t7). The alignment vocabulary (Touching / Level with it / Same axis / Centred + padlock) is a recorded choice (dec_body_alignment), so that part is by-design friction; the rest is the open product gap bodies-18. Fastener panel contents and 'sketch on the plate fuses' were not replayed.
- **Where (sure, size L):** app/src/interaction/control/pointer.ts:193 and the other ring lists near it (LEAVES / categories); app/src/interaction/frame.ts:587-588 (bodyAligns only when s.alignBodies, i.e. from the Align tool); app/src/interaction/suggest.ts:556-584 (bodyAlignOffers); app/src/operation/aligntable.ts:119-125 (BODY_ROWS)
- **Cause:** The rings hold no item for inserting a part file as a component, a mates list, exploded view, isolate or bolts, and no such strings exist in app/src. Two whole bodies selected get no alignment bubbles because the body rows are offered only when alignBodies is set by choosing Move > Align.
- **Pieces:** Feature pieces and what exists: (1) bubbles for two selected bodies: drop the s.alignBodies condition at frame.ts:587 when the selection is only bodies (rows and offers exist); (2) a mates list: a 'Mates' group in the Constraints panel from mateStatus (panel 'constraints' and mateAnnotations exist); (3) isolate / transparency: hideBodies exists (control/bodies.ts), isolate = hide all but the selection; (4) insert component: Import of STEP/BREP/project exists (importfile.ts), needs 'insert as a body, placed by a click'; (5) patterns of mated parts: body repeats exist, mates are not copied; (6) exploded view and bolts: nothing exists (Fastener tool makes holes only; Models has gears and bearings).
- **Touches:** dec_body_alignment, dec_body_mates, dec_parts_insert, dec_hidden_bodies; walkthrough bodies-18; dec_scope_real_cad for whether assemblies are in scope
- **Existing test:** app/test/hiddenbodies.test.ts, app/test/suggestmates.test.ts
- **Replay:** `prototypes/walkthrough-2026-12-12/multi/` and `multi-verify/`

## multi-base-part-cannot-move-with-mates

**Moving the base plate is refused once posts are locked to it; the only offer is 'Delete constraints to proceed'**

- **Is:** major, migration-friction, owner decides first; a recorded choice that still trips (`dec_body_mates (in_345: only the selected bodies move, mated or not)`); second tester: by-design
- **After the retry:** Moving a base plate with posts locked to it is refused and the only offer is 'Delete constraints to proceed'; mated bodies not following is the human's direction (in_345), and the message does not say to select them too.
- **Steps:** Open asm4.cad.json (the finished assembly: two posts locked 'Same axis' to the plate's holes). Double-click the plate (world 50,50,8). Press M, type 30, Enter. Script h3.mjs.
- **Expected:** SolidWorks: dragging / moving a part drags what is mated to it (or the base is Fixed and says '(f)'). Fusion: joined components follow, or a grounded part says it is grounded. I expect the posts to come along, or a sentence telling me how to take them along.
- **What happened:** Red message 'the mates of this body leave it nowhere to go that way' and a 'Delete constraints to proceed' button. Nothing says that selecting the mated bodies too makes them move together (Select > All bodies, M, 30, Enter does move all four and the locks hold: s2.mjs). A newcomer's only visible way forward destroys both mates.
- **Evidence:** h3.mjs output: 'plate X+30: ... #15 [0,0,0..100,60,8] ... msg=the mates of this body leave it nowhere to go that way', bar text 'Delete constraints to proceed'. s2.mjs: 'all M 30: #15 [30,0,0..130,60,8] ; #25 [44,..] ; #28 [104,..] ; #44 [30,..]'. Screenshot h3b.png.
- **Second tester:** Reproduced (t6.mjs, asm4.cad.json): double-click plate, M, 30, Enter: nothing moves, red 'the mates of this body leave it nowhere to go that way' and the only button is 'Delete constraints to proceed'. This follows the human's recorded direction in_345 (mated bodies do not follow; select them too). It is by design but an incoming SolidWorks/Fusion user will trip: the message never says 'select the mated bodies too to move them together', and the single visible way forward destroys the mates. The friction report is fair as a wording/offer gap, not a behaviour bug. I did not replay the Select > All bodies workaround.
- **Where (sure, size S):** app/src/interaction/runop.ts:62-68 and app/src/interaction/session.ts:317-321 (message 'the mates of this body leave it nowhere to go that way' + conflict); app/src/interaction/frame.ts:701 (button 'Delete constraints to proceed')
- **Cause:** Only the selected bodies move (in_345); when the standing mates leave the selected body no room, heldCommand returns an empty batch and the one refusal rule answers with the fixed sentence and the delete-and-proceed button (in_366, in_596). Nothing in the text or the offer mentions the mated bodies.
- **Question:** Question for the owner: when a body is held by mates to bodies that are not selected, should the refusal (a) only gain the words 'select the bodies mated to it too (or Select > All bodies) to move them together', (b) also offer a second button 'Move the mated bodies with it' that reruns the move with the mated group selected, or (c) should mated bodies follow by default after all (reversing in_345)? (a) is a one-line change at runop.ts:68 / session.ts:320.
- **Touches:** dec_body_mates (in_345 only the selected bodies move; in_366 / in_596 the one refusal rule); inv_constraint_uniformity
- **Existing test:** app/test/mate.test.ts, app/test/mateconflict.test.ts, app/test/refusal.test.ts
- **Replay:** `prototypes/walkthrough-2026-12-12/multi/` and `multi-verify/`

## multi-copy-face-edit-changes-original

**A size typed on the face of a pasted or 'independent' copy changes the original body, not the copy**

- **Is:** major, bug, mend; new; second tester: confirmed
- **After the retry:** A size typed on a face of a pasted or 'independent' copy changes the original body instead of the copy, with no message.
- **Steps:** A) Open asm2.cad.json (plate, post, and a Ctrl+C/Ctrl+V copy of the post, each locked 'Same axis' to a hole; made by c2.mjs). Click the top face of the pasted post (world 80,30,48). Type 30, Enter. Script g1.mjs. B) Open rep.cad.json (post + linked linear repeat of 3). Double-click a copy, right-click empty > Repeat > Make independent. Click the top face of the middle copy (30,-30,40), type 20, Enter. Script r9.mjs (first seen in r8.mjs).
- **Expected:** The copy is announced as 'a copy of its own: it does not follow the original' and History says '(independent)'. Either the face I picked changes (the copy gets shorter) or I am told this body has no editable size. The original must not change.
- **What happened:** The 'Size' field appears over the copy I clicked, but the preview and the result shorten the ORIGINAL: A) original post goes from z 8..48 to 8..38 (volume 4523.9 to 3392.9), the pasted copy stays 8..48. B) original goes 40 to 20 tall, the clicked copy stays 40; History row of the original changes to 'Body 2 · Extrude 20 mm'. No message.
- **Evidence:** g1.mjs output 'pasted copy top typed 30: #25 [14,24,8..26,36,38] v=3392.9 ; #28 [74,24,8..86,36,48]'; r9.mjs output 'copy top typed 20: #25 [..,20] v=2261.9 ; #26 [..,40]'. Screenshot r9b.png shows the Size 20 field on the middle post while the far (original) post is the one drawn shortened.
- **Second tester:** Both halves reproduced. A (t2.mjs, asm2.cad.json): clicked top face of the pasted post at (80,30,48), selection was that face, typed 30 Enter: original b/x_s_025 went z 8..48 > 8..38 (v 4523.9 > 3392.9), the pasted copy stayed 8..48; History row of the original became 'Body 2 · Extrude 30 mm'. B (t3.mjs, rep.cad.json after Make independent): top face of the middle copy, typed 20 Enter: original went 40 > 20 tall (v 2261.9), the clicked copy unchanged. No message in either. Silent edit of a different body than the one picked; I would rate it at least major (arguably blocker for anyone relying on 'independent').
- **Where (sure, size M):** app/src/interaction/faceedit.ts:60-91 (endOfExtrusion), reached from :305-316 (faceEdit) and app/src/interaction/operations.ts:597-598 (pushpull start, inOrder at :883-889)
- **Cause:** endOfExtrusion matches a face to an extrude step only by geometry: the face's plane is parallel to the sketch plane and lies at plane + depth. For a single-figure extrude there is no check that the face belongs to the body that step made (no footprint test, no bodyOfPart test). A frozen copy's top face is coplanar with the original's, so the edit is the original's depth; inOrder does not stop it because the import step 'made a body of its own'.
- **Mend:** In faceEdit (covering endOfExtrusion, endOfPrism, sideOfSketch, wallOfCircle) return null when the face's body (bodyOfPart) is not the body the step made or was fused into; at the least return null for a face whose body id is x_<import step> so the pull becomes a pushPull step of its own on the copy. Also apply the multi-figure footprint test (lines 85-86) to the single-figure case.
- **Touches:** q_copies_linked_or_independent (independent copies 'pushed, pulled ... like any body'); dec_independent_bodies
- **Existing test:** app/test/independent.test.ts, app/test/pullface.test.ts, app/test/perbody.test.ts
- **Replay:** `prototypes/walkthrough-2026-12-12/multi/` and `multi-verify/`

## multi-glue-does-not-hold-for-move

**'3 bodies glued: they move as one', then Move on one of them moves only that one**

- **Is:** major, migration-friction, owner decides first; a recorded choice that still trips (`dec_glue ('Not built: dragging or moving a glued body does not yet carry the others (only motion does)')`); second tester: by-design
- **After the retry:** Glue says '3 bodies glued: they move as one' but Move on one moves only that one and Glue is listed nowhere; the decision records Move carrying glued bodies as not built (glue is for Play motion).
- **Steps:** Open asm4.cad.json. Double-click the bar (50,30,56), Shift+click post 1 (20,30,15) and post 2 (80,30,15): three bodies selected. Right-click empty > Move > Glue. Esc, click empty. Double-click the bar, M, Tab, Tab, type 10, Enter (script n2.mjs); or M, 15, Enter for X (n3.mjs).
- **Expected:** Glue reads like a rigid group / Fusion 'Rigid Group' / SolidWorks Lock mate: after it the three move together, as the message promises.
- **What happened:** Message '3 bodies glued: they move as one'. The Move then lifts only the bar (z 48..56 to 58..66; in n3 x 0..100 to 15..115); both posts stay, no message, the 'glue' is silently broken apart. Glue is also not listed or marked anywhere (History, Bodies list, view).
- **Evidence:** n2.mjs: 'bar Z+10: #25 [14,24,8..26,36,48] ; #28 [74,..48] ; #44 [0,24,58..100,36,66] msg=null'; n3.mjs: '#44 [15,24,48..115,36,56]'. Screenshots n2a.png, n2b.png.
- **Second tester:** Reproduced (t7.mjs): three bodies selected, Move > Glue says '3 bodies glued: they move as one'; then bar alone M 15 Enter moved only the bar (x 0..100 > 15..115), posts stayed, no message; History shows no Glue row. The decision records exactly this as not built (glue is for Play motion only). Still hurts: the on-screen sentence 'they move as one' promises what Move does not do; the message should say 'in motion (Play)' or Move should carry them.
- **Where (sure, size S):** app/src/interaction/control/motion.ts:144-150 (doGlue: message '<n> bodies glued: they move as one'); app/src/operation/glue.ts:1; app/src/interaction/motion.ts (withGlue, the only reader)
- **Cause:** Glue is a list in the scene that only Play motion reads (withGlue); Move, drags and the History/Bodies panels never look at it. The message drops the 'when played' that the code comment itself has.
- **Question:** Question for the owner: should Move and drags of one glued body carry the group (the decision lists this as not built: startOp for move/rotate would expand op.parts by the glue group, as several selected bodies already move together at operations.ts:691-698), and should glue be shown (a mark in the Bodies list, an Unglue row)? Until answered, the one-line mend is the message: '... glued: they move as one when played (Move > Play); Move still moves only what is selected'.
- **Touches:** dec_glue ('Not built: dragging or moving a glued body does not yet carry the others; a glued group is not drawn or listed')
- **Existing test:** app/test/booleans.test.ts and app/test/modeltool.test.ts mention glue; app/test/motion.test.ts
- **Replay:** `prototypes/walkthrough-2026-12-12/multi/` and `multi-verify/`

## multi-independent-repeat-copy-cannot-be-deleted

**Delete on one copy of an Independent repeat does nothing, says nothing, and still adds an undo step each press**

- **Is:** major, bug, mend; new; second tester: confirmed
- **After the retry:** Delete on one copy of an Independent repeat does nothing and says nothing yet records an undo step each press; the bin in History > Bodies was not tried.
- **Steps:** Open pp.cad.json. Double-click the post (-30,-30,25). Right-click empty > Repeat > Round repeat. Click 'Independent' on the bottom bar, Enter (3 copies appear). Esc, click empty space. Double-click one copy (e.g. world 6,-30,30). Press Delete. Press Delete again. Scripts k2.mjs, k3.mjs (three presses over two runs, same every time).
- **Expected:** As deleting or suppressing one pattern instance / one copied component: that body goes (the bar told me 'they do not follow the original' and they 'stand alone'). Or a refusal that says why.
- **What happened:** Body count stays 5, no message, the body stays selected, and the history counter goes 16 > 17 > 18 (each press is a recorded change that does nothing, so Ctrl+Z later 'undoes' invisible steps). The same copy can be moved on its own (M, 10, Enter moved only that copy), so it is treated as a body for Move but not for Delete. The trash icon in History > Bodies was not tried.
- **Evidence:** k3.mjs output: 'Delete copy: 5 ... hist=17/17', 'Delete again: 5 ... hist=18/18', then 'move copy X10: #27.1 [10,-36,0..22,-24,40]'. Screenshot k3a.png.
- **Second tester:** t4.mjs on pp.cad.json: Round repeat (n=4), Independent, Enter gave 5 bodies. Double-clicked one copy (selection b/x_s_027.2/o), Delete: still 5 bodies, no message, body still selected, hist 16>17; Delete again: 5 bodies, hist 18. Addition: the History > Bodies list does show a per-row trash titled 'Delete this body (with the steps and sketches that made it)' (not exercised), so a route may exist there, but the Delete key is a silent no-op that still records a step.
- **Where (sure, size M):** app/src/interaction/actions.ts:295 ('mine') and :310-341 (the delete command of a whole body); app/src/interaction/control/modal.ts:917 (doDelete runs it)
- **Cause:** The steps to remove are those with st.id === id.replace(/^x_/, ''); a copy of an Independent repeat has the id x_<step>.<k> (one import step with 'places' makes all copies), which equals no step id, and the only per-part skip is for 'regions' combines. The command is an empty batch, which run() records as a change, so the history grows and nothing happens.
- **Mend:** For a body x_<s>.<k> whose step s is an import with 'places', emit setStepParams with a 'skip' list (as the regions combine does at actions.ts:304-308) and honour it in compiler/graph.ts:587-592 (import op) / the kernel's places loop; remove the whole step when every place is skipped. In doDelete refuse with a sentence when the command is an empty batch instead of running it.
- **Touches:** q_copies_linked_or_independent (in_2685, in_2686: copies stand alone)
- **Existing test:** app/test/independent.test.ts, app/test/combinedelete.test.ts
- **Replay:** `prototypes/walkthrough-2026-12-12/multi/` and `multi-verify/`

## multi-repeat-typed-number-moves-seed

**Line repeat: typing the spacing and Enter moves the original body instead; the pattern then applies at the default 15 mm**

- **Is:** major, bug, mend; new; second tester: confirmed; issue `repeat-typed-number-goes-elsewhere`
- **After the retry:** In Line repeat a typed spacing turns into a Move of the original body and the repeat then applies at the default 15 mm; the number only reaches the spacing after its field is clicked.
- **Steps:** 1400x900. Open /, Ctrl+O the file pp.cad.json (plate + one 12 mm post at -36..-24,-36..-24,0..40; made by b5.mjs). Double-click the post (world -30,-30,25). Right-click empty space (1150,300) > Repeat > Line repeat. Two fields show: 'X× 2' and 'Δ 15'. Type 60, Enter. Then Enter again. Script r4.mjs (re-run of r2.mjs/r3.mjs, same result each time).
- **Expected:** As SolidWorks Linear Component Pattern / Fusion Rectangular Pattern: a number typed while the pattern is open is the spacing (or goes to the highlighted field); Enter makes 2 instances 60 mm apart. The seed never moves.
- **What happened:** On the first digit the bottom bar turns into the Move tool (move icon, 'Move X (mm)' field), the repeat's two fields vanish, and the preview already shows the post shifted. Enter moves the ORIGINAL post 60 mm in X (bbox -36..-24 becomes 24..36), History gets a 'Move' row, and the repeat bar comes back still at 15. The second Enter makes 'Linear repeat (linked)' with the copy 15 mm away (39..51), overlapping nothing I asked for. No message at any point. On a post with a coaxial lock (ax.cad.json, r3.mjs) the same keystrokes give the red 'the mates of this body leave it nowhere to go that way' plus a 'Delete constraint to proceed' button, which would delete the mate to perform a move I never asked for. The spacing only works by clicking the Δ field first (r5.mjs: 60, count 3 gave copies at 24..36 and 84..96, correct).
- **Evidence:** r4.mjs output: after Enter '2 bodies, post [24,-36,0..36,-24,40] hist=14'; after Enter 2 '3 bodies, copy [39,-36,0..51,-24,40]', History '... | Move | Body 3 · Linear repeat (linked)'. Screenshots r4a.png (repeat open), r4b.png (Move field '60', body already moved), r3a.png (refusal on mated body).
- **Second tester:** Replayed on a fresh page (multi-verify/t1.mjs, pp.cad.json): double-click post, Repeat > Line repeat shows fields '2' and '15'. Typing 60 replaced both fields with a single field '60' and the Linked/Independent choices vanished; Enter moved the ORIGINAL post from x -36..-24 to 24..36 (hist 13>14), the repeat fields came back at 2 / 15; second Enter made the copy at 39..51. History ends '... | Move | Body 3 · Linear repeat (linked)'. No message. Clicking the 15 field first and typing 60 does go into the field (t12.mjs). Nothing in docs/decisions makes this intended (dec_interaction_spec repeat section says nothing of a typed number becoming a Move). The mated-body variant (red refusal + 'Delete constraint') was not replayed.
- **Where (sure, size S):** app/src/interaction/control/modal.ts:375-387 (doTyped digit branch, no s.repeat test) before :388; mated variant: app/src/interaction/runop.ts:62-68
- **Cause:** With a repeat open and the body still selected, a digit goes into the branch for 'a handle is showing for the selection' (autoOp of a selected body = Move) because the condition does not exclude s.repeat; the repeat's own line ('a repeat takes its numbers in its bubbles') is only reached afterwards. Enter then applies the Move of the original and the repeat, still open, applies next at its default spacing.
- **Mend:** Add '&& !s.repeat' at modal.ts:375 and send digits to the repeat's chosen field (s.repeat.chosen is 'cnt:x' at start; spacing is the natural target for a body: pat[2*along+1]) through the doEntry path at modal.ts:510-516.
- **Touches:** dec_typed_number_goes_where_it_is_aimed; in_244 ('a repeat takes its numbers in its bubbles')
- **Same cause as:** `onshape-sketch-round-repeat-typed-count-extrudes`
- **Existing test:** app/test/repeat.test.ts, app/test/linear.test.ts
- **Replay:** `prototypes/walkthrough-2026-12-12/multi/` and `multi-verify/`

## onshape-no-hole-pattern-fastener-refuses-round-face

**A hole cannot be patterned, and the Fastener tool the message sends you to refuses a round flange face**

- **Is:** major, missing-feature, missing feature; known, still open (`gaps-09`); second tester: confirmed; issue `no-feature-pattern`
- **After the retry:** A hole cannot be patterned: Round repeat refuses and points to the Fastener tool without saying where it is, and that tool refuses a ring-shaped face bounded by two circles.
- **Steps:** Flange with one 9 mm hole cut at r 34 (recipe R, then top view, circle 9 on the disc face at (1104,450), Esc, type -10, Enter). Right-drag (300,700)->(300,600), click the hole wall (about (1025,460)), right click (200,300) > Repeat > Round repeat. Then: top view, click the disc face (1104,450), right click (200,300) > Shape > Fabricate > Fastener tool.
- **Expected:** Onshape: Circular pattern > Feature pattern, pick the hole feature and the axis, 6. Or a Hole feature placed on sketch points.
- **What happened:** Round repeat now says 'A repeat copies whole bodies, and a hole is not one: a row of holes is made with the Fastener tool (select the face, then Fastener tool, and set the rows)'. That is clearer than yesterday's silence, but it does not say the tool is under Shape > Fabricate. The Fastener panel on the disc's annular face then shows in red 'the face has no straight or curved edges to follow' (the face is bounded by two circles) and offers only rows along edges, sizes M3 to M8. The only route left is the sketch pattern of onshape-sketch-round-repeat-centre-hidden, which leaves six separate cut steps in History.
- **Evidence:** f25.mjs (message), f27-a.png (red refusal on the annular face).
- **Second tester:** Own replay (v16.mjs, v7.mjs). Hole wall (b/body/c@...) selected + Repeat > Round repeat: 'A repeat copies whole bodies, and a hole is not one: a row of holes is made with the Fastener tool (select the face, then Fastener tool, and set the rows)' (text is operations.ts:651; it does not say Shape > Fabricate). Fastener tool on the annular disc face f@0,0,1,10: red 'the face has no straight or curved edges to follow', sizes M3..M8, rows along edges only (screenshot v7-fast.png). Extra seen: clicking the flat top face instead of the wall and choosing Round repeat silently starts a whole-body repeat (Linked/Independent).
- **Where (sure, size M):** app/src/interaction/operations.ts:651 (refusal text); app/src/operation/pathmaps.ts:84-86 (readFaceOutline)
- **Cause:** The refusal sentence names the Fastener tool but not its place (Shape > Fabricate). readFaceOutline keeps only boundary lines with p.a !== p.b; a whole circular rim is one closed edge whose two ends are the same corner, so a face bounded only by circles has no lines left and returns 'the face has no straight or curved edges to follow'.
- **Pieces:** Feature pieces: accept a closed circular edge (a === b with .circle) in readFaceOutline as a closed loop of two arcs, so rows can follow a round face's outline (that gives a bolt circle with the existing row code in holerows.ts / fasteners.ts); add 'Shape > Fabricate > Fastener tool' to the sentence at 651; a true hole pattern is the feature-repeat of f360-no-feature-pattern-mirror. Also the extra seen: a flat face selected + Round repeat silently repeats the whole body (line 658, bodyPart from a face).
- **Touches:** dec_parts_tool, dec_path_repeat
- **Same cause as:** `f360-no-feature-pattern-mirror`
- **Existing test:** app/test/pathholes.test.ts, app/test/fasteners.test.ts
- **Replay:** `prototypes/walkthrough-2026-12-12/onshape/` and `onshape-verify/`

## onshape-sketch-round-repeat-centre-hidden

**Circular pattern in a sketch: the centre starts beside the figure, clicking or dragging does not move it, and the way that works is four undiscoverable steps**

- **Is:** major, ux, mend; new; second tester: confirmed
- **After the retry:** A sketch Round repeat starts with its centre beside the figure and no prompt, a click on the origin or a drag of the orb does not move it, and the working route is four undiscoverable steps; the 360 field is only just clipped by the window edge.
- **Steps:** Same start as onshape-sketch-round-repeat-typed-count-extrudes up to Round repeat. (a) Click the origin (700,450), then Enter. (b) Instead: drag the orb (1264,450) to (702,451). (c) The way that works: click the orb (1264,450) (bar says 'Orient the mover'), click the origin (700,450), move the mouse away, Enter, click the 'n' field (now about (985,491)), Ctrl+A, 6, Enter.
- **Expected:** Onshape circular pattern: pick the axis or centre point, type the count. Here at least: a prompt saying how to set the centre, a click on a point moving it (the Revolve prompt says exactly that), and the count typed directly.
- **What happened:** The centre defaults to a point 13.5 mm to the right of the circle, with 4 copies; no prompt says how to move it. (a) selects the origin (and shows Sketch 1's '10' dimension bubble); Enter then applies 4 copies about the wrong point, three of them off the flange. (b) the drag does nothing. Only (c) gives six circles on the bolt circle (pattern params [6,360,2,0,0,0]). The '360' field is clipped by the right edge of the window at the default position.
- **Evidence:** f28-a.png (default centre, clipped field), f29-a.png and f29-c.png (wrong result), f32-b.png (Orient the mover), f33.mjs output.
- **Second tester:** Own replay (v5.mjs a / b, v6.mjs). Default centre is at x=47.48 (13.5 mm right of the circle), 4 copies; the bar shows only icons (the only words are in a tooltip 'Circular repeat: Enter or a right click applies, Esc cancels'). (a) click on origin selects w/O and shows Sketch 1's '10' bubble; Enter applies 4 copies about the default point (screenshot v5-a2.png: three copies off the flange). (b) dragging the orb (1264,450)->(702,451) changes nothing. (c) click orb ('Orient the mover'), click origin, Enter, click n field (moved to 985,491), 6, Enter gives six circles. Small correction: the 360 field is only just clipped (its degree sign sits on the window edge at x about 1385), and one of the four preview circles is also off the right edge.
- **Where (sure, size M):** app/src/interaction/pattern.ts:53-55 (patternStart, circular start); app/src/interaction/control/modal.ts:1235-1249 (doRepeatBegin: message null); app/src/interaction/control/handles.ts:277-280 (repeat drag) and :254; app/src/interaction/entry.ts:147-163 (repeatEntries, circular: at = centre + right*L*1.35); app/src/interaction/control/modal.ts:512 (movePivot only from a typed pivot field or orient mode)
- **Cause:** The pivot starts at mid + 1.5 x the figure's X extent (13.5 mm for a 9 mm circle), doRepeatBegin sets no message, and the n/degrees chip is placed 1.35 gizmo lengths to the right of that pivot, so it runs to the window edge. A click on a point with a repeat open is an ordinary selection; the pivot only moves through the orient mode (click the orb, then a point) or a typed pivot coordinate. A drag begun on the 'pivot' orb of a repeat becomes a repeat drag that changes no number (plausible for this last part: the drag code for id 'pivot' was not followed to the end).
- **Mend:** In doRepeatBegin (circular) set a prompt ('click a point to put the centre there; type the count'), and while a circular repeat is open make a click on a corner/origin call movePivotTo instead of selecting. Clamp the chip of repeatEntries inside the window (or put it on the left when the right is off-screen). Optionally start the pivot at the world origin when it lies on the figure's plane.
- **Touches:** dec_mover_orb_spec / in_2190 (the orb is placed by clicking, a drag on it turns the view); in_384
- **Existing test:** app/test/repeat.test.ts, app/test/orient.test.ts
- **Replay:** `prototypes/walkthrough-2026-12-12/onshape/` and `onshape-verify/`

## onshape-sketch-round-repeat-typed-count-extrudes

**Sketch Round repeat: typing the number of copies + Enter extrudes the circle by that many mm and leaves the repeat tool on screen**

- **Is:** major, bug, mend; new (`bodies-10`); second tester: confirmed; issue `repeat-typed-number-goes-elsewhere`
- **After the retry:** In a sketch Round repeat a typed number does not go to the tool's count field: it extrudes the circle by that many mm and leaves the repeat's fields on screen.
- **Steps:** After recipe R: Esc, click blank (200,700), press Z (top view). Click the disc face at (1104,450), press C, click (1104,450), move to (1144,450), type 9, Enter, Esc (the circle is selected, bar says Sketch 2). Right click (200,300) > Repeat > Round repeat (fields 'n 4' and '360' appear at about (1299,491)). Type 6, Enter.
- **Expected:** The typed number goes to the field the tool shows (Number of copies), as it does for the other tools (dec_typed_number_goes_where_it_is_aimed); Enter applies 6 copies.
- **What happened:** A separate number field appears at the bottom (690,860) with 6; Enter adds 'extrude depth 6 mode add' of the circle: a 6 mm boss on the flange (volume 74612.83 -> 74994.53). The sketch is hidden, but the repeat gizmo, its 'n 4 / 360' fields and the check/cross buttons stay drawn. Reproduced twice (f30, f31).
- **Evidence:** f31.mjs output (last command addStep extrude depth 6 mode add; inputs before Enter: 6 @690,860); f30-b.png shows the stale repeat gizmo with the 'Sketch hidden after extrude' toast.
- **Second tester:** Own replay (v5.mjs six): circle 9 on the disc face, Repeat > Round repeat shows fields n=4 and 360 at (1299,491)/(1359,491). Typing 6 puts it in a separate box at (690,860); Enter adds extrude depth 6 mode add of the circle (volume 74612.83 -> 74994.53), toast 'Sketch hidden after extrude', and the n/360 fields are still on screen afterwards (inputs still listed). Not covered by dec_typed_number_goes_where_it_is_aimed (its 4 rules name fillet, fastener, move arrows, several bodies).
- **Where (sure, size S):** app/src/interaction/control/modal.ts:375-387 (doTyped, the '!s.op && !s.tool && !s.picking && !s.awaiting' digit branch) before :388 ('s.repeat && !s.op')
- **Cause:** The digit branch that turns a typed number into the selection's auto handle (autoOp: extrude for a drawn face, move for a body) does not test s.repeat, and it runs before the line that says a repeat takes its numbers in its bubbles. So with a repeat open a digit opens Extrude on the still-selected circle; Enter applies it while s.repeat stays set, which is why the n/360 fields remain drawn.
- **Mend:** Add '&& !s.repeat' to the condition at modal.ts:375, and in the 's.repeat && !s.op' line route digits to the repeat's field (count: pat[0] for circular, the chosen cnt/lin field for linear) through the same path doEntry uses at modal.ts:510-516.
- **Touches:** dec_typed_number_goes_where_it_is_aimed (its four rules do not name repeats; adding a fifth is the owner's)
- **Same cause as:** `multi-repeat-typed-number-moves-seed`
- **Existing test:** app/test/repeat.test.ts, app/test/pattern.test.ts
- **Replay:** `prototypes/walkthrough-2026-12-12/onshape/` and `onshape-verify/`

## print-direct-drag-habits-do-nothing

**Tinkercad habits on a body all miss: left-drag orbits, arrow keys tilt the view, Ctrl+D does nothing, a click picks a face not the body**

- **Is:** major, migration-friction, owner decides first; a recorded choice that still trips (`bodies-08 (partly-fixed), firstrun-14 (arrows tilt the view), dec_keys_and_pushthrough_2026_12_12`); second tester: by-design
- **After the retry:** Tinkercad habits miss: a left drag on a body orbits, arrow keys turn the view and a click picks a face, all recorded choices; outside any decision, Ctrl+D is silent and a pasted copy is left unselected.
- **Steps:** Any page with a body (e.g. after importing cube20_ascii.stl). 1) Press on the body at 800,450 and drag to 1000,560. 2) Click the body, press ArrowRight. 3) Press Ctrl+D. 4) Double-click the body, Ctrl+C, Ctrl+V.
- **Expected:** Tinkercad / Shapr3D: drag moves the body on the workplane; arrow keys nudge it by a grid step; Ctrl+D duplicates in place and leaves the copy selected.
- **What happened:** 1) The camera orbits (azimuth/elevation change), the body does not move. 2) The camera tilts. 3) Nothing, no message. 4) Works: 'Copied: Ctrl+V puts a copy of the body beside it' and a copy lands 5 mm beside it, but the copy is not selected afterwards (selection []), so it cannot be moved straight away. The app's way to move is double-click (body) then drag one of three arrows or type; no free drag on the ground was found.
- **Evidence:** p12b.png (view turned after body drag), p25a.png (paste); model() camera before/after
- **Second tester:** All four facts replayed on ?demo=box (a2.mjs): left-drag on the body turns the camera (az 0.79 -> -0.39, el 0.5 -> 1.09), body unchanged; ArrowRight turns the view (az -0.39 -> -0.31); Ctrl+D does nothing and says nothing (no binding found in app/src); double-click, Ctrl+C, Ctrl+V works ('Pasted a copy of its own...') and the selection afterwards is []. The first three are recorded choices (no free drag of a body, arrows drive the view, click = face / double click = body). Still friction for a Tinkercad user. The paste leaving nothing selected and Ctrl+D being silent are not covered by any decision I found and are worth fixing on their own.
- **Where (sure, size S):** app/src/interaction/controller.ts:393-397 (arrow keys orbit); app/src/interaction/control/pointer.ts:876-915 (doClickSelect: one click = part, two = body); app/src/shared/settings.ts:42-45 (keys: no duplicate / mod+d); app/src/main.ts:692-701 (pasteBodiesFlow: selection r.fresh)
- **Cause:** Left drag on a body orbiting, arrows turning the view and click = face are coded on purpose (in_2020, in_2672, in_1387). Ctrl+D has no entry in the keymap, so keyIntents returns nothing. The pasted copy is not selected because pasteBodiesFlow selects r.fresh, which is empty in the page (see multi-paste-works-once).
- **Question:** Question for the owner: do the three recorded choices stand for Tinkercad-style users (no free drag of a selected body, arrows = view, click = face), or should a selected body nudge with the arrows / drag on the ground? Independently of the answer, two small mends outside any decision: add duplicate: ['mod+d'] doing copy + paste, and select the pasted copy (falls out of the multi-paste-works-once mend).
- **Touches:** dec_body_alignment (in_2020 kept), dec_keys_and_pushthrough_2026_12_12 (in_2672), dec_cross_section (in_1387)
- **Same cause as:** `multi-paste-works-once`
- **Existing test:** app/test/paste.test.ts, app/test/selection.test.ts
- **Replay:** `prototypes/walkthrough-2026-12-12/print/` and `print-verify/`

## print-m-on-face-shears-body

**M (Move) after a normal click slides one face sideways and skews the imported part**

- **Is:** major, migration-friction, owner decides first; a recorded choice that still trips (`dec_direct_shape_editing`); second tester: confirmed-with-correction
- **After the retry:** M after a single click moves that face's corners and skews the part (recorded intent, dec_direct_shape_editing); Esc reverts but leaves an orange '-1' on History that nothing on screen explains.
- **Steps:** Plate project with cube20_ascii.stl imported. Click the cube's top face once (690,390 in that view), press M, drag the arrow head at 783,456 to 880,530.
- **Expected:** Tinkercad / Shapr3D: clicking a part then Move moves the part. Skewing a face is something to ask for on purpose.
- **What happened:** The top face slides sideways and the cube becomes a slanted prism. The number box by the arrow reads 0 during and after the drag. Esc reverts the shape, but the cancelled step stays as a redo and the History button gets an unexplained orange '-1' badge until the next action.
- **Evidence:** p13a.png (M with face: two arrows on the face), p13b.png (sheared cube, field '0'), p13c.png ('-1' badge)
- **Second tester:** Replayed (b2/b3): click cube top once, M, drag the in-plane arrow: the top face slides 8.4 mm and the cube becomes a slanted prism (b3_drag.png); the step is a 'reshape' of the face's four corners. Corrections: M on the face shows three arrows, not two; the box reads the live value (8.4) during the drag and falls to 0 only after release. Esc reverts and leaves cursor 5 of 6 with an orange '-1' badge on History (b3_esc.png); the badge has a tooltip ('the model is shown 1 ...') so it is not wholly unexplained, but nothing on screen says it. Moving a face's corners is the recorded intent (dec_direct_shape_editing, accepted), so the shear itself is by design; a newcomer pressing M after one click still expects the part to move.
- **Where (plausible, size S):** app/src/interaction/operations.ts:671-687 (startOpBare: move of a face = reshape of its corners); app/src/interaction/control/modal.ts:560-564 (doEscape: takeBackLast only while cursor > opBase); app/src/ui/controls.ts:65-66 (the 'behind' badge on History)
- **Cause:** M with one face selected takes the branch for 'a corner, an edge or a face of the body' and makes a reshape step that moves the face's corners (dec_direct_shape_editing). The shear is the coded intent. The '-1' badge is the history-navigation mark for a model shown one step before the end: after Esc the dragged step is left as a step to come (cursor 5 of 6) instead of being taken out of the list; which line of doEscape leaves it (opBase vs the auto op made by the drag) was not followed to the end.
- **Question:** Question for the owner: should M after a single click on a face move the whole body (as a newcomer expects) and face-shearing need an explicit ask (e.g. the face tool in the ring, or a second press), or does dec_direct_shape_editing stand as is? Separate small mend whatever the answer: Esc on a drag-made step should drop the step (truncate, as session.ts:468 does) so no redo and no badge is left.
- **Touches:** dec_direct_shape_editing; dec_history_navigation (the badge)
- **Existing test:** app/test/reshape.test.ts, app/test/escbase.test.ts, app/test/historynav.test.ts
- **Replay:** `prototypes/walkthrough-2026-12-12/print/` and `print-verify/`

## multi-paste-works-once

**Ctrl+V a second time says 'Nothing is copied', right after the copy message promised 'each next one beside the one before'**

- **Is:** minor, bug, mend; recorded as fixed, still seen (`bodies-04 (audit: fixed, dec_bodies_minors_2026_12_12)`); second tester: confirmed
- **After the retry:** A second Ctrl+V says 'Nothing is copied' right after the copy message promised 'each next one beside the one before'; the record marks this fixed.
- **Steps:** /?demo=box, wheel out. Double-click the box (world 0,0,20). Ctrl+C, Ctrl+V, Ctrl+V, Ctrl+V. Script k1.mjs; also seen on the post in c1.mjs.
- **Expected:** Three copies in a row, as the message says and as Ctrl+V repeats in any CAD.
- **What happened:** Copy: 'Copied: Ctrl+V puts a copy of the body beside it, and each next one beside the one before'. First paste: Body 2 at 30..70. Second and third: red 'Nothing is copied: select something and press Ctrl+C', still 2 bodies. The pasted copy is also not selected (bodies-07, still open), so the next thing I do (move it into place) needs a fresh double-click.
- **Evidence:** k1.mjs output: 'paste2: 2 bodies msg=nothing is copied: select something and press Ctrl+C'. Screenshot k1a.png, c1d.png.
- **Second tester:** t11.mjs on /?demo=box: double-click box, Ctrl+C: 'Copied: Ctrl+V puts a copy of the body beside it, and each next one beside the one before'. Paste 1: second body at x 30..70, 'Pasted a copy of its own: it does not follow the original', selection empty. Paste 2 and 3 (2 s apart, so not a kernel-wait race): 'nothing is copied: select something and press Ctrl+C', still 2 bodies. The record says fixed; it is not. REGRESSED-OR-NOT-FIXED stands.
- **Where (plausible, size S):** app/src/main.ts:692-701 (pasteBodiesFlow: 'clipboard: r.fresh.map(...)', 'selection: r.fresh'); app/src/interaction/frozencopy.ts:33-47 (frozenCopy: fresh = bodies not in the scene before); app/src/interaction/control/modal.ts:1207
- **Cause:** pasteBodiesFlow replaces the clipboard with r.fresh. fresh is read from the scene straight after run(), but in the page the body parts of a new step only arrive when the kernel's thread answers (session.ts:316 'outcome.kernel?.stale'; compiler/body.ts builds bodies from the kernel result), so fresh is [] there (it is filled in unit tests with the synchronous kernel). The clipboard becomes empty and the next Ctrl+V hits '!s.clipboard?.length' = 'nothing is copied'; the same empty list is why the copy is not selected and why 'Made 0 independent copies' is said. The staleness itself was inferred, not observed.
- **Mend:** In pasteBodiesFlow keep the old clipboard when r.fresh is empty and name the new body by its known id instead: the import step's id is chosen in frozenCopy (nextId), so return it and set clipboard/selection to b/x_<stepId>/o (inScene at modal.ts:1184 already resolves such a ref once the body exists). Same in frozenRepeat for the count (places.length).
- **Touches:** dec_bodies_minors_2026_12_12 (bodies-04, written as fixed: needs correcting); q_copies_linked_or_independent (in_2685)
- **Existing test:** app/test/paste.test.ts, app/test/independent.test.ts
- **Replay:** `prototypes/walkthrough-2026-12-12/multi/` and `multi-verify/`

## f360-move-arrows-no-xyz-fields

**Move shows three short arrows and no X/Y/Z fields; from above the Z and Y arrows nearly overlap, and Enter ends the Move after one axis**

- **Is:** minor, ux, mend; new (`bodies-02 (fixed), bodies-11 (partly-fixed)`); second tester: confirmed
- **After the retry:** Move shows three arrows and no X/Y/Z fields, a field appears only after an arrow is clicked, each axis is its own bare 'Move' row, and Tab after a typed number switches axis and drops the number.
- **Steps:** Load s11.cad.json. Double click the lid plate (720,474), press M. Click the Y arrow (866,538), type 60, Enter. Then the Z arrow, now at (941,326) with the Y arrow tip at about (957,310), type 25, Enter. Scripts f46.mjs, f47.mjs, f48.mjs.
- **Expected:** Fusion: Move dialog with X, Y, Z distance boxes at once, Tab between them, one OK.
- **What happened:** A field ('Move along Y (mm)') appears only after an arrow is clicked; each axis is its own Move step in History. With the lid moved inside the box footprint its highlight is drawn through the enclosure, and nothing says the two bodies now overlap. The typed numbers themselves land on the right axes (bbox checked).
- **Evidence:** f46b.png, f47c.png; f47.mjs and f48.mjs outputs
- **Second tester:** a16.mjs, a18.mjs on s11: double click the lid, M: three arrows and a rotate bubble, no fields, bar holds only Apply and Cancel (a16_move.png; from this view the Z and Y arrows start from the same spot and nearly overlap). After clicking the Y arrow one field appears ('Move along Y (mm): type a number and press Enter'); 60 Enter moves the body (bbox min Y -60 -> 0), ends the op, and adds one bare 'Move' row. Addition: pressing Tab after typing 60 switched the op to another axis and dropped the 60 (field back to 0; Enter then moved nothing, history unchanged), so Tab cannot be used to fill several axes. The overlap highlight was not checked.
- **Where (sure, size M):** app/src/interaction/control/modal.ts:295-302 (foldMove) and :415-419 (doTyped, Tab branch); app/src/interaction/frame.ts:567-571 (armed / numberShown) and :683 (moveEntries call); app/src/interaction/entry.ts:264 (moveEntries); app/src/interaction/panels.ts:55 (step label 'Move')
- **Cause:** Tab calls foldMove, which returns the op unchanged when op.free is undefined (the first Tab), and the Tab branch then sets typed:'' and value:null, so the first typed number is thrown away. Fields are drawn only when numberShown (an arrow is armed via handleSel, or a digit is typed), and moveEntries shows one field for the chosen axis only. The History label for a move step is the bare word 'Move'.
- **Mend:** In foldMove drop the '!op.free' guard and fold into (op.free ?? [0,0,0]) so Tab keeps the number (one vx/vy/vz step then comes out of Enter). Show the three axis fields as soon as the Move op is open (numberShown true for kind move, moveEntries returning X, Y and Z). Label rows in panels.ts as 'Move 60 mm Y'.
- **Touches:** dec_typed_number_goes_where_it_is_aimed (bodies-09 Tab rule quoted in the code); in_2020 (every chosen arrow has its number)
- **Same cause as:** `print-move-field-reads-zero`
- **Existing test:** app/test/gizmo.test.ts, app/test/movenames.test.ts
- **Replay:** `prototypes/walkthrough-2026-12-12/f360/` and `f360-verify/`

## multi-align-on-rim-edge-has-no-padlock

**'Same axis' applied against a hole's rim edge offers no padlock and does not say why**

- **Is:** minor, ux, mend; new; second tester: confirmed-with-correction
- **After the retry:** 'Same axis' against a hole's rim edge moves the body but offers no padlock and no reason, while against the hole's wall (what a click in the hole's middle gets) it does; the '... more that fit' chip opens nothing visible.
- **Steps:** Open pp.cad.json. Click the post's round face (-30,-30,20). Shift+click (Ctrl+click also adds) the top rim of the hole at (20,30,8): at the default zoom the rim is what a click on the hole gets, the wall is a 3 px band. Click 'Same axis'. Script a5.mjs. Compare a6.mjs: zoom in, Shift+click the hole's wall instead.
- **Expected:** SolidWorks concentric takes a circular edge or a cylindrical face alike. After the move I expect the lock stage the first bubble promised ('nothing is locked' implies a next step).
- **What happened:** With the rim: the post moves correctly ([14,24,0..26,36,40]) and then no lock bubble exists at all (only the '...' chip). With the wall: the same move, then 'Same axis: click to keep it so (lock)' appears and locks. Nothing tells me that only face-to-face alignments can be kept. Also: the '...' chip titled '4 more that fit: click to apply' opened no list of four when clicked (a3.mjs, a4.mjs: one extra icon bubble 'Mate: coaxial' appeared at the bottom of the selection).
- **Evidence:** a5.mjs: offers after apply = only 'offers:all'; a6.mjs: 'align:lock:inLine ... Same axis: click to keep it so (lock)', relations 9 > 10. Screenshots a2b.png, a6c.png, a4az.png.
- **Second tester:** t13.mjs: post face + Shift+click on the hole's top rim edge (b/body/e@24,30,8...), 'Same axis' moves the post to [14,24,0..26,36,40] and afterwards the only bubble left is the '...' chip ('4 more that fit'); no lock bubble, no explanation. Confirmed. Correction on the steps: at the default view after opening pp.cad.json a click at the hole's centre (737,502) picks the hole's WALL (b/body/c@2,20,30,0,4,0,8), not the rim, and then 'Same axis: click to keep it so (lock)' is offered (t12.mjs); the rim is taken only within a few px of the ellipse outline. So 'the rim is what a click on the hole gets' is overstated; a user aiming at the middle of the hole gets the lock. The '...' chip part is confirmed: clicking '2 more that fit: click to apply' changed nothing visible in the offer list (t12.mjs).
- **Where (sure, size M):** app/src/interaction/suggest.ts:594-605 (lockAction: 'faces' test) and :619-622 (lockOffers); 'more that fit': app/src/interaction/frame.ts:582 (onParts excludes 'mate:' ids) and :589-592, app/src/interaction/control/modal.ts:842 (OFFER_ALL toggles offersAll)
- **Cause:** lockAction offers a face mate (coaxial) only when both refs are planes of bodies; a rim is a line whose axis the table accepts for the move, so 'Same axis' moves the body but lockAction returns null and lockOffers drops it with no word. For the chip (plausible only): clicking it flips offersAll, but offers whose id starts with 'mate:' are kept off the parts and go to the bottom bar as icons, so the 'more' appear as one icon in the bar rather than as a list by the chip.
- **Mend:** In lockAction, when a ref is a circular edge, find the round wall with the same axis and radius (the lookup operations.ts:634 already does) and make the coaxial mate with that face; where no lock exists, show the bubble with a struck padlock and the reason in its title. For the chip: show the mate offers as bubbles beside the chip when offersAll is on.
- **Touches:** dec_body_alignment ('Not built: no lock ... between a straight edge and a round face's axis'; section 4 stage 2); in_1926 (the chip)
- **Existing test:** app/test/suggestmates.test.ts, app/test/orbbubbles.test.ts
- **Replay:** `prototypes/walkthrough-2026-12-12/multi/` and `multi-verify/`

## multi-bodies-list-no-multi-select

**The Bodies list cannot multi-select (Shift / Ctrl click replace the selection); Ctrl+A selects nothing; F2 and right-click on a row do nothing; no isolate**

- **Is:** minor, migration-friction, mend; known, still open (`bodies-08 (Ctrl+A, partly-fixed); bodies-18 (component tree gaps)`); second tester: confirmed
- **After the retry:** In the Bodies list Shift and Ctrl clicks replace the selection, Ctrl+A selects nothing, and F2 and right click on a row do nothing.
- **Steps:** Open asm4.cad.json. Top-left button > Bodies. Click 'Body 2', Shift+click 'Body 3'; click 'Body 2', Ctrl+click 'Body 3'; Ctrl+G. Close the list, click empty, Ctrl+A. In the list: F2 on a row, right-click a row. Scripts h1.mjs, h2.mjs.
- **Expected:** A FeatureManager / browser tree: Shift and Ctrl build a selection of components, right-click gives hide / isolate / suppress / rename, F2 renames, Ctrl+A selects all.
- **What happened:** Each click replaces the selection (only Body 3 ends selected), so Ctrl+G answers 'Select two or more things to group'. Ctrl+A: nothing. F2 and right-click: nothing (rename is a double click, which works; hide is the eye, which works and says how to bring it back). There is no isolate and no transparency. Multi-select does work in the 3D view: double-click a body, then Shift+click others, and Select > All bodies.
- **Evidence:** h2.mjs: 'shift rows [b/x_s_028/o]', 'ctrl rows [b/x_s_028/o]', 'ctrl+g ... Select two or more things to group', 'ctrl+a []'. Screenshots h1c.png, h2a.png.
- **Second tester:** t6.mjs on asm4.cad.json: in History > Bodies, click Body 2 then Shift+click Body 3 leaves only b/x_s_028/o selected; same with Ctrl+click. F2 opens no field; right-click on a row shows nothing. Ctrl+A in the view selects nothing, and 'mod+a' does not exist anywhere in app/src. No 'isolate', 'explod', 'suppress' strings in app/src. I did not replay Ctrl+G here, nor rename by double click or the eye.
- **Where (sure, size M):** app/src/ui/panel.ts:183 (row click: h.row(r.id, 'select'), the event's Shift/Ctrl dropped) and :140 (rename only on double click); app/src/shared/input.ts:104 (panelRow has no 'add'); app/src/interaction/control/modal.ts:1039 (doPanelRow select replaces the selection); app/src/shared/settings.ts:42-45 (no select-all key); app/src/platform/dom-input.ts:151 (Ctrl+A only prevented)
- **Cause:** The row's click handler passes no modifier, the panelRow intent has no field for one, and doPanelRow sets the selection to the one row. There is no key bound to select all (Ctrl+A is only stopped from selecting page text), no F2 handler and no contextmenu handler on rows.
- **Mend:** Pass ev.shiftKey || ev.ctrlKey || ev.metaKey from panel.ts:183 as 'add' on the panelRow intent and toggle the body in the selection in doPanelRow (Shift could take the range between rows). Add a key selectAll: ['mod+a'] that runs the existing 'bodies:all' (control/bodies.ts:32). F2 on a selected row opens the rename input that the double click opens; a right click on a row opens the ring for that body.
- **Touches:** dec_hidden_bodies (the Bodies list's actions); in_1950 (Ctrl+A); walkthrough bodies-08
- **Existing test:** app/test/hiddenbodies.test.ts, app/test/bodyname.test.ts, app/test/selection.test.ts
- **Replay:** `prototypes/walkthrough-2026-12-12/multi/` and `multi-verify/`

## multi-copy-with-face-selected-says-hole

**Ctrl+C with a post's outer face selected answers with a sentence about holes and the Fastener tool**

- **Is:** minor, bug, mend; new; second tester: confirmed
- **After the retry:** Ctrl+C with a pin's outer round face selected answers with the sentence about holes and the Fastener tool, because any round face is taken for a hole wall.
- **Steps:** Open ax.cad.json. Click the post's round outer face once (world 20,30,20). Ctrl+C. Ctrl+V. Script c1.mjs.
- **Expected:** Either the body of that face is copied (in SolidWorks a face pick is enough to Ctrl+drag / copy the component), or 'select the whole body: double-click it'.
- **What happened:** 'A repeat copies whole bodies, and a hole is not one: a row of holes is made with the Fastener tool (select the face, then Fastener tool, and set the rows)'. The face is the outside of a 12 mm pin, not a hole, and I asked for a copy, not a repeat. Ctrl+V then says 'Nothing is copied'.
- **Evidence:** c1.mjs output lines 'copy with face sel:' and 'paste:'.
- **Second tester:** t8.mjs on ax.cad.json: one click on the post's outer round face, Ctrl+C: 'A repeat copies whole bodies, and a hole is not one: a row of holes is made with the Fastener tool (select the face, then Fastener tool, and set the rows)'; Ctrl+V: 'Nothing is copied: select something and press Ctrl+C'. Source: app/src/interaction/operations.ts:651 refuses any selection of curved/round body faces with that sentence, without checking that the face is a hole (concave) or that the command was a copy.
- **Where (sure, size S):** app/src/interaction/operations.ts:644-651 (startOpBare: 'copy' calls startOp 'linear', which hits the refusal at 651); app/src/interaction/control/modal.ts:1185-1190 (doCopyCapture)
- **Cause:** Ctrl+C asks startOp for a 'copy', which is defined as a linear repeat of two; line 651 refuses any linear/circular whose selection is only curved or round body faces with the fixed hole/Fastener sentence, without looking at curved.convex (a pin's outside) or at which command asked.
- **Mend:** In doCopyCapture (and the 'copy' branch) map body-face selections to their body with objectOf before startOp, so a face is enough to copy its body; in 651 word the refusal by curved.convex ('a boss' / 'a hole') and keep the Fastener hint for holes only.
- **Touches:** in_2684 (gaps-09: the refusal was added for hole walls)
- **Same cause as:** `f360-no-feature-pattern-mirror`
- **Existing test:** app/test/paste.test.ts, app/test/repeat.test.ts
- **Replay:** `prototypes/walkthrough-2026-12-12/multi/` and `multi-verify/`

## multi-line-repeat-bar-fields-scattered

**Line repeat: the count and spacing fields float 300 px apart at the tips of far arrows, labelled 'X×' and 'Δ'; Tab does not step between them**

- **Is:** minor, ux, mend; new; second tester: confirmed
- **After the retry:** Line repeat's count and spacing fields float hundreds of pixels apart labelled 'X×' and 'Δ', and Tab from one goes to the page body although the tooltip says 'Tab steps'.
- **Steps:** Open ax.cad.json or pp.cad.json, double-click the post, right-click empty > Repeat > Line repeat. Look; click the Δ field, type 60, press Tab. Scripts r1.mjs, r5.mjs.
- **Expected:** A pattern dialog: direction, spacing, count together, Tab between them, labelled in words.
- **What happened:** 'Δ 15' is beside the body (493,544) and 'X× 2' is at the plate's far corner (194,668 in one run, 105,675 in another, depending on the view); the triad's black dot sits away from the body. After typing in Δ, Tab moves focus to the page body, not to the count (the bar's tooltip says 'Tab steps'). Linked / Independent on the bottom bar is clear and its tooltips are good.
- **Evidence:** r1.mjs inputs 'INPUT=2 @234,668', 'INPUT=15 @493,544'; r5.mjs 'after Tab focus BODY'. Screenshot r1a.png, r5a.png.
- **Second tester:** t1.mjs / t12.mjs: the count field ('X×', value 2) and the spacing field ('Δ', value 15) are separate floating inputs about 200 to 240 px apart (358,560 vs 553,471 in one run; 317,644 vs 533,538 in another), and after typing in Δ the view reframed and they were 380 px apart (60,784 vs 403,602), the count nearly off the left edge. The bar's own tooltip reads 'Linear repeat: Enter or a right click applies, Esc cancels, Tab steps', yet Tab from the Δ field moves focus to BODY, not to the count. Linked / Independent tooltips are present.
- **Where (sure, size M):** app/src/interaction/entry.ts:164-176 (repeatEntries, linear: one chip at the tip of the count arrow 'X×', one at the tip of the distance arrow 'Δ'); app/src/ui/chip.ts:92-95 (input keydown: Enter and Esc only); app/src/ui/toolchip.ts:128 (tooltip 'Tab steps through its options'); app/src/platform/dom-input.ts:150 (keys in an INPUT are not ours)
- **Cause:** Each number is its own floating chip placed at the end of its own arrow (in_386), with the short labels 'X×' and 'Δ'; the arrows end far apart. A chip's input handles only Enter and Escape and stops propagation, and the page's key handler ignores keys whose target is an INPUT, so Tab is the browser's and, with no next focusable field, lands on BODY. The tooltip's 'Tab steps' is about the Linked / Independent options, not the numbers.
- **Mend:** In chip.ts keydown handle Tab: preventDefault and focus the next entry chip's input (order of the frame's entries). Put both numbers of the chosen axis in one chip with two fields (the Entry type already takes several fields, as the circular one does) with word labels 'Copies' and 'Apart (mm)'. Reword the tooltip to 'Tab goes to the next number'.
- **Touches:** in_386 (both numbers show, each at the tip of its arrow), in_236, in_664 (Tab steps options)
- **Existing test:** app/test/repeat.test.ts, app/test/fieldmarks.test.ts, app/test/options.test.ts
- **Replay:** `prototypes/walkthrough-2026-12-12/multi/` and `multi-verify/`

## multi-locked-drag-previews-free-and-adds-step

**Dragging a locked body against its lock shows it moving freely, then snaps back and records a step**

- **Is:** minor, ux, mend; new; second tester: confirmed
- **After the retry:** Dragging a locked body against its lock shows it moving freely, then it snaps back and a step is recorded for nothing; arrows are offered for directions that are not free.
- **Steps:** Open ax.cad.json. Click the post's round face (20,30,12), press M, drag the X arrow about 80 px, release, Enter. Script m3.mjs.
- **Expected:** A mated part does not leave its mate while I drag (it stops, or only the free direction moves); nothing is recorded if nothing changed.
- **What happened:** During the drag the post is drawn 18.4 mm off its hole with an 'X 18.4' field (the lock visibly does not hold). On release it jumps back, message 'The standing mates were put back with the change', and the history counter goes 15 > 16 for a move that did nothing. X and Y arrows are still offered on a body whose only freedom is Z; a typed number goes to Z without saying so (m1.mjs: '10' moved it 10 up).
- **Evidence:** m3.mjs: 'after X drag ... [14,24,0..26,36,40] msg=the standing mates were put back with the change hist=16/16'. Screenshot m3c.png (post drawn away from the hole, field X 18.4).
- **Second tester:** t9.mjs: M on the locked post, dragged the X arrow 80 px: field 'X 19.5' and the post drawn off its hole next to the handle (t9a.png). On release the bbox is back at [14,24,0..26,36,40], message 'The standing mates were put back with the change', hist 15>16. Typed 8 in the Move tool went to a field labelled Z and moved it 8 up (the label does show Z, so 'without saying so' is slightly overstated: the field's letter says it, nothing explains why). X and Y arrows are offered although only Z is free.
- **Where (plausible, size M):** app/src/interaction/operations.ts:367-380 (the drag moves the sketch circle, not the body); app/src/interaction/session.ts:372-387 (run: standingFixes, 'the standing mates were put back with the change'); app/src/interaction/control/handles.ts:175-177 (arrows hidden only for s.aligned and target 'body')
- **Cause:** Because M on the round face moves the circle behind it (target 'plane'), none of the body-mate guards apply: heldCommand/constrainedMotion at runop.ts:52-53 and the hiding of arrows that are not free run only for target 'body', so the preview moves freely and all three arrows show. On release the step is made, the mates are found broken and their fixes are added in the same batch, so the body returns but a step (the circle moved plus the correction) is recorded. That the recorded step keeps the circle's new place was not checked.
- **Mend:** Same mend as multi-move-handle-at-pre-align-place (a mated body's wall should start a body move, which is projected on the mates while dragging). In addition, in session.run after standingFixes: when the scene after the fixes equals the scene before (nothing moved), return the session unchanged with the message instead of recording a step.
- **Touches:** dec_standing_mates (provisional), in_321, in_343
- **Same cause as:** `multi-move-handle-at-pre-align-place`
- **Existing test:** app/test/mate.test.ts, app/test/pinmove.test.ts
- **Replay:** `prototypes/walkthrough-2026-12-12/multi/` and `multi-verify/`

## multi-mate-bubble-steals-clicks-on-the-part

**The lock's bubble sits in the middle of the post and takes clicks, double-clicks and Enter meant for the body**

- **Is:** minor, ux, mend; new; second tester: confirmed
- **After the retry:** A lock's bubble in the middle of the part takes clicks, double clicks and Enter meant for the body, so a Subtract never runs and the next Ctrl+Z silently undoes the lock.
- **Steps:** Open ax.cad.json. Double-click the post at mid height (world 20,30,30), where the green coaxial mark is drawn. (m3.mjs) Then: double-click the plate, Shift+click the post at the same spot, Shape > Boolean > Subtract, Enter, click the post there, Enter. (x1.mjs)
- **Expected:** A double-click on a part selects the part; Enter in a tool applies the tool.
- **What happened:** The double-click selects only the round face and opens the mate's 'offset 0' field (lower on the post, 20,30,14, the same double-click selects the body). In the Subtract flow the click lands on the mate's number, and Enter answers 'That is already applied: the mate (it flashes green)'; the subtract never runs, and Ctrl+Z then undoes the lock itself while the Subtract prompt is still up.
- **Evidence:** m3.mjs: 'dbl post (locked file) [b/body/c@2,20,30,0,6,0,40] ... offset | 0'; c1.mjs 'dbl low [b/x_s_025/o]'; x1.mjs 'Enter2: msg=that is already applied: the mate (it flashes green)', 'undo: hist=14/14'. Screenshot x1c.png.
- **Second tester:** t8.mjs and t10.mjs on ax.cad.json. Double-click at mid height (20,30,30): selection is only the round face and an 'offset | 0' field opens; double-click at (20,30,14) selects the body. Subtract flow: plate selected, Shift+click the post at mid height did not add it (selection stayed the plate); in Subtract, Enter, click the post there: the mate's number field '0' at 753,372 opened instead of picking the body; Enter: 'That is already applied: the mate (it flashes green)', no subtract; Ctrl+Z then said 'Undid: a change', hist 15>14 (the lock undone) with the Subtract prompt still on screen. I would rate this major rather than minor: an undo that silently removes a mate inside another tool is data loss.
- **Where (plausible, size M):** app/src/interaction/annotations.ts:487-497 (mateAnnotations: at = faceMiddle of the mover's face); app/src/ui/bubbles.ts:294-302 (the bubble is a DOM element with its own input; fade() exists); app/src/interaction/session.ts:312 ('that is already applied'); app/src/interaction/control/modal.ts:922-926 (doUndo has no test for s.awaiting)
- **Cause:** A mate's bubble is placed at the middle of the mated face, i.e. on the body, and it is a DOM element with a number field, so a press there goes to the bubble and not to the pick under it; the opened field then takes Enter, which re-sends the same mate number and is answered 'already applied'. Ctrl+Z while Subtract waits is an ordinary undo of the last history step (the lock). The DOM event path from the bubble to the reducer was not traced.
- **Mend:** While a tool waits for a pick (s.awaiting or s.picking) fade the constraint bubbles and switch their pointer-events off (bubbles.fade), so clicks reach the body; make a double click on a closed mate bubble fall through to the body. In doUndo, when s.awaiting is set, treat the first Ctrl+Z as Esc (leave the tool) as is done for an open op at modal.ts:926.
- **Touches:** in_338, in_345 (the mate bubble is only its icon), in_320
- **Existing test:** app/test/awaiting.test.ts, app/test/bubbleplace.test.ts, app/test/alreadyapplied.test.ts
- **Replay:** `prototypes/walkthrough-2026-12-12/multi/` and `multi-verify/`

## multi-move-handle-at-pre-align-place

**After 'Same axis', the Move tool (M) on the body's face puts the arrows where the body was before the alignment, 60+ mm away**

- **Is:** minor, bug, mend; new; second tester: confirmed
- **After the retry:** After 'Same axis', M on the body's face draws the move arrows where the body was before the alignment, well away from it; typed moves still act on the right body.
- **Steps:** Open ax.cad.json (post sketched at -30,-30, then aligned 'Same axis' + locked onto the hole at 20,30). Click the post's round face low down (world 20,30,12) so the face is selected. Press M. Scripts m1.mjs, m2.mjs, m3.mjs.
- **Expected:** The triad sits on the selected body, as it does when the whole body is selected without the tool (r1z.png shows it correctly on the post).
- **What happened:** The move handle ('Moving: tap to turn') is drawn at screen 694,343, which is the projection of world (-30,-30,0), the foot of the post's original sketch, beside the world Z axis and well away from the post at (20,30). Typed moves still act on the right body.
- **Evidence:** m3.mjs output: 'gizmo title at 694,343 ; base old [693.9, 343.1] ; base new [736.6, 545.5]'. Screenshot m1c.png (arrows at the origin side, post to the right).
- **Second tester:** t8.mjs on ax.cad.json: click the post's round face low, press M: the element titled 'Moving: tap to turn' is at 694,343, which is the projection of world (-30,-30,0) (693.9,343.1); the post's base projects to 736.6,545.5 and its middle to 738,434. Screenshot t8b.png shows the triad up by the world Z axis, beside the top of the post rather than on it. In this view the offset is about 45 px sideways and 90 to 200 px up (the '60+ mm' is in model space). During a drag the handle travels with the body from that wrong origin (t9a.png).
- **Where (sure, size M):** app/src/interaction/operations.ts:367-380 (startOpBare: figureBehindFace) with app/src/interaction/faceedit.ts:520-528 (figureBehindFace); gizmo centre from app/src/interaction/gizmo.ts:157-163 (moveCentre, target 'plane')
- **Cause:** M on a round wall is turned into a move of 'the circle that made it' (in_405): the op's parts become the drawn circle and its target 'plane', so the arrows stand at the circle's place in the sketch. An alignment is move/turn steps on the body, which never move the sketch, so the circle is still at (-30,-30,0) while the post is at (20,30). The axis is preset to the sketch plane's normal (Z), which is why a typed number goes to Z.
- **Mend:** In startOpBare do not take the figure behind the face when the body has move/rotate/align steps after the extrude (or mates): fall through to the wall's own-surface move (the wholeWall branch at operations.ts:672-681, whose centre comes from the face's current geometry) or to a whole-body move; or, keeping the figure move, place the gizmo at the wall's current middle (pivot = wall middle) rather than at the figure.
- **Touches:** in_405 (a wall is moved by moving its circle), dec_surfaces_by_geometry (in_2395)
- **Existing test:** app/test/holemove.test.ts, app/test/pinmove.test.ts, app/test/gizmo.test.ts
- **Replay:** `prototypes/walkthrough-2026-12-12/multi/` and `multi-verify/`

## multi-no-interference-notice-on-move

**Parts can be moved or aligned into each other with no sign; interference exists only as a per-pair Tape measure readout**

- **Is:** minor, missing-feature, missing feature; known, still open (`bodies-11 (partly-fixed: 'no overlap or interference notice found'); bodies-18`); second tester: confirmed
- **After the retry:** Bodies can be moved into each other with no sign; overlap is reported only by the Tape measure for a chosen pair.
- **Steps:** Open asm4.cad.json. Double-click the bar, M, Tab, Tab, -5, Enter (bar now 5 mm into both posts). Then Shift+click a post, right-click > View > Tape measure. Script j1.mjs. Also: 'Same axis' of the 12 mm post on the 8 mm hole leaves the post through the plate (a2b.png).
- **Expected:** Interference Detection over the whole assembly, or at least a highlight / note when a move ends inside another body.
- **What happened:** The move gives no message and nothing is drawn differently. Tape measure on the two bodies does say 'Overlap: they go into each other, Shared volume 565.49 mm³ (12.5 % of the smaller body)', which is correct (pi x 36 x 5), but only for a pair I already suspect. Constraints > Collide ('Hard: these bodies will not go into other hard bodies when moved by hand') was applied but its effect on a drag was not tested.
- **Evidence:** j1.mjs output 'bar down 5: #44 [0,24,43..100,36,51] msg=null', 'tape: ... Overlap | they go into each other | Shared volume | 565.49 mm³'. Screenshots j1a.png, j1b.png.
- **Second tester:** t7.mjs: bar moved Z -5 into both posts ([..,43..,51]), message null, nothing drawn differently. No 'interferen' string exists in app/src. The Tape measure overlap readout and Collide were not replayed (the Collide bubble does exist in the Constraints ring). As a missing-feature judgement it stands; the record already lists it as open.
- **Where (sure, size M):** app/src/interaction/overlap.ts:20 (the pairwise intersect the Tape measure uses); app/src/operation/collide.ts and app/src/interaction/hard.ts (Hard bodies refuse a move); app/src/interaction/session.ts:302 (run: where a move step is made)
- **Cause:** Nothing looks for overlap after a move: overlap.ts is only called for the two bodies the Tape measure is given, and collide/hard only act for bodies marked Hard. No 'interferen' string exists in app/src.
- **Pieces:** Feature pieces: after a step that moves or adds a body, test the moved bodies against the others (bbox pre-filter from Body.bbox, then overlap.ts's intersect in the kernel worker, off the main thread like contact-worker.ts), and say it ('Body 3 now goes into Body 2: 565 mm3') with a tint on the pair; plus a View item 'Check overlaps' over all bodies. Exists already: the intersect op, the tape read-out wording, the contact worker, the Hard refusal.
- **Touches:** walkthrough bodies-11, bodies-18; dec_work_limits_hold (cost of a kernel job per move)
- **Existing test:** app/test/measure.test.ts, app/test/collide.test.ts, app/test/contact.test.ts
- **Replay:** `prototypes/walkthrough-2026-12-12/multi/` and `multi-verify/`

## multi-subtract-consumes-tool-and-orphans-mate

**Boolean Subtract always eats the tool body (no keep-tools) and ends on a red 'A mate is not true and could not be put back' although the cut is right**

- **Is:** minor, missing-feature, missing feature; known, still open (`solids-missing-pro-features (gap-product-decision: keep-tools); bodies-12 (partly-fixed)`); second tester: confirmed
- **After the retry:** Boolean Subtract always consumes the tool body (no keep-tools choice) and ends on a red 'A mate is not true and could not be put back' although the cut is right.
- **Steps:** Open ax.cad.json (post through the plate, locked coaxial). Double-click the plate, right-click empty > Shape > Boolean > Subtract, Enter, click the post low (20,30,14), Enter. Script x2.mjs.
- **Expected:** Combine > Cut with 'Keep tools' so the post survives and the hole is opened to fit it; a mate whose part was consumed is removed with a plain sentence.
- **What happened:** Result is correct (1 body, volume 46693.1 = 47195.8 - 502.65) and undoes cleanly ('Undid: Subtract bodies'), but the post is gone with no option to keep it, and the bar ends red: 'A mate is not true and could not be put back with the change (it may be at odds with another mate, or a face is gone)'. Add (51217.0) and Intersect (502.7) on a two-body selection are correct, say what they did, and undo.
- **Evidence:** x2.mjs output for Subtract / Add / Intersect; screenshots x2a.png, x2b.png.
- **Second tester:** t11.mjs on ax.cad.json: plate, Subtract, Enter, click post low, Enter: 1 body v=46693.1, post gone, red 'A mate is not true and could not be put back with the change (it may be at odds with another mate, or a face is gone)'; Ctrl+Z 'Undid: Subtract bodies' restores both. No keep-tools choice among the bar's controls (Apply, Cancel only). Add and Intersect were not replayed. Keep-tools is a recorded product gap; the misleading red mate message after a correct cut is the new behavioural part.
- **Where (sure, size M):** app/src/interaction/control/select.ts:169-179 (advanceSubtract: params { mode: 'subtract', targets } with no keep, no mate removal); app/src/interaction/options.ts:58-80 (optionsOf: no options while awaiting Subtract); app/src/interaction/session.ts:473-474 (the red sentence); app/src/compiler/graph.ts:549 (the combine op already takes keep: 1)
- **Cause:** The Subtract step is made with no 'keep' and the bar offers no choice, though the compiler and the delete code already understand params.keep = 1. The step leaves the consumed body's mate in scene.relations; when the kernel answers, the mate's face is gone, mateStatus reports it not ok and session.ts:474 says 'a mate is not true and could not be put back ...'.
- **Pieces:** Feature pieces: a switch on the bar while Subtract waits for its cutters ('Keep the cutting bodies', an Option in optionsOf for s.awaiting.manual) that sets params.keep = 1. Mend for the message: make the command a batch that first removes the mate relations whose parts belong only to consumed bodies (as delete does at actions.ts:337, in_315) and say 'the lock between them went with the body'.
- **Touches:** dec_boolean_cut; walkthrough solids-missing-pro-features, bodies-12; in_315
- **Existing test:** app/test/booleans.test.ts, app/test/combinedelete.test.ts, app/test/booleanall.test.ts
- **Replay:** `prototypes/walkthrough-2026-12-12/multi/` and `multi-verify/`

## print-align-touching-leaves-diagonal

**Align > Touching turns the body and stops it on the target face's plane, not against the body**

- **Is:** minor, bug, owner decides first; known, still open (`bodies-17 (needs-page-look), dec_body_alignment`); second tester: by-design; issue `align-touching-result`
- **After the retry:** Align > Touching brings the face into the target face's plane only, leaving the two cubes 15 mm apart along it; that is what dec_body_alignment says Touching is, though the word reads as a bug.
- **Steps:** Cube with a pasted copy beside it (after Ctrl+C / Ctrl+V). Double-click the copy, ring > Move > Align, click the copy's left face 420,560, click the original's right-hand face 820,500, click the 'Touching' bubble 764,483.
- **Expected:** Tinkercad Align or Shapr3D Align: the two parts end up side by side and flush, or stacked, in one go.
- **What happened:** The copy rotates 90 degrees and moves so its face lies in the plane of the target face, but offset along it: overall bbox becomes x..55, y..40 and the two cubes meet only along an edge. A second step would be needed to line them up. The body also slid half out of the view. Stacking one on the other needs the hidden bottom face, so an orbit first.
- **Evidence:** p26a.png, p26b.png, p26d.png; model() bbox max [55,40,20]
- **Second tester:** Replayed (b10/b11): copy of the cube beside it, Align, copy's +X face then the original's +Y face, 'Touching'. The copy turns -90 degrees about Z and moves 10 mm so its face lies in the plane y=20: overall bbox max [55,40,20], same as the tester. Correction: by my arithmetic the copy ends at x 35..55, y 20..40 while the original is x 0..20, y 0..20, so the two do not meet at all, not even along an edge (b11_touch.png). This is what dec_body_alignment says Touching is (the plane-plane relation only; the body then slides in that plane; 'Centred' is a separate bubble), so by design, but the word 'Touching' for two parts left 15 mm apart will read as a bug to anyone from Tinkercad or Shapr3D. bodies-17 in the record is this same complaint, still unchecked there.
- **Where (sure, size S):** app/src/operation/aligntable.ts:86 (row 'touching': motion = faceTurn + a move along b.normal only) and :90 (row 'centred', a separate bubble)
- **Cause:** The Touching row turns the moving face to oppose the target's normal and moves it along that normal by the plane offset; nothing moves it across the plane, so the two faces end in one plane but not over each other. Centring is its own row.
- **Question:** Question for the owner: should the bubble called 'Touching' also bring the face over the target face (Touching + Centred in one click, as Tinkercad/Shapr3D users expect), or keep the plane-only relation and rename it (e.g. 'In its plane, facing') so the word does not promise contact? If the first: compose the centred slide into the touching motion when applied from a selection (the lock stays the flush mate).
- **Touches:** dec_body_alignment (section 2 table; 'Not decided: the names of the rows'); walkthrough bodies-17
- **Same cause as:** `multi-touching-flips-twists-and-floats`
- **Existing test:** tools/check_snaps.py reads the table; no test in app/test covers aligntable
- **Replay:** `prototypes/walkthrough-2026-12-12/print/` and `print-verify/`

## print-move-field-reads-zero

**After dragging a move arrow the number box reads 0, typed numbers add to the drag, and History rows say only 'Move'**

- **Is:** minor, ux, mend; new; second tester: confirmed-with-correction
- **After the retry:** After dragging a move arrow its box reads 0, a number typed next goes along X whatever axis box is shown and adds a second step, and History rows say only 'Move'.
- **Steps:** Double-click the imported cube, drag the X arrow head 775,485 to 900,585, release. Read the box. Type 20, Enter. Open History.
- **Expected:** The box shows how far the body went (11.3) and can be corrected to an exact value; History says 'Move 11.3 mm X'.
- **What happened:** A move step of 11.3 mm is recorded, but the box by the arrow reads 'X 0'. Typing 20 adds a second step of 20 (31.3 total) rather than correcting the first. History shows 'Move', 'Move' with no distance or axis, while other rows read 'Extrude 3 mm', 'Fillet 5 mm'.
- **Evidence:** p13d.png ('X 0' beside the moved cube), p14c.png (two bare 'Move' rows); project commands: move value 11.3 then 20
- **Second tester:** Replayed (b4/b5): double-click the cube, drag the Y arrow: a move step of 9.8 is recorded, the box shows 9.8 during the drag and 'Y 0' after release (b5_moved.png). History rows are bare 'Move', 'Move' beside 'Body 1 · Extrude 3 mm' (b5_hist.png). Correction that makes it worse: I then typed 20 Enter with the 'Y 0' box still showing, and the new step was axis 0, value 20: the cube moved 20 mm along X, not Y, and the visible box kept reading 0 while I typed. So a typed number after a drag neither corrects the drag nor goes along the axis whose box is on screen. The tester dragged X, so could not see this.
- **Where (plausible, size M):** app/src/interaction/control/handles.ts:835-838 (doDragEnd: 'op: s.op.auto ? null'); app/src/interaction/gizmo.ts:168-179 (moveOffset counts move steps since op.stepsAt); app/src/interaction/operations.ts:360-364 (startOpMoved sets stepsAt = now); app/src/interaction/control/modal.ts:346 (arrowAxis reads handleSel only) and :386; app/src/interaction/entry.ts:279-280 (moveEntries: held axes shown as 'others'); app/src/interaction/panels.ts:55
- **Cause:** After an auto move drag the op is dropped (op: null) and the auto op is rebuilt each frame with stepsAt = the current step count, so moveOffset (steps since stepsAt) is 0 and the box reads 0, and the next number is a new move, not a correction. The box that stays is the lockAxes one (the dragged arrow sets lockAxes at handles.ts:284), but a typed digit takes its axis from arrowAxis(handleSel) ?? op.axis = X; with lockAxes=[Y] moveEntries returns only the inactive Y box, so the typing is not even shown. That handleSel is cleared after the drag was inferred from the result, not read. History says only 'Move' (panels.ts:55).
- **Mend:** Keep the move op open after a drag of an auto arrow (as push/pull does: op kept with made:true, so stepsAt stays and a typed number replaces the total via typedBase), or carry stepsAt across. Make arrowAxis fall back to a single lockAxes entry. Label the row 'Move 11.3 mm X' in panels.ts:55.
- **Touches:** in_230 (a typed number is the position since the move began), in_2020, dec_typed_number_goes_where_it_is_aimed (bodies-02)
- **Existing test:** app/test/gizmo.test.ts, app/test/movenames.test.ts
- **Replay:** `prototypes/walkthrough-2026-12-12/print/` and `print-verify/`

## print-scale-hint-says-click-three-times

**Scale's hint says 'click it three times' to select the body; a triple click gives a face, a double click gives the body**

- **Is:** minor, bug, mend; new (`bodies-16`); second tester: confirmed
- **After the retry:** Scale's hint says 'click it three times' to select the body, but a double click selects the body, a triple click ends on a face, and one selected face is already enough.
- **Steps:** With nothing selected: ring > Shape > Scale. Read the bar. Then Esc and try on a body: double-click (about 60 ms apart) at 900,450; Esc; triple click; Esc; three slow clicks 700 ms apart.
- **Expected:** The hint names the gesture that works ('double-click the body').
- **What happened:** Bar: 'Select the body first (click it three times): scale works on the body'. Double click selects the body (b/x_s_018/o). Triple click ends on a face (b/body/f@0,1,0,30). Three slow clicks keep the face. In practice one click on any face is enough for Scale to proceed, so the hint is wrong twice.
- **Evidence:** p17a.png; selection values printed by the script
- **Second tester:** Ring > Shape > Scale with nothing selected shows 'Select the body first (click it three times): scale works on the body' (text at /home/user/cad/app/src/interaction/operations.ts:721). On the cube: a double click selects the body (b/x_s_016/o), a triple click ends on the face (b/body/f@0,1,0,20); and Scale started with just one face selected proceeds on that face's body. So the hint contradicts the recorded click grammar (in_1387) and what the page does. Extra: a triple click also turns the view straight onto the face (camera went to a straight +Y view), which is what misled the next finding.
- **Where (sure, size S):** app/src/interaction/operations.ts:721 (startOpBare, last return)
- **Cause:** The refusal text is a fixed string, 'select the body first (click it three times): scale works on the body', left from an older click grammar; today two clicks take the body (pointer.ts:908-913) and a face alone is enough because line 689 takes any part with origin 'body'.
- **Mend:** Change the string to 'select the body first (double-click it, or click any face of it): scale works on the body'.
- **Touches:** dec_cross_section (in_1387 click grammar)
- **Existing test:** app/test/menutips.test.ts, app/test/scaling.test.ts
- **Replay:** `prototypes/walkthrough-2026-12-12/print/` and `print-verify/`

## print-scale-sinks-part-below-bed

**Scale works about the body's middle and takes a factor only: a 20 mm cube scaled x2 ends up 10 mm under the ground**

- **Is:** minor, migration-friction, missing feature; known, still open (`solids-missing-pro-features (scale base point)`); second tester: confirmed-with-correction
- **After the retry:** Scale works about the body's middle and takes only a factor, so a scaled part ends up through the ground; a base point and a target size are missing, and the field shows only once a digit is typed.
- **Steps:** Plate + imported 20 mm cube sitting on z=0. Ring > Shape > Scale, click the cube, type 2, Enter.
- **Expected:** Tinkercad: drag a corner handle, the part stays on the workplane, and you can type the target size (40 mm). Slicers scale about the bed.
- **What happened:** The cube becomes -10..30 in x, y and z (bbox min z = -10): it is through the bed and has shifted against the plate. Only a factor can be typed; no way to say 'make it 30 mm wide'. The bar shows only an icon, a check and a cross while scaling (no word, no field until a digit is typed).
- **Evidence:** p17b.png, p17c.png; model() bbox min [-16.82,-10,-10] max [43.18,30,30]
- **Second tester:** I scaled the 60 x 20 x 3 plate by 2 rather than the cube (my click landed on the plate): the step stores the pivot at the body's middle (px 13.18, py 5.8, pz 1.5) and the bbox goes to z -1.5..4.5, x -46.82..73.18, so 'about the middle, through the ground' is confirmed in principle; the cube's -10..30 follows from the same rule. Only a factor is taken. Correction: the bar is icon + check + cross with a tooltip 'Scale: Enter or a right click applies, Esc cancels', and a field appears at the body once a digit is typed (b6.js).
- **Where (sure, size M):** app/src/interaction/operations.ts:689-702 (startOpBare: scale of a body, pivot null = the body's middle; several bodies: the middle of them all); app/src/interaction/frame.ts:571 (numberShown) ; app/src/interaction/control/modal.ts:503-508 (scale field takes a factor)
- **Cause:** A body's scale op is started with no pivot of its own, so the step scales about the body's middle (the verifier read px/py/pz = the bbox middle in the step); the only number is a factor (typedNumber, n > 0). The field is drawn only once numberShown is true (a handle armed or a digit typed).
- **Pieces:** Feature pieces: a base-point choice on the scale bar (middle / bottom middle / the orb's place; the mover orb and orient mode already exist for move, rotate and revolve via moverOp/putMover and could carry the scale pivot), a second field 'size along X/Y/Z' that converts a typed length to a factor from the body's bbox, and the field shown at once (numberShown true for kind scale). dec_scale_axes covers per-axis factors already.
- **Touches:** dec_scale_axes; walkthrough row solids-missing-pro-features (scale base point)
- **Existing test:** app/test/scaling.test.ts
- **Replay:** `prototypes/walkthrough-2026-12-12/print/` and `print-verify/`

## print-shift-doubleclick-does-not-add

**Shift + double-click does not add a second body to the selection; Shift + single click does**

- **Is:** minor, ux, mend; new; second tester: confirmed
- **After the retry:** Shift + double click does not add a second body to the selection, while Shift + one click does.
- **Steps:** Two bodies. Double-click the first (selects the body). Hold Shift and double-click the second.
- **Expected:** Having learned that double-click means 'the whole body', Shift + double-click adds the second body.
- **What happened:** Selection stays the first body only. Shift + one click adds the whole second body (selection [b/x_s_024/o, b/x_s_019/o]), after which Ctrl+G reports 'grouped 2 things' and the group then selects and moves together.
- **Evidence:** selection values printed by the script before p27a.png
- **Second tester:** Two cubes (b10.js), real double clicks 120 ms apart: double-click the first -> [b/x_s_016/o]; Shift + double-click the second -> still [b/x_s_016/o]; after a fresh double click on the first, Shift + one click on the second -> [b/x_s_016/o, b/x_s_017/o]. Ctrl+G was not replayed. No decision found that covers Shift + double click.
- **Where (plausible, size S):** app/src/interaction/control/pointer.ts:895 (doClickSelect: 'const count = !i.shift && ... ? i.count : 1')
- **Cause:** With Shift held a click never counts as a double click (count is forced to 1), so Shift + double click is two Shift clicks on the same spot: the first adds the second body, the second takes it out again, leaving the first body alone. The toggle-off on the second click is in session clickOn, which was not read.
- **Mend:** When i.shift and i.count === 2 on the same spot as the click before, do not toggle: add objectOf(the part) (the whole body) to the selection and return.
- **Touches:** in_162 (a quick second click with Shift is two selections) would need the owner's nod to change
- **Existing test:** app/test/selection.test.ts, app/test/mouseadd.test.ts
- **Replay:** `prototypes/walkthrough-2026-12-12/print/` and `print-verify/`

## print-rotate-turns-camera-no-axis

**Rotate snaps the camera to a straight view along the last-clicked face and turns about that axis; nothing says which axis**

- **Is:** polish, ux, mend; new; second tester: confirmed-with-correction
- **After the retry:** Rotate does not turn the camera and shows three rings; the one-ring Y-axis result came from a straight view left by an earlier triple click, and what remains is that the bar shows only an icon before a digit is typed and a straight view offers only its own axis.
- **Steps:** Double-click the cube on its Y-facing side (900,450) to select the body. Ring > Move > Rotate. Type 45, Enter.
- **Expected:** Tinkercad: three rotation arcs, one per axis, on the part. A printing user nearly always wants to turn about Z (on the bed) and expects the view to stay put.
- **What happened:** The view jumps to a straight '+Y' view (grid gone, only a horizon line), one ring is shown, and 45 turns the body about Y (bbox z becomes -18.28..38.28, i.e. tipped through the bed). The axis depends on which face the selecting double-click happened to land on. The bar shows an icon, check and cross only.
- **Evidence:** p18c.png, p18d.png; model() bbox after rotate
- **Second tester:** From a fresh page, with a real double click on the cube's Y-facing side (two clicks 120 ms apart), then ring > Move > Rotate (b8.js): the camera does NOT move (az 0.79, el 0.5 before and after), three rings are drawn, the field reads 'Z 45°' once a digit is typed, and 45 turns the cube about Z (bbox max y 24.14, z unchanged). The Y-axis result only happens when the view is already a straight +Y view: in my earlier run the view had been turned straight by a triple click on a face, and then Rotate showed one ring and turned about Y ('Y 45°' in the field, bbox z -20.77..23.77, b7_rot_typing.png). So Rotate does not snap the camera and the axis does not come from the face the double click landed on; it comes from the straight view left behind by the earlier triple click in the tester's Scale test. What remains true: before a digit is typed the bar shows only an icon, check and cross, and in a straight view only that view's axis is offered.
- **Where (plausible, size S):** app/src/interaction/operations.ts:386 (base op: axis = view.normal for rotate); app/src/interaction/frame.ts:567-571 (numberShown); app/src/ui/toolchip.ts:128 (the bar chip: icon, check, cross, words only in the title)
- **Cause:** A rotate begins about the axis the view looks along (view.normal, Z otherwise), so in a straight +Y view it is Y; why only one ring is drawn in a straight view was not found (the gizmo makes three rings at gizmo.ts:120; the hiding of edge-on rings was not located). Before a digit is typed numberShown is false, so no field is drawn and the bar chip carries its words only as a tooltip.
- **Mend:** Show the angle field (with its axis letter) as soon as Rotate opens, as for move and scale (numberShown true for kind rotate/scale/move when op is not auto); in a straight view keep the X Y Z choice reachable (the bar's axis buttons or the rings drawn as lines).
- **Touches:** in_194 (only the chosen axis shows its number), in_244
- **Same cause as:** `f360-move-arrows-no-xyz-fields`
- **Existing test:** app/test/gizmo.test.ts, app/test/viewswitch.test.ts
- **Replay:** `prototypes/walkthrough-2026-12-12/print/` and `print-verify/`

