# Second tester: verification of the `history` findings

Build 8f64cfc3, headless Chromium 1280x800, mouse and keyboard only. My scripts, logs and screenshots:
/tmp/claude-0/s/782312896254/scratchpad/t/history/verify/ (`v01.mjs`, `v02.mjs`, `v09.mjs`, `v11.mjs`, `vA.mjs`, `v15.mjs`).
Nothing in the repository was edited, no test or check was run. Proposed repairs are NOT applied and NOT run.

Re-run from a fresh page: 01, 02, 04, 06, 07, 08, 09, 11, 15 (all confirmed by snapshot numbers). Not re-run: 03, 05, 10, 12, 13, 14, 16, 17.

| id | verdict | class | severity |
|---|---|---|---|
| history-01 | confirmed | owner-decision | wrong-result |
| history-02 | confirmed | owner-decision | wrong-result |
| history-03 | not-retested | owner-decision | confusing |
| history-04 | confirmed | larger-work | confusing |
| history-05 | not-retested | owner-decision | confusing |
| history-06 | confirmed | fix-obvious (the message; accepting 0 is as decided) | confusing |
| history-07 | confirmed | owner-decision | confusing |
| history-08 | confirmed | owner-decision | confusing |
| history-09 | confirmed | fix-obvious (kernel, needs a targeted run) | wrong-result |
| history-10 | not-retested | owner-decision | confusing |
| history-11 | confirmed | fix-obvious | broken |
| history-12 | not-retested | larger-work | cosmetic |
| history-13 | not-retested | owner-decision | confusing |
| history-14 | not-retested | owner-decision | confusing |
| history-15 | confirmed | not-a-bug (dev-only start) | confusing |
| history-16 | not-retested (seen in passing) | owner-decision | cosmetic |
| history-17 | not-retested | owner-decision | cosmetic |

---

## history-01  Fillet edited to 100 leaves only the boss — confirmed, owner-decision
- Re-run (`v01.mjs`, m12): 15542.23 -> 432.08, bbox [-15,10,5]..[-5,15,15], row "Fillet 100 mm" unmarked, bar speaks of the repeat ("a copy of this cut takes nothing away from the body"). 30 -> 12296.73 (bbox x max 18.28). 12 -> 14986.11. One Ctrl+Z restores 15542.23.
- Cause: `app/src/compiler/kernel/occt/interpreter.mjs:3220-3229` falls back to `regionRound` (5380-5573) when the kernel's own fillet fails; the region is a prism cut from the body with no upper size. The refusal "would take all of the body" fires only when `measureVolume(made) <= 1e-6` (line 5572), and the boss, which the prism does not reach, keeps the volume above zero.
- Intent: `dec_edits_saturate` (accepted), section B: "There is no size at which it fails ... a convex corner is cut across the faces beside it", and "An oversize fillet is kept as made (`in_2691`, `in_2692`)": the owner, "13 what is wrong with keeping it? why limit their ability if they want to cut past the edges?". The same entry: "Not decided: a mark on the History row".
- Decision for the owner: (a) mark the History row when a round was made as a region; (b) count "the lump the edge is on is gone" as "takes all of the body"; (c) when the fillet's own note and a later step's note both exist, say the fillet's first (the step that was edited). Today the later step's note wins, which is why the first tester saw two different messages.

## history-02  "3 Tab 12 Enter" in a feature repeat makes a whole-body copy 312 mm away — confirmed, owner-decision
- Re-run (`v02.mjs`, m10): boxes Copies 2 / Apart 10; "3" -> Apart 3; Tab -> bar "Repeating the whole body", options Linked / Independent appear; "12" -> Apart 312; Enter -> "Body 2 · Linear repeat (linked)", 15949.35 -> 31898.70, bbox x to 332, message null. Command: `pattern` with `parts:["b/body/o"], nx:2, dx:312`.
- Cause: `app/src/interaction/controller.ts:573-574`: Tab steps the bar's options unless `numbers` is true, and `numbers` is true only for a variable fillet or two-distance chamfer (`s.op.kind === "edge"`). A repeat always has two or more options (`options.ts:116-124`), so Tab there never reaches a number; the option step keeps `repeat.typing`, so the next digits go on with the old text (`modal.ts:766-779`).
- Intent: `dec_ui_unification` (accepted, `in_664`): "make Tab and Shift+Tab step through the options of the open operation (each step chooses it)". The code's own comment at `controller.ts:572` adds "which Tab does [go between numbers] when it has no options or has several numbers to type". `chip.ts:120` (`in_2689`) already makes Tab go Apart -> Copies when a box has the focus. So the two rules meet here and the result is wrong, but which key wins is a product choice.
- Decision for the owner: while a number is being typed in a repeat, should Tab go to the repeat's other number (as in a variable fillet, options by Shift+Tab)? Sketch of that change, about 12 lines in three files: `controller.ts:573` add `|| (!!s.repeat && !s.op && s.repeat.op.kind === "linear" && s.repeat.typing !== undefined)`; `modal.ts:766` handle `key === "Tab"` by moving `typing` (and `chosen`) between the count and the distance of the arrow in use, starting the number anew; `pattern.ts:188` a flag for "begin anew". Smaller alternative: an option step ends the typing, so 12 is not appended to 3 (still a whole-body repeat).

## history-03  The pencil shows no present number or formula — not-retested, owner-decision
Product choice (what the pencil shows). The tie is dropped silently when a plain number is typed over it: worth a word.

## history-04  A formula at the pencil takes two undos — confirmed, larger-work
- Re-run (`vA.mjs`): commands 17 -> 19 for one edit (a `setStepParams` put in mid-list and a `linkParam` at the end). Undo 1: "Undid: a change to Extrude 15 mm", volume stays 14838.51. Undo 2: same words, 15542.23.
- Cause: `app/src/interaction/control/modal.ts:612-620` (`doTyped(number, "Enter")` makes the number as a typed one, then `run(end, linkParam)` is a second command, deliberately at the end of the history after the command that made the parameter, `in_2689`). Two history entries at two places cannot be one batch without changing how a mid-history edit is stored.
- Intent: nothing asks for two undos; `dec_named_parameters` point 1 wants the link put on at the end.

## history-05  A parameter added under an existing name overwrites it — not-retested, owner-decision
`doParamSet` (`app/src/interaction/control/history.ts:147-155`) is one command for "make" and "set". Whether the add row should refuse an existing name is a product choice; h / H being two names is ordinary.

## history-06  A parameter set to 0 collapses the model and the bar speaks of a fillet — confirmed, fix-obvious (message only)
- Re-run (`vA.mjs`): base tied to h, h = 0 accepted; 432.17, bbox of the boss only; kernel errors `s_015: "a distance of 0 makes nothing: type a number above or below 0"`, s_019, s_020, s_040; bar: "a round or chamfer could not be made on the body as it is now and is left out (an edge this step works on is not on the body any more): press Pick again in the History, or undo"; base row "Extrude ✕" with no number.
- Accepting the value is as decided: `history.ts:151-152` ("A step's own tied number is as its pencil: the change stays and the step that cannot be made says so", `dec_named_parameters` Built point 3). So not a refusal that is missing.
- Cause of the wrong words: the kernel answers late in the page, so the telling is `refresh` in `app/src/interaction/session.ts:872-879`, which says only `skippedNow ?? leftOut ?? noted`. The synchronous path says a newly failed step first (`session.ts:745-746`, `cannotBeMadeSaid`: "... cannot be made any more: a distance of 0 makes nothing; undo takes the change back"); the late path has no such line, so the left-out fillet is all that is said. Unit tests run the kernel synchronously, which is why this shows only in a page.
- Proposed repair (`app/src/interaction/session.ts`, about 6 lines, not run):
```
@@ 72
   readonly checkSteps?: string[];
+  /** the steps that were in error before the change the answer is awaited for: a step newly in error is said when it comes (`refresh`) */
+  readonly checkErrors?: string[];
@@ 765 (end of runOnce)
-  return { ...next, ...awaited, conflict: null, checkSteps: late ? steps : undefined, fallback: ...
+  return { ...next, ...awaited, conflict: null, checkSteps: late ? steps : undefined, checkErrors: late ? s.checkErrors ?? Object.keys(s.outcome.errors) : undefined, fallback: ...
@@ 876 (refresh, after skippedNow)
+  const brokeNow = !now.outcome.kernel?.stale && s.checkSteps && s.checkErrors ? Object.keys(now.outcome.errors).filter((id) => !s.checkErrors!.includes(id) && !now.outcome.passed?.includes(id)) : [];
+  const brokeSaid = brokeNow.length ? cannotBeMadeSaid(now.history.scene, brokeNow, now.outcome) : null;
@@ 879
-  ... message: unseated ?? (behind.length ? LEFT_BEHIND : null) ?? skippedNow ?? leftOut ?? noted ?? said, ...
+  ... message: unseated ?? (behind.length ? LEFT_BEHIND : null) ?? brokeSaid ?? skippedNow ?? leftOut ?? noted ?? said, ..., checkErrors: now.outcome.kernel?.stale ? s.checkErrors : undefined,
```
- Tests: `app/test/parameters.test.ts`, `app/test/skipbroken.test.ts`, `app/test/keep.test.ts` run `run(...)` with a synchronous kernel and do not reach the late path; I found no assertion on the late message for a newly failed step, so none should need to change. Uncertain: whether the stale outcome's `errors` are the old ones (that is why the patch stores them).
- Also seen by the first tester, not repaired here: the bracket inside a bracket and the word "kernel" in the 0.01 mm message (`interpreter.mjs:3155`), wording only.

## history-07  Number boxes: comma, space, second dot — confirmed, owner-decision
- Re-run (`vA.mjs`): pencil "10 20" -> "Extrude 1020 mm", 815542.23; "20.5.5" -> 20.55, 15982.23; Params "10,5" -> refused, `h: unexpected ","`.
- Intent: `dec_typed_numbers_are_read` (accepted, `in_2578`) point 1: "A key that would make no sense there (a second point, two signs in a row, `+` first) is not taken." So the dropped key is as decided; a space is taken so that "2 cm" reads. In Params the comma separates the arguments of a function (`max(a, b)`, `app/src/operation/parameters.ts:38`), so a decimal comma there is ambiguous, and it is refused in words, not misread.
- Decision for the owner: refuse Enter when a key was dropped since the box opened, and refuse a space between two digits.

## history-08  "-2" at a fillet's pencil makes a chamfer — confirmed, owner-decision
- Re-run (`vA.mjs`): row "Chamfer 2 mm", 15542.23 -> 15519.39, message null.
- Intent: `dec_chamfer_two_distances` (accepted): "a minus typed is a chamfer". A word in the bar when the kind changes would be cheap.

## history-09  A face pushed past the floor of a blind hole leaves a peg — confirmed, fix-obvious (kernel; run a targeted test before merging)
- Re-run (`v09.mjs`, ?demo=box, hole d8 x 8 = 15597.88): top face, typed 5 -> "Push / pull 15 mm", 4351.86 = 4000 + pi*16*7, bbox z to 12, message null, no mark. Typed 8 -> 6601.06 = 6400 + pi*16*4. Typed 11.9 -> 9525.03 = 9520 + pi*16*0.1. Typed 12 -> 9600.00 (right). Screenshot `verify/v09-after.png`: a solid cylinder stands on the plate.
- The right answer is a plain plate, 4000.00 (not the first tester's 3748.67: the hole was blind, so nothing of it is left). The app already says so where rounds are in play: `app/src/compiler/graph.ts:515` ("the face pushed in past the cut's bottom, `in_3059`: there is nothing of it left") and `app/test/pullpastcut.test.ts:172`.
- Cause: `app/src/compiler/kernel/occt/interpreter.mjs:2978-2982` (`faceExtend`): for a hole in the face the region to remove has the hole's cylinder taken out of it, and `sideOf` (2887-2898) makes that cylinder `2 * big` long, right through the body. Below the hole's floor the inside of that cylinder is body, so it is spared and stands as a peg. The prism check at 2985-2989 puts the same holed prism back, so both ways leave it. `graph.ts` only moves the pull in front of the cut when there are rounds to float (`floatRounds`), so a body without rounds reaches this code.
- Proposed repair (`interpreter.mjs`, `faceExtend`, one file, about 7 lines, not run):
```
@@ 2969
     const scoops = [];
+    let pastFloor = false; // (a blind hole in the face whose floor the push goes past)
@@ 2978
         let hole = null;
         for (const f of fs) { const s = sideOf(f, true); hole = hole ? hole.intersect(s) : s; }
+        // a push past the floor of a blind hole in the face (`in_3059`: nothing of the hole is left): its cylinder is air only as far as its wall goes, and body below its floor, which the push takes
+        // with the rest. Taken out of the region all the way down, what stood under the floor was left standing on the moved face as a peg
+        if (hole && dist < 0 && fs.every((f) => concaveWall(f))) {
+          const low = Math.min(...fs.flatMap((f) => edgesOf(f).flatMap((e) => [e.startPoint, e.endPoint])).map((q) => (q.x - c.x) * n[0] + (q.y - c.y) * n[1] + (q.z - c.z) * n[2]));
+          if (low > dist + 1e-6) { hole = hole.intersect(slab([c.x, c.y, c.z], n, low, big)); pastFloor = true; }
+        }
         if (hole) region = region.cut(hole);
@@ 2985
-    if (prism) {
+    if (prism && !pastFloor) {
```
  A through hole (`low <= dist`), a post on the face (not a concave wall) and every outward pull are untouched.
- Tests that reach `faceExtend`: `app/test/pullpastcut.test.ts`, `flatpull.test.ts`, `faceoutline.test.ts`, `pushkeptstep.test.ts`, `regionplace.test.ts`, `samefacebodies.test.ts`, `splitpick.test.ts`. I found no assertion that pins the peg (`pullpastcut.test.ts:183-195`, the body with no round, pulls +3 only), so none should change; a new case "no round, pushed past the floor: 4000" belongs in `pullpastcut.test.ts`.
- Risk: this is boolean geometry in a function with many special cases; the disc under the floor shares the hole's floor plane and cylinder with the body. It wants one targeted run before it is trusted.

## history-10  A number typed on a face is the new size — not-retested, owner-decision
As written in the code (`app/src/interaction/operations.ts:98` and `:660`: "typing 20 makes a 20 mm block however far the face is now"), part of the one push / pull (`dec_one_pull_push`, cited in `dec_edits_saturate`). Showing the present size in the box before a key is typed is the cheap answer; whether to is the owner's.

## history-11  "Pick again" on a sketch is refused because another row is already broken — confirmed, fix-obvious
- Re-run (`v11.mjs`, state built from m12 by deleting "Extrude 5 mm" myself): Sketch 4 ✕ and Chamfer 1 mm ✕. A: Pick again on Sketch 4, face, Enter -> nothing changes (17/17, 15110.06), bar "Chamfer 1 mm could not be made with this change: an edge this step works on is not on the body any more". B: chamfer picked again -> 15100.06. C: the same Pick again on Sketch 4 now works -> 15037.23 (the cut takes 62.83 more), both rows clean.
- Cause: `app/src/interaction/repick.ts:361` runs the re-pick with `watchAll`, and `app/src/interaction/session.ts:632` then watches every step "that worked before" by leaving out only those in `outcome.errors`. A round that was already left out is in `outcome.skipped`, not in `errors`, so it is watched, and `failed` (`session.ts:670` and `:803`, `... || next.outcome.skipped?.[id]`) takes the change back and names it.
- Intent: nothing asks for it; the comment at 631 says "those that worked before are watched", and `resized` at `session.ts:347` already leaves out `skipped` steps the same way.
- Proposed repair (`app/src/interaction/session.ts:632`, one line, not run):
```
-  let steps = opts.watchAll ? s.history.scene.steps.map((x) => x.id).filter((id) => !s.outcome.errors[id]) : [...stepsOf(c), ...resized(s, c)];
+  let steps = opts.watchAll ? s.history.scene.steps.map((x) => x.id).filter((id) => !s.outcome.errors[id] && !s.outcome.skipped?.[id]) : [...stepsOf(c), ...resized(s, c)]; // (a round that was already left out did not work before: it is not this change's, `history-11`)
```
- Tests using `watchAll`: `app/test/skipbroken.test.ts`, `keep.test.ts`, `wallrepick.test.ts`, `featurerepeat.test.ts`, `footing.test.ts`, `holefollow.test.ts`, `hollow.test.ts`, `throughkernel.test.ts`; re-pick: `repickplace.test.ts`, `repickview.test.ts`, `lostface.test.ts`. In those I read (`skipbroken.test.ts:34-52`, `keep.test.ts:52`) the watched steps were not left out before the change, so no assertion should change. The same line also frees every other `watchAll` edit (a sketch dimension, a parameter a sketch follows) from an already left-out round, which is the same defect.

## history-12  The bare first block shows for 1 to 2 s after a cut made while rolled back — not-retested, larger-work
Cosmetic; the part answer of a rolled-back insert is shown before the whole one.

## history-13  One failed step takes the later ones — not-retested, owner-decision
`dec_broken_and_rolled_back_say_so` (accepted), "Not done: ... stopping the cascade onto later steps that do not depend on the failed one (the steps are a chain by design, `dec_history_navigation`; since `in_3512` partly done, `dec_skip_broken_step`)".

## history-14  New extrusions are not linked to their sketch — not-retested, owner-decision
`dec_sketch_body_link` (accepted). The first tester's one-line hint on leaving an edited sketch is a fair idea.

## history-15  The demo box's rectangle has no constraints — confirmed, not-a-bug
- Re-run (`v15.mjs`): bottom side set to 60 -> bbox x -30..30, volume 20000 (a trapezoid, 60 and 40), "Under-defined: 7 degrees of freedom"; the file's base has no relations.
- Cause: `app/src/main.ts:4319-4324` builds the demo with `drawRectangle(...)` and an extrude, without the constraints the rectangle tool adds.
- `?demo=box` is a developer start (`app/README.md:8`: the app "starts empty; `DEMO=1` starts with the demo box"); a person never gets this sketch. A rectangle drawn with R behaves (first tester's `e1.mjs`). Worth mending only so that testers are not misled.

## history-16  A deleted step's sketch goes to the bottom of the list — not-retested (seen in my `v11.mjs`: "Sketch 3" last), owner-decision
`dec_feature_history_rows` (accepted): "a sketch's own row ... stands before the first step made from it". A sketch no step uses has no such place; where it should stand (where it was made) is a small product choice.

## history-17  Wording and layout points — not-retested, owner-decision
A list of small wording and layout choices; none is a wrong result.
