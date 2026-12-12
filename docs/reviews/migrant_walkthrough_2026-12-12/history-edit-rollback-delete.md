# history-edit-rollback-delete (23: 11 major, 9 minor, 3 polish)

Part of `docs/reviews/migrant_walkthrough_2026-12-12.md` (`in_2689`): read its "Limits" and "How to use" first.


## change-broken-step-gives-no-reason-and-no-repair

**A fillet whose edge was removed by an earlier change shows only a red cross: no reason on the row, in the bar or as a tooltip, nothing with the list closed, no way to re-pick the edge**

- **Is:** major, bug, mend; recorded as fixed, still seen (`history-broken-step-message-and-cascade; dec_broken_and_rolled_back_say_so point 2 ('a step that could not be made says why in plain words ... the message, the History row and the refusal use it')`); second tester: confirmed
- **After the retry:** A fillet whose edge was removed shows only a red cross: no reason on the row, in the bar or as a tooltip, nothing with the list closed, its pencil box takes no typing, and the edge cannot be picked again.
- **Steps:** Ctrl+O G.cad.json. History (32,32). Drag the teal roll-back bar up to just under 'Extrude 4 mm'. Click the vertical corner edge at world (30,-20,5), click 'Chamfer' in the bar, type 8, Enter. Scroll the list down, click the last faded 'Extrude 10 mm' row (goes to the end). Hover and click the red 'Fillet 5 mm ✕' row. Press Esc to close the list. Open it again, click the pencil of 'Fillet 5 mm ✕', type 2, Enter, Esc.
- **Expected:** At the failed step: 'Fillet: its edge is no longer on the body, pick it again', a re-select of the edge (Fusion's edit feature shows the lost reference, SolidWorks shows a rebuild error with What's Wrong), and a warning mark visible with the tree closed.
- **What happened:** The row is red with ✕ and nothing else: bar message empty, kernel errors {}, row tooltip only 'Choose this step: what it is about is lit' / 'Double click to rename'. With the list closed nothing on screen says a step failed (only 'Saved'). The pencil opens a 'Size (mm) 5' box inside the row that does not take the keyboard: typed 2 + Enter changes nothing and says nothing. No re-pick exists. Good part: the other two fillets and all later steps still build (volume 26020.10 = expected), so the cascade is fixed.
- **Evidence:** c33.mjs, c34.mjs; c33g.png (red row, no text), c34a.png (list closed, no sign), c34c.png (Size box)
- **Second tester:** v03.mjs / v04.mjs on G.cad.json: rolled back under 'Extrude 4 mm' (cursor 18/30), chamfer 8 on edge (30,-20), clicked last faded row: volume 26020.10, row 'Fillet 5 mm ✕' red, message null, kernel errors {}. Hover and click on the red row: no message; only titles 'Choose this step: what it is about is lit', 'Double click to rename', pencil, trash. Esc: screen shows only 'Saved' (v03e.png), no mark on the History icon. Pencil on the broken row: a 'Size (mm)' input with 5 appears in the row; typed 2 + Enter left it at 5, no message, nothing changed. The same pencil on the healthy 'Fillet 5 mm' takes a typed 2 at once ('Fillet 2 mm'), so the dead box is specific to the broken step. Later steps and the other fillets do build.
- **Where (sure, size M):** app/src/ui/panel.ts:129 (row.title = r.error) overwritten at :188 (row.title = 'Choose this step...') and :132 (label.title rename hint); app/src/interaction/frame.ts:698 (the reason exists: skipped gives 'left out, the model goes on without it: ...') and :1171; app/src/ui/panel.ts:195-206 (the number box is not focused); app/src/interaction/control/modal.ts:1149-1152 and :1164 (reopenRound null, so only the list's number box); app/src/ui/controls.ts:66
- **Cause:** The reason is worked out and put on the row as its tooltip, but the same loop then sets row.title to 'Choose this step: what it is about is lit' for every History step and the label has its own rename tooltip, so it is never seen; nothing puts it in the bar when the row is chosen. frame.ts:698 also passes raw outcome.errors, without plainError, unless `skipped` is set. With the list closed the icon has no mark for broken steps. The pencil of a fillet whose edges are gone cannot open the round operation (reopenRound returns null), so only a number box appears in the row, and it is never given focus, so typed keys go to the page. Re-picking the edge is recorded as not built.
- **Mend:** panel.ts: keep the error as the row's and label's title (set it after line 188) and show it as a second small line under a broken row. On select of a row with an error, put the reason in the bar. Focus the first field input when r.open. Add a broken-steps mark on the History icon. Use panelErrors() in all three branches at frame.ts:698. The repair (open the round op with no edges and let the edge be picked again, then setStepParams with new parts) is the larger piece.
- **Touches:** dec_broken_and_rolled_back_say_so point 2 and its 'Not done: the repair itself'; dec_failed_round_leaves_the_rest (named by the tester; I did not find that file by name)
- **Existing test:** app/test/historynav.test.ts
- **Replay:** `prototypes/walkthrough-2026-12-12/change/` and `change-verify/`

## change-delete-step-with-dependants-never-asks

**Trash or Delete on a step that later steps depend on removes it at once: no question, no message**

- **Is:** major, bug, mend; recorded as fixed, still seen (`history-delete-warnings-inconsistent; dec_history_inspect_2026_12_12 item 9 ('asking once when later steps use it')`); second tester: confirmed-with-correction; issue `delete-step-no-warning`
- **After the retry:** The bin or Delete on a step that later steps use removes it at once with no question, against the recorded 'asking once'; the Delete key path only says afterwards that a sketch no longer follows the body.
- **Steps:** Open prototypes/walkthrough-2026-12-12/change/G.cad.json with Ctrl+O. Click History (32,32). (a) Hover 'Extrude 15 mm' (the boss), click its trash icon (290,223). (b) Ctrl+Z, hover 'Body 1 · Extrude 10 mm', click its trash (290,127). (c) Ctrl+Z, click the row 'Extrude 15 mm' so it is lit, press Delete.
- **Expected:** The recorded behaviour: 'N later steps use what this step made and will not work without it: press delete again'. SolidWorks lists the dependent features in a confirm dialog; Fusion warns and marks them.
- **What happened:** (a) The boss is gone after one click, message is empty; Sketch 3 and Chamfer 1 mm turn red, volume 26286.45 -> 22358.41. (b) The base is gone after one click, message empty; only the boss is left floating at z 10..25 (volume 3928.04) with Sketch 2, Sketch 4, three fillets, Sketch 5 and Sketch 6 red. (c) Delete key: same as (a), no ask. The trash icon sits 32 px from the pencil. Ctrl+Z does bring everything back.
- **Evidence:** c28.mjs (boss), c29.mjs first version (base: 'trash base once' msg=null, vol 3928.04) and c29.mjs (Delete key); c28a.png, c29a.png
- **Second tester:** v01.mjs, v02.mjs on G.cad.json. Trash on 'Extrude 15 mm': gone in one click, message null, volume 22358.41, Sketch 3 and Chamfer 1 mm red. Trash on 'Body 1 · Extrude 10 mm': gone in one click, message null, volume 3928.04, bbox z 10..25, Sketch 2/4/5/6 and three fillets red. Row lit + Delete key: removed at once, no ask. Correction: the Delete key path is not wordless; afterwards the bar says 'Sketch 3 was drawn on a face of the body that is gone: it stays where it was drawn and no longer follows the body' (after the fact, not a question). Item 9 of the decision ('asking once when later steps use it') is not what the page does. Ctrl+Z restored 26286.45 each time.
- **Where (sure, size M):** app/src/interaction/control/modal.ts:1077-1084 (doPanelRow) and :905 (doDelete sends the lit step to the same code); app/src/interaction/objects.ts:78-87 (bodiesOfSelection); app/src/interaction/session.ts:369-370
- **Cause:** `mine` is only the bodies named x_<step id>, and `users` only later steps whose parts are, in the scene as it is now, a body or a body part of one of those. A boss added to Body 1 made no body (mine empty). For the base, later steps name drawn parts or edges a fillet has since consumed (no longer in sc.parts), and sketches on its faces are not steps, so users is empty. The question is never reached; the Delete key runs the same code, and the sentence about Sketch 3 is the after-the-fact adrift message.
- **Mend:** Same mend as f360-delete-step-one-click-no-warning: count dependants by a dry run of removeStep (new errors, failed, adrift) or by later steps and sketches on the same body, then ask once through the deleteAsk that already exists (controller.ts:251 clears it on the next press).
- **Touches:** dec_history_inspect_2026_12_12 item 9
- **Same cause as:** `f360-delete-step-one-click-no-warning`
- **Existing test:** app/test/historynav.test.ts
- **Replay:** `prototypes/walkthrough-2026-12-12/change/` and `change-verify/`

## change-clicked-face-does-not-find-its-feature

**Clicking a face does not show which step made it, even with the History list open, and shows no current value**

- **Is:** major, missing-feature, missing feature; new; second tester: confirmed
- **After the retry:** Clicking a face does not show which step made it, even with the History list open: no row lights, the list does not scroll, and no command goes from a face to its step.
- **Steps:** Ctrl+O G.cad.json. History (32,32). Click the pocket floor at world (20,-12,6). Also double click the boss top face at (-4,-5,25).
- **Expected:** SolidWorks: the feature highlights in the tree and its dimensions appear on a double click. Fusion: right click > Edit Feature, or the timeline icon highlights. This is how I find the step to change in a part someone else made.
- **What happened:** The face turns teal with a double arrow; no row is lit, the list does not scroll, no number is shown. A double click selects the whole body. The only route is to guess among five 'Extrude 10 mm' rows and click each to see what lights in the view.
- **Evidence:** c20.mjs / c20b.png, c43.mjs / c43e.png
- **Second tester:** v09.mjs with the History list open: click on the pocket floor selects b/body/f@0,0,1,6, face teal with a double arrow, no row lit, list not scrolled, no number until I type (v09b.png). Double click on the boss top selects the whole body (b/body/o); that part is by design (dec_cross_section, in_1387: a double click selects the body). No command in the ring or the list goes from a face to its step.
- **Where (sure, size M):** app/src/interaction/faceedit.ts:305 (faceEdit: the step a face belongs to, already known); app/src/interaction/control/modal.ts:1101-1117 (partsOfStep: step to faces only); app/src/interaction/controller.ts:181 (stepSel is cleared when the selection changes in the view); app/src/interaction/frame.ts:698 (litStep(panel, s.stepSel, ...)); app/src/ui/panel.ts:190 (scrollIntoView only for a flashed row)
- **Cause:** The link exists one way only: a row chosen lights the faces its step made. A click in the view never sets stepSel; on the contrary, a change of selection clears it. No ring item or command goes from a face to its step.
- **Pieces:** Feature. Pieces: (1) in the controller, when the selection becomes one body face (or edge) and the History list is open, set stepSel from faceEdit(scene, ref).step, falling back to the step of the body's id (stepOfBody) for faces with no step of their own; (2) panel.ts: scroll a newly lit row into view; (3) a ring or bar item 'Edit the step that made this' that calls doStepPencil with that id, for when the list is closed. Exists: faceEdit, litStep, stepSel, doStepPencil. Gap: faces of cuts whose faceEdit does not name a step.
- **Touches:** dec_model_panel (in_2007: a chosen row lights what it is about); dec_cross_section / in_1387 (a double click selects the body, by design)
- **Existing test:** app/test/modelpanel.test.ts
- **Replay:** `prototypes/walkthrough-2026-12-12/change/` and `change-verify/`

## change-cuts-that-fall-off-the-part-are-silent

**After an early sketch is made much smaller, cuts that no longer touch the part are not flagged anywhere**

- **Is:** major, ux, mend; new; second tester: confirmed
- **After the retry:** After an early sketch is made much smaller, cuts that no longer touch the part are not marked anywhere: no red row, no message.
- **Steps:** Ctrl+O F.cad.json. History, pencil on 'Sketch 1'. Click the rectangle's bottom line at world (5,-20,0), click the number 60 in its bubble, type 20, Enter. Exit sketch. Read the list (scroll it) and the bar.
- **Expected:** SolidWorks: rebuild errors on the cut features that no longer intersect; Fusion: yellow warnings on the timeline. The through hole in the boss was the point of the part, so losing it must be said.
- **What happened:** Body is 20 x 40 x 25, volume 12408.58, kernel errors {}, no message, no red row. The Ø8 hole (33 mm from the left edge, now at x=23, off the part), the pocket, two of the three repeated holes and one mirrored hole cut nothing; one hole is half on the edge. The list reads exactly as before. Geometry itself is consistent with the dimensions (I checked the volume by hand).
- **Evidence:** c25.mjs, c25c.png
- **Second tester:** v08.mjs on F.cad.json: pencil on Sketch 1, click bottom line, bubble 60 -> 20, Enter: volume 12408.58, bbox x -10..10, kernel errors {}, message null. After Exit sketch the list reads exactly as before, no red row, no message. Found no decision that says a cut that removes nothing should stay silent.
- **Where (plausible, size L):** app/src/compiler/kernel/occt/interpreter.mjs:2198-2210 (cutFrom: 'a tool apart from the bodies cuts nothing') and the cut-on-met-bodies function just above (doc comment at :2170); app/src/compiler/graph.ts:293 and :312 (a cut is an error only when no body is left); app/src/compiler/compile.ts:102-108 (skipped is the only per-step note besides errors)
- **Cause:** A cut whose tool meets no body is by construction a success that changes nothing: the kernel returns the target as it was and reports neither an error nor a note, and the graph only errors a cut when there is no body at all. Nothing between kernel and panel carries 'this step did nothing', so no row can be marked. I read the comments and the graph lines, not every branch of the boolean.
- **Mend:** Let the kernel op report a note when a cut's tool meets no body (or the volume is unchanged), carry it through compile.ts beside `skipped` (for example `idle`), show it as an amber row with a reason in panels/frame, and say it once in session.run when a change makes a step idle that was not before. Owner question: warn only (amber) or refuse the change as a failed step is refused?
- **Touches:** dec_per_body_checks (a boolean leaves the bodies it does not meet as they are); none found that says a cut that removes nothing should stay silent
- **Replay:** `prototypes/walkthrough-2026-12-12/change/` and `change-verify/`

## change-delete-first-sketch-no-warning

**Deleting Sketch 1 (the base of the whole part) is one click with no warning; the list then shows a ghost of the deleted sketch**

- **Is:** major, bug, mend; known, still open (`history-delete-warnings-inconsistent (audit: 'missing sketch warning not addressed')`); second tester: confirmed-with-correction; issue `delete-step-no-warning`
- **After the retry:** Deleting the base sketch is one click with no question, the list then shows a ghost row of the deleted sketch, later cuts that now cut nothing are unmarked, and the message is a run-on about four sketches rather than a warning.
- **Steps:** Ctrl+O G.cad.json. History (32,32). Hover 'Sketch 1', click its trash (290,79).
- **Expected:** A confirmation naming what depends on the sketch, or a refusal while a feature uses it (SolidWorks will not delete a sketch absorbed by a feature).
- **What happened:** Deleted at once. Message 'The sketch is deleted: Ctrl+Z brings it back' says nothing about 12 later steps. The base vanishes (volume 26286.45 -> 3928.04, bbox z 10..25). The list now starts with a red 'Extrude 10 mm ✕' followed by a child row 'Sketch 1 / as drawn', so the sketch just deleted is still listed. Sketch 2, Sketch 4, Sketch 5, Sketch 6 and three fillets are red, but 'Extrude 4 mm' and five 'Extrude 10 mm' cuts that now cut nothing are not marked.
- **Evidence:** c27.mjs, c27b.png
- **Second tester:** v02.mjs: trash on 'Sketch 1' deletes at once, volume 26286.45 -> 3928.04, kernel error {s_015:'a part of this step is gone'}. List then starts 'Extrude 10 mm ✕ | Sketch 1 | as drawn' (ghost row confirmed); Sketch 2, 4, 5, 6 and three fillets red; the later Extrude 4 mm and Extrude 10 mm cuts unmarked. Correction: the message I got was not 'The sketch is deleted: Ctrl+Z brings it back' but a four-fold run-on 'Sketch 2 was drawn on a face of the body that is gone: it stays where it was drawn and no longer follows the body; Sketch 4 ...; Sketch 5 ...; Sketch 6 ...'. Still no ask before, and nothing about the 12 later steps.
- **Where (sure, size M):** app/src/interaction/control/bodies.ts:53-64 (doDeleteSketch); app/src/interaction/actions.ts:382-388 (delete of drawn parts: 'an extrusion is not taken out: it is reported broken', in_251); app/src/interaction/panels.ts:226 with :103-118 (ghost child row); app/src/interaction/session.ts:369-370 (one sentence per adrift sketch joined with ';'); app/src/compiler/graph.ts:293 and :312
- **Cause:** doDeleteSketch runs the drawn parts' Delete at once: it never looks at whether a step is made from the sketch, and deleteAsk is not used. The extrude stays as a broken step; its figures now belong to no sketch, so the History's child rows for 'figures of no sketch' list it again from the per-figure names ('Sketch 1 / as drawn'). The message is the adrift sentence repeated for each sketch. Later cuts are unmarked because a cut is only an error when there is no body at all.
- **Mend:** In doDeleteSketch: when a step's sketchesOfStep includes the sketch, ask once (deleteAsk, 'N steps are made from this sketch...') or refuse. In sketchRows skip a figure whose outer refs are not in scene.parts. Fold the adrift message into one sentence with a count. The unmarked cuts are change-cuts-that-fall-off-the-part-are-silent.
- **Touches:** dec_review_rest_2026_12_12 (history-delete-warnings-inconsistent: 'missing sketch warning not addressed'); in_2251 (the sketch's cross)
- **Same cause as:** `change-delete-step-with-dependants-never-asks`
- **Existing test:** app/test/modelpanel.test.ts
- **Replay:** `prototypes/walkthrough-2026-12-12/change/` and `change-verify/`

## change-history-rows-cannot-be-told-apart

**History list for a 13-step part: cuts are 'Extrude N mm', five identical 'Extrude 10 mm', phantom 'Sketch 6 / as drawn' rows that duplicate a real sketch's name and renumber themselves**

- **Is:** major, ux, mend; known, still open (`history-row-order-and-names`); second tester: confirmed; issue `history-row-names`
- **After the retry:** In a 13-step part cuts read 'Extrude N mm' (five alike), auto-made 'Sketch N / as drawn' rows share a real sketch's name and renumber after every edit, and a sketch jumps to the bottom of the list when its feature is deleted.
- **Steps:** Ctrl+O G.cad.json, History (32,32), scroll the list. Then: roll back under 'Extrude 4 mm', add any fillet, click the last faded row; read the list again. Then delete 'Extrude 15 mm' and read the order.
- **Expected:** Feature names that tell cut from boss (Cut-Extrude1, Hole, Pocket), unique sketch names, a stable order (a sketch above the feature that uses it), one row per repeat.
- **What happened:** List: Sketch 1, Body 1 · Extrude 10 mm, Sketch 2, Extrude 15 mm, Sketch 3, Extrude 25 mm (the through cut), Sketch 4, Extrude 4 mm (the pocket), Fillet 5 mm, Fillet 5 mm, Fillet 3 mm, Chamfer 1 mm, Sketch 5, Extrude 10 mm, Extrude 10 mm, [Sketch 6 / as drawn], Extrude 10 mm, [Sketch 7 / as drawn], Sketch 6, Extrude 10 mm, Extrude 10 mm, [Sketch 9 / as drawn]. The bracketed child rows are sketches I never made; one shares the name of my real sixth sketch. After inserting one step they became Sketch 11, 12, 17. A boss edited to -5 still reads 'Extrude 5 mm'. After deleting the boss its 'Sketch 2' jumps to the bottom of the list; a slot sketch used by a cut is listed after the cut with an extra 'Sketch 8' before it. Renaming works (slow double click) but the typed name replaces the value ('Fillet 5 mm' -> 'Corner R5 left', the size is no longer shown).
- **Evidence:** c19c.png, c20d.png, c22.mjs, c34.mjs ('Sketch 11/12/17'), c28.mjs ('Sketch 2' last), c39.mjs ('Sketch 8 | Body 2 · Extrude 10 mm | Sketch 7')
- **Second tester:** Read in my own runs: list for G is Sketch 1, Body 1 · Extrude 10 mm, Sketch 2, Extrude 15 mm, Sketch 3, Extrude 25 mm, Sketch 4, Extrude 4 mm, Fillet 5 mm x2, Fillet 3 mm, Chamfer 1 mm, Sketch 5, Extrude 10 mm x2, 'Sketch 6 | as drawn', Extrude 10 mm, 'Sketch 7 | as drawn', Sketch 6, Extrude 10 mm x2, 'Sketch 9 | as drawn'. After inserting one chamfer the child rows read Sketch 11 / 12 / 17 (v03), after one more edit 12 / 13 / 18. After deleting the boss, 'Sketch 2' is the last row (v01). Rename-replaces-value and the -5 label not replayed.
- **Where (plausible, size M):** app/src/interaction/panels.ts:39 (stepLabel), :226 (child rows), :103-118 (sketchRows: 'Sketch <figure number or running count>'), :249 (sketchLabel), :234 (sketches of no step listed after all steps), :230 (label = names[id] ?? stepLabel); app/src/operation/sketchnames.ts:8-17 (withSketchNames)
- **Cause:** Read and sure: cuts read 'Extrude N mm' because stepLabel ignores mode and takes the absolute depth; the 'as drawn' child rows are numbered from the per-figure counter (sketchNames) while real sketches are numbered from their id, so the two can show the same name; a sketch whose step is deleted is 'of no step' and line 234 lists those after every step; a rename replaces the whole label, number included. Plausible: the child numbers jump after an insert because the tail is made again and its figures are numbered afresh by withSketchNames, or fall to the running count k when no name is found; I did not trace which.
- **Mend:** stepLabel: 'Cut N mm'. Child rows: stop calling them 'Sketch N' (they are copies with no sketch); say 'copy' or the source sketch's name. Place a sketch of no step where it was begun (before the first step made after it), not at the end. For a renamed step show the number after the name. One row per repeat is a separate grouping piece.
- **Touches:** dec_history_inspect_2026_12_12 item 8 ('the order of the sketch rows after a delete is not changed: it needs a look in a page'); dec_model_panel (in_2074: a sketch of no step is listed after the steps)
- **Same cause as:** `onshape-history-names-duplicate-and-cut-called-extrude`
- **Existing test:** app/test/modelpanel.test.ts ('a sketch no step is made from yet is listed after the steps' pins the order and would need bringing up to date)
- **Replay:** `prototypes/walkthrough-2026-12-12/change/` and `change-verify/`

## change-no-reorder-suppress-or-row-menu

**History rows cannot be dragged, suppressed or right clicked**

- **Is:** major, migration-friction, missing feature; known, still open (`history-missing-reorder-suppress`); second tester: opinion-stands; issue `history-tree-habits`
- **After the retry:** History rows cannot be dragged, suppressed or right clicked; also a double click followed by Enter with the name untouched adds a no-op rename to the undo list.
- **Steps:** Ctrl+O G.cad.json, History. Press on 'Chamfer 1 mm' and drag it above 'Fillet 5 mm'. Right click a row.
- **Expected:** Drag to reorder (all three programs), Suppress / Unsuppress to test a change without deleting, a row menu with Edit Sketch / Edit Feature / Suppress / Delete / Roll to here.
- **What happened:** Drag does nothing, right click does nothing. To try the part without a feature I must delete it and undo later, which also discards the redo. A fast double click on a row inserts a no-op 'rename' command into the undo list.
- **Evidence:** c36.mjs ('row drag', 'row rclick'), c22.mjs (first LAST line: rename k_001 to 'Sketch 1')
- **Second tester:** v10.mjs / v15.mjs: pressing on 'Chamfer 1 mm' and dragging above 'Fillet 5 mm' leaves the order unchanged; right click on a row adds nothing (same titles: select, rename, pencil, trash). No suppress anywhere in the row. A double click on 'Sketch 1' followed by Enter with the name untouched adds a command {type:'rename', id:'k_001', name:'Sketch 1'} (count 30 -> 31): the no-op rename in the undo list is real. The audit already lists reorder/suppress/menu as not built.
- **Where (sure, size S):** app/src/ui/panel.ts:120-190 (no drag or contextmenu on rows) and :134-139 (rename: input.value = r.label..., keep() always calls h.rename); app/src/interaction/controller.ts:427 (case 'rename' compares names[id] ?? '' with the typed name)
- **Cause:** Reorder, suppress and a row menu are not built (see f360-timeline-habits). The no-op rename: the box is filled with the shown label ('Sketch 1'); Enter or blur always sends it; the controller only skips when the typed name equals the stored custom name, which for a thing never renamed is '', so a rename command to its own default label is run and lands in the undo list. A panel rebuild while the box is open blurs it and does the same.
- **Pieces:** In panel.ts keep(): call h.rename only when input.value.trim() differs from the text the box started with. Or in controller.ts:427 also return `s` when the name equals the default label. Reorder, suppress and the menu: the pieces listed under f360-timeline-habits.
- **Touches:** dec_history_inspect_2026_12_12 item 8; dec_history_navigation; dec_insert_step
- **Same cause as:** `f360-timeline-habits`
- **Existing test:** app/test/modelpanel.test.ts
- **Replay:** `prototypes/walkthrough-2026-12-12/change/` and `change-verify/`

## f360-delete-step-one-click-no-warning

**The trash of a History step removes it on the first click with no warning, and nothing says two later sketches broke**

- **Is:** major, bug, mend; known, still open (`history-delete-warnings-inconsistent (partly-fixed); dec_broken_and_rolled_back_say_so`); second tester: confirmed; issue `delete-step-no-warning`
- **After the retry:** The bin of a History step that later steps depend on removes it on the first click with no question and no message, and with the list closed nothing on screen says two sketches broke.
- **Steps:** Load s12.cad.json. History (32,32). Click 'Hollow 2 mm' (120,176), click its trash (290,175) once. Close the list. Script f57.mjs (f56.mjs: a second click at the same spot deletes the Fillet row that moved up under the pointer).
- **Expected:** Fusion: deleting a feature that others depend on warns and lists them; afterwards the timeline shows yellow/red markers that stay visible. The audit says a second press is asked for ('press delete again').
- **What happened:** The Hollow is gone at once; bar message is empty. 'Sketch 2 ✕' and 'Sketch 3 ✕' are marked only inside the list; the boss and its hole are now buried in a solid block (volume 84633). With the list closed nothing on screen says steps failed: the History button has no mark and its tooltip is the plain one (f57b.png). A double click on the trash deletes two steps.
- **Evidence:** f57.mjs output (msg null, rows 'Sketch 2 ✕', 'Sketch 3 ✕'); f57a.png, f57b.png; f56.mjs output
- **Second tester:** a9.mjs on s12: History, click 'Hollow 2 mm', one click on 'Take this step out' (290,175): step gone at once, message null at 1.2 s and at 4 s, volume 22827 -> 84633, rows 'Sketch 2 ✕' and 'Sketch 3 ✕'. With the list closed (and the pointer moved) the page text is only 'Saved | X | Y | +Z' and the History button's tooltip is the plain 'History: the steps, the bodies and the sketches': nothing says steps failed. The audit's 'press delete again' is only a wording change (dec_review_rest), so STILL-OPEN is the right class. The double-click-deletes-two part was not replayed.
- **Where (sure, size M):** app/src/interaction/control/modal.ts:1077-1084 (doPanelRow, the step's cross); app/src/interaction/objects.ts:78 (bodiesOfSelection); app/src/ui/controls.ts:66 (behind: the only mark the History icon has); app/src/interaction/session.ts:369-370 (the adrift message)
- **Cause:** The ask only fires when a later step's parts resolve, in the scene as it is now, to a body named x_<this step>. A step that adds to or cuts an existing body (Hollow, a boss, a cut) made no body, so `mine` is empty; and later steps name drawn parts (d/...) or edges that are no longer in the scene, so `users` is empty too and removeStep runs at once. With the list closed nothing shows because the History icon only carries the rolled-back count: there is no mark for failed steps or adrift sketches, and the adrift sentence is only said when the kernel's answer is already there (not seen on the bin path).
- **Mend:** Work out `users` from what really depends on the step: later steps on the same body (b/ refs, params.body, enames naming x_<id>) and sketches whose plane is a face of that body, or a dry run of removeStep that counts new errors, failed and adrift; ask once when the count is above zero. Add a second mark on the History icon when outcome.errors, skipped, adrift or history.failed is not empty.
- **Touches:** dec_history_inspect_2026_12_12 item 9; dec_broken_and_rolled_back_say_so; dec_review_rest_2026_12_12
- **Existing test:** app/test/historynav.test.ts (no test names deleteAsk or 'delete again' today)
- **Replay:** `prototypes/walkthrough-2026-12-12/f360/` and `f360-verify/`

## f360-timeline-habits

**History list is not a timeline: right click does nothing, double click renames instead of editing, rows cannot be dragged, no suppress**

- **Is:** major, migration-friction, missing feature; known, still open (`history-missing-reorder-suppress (partly-fixed)`); second tester: opinion-stands; issue `history-tree-habits`
- **After the retry:** History rows have no right-click menu, cannot be dragged to reorder and cannot be suppressed, and a double click renames rather than edits; rolling back by the bar and editing by the pencil work.
- **Steps:** Load s6.cad.json, History (32,32). Right click 'Hollow 2 mm' (120,176). Double click 'Extrude 21 mm' (70,320) with a normal 140 ms gap. Drag the 'Fillet 3 mm' row (80,236) to (80,150). Drag the teal bar (167,445) to (167,250). Scripts f26.mjs, f35.mjs, f36.mjs, f55.mjs.
- **Expected:** Fusion: right click > Edit Feature / Suppress / Delete; double click = edit; drag a feature to reorder; drag the marker to roll back.
- **What happened:** Right click: nothing. Double click: a rename box (good for names, but it is the edit gesture in Fusion; a typed number goes into the name). Row drag: nothing. Bar drag: works well (rows after it grey, model rebuilt, a feature added there is inserted). Editing is the pencil at the right of a chosen row (works, undo and redo are one step each). No suppress anywhere.
- **Evidence:** f26.mjs output (same titles after right click); f55.mjs output (INPUT v='Extrude 21 mm'); f36.mjs output; f36a.png
- **Second tester:** Facts checked (a3.mjs, a9.mjs, a10.mjs): right click on a row changes nothing on screen; double click on 'Extrude 21 mm' opens a text box holding 'Extrude 21 mm' (rename); dragging the 'Fillet 3 mm' row up leaves the list as it was; dragging the teal bar up rolls the model back (cursor 13 of 18, later rows at 0.45 opacity). No suppress in the UI or in src. The audit already lists reorder, suppress and a context menu as not built.
- **Where (sure, size L):** app/src/ui/panel.ts:120-190 (row: click, label dblclick = rename at 131-146, no contextmenu or drag handler); app/src/main.ts:523 (contextmenu is only prevented); app/src/operation/history.ts:94-121 (remake, insertExec); app/src/interaction/control/modal.ts:1119 (doStepPencil)
- **Cause:** A row has listeners for click (select, or go to a faded step), a double click on the label (rename) and the three icons, nothing else. No command moves a command in the list and no step or command carries a suppressed flag.
- **Pieces:** Feature. Pieces: (1) a row menu on contextmenu, reusing ui/menu.ts, with Edit (doStepPencil), Rename, Roll to here (stepGo), Delete; (2) reorder: a History function that moves one command and calls remake() on the tail, keeping failures in `failed` as insertExec does, plus row drag in panel.ts; (3) suppress: a flag on the step that compiler/graph.ts skips, a command to set it and an icon on the row; (4) owner question: should a double click edit (the pencil) with rename moved to the menu or F2. Exists already: bar drag, pencil, bin, rename, insert at the cursor, failed-step bookkeeping.
- **Touches:** dec_history_navigation; dec_insert_step; dec_history_inspect_2026_12_12 item 8 (double click renames)
- **Existing test:** app/test/historynav.test.ts
- **Replay:** `prototypes/walkthrough-2026-12-12/f360/` and `f360-verify/`

## sw-edit-step-typed-size-wrong

**Editing the flange extrude from History: typed 44 gives 'Extrude 62.995 mm' (or 38 mm), not 44**

- **Is:** major, bug, mend; new (`gaps-08 (by-design measuring from the wall behind); history-edit-shows-no-current-value (declined)`); second tester: confirmed
- **After the retry:** Editing an extrude from its History pencil and typing 44 gives 'Extrude 62.995 mm' with no message, because the size is measured from the top of a later hole that does not exist at the rolled-back step.
- **Steps:** 1400x900. Open http://localhost:5173/ , Ctrl+O and choose prototypes/walkthrough-2026-12-12/sw/bracket3.cad.json (the finished bracket, plate 100 long). Click History (32,32). Hover row 'Extrude 34 mm' (167,223), click its pencil 'Change the numbers of this step' (258,223). A 'Size' field appears at about (686,156) with no current value. Type 4 4, press Enter, wait 6 s. Script f39.mjs (run twice, same result). Variant f38.mjs: first pencil on 'Body 1 - Extrude 6 mm' (258,127), type 8, Enter, Ctrl+Z, then the steps above.
- **Expected:** SolidWorks Edit Feature: the box shows the current depth 34, I type 44, the boss is 44 deep (flange top at z=50), or at the very least the same typed number always gives the same, round result and the label afterwards says what I typed.
- **What happened:** f39 (twice): the row becomes 'Extrude 62.995 mm', bbox max z = 68.995437, volume 48007.75. f38 variant: the row becomes 'Extrude 38 mm', bbox z = 44. The typed number is measured from some other wall (z=0 in one run, apparently the top of the later flange hole at z about 25, with a tessellation-sized error, in the other). No message; the field shows only 'Size 44' while typing.
- **Evidence:** f39.mjs output 'Extrude 62.995 mm', bbox [100,50,68.99543700000001]; f38.mjs output bbox [100,50,44] with row 'Extrude 38 mm' in f38-44.png; f39-typed.png (Size 44 field)
- **Second tester:** Own script v9.mjs: fresh /, Ctrl+O bracket3.cad.json, History, pencil on 'Extrude 34 mm' (258,223). The step opens as op pushpull on b/body/f@0,0,1,40 with an empty Size field; typed 44, Enter. Row became 'Extrude 62.995 mm', bbox max z 68.995437, volume 48007.75: identical to the report. 68.995 - 44 = 24.995, i.e. the 44 was measured from the top of the later 10 mm flange hole (z about 25, tessellated), geometry that does not exist at the rolled-back step. No message. gaps-08's recorded answer (an arrow shows the wall) does not cover a wrong wall from a later step, so this is a new bug, not by design. I did not replay the f38 variant (38 mm).
- **Where (plausible, size M):** app/src/interaction/roundedit.ts:64-79 (reopenExtrude, lines 71-73) with :19-23 (cursorBefore); app/src/interaction/control/modal.ts:1153-1163 (doStepPencil falls back to a push/pull of the face); app/src/interaction/operations.ts:832-858 (measuredAt); app/src/interaction/faceedit.ts:412 (depth = edit.depth + v * along)
- **Cause:** Read and sure: this extrude was made from a figure copied from body-edge pieces, and the copy's parts (d/e_032.*) are added in the same batch as the step, so in the scene 'before the step' they do not exist and reopenExtrude returns null. The pencil then opens a push/pull on the step's end face, whose box is 'Size' (the thickness behind the spot), not the depth. Plausible, not proven: measuredAt takes that thickness from the body-face meshes of the scene just gone to, which with the async kernel are still the last answer (the finished part with its hole), and the op keeps that base (15), so 44 becomes 34 + 44 - 15.005 = 62.995.
- **Mend:** Make reopenExtrude work for a copied figure: when st.parts are missing before the step, build the 'before' scene from the scene with the step by removing only the step (or by applying the batch's addPart commands), so the extrude opens as an extrude with depth 34 and typed 44 sets depth 44. Separately, do not take or keep a measured base while outcome.kernel.stale is true (measure again when the answer arrives).
- **Touches:** dec_step_reopen; dec_body_edge_pieces; dec_untouched_items_2026_12_12 (gaps-08)
- **Same cause as:** `sw-flange-sketch-cannot-be-edited`
- **Existing test:** app/test/reopen.test.ts ('an extrusion opened again has its depth')
- **Replay:** `prototypes/walkthrough-2026-12-12/sw/` and `sw-verify/`

## sw-flange-sketch-cannot-be-edited

**The flange is driven by an auto-made 'Sketch 3', my dimensioned 'Sketch 2' sits last in History, and its lines cannot be picked when it is opened**

- **Is:** major, bug, mend; new (`history-row-order-and-names (partly-fixed), history-sketch-edit-not-rolled-back (fixed)`); second tester: confirmed
- **After the retry:** An extrude is driven by an auto-made copy sketch the user never drew, the user's own dimensioned sketch is listed last, and when it is opened its lines cannot be picked (only body edges and faces answer), so the flange's sizes cannot be changed from its sketch.
- **Steps:** Open bracket3.cad.json (Ctrl+O). History (32,32): read the rows. Wheel down 300 in the list, click row 'Sketch 2', wheel down again, click its pencil (258,602). In the top-down view click the 6 mm bottom line of the flange rectangle at model (4.8,0). Scripts f35.mjs, f41.mjs.
- **Expected:** Feature tree: Sketch2 under Boss-Extrude2; Edit Sketch shows my 6 x 50 rectangle with its dimensions, I change 6 to 8 and the flange gets thicker.
- **What happened:** Rows read: Sketch 1, Body 1 - Extrude 6 mm, Sketch 3, Extrude 34 mm, Sketch 4, Extrude 6 mm, Extrude 6 mm, Sketch 5, Extrude 6 mm, Fillet 3 mm, Fillet 5 mm, Fillet 3 mm, Sketch 2. 'Sketch 3' is a copy the extrude made (parts d/e_032.* in sketch k_003, the step's parts) that I never drew; my Sketch 2 is listed after the fillets. With Sketch 2 open the finished body (fillets, holes) is drawn as the same black outline over it; candidatesAt on the sketch line lists only body vertices and edges (b/body/v@3,0,0 ...), no d/e_018 part, so its 6 and 50 cannot be reached and the flange thickness cannot be changed from its sketch. The three cuts are all labelled 'Extrude 6 mm', indistinguishable from the boss.
- **Evidence:** f35-hist.png; f41.mjs: under() output has only b/body refs, sel [b/body/v@3,0,0], 'no number field'; f41-8.png; f18.mjs command dump (extrude parts d/e_032.s0.. sketch k_003, 'used': d/e_018.p1,d/e_018.p2)
- **Second tester:** Own build (v6.mjs, my own file): rows read Sketch 1, Body 1 - Extrude 6 mm, Sketch 3, Extrude 34 mm, Sketch 2, Sketch 4: 'Sketch 3' appears that I never drew and my Sketch 2 comes after the extrude made from it. On bracket3.cad.json (v10.mjs): Sketch 2 is the last of 13 rows; its row click selects d/e_018.s0..s3; with its pencil the bar says 'Sketch 2 is open', but candidatesAt at model (4.8,0), (3,0), (6,25), (0,25), (3,50) lists only b/body vertices, edges and faces, no d/e_018 part; a click on the line x=6 selected b/body/f@0,0,-1,0 (the bottom face). The finished body's outline (fillets, holes) is drawn over the sketch (v10-line.png). So the 6 and 50 of the flange cannot be reached from its sketch. The three cut rows are all 'Extrude 6 mm'.
- **Where (plausible, size L):** app/src/interaction/operations.ts:1124-1129 (opCommand for extrude: materializeFigures, params.used); app/src/operation/materialize.ts:49 (materializeFigures); app/src/operation/ownership.ts:95-103 (sketchesOfStep) versus :236-243 (sketchOf hides the whole sketch of every `used` ref); app/src/interaction/control/modal.ts:990 and :1003-1013 (stepOfSketch, doSketchEdit); app/src/interaction/panels.ts:234 (sketches of no step listed after the steps)
- **Cause:** A figure with sides on the body's edges is drawn again as a copy in a new sketch (k_003) when the step is made, and the step names the copy; the user's sketch is only kept in params.used. sketchesOfStep returns the `used` sketch only when the figure has no sketch of its own, so Sketch 2 counts as 'of no step' (listed last, no step to show it through), while sketchOf still marks all of Sketch 2 as used up. Its pencil therefore sets no reveal (stepOfSketch is null) and its lines stay unpickable. The picking code itself was not traced, hence plausible.
- **Mend:** Small: let sketchesOfStep also return the sketches of params.used (and hide the copy's row), so the user's sketch sits above its extrude, opens through that step and is revealed. That alone does not make the 6 and 50 drive the flange, because the step is built from the copy. Owner question: should a step made from a region bounded by body edges stay tied to the user's sketch (the copy regenerated from it on every change) or keep the independent copy that dec_body_edge_pieces chose?
- **Touches:** dec_body_edge_pieces (in_1365); dec_sketch_recipe_synced; dec_model_panel
- **Existing test:** app/test/modelpanel.test.ts; app/test/exactside.test.ts
- **Replay:** `prototypes/walkthrough-2026-12-12/sw/` and `sw-verify/`

## change-esc-from-broken-step-pencil-leaves-model-rolled-back

**Esc out of the pencil of a broken step leaves the model rolled back 11 commands with the list closed**

- **Is:** minor, bug, mend; recorded as fixed, still seen (`history-ctrlz-during-step-edit-leaves-rollback; dec_history_inspect_2026_12_12 item 7`); second tester: confirmed-with-correction
- **After the retry:** Esc out of the pencil of a broken step (not of a healthy one) leaves the model rolled back 11 commands with the list closed, and the badge appears only after the next key press.
- **Steps:** Continue from the previous finding with the model at the end (cursor 31 of 31, volume 26020.10). History, pencil on 'Fillet 5 mm ✕'. Press Esc.
- **Expected:** Cancelling an edit returns the model to where it was (the end).
- **What happened:** Cursor stays at 20 of 31: volume 26751.75, 15 faces, the other fillets, the boss chamfer and all five small holes are not shown. The History list is closed; the only sign is the 12 px amber '-11' on the History icon.
- **Evidence:** c34.mjs second run: 'at end' cursor 31, 'pencil broken' cursor 20, 'esc' cursor 20 panel=null
- **Second tester:** v04.mjs: at end cursor 31/31 (26020.10); pencil on 'Fillet 5 mm ✕' -> cursor 20/31 (26751.75, 15 faces); Esc -> cursor still 20/31, panel closed; a second Esc changes nothing. Corrections: (1) it is specific to the broken step: Esc from the pencil of the healthy 'Fillet 3 mm' returns to 30/30 (v15.mjs), as item 7 says it should; (2) right after the first Esc the '-11' badge was not on screen at all (v04c.png and the page text show only 'Saved'); it appeared only after the next key press, so for a moment nothing says the model is rolled back.
- **Where (sure, size S):** app/src/interaction/control/modal.ts:1164 and :1148 (doStepPencil returns { ...gone, stepEdit: id } with no op and no stepBack), :553 (doEscape: the History list is closed, nothing else), :1120 (pencil again only clears stepEdit); app/src/interaction/controller.ts:244-247 (the return to the end hangs on stepBack and an op closing); app/src/ui/controls.ts:21-26
- **Cause:** A healthy step opens an operation with stepBack set, and when that op closes the controller goes back to the end. A broken fillet cannot be opened as an operation, so the pencil only rolls the model back (doStepGo) and opens the number box; stepBack is not set and there is no op. Esc then reaches the 'close the History list' line, which leaves the cursor where it is. The badge is missing for a moment for the reason in f360-rollback-mark-late-and-miscounted (the icon's innerHTML swap 150 ms after closing).
- **Mend:** When a step's numbers are open at a step gone to by the pencil, go back to the end on Esc and on the pencil pressed again: in doEscape's history branch and at modal.ts:1120 call doStepEnd when s.stepEdit is set and the cursor is before the end (remember in state that the pencil made the jump). The same hole exists for every 'numbers' kind of step (combine, reshape, a hollow that cannot be reopened).
- **Touches:** dec_history_inspect_2026_12_12 item 7; dec_history_navigation (in_2006: closed, the model goes back to the end)
- **Same cause as:** `f360-rollback-mark-late-and-miscounted`
- **Existing test:** app/test/historynav.test.ts; app/test/reopen.test.ts
- **Replay:** `prototypes/walkthrough-2026-12-12/change/` and `change-verify/`

## f360-history-row-names

**History rows: a cut is named like an add ('Extrude 21 mm' twice, 'Extrude 2 mm' for the USB cut), Move rows show no amount, a tied parameter is not shown, rows are not numbered**

- **Is:** minor, ux, mend; recorded as fixed, still seen (`history-row-order-and-names (audit: 'rows numbered')`); second tester: confirmed-with-correction; issue `history-row-names`
- **After the retry:** In History a cut reads like an add ('Extrude 21 mm' twice), Move rows show no amount and a size tied to a parameter still reads 'Hollow 2 mm'; the missing row index is not a regression, since the record's 'carry a number' means the amount.
- **Steps:** Load s12.cad.json, History (32,32), read the list. Script f48.mjs (text output), f25a.png, f33b.png.
- **Expected:** Fusion: different icons for cut and join, fx mark on a feature driven by a parameter, hover shows the values. The audit says rows are numbered.
- **What happened:** List: 'Sketch 2 | Extrude 21 mm | Sketch 3 | Extrude 21 mm | Sketch 4 | Extrude 2 mm | ... | Move | Move'. The boss and its hole read the same (the hole was typed -21); the two moves (Y 60, Z 25) are bare 'Move'. After tying the hollow to `wall` the row still reads 'Hollow 2 mm'. No row numbers in any screenshot.
- **Evidence:** f48.mjs output; f25a.png; f33b.png
- **Second tester:** a9.mjs on s12: rows read 'Sketch 2 | Extrude 21 mm | Sketch 3 | Extrude 21 mm | Sketch 4 | Extrude 2 mm | Sketch 5 | Body 2 · Extrude 2 mm | Move | Move'; the second 'Extrude 21 mm' is stored as depth -21, mode cut. a21.mjs: after tying a hollow to 'wall' the row still reads 'Hollow 2 mm'. Correction: 'rows numbered' in the record does not mean an index. Decision item 8 says rows 'carry a number ("Fillet 2 mm", "Extrude 10 mm")', i.e. the amount. So the missing row index is not a regression; the class is STILL-OPEN/NEW. What stands: a cut reads like an add, Move shows no amount (it breaks the decision's own 'carry a number'), and a tied parameter is not shown.
- **Where (sure, size S):** app/src/interaction/panels.ts:33-60 (numberOf, stepLabel: lines 39, 40, 55)
- **Cause:** stepLabel writes `Extrude` plus Math.abs(depth) and never reads params.mode, so a cut reads like an add. `move` returns the bare word 'Move' (or the align name). `hollow` prints params.thickness and never looks at st.links, so a tied number looks typed.
- **Mend:** In stepLabel: name an extrude with mode 'cut' (or a negative depth with no mode) 'Cut N mm'; give Move its amount from vx/vy/vz or value; add the formula when st.links has the key shown ('Hollow 2 mm = wall'). The comment at line 37 ('only the name of the operation, in_2198') is stale against item 8.
- **Touches:** dec_history_inspect_2026_12_12 item 8 ('rows carry a number')
- **Existing test:** app/test/modelpanel.test.ts
- **Replay:** `prototypes/walkthrough-2026-12-12/f360/` and `f360-verify/`

## change-kernel-words-on-refused-sketch-edit

**A sketch edit that makes a later cut impossible is refused with 'Kernel returned an invalid solid'**

- **Is:** minor, ux, mend; new (`history-broken-step-message-and-cascade (same family: kernel wording)`); second tester: confirmed
- **After the retry:** A sketch edit that makes a later cut impossible is refused with 'Kernel returned an invalid solid', naming neither the step nor the cause.
- **Steps:** Ctrl+O G.cad.json, History, pencil on 'Sketch 5', Esc (closes the list). Click the first Ø4 circle's rim at world (23.46,11.46,10), click the 4 in its bubble, type 6, Enter (copies are 6 mm apart, so the holes would touch).
- **Expected:** 'The three holes would touch each other (spacing 6, diameter 6)', or at least which step failed.
- **What happened:** 'Kernel returned an invalid solid', then 'That was not made: kernel returned an invalid solid'. The edit is refused and the diameter stays 4, which is safe, but nothing names the step or the cause. With 5 the edit works and all three holes follow.
- **Evidence:** c42.mjs first run ('dia 6'), second run ('dia 5': volume 26074.39 as computed)
- **Second tester:** v12.mjs: Sketch 5 opened, rim of the first Ø4 circle, bubble 4 -> 6, Enter: bar says 'Kernel returned an invalid solid', the diameter stays 4, volume unchanged, no step named. The 'That was not made: ...' follow-up I did not see, only the first line.
- **Where (sure, size S):** app/src/interaction/session.ts:336-343 (run: the refusal's message) and :433 (refresh: the same when the answer comes late); app/src/interaction/stepwords.ts:4-10 (plainError knows two cases only); app/src/compiler/kernel/occt/interpreter.mjs:939, 1034, 1177 (throws 'kernel returned an invalid solid')
- **Cause:** When a change makes a watched step fail, run() refuses it and says plainError(the step's error). plainError only rewrites 'not an edge of the body any more' and 'upstream ... failed'; 'kernel returned an invalid solid' passes through unchanged. The id of the failed step is in hand (`failed`) but is not put in the message, except as '(…)' on the watchAll path.
- **Mend:** In both places build the message from the step: '<stepLabel of the failed step> could not be made with this change: <reason>', and add to plainError a plain sentence for /invalid solid/ ('the shape it would make is not a solid: parts of it touch or cross each other'). Naming the true cause (holes touching) would need the kernel to say more and is not small.
- **Touches:** dec_broken_and_rolled_back_say_so point 2 ('the message, the History row and the refusal use it')
- **Existing test:** app/test/refusal.test.ts
- **Replay:** `prototypes/walkthrough-2026-12-12/change/` and `change-verify/`

## change-rollback-bar-and-badge-in-a-long-list

**Roll-back bar cannot be dragged to the end of a long list in one go, and the '-17' badge counts commands, not rows**

- **Is:** minor, ux, mend; new (`history-no-rollback-indicator (the badge itself is new and works)`); second tester: confirmed-with-correction; issue `rollback-badge-counts-commands`
- **After the retry:** The rollback bar cannot be dragged to the end of a long list in one go (the list does not scroll on while held at the edge), and the badge counts commands, not the greyed rows.
- **Steps:** Ctrl+O G.cad.json, History. Drag the bar up to under 'Extrude 4 mm'. Scroll the list to the bottom, press on the bar (167,103) and drag down to the panel's bottom edge (167,632), hold 2 s, release. Also: pencil on 'Extrude 15 mm' and read the amber badge.
- **Expected:** The list scrolls while I hold the bar at the edge (it does when dragging up), and the badge counts what I can see.
- **What happened:** Dragging down, the list jumps, the bar lands at y=685, below the panel's visible end (640), and the model stops at command 25 of 30; holding at the edge does not scroll. Clicking the last faded row is the working way. The badge said '-17' with 14 faded rows and '-12' with 13. The panel shows 12 rows at 48 px on a 900 px screen, so a 22-row part always scrolls while 260 px below it stay empty; it also covers the left part of the model.
- **Evidence:** c35.mjs (bar positions), c30.mjs (upward drag scrolls), c26_0a.png (badge -17), c33g.png (panel over the part)
- **Second tester:** v12.mjs: bar rolled to under 'Extrude 4 mm' (cursor 18/30, badge '-12'); list scrolled to the bottom, bar at y=103; dragged down to y=632 and held 2.5 s: the bar reports y=685 (below the panel's end at about 640), the list did not scroll on, release gives cursor 25/30. Badge: '-12' while the list shows 11 faded rows after the bar in my count (the report says 13), so the mismatch is real but the row count in the report is off; the badge counts commands (dimension locks, repeats) not rows.
- **Where (sure, size S):** app/src/ui/panel.ts:86-106 (bar: pointermove uses elementFromPoint, no scrolling at the edge) and :36 (each h.go rebuilds the list at scrollTop 0); app/src/main.ts:1119 (badge = commands.length - cursor); app/src/ui/slot.ts:7 (70vh)
- **Cause:** While the bar is dragged, every step it passes dispatches stepGo, the panel data changes and the whole list is rebuilt with a new scrolling body at the top: that is the 'jump', and why dragging up seems to scroll. The move handler only looks at the row under the pointer and never scrolls the list when the pointer is held at its edge, so rows below the visible end cannot be reached in one drag. The badge counts commands after the cursor, not greyed rows.
- **Mend:** Keep scrollTop across rebuilds (the mend of sw-history-panel-fold-and-scroll-reset); in the bar's move handler scroll the body by a few pixels per tick while the pointer is within about 24 px of its top or bottom edge, then pick the row again. Badge: count the steps of the end scene that are not in the scene at the cursor.
- **Touches:** dec_broken_and_rolled_back_say_so point 1; dec_history_navigation
- **Same cause as:** `sw-history-panel-fold-and-scroll-reset`
- **Replay:** `prototypes/walkthrough-2026-12-12/change/` and `change-verify/`

## multi-history-hides-newest-and-has-no-mates

**History panel: the newest row is cut off below the panel with no cue; locks, 'Lock all' and Glue have no row anywhere; a typed Move after an alignment is folded into the 'Align: same axis' row**

- **Is:** minor, ux, mend; new; second tester: confirmed-with-correction; issue `history-panel-cuts-off-last-rows`
- **After the retry:** The History list scrolls but opens with its newest row below the panel and no cue, locks and Glue have no row, and a Move typed after an alignment leaves no row of its own.
- **Steps:** Open asm4.cad.json (13 steps). Click the top-left History button at 1400x900. Script s3.mjs. For the folded move: ax.cad.json, click the post face, M, 8, Enter, open History (c1.mjs).
- **Expected:** The last thing I did is the first thing I can see (the list scrolls to its end or shows there is more). Mates are listed (a Mates folder / Joints list) so I can find, suppress or delete them by name. A move I typed is a row with its numbers.
- **What happened:** The panel ends at y 640 after 12 rows; the 13th row 'Move' sits at y 655, outside the panel, with no scrollbar, fade or count. Rows for the two locks, for 'Lock all' (s2.mjs) and for Glue (n2.mjs) do not exist: mates are only icons in the 3D view (View > All constraints shows them among every sketch dimension). The Z+8 move of the post left no row: History still ends 'Align: same axis'. Rows named 'Move' carry no distances; the two hole cuts read 'Extrude 8 mm' twice (not a cut, not numbered).
- **Evidence:** s3.mjs: text rects 'Body 4 · Extrude 8 mm@31,607', 'Move@31,655'; screenshot s3a.png (panel ends under 'Body 4'), c1d.png (no Move row after Z+8), s3c.png.
- **Second tester:** t6.mjs / t6b.png at 1400x900 on asm4.cad.json: the panel ends at y 637 under 'Body 4 · Extrude 8 mm'; the 13th row 'Move' is at y 655, outside. Correction: the list IS scrollable (div.cad-window overflow-y auto, scrollHeight 644 vs clientHeight 582, scrollTop 0), so the row can be reached with the wheel; what is missing is scrolling to the newest row on open and any visible cue (no scrollbar or fade is drawn in the screenshot). No rows for the locks or for Glue (t7.mjs History after Glue: only 'Move | Move'). Typed Z+8 on the locked post left no row: History still ends 'Align: same axis' (t10.mjs), and its undo read 'Undid: 1 plane'. The two hole cuts read 'Extrude 8 mm' twice. 'Lock all' was not replayed.
- **Where (plausible, size M):** app/src/ui/panel.ts:36 and :227 (no scroll to the newest row or the bar on opening); app/src/ui/slot.ts:7 (70vh); app/src/interaction/panels.ts:204-247 (historyPanel lists scene.steps and sketches only), :55 ('Move' with no amount), :39; the Move typed after an alignment: not found
- **Cause:** Newest row hidden: the window is capped at 70vh and opens at scrollTop 0 with no cue (read and sure). No rows for locks and Glue: the History is built from scene.steps and sketches only; mates and locks are relations, which only the Constraints list shows (read and sure, by construction). Move with no row after an alignment: not found; the verifier's undo said 'Undid: 1 plane', which suggests the typed 8 ran as a placePlane (operations.ts:1206), not as a move step, but I did not trace that path.
- **Mend:** On opening, scroll the list to the bar or last row and add the bottom fade (same mend as sw-history-panel-fold-and-scroll-reset). Mates in the list is a feature: rows from relations of kind mate, glue and the align locks (a 'Mates' group or tab) with select and delete, which the Constraints list already does for all relations. The Move needs a replay that prints the command added by M, 8, Enter on the locked post.
- **Touches:** dec_model_panel; dec_body_alignment
- **Same cause as:** `sw-history-panel-fold-and-scroll-reset`
- **Existing test:** app/test/modelpanel.test.ts
- **Replay:** `prototypes/walkthrough-2026-12-12/multi/` and `multi-verify/`

## onshape-history-names-duplicate-and-cut-called-extrude

**History: cuts are named 'Extrude 10 mm', one patterned cut is six steps, and sketch names repeat (two 'Sketch 3', two 'Sketch 4')**

- **Is:** minor, ux, mend; new (`history-row-order-and-names`); second tester: confirmed; issue `history-row-names`
- **After the retry:** In History cuts read 'Extrude 10 mm', a patterned cut is six rows, sketch names can repeat (path to the duplicates not isolated) and the three tabs have empty tooltips.
- **Steps:** Ctrl+O dl/asm.cad.json, click the History button (32,32), read the list.
- **Expected:** Onshape feature list: 'Extrude 2 (Remove)', one 'Circular pattern 1', unique sketch names; the list as tall as the window.
- **What happened:** Rows: Sketch 1, Body 1 Revolve 360, Sketch 2, Extrude 10 mm, Extrude 10 mm, Sketch 3 as drawn, ... Sketch 7, Chamfer 2 mm, Fillet 3 mm, Sketch 3, Body 2 Extrude 3 mm, Sketch 4, Extrude 3 mm x6 with Sketch 15, 14, 13, 12, 11, Move. Nothing says a row is a cut, the pattern is not a step, 'Sketch 3' and 'Sketch 4' each name two different sketches, and the panel shows about 12 of 40 rows in 640 px of a 900 px window (the rollback bar is at the very bottom of the scroll). The three tabs have empty tooltips (title="").
- **Evidence:** f46.mjs text and titles, f46-a.png.
- **Second tester:** Own replay (v11.mjs, asm.cad.json): rows read Sketch 1, Body 1 - Revolve 360, Sketch 2, Extrude 10 mm x6 with Sketch 3..7 'as drawn', Chamfer 2 mm, Fillet 3 mm, Sketch 3, Body 2 - Extrude 3 mm, Sketch 4, Extrude 3 mm x6 with Sketch 15..11, Move. No row says cut; 'Sketch 3' and 'Sketch 4' appear twice; the three tabs have title=""; the scrolling panel is 582 px tall for 1370 px of content in a 900 px window. Note the duplicate sketch names come from a file the first tester built (sketches deleted/renumbered along the way), so the exact path to duplicates was not isolated.
- **Where (sure, size S):** app/src/interaction/panels.ts:39 (stepLabel extrude), :226 (child rows from sketchRows for steps whose figures have no sketch), :112-117 (sketchRows label 'Sketch <figure number>'), :249 (sketchLabel 'Sketch <number of the sketch id>'); app/src/operation/sketchnames.ts:8-17; app/src/ui/panel.ts:48 (btn(t.label, "", ...))
- **Cause:** Cut as Extrude: stepLabel ignores params.mode. Empty tooltips: the tabs are made with an empty title string. Repeated names: real sketch rows are numbered by the sketch id (k_003 is 'Sketch 3'), while the 'as drawn' child rows of steps whose figures belong to no sketch (the copies a repeat makes) are numbered by a different counter, the per-figure sketchNames, so both can read 'Sketch 3'. Six rows for one patterned cut: a repeat of a sketched hole is stored as one extrude step per copy; there is no pattern step to show.
- **Mend:** stepLabel: 'Cut N mm' for mode cut. Give the three tabs titles. Child figure rows: do not call them 'Sketch N' (say 'copy of <source sketch>' or just 'as drawn'), or number them from the same namespace. Folding the copies of one repeat into one row is a separate, larger piece (group rows that came from one batch).
- **Touches:** dec_history_inspect_2026_12_12 item 8; dec_model_panel ('A number when a figure first appears')
- **Same cause as:** `change-history-rows-cannot-be-told-apart`
- **Existing test:** app/test/modelpanel.test.ts
- **Replay:** `prototypes/walkthrough-2026-12-12/onshape/` and `onshape-verify/`

## sw-history-panel-fold-and-scroll-reset

**History panel hides the last row and the rollback bar below its edge with no hint, and clicking a row down there jumps the list back to the top**

- **Is:** minor, ux, mend; new; second tester: confirmed; issue `history-panel-cuts-off-last-rows`
- **After the retry:** The History panel ends above its last row and the rollback bar with no scrollbar or fade, and clicking a row after scrolling jumps the list back to the top so the row's buttons are out of reach again.
- **Steps:** Open bracket2.cad.json or bracket3.cad.json (13 rows). Click History (32,32) at 1400x900. Look at the bottom of the panel. Wheel down 300 over the list, click row 'Sketch 2' (120,602). Scripts f36.mjs (f36-hist-scrolled.png), f41.mjs.
- **Expected:** The rollback bar is the thing a SolidWorks user looks for first; it should be visible or the list should show that it scrolls. A clicked row should stay where it is so its eye/pencil/trash buttons can be used.
- **What happened:** The panel stops at about y=640 of a 900 px window, ending cleanly after 'Fillet 3 mm': the row 'Sketch 2' (y=655) and the teal rollback bar (y=685) are cut off with no scrollbar or fade (f35-hist.png vs f36-hist-scrolled.png). After clicking the scrolled row the list re-renders at the top (row back at y=655, its pencil at 258,655 outside the panel), so I have to scroll again to reach the buttons of the row I just clicked.
- **Evidence:** f41.mjs row positions: scrolled 601 -> after click 655 -> scrolled again 601; f35-hist.png; f36-hist-scrolled.png
- **Second tester:** Own scripts v9.mjs/v10.mjs on bracket3.cad.json at 1400x900: the list container (.cad-window, overflow-y auto) is 582 px high, bottom at y=637, scrollHeight 636+; rows end 'Fillet 3 mm'@607 inside, 'Sketch 2'@655 and the rollback bar below the edge, no scrollbar or fade visible in the screenshot. After wheel 300 'Sketch 2' is at y=601; clicking it re-rendered the list at the top (row back at 655), so its pencil needed a second scroll.
- **Where (sure, size S):** app/src/ui/panel.ts:36 (windowFrame(el) on every update); app/src/ui/look.ts:113-122 (windowFrame: new head and body, replaceChildren) and :103-109 (scrollbar style); app/src/ui/slot.ts:7 (maxHeight 70vh)
- **Cause:** Every change of the panel's data (a row lit by a click, a step gone to) rebuilds the whole window: windowFrame makes a new scrolling body, so scrollTop starts at 0 again. The window is capped at 70vh (630 of 900 px), nothing scrolls it to the bar or the newest row on opening, and there is no fade; the only cue is a 4 px light grey scrollbar thumb, which did not show in the screenshots.
- **Mend:** In update(): read the old body's scrollTop before windowFrame and set it on the new body after the rows are appended; on opening (wasShut) scroll the bar or current row into view. Add a bottom fade while scrollTop + clientHeight < scrollHeight. Consider a taller maxHeight.
- **Touches:** dec_model_panel (in_2123: header stays, body scrolls)
- **Replay:** `prototypes/walkthrough-2026-12-12/sw/` and `sw-verify/`

## sw-history-rows-ignore-tree-habits

**Feature-tree habits on History rows: right click does nothing, double click starts a 'New sketch', a click on a step selects the whole body so a typed number tries to move it**

- **Is:** minor, migration-friction, missing feature; new (`history-missing-reorder-suppress (partly-fixed: no context menu)`); second tester: confirmed; issue `history-tree-habits`
- **After the retry:** History rows have no right-click menu, a double click off the name starts a 'New sketch' on the ground plane, and a click on a step selects the whole body so a typed number tries to move it; the pencil is the working edit.
- **Steps:** Open bracket2.cad.json, History. Right click row 'Sketch 1' (167,79). Double click it (167,79). Reopen History, click row 'Body 1 - Extrude 6 mm' (167,127), type 8, Enter. Scripts f35.mjs, f37b.mjs.
- **Expected:** Right click > Edit Sketch / Edit Feature; double click a feature shows its dimensions for editing.
- **What happened:** Right click: nothing. Double click on the row: the panel closes, the view goes top-down and the bar says 'New sketch | Exit sketch' (not 'Sketch 1'), with Sketch 1's rectangle not shown (f35-dbl.png). Click on the extrude row selects b/body/o with the move handle; '8' opens 'Move along X (mm)' and Enter answers 'That cannot be done without breaking other constraints: the Distance constraint (it flashes) holds what it would move'. The real edit is the small pencil that appears on hover ('Change the numbers of this step'), which works but shows no current value.
- **Evidence:** f35.mjs: bar 'New sketch | Exit sketch' after double click; f37b output: op move typed 8, msg about the Distance constraint; f35-dbl.png
- **Second tester:** Own script v11.mjs on bracket3.cad.json. Right click on row 'Sketch 1': nothing but the row's hover buttons (eye, pencil, bin) appear, no menu. Double click at (167,79): panel closed, straight top view, bar 'New sketch | Exit sketch' with selection w/XY (and, oddly, 'Fully defined: nothing in this sketch can move'), not Sketch 1. Click on 'Body 1 - Extrude 6 mm' selects b/body/o; typing 8 opens 'Move along X (mm)'; Enter: 'that cannot be done without breaking other constraints: the Distance constraint (it flashes) holds what it would move'. The pencil works (see sw-no-through-all). Note the tooltip does say 'Double click to rename' on the name part of the row; the double click that starts a New sketch was on the rest of the row.
- **Where (plausible, size M):** app/src/ui/panel.ts:131-146 (rename on a label double click only) and :186-188 (row click); app/src/interaction/control/modal.ts:1055-1058 (a step's row selects partsOfStep) and :1101-1117 (partsOfStep returns the body); app/src/interaction/control/pointer.ts:896 (a double click on a world plane starts a sketch there); app/src/main.ts:523
- **Cause:** Read and sure: no contextmenu handler on rows, and a click on a step that made a body selects the whole body (in_2007), after which a typed number is the body's Move. Not found: why a double click off the name ends as 'New sketch' on w/XY. The panel has no such handler; the only code that gives that result is the canvas double click on a world plane (pointer.ts:896), so the second click reached the view, but how it got past the panel I could not establish by reading.
- **Pieces:** Feature: the row menu of f360-timeline-habits (Edit sketch / Edit step / Delete / Roll to here). Owner questions: should a double click on a row open its edit (the sketch's or the step's pencil), and should a typed number with a step's row lit go to that step's number instead of moving the body. The stray 'New sketch' needs a replay with the event target logged before it can be mended.
- **Touches:** dec_model_panel (in_2006, in_2007: what choosing a row does); dec_history_inspect_2026_12_12 item 8
- **Same cause as:** `f360-timeline-habits`
- **Existing test:** app/test/modelpanel.test.ts
- **Replay:** `prototypes/walkthrough-2026-12-12/sw/` and `sw-verify/`

## sw-rolled-back-edit-shows-old-length

**While a step is being edited the model shows the plate at its old 80 mm length although Sketch 1 says 100**

- **Is:** minor, bug, mend; new (`history-no-rollback-indicator (fixed)`); second tester: confirmed
- **After the retry:** While a step's pencil is open the model is shown at its old 80 mm length although the sketch was since set to 100, because the later sketch value change is rolled back too; after Enter it is 100 again.
- **Steps:** Open bracket3.cad.json (Sketch 1 was changed from 80 to 100 as the last action). History, pencil on 'Body 1 - Extrude 6 mm' (258,127) or on 'Extrude 34 mm' (258,223); read the model before typing. Scripts f38.mjs, f39.mjs.
- **Expected:** Rollback shows the part as it is at that feature with the current sketch values: plate 100 long.
- **What happened:** Kernel bbox max is [80,50,6] (cursor 9 of 29) and [80,50,40] (cursor 18 of 29): the sketch value change is a later entry in the list, so the rolled-back preview undoes it. After Enter the model is 100 long again. An orange '-20' / '-11' badge sits on the panel's close button with no tooltip, and the row 'Sketch 2' jumps from the bottom of the list to just under the edited step.
- **Evidence:** f38.mjs 'pencil on Extrude 6 ... bbox [80,50,6]'; f39.mjs 'pencil on Extrude 34 ... steps 29 18 ... bbox [80,50,40]'; f38-edit.png; f39-typed.png
- **Second tester:** Own scripts v9.mjs and v11.mjs on bracket3.cad.json (loaded bbox max [100,50,40]): pencil on 'Extrude 34 mm' gives cursor 18 of 29 and bbox max [80,50,40]; pencil on 'Body 1 - Extrude 6 mm' gives cursor 9 of 29 and [80,50,6]; after Enter the model is 100 long again. Screenshot v9-edit.png shows the plate short, an orange '-11' badge on the close button, and 'Sketch 2' moved up to under the edited step with the later rows greyed below the teal bar. The greyed rows and the bar do say 'rolled back', so the indicator fix holds; the wrong length is the new part.
- **Where (sure, size S):** app/src/interaction/control/history.ts:7-19 (cursorOfStep), :25-32 (stepChangedLater), :42-50 (doStepGo); app/src/interaction/control/modal.ts:1119-1123 (doStepPencil)
- **Cause:** The pencil moves the history cursor to just after the step was made (up to the next command that makes a step). The sketch's 80 to 100 change is a later command (setRelationValue, index 28 of 29 in the file), so the scene shown is the snapshot before it. stepChangedLater, which opens a step at the end instead, only compares the step's own params, parts and links, not the sketch it is made from.
- **Mend:** Widen stepChangedLater: also true when the drawn parts or relations of the step's sketches (sketchesOfStep and params.used) differ between the step's cursor and the end; the step is then opened at the end, as in_2022 already does for a step whose own numbers changed later.
- **Touches:** dec_history_navigation ('A step changed again later is opened at the end', in_2021, in_2022)
- **Existing test:** app/test/historynav.test.ts; app/test/reopen.test.ts
- **Replay:** `prototypes/walkthrough-2026-12-12/sw/` and `sw-verify/`

## f360-rollback-mark-late-and-miscounted

**The rolled-back mark on the History button appears only after the pointer moves, and counts 5 while 3 rows are greyed**

- **Is:** polish, bug, mend; recorded as fixed, still seen (`history-no-rollback-indicator (audit: fixed)`); second tester: confirmed; issue `rollback-badge-counts-commands`
- **After the retry:** The rolled-back mark on the History button appears only after the pointer first moves, and it counts commands (5) while three rows are greyed.
- **Steps:** Load s6.cad.json, History (32,32), drag the bar (167,445) to (167,250), click Close (32,32), keep the pointer still for 3 s, then move it. Script f38.mjs; f37.mjs prints the tooltip.
- **Expected:** The mark is there the moment the list closes and its number matches the rows that are greyed.
- **What happened:** For 3 s there is no mark at all (f38a.png, f36b.png: nothing says the model is 5 commands back). After the first pointer move a small orange '-5' appears; the tooltip says '5 steps back' but the list greys three rows (Extrude, Sketch 3, Extrude). With a step's pencil open the mark reads '-13' or '-15'.
- **Evidence:** f38.mjs output (text 1 without '-5', text 2 with); f38a.png, f37b.png, f27a.png
- **Second tester:** a10.mjs on s6: bar dragged up, cursor 13 of 18; with the list open '-5' shows. After Close, pointer still for 3 s: page text is 'Saved | X | Y | +Z' with no '-5' (the tooltip already says 'the model is shown 5 ...'); after the first pointer move '-5' appears. Three rows are greyed (Extrude 21 mm, Sketch 3, Extrude 21 mm at 0.45 opacity) while the mark counts 5 commands. With a pencil open I saw '-14'. Real, but a person rarely keeps the pointer still after a click, so polish is the right size for the lateness; the count mismatch is the more useful half.
- **Where (sure, size S):** app/src/ui/controls.ts:21-26 (turn: setTimeout 150 ms sets b.innerHTML) and :66 (behind); app/src/main.ts:1119 (controls.behind(commands.length - cursor))
- **Cause:** The mark is a span inside the History button. When the list closes, turn() replaces the button's innerHTML 150 ms later, which removes the span; behind() only puts it back on the next drawn frame, and a frame is only drawn when something happens (a pointer move). The tooltip survives because it is an attribute. The number is commands.length minus cursor, so dimension locks, renames and sketch edits are counted, not the greyed rows.
- **Mend:** Keep the mark through the icon swap (set the svg in a child element, or re-append the [data-behind] span inside the timeout). In main.ts pass the number of steps of the end scene that are not in the scene at the cursor (what the list greys).
- **Touches:** dec_broken_and_rolled_back_say_so point 1 ('-3: three steps back')
- **Same cause as:** `change-rollback-bar-and-badge-in-a-long-list`
- **Replay:** `prototypes/walkthrough-2026-12-12/f360/` and `f360-verify/`

## change-undo-words-and-empty-undos

**Undo says 'Undid: a change' for a third of the steps and keeps saying it when nothing is left**

- **Is:** polish, ux, mend; new (`history-invisible-undo-steps; dec_history_inspect_2026_12_12 item 5`); second tester: confirmed; issue `undo-redo-wording`
- **After the retry:** About a third of undos say only 'Undid: a change', and undo or redo with nothing left still says 'Undid: a change' / 'Redid: a change'.
- **Steps:** Ctrl+O G.cad.json. Press Ctrl+Z 32 times reading the bar, then Ctrl+Y 32 times.
- **Expected:** Each undo names what it took back ('Undid: diameter 8 locked', 'Undid: rename'); at the start 'nothing more to undo'.
- **What happened:** 9 of 30 undos say 'Undid: a change' (dimension locks, renames, repeats, sketch edits), with nothing visible changing. Undo 31 and 32 at an empty history and redo 31 and 32 at the end still say 'Undid: a change' / 'Redid: a change'. The round trip itself is exact: 26286.45, 23 faces, 48 edges before and after.
- **Evidence:** c40.mjs (full undo and redo log)
- **Second tester:** v11.mjs: 32 x Ctrl+Z on G: undos 3, 7, 14, 15, 18, 19, 20, 24, 28, 29 say 'Undid: a change' (10 of 30 by my count, the report says 9); undos 31 and 32 at cursor 0 still say 'Undid: a change'; redo 31 and 32 at the end say 'Redid: a change'. Round trip exact: 26286.45, cursor 30/30.
- **Where (sure, size S):** app/src/interaction/undoghost.ts:44-57 (changeWords(before, after, ...): falls to 'a change'); app/src/main.ts:754 and :763-770; app/src/interaction/session.ts:480-481 and :409-414; app/src/interaction/changewords.ts:16-38 (the other changeWords, by command, already has words for these)
- **Cause:** The undo message is made by comparing two scenes: steps that went or came are named, else drawn lines, circles, planes and points are counted, else 'a change'. A dimension lock, a number set, a rename, a parameter or a repeat's own change alters none of those, so about a third of the undos say 'a change'. With nothing left, undoUser/redoUser still refresh the scene (the kernel is `lagging`), giving a new scene object, and main.ts takes the new object for a change (same cause as print-redo-nothing-says-redid).
- **Mend:** Name the undo from the command taken back or put back (history.undone's last command, or commands[cursor]) with a words table like changewords.ts (setRelationValue 'a number of a dimension', addRelation 'a constraint', rename, setStepParams with the step's label...), keeping the scene diff as fallback. For the empty case return the session unchanged when the history did not change and say 'nothing more to undo' / 'nothing to redo'.
- **Touches:** dec_history_inspect_2026_12_12 item 5 ('Undid: <step or things>')
- **Same cause as:** `print-redo-nothing-says-redid`
- **Existing test:** app/test/session.test.ts; app/test/replaykernel.test.ts
- **Replay:** `prototypes/walkthrough-2026-12-12/change/` and `change-verify/`

## print-redo-nothing-says-redid

**Ctrl+Y with nothing to redo says 'Redid: a change'**

- **Is:** polish, bug, mend; new; second tester: confirmed; issue `undo-redo-wording`
- **After the retry:** Ctrl+Y with nothing to redo still says 'Redid: a change'.
- **Steps:** Open any project from Projects… (or do one redo so the redo list is empty), press Ctrl+Y.
- **Expected:** Nothing, or 'nothing to redo'.
- **What happened:** Bar: 'Redid: a change'; step count and cursor unchanged (12 / 12). Seen twice. The 'Sketch hidden after extrude [Show]' toast also reappears.
- **Evidence:** script output: 'redo after reopen: Redid: a change 12 12' and 'redo with nothing to redo: Redid: a change'
- **Second tester:** On a fresh ?demo=box page with nothing ever undone, Ctrl+Y shows 'Redid: a change' in the bar; again after redoing everything (step count 4, cursor 4 before and after) it shows 'Redid: a change' (a2.mjs). The words are built at /home/user/cad/app/src/main.ts:767 whether or not anything changed.
- **Where (sure, size S):** app/src/main.ts:754 and :763-770 (dispatch: `if (after !== undoFrom)`); app/src/interaction/session.ts:480-481 (undoUser, redoUser: `s.lagging ? refresh(n) : n`) and :409-414 (refresh derives the scene again); app/src/kernel-async.ts:222 (lagging: true)
- **Cause:** With nothing to undo or redo, undoOff/redoOn hand back the same history, but undoUser/redoUser still call refresh() because the page's kernel is always `lagging`; refresh derives the scene again, which is a new object. main.ts decides 'something changed' by object identity of the scene, so it says 'Undid/Redid: ' plus changeWords' fallback 'a change'. The same new scene (new steps array) makes controller.ts:212 show the 'sketch hidden' notice again.
- **Mend:** In undoUser and redoUser return `s` unchanged when undoOff/redoOn returned the same history object (optionally with the message 'nothing more to undo' / 'nothing to redo'); or in main.ts compare history.cursor, history.commands and history.undone instead of the scene.
- **Touches:** dec_history_inspect_2026_12_12 item 5
- **Existing test:** app/test/replaykernel.test.ts (uses undoUser/redoUser); app/test/session.test.ts
- **Replay:** `prototypes/walkthrough-2026-12-12/print/` and `print-verify/`

