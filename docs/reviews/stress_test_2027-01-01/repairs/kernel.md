# Fixes, group `kernel` (history-09, solid-05)

Working copy: /tmp/claude-0/s/782312896254/scratchpad/fix (nothing committed). Go-ahead: `in_4151`, cited in a comment at each repair.
Files changed: `app/src/compiler/kernel/occt/interpreter.mjs`, `app/test/pullpastcut.test.ts`, `app/test/regionround.test.ts`.
Scripts and screenshots: /tmp/claude-0/s/782312896254/scratchpad/t/fixes/kernel/ (`f09.mjs`, `f05.mjs`, `f05c.mjs`; `lib.mjs`, `hh.mjs`, `sh.mjs` are the testers' drivers pointed at port 5174). The whole diff is at the end, and in `kernel/kernel.diff`.

## history-09  A face pushed past the floor of a blind hole left a peg: FIXED

- What was wrong: pushing a face down further than a blind hole in it is deep left a solid plug standing on the new face where the hole had been, with no word said.
- Found on the way: the same happened with a blind pocket of any outline (a rectangle 8 x 6 x 8 in the demo box, top typed to 5: 4336 = 4000 + 48 * 7, bbox z to 12). The repair covers both, by the same lines.
- Cause: `faceExtend` takes "what is inside the hole's walls" out of the region it removes, and that shape ran right through the body (`sideOf`: a cylinder `2 * big` long, half-spaces for flat walls). Below the hole's floor the inside of it is body, so it was spared. The check against the face's own prism then put the same holed prism back.
- Changed: `app/src/compiler/kernel/occt/interpreter.mjs`, `faceExtend`, 9 lines. For a push (`dist < 0`) and a hole whose walls all go down from the face with air inside (round wall: `concaveWall`; flat wall: it lies below the face, the test `sideOf` itself uses), the part taken out of the region stops at the lowest point of the walls when the push goes past it (`pastFloor`); the prism check is skipped in that one case (the region is then more than the face's prism on purpose). A through hole, a post on the face, a push that stops above the floor and every pull outward do not enter the new lines.
- Decisions: nothing asks for the peg. `dec_face_edit_by_step` / `in_3059` and `graph.ts:515` already say of this case "there is nothing of it left"; `pullpastcut.test.ts:172` holds that for a rounded body.
- Checked at port 5174, fresh page each, `?demo=box`, mouse and keys only (`f09.mjs`), numbers from `snapshot().kernel`:

| case | before | after | right |
|---|---|---|---|
| hole d8 x 8, top typed 5 | 4351.86, bbox z 12, 8 faces | 4000.00, bbox z 5, 6 faces | 4000 |
| same, typed 8 | 6601.06 (verifier) | 6400.00 | 6400 |
| same, typed 11.9 | 9525.03 (verifier) | 9520.00 | 9520 |
| same, typed 12 (just at the floor) | 9600.00 | 9600.00 | 9600 |
| same, typed 15 (above the floor) | 11849.20 | 11849.20, 8 faces | 11849.20 |
| same, typed 25 (pulled out) | 19346.55 (port 5173) | 19346.55 | 19346.55 |
| pocket 8 x 6 x 8, typed 5 | 4336.00, bbox z 12 | 4000.00, 6 faces | 4000 |
| pocket, typed 11.9 / 15 | - / 11856 | 9520.00 / 11856.00 | 9520 / 11856 |
| through hole d8, typed 5 | - | 3748.67, 7 faces | 3748.67 |
| post d8 x 5 on the top, top typed 15 | - | 12502.65, post kept | 12502.65 |

  Screenshots: `kernel/before-c5.png`, `kernel/before-r5.png` (the peg), `kernel/after-c5.png`, `kernel/after-r5.png` (a plain plate). No console errors.
- Tests (not run): added to `app/test/pullpastcut.test.ts`: "a body with no round, the top pushed in past the bottom of a hole in it: nothing of the hole is left ..." (the file's own block with no round, hole 5 deep, top pushed in 6, wants 60 * 40 * 14). No existing assertion pinned the peg; none changed.
- Left for the owner:
  - This is boolean geometry in a function with many special cases, and the new unit test has not been run: please include `pullpastcut`, `flatpull`, `faceoutline`, `pushkeptstep`, `regionplace`, `samefacebodies`, `splitpick` in the next testing session.
  - Seen in passing, not touched, there before the change too (it is in `before-r5.png` behind the peg): after the push two pale arched panels are drawn standing on the plate near the middle, the same for the round hole and the pocket. The kernel's body is a plain plate (6 faces), so it is something the page draws, not the solid. Not looked into.
  - The finding's other half (no mark on the History rows of the hole's sketch and cut, which now make nothing) is as it was.

## solid-05  Fillet 1000000000 was kept as a step: FIXED (the fillet part only)

- What was wrong: a fillet of a thousand kilometres was accepted as a step that shaved 0.005 mm off one face, where 100 and 100000 are refused with "would take all of the body".
- Cause: `regionRound` drew its cutting shape at the size typed; at 1e9 the shape's corners are 1e9 mm away with a 1e-4 offset on them, the boolean lost its precision and took a skin, and the "nothing left" refusal never fired.
- Changed: `app/src/compiler/kernel/occt/interpreter.mjs`, `regionRound`, inside `profile`, 4 lines: for a convex edge the size is held at the one whose arc or bevel already stands clear of the whole body (`reachAll`, twice the body's diagonal plus 10, was already there). Past that size the region inside the body is the same wedge whatever the number, so no result changes below the cap and none changes in shape above it; only the tool handed to the boolean stays of a sane size. For the demo box the cap is about 261 mm (fillet), 153 mm (chamfer).
- Decisions: `dec_edits_saturate` B: "a size that would take all of the body is refused"; an oversize fillet "is kept as made" (`in_2691`, `in_2692`) is untouched, sizes under the cap are made exactly as before.
- Checked at port 5174, fresh page each, `?demo=box`, edge at (706,235) (`f05.mjs`, `f05c.mjs`):

| typed | before | after |
|---|---|---|
| fillet 1000000000 | step made, 15996.161, bbox y max 9.995 | refused: "A fillet of that size would take all of the body", 16000, 2 steps |
| fillet 100000 | refused | refused, same words |
| fillet 300 (just past the cap) | - | refused, same words |
| fillet 100 | refused | refused, same words |
| fillet 20 | - | made, 12566.371 (= 16000 - 400 * (1 - pi/4) * 40), with the usual note |
| fillet 5 | - | made, 15785.398 (right), no note |
| chamfer 31000000000 | - | refused: "A chamfer of that size would take all of the body" |
| chamfer 35 | - | made, 500.000 (right: a 5 x 5 triangle 40 long is left), with the usual note |

  Screenshots `kernel/f05-*.png`, `kernel/f05c-*.png`.
- Tests (not run): `app/test/regionround.test.ts`, "a size that would take all of the body is refused, and says so": the cases `{ value: 1e9 }` and `{ mode: "chamfer", value: 1e9 }` added to its list. No existing assertion changed (its sizes are all under the cap).
- Left for the owner (not obvious bugs, a choice of limits): extrude, push/pull and the primitives accept 1e9 mm and 0.000001 mm (a nanometre boss, a 1000 km box, a sphere of 1e9 that stays on "Working..."). A floor and a ceiling for those sizes is a design choice; nothing was changed. The round of a rim (`rimTool`) was not tried at 1e9; it has its own cap (`dec_edits_saturate`, B for rims).

## A note on the runs
Other fixers were saving files in the same working copy, so the page at 5174 reloaded under a running script a few times (a run then shows the demo box with 2 or 3 steps and no hole). Those runs were thrown away and made again; every number above is from a run that kept its steps (5 before the push, 6 after).

## The diff

```diff
diff --git a/app/src/compiler/kernel/occt/interpreter.mjs b/app/src/compiler/kernel/occt/interpreter.mjs
index ae201c5b..3c262c64 100644
--- a/app/src/compiler/kernel/occt/interpreter.mjs
+++ b/app/src/compiler/kernel/occt/interpreter.mjs
@@ -2961,6 +2961,7 @@ const OPS = {
     }
     const groups = new Map();
     let sweepOnly = false;
+    let pastFloor = false; // (a blind hole or pocket in the face whose floor the push goes past, below)
     const scoops = [];
     for (const f of next) { const w = wireOf(f); groups.set(w, [...(groups.get(w) ?? []), f]); }
     for (const [w, fs] of groups) {
@@ -2979,11 +2980,17 @@ const OPS = {
         // a hole in the face (or a post standing on it): what is inside it is taken out of the new material
         let hole = null;
         for (const f of fs) { const s = sideOf(f, true); hole = hole ? hole.intersect(s) : s; }
+        // (`in_4151`) a push past the floor of a blind hole or pocket in the face (`in_3059`: nothing of the cut is left): what is inside its walls is air only as far down as the walls go, and body below its floor,
+        // which the push takes with the rest. Taken out of the region all the way down, what stood under the floor was left standing on the moved face as a peg (a hole 8 deep, the top pushed in 15: 4351.86 for 4000)
+        if (hole && dist < 0 && fs.every((f) => (/^CYLINDR/.test(f.geomType) ? concaveWall(f) : (f.center.x - c.x) * n[0] + (f.center.y - c.y) * n[1] + (f.center.z - c.z) * n[2] <= 1e-9))) {
+          const low = Math.min(...fs.flatMap((f) => edgesOf(f).flatMap((e) => [e.startPoint, e.endPoint])).map((q) => (q.x - c.x) * n[0] + (q.y - c.y) * n[1] + (q.z - c.z) * n[2]));
+          if (low > dist + 1e-6) { hole = hole.intersect(slab([c.x, c.y, c.z], n, low, big)); pastFloor = true; }
+        }
         if (hole) region = region.cut(hole);
       }
       if (!(measureVolume(region) > 1e-6)) break;
     }
-    if (prism) {
+    if (prism && !pastFloor) { // (past a floor the region is more than the face's own prism: what is under the floor as well)
       // (the same amount about the same middle: told with no boolean, the kernel's memory being given back only between runs)
       const [want, got] = [measureShapeVolumeProperties(prism), measureShapeVolumeProperties(region)];
       const all = want.volume;
@@ -5474,6 +5481,10 @@ function regionRound(t, set0, size, mode, stations) {
     }
     /** the profile of the region for a size: the edge point, the two points where the rounding begins, and the arc of the rolling circle (a fillet) or the straight bevel (a chamfer) */
     const profile = (sz, where) => {
+      // (`in_4151`) past the size whose arc or bevel stands clear of the whole body (its nearest point is further from the edge than the body reaches) a bigger size takes the same region, the wedge between the two
+      // faces: it is made at that size, so a tool a thousand kilometres wide is not handed to the boolean (a fillet of 1e9 took a 0.005 mm skin off the body and was kept as a step)
+      const clear = mode === "chamfer" ? reachAll / Math.cos(alpha / 2) : reachAll / (1 / Math.sin(alpha / 2) - 1);
+      if (convex && sz > clear) sz = clear;
       let reach = mode === "chamfer" ? sz : sz / Math.tan(alpha / 2); // how far along each face the rounding begins
       let radius = sz;
       if (reach > limit && !clipFill) { reach = limit; radius = mode === "chamfer" ? sz : limit * Math.tan(alpha / 2); }
diff --git a/app/test/pullpastcut.test.ts b/app/test/pullpastcut.test.ts
index 1ef8b9d4..ce1e4350 100644
--- a/app/test/pullpastcut.test.ts
+++ b/app/test/pullpastcut.test.ts
@@ -195,6 +195,17 @@ test("a body with no round, and a round with the hole made before it, are ordere
   assert.ok(Math.abs(vol(now) - want) < BUILD_NOISE, `${vol(now)} against ${want}`);
 });
 
+test("a body with no round, the top pushed in past the bottom of a hole in it: nothing of the hole is left, and nothing stands where it was (`in_4151`; before, what was under the hole's floor stood on the moved face as a peg)", () => {
+  // (a hole 5 deep, the top pushed in 6: the plain block 14 high. Not run when written, `in_1773`; in the page, a block 40 x 20 x 20 with a hole of 8 by 8 and the top pushed in 15: 4351.86 before, 4000 now)
+  const bare: Command[] = [...post.commands.slice(0, ROUNDED - 1), turn()];
+  bare.push(...holeOn(post, bare, 110, TOP, BODY, HOLE_AT, HOLE_R, -HOLE_DEEP));
+  bare.push(pullOf(post, bare, "s_120", TOP, -(HOLE_DEEP + 1)));
+  const now = openIn(post, bare);
+  assert.deepEqual(now.outcome.errors, {});
+  const want = LONG * WIDE * (HIGH - HOLE_DEEP - 1);
+  assert.ok(Math.abs(vol(now) - want) < BUILD_NOISE, `${vol(now)} against ${want}`);
+});
+
 // ---- row 10: a block 60 x 40 x 10, a fillet of 6 on the top edge at x = 30 (`x_s_016`), a hole of 10 through at (22, 0) (`x_s_020`) which the fillet meets ----
 const drilled = read("modelling-fillet-after-hole-in_2991.cad.json");
 const SIDE = "x_s_015:side:d/e_001.s1";
diff --git a/app/test/regionround.test.ts b/app/test/regionround.test.ts
index e08dbd50..b8e50940 100644
--- a/app/test/regionround.test.ts
+++ b/app/test/regionround.test.ts
@@ -54,7 +54,8 @@ for (const d of [3, 13, 20]) {
 }
 
 test("a size that would take all of the body is refused, and says so", () => {
-  for (const params of [{ value: 100 }, { mode: "chamfer", value: 50 }]) {
+  // (a size far past the body too, `in_4151`: a fillet of 1e9 was made with a tool so wide that the cut took a skin of 0.005 mm and the step was kept)
+  for (const params of [{ value: 100 }, { mode: "chamfer", value: 50 }, { value: 1e9 }, { mode: "chamfer", value: 1e9 }]) {
     const was = block(), s = set(was, params);
     // typed as the size of a step that is made, it is refused as at its creation and the step keeps its size (in_3176, question 7)
     assert.equal(s.history, was.history);
```

## Review

Reviewer's scripts, logs and screenshots: /tmp/claude-0/s/782312896254/scratchpad/t/fixes/kernel/review/ (`r09.mjs`, `r05.mjs`, `*.log`). The diff as it stands after the review: /tmp/claude-0/s/782312896254/scratchpad/t/fixes/kernel/review/kernel-after-review.diff (the diff printed above is the fixer's and is out of date for `faceExtend`). Nothing committed. `npm run typecheck` passes, `node --check` of `interpreter.mjs` passes (typecheck does not read the `.mjs`), `check_i18n` and `check_words` OK (no text a person reads was added or changed). No test was run.

### history-09: CORRECTED (kept, with a guard added and the prism check put back)

- Diagnosis: right. `sideOf` makes the inside of the hole's walls right through the body, so what is under a blind floor was spared; nothing in `docs/decisions/` asks for the peg, and `graph.ts:515` (`in_3059`) says nothing of such a cut is left.
- Fault found in the fixer's repair (a regression, seen in the page): **a pocket with a post standing in it**. Two circles d12 and d4 about the same middle on the top of the demo box, the ring between them cut 8 deep, the top typed to 5. Before the repair (port 5173): 4892.21, one body (plate, the peg r6, the post on it). With the fixer's repair: 4100.53 = 4000 + pi * 4 * 8, bbox z still to 20: the post was cut under and left **in the air, apart from the plate** (z 12 to 20 over a plate 5 high). A body in two pieces with no word said is worse than the peg.
- Second weakness of the fixer's repair (read, not seen): the check of the region against the face's own prism was switched off whenever a floor was passed. That check is what stands in when the bounds made from the neighbours are not the face's true outline (an outline or a pocket that is not convex, a pocket with round corners, where the intersection of the walls' sides is too small or empty). With it off, such a face would have been moved on a region nothing had checked.
- What I changed (`interpreter.mjs`, `faceExtend`, the fixer's lines reworked; 3 edits):
  1. the repair is applied to a hole only when nothing of the body stands inside its walls above the floor (`t.intersect(top)` has no volume); a hole with a post or a rib in it is spared whole, as before the repair. Any failure in the new lines falls back to the old way (`try`).
  2. the flag `pastFloor` is gone; what is under each passed floor is kept (`underFloor`), and the prism check runs as before on the region **less those pieces** (amount and middle, by arithmetic, no extra boolean on the region). If it does not come out as the face's own prism, the prism is used: exactly the behaviour before the repair.
  3. (my own slip, found in the page and put right: I first named the list `under`, which hides the function `under()` used at the top of `faceExtend`; every push then failed with "the kernel could not make that size". Renamed `underFloor`. Typecheck cannot see this, the file is `.mjs`.)
- So the repair now covers: a blind hole or pocket with a convex outline (round hole, rectangle) and nothing standing in it. Still the peg, as before the repair (not worse): a pocket with a post in it, a pocket whose outline is not convex or has round corners (the check falls back to the prism). These are for the owner: the right answer for a post in a pocket (it should stand on the new face) needs more than a few lines.
- Seen in the page at port 5174 after the correction, `?demo=box`, mouse and keys, fresh page per line, numbers from `snapshot().kernel`:

| case | seen | right |
|---|---|---|
| hole d8 x 8, top typed 5 (the report) | 4000.00, z to 5, 6 faces; undo 15597.88; redo 4000 (first run) | 4000 |
| same, typed 8 / 11.9 | 6400.00 / 9520.00, 6 faces | 6400 / 9520 |
| same, typed 12 (at the floor) / 15 (above it) | 9600.00 / 11849.20 (8 faces, hole 3 deep left) | 9600 / 11849.20 |
| same, typed 25 (pulled out) | 19346.55 | 19346.55 |
| two holes d8, 8 deep and 3 deep, typed 15 (past one floor only) | 11849.20, 8 faces: the shallow one gone, the deep one 3 deep | 11849.20 |
| two holes, typed 5 (past both) | 4000.00, 6 faces | 4000 |
| pocket 8 x 6 x 8, typed 5 / 11.9 / 15 (fixer's `f09.mjs r`) | 4000.00 / 9520.00 / 11856.00 | 4000 / 9520 / 11856 |
| ring pocket with a post (d12, d4, 8 deep), typed 5 | 4892.21, one body: as at port 5173 (fixer's version: 4100.53, post in the air) | 4188.50 would be right; as before the repair |
| same, typed 15 (above the floor) | 11761.24 | 11761.24 |

  No console errors in these runs. Each push took 0.3 to 0.7 s.
- Not tried: a stepped hole (counterbore) and a slanted pocket; I could not build them with the mouse in the time. By reading: for a counterbore the walls beside the face stop at the step, so a push past the step takes what is under it and leaves the inner hole as deep as is left of it.
- Test change honest: one case added to `pullpastcut.test.ts` (no round, hole 5 deep, top pushed in 6, wants 60 * 40 * 14), nothing weakened. It holds for the corrected code too (a plain hole). Not run.

### solid-05: KEPT (fillet and chamfer of a straight edge)

- Diagnosis right. The cap is sound geometry: at `clear` the nearest point of the arc (`sz / sin(a/2) - sz`) or of the bevel (`sz * cos(a/2)`) is `reachAll` (twice the body's diagonal plus 10) from the edge, further than any point of the body, so inside the body the tool is the whole wedge, as for any bigger size. Below the cap nothing changes (the line does not fire). Convex edges only; a concave edge has its own limit. A rim is another path (`rimTool`), untouched.
- One thing the fixer's note overstates: with a size that changes along the edge (`stations`), a station past the cap is now held at the cap, so the loft between it and a smaller station is not the same shape as before. It only matters for a station size above about five times the body's diagonal (a right-angled edge), where the step already takes the whole body at that place; I count it as saturating (`dec_edits_saturate`) and left it. Not tried in the page.
- No decision contradicted: `dec_edits_saturate` B (a size that takes all of the body is refused); the oversize fillet kept as made (`in_2691`, `in_2692`) is below the cap and unchanged.
- Seen in the page at port 5174, `?demo=box`, edge at (706,235), fresh page each (`r05.mjs`):

| typed | seen |
|---|---|
| fillet 1000000000 (the report) | refused, "A fillet of that size would take all of the body", 16000, 2 steps |
| fillet 262 / 260 (either side of the cap, about 260.7) | both refused, same words, 16000 |
| fillet 10 | made, 15141.593 (= 16000 - 100 * (1 - pi/4) * 40), 7 faces |
| chamfer 31000000000 / 319 | refused, "A chamfer of that size would take all of the body" |
| chamfer 35 | made, 500.000 (right), with the usual note |
| fillet 1000000000 on the rim of a hole d8 x 8 (the other path) | made with "Limit 7.99 mm: the fillet of 1000000000 mm is cut down; a sliver is left", 15116.279: the rim's own cap, not touched by this repair |
| fillet 2 on that rim | made, 15573.893, no note |

- Test change honest: two cases added to a list in `regionround.test.ts`, nothing weakened. Not run.

### For the next testing session
`pullpastcut`, `flatpull`, `faceoutline`, `pushkeptstep`, `regionplace`, `samefacebodies`, `splitpick`, `regionround` (the fixer's list stands). The new lines in `faceExtend` run only for a push past a blind floor.
