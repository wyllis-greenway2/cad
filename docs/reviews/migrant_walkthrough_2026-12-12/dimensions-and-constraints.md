# dimensions-and-constraints (19: 1 blocker, 11 major, 5 minor, 2 polish)

Part of `docs/reviews/migrant_walkthrough_2026-12-12.md` (`in_2689`): read its "Limits" and "How to use" first.


## precise-sketch-dims-locked-after-cut

**A pocket sketch dimensioned from the block's edges cannot be edited once it has been used for the cut**

- **Is:** blocker, bug, mend; known, still open (`gaps-03`); second tester: confirmed
- **After the retry:** A pocket sketch dimensioned from the block's edges cannot be edited once a cut is made from it: changing 30 to 36 or 10 to 12 is refused as breaking other constraints, while the same edit before the cut is accepted (a short repro of gaps-03).
- **Steps:** Fresh http://localhost:5173/ at 1400x900. Mouse at (400,600), wheel down 300. Right click (1000,200) > Sketch > Rectangle; click (700,450), move to (850,350), type 60 Tab 40 Enter; Exit sketch; type 15 Enter. Click the top face (600,500); right click it > Sketch > Rectangle; click (800,380), move to (1000,250), type 30 Tab 20 Enter; right click (500,600), click blank (400,700). Click the pocket's left line (800,283), Shift+click the block's left edge (700,254), right click (400,650) > Constraints > Dimension, click the bubble's number, type 10 Enter. Same for the pocket's bottom line (945,380) + block front edge (1190,450), set 10. Exit sketch, press E, click the figure (650,490), type -8 Enter (volume 31200). Open History (32,32), click the 'Sketch 2' row (167,175), click its pencil 'Edit this sketch', close History. Click the pocket's bottom line (896,352), click the '30' bubble number, type 36 Enter. Then the left line (798,254), its '10' bubble, type 12 Enter.
- **Expected:** Inventor/FreeCAD: edit the sketch, change 30 to 36 or 10 to 12, and the pocket and everything after it rebuilds. The same edit before the cut works here (volume stays 36000, relation becomes 36).
- **What happened:** Both edits are refused: 'That cannot be done without breaking other constraints: the Distance constraint (it flashes) holds what it would move' for the length, and '...the Vertical constraint...' for the 10. Volume stays 31200. The sketch itself reports 'Fully defined'. Control run: the same pocket without the two dimensions to the body's edges edits fine after the cut (30 to 36 gives 30240, exactly as expected), so it is the combination of dimensions to body edges and a cut made from the sketch.
- **Evidence:** prototypes/walkthrough-2026-12-12/precise/f32.mjs (before cut OK, after cut refused, run twice), f31.mjs + f31c.png (same on the finished part), f33.mjs (control without edge dimensions: 30240)
- **Second tester:** Own script (precise-verify/v3.mjs, fresh page, run twice): block 60x40x15, pocket rectangle 30x20 on the top face, two Dimension relations to body edges set to 10 via the bubble, Exit sketch, E, -8 Enter (vol 31200). History > Sketch 2 > Edit this sketch: length 30->36 gives 'that cannot be done without breaking other constraints: the Distance constraint (it flashes) holds what it would move'; distance 10->12 gives '...the Vertical constraint...'. Volume stays 31200. Control in v4.mjs: the same 30->36 edit BEFORE the cut is accepted (setRelationValue 36). I did not rerun the 'no edge dimensions' control. Note the left dimension references the bottom edge (b/body/e@0,40,0~0,0,0, see straight-view finding), the front one the top edge; both fail. The audit marks gaps-03 not-reproduced, so this short repro is valuable.
- **Where (sure, size M):** app/src/compiler/solve.ts:281-292 (solvePlane: the `~hold` fixed constraints, condition at line 283); app/src/compiler/solve.ts:323-329 (`named`/`owner`: a hold is reported as the relation it was made for); app/src/operation/ownership.ts:165 (usedBySteps); app/src/interaction/session.ts:352-359 (the refusal text)
- **Cause:** For every relation that joins a part a step was built from (`used`) to a part that was not, solvePlane pins the used part's points where they are with `fixed` holds (in_205: such a relation holds the whole body). After the cut the pocket's lines are used and the block's edges are not, so the two distances to the edges pin the pocket's left and bottom lines; changing 30 to 36 or 10 to 12 must move a pinned point, the solve conflicts and the hold is named as the Distance (or the Vertical in the same conflict). Before the cut nothing is used, and without edge dimensions no relation mixes used and unused: both controls match. Not traced: that `used` holds exactly those lines in the rolled-back edit state.
- **Mend:** Do not add the hold when the relation's unused parts are all references to an existing body (an edge, corner or face with `origin === "body"` that an earlier step made): the drawing follows such a reference and the edit of its own number must move it (extend the `release` test at solve.ts:283, or have the caller pass the edited relation's id as released). Keep the hold for relations to free drawings and the world, and for an edge of the body the sketch itself made. This is the engine: say so in the handoff.
- **Touches:** in_205 (the hold); dec_normal_cad_sketches stage 4 (in_1963: a reference to the body never holds the body); gaps-01 release (in_2574); roadmap gaps-03
- **Existing test:** app/test/sketchcut.test.ts
- **Replay:** `prototypes/walkthrough-2026-12-12/precise/` and `precise-verify/`

## f360-dimension-then-number-ignored

**Constraints > Dimension between a circle centre and a body edge, then the number + Enter: ignored without a word**

- **Is:** major, bug, mend; recorded as fixed, still seen (`sketch-dimension-type-refused (audit: partly-fixed, 'typed number now sets the value, seen in a page')`); second tester: confirmed-with-correction; issue `dimension-ignores-typed-number`
- **After the retry:** Constraints > Dimension between a circle centre and a body edge locks the measured 5.12 and the number typed next is ignored without a word, while the same gesture on a single sketch line works; the recorded rule 4 fails for a two-part distance.
- **Steps:** Load s3.cad.json. Click the floor (870,370), press C, click (700,410), move (720,400), type 5 Enter, Esc. Wheel in 5 notches at (700,410). Click blank (1000,700). Click the centre (700,410), Shift+click the inner wall edge (639,300). Right click (900,300) > Constraints > Dimension. Type 6, Enter. Scripts f16.mjs, f17.mjs (shared steps in stage4.mjs).
- **Expected:** Fusion: D, pick two things, type the value, Enter. The audit says the typed number now sets the value.
- **What happened:** A locked 'Distance 5.12 mm' is made; '6' + Enter changes nothing, no message. The way that works: click the number in the bubble ('Type a new number' at 659,410), Ctrl+A, 6, Enter. Also: the bubble sits on top of the 5 mm circle it dimensions, and only the dimension that is selected is drawn, so after the second dimension the first is invisible (f18b.png).
- **Evidence:** f16c.png (5.12 after typing 6); f17.mjs output; f17a.png (6 via the bubble); f18b.png
- **Second tester:** a12.mjs on s3: circle on the floor, centre + Shift+click on the inner wall edge, Constraints > Dimension: 'Distance 5.12 mm (locked)'. Typed 6, Enter: still 5.12, no message, no command added (last command is the addRelation with value 5.12). Correction on scope: the same gesture on a sketch line works (a13.mjs: rectangle line, Dimension gives 'Length 16.82 mm (locked)', typed 50 Enter gives 'Length 50 mm'). So the fix holds for a one-part dimension and fails for a distance between a sketch point and a body edge (possibly any two-part distance). The bubble overlapping the circle and the first dimension becoming invisible were not checked.
- **Where (sure, size S):** app/src/interaction/control/modal.ts:375-386 (doTyped, `ownNumber` at 381); app/src/interaction/operations.ts:728-743 (autoOp); app/src/interaction/actions.ts:139-142 (run: `had` -> setRelationValue)
- **Cause:** A digit typed with a selection starts the dimension op only when `ownNumber` holds: EVERY selected part must be `origin === "drawn"` and a corner, line or circle. A circle centre plus a body edge (or the world origin) fails that test, so the code falls to `autoOp`, which returns null for a mixed selection: the key does nothing and nothing is said. The rule-4 code in actions.ts (number typed next becomes setRelationValue) is fine but is never reached for a two-part distance to a body or world part.
- **Mend:** In modal.ts:381 let `ownNumber` be true when at least one selected part is a drawn corner/line/circle and the rest are body edges/corners/faces or world parts (anything `startOp(sc, sel, "dimension")` then accepts; it already measures through actionsFor). autoOp gives null for such mixed selections, so nothing else is displaced. If startOp refuses, say why instead of staying silent.
- **Touches:** dec_sketch_typed_sizes_hold rule 4 (in_2586); dec_typing_standard
- **Existing test:** app/test/relations-ui.test.ts
- **Replay:** `prototypes/walkthrough-2026-12-12/f360/` and `f360-verify/`

## onshape-dimension-two-things-typed-value-ignored

**Dimension between a corner and the origin: preselecting with Shift+click fails, and the number typed right after making it is ignored**

- **Is:** major, bug, mend; recorded as fixed, still seen (`sketch-dimension-type-refused`); second tester: confirmed; issue `dimension-ignores-typed-number`
- **After the retry:** A Dimension between a corner and the origin needs Shift on the second click (the prompt does not say so, and in Edit sketch the Shift+click hides the axes), and the number typed after it is ignored without a word.
- **Steps:** Draw the six profile lines of recipe R, Esc, click blank (300,600). (a) Click the corner (819,450), Shift+click the origin (700,450). (b) Right click (300,250) > Constraints > Dimension, click the corner (819,450), click the origin (700,450). (c) Same but Shift+click the origin; move the mouse to (500,650); type 10, Enter. (d) Click the 9.99 bubble (758,450), Ctrl+A, 10, Enter.
- **Expected:** Onshape: D, click the two things, type the value, Enter. The record says a number typed after Dimension now sets the value.
- **What happened:** (a) the origin is not added to the selection; in Edit sketch the Shift+click instead hides the axes and planes (the origin dot is their eye button). (b) the second click replaces the selection; the prompt 'two things to measure between' does not say Shift is needed. (c) a locked 'distance 9.99' is made and the bar clears; typing 10 + Enter changes nothing and says nothing (value stays 9.99; twice, f11 and f12). (d) works (setRelationValue 10). Typed lengths also show no dimension on the sketch unless the line is selected.
- **Evidence:** f09.mjs, f10.mjs, f11.mjs, f12.mjs outputs; f11-b.png (9.99 bubble after typing 10), f10-c.png (axes gone).
- **Second tester:** Own replay (v3.mjs, v4.mjs). (a) click corner then Shift+click origin: selection stays ['d/e_001.p0']; in Edit sketch the same Shift+click hides the axes/planes (the origin dot is the eye button). (b) Dimension, click corner, plain click origin: selection becomes ['w/O'] only, nothing made, prompt still 'Select a line, a circle or an arc, or two things to measure between first' (no word about Shift). (c) with Shift on the second click a locked distance 9.99 is made; typing 10 shows no number box at all and Enter leaves value 9.99, no message. (d) clicking the 9.99 bubble, Ctrl+A, 10, Enter works (setRelationValue 10). So rule 4 of dec_sketch_typed_sizes_hold (number typed next is the new value) does not hold for a two-thing distance: regressed-or-not-fixed is the right label.
- **Where (sure, size S):** (typed value) app/src/interaction/control/modal.ts:381 (ownNumber); (Shift+click on the origin) app/src/ui/worldorb.ts:23-24 and app/src/main.ts:276, 1003 (the origin dot takes the click and toggles `world:toggle` unless a tool, op, picking or awaiting is on); (second plain click replaces) app/src/interaction/control/pointer.ts:212-218 (settleAwaiting) and 662-676 (doClick adds only for `awaiting.many`); (prompt) app/src/interaction/constraintlist.ts:25
- **Cause:** Three things. The typed 10 is dropped because `w/O` is a world part, so `ownNumber` is false and autoOp is null (same as f360-dimension-then-number-ignored). The origin dot is a DOM button over the origin that swallows every click, Shift or not, and hides the axes; it is only passive while something waits. While Dimension waits, a plain click replaces the selection (only `many` items add), so the second click leaves only `w/O`, and the prompt text never mentions Shift.
- **Mend:** (1) Widen `ownNumber` (modal.ts:381) as in f360-dimension-then-number-ignored. (2) main.ts:1003: also make the orb passive when something is selected or a sketch is open (or let a Shift/Ctrl click through in worldorb.ts), so the origin can be added to a selection. (3) In doClick treat a click as adding while a `c:` constraint entry waits (as pointer.ts:689 does for picksMany); see precise-dimension-tool-one-click for the part that needs the owner.
- **Touches:** dec_sketch_typed_sizes_hold rule 4; in_463 (the origin dot); in_951 (an item that waits)
- **Same cause as:** `f360-dimension-then-number-ignored`
- **Existing test:** app/test/awaiting.test.ts
- **Replay:** `prototypes/walkthrough-2026-12-12/onshape/` and `onshape-verify/`

## precise-typed-number-after-dimension-ignored

**Constraints > Dimension between a line and a body edge, then typing 10 Enter: nothing happens and nothing is said**

- **Is:** major, bug, mend; recorded as fixed, still seen (`sketch-dimension-type-refused`); second tester: confirmed; issue `dimension-ignores-typed-number`
- **After the retry:** Constraints > Dimension between a sketch line and a body edge locks 10.2 and a typed 10 + Enter opens no box and changes nothing; only clicking the bubble's number first works.
- **Steps:** Block + pocket rectangle sketch as above (rectangle drawn at about 10.2, 7.14). Click the pocket's left line (800,283), Shift+click the block's left edge (700,254). Right click (400,650) > Constraints > Dimension (a locked '10.2' bubble appears). Type 10, press Enter.
- **Expected:** The number just typed sets the new dimension (Inventor's edit box opens on placing a dimension). The audit says this was fixed for a single line.
- **What happened:** No box opens, the relation stays distance=10.200000000000001, no message. The value can only be changed by clicking the small number inside the bubble first (tooltip 'Type a new number'), then typing. Ran three times, same result.
- **Evidence:** prototypes/walkthrough-2026-12-12/precise/f07.mjs (three runs), f07d.png; f08.mjs shows the bubble route working
- **Second tester:** v3.mjs (two runs): pocket left line + block left edge selected, Constraints > Dimension adds distance=10.200000000000001; typing 10 shows no box (no input on the page), Enter changes nothing, message null, relation still 10.2. Clicking the bubble's number and typing 10 works (setRelationValue 10). dec_sketch_typed_sizes_hold rule 4 says 'the number typed next is its new value', and the audit says that was seen in a page for a single line, so for a two-part (line to body edge) dimension the recorded fix does not hold: REGRESSED-OR-NOT-FIXED is right.
- **Where (sure, size S):** app/src/interaction/control/modal.ts:375-386 (doTyped, `ownNumber` at 381)
- **Cause:** Same as f360-dimension-then-number-ignored: the selection is a drawn line plus a body edge, `ownNumber` is false because the edge is not `origin === "drawn"`, autoOp returns null for the mixed pair, so no box opens and nothing is said.
- **Mend:** The widening of `ownNumber` in modal.ts:381; the typed 10 then goes through startOp 'dimension' and actions.ts:139-141 turns it into setRelationValue on the 10.2 relation.
- **Touches:** dec_sketch_typed_sizes_hold rule 4 (in_2586)
- **Same cause as:** `f360-dimension-then-number-ignored`
- **Existing test:** app/test/relations-ui.test.ts
- **Replay:** `prototypes/walkthrough-2026-12-12/precise/` and `precise-verify/`

## sw-dimension-then-typed-number-ignored

**Constraints > Dimension locks the current measured value and the number typed next is ignored without a word**

- **Is:** major, bug, mend; recorded as fixed, still seen (`sketch-dimension-type-refused (audit: 'Typed number now sets the value, seen in a page')`); second tester: confirmed; issue `dimension-ignores-typed-number`
- **After the retry:** Constraints > Dimension between a circle centre and a body edge locks the measured 13.97 and a typed 12 + Enter is ignored without a word; it only works after clicking the number inside the bubble.
- **Steps:** In the hole sketch above: click the circle centre, Ctrl+click the plate's end edge (a bubble '13.97' shows). (A) right click (1150,700) > Constraints > Dimension, then type 1 2 Enter. (B) with the measured bubble showing, just type 1 2 Enter. Scripts f20.mjs (A) and f21.mjs (B).
- **Expected:** Smart Dimension: pick two things, type the value, Enter. Here the bubble's own tooltip says the number can be typed.
- **What happened:** (A) a distance relation is added locked at 13.969999999999999 and stays there after '12' Enter (bubble still 13.97, bar 'Free: 3 ways'). (B) nothing is added. No message either time. It only works when I first click the number inside the bubble ('Type a new number'), then type, then Enter (f22.mjs) - while outside a sketch, typing with two points selected does start a dimension (f26), so the rule is not even consistent.
- **Evidence:** f20.mjs: relation value 13.969999999999999 after typing 12; f21.mjs: no new relation; f20-dim12.png; f22.mjs: value 12 after clicking the number
- **Second tester:** Own script v4.mjs: circle centre + Ctrl+click the plate end edge (bubble 'Distance 13.97 mm (measured: click the number to type one and lock it)'). (B) typed 12 Enter: no relation added, no message. (A) ring > Constraints > Dimension: relation distance locked at 13.969999999999999; typed 12 Enter: still 13.97, bar 'Free: 3', no message. Via 'Type a new number' in the bubble it does become 12 (v5). So rule 4 does not hold for a point-to-body-edge distance: REGRESSED-OR-NOT-FIXED stands. Caveat: in my run A followed B in the same page.
- **Where (sure, size S):** app/src/interaction/control/modal.ts:375-386 (doTyped, `ownNumber` at 381)
- **Cause:** Same as f360-dimension-then-number-ignored: `ownNumber` needs every selected part to be drawn, and the plate's end edge is a body part, so neither case (A) (after Dimension) nor (B) (typing straight over the measured bubble) opens the dimension op; autoOp returns null for centre + edge and the keys are dropped silently. Outside a sketch two drawn points pass the test, hence the inconsistency the tester saw.
- **Mend:** The one-line widening of `ownNumber` in modal.ts:381 described under f360-dimension-then-number-ignored; it mends both (A) and (B), since commit goes through actions.ts `run`, which changes the existing relation or adds a locked one.
- **Touches:** dec_sketch_typed_sizes_hold rule 4 (in_2586); dec_typing_standard
- **Same cause as:** `f360-dimension-then-number-ignored`
- **Existing test:** app/test/relations-ui.test.ts
- **Replay:** `prototypes/walkthrough-2026-12-12/sw/` and `sw-verify/`

## change-dimension-tool-then-number-fillets-the-solid

**In a sketch, Constraints > Dimension then centre + body edge + a typed number fillets the solid instead of dimensioning**

- **Is:** major, bug, mend; new (`sketch-dimension-type-refused (related, different outcome)`); second tester: confirmed; issue `dimension-tool-ends-after-first-click`
- **After the retry:** Dimension tool, then centre, then a body edge: the second click says 'already true', drops the tool and selects the hidden bottom edge, so the typed 30 + Enter fillets the solid while the sketch is open.
- **Steps:** 1400x900, http://localhost:5173/ . Right click (1000,650) > Sketch > Rectangle, click world (-30,-20), type 60 Tab 40 Enter, Exit sketch, 10 Enter. Right click the top face > Sketch > Circle, click the middle, 20 Enter, Exit sketch, 15 Enter (boss). Right click the boss top > Sketch > Circle, click at world (2,1,25), 8 Enter. Right click twice at (1150,300) (first ends the tool, second opens the ring) > Constraints > Dimension. Click the circle's centre (724,438). Click the base's left edge (343,391). Type 30, Enter.
- **Expected:** SolidWorks Smart Dimension / Fusion D: tool, entity, entity, place, type gives a 30 mm dimension from the hole centre to the edge. At worst a refusal that leaves the model alone.
- **What happened:** After the second click the bar says 'That is already true of this sketch (the other constraints make it so), so it was not added', which is untrue for a centre-to-edge distance. The Dimension tool is gone without a word, the body's hidden bottom edge (z=0) is now selected and the bar shows Fillet / Chamfer / Constant / Variable. The typed 30 + Enter adds an edgeMod fillet of 30 mm to the solid while the sketch is open: volume 28712.39 -> 22907.35, bbox x min -30 -> -22.36, the sketch bar disappears, message 'the fillet could not be made as a smooth round ... made as a region'. Same result on a second run. The working route (click centre, Shift+click edge, click the number in the bubble) is undiscoverable from the tool.
- **Evidence:** prototypes/walkthrough-2026-12-12/change/c05.mjs (run twice), c05b.png (Fillet bar inside Sketch 3), c05c.png (part cut, sketch bar gone)
- **Second tester:** Replayed from an empty page (v05.mjs). After Constraints > Dimension the bar says 'Dimension: Click it (Esc to leave)' and 'Select a line, a circle or an arc, or two things to measure between first'. Click centre (724,438): selected, tool still on. Click base left edge: message 'That is already true of this sketch ... so it was not added', selection becomes the hidden bottom edge b/body/e@-30,20,0~-30,-20,0, bar shows Fillet / Chamfer / Constant / Variable and 'Length 40'. Typed 30 + Enter: edgeMod step added, volume 28712.39 -> 22907.35, bbox x min -22.36, sketch bar gone, 'fillet could not be made as a smooth round ... made as a region'. Identical numbers to the report.
- **Where (sure, size S):** app/src/interaction/control/pointer.ts:212-218 (settleAwaiting) and 662-676 (doClick: a plain click replaces the selection while a constraint waits); app/src/interaction/actions.ts:105-110 (actionsFor: a lone body edge stands for the sketch line under it, sketchOfEdge); app/src/interaction/session.ts:345-351 ('already true'); app/src/interaction/control/modal.ts:375-386 (doTyped -> autoOp); app/src/interaction/operations.ts:737 (autoOp: body edges -> 'edge', the fillet)
- **Cause:** While Dimension waits, the click on the centre fits nothing and stays; the plain click on the base edge REPLACES the selection, so the item sees one body edge, which actionsFor maps to the base sketch's line under it: 'length' is enabled, runs, and is refused as already true (that side is locked at 40). The waiting is over and the body edge is left selected; doTyped has no check for an open sketch, so the digits go to autoOp, which opens Fillet / Chamfer for a body edge, and Enter makes a 30 mm edgeMod.
- **Mend:** Two small changes: (1) in doClick, while a `c:` constraint entry waits, add the clicked part to the selection instead of replacing it (as pointer.ts:689 does for picksMany), so centre then edge gives the centre-to-edge distance; (2) in doTyped (modal.ts:375-386) do not start autoOp's 'edge' (or any body op) from a typed digit while `s.sketchOn` is set; say that the number has nothing to go to. With the `ownNumber` widening the typed 30 then sets the new distance.
- **Touches:** dec_typed_number_goes_where_it_is_aimed (in_2582); dec_typing_standard; dec_constraints_say_what_they_do rule 2; in_951
- **Same cause as:** `precise-dimension-tool-one-click`
- **Existing test:** app/test/awaiting.test.ts
- **Replay:** `prototypes/walkthrough-2026-12-12/change/` and `change-verify/`

## f360-concentric-hole-left-behind

**A hole snapped concentric to its boss does not follow the boss when the wall is changed: it ends up off-centre and breaks through the boss wall**

- **Is:** major, bug, owner decides first; a recorded choice that still trips (`dec_hints_place_only; dec_body_mates (in_2070 'nothing is constrained unless asked')`); second tester: by-design; issue `snap-makes-no-constraint`
- **After the retry:** A hole circle snapped concentric to its boss stores only a bare point, so when the wall is edited the boss moves and the hole stays, breaks through the boss and nothing says so; this is the recorded rule that a snap places and makes no constraint (dec_hints_place_only).
- **Steps:** 1400x900. Load prototypes/walkthrough-2026-12-12/f360/s6.cad.json with Ctrl+O (box 70x45x25, Hollow 2, Fillet 3, Sketch 2 = 5 mm circle dimensioned 6 mm from both inner walls, Extrude 21, Sketch 3 = 2.2 mm circle drawn on the boss top with the pointer snapped on the boss centre (tool hint 'concentric', cursor 8,8,23), Extrude -21). History (32,32), click 'Hollow 2 mm' (120,176), pencil (258,175), type 3, Enter. Close the list, zoom on the boss. Scripts f22.mjs (how the hole was drawn), f27.mjs, f28.mjs.
- **Expected:** Fusion: a circle snapped to a centre gets a coincident/concentric constraint, so the hole stays in the boss after Change Parameters. At least an offer to keep it, or a warning that the hole left the boss.
- **What happened:** The boss moves to 9,9 (its 6 mm dimensions hold), the hole stays at 8,8: it is off-centre, and its edge reaches the boss surface (1.41 + 1.1 > 2.5). No message. Volume 23977.46, which matches boss and hole both still being cut, so nothing flags it. No offer to keep 'concentric' was visible after drawing (f22b.png).
- **Evidence:** f28a.png (hole at the edge of the boss, sketch circle shown at the old spot); f22.mjs hover output hints:['concentric']; f27.mjs volume 23977.458
- **Second tester:** Replayed from a fresh page (my script a4.mjs, s6.cad.json, History > Hollow 2 mm > pencil > 3 > Enter). Volume 23977.458, row reads 'Hollow 3 mm', no message. Zoomed screenshot a4_zoom.png shows the small circle off-centre and breaking through the boss outline. The commands show the hole's centre stored as a bare point [8,8,23] with only a diameter relation, while the boss has two locked 6 mm distances. This is the recorded rule (dec_hints_place_only: a snap or hint 'places the point ... and makes no constraint'; its 'Not built' list includes the suggestions group offering the satisfied ones). By design, but an incoming Fusion user will trip on it exactly as described: silent, and the result is a broken part.
- **Where (sure, size S):** app/src/interaction/control/pointer.ts:627-637 (doClick, figure finished: the snap is only recorded in `snapped`, to be offered); app/src/interaction/control/modal.ts:288 (commitFigure: the concentric relation is made only when settings.sketch.hintConstraints); app/src/shared/settings.ts:48 (hintConstraints, default false)
- **Cause:** A circle whose centre snapped to another circle's centre gets a concentric relation only behind `settings.sketch.hintConstraints` (default false); otherwise the snap is kept in `snapped` and shown as an amber offer. The figure itself stores a bare centre point, so nothing ties the hole to the boss when the wall changes. Finishing by a typed size + Enter goes through commitFigure, which does not record `snapped` at all, so no offer shows either (matches 'no offer visible').
- **Question:** Owner question: should a centre snapped onto a body's circular edge or another circle's centre make Concentric at once (an exception to dec_hints_place_only, as rectangles keep theirs), or stay an offer? If it stays an offer: (a) may the offer also be raised when the figure is finished by a typed number (commitFigure records `snapped` as pointer.ts:627-637 does), and (b) should a later change that leaves a snapped-but-untied figure off its target say so? `hintConstraints` already brings the old behaviour back but has no settings page.
- **Touches:** dec_hints_place_only (in_1328, in_1329); dec_body_mates (in_2070)
- **Existing test:** app/test/arcsnap.test.ts
- **Replay:** `prototypes/walkthrough-2026-12-12/f360/` and `f360-verify/`

## onshape-line-profile-flexes-into-cone-faces

**A profile drawn with Line + typed lengths gets no horizontal/vertical, one later dimension tilts it invisibly, and the revolve then has cone faces that refuse a sketch**

- **Is:** major, bug, owner decides first; new (`constraints-03`); second tester: confirmed; issue `snap-makes-no-constraint`
- **After the retry:** A profile drawn with Line and typed lengths gets no horizontal or vertical, so one later dimension tilts it by 0.01 mm unseen and the revolve has cone faces that refuse a sketch; holding the lines square while drawing would add to the place-only hint rule.
- **Steps:** Recipe R but skip the six Horizontal/Vertical steps (draw the six lines with typed lengths, set the corner-to-origin dimension to 10, revolve 360 about Z). Esc, click blank (200,700), press Z. Click the disc's top face at (1104,450), press C, click (1104,450).
- **Expected:** Onshape applies horizontal/vertical while you draw along the inference line, so the profile stays square and its revolve has flat faces you can sketch on. Here the yellow dashed guides are shown while drawing, so the same is expected, or at least a face that is flat to 0.01 mm should take a sketch.
- **What happened:** Only the five typed lengths are stored (no horizontal/vertical). The 10 mm dimension moves one corner and the other lines tilt by 0.01 mm. After the revolve the body reports volume 74587.68 instead of 74612.83, bbox x max 44.975, hub radius 19.99. The disc's top face is 'b/body/s@CONE,...' and the bottom 'REVOLUTION_SURFACE'. C then a click on the face says 'Click on a surface to draw on' and draws nothing. With the six H/V constraints added by hand (24 more clicks) the same steps give a plane 'f@0,0,1,10' and the circle draws.
- **Evidence:** f15.mjs output and f15-d.png (message with the face lit); f17.mjs before/after the helper added H/V (CONE vs f@0,0,1,10; volume 74587.68 vs 74612.83).
- **Second tester:** Own replay (v2.mjs, no H/V): only five length relations exist after drawing; the origin distance is made as 9.99 and set to 10; after revolve volume 74587.68, bbox x max 44.975, y +-44.994; the disc top is 'b/body/s@CONE,-44.99,-44.99,10,...'; C + click on it gives 'Click on a surface to draw on' and nothing is drawn. With H/V (v1) the same recipe gives 74612.83 and a plane f@0,0,1,10 that takes a circle. Root is that the first click lands at r 9.99 rather than 10 and nothing holds the lines square.
- **Where (sure, size M):** app/src/interaction/control/pointer.ts:615-618 (doClick: a line's level/upright hints go to `snapped` as offers, made only with hintConstraints at 619-626); app/src/interaction/control/modal.ts:271-292 (commitFigure: a line finished by typed length + Enter keeps only its typed length, no snaps recorded); app/src/interaction/hints.ts:440-455 (hintRelations)
- **Cause:** A line gets Horizontal/Vertical only when `settings.sketch.hintConstraints` is on; by default the hint only places the end and is at most offered, and the typed-length path records no offer at all. So the profile has five lengths and nothing square, and the solver satisfies the later 10 mm dimension by tilting lines 0.01 mm; the revolve of a tilted line is a cone face. That the first click landed at 9.99 and that a nearly flat cone face refuses a sketch ('Click on a surface to draw on') were not traced.
- **Question:** Owner question: should a line drawn along the level or upright guide (and finished by a typed length) keep Horizontal/Vertical as its own, as a rectangle keeps its sides (an addition to the 'what stays' list of dec_hints_place_only), or only be offered? If offered only: record the snaps in commitFigure for the typed path so the amber offer shows, and consider one 'make all level/upright' offer. Separate small fix candidates: refuse or flatten a 0.01 mm tilt at the revolve, and let a cone face that is flat within tolerance take a sketch.
- **Touches:** dec_hints_place_only (in_1328, in_1329, in_2586); dec_sketch_lines_and_constraints; dec_sketch_typed_sizes_hold
- **Existing test:** app/test/revolve.test.ts
- **Replay:** `prototypes/walkthrough-2026-12-12/onshape/` and `onshape-verify/`

## precise-base-sketch-not-on-origin

**A rectangle started exactly on the origin with both sizes typed is still free: dragging one side moves the whole finished part**

- **Is:** major, migration-friction, owner decides first; a recorded choice that still trips (`dec_hints_place_only`); second tester: by-design; issue `snap-makes-no-constraint`
- **After the retry:** A rectangle started on the origin with both sizes typed is still free, and dragging one side later moves the whole finished part with no warning; the human asked that a snap only places (dec_hints_place_only).
- **Steps:** Fresh /. Right click (1000,200) > Sketch > Rectangle, click the origin (700,450), move, type 60 Tab 40 Enter. Build the rest of the part. Later: History > Sketch 1 > Edit this sketch, close History, drag the bottom side from (994,450) to (955,489).
- **Expected:** Inventor ties a point started on the projected origin with a coincident constraint, so the base sketch is fully constrained after two dimensions. A line drawn level gets Horizontal the same way.
- **What happened:** Only the 4 horizontal/vertical relations and the two lengths are stored; the bar says 'Free: 2 ways left to move'. The drag is accepted without a word and the whole body, pocket, hole and slot move: bounding box becomes -3.998,-3.998,0 to 56.002,36.002,15. Every later datum referred to the origin is now off by 4 mm. Slot lines drawn level are likewise only offered 'Horizontal: click to apply' in a small amber bubble 60 px away.
- **Evidence:** prototypes/walkthrough-2026-12-12/precise/f30.mjs + f30b.png (bbox after the drag), f03.mjs (relations of the first rectangle), f22.mjs (offer bubbles)
- **Second tester:** Seen (v7.mjs): first rectangle clicked on the origin with 60 Tab 40 stores only 2 horizontal, 2 vertical and 2 length relations; after the extrude, History > Sketch 1 > Edit this sketch shows 'Free: 2 ways left to move'; dragging the bottom side by 40 px moves the whole body with no message (bbox -6.15,-6.15,0 to 53.85,33.85,15, history +1). dec_hints_place_only (accepted, in_1328/in_1329) says a snap only places and makes no constraint, the human asked for exactly that. By design, but an Inventor/FreeCAD user expects the origin coincidence and will move a finished part by accident; no warning that later features ride along.
- **Where (sure, size M):** app/src/interaction/control/pointer.ts:627-634 (snaps of a rectangle recorded only for `isPlace` hints); app/src/interaction/hints.ts:20; app/src/interaction/control/modal.ts:271-292 (commitFigure, typed path); app/src/interaction/control/handles.ts:640-650 (a drag of a side is settled and run with no warning that steps ride on it)
- **Cause:** Same as sw-sketch-not-tied-to-origin: the first corner on the origin is a placed point only (no relation, and no offer exists for 'on the origin'), so the sketch has 2 free ways. A later drag of a side is an ordinary accepted move of the whole figure; the steps built from it are remade where it now is, and nothing in the drag path says that a body follows.
- **Question:** Owner question (with sw-sketch-not-tied-to-origin): tie a first point put on the origin (made at once, or one amber offer 'Fix to origin'), or leave it? And separately, within the place-only rule: when a drag moves a sketch that steps were built from, should the app say so once ('Sketch 1 moved: the body made from it moved with it; undo takes it back') or ask before moving a used sketch that is not fully defined?
- **Touches:** dec_hints_place_only (in_1328, in_1329); dec_sketch_follows_body
- **Same cause as:** `sw-sketch-not-tied-to-origin`
- **Existing test:** app/test/sketchmode.test.ts
- **Replay:** `prototypes/walkthrough-2026-12-12/precise/` and `precise-verify/`

## precise-dimension-tool-one-click

**The Dimension tool started with nothing selected locks the first thing clicked and ends; the second click on the block edge opens Fillet / Chamfer**

- **Is:** major, migration-friction, owner decides first; a recorded choice that still trips (`dec_dimensions_measure_then_lock, dec_relations_standard; constraints-08`); second tester: confirmed; issue `dimension-tool-ends-after-first-click`
- **After the retry:** The Dimension tool started with nothing selected ends on the first click (saying that line's length is 'already true'), and the second click selects a body edge and opens Fillet / Chamfer; select-first-then-command is the recorded design.
- **Steps:** In the pocket sketch with nothing selected: right click blank > Constraints > Dimension (bar: 'Dimension: Click it (Esc to leave)' and 'Select a line, a circle or an arc, or two things to measure between first'). Click the pocket's left line (800,283), then click the block's left edge (700,254).
- **Expected:** Inventor's D: click the first entity, click the second, place, type the value. FreeCAD is the same with the constraint tools.
- **What happened:** The first click tries to lock that line's own length ('That is already true of this sketch... so it was not added') and the tool is over. The second click selects the body edge and the bottom bar turns into Fillet | Chamfer | Constant | Variable | Two distances inside the sketch. The working order is the reverse of every CAD program: select both things first, then the command. The prompt 'Click it' does not say what 'it' is.
- **Evidence:** prototypes/walkthrough-2026-12-12/precise/f06.mjs, f06b.png, f06c.png
- **Second tester:** v4.mjs: nothing selected, Constraints > Dimension: bar 'Dimension: Click it (Esc to leave)' plus 'Select a line, a circle or an arc, or two things to measure between first'. First click on the pocket's left line: 'that is already true of this sketch (the other constraints make it so), so it was not added...' and the tool is over. Second click on the block edge just selects it and the bar becomes Fillet | Chamfer | Constant | Variable | Two distances with 'Length 40' inside the open sketch. Selection-first is the recorded design (measure then lock), so BY-DESIGN-BUT-HURTS is the right label; the one-click tool mode that cannot take a second entity and the 'Click it' prompt are the parts an incoming user trips on.
- **Where (sure, size M):** app/src/interaction/control/modal.ts:626-632 (doRunAction `why:`: a dimmed item pressed becomes `awaiting`); app/src/interaction/control/pointer.ts:212-218 (settleAwaiting: runs the item the moment the selection makes it enabled); app/src/interaction/controller.ts:121; app/src/interaction/constraintlist.ts:25 (Dimension stands for diameter, radius, length, distance); app/src/interaction/session.ts:345-351 ('already true')
- **Cause:** There is no Dimension tool mode: a constraint pressed with nothing selected only waits, and `settleAwaiting` runs it as soon as the selection fits ANY of the things it stands for. One line fits 'length', so the first click makes a length relation (refused as already true, since the side's length is locked) and the waiting ends; the next click is an ordinary selection of the body edge, whose own handle is Fillet / Chamfer. 'Click it' is the generic `leaveHint` text.
- **Question:** Owner question: select-first is the recorded design (dec_dimensions_measure_then_lock, in_951). Should Dimension (and the two-part constraints) started with nothing selected instead take clicks one after another: each click adds to the selection, a one-part result (a line's length) is made only on Enter / right click or when the second click is on blank space, and a second part makes the distance? Pieces: an `awaiting` flag like `many` for `c:` entries in doClick (pointer.ts:662-676), settleAwaiting not firing on the first fit for entries that can take two parts, the prompt naming what to click, and no body handle (Fillet / Chamfer) while a sketch constraint waits.
- **Touches:** dec_dimensions_measure_then_lock; dec_relations_standard; in_951; constraints-08 (dec_constraints_say_what_they_do)
- **Existing test:** app/test/awaiting.test.ts
- **Replay:** `prototypes/walkthrough-2026-12-12/precise/` and `precise-verify/`

## sw-free-count-includes-other-sketch

**A fully dimensioned sketch on a face still says 'Free: 2 ways left to move' (it counts another sketch on the same face)**

- **Is:** major, bug, mend; new (`constraints-03 / dec_untouched_items_2026_12_12 (status line built, compiled only)`); second tester: confirmed-with-correction
- **After the retry:** A fully dimensioned sketch on a face still says 'Free: 2 ways left to move' because the count takes in another sketch on the same plane, and the count changes to 4 after a save and reopen.
- **Steps:** Build plate + flange (bracket()), sketch on the plate top face, two circles of 6.5 (typed diameter, locked), each centre dimensioned 12 from the end edge and 12 from a side edge (select centre, Ctrl+click edge, click the number in the bubble, type 12, Enter). Click blank. Read the bottom line. Then drag circle 1's centre from model (68,12) to (60,20). Scripts f23.mjs and f26.mjs (first version).
- **Expected:** SolidWorks: 'Fully Defined' in the status bar and black geometry once every circle has its diameter and two locating dimensions.
- **What happened:** The bar says 'Free: 2 ways left to move'. The count went 4 -> 3 -> 2 for the first circle's two dimensions and stayed 2 after the second circle was fully dimensioned. Dragging the centre is refused ('Delete constraint to proceed'), so nothing in this sketch can move. The two free ways belong to Sketch 2 (the flange rectangle on the same face, already extruded and hidden): opening Sketch 2 for edit shows the same 'Free: 2' (f41). I can never get 'Fully defined' for Sketch 4, and no status line at all was shown for Sketch 2 and Sketch 5 right after drawing (f11, f29).
- **Evidence:** f23.mjs: bar 'Free: 2 ways left to move' with relations diameter + 2 distances on both circles; f26 first run: bar '... 12 | Delete constraint to proceed'; f41.mjs: 'Free: 2 ways left to move | Sketch 2'
- **Second tester:** Own script v5.mjs with only ONE circle in Sketch 4 (diameter 6.5 locked, centre 12 from the end edge and 12 from the side edge): bar went 4 -> 3 -> 2 and stayed 'Free: 2 ways left to move' although nothing in Sketch 4 can move (the drag is refused with 'the Distance constraint holds what it would move'). Opening Sketch 2 (v10) shows the same 'Free: 2', so the two free ways are the unfixed flange rectangle's. Corrections/additions: (1) simpler repro than reported, one circle is enough; (2) after saving and reopening the same file (v7), opening Sketch 4 said 'Free: 4 ways left to move' with the same three dimensions in place, so the count is also not stable across a reload; (3) a double click on a History row gave a 'New sketch' on w/XY whose bar said 'Fully defined: nothing in this sketch can move' (v11). I did not check the 'no status line right after drawing' part beyond seeing it appear only after the first Esc.
- **Where (sure, size M):** app/src/interaction/frame.ts:1445-1453 (sketchStateWords); app/src/compiler/solve.ts:309-317 and 355 (solveScene: relations grouped by plane, one `dof` per plane); app/src/compiler/solve.ts:76-86 (newModel.cornerId: a point enters the system only when a relation names it)
- **Cause:** The words are made from `outcome.solve.planes.find((p) => p.plane === s.sketchOn.ref).dof`, the solver's count for every relation on that plane, so another sketch on the same face (the flange rectangle, 2 free ways) is counted into the open one. The count also only covers points some relation names, so it is not a count of the sketch's own freedom. Why it reads 4 after a save and reopen was not found (guess: the distances to body edges are not yet re-bound to their edges, or the report is of the first solve pass, compile.ts:89/121).
- **Mend:** Count for the open sketch only: in sketchStateWords solve (or have solveScene also report) the relations whose drawn parts belong to the open sketch (`part.sketch` equal to the open sketch's id), with every other part held fixed, and take that dof; include the sketch's points that no relation names. Then check the reopen case against it.
- **Touches:** dec_untouched_items_2026_12_12 (constraints-03, in_2684); dec_clean_engine_design (solver per plane)
- **Existing test:** app/test/compiler.test.ts
- **Replay:** `prototypes/walkthrough-2026-12-12/sw/` and `sw-verify/`

## sw-sketch-not-tied-to-origin

**A rectangle started on the origin is not tied to it; nothing shows dimensions or 'defined' on the geometry itself**

- **Is:** major, migration-friction, owner decides first; a recorded choice that still trips (`dec_untouched_items_2026_12_12 ('The outline is not recoloured'); constraints-03`); second tester: confirmed; issue `snap-makes-no-constraint`
- **After the retry:** A rectangle started on the origin with both sizes typed gets no relation to the origin, so a drag moves the whole figure, and its dimensions are not drawn unless a line is selected; the un-recoloured outline is a recorded choice and the missing origin tie follows the place-only snap rule.
- **Steps:** Fresh /, right click (1100,200) > Sketch > Rectangle, click the origin (702,452), type 80 Tab 50 Enter, Esc. Read the bar; drag the right side from model (80,25) to (100,40). Scripts f4.mjs, f5.mjs, f8.mjs.
- **Expected:** SolidWorks snaps the first corner to the origin with a coincident relation, so 80 x 50 typed gives a fully defined (black) sketch with both dimensions drawn on it.
- **What happened:** The corner lands on [0,0,0] but no relation is recorded: 'Free: 2 ways left to move', and the drag moves the whole rectangle off the origin (f5-drag.png). The locked 80 and 50 are not drawn anywhere unless a line is selected; fully defined and free sketches look the same apart from the one line of text at the bottom. Getting to 'Fully defined: nothing in this sketch can move' needed Constraints > Fix, then a click on the corner (and see sw-origin-corner-click-toggles-axes for why the other order fails).
- **Evidence:** f5.mjs bar 'Free: 2 ways left to move'; f5-drag.png; f8.mjs relations list ends with kind 'fixed' and bar 'Fully defined...'; f4-rect.png (no dimensions drawn)
- **Second tester:** Own script v2.mjs: corner clicked on the origin, 80 Tab 50 Enter. Relations recorded: horizontal/vertical x4 and two lengths, nothing to w/O; bar 'Free: 2 ways left to move'. Dragging the right side moved the whole rectangle to x 20..100, y 15..65 (v2-drag.png). No dimension is drawn on the unselected figure. The not-recoloured outline is a recorded choice; the missing coincidence with the origin is not recorded anywhere I found, so that half is a plain gap rather than by design. Opinion on severity stands for an incoming SolidWorks user.
- **Where (sure, size M):** app/src/interaction/control/pointer.ts:627-634 (doClick: only hints that pass `isPlace` are recorded for a rectangle's corners); app/src/interaction/hints.ts:20 (isPlace: onLine, onCircle, midpoint only); app/src/interaction/control/modal.ts:271-292 (commitFigure, the typed path: tool's own relations and typedLocks only); app/src/interaction/frame.ts:752-761 (shownConstraints: nothing selected, nothing shown)
- **Cause:** A rectangle makes its four horizontal/vertical relations and the typed lengths (typedLocks); a corner put on the origin is only a placed point: there is no hint kind for 'on the origin' (isPlace covers on a line, on a circle, midpoint), and the typed + Enter path records no snaps at all, so neither a relation nor an offer to `w/O` exists. Dimensions are drawn only for selected parts (shownConstraints), so the locked 80 and 50 are invisible until a line is clicked.
- **Question:** Owner question: when the first point of a figure is put exactly on the origin, should the sketch be tied there (Coincident/Fix made at once, an exception to dec_hints_place_only like the rectangle's own lines), offered as one amber bubble ('Fix to origin'), or left as now? The offer needs: a snap record for a corner on `w/O` in pointer.ts:627-634 and in commitFigure for the typed path, and a row that makes coincident/fixed for it. Second question: should an open sketch draw its locked dimensions with nothing selected (see change-opened-sketch-shows-no-dimensions)?
- **Touches:** dec_hints_place_only (in_1328, in_1329); dec_untouched_items_2026_12_12 (constraints-03: outline not recoloured); in_1332
- **Existing test:** app/test/sketchmode.test.ts
- **Replay:** `prototypes/walkthrough-2026-12-12/sw/` and `sw-verify/`

## onshape-hv-multiselect-refused-with-wrong-prompt

**Three lines selected + Constraints > Horizontal applies nothing and says 'Select a line ... first'**

- **Is:** minor, ux, mend; recorded as fixed, still seen (`constraints-08`); second tester: confirmed
- **After the retry:** Constraints > Horizontal with three lines selected applies nothing and shows two prompts at once, one saying 'Select a line ... first' although lines are selected.
- **Steps:** Draw the six profile lines of recipe R, Esc, click blank. Click (1027,450), Shift+click (1086,331), Shift+click (878,153) (three lines selected). Right click (300,250) > Constraints > Horizontal.
- **Expected:** Onshape: select several lines, press H, all become horizontal. At least the real reason ('one line at a time').
- **What happened:** No constraint is made. The ring stays open and dimmed with Horizontal lit; the bar shows two prompts at once: 'Horizontal: Click it (Esc to leave)' and 'Select a line, two points, or a face or an axis of a body first', although three lines are selected. The same double prompt appears for Dimension with nothing selected. One line at a time works (four clicks per line).
- **Evidence:** f18.mjs output, f18-b.png; f07-a.png for the Dimension variant.
- **Second tester:** Own replay (v4.mjs): three lines selected (d/e_001.s0, e_005.s0, e_009.s0), Constraints > Horizontal: history stays 11, no relation; bar shows both 'Horizontal: Click it (Esc to leave)' and 'Select a line, two points, or a face or an axis of a body first' while the three lines are still selected. One line at a time works (used in my flange recipe).
- **Where (sure, size S):** app/src/interaction/actions.ts:120-122 (actionsFor: a row is offered only when `row.pair.length === sel.length`); app/src/interaction/control/pointer.ts:278-283 (ring entries: no action and no `refused` -> why `select ${e.what} first`); app/src/interaction/control/modal.ts:626-632 (doRunAction `why:`: a why that starts with 'select' makes the item wait); app/src/interaction/frame.ts:705 (confirm bubble repeats the why)
- **Cause:** With three lines selected no relation row has three parts, so Horizontal has neither an enabled action nor a refused one with its own reason; the entry falls back to 'select a line, two points, ... first'. Because that text starts with 'select', pressing it puts the item in `awaiting`: the bar says 'Horizontal: Click it (Esc to leave)' and the bubble says the why, although lines are selected. Two texts (bar + bubble) are the designed pair; the wrong one is the 'select ... first'.
- **Mend:** For the one-part entries (c:horizontal, c:vertical, c:fixed): when every selected part alone resolves the entry, enable it in pointer.ts:278-283 and in doRunAction's last lines (modal.ts:861-866) run a batch of one addRelation per part. At the least give a why that does not start with 'select' ('one line at a time: 3 are selected') so it is said and nothing waits.
- **Touches:** dec_constraints_say_what_they_do rule 4 (constraints-08, in_2590); in_666, in_951
- **Existing test:** app/test/awaiting.test.ts
- **Replay:** `prototypes/walkthrough-2026-12-12/onshape/` and `onshape-verify/`

## change-opened-sketch-shows-no-dimensions

**A sketch opened for editing shows none of its dimensions until a line is clicked**

- **Is:** minor, migration-friction, mend; new; second tester: confirmed; issue `dimensions-shown-only-when-selected`
- **After the retry:** A sketch opened for editing shows none of its dimensions until a line or point is clicked.
- **Steps:** Ctrl+O F.cad.json, History, pencil on 'Sketch 1'.
- **Expected:** Edit Sketch shows every dimension (60, 40) so I double click the one to change.
- **What happened:** A bare rectangle. The locked 60 appears only after clicking the bottom line, the 40 only after clicking a side. For Sketch 3 I must click the centre point to see 33 and 22. The good part: the model is rolled back to the sketch while editing Sketch 1, and 'Free: 2 ways left to move' is shown.
- **Evidence:** c23a.png, c24x.mjs
- **Second tester:** v08.mjs / v08a.png: History > pencil on 'Sketch 1' shows a bare rectangle with the axes, no 60 or 40; the 60 appears only after clicking the bottom line ('Free: 2 ways left to move' then shown). Found no decision that says locked sizes are hidden until selected in an opened sketch.
- **Where (sure, size S):** app/src/interaction/frame.ts:752-761 (shownConstraints); app/src/interaction/annotations.ts:343-360 (annotationsOf0: one selected part shows its own, two what joins them, more none); app/src/interaction/control/modal.ts:754 (view:constraints, 'All constraints')
- **Cause:** Constraint and dimension bubbles are built only from the selection (`annotationsFor(sc, sel, ...)`), from bodies whose constraints were asked for, or from everything when 'All constraints' is on. An open sketch with nothing selected therefore draws none of its dimensions; that is the rule of in_1332 applied to dimensions too.
- **Mend:** In shownConstraints, while `s.sketchOn` is set, add the annotations of the open sketch's locked numbers (relations with a value: length, distance, diameter, radius, angle) via `annotationsOf(sc, ids)`, leaving Horizontal/Vertical and the like to selection as now. It changes what in_1332 hides, so confirm with the owner that dimensions (not all constraints) are always shown in an open sketch.
- **Touches:** in_1332; dec_hide_structural_constraints; in_1157 (All constraints); q_sketch_grid_and_dimensions
- **Existing test:** app/test/relations-ui.test.ts
- **Replay:** `prototypes/walkthrough-2026-12-12/change/` and `change-verify/`

## laptop-stray-relation-badge-on-body-face

**Selecting any face of a body shows a yellow 'Horizontal' or 'Vertical' badge of the hidden sketch on the solid**

- **Is:** minor, bug, mend; new; second tester: confirmed; issue `stray-constraint-badge-3d`
- **After the retry:** Selecting any face of a body shows a yellow 'Horizontal' or 'Vertical' relation badge on or below the solid while the sketch is hidden.
- **Steps:** 1280x720, /?demo=box. Click the top face (about 620,160): a yellow round '—' badge titled 'Horizontal' appears at (620,299), in the middle of the front face. Esc. Click the right end face: 'Vertical' at (500,506). Click the front face: 'Vertical' at (710,506). Same on the iPad after extruding my own plate: tap the top face, 'Horizontal' at (380,688) below the body's corner.
- **Expected:** A selected face shows its outline and its arrow only. Sketch relation marks belong to an open or shown sketch.
- **What happened:** A relation badge of the hidden base sketch's line is drawn through or beside the solid each time a face made from that line is selected. To a newcomer it reads as a stray minus button on the part.
- **Evidence:** f21.mjs (three faces, badge title and position printed); f11-1.25-a.png; s20.png middle panel (iPad).
- **Second tester:** v3.mjs at 1280x720 on the demo box: top face (620,160) selected shows a yellow round minus badge titled 'Horizontal' at (620,299), in the middle of the front face (v3a.png); the end face at (450,330) gives 'Vertical' at (450,506); the front face at (800,330) gives 'Vertical' at (800,506), both below the body. The sketch is hidden at the time. Nothing in docs/decisions makes a sketch relation mark on a selected body face intended; the audit only mentions the constraint badge for touch size.
- **Where (sure, size S):** app/src/interaction/suggest.ts:192-204 and 221-232 (mateFar / matesFor); app/src/interaction/frame.ts:582, 637 (barSuggest); app/src/main.ts:1078-1093 (act row); app/src/ui/bubbles.ts:181-185
- **Cause:** Same as f360-stray-constraint-badge: it is the offer of a mate with the world for the selected face ('Horizontal' for a level face, 'Vertical' for an upright one), shown at once because the face already stands that way, drawn as an amber round button with only the label as its title, in the row under the selected part's screen box at the click's x. It is not a relation of the hidden base sketch's line.
- **Mend:** As for f360-stray-constraint-badge: title and padlock that say it is an offer to keep the face level/upright (main.ts:1081, bubbles.ts:184); not offering it at once for a face that is already so is the owner's rule in dec_body_mates. On touch the button is 26 px, so the title cannot help there: the icon needs the offer padlock.
- **Touches:** dec_body_mates (in_2046 to in_2048, in_2065)
- **Same cause as:** `f360-stray-constraint-badge`
- **Existing test:** app/test/suggestmates.test.ts
- **Replay:** `prototypes/walkthrough-2026-12-12/laptop/` and `laptop-verify/`

## sw-dimension-bubble-covers-the-hole

**The dimension bubble sits on top of the small circle it dimensions; no witness lines; dimensions vanish when nothing is selected**

- **Is:** minor, ux, mend; known, still open (`constraints-12 (fixed for the dragged bubble), constraints-03`); second tester: confirmed; issue `dimensions-shown-only-when-selected`
- **After the retry:** A dimension's bubble is drawn on top of the small circle it dimensions with no witness lines, and with nothing selected no dimension is drawn at all.
- **Steps:** Hole sketch: select the circle centre and Ctrl+click the plate end edge; add the dimension. Look at f20-dim12.png and f22-bottom.png; click blank and look again (f22-end.png).
- **Expected:** Smart Dimension places the number where I click, outside the geometry, with extension lines; all dimensions stay visible while the sketch is open.
- **What happened:** The '13.97' pill is drawn over the 25 px circle so the circle is almost completely hidden (f20-dim12.png); the '12' pill covers the lower half of it (f22-bottom.png). Only two tiny arrow heads show what is measured. With nothing selected no dimension is shown at all, so I cannot review a sketch's dimensions at a glance.
- **Evidence:** f20-dim12.png, f22-bottom.png, f23-holes.png
- **Second tester:** Own screenshots v4-A2.png and v7-blank2.png: the '13.97' / '12' pill sits right on the 25 px circle, of which only a sliver of the left rim shows; no extension or witness lines; with nothing selected (v5 after a blank click, v7 before the drag) no dimension is drawn at all. The judgement about wanting dimensions always visible is opinion, but the covering is plain to see.
- **Where (sure, size S):** app/src/interaction/annotations.ts:199-206 (place, case "distance": `at: mid(a, b)`, span `off: false, plain: true`); app/src/interaction/annotations.ts:438-447 (withDimArrows: witness lines and the stand-off only when `sp.off`); app/src/ui/bubbles.ts:342 (a bubble with a span is `onSpot`); app/src/interaction/frame.ts:752-761 (shownConstraints)
- **Cause:** A distance's bubble is put at the middle of the measured way and, having a span, stands ON that spot; only a length (`off: true`) is moved off its line by `dimOffsetPx` with thin witness lines. For a 12 to 14 mm distance beside a 6.5 mm circle the pill is wider than the way it measures and covers the circle. With nothing selected `shownConstraints` returns nothing unless 'All constraints' is on.
- **Mend:** Give the distance span `off: true` (with `from` set to the dimensioned figure's middle so it stands outside), so withDimArrows moves the bubble off by dimOffsetPx and draws the two witness lines; or do so only when the span on screen is shorter than the bubble. The 'nothing selected' half is change-opened-sketch-shows-no-dimensions.
- **Touches:** dec_bubble_layout (in_2084, in_2664); in_1909 (a distance is a thin line with the number on it); constraints-12
- **Existing test:** app/test/relations-ui.test.ts
- **Replay:** `prototypes/walkthrough-2026-12-12/sw/` and `sw-verify/`

## sw-stale-delete-constraint-offer

**'Delete constraint to proceed' and a dimension chip stay on screen after clicking away and leaving the sketch**

- **Is:** minor, bug, mend; new (`constraints-02 (partly-fixed)`); second tester: confirmed-with-correction
- **After the retry:** After a refused drag the 'Delete constraint to proceed' pill and its dimension chip stay on screen through a click on blank space, and can appear with no sketch open; staying after 'Exit sketch' was not reproduced.
- **Steps:** In the fully dimensioned hole sketch (holes() in build.mjs): drag circle 1's centre from model (68,12) to (60,20) (refused). Click blank (300,750). Click 'Exit sketch'. Script: first version of f26.mjs (drag, blank click, exit), screenshot f26-exit.png. Same leftover text in the bar after f8.mjs's refused drag + Exit sketch.
- **Expected:** A fully defined sketch just does not move (SolidWorks). If an offer to delete a constraint is shown at all, it goes away with the next click and certainly when the sketch is closed.
- **What happened:** In the 3D view after Exit sketch a dark pill 'Delete constraint to proceed' and a '12' locked chip still float over the plate next to the hole. One click on it would delete a dimension of a closed sketch. Offering to delete constraints as the answer to an accidental drag is itself risky for someone who dimensions everything on purpose.
- **Evidence:** f26-exit.png; f8.mjs bar after exit: 'Saved | Delete constraints to proceed'; f8-drag.png
- **Second tester:** Own script v7.mjs (Sketch 4 open, circle fully dimensioned, drag of its centre refused): the dark pill 'Delete constraint to proceed' and the '12' chip appear and are still there after a click on blank space (v7-blank2.png). Correction: after 'Exit sketch' they were gone in my run (v7-exit.png shows a clean 3D view), so I did not reproduce the leftover in the 3D view after leaving through the button. In another run (v5) where the sketch had been left with Esc, a refused drag in the straight view outside sketch mode also raised the pill and it survived a blank click, so the offer can be on screen with no sketch open. The stale-after-click part is real; 'survives Exit sketch' is not reproduced.
- **Where (sure, size S):** app/src/interaction/controller.ts:281-286 (flash set from session.conflict); app/src/interaction/control/viewing.ts:147 (the only place it ends: `now - flash.at >= settings.flash.ms`); app/src/shared/settings.ts:109 (flash.ms 4500, holdMs 1000); app/src/interaction/frame.ts:701 (refusal button); app/src/interaction/controller.ts:382 (exitSketch does not clear it); app/src/interaction/session.ts:345-351 (the refusal, not tied to sketch mode)
- **Cause:** The pill and the flashed constraint's chip live in `state.flash`, which is cleared only by its 4.5 s timer (longer while the pointer is on the button) or by pressing the button; no click, selection change or Exit sketch clears it, so it rides through a click on blank space. The refusal is raised by `run` for any refused drag, sketch open or not, so it can show with no sketch open.
- **Mend:** In the controller's reduce (controller.ts, next to line 281) drop `flash` (and `session.conflict`) when the input is a click or pointer-down that is not the refusal button, and in the `exitSketch` case; keep the timer for the untouched case.
- **Touches:** inv_constraint_uniformity (in_366: the offer stays long enough to read and press); dec_constraints_say_what_they_do
- **Existing test:** app/test/relations-ui.test.ts
- **Replay:** `prototypes/walkthrough-2026-12-12/sw/` and `sw-verify/`

## f360-stray-constraint-badge

**A 'Horizontal' or 'Vertical' sketch badge floats in the 3D view whenever a body face is selected**

- **Is:** polish, bug, mend; new; second tester: confirmed; issue `stray-constraint-badge-3d`
- **After the retry:** Selecting a body face draws a 'Horizontal' or 'Vertical' constraint badge in empty space below the click; whether it belongs to a hidden sketch or to the face was not established.
- **Steps:** Load s2.cad.json, click the top face (870,300): a round orange '—' badge titled 'Horizontal' appears at (870,476), on the X axis. Load s12.cad.json, hide Body 2 in History > Bodies, click the floor (900,290): badge at (900,522), in empty space below the model. Also f20.mjs (711,459), f24.mjs ('Vertical' at 683,432), f35b.png.
- **Expected:** Nothing from a hidden sketch is drawn when a body face is picked.
- **What happened:** The badge of a constraint of a hidden sketch is drawn and is hoverable, away from anything it belongs to.
- **Evidence:** f09e.png, f20a.png, f35b.png, f49d.png; see() output 'Horizontal @870,476'
- **Second tester:** a14.mjs on s2: floor face selected at (870,370): a round orange badge titled 'Horizontal' at (870,527), in empty space below the model (a14_f870.png). Outer side wall selected at (850,450): 'Vertical' at (850,543). a15.mjs on s5: boss top selected, 'Horizontal' at (711,459). The badge takes the click's x and sits well below it. I did not establish whether it comes from a hidden sketch, as the tester guesses, or is meant to describe the picked face (it read Horizontal for a Z-normal face and Vertical for a Y-normal one); either way it floats away from anything it belongs to.
- **Where (sure, size S):** app/src/interaction/suggest.ts:192-204 (mateFar, the `one` branch) and 221-232 (matesFor); app/src/interaction/frame.ts:582 and 637 (onParts / barSuggest: mate offers go to the row of buttons); app/src/main.ts:1078-1093 (actAnnotations, actRow); app/src/ui/bubbles.ts:181-185 (act bubble: title is the bare label, amber edge)
- **Cause:** It is not a mark of a hidden sketch. One flat body face selected is offered the mate with the world 'Horizontal' (mate:horizontal) or 'Vertical', and `mateFar` returns 0 (shown at once) exactly when the face is already level or upright. main.ts draws that offer as a round amber `act` button titled only with the label, in a row placed under the selected part's screen box at the click's x (`[cx, b + GAP]`), which is why it hangs below the body under the click.
- **Mend:** Smallest: give the button a title that says what it is and does (e.g. `${label}: click to keep this face so (lock)`) and the offer padlock, in main.ts:1081 / bubbles.ts:184. Whether a face that is already level should offer it at once at all (send it behind the '...' by returning FAR in mateFar's `one` branch) is the rule the owner approved in in_2046 to in_2048 and in_2065, so that part needs the owner.
- **Touches:** dec_body_mates (in_2046, in_2047, in_2048, in_2065); in_1952 / in_1946 for the row beside the part
- **Existing test:** app/test/suggestmates.test.ts
- **Replay:** `prototypes/walkthrough-2026-12-12/f360/` and `f360-verify/`

## sw-stray-constraint-glyph-in-3d

**A Horizontal constraint bubble from the hidden first sketch floats in empty space in the 3D view**

- **Is:** polish, bug, mend; new (`leftovers (nothing left over when something is taken away)`); second tester: confirmed-with-correction; issue `stray-constraint-badge-3d`
- **After the retry:** With a body face selected a 'Horizontal' constraint bubble floats in empty space under the body in the 3D view; that it comes from the hidden first sketch was not established.
- **Steps:** Plate built (Sketch 1 hidden after extrude), flange rectangle drawn on the top face, Exit sketch, click the strip at (760,462) so the top face is selected. Look below the plate at about (760,665). Script f12.mjs, screenshot f12-strip.png. A fainter one shows at (694,710) behind the ring in f10-ring.png (titled 'Horizontal').
- **Expected:** No sketch relation glyphs outside an open sketch, and none for a hidden sketch.
- **What happened:** An orange-ringed '-' bubble hangs in empty space under the body.
- **Evidence:** f12-strip.png (760,665); f10.mjs titled list 'Horizontal @694,710'
- **Second tester:** Own script v3.mjs: after the flange rectangle and Exit sketch, with the plate top face selected, an orange-ringed '-' bubble titled 'Horizontal' sits at (760,666) in empty space under the plate (v3-strip.png). I also see one under the origin corner with Sketch 2 open on bracket3 (v10-line.png, about (672,518)). Correction: I could not establish that it belongs to the hidden first sketch; it may be a relation of the just-drawn sketch or an offer for the selection, drawn away from what it is about. Either way a constraint glyph floats in the 3D view with nothing next to it.
- **Where (sure, size S):** app/src/interaction/suggest.ts:192-204 and 221-232 (mateFar / matesFor); app/src/main.ts:1078-1093 (act row under the part); app/src/ui/bubbles.ts:181-185
- **Cause:** Same as f360-stray-constraint-badge: with the plate's top face selected the mate offer 'Horizontal' (keep this face level, a mate with the world) is drawn as an amber round button in the row placed under the selected part's screen box at the click's x. It does not come from the hidden first sketch. The one seen with Sketch 2 open under the origin corner was not traced (probably a sketch offer bubble for the selected line).
- **Mend:** As for f360-stray-constraint-badge: a title and padlock that say it is an offer to lock the face level; hiding it for a face that is already level is the owner's rule (dec_body_mates).
- **Touches:** dec_body_mates (in_2046 to in_2048, in_2065)
- **Same cause as:** `f360-stray-constraint-badge`
- **Existing test:** app/test/suggestmates.test.ts
- **Replay:** `prototypes/walkthrough-2026-12-12/sw/` and `sw-verify/`

