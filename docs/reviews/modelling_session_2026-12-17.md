# Modelling session: new models built in a page (2026-12-17)

Asked for by the owner (`in_2991`): "Is it all fixed? Can you see if we have other problems like this? try some modeling please and see if weird stuff happens."

**Short answer.** The two mends hold: a pull of a round wall after moves (`in_2942`) and after turns (`in_2977`) takes its fillets and chamfers with it, on every new model tried, the owner's second case included. But there are other problems of the same kind. The nearest one: the *flat end face* of a turned body with a fillet or chamfer is still pulled after the rounds (rows 1, 2, 14; roadmap question 3 of `in_2977`). **Nothing is mended and no code is changed by this record.** *Since (`in_2992`, "Fix flat-face pull"):* rows 1, 2 and 14 are mended in the kernel graph, seen in scratch replays only, not in a page and by no test run; `docs/roadmap.md`, "Mended (`in_2992`)", has what was done and what is left open. *Since (`in_2997`, "Fix the rest first"):* rows 4, 5, 10, 15, 17 and 26 are mended (row 10 only while no pull stands after the hole; row 17 in Link and Unlink), row 11 was looked at and left (it needs a design), all by scratch replays only, not in a page and by no test run; `docs/roadmap.md`, "Mended (`in_2997`)", has each with its numbers, and the list of what is to be tested together.

How it was made: five testers each built new parts in the real page of `app/` (`npm run dev`), by clicks and typed numbers as a person does, and checked volumes against hand arithmetic. A second tester then repeated every finding from a fresh page and read the code for the cause. No unit test, dev check or typecheck was run. Themes: turned bodies (tilted), rounds, several bodies, sketches on faces, the sketch-body link and History.

Counts: about 120 sequences tried; 82 came out right; 38 findings reported; 33 confirmed on the repeat (two of them only in part), which are 30 different faults after three pairs seen by two testers are merged (rows 6, 24, 28); 5 are not faults (one finding is half and half, row 27); none failed to repeat as a whole (parts not repeated are named in their rows). Of the 30, 3 were already on the position list (rows 11, 12, 13), 5 are partly known (1, 2, 4, 14, 15), 5 have only a near neighbour in the record (10, 17, 19, 22, 24), 17 are new.

Models: each fault's saved model is in `app/test/fixtures/` as `modelling-<name>-in_2991.cad.json` (the Model column gives `<name>`). No tests were written. Screenshots, scripts and logs are in the session's scratch folder (`/tmp/claude-0/s/396379890478/scratchpad/model/<theme>/` and `<theme>-confirm/`), which is not kept.

## Confirmed faults, most severe first

"Every time" unless said. Known: P = `docs/reviews/position_lookups_2026-12-17.md`.

### A wrong body with no word

| # | A person does | What goes wrong | Responsible | Known? | Model |
|---|---|---|---|---|---|
| 1 | **[Mended, `in_2992`; not seen in a page]** Fillets a corner of a block, turns the block, pulls its top face up | The top does not move; a round post the size of the fillet grows out of the corner | `compiler/graph.ts` `floatRounds` (a flat named pull is not stepped over a turn); kernel `faceExtend`/`sideOf` | Partly: roadmap question 3 of `in_2977`; the post is not written | `tilted-top-post` |
| 2 | **[Mended, `in_2992`; not seen in a page]** Chamfers a top edge 4 mm, turns the block, pulls the top up 6 | The chamfer becomes 10 mm; History still says 4 mm | same `floatRounds`; `faceExtend` carries the slanted face on | Partly, same | `tilted-chamfer-grows` |
| 3 | Turns a block 25 degrees about X, draws a circle a little off the middle of the top, cuts deeper than the block | The hole is open below but a skin closes its mouth on top; typing the exact thickness is refused as "not a solid". Depends on where the circle is | kernel `extrude` (the cut of a figure on a face, `BACK`) | New | `tilted-hole-lid` |
| 4 | **[Mended, `in_2997`; not seen in a page]** Makes two blocks of one height, pulls each top, changes the first block's height in History | The first block takes both pulls, the second loses its own | kernel `facenames.mjs` `nameFaces` (a name takes the nearest face on its plane, of any body) | Partly: P item 4 is the mechanism, not this case | `level-tops-swap` |
| 5 | **[Mended, `in_2997`: the Move is in error and the body stays; not seen in a page]** Lifts one copy of a line repeat, then changes the repeat so the copies merge into one body | The whole merged body is lifted; the Move row stays black | kernel move/turn/scale op (a named body is not looked up when one body is left) | New | `gone-copy-move` |
| 6 | Opens a pocket or blind hole by its History pencil (row "Extrude 5 mm") and types 9 | The pocket vanishes: the cut now points up into the air. Only -9 works; no sign is shown anywhere. Seen by two testers | `interaction/operations.ts` (reopened extrude writes the depth as typed), `roundedit.ts` `reopenExtrude` | New | `pocket-pencil-sign` |
| 7 | Opens the pencil of "Push / pull 5 mm" on a block with a hole and types 10 | The number is taken as the thickness from the face's middle to the hole behind it: the block is cut to under half, the boss is left as a loose body | `control/modal.ts` `doStepPencil` (a pull has no reopen of its own), `operations.ts` `measuredAt` | New | `pull-pencil-size` |
| 8 | Links a box to its sketch, clicks a side face, types a new width | A pull is stacked; the sketch keeps its old locked length; a later sketch edit gives a body wider than the sketch says. The top face writes the depth as it should until a side pull is stacked | `operations.ts` `startOp` (the side edit is dropped on purpose, `in_2035`), `inOrder`. Against `dec_sketch_body_link` rule 6: the owner's call | New | `linked-box-side` |
| 9 | Changes one step by its pencil, then presses the pencil on a Rotate and types 45 a second later | The Angle box has lost the keyboard; the body is moved 45 mm along X as a new step | `ui/panel.ts` `update()` (the list is built again when the row flash ends at 900 ms; the box is not focused again) | New | `rotate-pencil-keys` |
| 10 | **[Mended, `in_2997`, not while a pull stands after the hole; not seen in a page]** Fillets an edge, drills a hole 3 mm from it, makes the fillet 4 to 6 mm in History so it reaches the hole | The round is made after the hole and bulges beside it (1 to 15 mm3 too much, a visibly wrong surface) | `graph.ts` `floatRounds` (a cut that does not shape the edge is still put before the round) | Not as such (roadmap `in_2916` says no page check of a cut near a round) | `fillet-after-hole` |
| 11 | **[Looked at, `in_2997`; left: a step with no body means "the whole model" to about a dozen readers, it needs a design]** Turns or mirrors the only body, rolls History back, adds a second body above that step | The second body is turned or mirrored too; the first lands elsewhere | step written with no body (`operation/operations.ts`, `pattern.ts`, `mirror.ts`) | Yes: P items 10, 20; first time seen in a page | `one-body-turn`, `one-body-mirror` |
| 12 | Drags a Move row up History to just after the block | The hole and boss sketched on the block stay in the world: the hole is lost, the boss is 20 mm off | sketch on a face placed by world numbers; `reorder.ts` allows it | Yes: P item 6a; first time seen in a page | `move-dragged-earlier` |
| 13 | Turns a cylinder or block, pulls its end face longer (first end pull after the turn) | The other end slides 2.6 mm: the pull edits the extrude's depth and the turn is about the new middle | `faceedit.ts` `endOfExtrusion`; pivot kept from the box middle (`dec_sketch_body_link`, `in_2862`) | Yes: P items 20, 40; first time seen in a page | `end-pull-jump` |

### A step fails or something is lost

| # | A person does | What goes wrong | Responsible | Known? | Model |
|---|---|---|---|---|---|
| 14 | **[Mended, `in_2992`; not seen in a page]** Rounds a cylinder's top rim, turns it, pulls the wall, then pulls the top face | Refused: "a face next to it is slanted round or curved". Without the turn it works | same cause as rows 1 and 2 (`floatRounds`) | Partly, same | `tilted-end-refused` |
| 15 | **[Mended, `in_2997`; not seen in a page]** Rounds an edge on each of two equal blocks, pulls one top | That block's round vanishes, its row turns red, the message bar says nothing. (Three and ten blocks: first tester only) | same cause as row 4 (`nameFaces`) | Partly: P item 4 | `round-lost` |
| 16 | Presses the pencil on a step cut made from a region, types a second later | The "Depth (mm)" box has lost the keyboard: nothing changes, nothing says so | same cause as row 9 (`ui/panel.ts`) | New | `depth-box-keys` |
| 17 | **[Mended, `in_2997`, in Link and Unlink (the name is still `...k#1`); not seen in a page]** Cylinder with a locked diameter, a hole cut in its top, Link then Unlink | The body does not keep the locked diameter: the outer wall's name became `...k#1` and Unlink looks for the exact name | `facenames.mjs` `nameFaces` (the `#1`), `linkstate.ts` `linkCommand` | Not as such (near P items 4, 14) | `unlink-no-lock` |
| 18 | Unlinks a cylinder with a locked diameter, clicks the wall, types 40 | The wall becomes 40, the lock still says 30; Link is then refused over a lock that does not match the body. (A drag of the arrow is refused, as it should be) | `control/modal.ts` `doEntry` (the lock check looks only at an open operation) | New (roadmap: built `in_2936`, not seen in a page) | `stale-lock` |

### Misleading

| # | A person does | What goes wrong | Responsible | Known? | Model |
|---|---|---|---|---|---|
| 19 | Pencil on a step cut "Extrude 5 mm" that has a Hollow after it, types 10 | The bubble is "Size" (height left under the step): the cut becomes 20 deep. One pencil, three meanings (rows 6, 16, 19) | `doStepPencil`: `reopenExtrude` returns null, a push-pull is opened | Not pinned (the like was mended once, `in_2689`) | `step-cut-size` |
| 20 | Clicks the outer part of a lit Mover arrow where a corner of the body is behind it | The corner is picked, the Mover goes, the typed number moves nothing. (World-plane case: first tester only) | `control/pointer.ts` (a vertex wins over the arrow, `in_1950`); `handles.ts` `doGizmoHover` lights it all the same | New | `arrow-corner` |
| 21 | Moves a body, draws a second body, changes the Move by its pencil | The second body is gone until Esc: the model stays rolled back (bar and badge show it, no words) | `roundedit.ts` `reopenMotion` returns null when a sketch followed the Move | New | `rolled-back` |
| 22 | Cuts a slot through a block from a sketch on its top, clicks one half's top, types 14 | It becomes 24 tall: the click took an unseen region of body edges on the face, and the number was added | `operation/regions.ts` `curvesOn`, by decision (`dec_body_edge_pieces`, `in_1338`); nothing shows it is not the face. Owner's call | Related only: P item 27 | `region-over-face` |
| 23 | Opens a line repeat again by its pencil | No number bubbles, Tab does nothing, a typed number is the distance (which is how row 5 came about) | `control/modal.ts` `openRepeat` (`chosen: null`), `entry.ts` `repeatEntries` | New | `repeat-pencil` |
| 24 | Clicks the wall of a turned cylinder, reads "R 15", types 17 | The number is a diameter: radius 8.5. An upright wall shows no R. Seen by two testers | `annotations.ts` `radiusOf` against `operations.ts` (wall pull is a diameter) | Not as a fault (roadmap: the two bubbles as one component) | `radius-diameter` |
| 25 | Clicks a cylinder's top rim and looks for Fillet / Chamfer in the bar | The bar is empty: a rim in two half circles is not counted as a rim. A chamfer needs a negative number | `operation/roundcaps.ts` `roundCapabilities` | New | `rim-bar` |
| 26 | **[Mended, `in_2997`; not seen in a page]** Types a hole's depth beside a fillet | While typing, the bar says the fillet "could not be made as a smooth round"; the finished body is right | same floating as row 10, in the preview | New | `preview-message` |
| 27 | Drags the hole's row below the boss's row | Refused with a reason that is not true: the boss's frozen sketch names the shape before it | `interaction/reorder.ts` `needsOf` reads `params.frozen` | New | `reorder-refusal` |

### Cosmetic

| # | A person does | What goes wrong | Responsible | Known? | Model |
|---|---|---|---|---|---|
| 28 | Draws a rectangle overhanging a face, cuts the part on the face | History shows the cut under a "Sketch 3" nobody drew; their Sketch 2 is last. Seen by two testers | `interaction/panels.ts` `panelOf` (rows) | New | `sketch-rows` |
| 29 | Turns a body a second time about its own axis | Three rows "Rotate", none with an angle. One Undo takes all three | `operations.ts` (typed body turn stored as three world turns); row label | New | `rotate-rows` |
| 30 | Types 26 on a flat face of a turned body | The file holds 25.999999 (or 10.000001) | `operations.ts` `measuredAt` (rounded ray on the mesh) | New | `millionth` |

Which rows share a cause, so one mend may cover several: 1, 2, 14 (flat pull after a turn stays behind the rounds); 4, 15, part of 17 (`nameFaces`); 9, 16 (`panel.ts` focus); 6, 7, 19 (what the pencil's number means); 10, 26 (a round floated past a cut that does not shape its edge).

## Repeat steps

All from a new project; "block" is a rectangle on the ground plane extruded; a number is typed and Enter pressed; "turn" is double click the body, the Mover's turn button, a ring, the angle.

1. Block 60 x 40 x 20. Fillet 5 on the vertical edge at the +X/+Y corner. Turn X 25. +X face typed 70 (right, 55892.70). Top face typed 26: 56363.94, should be 72660.51.
2. Block 60 x 40 x 20. Chamfer 4 on the top edge at -X. Turn X 25 (or Z 30). +X face 70 (right). Top face 26: 70800, should be 72480.
3. Block 60 x 40 x 20. Turn X 25. Sketch on the tilted top, circle 16 at (-8,-4), cut -25: 44293.49, should be 43978.76; look along Z. The same typed -20 is refused. Right at other centres and at X -25, X 20, X -30, Y 25.
4. Block 30 x 20 x 8 at the origin; the same centred on (0,45). First top typed 11, second top typed 13. History pencil on "Body 1 · Extrude 8 mm", type 20: A 16800 and B 4800, should be 13800 and 7800.
5. Block 10 x 10 x 10. Line repeat, 20 apart, 6 copies. Third copy up 15 with the Mover. Pencil on the repeat, type 4: one body of 3000 at z 15..25, should be at z 0..10.
6. Block 60 x 40 x 30. Circle 10 on the top, cut -5. Pencil on "Extrude 5 mm", type 9: 72000, should be 71293.14.
7. Block 60 x 40 x 10. Hole 10 at (-15,0) cut -6. Boss 12 at (15,0), 8 tall. Fillet 3 on the edge at (30,-20). +X face typed 65. Fillet 1 on the boss rim. Move 20 X. Pencil on "Push / pull 5 mm", type 10: two bodies, 11414.76 and 896.99.
8. Block 60 x 40 x 10, typed sizes. Double click, Link. +X face typed 70: a Push / pull row, the sketch still 60. Sketch line typed 80: body 90 wide.
9. Block 60 x 40 x 10. Turn X 90. Boss 12 x 8 on a big face. Pencil on Body 1, 20, Enter. Click nothing. Pencil on "Rotate", wait a second, type 45, Enter: a new "Move 45 mm X".
10. Block 60 x 40 x 10. Fillet 3 on the top edge at x 30. Hole 10 at (22,0) through. Pencil on the fillet, 6: 22923.824, should be 22909.255; look along Y.
11. Block 30 x 20 x 8. Move 40 X, turn Z 90. Drag the History bar to under the Move, draw a block 10 x 10 x 20 at (0,40), bar to the end: both turned about the middle of both. Mirror: block at x 20..40, Mirror copy at 0, bar above it, a block at (30,40), bar to the end: 4 bodies.
12. The model of row 7. Drag "Move 20 mm X" to just under Body 1: 26877.68, should be 26406.44.
13. Cylinder 40 x 40 (or a block). Turn X -30. Top typed 50: History says "Extrude 50 mm"; the bottom's centre goes from (0,-10,2.679) to (0,-12.5,3.349).
14. Cylinder 40 x 40. Fillet 5 on the top rim. Turn X -30. Wall typed 50. Top typed 46: refused; should be 89515.70.
15. Two blocks 10 x 10 x 6 apart. Fillet 2 on the front top edge of each. First top typed 9: 900, should be 891.42; the fillet's row is red.
16. Block 60 x 40 x 30. Rectangle (0,-26) to (36,26) on the top, cut the region on the face -5. Pencil on "Extrude 5 mm", wait a second, type 10: nothing.
17. Cylinder 30 x 20, diameter typed. Circle 8 on the top, cut -5. Link, Unlink. Drag the wall's arrow: it goes (a plain cylinder refuses).
18. Cylinder 30 x 20, diameter typed. Link, Unlink. Click the wall, type 40. Sketch circle to 40. Link: refused for a 30 mm lock.
19. Block 60 x 40 x 30. Hollow 2, top open. History bar to under Body 1. The step cut of row 16. Bar to the end (17112). Pencil on "Extrude 5 mm", type 10: 15312, should be 16512.
20. Block 10 x 10 x 6 centred on (-15,40). Double click its top. Click the Y arrow at 80 to 90 % of its length, where the corner (-20,45,0) is behind it.
21. Block 20 x 20 x 10. Move 40 X. A second block at the origin. Pencil on the Move, 70, Enter: one body shown until Esc.
22. Block 60 x 20 x 10. Rectangle (-3,-14) to (3,14) on the top, cut the middle -10. Click the left half's top, type 14: 24 tall.
23. The model of row 5 before the edit. Pencil on the repeat: no bubbles; Tab; type a digit.
24. Cylinder 30 x 20, fillet 3 on the rim. Turn X 90, turn Z 30. Click the wall: "R 15". Type 17: radius 8.5.
25. Cylinder 30 x 20. Click the top rim; look at the bar; Tab; ring Shape > Fillet chamfer.
26. Block 60 x 40 x 10, fillet 3 at x 30. Circle 10 at (22,0) on the top. Type -, 1, 0 slowly.
27. The model of row 7. Drag "Extrude 6 mm" below "Extrude 8 mm".
28. Block 60 x 40 x 30. The step cut of row 16. Open History.
29. Block with a fillet. Turn Z 30. Turn X -20. Open History.
30. Block, turn X 25, top typed 26. Read the step in the saved file.

## What came out right

**Turned bodies (16 sequences).** The mends confirmed: filleted cylinder turned, wall typed wider and narrower, fillet follows, ends stay (`in_2977`); the owner's second case (chamfer 8, top pulled, turn X -36, wall to 60 and to 30). Also: the first pull edited by its pencil after a turn; two turns; pull, turn again, pull again; turn before the fillet; fillet and chamfer on one cylinder; Move in place of Rotate; a plain cylinder turned twice (later end pulls); *side* faces of a turned filleted and chamfered block, one and two turns; a through hole made before and after the turn, its wall pulled smaller and larger; a blind hole on a tilted face; a linked turned cylinder; undo and redo throughout.

**Rounds (15).** A filleted and chamfered block moved by 13 typed moves and by 10 mouse drags of the arrows: the old "fillet lost after about 7 mm of moves" did **not** come back. Cylinder with a rim fillet moved, turned twice, scaled by 2. Wall pull after moves, a turn, two turns and a scale (`in_2942`, `in_2977`). Top, side and end faces of a filleted block typed after 7 moves. A hole touching the fillet's start line (sizes 1, 3, 9). A circle crossing the filleted edge. A cut across a fillet. A boss on a chamfer face, chamfer then edited. Delete and suppress in the middle of History. A hole after moves and after a turn. Fillet edited after turns and a scale. A chamfer on a rim by a negative number. A wall pulled thinner than its fillet (limited, with a message).

**Several bodies (17).** A body moved and turned, a second drawn later. A second body drawn where the first used to stand. Two blocks touching, overlapping by 8 mm, and in the same place: pulls, rounds, wall pulls, undo, redo land on the body clicked. A slot across two bodies. Subtract and Intersect, the cutter then edited. Hide. Delete of a body with its steps. Line repeat with one copy raised, count 6, 4, 8. A cut that splits a block, an extrude on each half, the cut suppressed. Ten rounded parts moved apart. Mirror copy, then a round on the original. Two cylinders on one axis (`in_2942`). A saved file opened again.

**Sketches on faces (16).** Boss and through hole on a block made taller. Boss on a boss. Pocket on a side face. A side face with a pocket pulled out, then Move, Rotate, pencil edits, undo, redo. A sketch on a face of a turned body. Hollow with the top open, block height changed three times. Hollow, then a step cut put in before it. A boss on the inner floor and on the outer wall of a hollow. A turned cylinder with a boss, wall and height changed. Revolve 360. A projected rim follows its hole. A fastener hole, then Move and Rotate at the end. A post down from an offset plane. A sketch on a round wall is refused with a message. *Known items seen as the list says, not counted again:* P items 5, 6a, 19, 21.

**The link and History (18).** Unlinked: a sketch edit leaves the body. Link drops a stacked wall pull and says so; Undo brings it back. A linked cylinder's wall writes the circle, also turned. A locked wall refuses the arrow drag. A cylinder with round and hole through Link, sketch edit, Unlink. Two extrusions from one sketch, each with its own link. A seven-step block and a turned cylinder: the first depth edited by the pencil gives the same body as building it so, to the last digit. Each of six steps suppressed and unsuppressed. Rows dragged to other places (three allowed and right, one rightly refused). Undo 15, redo 15 on six models. Save and Open in a fresh browser on two models. No console or page errors in any run.

## What could not be driven

- Pulls were click, typed number, Enter; the pull arrow was not dragged in the tilted runs. The camera was not orbited, so faces turned away (a cylinder's bottom, a block's -X and -Y faces) were not pulled.
- A tube (hole along a cylinder's axis) turned, a fillet on a hole's rim, a chamfer on a vertical edge: not built. The angles at which the hole's lid appears (row 3) are not mapped beyond those named.
- Moves of 200 mm and more (the body leaves the screen). Opening a saved file from a script in the rounds runs. Scale along one axis (the unlock was not found). An oversize chamfer on a block. Unsuppress by its icon.
- A split moved by editing its cut (P item 8), a count lowered with the copies still apart, Scale, Round repeat and Path repeat with a second body, a grid repeat (P item 9), a cut through two bodies of different height.
- The block widened by its sketch's own dimension, a revolve with its profile moved, a circle about a projected centre, a fastener hole with an earlier move or turn, a hollow with the body moved upstream.
- The link icon on a History sketch row was not found (Link was pressed from the bottom bar). Two extrusions of the very same circle. Dragging in a linked sketch. The arrow drag of a linked box with locked lengths (row 8) did not give a clear answer on the repeat.
- Not repeated by the second tester: the three and ten block cases of row 15, the world-plane case of row 20, and the remark that the bottom bar's tooltip names the last operation when nothing is in progress.

## Reported, but not faults

- **A fillet larger than the side face of a block eats the face, where a cylinder's rim is limited.** By decision (`dec_edits_saturate`, `in_405`; `roundcaps.ts` `edgeLimit`): a straight edge past its size is cut where the face ends, and a message says so. Left over, cosmetic: a fillet of exactly the face's width (an exact quarter round) still shows "could not be made as a smooth round".
- **A right click on a Mover arrow chooses the arrow, and the typed move goes along X.** The script misread it: no ring opened, the screen showed each state (arrow lit, then let go, the box marked X). Left over, small: the rule "a long press on an arrow chooses it" (`in_300`, for a phone) is applied to a mouse too, so a right click where an arrow passes gives no ring (`pointer.ts` `doMenu`).
- **Rotate with one face picked on a filleted block does nothing.** Rotate with one face turns that face (it twists a plain block), which a body with a round face cannot take; it is refused and said. Left over, wording: the message speaks of "corners" and does not say to double click the body to turn all of it.
- **After a region cut, a click on the face beside it picks the sketch's leftover region.** A second click takes the face, and Hollow asks for the face and then works. One extra click; a region cut leaves its sketch shown, a matter of taste for the owner.
- **A small size typed on a side face leaves the boss as a loose body.** The app made the 5 mm block that was typed. A word when a pull leaves a piece loose would be a new wish.
- **The first click inside a figure of a shown sketch selects the ground plane** (half of the finding in row 27): the click landed on the plane tile at the origin; off the tile the figure is picked at once.

## For the owner

Nothing is decided here. Questions this raises: whether a flat face pulled after a turn should go before the rounds as round walls now do (roadmap question 3 of `in_2977`; rows 1, 2, 14 are what a person got that day; answered and built since, `in_2992`); which record wins for a linked box's side face (row 8); whether a region of body edges should take the click from its face (row 22); what the pencil's number should mean on a cut and on a pull (rows 6, 7, 19). *Since (`in_2997`):* the mends of rows 4, 5, 10, 15, 17, 26 raise their own questions (a push through the whole body, files saved under the old naming, a Move of a body since joined, row 11): `docs/roadmap.md`, "Questions for the owner (`in_2997`)".
