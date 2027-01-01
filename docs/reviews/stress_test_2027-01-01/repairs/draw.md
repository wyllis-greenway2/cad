# Fixes of group `draw` (2027-01-01, under `in_4148`)

Working copy: /tmp/claude-0/s/782312896254/scratchpad/fix (nothing committed). Checks run: `npm run typecheck` (clean), `python3 tools/check_i18n.py` (OK, no text a person reads was added or changed), and targeted looks in the real page at http://localhost:5174/ with mouse and keyboard (scripts and screenshots in /tmp/claude-0/s/782312896254/scratchpad/t/fixes/draw/). No test was run. The tests added below are written to be run later.

Files changed: app/src/interaction/control/pointer.ts, app/src/interaction/tools.ts, app/src/interaction/entry.ts, app/src/ui/chip.ts, app/src/operation/part.ts, app/src/interaction/operations.ts, app/test/tools.test.ts, app/test/picking.test.ts.

## projects-10: fixed
- Wrong: with the Line tool, a length typed and then confirmed with a click was thrown away; the line ended where the click was (20.81 mm for a typed 30) and no length was kept, although the chip showed the closed padlock.
- Changed: `clickWithTool` in app/src/interaction/control/pointer.ts. A line with a typed length or angle now ends where `lineNext` puts it (the same function Enter and the preview use), pointing the way of the click; `commitFigure`'s existing `typedLocks` then locks the length. The typed end is not recorded as "on" what the click was near; a typed length keeps only the direction hints (level, upright, parallel, square), a typed angle none (the rule `typedSnaps` already has). A typed 0 with a click says "nothing is made…" as Enter does. A typed line that did not end on the vertex under the click starts no next segment from that vertex.
- Decision check: `dec_dimensions_measure_then_lock` point 5 and `dec_sketch_typed_sizes_hold` rule 1 ask for exactly this; rectangle and circle already did it.
- Seen at 5174 (v2.mjs G, chain.mjs; G-typed.png, G-line30.png, chain.png): typed 30 + click: ends (-32.16,-18.92) to (-2.16,-18.92), relation `length 30 locked`, one history step. Slanted pointer, typed 30 + click: length 30.000 along the pointer's direction, locked. Tab, angle 90 + click: line straight up, length the pointer's (21.15), no relation. Plain two-click line: unchanged (20.81, no relation). Typed 30 + Enter: unchanged. Chain of plain lines from vertex to vertex: unchanged. Typed 10 + click on an existing vertex: a 10 mm locked line, tool put down with no started segment.
- Tests (not run): app/test/tools.test.ts, new test "line: a typed length confirmed with a click is the line's length and is locked; a typed 0 makes no line and says so". No existing assertion checked the old behaviour. `test/helpers/fuzz.ts` clicks at random with tools: worth watching in the next testing session.
```diff
--- a/app/src/interaction/control/pointer.ts
+++ b/app/src/interaction/control/pointer.ts
@@ -44 +44 @@ import { curveHit, planeTouchingFace } from "../curveplane.ts";
-import { snapOnPlane, guidesOf, concentricGuides, mergeGuides, finish, planeForDrawing, armTool, pointOnPlane, canHelix, meshSuggestion, snapToMesh, polygonSides } from "../tools.ts";
+import { snapOnPlane, guidesOf, concentricGuides, mergeGuides, finish, lineNext, planeForDrawing, armTool, pointOnPlane, canHelix, meshSuggestion, snapToMesh, polygonSides } from "../tools.ts";
@@ -763 +763,4 @@ function clickWithTool(base: AppState, i: Extract<Intent, { type: "click" }>, en
-  const figure = t.kind === "line" ? (dist(at, t.points[0]!) < 1e-6 ? null : finish(sc, { ...t, points: [t.points[0]!, at], cursor: at })) : finish(sc, { ...t, cursor: at });
+  // (a line whose length or angle was typed ends where the numbers put it, the way the click points, as Enter does and as the preview shows; the click's own point was taken and the number thrown away, `dec_dimensions_measure_then_lock` 5, `in_4148`)
+  const typedLine = t.kind === "line" && t.typed.some((x) => x !== "");
+  const end = typedLine ? lineNext({ ...t, cursor: at }, plane) : at;
+  const figure = t.kind === "line" ? (!end || dist(end, t.points[0]!) < 1e-6 ? null : finish(sc, { ...t, points: [t.points[0]!, end], cursor: end })) : finish(sc, { ...t, cursor: at });
@@ -768 +771 @@ function clickWithTool(base: AppState, i: Extract<Intent, { type: "click" }>, en
-    let done = t.kind === "line" && !fin ? base : commitFigure(base, fin, true, guides);
+    let done = t.kind === "line" && !fin && !typedLine ? base : commitFigure(base, fin, true, guides); // (a typed 0 says that nothing is made, as Enter does)
@@ -772 +775 @@ function clickWithTool(base: AppState, i: Extract<Intent, { type: "click" }>, en
-    const ends: Hint[][] = t.kind === "arc" ? (t.ends ?? []) : [t.ends?.[0] ?? [], (hint?.hints ?? []).filter(isOn)];
+    const ends: Hint[][] = t.kind === "arc" ? (t.ends ?? []) : [t.ends?.[0] ?? [], typedLine ? [] : (hint?.hints ?? []).filter(isOn)]; // (a typed end was not put on what the click was near)
@@ -774 +777 @@ function clickWithTool(base: AppState, i: Extract<Intent, { type: "click" }>, en
-    const rest = [...chord, ...(hint?.hints ?? []).filter((h) => t.kind === "line" ? !isOn(h) : true)];
+    const rest = [...chord, ...(hint?.hints ?? []).filter((h) => t.kind === "line" ? !isOn(h) && (!typedLine || (t.typed[1] === "" && (h.kind === "horizontal" || h.kind === "vertical" || ((h.kind === "parallel" || h.kind === "perpendicular") && !!h.ref)))) : true)]; // (a typed length keeps the way the line ran, a typed angle does not, as `typedSnaps`)
@@ -829,0 +833 @@ function clickWithTool(base: AppState, i: Extract<Intent, { type: "click" }>, en
+  if (typedLine && (!end || dist(vertex.at, end) > 1e-6)) return done; // (a typed line did not end on the vertex the click was on: no next segment starts there)
```

## sketch-02: fixed
- Wrong: Line, typed length 0, Enter made a line of no length (two points on each other) without a word; circle and rectangle refuse 0 with a sentence.
- Changed: `lineNext` in app/src/interaction/tools.ts returns null for a length of 0 (one line). Its three callers already take null: the preview draws nothing, the chip shows no live number, Enter falls to `commitFigure`'s existing sentence.
- Seen at 5174 (v2.mjs A and G): L, click, 0, Enter: no part, 0 history steps, "Nothing is made: the size must be above 0. Type one or click the second point", tool still on. The same with a click in place of Enter. Circle 0 and rectangle 0x0 as before. Typed 30 still makes 30.
- Tests (not run): the same new test in app/test/tools.test.ts covers 0 + Enter and 0 + click.
```diff
--- a/app/src/interaction/tools.ts
+++ b/app/src/interaction/tools.ts
@@ -730,0 +731 @@ export function lineNext(t: Tool, pl?: Plane): Vec3 | null {
+  if (length < 1e-9) return null; // (a typed 0 is no line: Enter then says that nothing is made, as a circle's and a rectangle's 0 do; it made a line of no length, `in_4148`)
```

## sketch-06: fixed
- Wrong: the Angle box of the Line tool showed a padlock ("Locked: the number typed is also a constraint, this size is kept") although a typed angle is not kept (`dec_sketch_typed_sizes_hold` rule 2: "The angle is not made a constraint").
- Changed: a field flag `noLock` on `EntryField` (app/src/interaction/entry.ts) and `ChipField` (app/src/ui/chip.ts); `entryOf` sets it on the line's Angle field; `createChip` draws no padlock for such a field. No text was added or changed. The behaviour (no angle constraint) is as decided and was not touched.
- Seen at 5174 (v2.mjs C, v2-C-typing.png): typing 30, Tab, 45: one padlock only, by the 30; the 45 has its degree mark and no lock. Enter: line at 45 degrees, `length 30 locked`, as before. The Length box keeps its padlock (its title is in the G run's list); rectangle and circle chips were not looked at again, the change touches only a field labelled Angle in the line's chip.
- Tests (not run): one assertion in the new line test of app/test/tools.test.ts (`fields.map(noLock)` is `[false, true]`). No existing test reads the chip's lock.
```diff
--- a/app/src/interaction/entry.ts
+++ b/app/src/interaction/entry.ts
@@ -29 +29 @@ import { SOLIDS } from "../operation/solidshapes.ts";
-export interface EntryField { /** a surface clearance's sizes beside the number (`ui/chip.ts`) */ before?: { name: string; value: string }[]; more?: { name: string; value: string }[]; plain?: true; /** a word before the number that says what it is the number of */ tag?: string; /** a count (edges, copies, teeth): a whole number, so the bubble has no sign button and a phone's number pad has no point (`in_2808`) */ wh
+export interface EntryField { /** a surface clearance's sizes beside the number (`ui/chip.ts`) */ before?: { name: string; value: string }[]; more?: { name: string; value: string }[]; plain?: true; /** a word before the number that says what it is the number of */ tag?: string; /** a count (edges, copies, teeth): a whole number, so the bubble has no sign button and a phone's number pad has no point (`in_2808`) */ wh
@@ -174 +174 @@ export function entryOf(scene: Scene, tool: Tool | null, op: Op | null, /** the
-  return { fields: labels.map((label, i) => ({ label, ...(label === "Angle" ? { unit: "°" } : {}), value: tool.typed[i as 0 | 1] !== "" ? tool.typed[i as 0 | 1] : live[i] != null ? (label === "Angle" ? degText(live[i]!) : mmText(live[i]!)) : "", active: tool.field === i, typed: tool.typed[i as 0 | 1] !== "", ...(tool.kind === "arc" && arcRadiusShort(tool) !== null ? { bad: true } : {}) })), unit: "mm", constraint: 
+  return { fields: labels.map((label, i) => ({ label, ...(label === "Angle" ? { unit: "°", noLock: true as const } : {}) /* (a line's typed angle is not made a constraint, `dec_sketch_typed_sizes_hold` 2: it has no padlock to say it is, `in_4148`) */, value: tool.typed[i as 0 | 1] !== "" ? tool.typed[i as 0 | 1] : live[i] != null ? (label === "Angle" ? degText(live[i]!) : mmText(live[i]!)) : "", active: tool.field 
--- a/app/src/ui/chip.ts
+++ b/app/src/ui/chip.ts
@@ -12 +12 @@ export interface ChipWord { name: string; value: string }
-export interface ChipField { /** said before the number, and after it: a surface clearance's sizes (`dec_clearance_tool`), a press on one opens the clearances */ before?: ChipWord[]; more?: ChipWord[]; /** there is no number to type: only the words */ plain?: true; /** a word before the number that says what it is the number of */ tag?: string; /** a count: a whole number, with no sign button and the number pad of a
+export interface ChipField { /** said before the number, and after it: a surface clearance's sizes (`dec_clearance_tool`), a press on one opens the clearances */ before?: ChipWord[]; more?: ChipWord[]; /** there is no number to type: only the words */ plain?: true; /** a word before the number that says what it is the number of */ tag?: string; /** a count: a whole number, with no sign button and the number pad of a
@@ -131 +131 @@ export function createChip(host: HTMLElement, h: ChipHandlers) {
-          if (constraint || f.pullLock) {
+          if ((constraint && !f.noLock) || f.pullLock) {
```
(the two interface lines are cut short here; each only gained the `noLock?: true` member with its comment)

## sketch-10: fixed
- Wrong: in an open sketch, a click on a sketch circle that lies on a round edge of the body picked the body's edge, so Delete answered "an edge or face cannot be deleted". More generally a drawn circle was measured to the nearest of 96 points on its rim, not to the rim, so a large circle could be up to about 10 px "away" from the pointer that was exactly on it.
- Changed: `circleOps.hit` in app/src/operation/part.ts measures to the pieces between the samples (`distToSegment2d`), the way `lineOps.hit` measures a body's round edge. The sketch's 0.75 px advantage while a sketch is open (`picking.ts`, `in_2079`) then decides, as it was meant to.
- Seen at 5174 (v3.mjs P, v3p.mjs P, big.mjs; v3-P.png, big.png): `?demo=box`, circle 10 on the top face, cut 5, Link, open Sketch 2: at the rim both candidates now score 0.227 (were 0.227 and 1.288) and 6 of 6 rim points select `d/e_004.k`; Delete now acts on the circle (it is taken away; as that circle is what the cut was made from, the bar then says "Extrude 5 mm cannot be made any more: a part of this step is gone; undo takes the change back", which is the app's normal answer and not part of this repair). A circle of 300 px radius on an empty page: score 0.128 at points half way between samples (was about 9.8), selected 5 of 5.
- Tests (not run): app/test/picking.test.ts, new test "a circle's ring is measured to the ring, not to the nearest of its sample points". Existing picking tests assert which part is first, not a score; scores only get smaller.
```diff
--- a/app/src/operation/part.ts
+++ b/app/src/operation/part.ts
@@ -413 +413 @@ const circleOps: KindOps<Circle> = {
-    // sample the ring and take the nearest sample (exact enough for a pointer tolerance of a few pixels)
+    // sample the ring and take the nearest of the pieces between the samples, as a body's round edge is measured (to the nearest sample it was up to half a piece off, so the edge under a drawn circle always won the click, `in_4148`)
@@ -416,6 +416,2 @@ const circleOps: KindOps<Circle> = {
-    for (let i = 0; i < N; i++) {
-      const t = (i / N) * Math.PI * 2;
-      const p = add(c.center, add(scale(pl.u, Math.cos(t) * c.radius), scale(pl.v, Math.sin(t) * c.radius)));
-      const [x, y] = px(pv, p);
-      best = Math.min(best, Math.hypot(pv.x - x, pv.y - y));
-    }
+    const q = Array.from({ length: N + 1 }, (_, i) => { const t = (i / N) * Math.PI * 2; return px(pv, add(c.center, add(scale(pl.u, Math.cos(t) * c.radius), scale(pl.v, Math.sin(t) * c.radius)))); });
+    for (let i = 0; i < N; i++) best = Math.min(best, distToSegment2d([pv.x, pv.y], q[i]!, q[i + 1]!));
```

## sketch-19: fixed
- Wrong: a body extruded from a figure made of pieces of crossing drawn lines (one lobe of a bow-tie, the overlap of two rectangles) started Linked to its sketch, while every other drawn figure starts independent (`dec_sketch_body_link`, accepted: "new extrusions start not linked").
- Changed: the pattern in `link0` (app/src/interaction/operations.ts). It keeps a step linked when a side is made by a record (gear, cam, text: names `d/…` that are not `d/e_…`); the pieces of drawn lines are named `d/seg@e_…` / `d/arc@e_…` and matched by accident. They are now excluded. Pieces cut from a record's curve (`d/seg@g_…`) still count as the record's.
- Seen at 5174 (v3.mjs a, b, c, d; v3-b.png, v3-d.png): bow-tie lobe: params `linked: 0` + `frozen` (a 3-point polygon), volume 894.916 (same as before), bar "Sketch and body fully independent…" with "Link to sketch". Overlap of two rectangles: `linked: 0` + `frozen`, volume 671.187. Circle and rectangle: unchanged.
- Tests (not run): app/test/tools.test.ts, new test "extrude: a figure made of the pieces of drawn lines that cross starts unlinked…". No existing test asserted a linked piece figure (grep of `linked`, `seg@` in app/test).
- For the owner to know: files saved before this keep what they say (their steps have no `linked: 0`, so they stay linked); only new extrusions change.
```diff
--- a/app/src/interaction/operations.ts
+++ b/app/src/interaction/operations.ts
@@ -1095 +1095 @@ export const LINKED_SIDE = "This side follows the sketch, but no single sketch l
-const link0 = (figs: { outer: Ref[] }[]): { linked?: 0 } => (figs.some((f) => f.outer.some((r) => /^d\/(?!e_)/.test(r))) ? {} : { linked: 0 });
+const link0 = (figs: { outer: Ref[] }[]): { linked?: 0 } => (figs.some((f) => f.outer.some((r) => /^d\/(?!e_|(?:seg|arc)@e_)/.test(r))) ? {} : { linked: 0 }); // (the pieces of drawn lines that cross, `d/seg@e_…`, `d/arc@e_…`, are the drawing's, no record's: such a figure starts unlinked as any other; it started linked, `in_4148`)
```

## sketch-20: left for the owner
- What: selecting a line and the arc it is tangent to offers a measured "Angle" (to the arc's chord), a number that means little there.
- Why not fixed: it is a choice of what is offered, not a plain defect. The `angle` row of app/src/interaction/rows.ts (about line 190) treats an arc as its chord exactly as the Parallel, Perpendicular and Distance rows beside it do; hiding only Angle for arcs (a `hidden` on the row) would take away a constraint that can be made today (and the row of any such constraint in a saved file), and whether an arc's chord should count as a line for these rows at all is the owner's to say. Severity was cosmetic and the second tester did not prove a repair.

## Tests added (none run)
```diff
--- a/app/test/picking.test.ts
+++ b/app/test/picking.test.ts
@@ -127,0 +128,9 @@ test("a circle: its ring is a line-class candidate, its inside is a disk", () =>
+test("a circle's ring is measured to the ring, not to the nearest of its sample points: a large one is picked anywhere on it (`in_4148`)", () => {
+  const c = drawCircle(newHistory().scene, XY, [0, 0, 0], 300);
+  const scene = withDerived(must(exec(newHistory(), c.command)).scene);
+  const t = Math.PI / 96; // (half way between two of the 96 samples, which are 19.6 apart here)
+  const at = top(300 * Math.cos(t), 300 * Math.sin(t));
+  assert.equal(hoverAt(scene, at), c.circle);
+  assert.ok(candidatesAt(scene, at).find((k) => k.ref === c.circle)!.score < 0.5);
+});
+
--- a/app/test/tools.test.ts
+++ b/app/test/tools.test.ts
@@ -136,0 +137,23 @@ test("line: two clicks make one segment and the tool is put away; an open line i
+test("line: a typed length confirmed with a click is the line's length and is locked; a typed 0 makes no line and says so (`in_4148`)", () => {
+  let st = top();
+  st = reduce(st, { type: "begin", name: "line" }, env);
+  st = click(st, [5, 5, 0]);
+  st = move(st, [25, 5, 0]);
+  st = typeText(st, "30");
+  assert.deepEqual(entryOf(scene(st.session), st.tool, null)!.fields.map((f) => !!f.noLock), [false, true], "the angle is not kept as a constraint: it has no padlock (`dec_sketch_typed_sizes_hold` 2)");
+  st = click(st, [27, 5, 0]);
+  st = stays(st);
+  near(Math.max(...corners(st).map((c) => c[0])), 35); // (30 from the start, not where the click was)
+  assert.ok(scene(st.session).relations.some((r) => r.kind === "length" && r.value === 30 && r.locked), "the typed length is a locked dimension");
+  for (const how of ["Enter", "click"]) {
+    let z = top();
+    z = reduce(z, { type: "begin", name: "line" }, env);
+    z = click(z, [5, 5, 0]);
+    z = move(z, [25, 5, 0]);
+    z = typeText(z, "0");
+    z = how === "Enter" ? key(z, "Enter") : click(z, [25, 5, 0]);
+    assert.equal(Object.values(scene(z.session).parts).filter((p) => p.kind === "line" && p.origin === "drawn").length, 0, `${how}: no line of no length`);
+    assert.match(z.session.message ?? "", /nothing is made/);
+  }
+});
+
@@ -220,0 +244,15 @@ test("extrude: pick a closed figure, type a distance, Enter: one step, the body
+test("extrude: a figure made of the pieces of drawn lines that cross starts unlinked, as any drawn figure does (`dec_sketch_body_link`, `in_4148`)", () => {
+  let st = top();
+  st = reduce(st, { type: "begin", name: "rect" }, env);
+  for (const at of [[3, 3, 0], [23, 13, 0], [13, 8, 0], [33, 18, 0]] as Vec3[]) st = click(st, at); // (two rectangles that overlap, the tool staying on between them)
+  st = stays(st);
+  st = click(st, [18, 10.5, 0]); // (inside both rectangles: the region of their four pieces)
+  st = reduce(st, { type: "begin", name: "extrude" }, env);
+  st = key(typeText(st, "10"), "Enter");
+  const step = scene(st.session).steps.find((x) => x.type === "extrude")!;
+  assert.ok(step.parts.some((r) => r.startsWith("d/seg@e_")), "the figure is made of pieces");
+  assert.equal(Number(step.params.linked), 0, "not linked");
+  assert.ok(step.params.frozen, "with its own copy of the figure");
+  near(volume(st), 10 * 5 * 10, 0.1);
+});
+
```

## Review (2027-01-01, second pair of eyes; nothing committed)

Read: `git diff` of the eight files, the callers (`lineNext`: `entry.ts` chip, `tools.ts` preview, `modal.ts` Enter, now `pointer.ts` click; `link0`: the two extrude commands of `operations.ts`; `circleOps.hit`: every pick of a drawn circle; the chip's `data-lock`: `chip.ts` and the push-pull guide, both null-safe) and `dec_dimensions_measure_then_lock`, `dec_sketch_typed_sizes_hold`, `dec_sketch_body_link`. Checks run: `npm run typecheck` clean, `python3 tools/check_i18n.py` OK, `python3 tools/check_words.py` OK (no text a person reads was added or changed). No test was run. Test changes: 47 lines added, 0 removed or changed, no assertion weakened. Page checks at http://localhost:5174/ with my own scripts in /tmp/claude-0/s/782312896254/scratchpad/t/fixes/draw/review/ (r1.mjs, r2.mjs, r3.mjs, r4.mjs; mouse and keyboard only), no page or console error in any run.

- **projects-10: kept.** Diagnosis right (the click took its own point; `typedLocks` then found no line of the typed length). Seen (r1 a, r3): typed 30 + click on a slant: 30.000 along the pointer's direction, `length 30 locked`, one history step, one Undo takes line and lock, Redo brings both. Typed 30 and 45 + click elsewhere: 30 at 45 degrees. Angle 45 alone + click: 45 degrees, the pointer's length, no relation. Typed -20 + click: 20 locked. Plain chain from vertex to vertex: goes on as before. Typed 10 + click on a vertex 21 mm away: a 10 mm locked line, no next segment. Typed 15 + click on another line: ends 15 from the start, not on that line. On the level guide the "Horizontal: click to apply" offer is the same for a plain click, typed + click and typed + Enter; with a typed angle none. Rectangle 20x10 + click and circle 12 + click: as before, locked. On the demo box's top face: typed 7 + click gives 7 locked.
- **sketch-02: kept.** One line in `lineNext`; all three other callers take null. Seen (r1 b): 0 + Enter and 0 + click: no part, no history step, the "Nothing is made: the size must be above 0…" sentence, the tool still on; then 15 + Enter in the same tool makes 15 locked; 0 with angle 45: nothing made, same sentence; 0.5: made and locked; 0 typed, pointer moved about, Esc: nothing left, no error; plain two-click line: unchanged.
- **sketch-06: corrected (one small addition).** The flag does what is said and the decided behaviour is untouched. My change, app/src/ui/chip.ts (the chip's rebuild signature, about line 79): `fields.map((f) => !!f.pullLock), swap]` became `fields.map((f) => !!f.pullLock), fields.map((f) => !!f.noLock), swap]`, so a chip is built again when only `noLock` differs (it was safe only because the field's label differs too). Seen (r1 c, r4): line: one padlock, by Length, open before typing and closed after, none by Angle; rectangle: two; circle: one; an extrude's number keeps its pressable lock; rectangle, line, rectangle, line in one page: 2, 1, 2, 1 padlocks.
- **sketch-10: kept.** Diagnosis right; scores can only get smaller (by at most the old half-spacing). Seen (r2 P, r2 k): the original case: in the open Sketch 2 on the demo box, 4 of 4 rim points select `d/e_004.k` (scores equal to the body edge's: 0.227, 0.031, 0.004, 0.308); with the sketch closed the same place still picks the body's edge. Empty page, a circle of 100 px crossed by a line: 8 of 8 rim points select the circle (scores 0.06 to 0.64), inside selects the face, 3 px outside still the circle (2.989), 15 px outside nothing, on the line (away from and inside the circle) the line, a drag of the rim still resizes the circle (9.46 to 13.51).
- **sketch-19: kept.** The pattern now leaves out only `d/seg@e_…` and `d/arc@e_…`; a record's own parts (`d/<id>.…`) and the pieces cut from them (`d/seg@g_…`), and `d/rim@…`, match as before. Seen (r2 b, l, h): bow-tie lobe: `linked: 0` + `frozen`, volume 894.916, one Undo takes the step, Redo gives 894.916 again. Lens of two circles (pieces that are arcs, not tried by the fixer): `linked: 0` + `frozen`, volume 1950.3084 against 1950.3084 by the formula; "Link to sketch" then "Unlink from sketch" both work on it, volume 1950.3084 each time. Rectangle with a circle in it: unchanged (`linked: 0`, `holes`). Not seen in a page: a gear's figure staying linked (read in the code only).
- **sketch-20: left for the owner, agreed.** A choice of what is offered, not a defect.

Not tried: a finger (touch) drawing a typed line, and text that is not a number left in the Length box at the click (then the line ends at the click as before and only the "end is on" offer for that end is dropped).

Final files changed: app/src/interaction/control/pointer.ts, app/src/interaction/tools.ts, app/src/interaction/entry.ts, app/src/ui/chip.ts, app/src/operation/part.ts, app/src/interaction/operations.ts, app/test/tools.test.ts, app/test/picking.test.ts.
