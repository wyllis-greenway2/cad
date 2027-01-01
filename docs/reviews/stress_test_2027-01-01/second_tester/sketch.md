# Sketch area: second tester's verification (2027-01-01)

Scripts and screenshots: /tmp/claude-0/s/782312896254/scratchpad/t/sketch/verify/ (v1..v5.mjs). Viewport 1280x800, fresh page per case,
real mouse/keyboard only; numbers read from `__cad.state` / `snapshot()` (read-only). Nothing in the repository was changed, no test was run.

Summary: 10 findings re-run, all 10 reproduced (no artefacts found). 6 have a contained repair (01, 02, 06, 07, 10, 19; 09 has a
contained repair for its false sentence only). 04, 08 and the negative-size part of 03 are as the owner decided.

## Re-run

### sketch-01  "Delete constraints to proceed" deletes the arc's internal arcEnds relation: CONFIRMED, fix-obvious (wrong-result)
- v1.mjs. Slot fully defined; drag of e_002.p0 by (+120,-90) refused; conflict.victims = [r_003 arcEnds, r_009 horizontal, r_011 radius, r_013 fixed].
  After the button: right arc centre (11.824,-2.457), ends 11.449 and 17.247 from it (left arc 8.000/8.000); the 4 tangent relations are still
  listed. Screenshot v1-deleted.png shows the sharp corner. One Ctrl+Z restores all.
- Cause: app/src/interaction/session.ts:702-703 builds the refusal's `victims` from the solver's conflict ids without taking out `arcEnds`
  (the three other places that name blocking constraints do: session.ts:337, :398, :681, runop.ts:211). `overrideRefusal`
  (interaction/controller.ts:447-457) then removes every victim, so the structural relation that keeps both arc ends at one radius goes too.
- Intent: nothing asks for it; `dec_hide_structural_constraints` treats such relations as not the person's. `fewest` cites `constraints-02`/`in_2590`:
  "only what must go".
- Fix (session.ts, in `run`, lines 702-703): filter arcEnds out of both lists
  ```
  - const fresher = after.ids.filter((id) => !culprits.includes(id) && !before.ids.includes(id));
  - const all = fresher.length ? fresher : after.ids.filter((id) => !culprits.includes(id));
  + const structural = new Set(s.history.scene.relations.filter((r) => r.kind === "arcEnds").map((r) => r.id)); // (an arc's own tie to its ends is not the person's to delete)
  + const fresher = after.ids.filter((id) => !culprits.includes(id) && !before.ids.includes(id) && !structural.has(id));
  + const all = fresher.length ? fresher : after.ids.filter((id) => !culprits.includes(id) && !structural.has(id));
  ```
  Checked by hand in the page (v5.mjs): with Horizontal, Fix and the right radius taken away by their own bubbles and arcEnds kept, the same drag
  goes through, the corner lands on (22.8,11.73), the right arc is 15.681/15.681 from its centre and all four tangents hold (dot products 0.0000).
  This also fixes sketch-07 (the word "arcEnds" in the sentence).
  Tests: test/typedconflict.test.ts, test/refusal.test.ts, test/dragheld.test.ts, test/gizmo.test.ts read `conflict.victims`; none has an arc in
  the conflict (grep arcEnds in test/*.ts: only import.test.ts, hidejoins.test.ts), so no assertion should change.
- Left over (larger-work, not in the fix): `fewest` (session.ts:584-597) only tries removing locked numbers one at a time; here removing Fix
  alone would do, and three are deleted.

### sketch-02  Line typed length 0 makes a zero-length line: CONFIRMED, fix-obvious (broken)
- v2.mjs A. L, click (500,400), move (600,400), 0, Enter: parts e_001.p0 = e_001.p1 = (-13.24,0,0), 1 history step, no message. Circle 0 and
  rectangle 0x0 on the same page say "Nothing is made: the size must be above 0…" and make nothing.
- Cause: app/src/interaction/tools.ts:721-733 `lineNext`: with a typed length and no typed angle it returns `add(a, scale(d, length / l))`, which is
  the start point when length is 0 (the zero check at :731 is only in the typed-angle branch). modal.ts:851-852 then finishes the line with two
  equal points, and `finish` (tools.ts:1232-1235) draws it.
- Fix (tools.ts `lineNext`, after line 730):
  ```
    const length = len !== null ? Math.abs(len) : l;
  + if (length < 1e-9) return null; // (a typed 0: no line; Enter then says "nothing is made: the size must be above 0")
  ```
  The three callers take null (entry.ts:170 `if (n)`, tools.ts:1089 `if (nx)`, modal.ts:851 falls to `finish` with one point -> null ->
  commitFigure's sentence at modal.ts:365). Tests: test/tools.test.ts covers the line tool's typed sizes; no assertion expects a 0 line.

### sketch-03  Negative typed size made positive; "e" dropped; letters fire tool keys: CONFIRMED, owner-decision
- v2.mjs B. "-10" -> diameter 10 locked; "10-30" -> 20 locked; "5e-7" shown "5-7" -> 2; "1e9" shown "19" -> 19; line "-20" -> length 20 locked.
- Negative -> positive is decided: `dec_sketch_typed_sizes_hold` rule 1, owner's answer 6 in `in_3175` ("a negative typed sketch size
  (recommended: lock its positive size)" -> "6 yes I will take your recommendation"). Code: modal.ts:305 comment, tools.ts:346, :730.
- A formula that comes out negative (10-30) taking its absolute value, and the silent drop of "e", are not covered by that answer: small, for the owner.

### sketch-04  Polygon held only by equal sides: CONFIRMED, owner-decision
- v2.mjs D, v2-D.png. 5 equalLength relations, "7 degrees of freedom"; after dragging e_001.p1 the hexagon is irregular (same numbers as the first tester).
- As decided: `dec_polygon_tool` (accepted, origin human, `in_1280`): "every side made equal in length … the angles are left free (… would need a
  circle part drawn with it)". A real CAD gap, but the owner's to reopen.

### sketch-06  Typed angle shows a closed padlock, no angle kept: CONFIRMED, fix-obvious (false message)
- v2.mjs C. Both boxes carry the title "Locked: the number typed is also a constraint, this size is kept"; only `length 30 locked` is stored; a drag
  of the end turned the line from 45 to 15.7 degrees.
- Intent: `dec_sketch_typed_sizes_hold` rule 2: "The angle is not made a constraint (nothing to measure it against yet)". So no constraint is right;
  the padlock and its words on the Angle box are false. The same decision took the padlock off the offset for that reason (`in_3176`).
- Cause: interaction/entry.ts:174 marks every field of the line tool `typed` under one `constraint: true`; ui/chip.ts:131-146 paints a closed lock for each.
- Fix (2 files): add `noLock?: true` to `EntryField` (entry.ts:29) and `ChipField` (chip.ts:12);
  entry.ts:174 `...(label === "Angle" ? { unit: "°" } : {})` -> `...(label === "Angle" ? { unit: "°", ...(tool.kind === "line" ? { noLock: true as const } : {}) } : {})`;
  chip.ts:131 `if (constraint || f.pullLock)` -> `if ((constraint && !f.noLock) || f.pullLock)`.
  Tests: none reads the chip's lock (grep data-lock / "Locked: the number typed" in test/: nothing).

### sketch-07  "arcEnds" in the refusal sentence: CONFIRMED (seen in v1.mjs), fix-obvious, gone with the fix of sketch-01

### sketch-08  A line drawn on the vertical snap is not held vertical: CONFIRMED, owner-decision
- v2.mjs E. Line (0,18.92)-(0,-18.92); after Symmetric its ends are (0.0641,18.9197) and (-0.0367,-18.9198) (0.15 degrees); the first circle's centre
  moved from (-13.24,4.73) to (-17.014,-4.579). No relation but `symmetric`.
- As decided: `dec_hints_place_only` and `dec_auto_constraint_toggles` (accepted; Settings > "Constraints made automatically" has a Vertical switch,
  all off by default, `in_2693`/`in_2694`). Worth telling the owner that the default surprises, nothing to fix.

### sketch-09  No angle between lines that do not share a corner, and a false sentence: CONFIRMED, larger-work (+ a contained fix for the sentence)
- v2.mjs F. Two lines selected, 30 Enter: "That number has nothing to go to: select two parts to measure (corners or lines)" with two lines selected.
  Angle tool: "The lines do not share a corner".
- Feature: interaction/rows.ts:190-193 (`angle` needs `shared`); `dec_relations_standard` (provisional) lists "the angle between any two lines" as
  "Not yet in the table". Needs solver and bubble work: larger-work.
- Sentence cause: interaction/operations.ts:735-736 gives one fixed reason whenever no dimension is enabled.
  Fix: 
  ```
  - const a = measureAction(actionsFor(scene, selection), (x) => x.enabled);
  - if (!a || !a.unit) return { ok: false, why: "select two parts to measure (corners or lines)" };
  + const acts = actionsFor(scene, selection);
  + const a = measureAction(acts, (x) => x.enabled);
  + if (!a || !a.unit) return { ok: false, why: acts.find((x) => x.dimensional && !x.enabled && x.why)?.why ?? "select two parts to measure (corners or lines)" };
  ```
  Test: test/relations-ui.test.ts:63 matches the old sentence with ONE corner selected (no dimensional row with a reason): should still hold.

### sketch-10  In an open sketch the body's edge wins the click over the sketch's circle: CONFIRMED, fix-obvious
- v3.mjs P. candidatesAt at the rim: body edge rank 1 score 0.227, `d/e_004.k` rank 1 score 1.288. 4 of 4 rim points select the body edge; Delete:
  "an edge or face cannot be deleted…".
- Intent: the code already means the drawing to win while a sketch is open (`prefer: "drawn"`, control/state.ts:308; picking.ts:218 gives it 0.75 px, `in_2079`).
- Cause: app/src/operation/part.ts:409-423 `circleOps.hit` measures to the nearest of 96 sample POINTS of the rim, not to the rim; between two samples
  the score is up to half their spacing (about 1.6 px for this 50 px circle). The body's edge is measured to the segments of its curve
  (`lineOps.hit`, :388-395), so it is always nearer by more than the 0.75 px.
- Fix (part.ts `circleOps.hit`): measure to the segments between the samples
  ```
  - for (let i = 0; i < N; i++) { const t = …; const p = …; const [x, y] = px(pv, p); best = Math.min(best, Math.hypot(pv.x - x, pv.y - y)); }
  + const q = Array.from({ length: N + 1 }, (_, i) => { const t = (i / N) * Math.PI * 2; return px(pv, add(c.center, add(scale(pl.u, Math.cos(t) * c.radius), scale(pl.v, Math.sin(t) * c.radius)))); });
  + for (let i = 0; i < N; i++) best = Math.min(best, distToSegment2d([pv.x, pv.y], q[i]!, q[i + 1]!));
  ```
  Tests: test/picking.test.ts (:120 "a circle: its ring is a line-class candidate"), sketchthrough.test.ts, curvededge.test.ts use candidatesAt;
  scores only get smaller by under 2 px, no assertion on a score value seen. Not proven in a page (needs the change applied).

### sketch-19  A figure made of pieces starts Linked, a plain figure starts independent: CONFIRMED, fix-obvious (contradicts `dec_sketch_body_link`)
- v3.mjs a/b/c/d. Circle and rectangle: step params `linked: 0` + `frozen`, bar "Sketch and body fully independent…". Bow-tie lobe and the overlap of
  two rectangles: params `{depth:10, cut:"1", rim:"1"}`, no `linked`, bar "Linked. Edits to body or sketch inform each other".
- Contradicts `dec_sketch_body_link` (accepted, `in_2862`): "new extrusions start not linked".
- Cause: app/src/interaction/operations.ts:1095 `link0` keeps a step linked when any side's name matches `/^d\/(?!e_)/`, meant for figures made by a
  record (gear, cam, text). The pieces of crossing drawn lines are named `d/seg@e_…` / `d/arc@e_…` (interaction/regions.ts:343) and match it too.
- Fix (operations.ts:1095):
  ```
  - … f.outer.some((r) => /^d\/(?!e_)/.test(r))) ? {} : { linked: 0 });
  + … f.outer.some((r) => /^d\/(?!e_|(?:seg|arc)@e_)/.test(r))) ? {} : { linked: 0 });
  ```
  Freezing such a figure works: v4.mjs pressed Unlink on the bow-tie body; `frozen` was written with the 3-point polygon, volume stayed 894.916.
  Tests: test/modellinglink.test.ts, test/figurerefs.test.ts (the one test file with `seg@`), test/pullpastcut.test.ts: any that makes an extrusion
  of pieces through `opCommand` and compares its params would now see `linked: 0` and `frozen`; none found by grep asserting `linked` undefined.

## Not re-run (class only)
- sketch-05 line does not chain: owner-decision (`dec_sketch_typed_sizes_hold` "Not done": the owner "has not yet chosen", `in_2586`, `in_150`).
- sketch-11 each new shape after leaving is a new sketch; figures across sketches: owner-decision (`dec_normal_cad_sketches` rule 1; `dec_no_sketch_isolation`).
- sketch-12 Esc leaves the sketch: owner-decision (`dec_normal_cad_sketches`, `in_2691` 5 a: "An Esc that never leaves was the other option and was not taken").
- sketch-13 constraint tools drop after one use; Dimension ends on first click: owner-decision / decided and "Not built yet" (`dec_dimensions_measure_then_lock` 6 a): larger-work for the Dimension part.
- sketch-14 offset copy is free: owner-decision (`dec_sketch_typed_sizes_hold` rule 1, `in_3176`).
- sketch-15 empty page after reload: owner-decision (`in_3175` answer 10: "do nothing, we like blank").
- sketch-16 absurd sizes; Edges 1000 -> 10: owner-decision (no upper limit decided). modal.ts:696-699 is meant to say "the edges are a whole number from 3 to 64"; the first tester saw no sentence: worth one look.
- sketch-17 two lines folded onto each other: owner-decision (idea).
- sketch-18 what the sketch tells about its state: owner-decision (`in_2691`).
- sketch-20 angle offered between a line and the arc tangent to it: fix-obvious, not proven (rows.ts:190-197: the `angle` row takes an arc, a `line` with `center`, by its chord; a `hidden` for arcs would take it away).
