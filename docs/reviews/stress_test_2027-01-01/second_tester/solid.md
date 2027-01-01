# Solid operations: second tester's verification

Re-run at 1280x800, headless Chromium, http://localhost:5173/, fresh page per case. Scripts and screenshots: `/tmp/claude-0/s/782312896254/scratchpad/t/solid/verify/`.
Nothing in the repository was changed; no test suite was run.

Summary: of 15 findings, 9 re-run. 2 are proposed as contained repairs (solid-05 fillet 1e9, solid-07 primitive preview never drawn) plus 1 part of solid-08 (unreadable text in a primitive's box).
3 of the first tester's 6 "wrong-result" findings are behaviour the owner decided (solid-01, -02, -03), 2 are artefacts of how the numbers were read (solid-06, solid-10), 1 was not reproduced (solid-12).

| id | verdict | class | one line |
|---|---|---|---|
| solid-01 | confirmed | owner-decision | the figure selected is the ring OUTSIDE the face (`in_3239`), which only touches the body, so it joins (`dec_extrude_cut_or_add_rule`) |
| solid-02 | confirmed | owner-decision | typed positive = the size wanted, typed minus = a cut that far (`in_2692`); a push through deletes the body (`in_3059`, `in_3361`) |
| solid-03 | confirmed | owner-decision | `in_3176` default 13: "a mistyped number shows a message and applies what is visible" |
| solid-04 | confirmed (one case re-run) | owner-decision | `dec_edits_saturate` B; the words were chosen by the owner's go-ahead (`in_2692` q13, `in_3176` q11) |
| solid-05 | confirmed | fix-obvious | fillet 1e9 is kept as a step that shaves 0.005 mm; 1e5 is refused correctly |
| solid-06 | artefact | owner-decision | the hole is drawn at 3.0 on purpose and the fit is a clearance that reaches the view and STL: the exported STL has 3.4 mm holes |
| solid-07 | confirmed | fix-obvious | the primitive's preview is never drawn: gated on a value that is always null while the tool is up |
| solid-08 | confirmed (abc re-run, rest by reading) | fix-obvious (unreadable text) / owner-decision (the rest) | |
| solid-09 | not-retested | owner-decision | `in_438`: the axis starts on the longest straight line of the figure itself |
| solid-10 | artefact | not-a-bug | 6335.554 is the rough unfused preview read 2.5 s after Enter; about 10 s later the step is refused with a clear message |
| solid-11 | confirmed | owner-decision | the drawn circle's disk no longer exists once the face's edges cut it in pieces, so nothing is selected |
| solid-12 | not-reproduced | not-a-bug | Part cutter arms the pen and says "Draw on the part, then press Enter to cut" (3 of 3, also with the first tester's own script) |
| solid-13 | not-retested | owner-decision | wording |
| solid-14 | not-retested | owner-decision | |
| solid-15 | not-retested | owner-decision | |

---

## solid-01  Oversized circle with a minus adds a slab: CONFIRMED, owner-decision

- Re-run: `verify/v1.mjs s1 100 -5`, `verify/v2.mjs 100 -5` (two fresh pages): volume 51269.908, bbox [-50,-50,0]..[50,50,20], 8 faces. Same as reported.
- What really happens (the first tester's cause is not right): after Esc the selection is `d/disk@e_004.k`, and the step made is `extrude parts [d/e_004.k] holes [the four sides of the face, copied as lines] depth -5`. The figure is the **ring between the circle and the face's outline**, not the whole disc. The preview shows exactly that: the face rectangle is left uncoloured (`verify/v2-100_-5-prev.png`). A ring 5 mm down from z = 20 does not go into the box, it only touches its sides, so by the rule it joins: 16000 + (pi*50^2 - 800)*5 = 51269.908. The sign is not ignored; the figure does not overlap the body.
- Code: the ring region is `operation/regions.ts` `Outline` / `operation/loops.ts`; the mode is read at `app/src/interaction/runop.ts:154`.
- Intent: `dec_body_edge_pieces` (accepted), `in_3239`: "A closed outline of the body's edges that nothing drawn touches ... when it lies inside a drawn figure ...: the ring between the edge and the figure is a region of its own". `dec_extrude_cut_or_add_rule` (accepted): "a figure that only touches a body or stands apart is a piece of its own, or joins what it touches".
- Product question left for the owner: after drawing a circle round a whole face, should Esc select the ring (now), or the ring and the face's region together (then -5 would face the part off)? Not a contained repair: it changes which region a new figure selects.

## solid-02  Typed size on a pulled face: CONFIRMED, owner-decision

- Re-run: `verify/v1.mjs s2`: 10 -> volume 8000 (z 0..10, `setStepParams s_002 depth 10`); -10 -> 8000; 5 -> 4000; 0 -> body removed with "The whole body was cut away. Undo brings it back".
- Cause: `app/src/interaction/operations.ts:900` (`valueOf`): "a typed size is the size you want: how far to move is what is missing from the size now"; a negative on a flat face is taken as a distance inward (`takesInward`, line 872).
- Intent: the comment cites `in_2692` (questions 9 and 10 of the walkthrough). The body deleted by a push right through: `dec_face_edit_by_step` "A push right through a body (owner's answer, `in_3059`)" and `dec_edits_saturate` "Typed too (`in_3361`)". So the first tester's reading of `dec_edits_saturate` ("refused") is out of date: the owner changed it.
- Still fair as feedback: nothing on screen says the box is a total ("Size" is only a tooltip). A label is a wording choice for the owner.

## solid-03  A refused key leaves another number: CONFIRMED, owner-decision

- Re-run: `verify/v3.mjs 1e1`: box shows 11, message "That key is not allowed in a number box ...", Enter makes a fillet of 11 (volume 14961.327).
- Cause: `app/src/interaction/control/modal.ts:687-695` (`typedOrRefused`): the letter is refused, the text stays, Enter applies it.
- Intent: `in_3176`, default (13): "a mistyped number shows a message and applies what is visible", taken by the owner ("I will take your recommendations on all else"). The code comment at modal.ts:690 names it. `dec_typed_numbers_are_read`: "read, or refused in view".

## solid-04  Oversize fillet and chamfer are cuts: CONFIRMED (fillet 20 re-run), owner-decision

- Re-run: `verify/v3.mjs 20`: volume 12566.371 (the exact quarter round) with the note "could not be made as a smooth round at this size, so the corner was cut away as far as the faces beside it allow".
- Intent: `dec_edits_saturate` B (accepted); "the oversize fillet is kept as made, the words are mended" (`in_2692` question 13, runop.ts:186); the note's wording was redone under `in_3176` (11).
- Small real flaw inside it: at exactly the face width (20) the region path makes the true round and still says it could not. Telling "tangent" from "crossing" needs the face extents in `regionRound`; not a one-line change, so left with the wording.

## solid-05  Fillet 1000000000 is kept as a step: CONFIRMED, fix-obvious

- Re-run: `verify/v3.mjs 1000000000,100000`: 1e9 -> step made, volume 15996.161, bbox y max 9.995, 6 faces; 1e5 -> "A fillet of that size would take all of the body", body unchanged.
- Cause: `app/src/compiler/kernel/occt/interpreter.mjs:5476-5494` (`profile` inside `regionRound`): the cutting region is drawn at the size typed, so at 1e9 its corners are a thousand kilometres away with a 1e-4 offset on them. The boolean with that tool loses its precision, takes a 0.005 mm skin instead of the body, the volume changed so the "did nothing" check at 5534 passes, and line 5572 returns a body instead of "empty".
- Intent: no decision asks for it; `dec_edits_saturate` says numbers saturate, and 100, 1000 and 1e5 are refused with "would take all of the body".
- Proposed repair (one file, 4 lines; not applied). A size whose rounding already clears the whole body takes the same region as any larger one, so cap it there:

```diff
--- a/app/src/compiler/kernel/occt/interpreter.mjs
+++ b/app/src/compiler/kernel/occt/interpreter.mjs
@@ regionRound, inside the loop over the straight edges (line 5476)
     const profile = (sz, where) => {
+      // past the size whose arc or bevel stands clear of the whole body (its nearest point is further from the edge than the body reaches) a bigger size takes the same region, the wedge between the two faces:
+      // it is made at that size, so a tool a thousand kilometres wide is not handed to the boolean (a fillet of 1e9 took a 0.005 mm skin and was kept as a step)
+      const clear = mode === "chamfer" ? reachAll / Math.cos(alpha / 2) : reachAll / (1 / Math.sin(alpha / 2) - 1);
+      if (convex && sz > clear) sz = clear;
       let reach = mode === "chamfer" ? sz : sz / Math.tan(alpha / 2); // how far along each face the rounding begins
```
  (`reachAll` = twice the body's diagonal + 10, already defined at line 5463; for the demo box the cap is 261 mm for a fillet, 153 for a chamfer.)
- Tests: `app/test/regionround.test.ts` (sizes 10 to 20 on an 18 mm block, 100 and chamfer 50 refused: all under the cap of about 150 / 88 there, so no assertion changes), `app/test/sphericalcorner.test.ts` (sizes 3 and 4), `app/test/edges.test.ts`, `chamferflat.test.ts`. A new case `{ value: 1e9 }` in the "would take all of the body" test of `regionround.test.ts` would hold it.
- The other parts of the finding (extrude 1e9, extrude 0.000001, box 1e9) were not re-run: ideas, owner's choice of a floor and a ceiling.

## solid-06  Fastener holes cut at 3.000: ARTEFACT, owner-decision

- Re-run: `verify/v4.mjs`, `verify/v6.mjs`. Kernel volume 15434.513 (four 3.000 holes), as reported. But the Cut also sets the parameters `hole_clearance = 0` and `hole_M3_medium = -0.2 + hole_clearance` and puts the hole walls in a clearance group (`setFits`).
- Exported through ... > Save > STL: "Exported model.stl (STL): 2,044 triangles ...; with the clearances". Volume of the mesh: 15273.96; four holes of 3.4 mm would be 15273.66, of 3.0 mm 15434.51. So the printed part has 3.4 mm holes.
- Intent: `dec_fastener_holes_special` (accepted, origin human, `in_3589`): "a screw's hole is drawn at the screw's own size (M3: 3 mm) and the ISO 273 room is the clearance of its wall ... it reaches the view and STL, 3MF and OBJ, not STEP, measures or drawings: there the hole is the screw's size." Code: `app/src/interaction/fastenercut.ts:82-118`. The panel says it: "empty: screw size, with the fit as clearance".
- The first tester read `snapshot().kernel.volume`, which is the body before clearances. Worth telling the owner all the same: a STEP sent to a machine shop has 3.000 holes by this decision.

## solid-07  Primitive: no preview while it is placed and sized: CONFIRMED, fix-obvious

- Re-run: `verify/v10.mjs` (demo box), `verify/v11.mjs` (empty page, also after turning the view): after the placing click the Width and Depth boxes follow the pointer (7.57 x 5.68; 18.22 x 1.81) and nothing is drawn, in the top view and in a turned view (`verify/v10-placed.png`, `verify/v11-orbit.png`). An extrude's preview is drawn in the same headless browser (`verify/v2-100_-5-prev.png`), so it is not the software GL.
- Cause: `app/src/interaction/frame.ts:840`: `const solidNow = shown && !s.op ? solidShown(...) : null;`. `shown` is `operationResult(s)` (line 721), which returns null at line 560 whenever no operation, repeat or cut is open. A solid being placed is a tool with no operation, so `solidShown` is never called. The line is as it was in the commit that built the tool (7251d49b); the preview has never been drawn.
- Intent: contradicts `dec_solids` (accepted): "a click places it on the ground or a face, the solid is seen as it will be".
- Proposed repair (one line; not applied):

```diff
--- a/app/src/interaction/frame.ts
+++ b/app/src/interaction/frame.ts
@@ -840 +840 @@ frameBase
-  const solidNow = shown && !s.op ? solidShown(s, outcome.kernel?.mesh ?? null) : null;
+  const solidNow = !s.op ? solidShown(s, outcome.kernel?.mesh ?? null) : null; // (a solid being placed is a tool, not an operation: `shown` is null for it, and its picture was never drawn)
```
  `solidShown` returns null by itself unless a solid tool has been placed (`solidPicture`: `!t?.solid || !t.points.length`). Because this path has never run in a page, the picture needs one look after the change (the `ToolFrame` it builds is `kind: "add", mode: "boolean"`, drawn by `ui/view/toolpass.ts:149`).
- Tests: none reach it (`grep solidPicture|solidShown|armedSolid app/test` finds nothing; `solidsnapshot.test.ts` is another thing). No assertion changes.
- Not part of the repair, owner's choice: the view turning to the top when a solid is chosen (the tool faces its plane as a sketch tool does, `modal.ts:193` `facePlane`), and a solid dropped in the top view landing on the ground inside a body.

## solid-08  Primitive sizes: quiet corrections: CONFIRMED, fix-obvious for the unreadable text

- Re-run: `verify/v10.mjs abc`: Width "abc", Create -> a box 7.57 wide (where the pointer was), no message, the box still reads "abc". The rest confirmed by reading.
- Cause: `app/src/interaction/control/solids.ts:26-31` (`sizesOf`, `typed`): text that is no number gives null and the pointer's or the starting size is used; `Math.abs` turns -5 into 5; `Math.round` turns 3.5 sides into 4. `app/src/operation/solidshapes.ts:32`: the floor is 0.05 mm and its message is "every size must be above 0".
- Intent: the silent replacement contradicts `dec_typed_numbers_are_read` (accepted): "A typed number is read, or refused in view; never changed without saying".
- Proposed repair for the unreadable text (one file; both messages are already in `app/src/locales/`; not applied):

```diff
--- a/app/src/interaction/control/solids.ts
+++ b/app/src/interaction/control/solids.ts
@@ makeSolid (line 72)
   const t = s.tool!, pl = planeOf(s, t);
   if (!pl) return s;
+  // a box whose text is no number is said, not made at the size the pointer happens to give (`dec_typed_numbers_are_read`: read, or refused in view)
+  for (const [i, f] of SOLIDS[t.solid!.shape].fields.entries()) {
+    const text = (t.solid!.typed[i] ?? "").trim();
+    if (text === "") continue;
+    if (f.role === "sides" && !/^\d+$/.test(text)) return { ...s, session: { ...s.session, message: "the sides are a whole number from 3 to 64" } };
+    if (f.role === "detail" && !/^\d+$/.test(text)) return { ...s, session: { ...s.session, message: "the detail is a whole number from 1 to 8" } };
+    if (f.role !== "sides" && f.role !== "detail" && typedLength(text) === null) return { ...s, session: { ...s.session, message: `"${text}" is not a number yet: finish the sum or take the last sign away` } };
+  }
   const sizes = sizesOf(pl, t), why = solidProblem(t.solid!.shape, sizes);
```
  (`typedLength` and `SOLIDS` are already imported there. Afterwards `python3 tools/check_i18n.py` and `tools/check_words.py`, since a message is used in a new place.)
- Tests: none cover `makeSolid` or `sizesOf` (grep of `app/test`); no assertion changes.
- Left for the owner: "every size must be above 0" for 0.0001 (the floor is 0.05; new words mean 22 locale files), a minus taken as its size, "Diameter" of a prism being across corners.

## solid-09  Revolve's default axis: not re-run, owner-decision

- `dec_spiral_extrude`, `in_438` (accepted): "It begins on the longest straight line of the first figure (a line selected with the figure is the one)". The hint's "the longest straight line" means the figure's own. The hint could say "of the figure"; wording.

## solid-10  Spiral with overlapping turns: ARTEFACT (of reading too early)

- Re-run twice: `verify/v7.mjs 360/10`, `verify/v7b.mjs 360/10`. 1.5 s after Enter: volume 6335.554, faces null, bar "Working... | Cancel". 9.5 s after Enter (15 to 20 s in the other run): the step is gone (history back to 1), the bar says "The overlapping turns of the spiral could not be joined into one body at this size".
- 6335.554 = 6283.185 * 363/360: the pieces of the spiral before they are fused, each running 3 degrees past its share (`dec_spiral_extrude`, `in_2198`: "While a size is dragged the pieces are left unfused as a compound ... and are not kept"). The first tester's `settle(p, 2500)` read that rough answer. No faceted body is kept.
- What is real: this spiral (the figure standing on its own axis, advance 10 for a 20 mm figure) cannot be made, and says so after about 10 s of "Working...". A limitation of the fuse, with a true message; making it work is larger work in the kernel (`in_1344`).

## solid-11  Overhanging circle is not selected after Esc: CONFIRMED, owner-decision

- Re-run: `verify/v9.mjs 30` and `10`: with 30 the selection is empty from the moment the circle is made, "-20" and Enter change nothing, no message; with 10 the disk is selected and -20 cuts (14429.204).
- Cause: `app/src/interaction/control/modal.ts:380`: `sel0 = fin.select.filter((r) => r in sceneOf(next).parts)`. The tool asks to select `d/disk@e_004.k`; once the face's edges cut the circle in three that disk is not a part any more (its pieces are), so nothing is selected. Typing with nothing selected goes nowhere, as everywhere.
- Which piece to select (the one on the face, all three) is a choice, not a slip of the code: for the owner. A hint "click a region to extrude it" would be the small version.

## solid-12  Part cutter does nothing: NOT REPRODUCED

- Re-run: `verify/v8.mjs` twice and the first tester's own `a3.mjs` once (`verify/a3copy.mjs`): `tool` is `{kind: "line"}`, message "draw on the part, then press Enter to cut", the bar has "+ Cut plane", "Auto cut", "Exit". Code: `app/src/interaction/control/cutter.ts:834` (`startCutting`).
- The first tester's `a3.mjs` printed the same thing; the finding seems to come from `a2.mjs`, which opens every Shape item in one page one after another.

## Not re-run (design or wording)

- solid-13 Boolean wording ("Fuse positive", "Delete negative"): owner-decision (words).
- solid-14 A click elsewhere applies the open operation: owner-decision (the documented "click out to apply").
- solid-15 White rectangle after an extrude from the top view; world planes drawn through bodies: owner-decision (look).
