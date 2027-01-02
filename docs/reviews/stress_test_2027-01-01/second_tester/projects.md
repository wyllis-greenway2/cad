# Area `projects`: second tester's verification

Build 8f64cfc3, http://localhost:5173/, 1280x800, headless Chromium, mouse and keyboard only (`__cad` read only).
Scripts, screenshots and one download are in `/tmp/claude-0/s/782312896254/scratchpad/t/projects/verify/` (`v01.js` ... `v14d.js`, run through my own copy of the page server on another port; each finding from a fresh page).
Nothing in the repository was changed; no test or check was run.

Summary: 11 findings re-run, 11 confirmed (none refuted, none an artefact). One is a plain contained defect (projects-10). Most of the "wrong-result" findings are the app behaving as an accepted decision says; they are real launch risks but the owner's to decide, not bugs to patch.

| id | verdict | class | one line |
|---|---|---|---|
| 01 | confirmed | owner-decision | six typed lengths, no H/V: 5 -> 8 gives volume 24446.99, bbox y -26.50 .. 25.00 |
| 02 | confirmed | owner-decision | no H/V offer for sides 5 and 6; after 5 -> 8 bbox x -30.168 .. 29.832, volume 26830.89 |
| 04 | confirmed | larger-work | revolve profile 12.5 -> 15 gives bbox +-13.75, volume 8909.3604 (expected 10602.875) |
| 05 | confirmed | owner-decision | linked knob after the same edit: 8403.9511, smooth side, no mark |
| 06 | confirmed | larger-work | groove wall: "This hole was not made by an extrusion that cuts" although step s_019 is `mode:"cut"` |
| 09 | confirmed | owner-decision | after Z the circle goes to `w/XY` z 0 with face z 20 under the pointer |
| 10 | confirmed | fix-obvious | line: typed 30 then click gives 20.81 mm, no length relation; rectangle and circle keep the typed size |
| 12 | confirmed | owner-decision | inches: STL dialog preselects Inches, file bbox 1.575 x 0.787 x 0.787 |
| 13 | confirmed | owner-decision | `len` typed in a drawing chip: l = Line tool (rectangle dropped), n = Normal to |
| 14 | confirmed | owner-decision | reload: empty page, `resume` null, no line; project is in the store |
| 21d | confirmed | larger-work | a cancelled Round repeat leaves two commands in the history |

## Re-run findings

### projects-01  Typed line lengths keep no horizontal / vertical; a later change skews the profile
- Verdict: confirmed (`v01.js`, `v01b.js`, `v01b.png`). Relations after drawing: 6 x length, nothing else, although the pointer showed `horizontal` / `vertical` hints on five of six sides. Extrude 40: 21000. After 5 -> 8: volume 24446.9917, bbox y -26.500022 .. 25.000139, x max 29.990625, no message.
- Cause: all automatic constraints are off by default (`app/src/shared/settings.ts` `autoConstraints`; made only when a kind is on, `app/src/interaction/control/pointer.ts:775-790`).
- Intent: `dec_auto_constraint_toggles` (accepted, `in_2693`, `in_2694`: "All are off by default") and `dec_hints_place_only` (accepted). As decided.
- Correction to the first report: the Fusion 360 line of the presets table does hold horizontal, vertical, parallel, perpendicular (`app/src/interaction/presets.ts:85`). Choosing the family in Settings sets the keys only; the other settings are applied by their own button "Change these settings too" (`dec_first_setup_presets`, `in_2707`). "The preset does not switch them on" is a misread of that page, though the two-step design is easy to miss.
- Class: owner-decision.

### projects-02  No Horizontal / Vertical offer for the last two sides
- Verdict: confirmed from a fresh page (`v02.js`; the first tester had not re-run it). Sides 1 to 4 take the offer; for sides 5 and 6 only "On the edge of the body close to it" is offered. After 5 -> 8: volume 26830.89, bbox x -30.167939 .. 29.832061, y -26.498308 .. 26.501692.
- Cause: `app/src/interaction/suggest.ts:98-113` (`shiftOf`): a constraint the solver reports as redundant (implied by what is made) is given distance Infinity and is not offered.
- Intent: that rule is written there as decided (`in_1925`, `in_1926`: "when what is already made implies it (nothing to offer: it holds)").
- Note on the expectation: with six locked lengths 60, 8, 55, 45, 5, 50 a right-angled L cannot close (8 + 45 is not 50), so a tilt is the only solution left. The real gap is that six typed lengths over-dimension a rectilinear figure with no word; other CAD programs refuse the sixth dimension.
- Class: owner-decision.

### projects-04  Revolve: radius 12.5 -> 15 gives diameter 27.5
- Verdict: confirmed (`v04.js`, `v04.png`). Before: 7363.1078, bbox +-12.5. After the bottom side 12.5 -> 15: volume 8909.3604, bbox +-13.75, `errors {}`, no message. The picture shows the rectangle 1.25 mm across the Z axis.
- Cause: the revolve step keeps its axis as six numbers (`app/src/interaction/revolve.ts:95`, read back at `app/src/compiler/graph.ts:730`), not as the sketch line it was picked from. The rectangle has 2 degrees of freedom (nothing ties it to the origin), the solver grows the side to both sides, and a figure across the axis with no advance is turned as its two sides joined (`revolve.ts:160`), so the larger half decides the size.
- Intent: turning a figure the axis crosses is asked for (`in_2195`, `dec_revolve_body_face`); not tying the corner to the origin is `dec_auto_constraint_toggles`. Nothing asks for an axis that stays behind when its line moves.
- Class: larger-work (an axis that follows its line is a change of the step's data and of every place that reads `ax..dz`; a warning when a linked profile comes to straddle its axis would be the small first step, but its wording and place are a product choice).

### projects-05  Linked rim grooves stay behind as buried slots
- Verdict: confirmed (`v05b.js`, `v05.png`): opened the first tester's `knob30.cad.json` through Open > Browse files (8403.9511), Ctrl+Z (6857.6985, bbox 12.46), then made the edit again by hand: 8403.9511, bbox +-13.75, `errors {}`, no mark in History, smooth side in the picture. 8909.3604 - 227.4667 - 12 x 23.1619 = 8403.951: each cut is still the old lens.
- Cause: `app/src/operation/materialize.ts:1-3, 52`: a figure bounded by a body edge is copied into the sketch as lines and arcs of its own when the step is made, "it does not follow a later change of the body's size".
- Intent: `dec_body_edge_pieces` (accepted), `in_1365`: "option A ... first ...; C later only if following the diameter is wanted". As decided, with the follow-up named and not built.
- Class: owner-decision (the silence is the part worth a decision: a linked step whose copied figure no longer touches the edge it was cut from says nothing).

### projects-06  Feature Round repeat refuses a groove cut by an extrusion
- Verdict: confirmed from a fresh page (`v06.js`, `v06b.js`, `v06e.js`; the first tester saw it once). Cut: 7363.1078 -> 7339.9459 (23.1619 = 1.54413 x 15). Wall `b/body/s@CYLINDRE,11.5,-0.999,0,12.46,0.999,15` selected, Repeat > Round repeat: the message as reported, nothing begins. With the groove's straight edge selected the whole body is repeated in preview with no word (`v06d.png`).
- Small correction: the step does carry `mode:"cut"` once made (`s_019: depth -15, used d/e_017.k, mode cut, through 49`), so the message is false, not the step.
- Cause: `app/src/interaction/facestep.ts:30-44` (`faceStep`) finds the step of a round wall through `faceEdit` (`app/src/interaction/faceedit.ts:144-170`), which looks for a circle, or an arc with a `center`, among the step's own figure. Here the figure is the copy `materialize.ts` drew (`d/e_019.s0`, `.s1`: lines with a `bulge`, no `center`, not `derived`), so no step is found and `operations.ts:718` answers `roundNotFeature`. The wall itself names its step (`fitNames: ["x_s_019:side:d/e_019.s1"]`).
- Intent: `dec_feature_feature_repeat` (accepted) builds "a feature that is one extrude, added or cut, from a sketch": this feature is one, so the refusal contradicts it.
- Class: larger-work (the finder for a wall of a bulge arc also drives the radius edit of such walls; not a two-line change I can vouch for by reading).

### projects-09  Z, then a circle on a body face lands on the ground plane
- Verdict: confirmed (`v09.js`, demo box). Orbited view: tool plane `d/p_003`, point [5,3,20]. After blank click and Z: under the pointer `b/body/f@0,0,1,20`, tool plane `w/XY`, point [5,3,0], circle centre `5,3,0 w/XY`. The bar says nothing about the plane.
- Cause: `app/src/interaction/control/pointer.ts:696`: the plane looked at straight (`sketchPlaneOf`) is taken before what is under the click.
- Intent: `in_194` ("things between the camera and the plane you are sketching on shouldn't interfere with the sketch"), cited on that line.
- Class: owner-decision (a word in the bar naming the plane would be the small remedy).

### projects-10  Line: a typed length confirmed with a click is thrown away
- Verdict: confirmed (`v10.js`, `v10a.png`). L, click (300,600), pointer to (500,600), type 30: chip "30" with the closed padlock "Locked: the number typed is also a constraint, this size is kept". Click (520,600): line from -32.16 to -11.35 = 20.81 mm, no relation. Same page: rectangle 40 Tab 20 then click gives 40 x 20 with two locked lengths; circle 12 then click gives a locked diameter 12.
- Cause: `app/src/interaction/control/pointer.ts:763`: for a line the click's own point is made the second end (`points: [t.points[0]!, at]`), so what was typed is never read. Enter goes through `lineNext` (`modal.ts:850-852`), which puts the end at the typed length.
- Intent: contradicts `dec_dimensions_measure_then_lock` (accepted) point 5: "Enter or a click makes the figure with the typed numbers as locked dimensions".
- Class: fix-obvious. Proposed repair, `clickWithTool` in `app/src/interaction/control/pointer.ts` (not applied):

```diff
@@ line 44
-import { snapOnPlane, guidesOf, concentricGuides, mergeGuides, finish, planeForDrawing, armTool, pointOnPlane, canHelix, meshSuggestion, snapToMesh, polygonSides } from "../tools.ts";
+import { snapOnPlane, guidesOf, concentricGuides, mergeGuides, finish, lineNext, planeForDrawing, armTool, pointOnPlane, canHelix, meshSuggestion, snapToMesh, polygonSides } from "../tools.ts";
@@ line 763
-  const figure = t.kind === "line" ? (dist(at, t.points[0]!) < 1e-6 ? null : finish(sc, { ...t, points: [t.points[0]!, at], cursor: at })) : finish(sc, { ...t, cursor: at });
+  // a line whose length or angle was typed ends where the numbers put it, the way the click points, as Enter does (`dec_dimensions_measure_then_lock` 5)
+  const typedLine = t.kind === "line" && t.typed.some((x) => x !== "");
+  const end = typedLine ? lineNext({ ...t, cursor: at }, plane) ?? at : at;
+  const figure = t.kind === "line" ? (dist(end, t.points[0]!) < 1e-6 ? null : finish(sc, { ...t, points: [t.points[0]!, end], cursor: end })) : finish(sc, { ...t, cursor: at });
@@ in settle(), the line that builds `ends`
-    const ends: Hint[][] = t.kind === "arc" ? (t.ends ?? []) : [t.ends?.[0] ?? [], (hint?.hints ?? []).filter(isOn)];
+    const ends: Hint[][] = t.kind === "arc" ? (t.ends ?? []) : [t.ends?.[0] ?? [], typedLine ? [] : (hint?.hints ?? []).filter(isOn)]; // (a typed end was not put on what the click was near)
```
  The locked length then comes by itself: `commitFigure` already calls `typedLocks` (`modal.ts:302, 376`), which locks a fresh line whose length equals the typed one. With an angle typed the direction hints should be dropped too, as `typedSnaps` does (`modal.ts:427`: `t.typed[1] === ""`); one more condition on `rest`.
  Tests: `app/test/tools.test.ts:127` covers `lineNext` with a typed length (unchanged). I found no test in `app/test` that clicks with the line tool after typing a size (grep for `lineNext`, `typedLocks`, `in_2584`, typed line clicks), so no assertion should need to change; `test/helpers/fuzz.ts` drives clicks at random and is the one to watch in a testing session.

### projects-12  Inches: STL is written in inch numbers by default
- Verdict: confirmed (`v12.js`, `dl/model.stl`). Demo box 40 x 20 x 20 mm, Settings > Inches, Ctrl+S, STL: the Units choice is preselected `in`; header "CAD binary STL: model, in, Z up", vertex bbox 1.5748 x 0.7874 x 0.7874; the toast says "1.575 x 0.787 x 0.787 in".
- Cause: `app/src/main.ts:1505`: the dialog's units start from the number system.
- Intent: `dec_settings_page` (accepted), "Gaps closed (`in_677`): ... the Export dialog's units start from the number system". As decided. It does sit against `dec_export_stl` ("Units are millimetres, as modelled"), written before.
- Class: owner-decision (the slicer risk is real: a one-line note in the dialog for STL and OBJ when Inches is chosen, or mm for those two formats only, is the owner's pick).

### projects-13  A parameter name typed while drawing fires hot keys
- Verdict: confirmed (`v13d.js`). Params: len = 80. R, click, move, type l, e, n: after `l` the tool is `line` and the rectangle's chips are gone; after `n` the view has turned (`straight` false, "Exit" in the bar). `2*` is taken by the chip, a letter is not. The second part (after adding a parameter the next name fires hot keys) did not reproduce: focus is on BODY, but "wid" started no tool here.
- Intent: `dec_named_parameters` (accepted) lists "parameters for the bubbles while drawing (a figure's sizes as it is drawn)" under Not done, each needing its own approval; letters go to the box only for an open operation (its point 5). As decided; not built.
- Class: owner-decision. The Params page sentence "Type it in place of any number" is wider than what is built, and a letter after digits in a drawing chip dropping the figure with no word is the part that hurts.

### projects-14  Reload leaves an empty page with no word
- Verdict: confirmed twice (`v14.js`, `v14d.js`, `v14.png`). Box built, 5 s wait, store status `saved`, `projects.list()` holds it (rev 3, 2 steps). After reload: 0 commands, `resume` null, message null, bar empty for 12 s. Open > Recents is one more click (the list is behind the Recents row).
- Cause: `app/src/main.ts:4247-4254` (`offerKept`): a kept copy whose project is in the store is let go with no question. `projectsHint` (`main.ts:4242`) then says something only when a project is older than three days and in no backup.
- Intent: the missing restore question is as approved (`in_2730`: "the restore prompt only when the page stopped on a step or the work has no project of its own"; `dec_frozen_page_recovery`). But `dec_backup` (provisional) says "Otherwise the copy is let go and one line says where projects are (... then Open)" and `dec_save_on_every_edit` speaks of the same line; that line is not shown, and `app/README.md` still says the last session is offered back.
- Class: owner-decision (reopen the last project, or show the line: both are small, the choice is his).

### projects-21 (fourth bullet)  A cancelled Round repeat leaves commands in the history
- Verdict: confirmed in passing (`v06b.js`, `v06e.js`): history 5 commands before Repeat > Round repeat, 6 while its preview was up, 7 after Esc (`..., batch, deleteParts`), model unchanged.
- Cause: the repeat's helper parts (the centre ball's plane and points) are made with a real command when it begins and deleted with another when it is put away (`app/src/interaction/control/modal.ts:2127` for the sketch repeat's pivot), so two undoable steps remain.
- Intent: `dec_cancel_undo` (accepted) wants Undo to give a cancelled operation back; it does not ask for steps of its own in the history.
- Class: larger-work (where the helpers live is a design point).

## Not re-run (class only)

| id | class | note |
|---|---|---|
| 03 dimensions not shown in an open sketch | owner-decision | display choice; `dec_dimensions_measure_then_lock` shows numbers for the selected part |
| 07 Enter after the centre applies 4 copies | owner-decision | wording of the bar; behaviour is consistent (Enter applies) |
| 08 small regions hard to pick | larger-work | pick ranking at fit zoom |
| 11 Line draws single segments | owner-decision | written in the code as intended (`pointer.ts:762`, `in_150`) |
| 15 snapped figure not tied | owner-decision | same as 01 (`dec_hints_place_only`) |
| 16 no horizontal / vertical distance | owner-decision | missing feature |
| 17 rows read "Extrude 5 mm" for through cuts | owner-decision | `dec_feature_through_cut` gives the word in the detailed display |
| 18 new extrusions start unlinked | owner-decision | `dec_sketch_body_link` |
| 19 badge over the next pick; click unlocks | owner-decision | the padlock's click is the decided way to unlock; placement is layout |
| 20 orbit goes under the ground | owner-decision | |
| 21 other bullets | owner-decision / not-a-bug | names, one file per body, unit mix in Settings, build id in the message; the "still being worked out" fillet was seen once and not reproduced by the first tester either |
