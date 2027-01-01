# Fixes of group `session` (2027-01-01, on the owner's go-ahead `in_4148`)

Working copy: /tmp/claude-0/s/782312896254/scratchpad/fix (nothing committed). All four repairs are in one file, `app/src/interaction/session.ts`
(12 lines added, 6 changed). No text a person reads was added or changed (the sentences now shown already existed and are registered in the locales).
Checks run: `npm run typecheck` (clean), `python3 tools/check_i18n.py` (OK: 7557 texts in 21 languages), and the original steps in the real page at
http://localhost:5174/ (mouse and keyboard only). No test was run. Scripts, logs and pictures: /tmp/claude-0/s/782312896254/scratchpad/t/fixes/session/
(the second testers' scripts copied and pointed at port 5174; `patch.py` is how the edit was applied; `session.diff` is the diff below as a file).

## sketch-01 (with sketch-07): fixed
- What was wrong: when a drag in a sketch was refused and the person pressed "Delete constraints to proceed", the app also deleted the hidden tie that
  keeps an arc's two ends at the same distance from its centre, so the arc stopped being an arc (a sharp corner); and the refusal sentence named that
  hidden tie by its code word "arcEnds".
- What was changed: `run`/`runOnce` in `session.ts`, where the refusal's list of blocking constraints (`victims`) is built from the solver's conflict:
  relations of kind `arcEnds` are left out of it, as the three other places that name blocking constraints already do (`session.ts:337`, `:398`, `:681`).
  `dec_hide_structural_constraints` treats these relations as not the person's; no decision asks for them to be deletable by this button.
- Checked (`sketch/verify/v1.mjs`, fresh page): slot, fully defined, corner `e_002.p0` dragged by (+120,-90). Refusal now reads "that cannot be done
  without breaking other constraints: the Horizontal constraint, the Radius constraint, the Fix in place constraint (3 flash) hold what it would move";
  `conflict.victims = [r_009, r_011, r_013]` (before: also `r_003 arcEnds`). After the button: `r_003` and `r_004` (arcEnds) are still there, the right arc's
  ends are 11.134 and 11.134 from its centre (before the repair 11.449 and 17.247), left arc 8.000/8.000, message null; picture `sketch/verify/v1-deleted.png`
  shows a smooth slot. One Ctrl+Z puts all back (8.000/8.000, 11 relations). A sketch without arcs has no such relation, so its refusals are built exactly as before.
- Tests: none added. A unit test needs a conflict with an arc in it built by hand (fix, radius, tangents), and I could not write that with confidence
  without running it. No existing assertion reads `victims` with an arc in the conflict (`typedconflict`, `refusal`, `dragheld`, `gizmo` tests).
- Left for the owner: (1) `fewest` still deletes three constraints where deleting Fix alone would do (second tester's note, larger work). (2) Seen in the check:
  after the button the dragged corner ends at (12.59, 7.79), not at the (22.8, 11.73) it was dragged to; the length 40 and the other radius are kept and the
  move is made once, not followed as a drag is. Not made worse by the repair, but worth a look.

## first-07: fixed
- What was wrong: after the sketch of a linked body was deleted whole, the message told the person to "open the sketch and draw it again there, Unlink the
  body, or undo", though there was no sketch and no body left; only undo was real.
- What was changed: `lostALine` in `session.ts`: the "has lost a line of its sketch" sentence is said only when some, not all, of the extrusion's figure is
  gone. With all of it gone the existing plain sentence is said.
- Checked (`first/verify/v7.mjs`, fresh page): circle, E, 10, Enter (1009.99), Link to sketch, History > Sketches, delete twice. Message now:
  "Extrude 10 mm cannot be made any more: a part of this step is gone; undo takes the change back"; lists "No sketches" / "No bodies"; Ctrl+Z brings back 1009.99.
  One line of four deleted still gives "has lost a line of its sketch" by the same rule (`app/test/relinkline.test.ts:49` asserts it; not run).
- Tests: added to `app/test/relinkline.test.ts`: "a linked extrusion whose whole figure was deleted says the plain sentence with undo ..." (not run).
- Left for the owner: a figure that is the only thing a step is made of (a lone circle) deleted inside a sketch that still holds other things now also gets the
  plain sentence; it is true, but no longer mentions drawing the circle again (which still works, `relinkline.ts`). Telling "the sketch is gone" from "the
  sketch is still there" exactly needs the sketch's identity after its parts are deleted: a small design point.

## history-11: fixed
- What was wrong: "Pick again" on a broken sketch was refused, and the change taken back, because a different row (a chamfer) was already broken before.
- What was changed: `runOnce` in `session.ts`, the `watchAll` list: a step that was already left out (`outcome.skipped`) before the change is no longer
  watched, as a step already in error is not ("those that worked before are watched", the line's own comment; `resized` at `:347` already does the same).
  Every caller of `watchAll` gets the same rule (a sketch dimension, a step's pencil, a parameter a sketch follows): a round that was already left out
  no longer takes those changes back either. A step that worked before and stops working is still refused as before.
- Checked (`history/verify/v11.mjs`, fresh page, m12 with "Extrude 5 mm" deleted: Sketch 4 and Chamfer 1 mm broken). A: Pick again on Sketch 4, face, Enter:
  now made (steps 17 -> 18, volume 15110.06 -> 15047.23, Sketch 4's row clean; the bar reminds that the chamfer is left out; before the repair: nothing
  changed and "Chamfer 1 mm could not be made with this change"). B: chamfer picked again: 15037.23, no errors, both rows clean (the second tester's end
  number). The script's step C then stops with "no button Choose its face again", which is right: Sketch 4 is no longer broken.
- Tests: none added: it needs a model with a round really left out by the kernel, which I could not build with confidence without running. The second
  tester read the `watchAll` tests (`skipbroken`, `keep`, ...): none has a step left out before the watched change, so no assertion should change.

## history-06: fixed (the message; that 0 is accepted is as decided, `dec_named_parameters` Built point 3)
- What was wrong: a parameter set to 0 under a step's depth left the model without its base, and the bar spoke only of a fillet that was left out, not of
  the step that could no longer be made.
- What was changed: `session.ts`: a new field `checkErrors` (the steps in error before the change whose answer is awaited), set in `runOnce` beside
  `checkSteps` and cleared with it in `refresh`; when the kernel's late answer comes, `refresh` says the steps newly in error with the existing sentence
  `cannotBeMadeSaid`, ahead of "left out" notes: the same thing the path with an immediate answer already says (`session.ts:745-746`, `in_1365`).
  Differs from the proposed patch in two small ways: steps that are "skipped, built without" are not filtered out (so the words are the same as on the
  immediate path), and an old `checkErrors` is reused only while an answer is still awaited.
- Checked (`history/verify/vA.mjs` and `nb.mjs`, fresh pages, m12): base tied to h, h = 0: bar now "Extrude, Extrude 8 mm, Fillet 1 mm, Linear repeat of a
  feature cannot be made any more: a distance of 0 makes nothing: type a number above or below 0; undo takes the change back" (picture `history/verify/nb-h0.png`);
  volume 432.17 and the errors as before (accepted, as decided). Neighbours: h = 25 -> 19542.23, message null; h = 22 -> 17142.23, null; Ctrl+Z after h = 0 ->
  19542.23, "Undid: a change to Extrude"; two pencil edits afterwards behaved as before.
- Tests: added `app/test/brokenlag.test.ts` (one case, a kernel that answers later, as `holelag.test.ts`; not run).
  In the testing session, watch the other late-answer tests (`chamferlag`, `holelag`, `matesoddslag`, `openlag`, `pullface`, `untaggedmode`, `suppress`,
  `session`): where a change leaves an unwatched step newly in error and the answer is late, this sentence is now said where nothing or a "left out" note
  was said. I read `suppress.test.ts` (its sentence is kept: `suppressTold` already counts this one as the change's own) and found no assertion that should change.
- Left for the owner: the base's row reads "Extrude" with no number, and the sentence names four steps; the bracket inside a bracket and the word "kernel"
  in the 0.01 mm message (first tester) are wording and were not touched.

## Files changed
- `app/src/interaction/session.ts`
- `app/test/relinkline.test.ts` (one test added)
- `app/test/brokenlag.test.ts` (new)

## Diff (`session.ts` and `relinkline.test.ts`; `brokenlag.test.ts` is new, read it in place)
```diff
diff --git a/app/src/interaction/session.ts b/app/src/interaction/session.ts
index eb2cd5c7..6ff9e3ee 100644
--- a/app/src/interaction/session.ts
+++ b/app/src/interaction/session.ts
@@ -70,6 +70,8 @@ export interface Session {
   /** the same for the radius of a round wall pulled (`wallPullTold`) */
   readonly checkPull?: { before: Scene; body: string | undefined; part: boolean };
   readonly checkSteps?: string[];
+  /** the steps that were in error before the change whose answer is awaited: one newly in error is said when the answer comes (`refresh`, `in_4148`) */
+  readonly checkErrors?: string[];
   /** a sketch put on a face picked anew while the answer was awaited: taken back if the answer says the face did not take it (`interaction/repick.ts`) */
   readonly checkPlace?: { sketch: string; made: Command };
   /** extrusions made while the kernel's answer was still to come: whether they add a piece, join or cut is decided when it comes, from the volume and the number of bodies before (`in_412`: decided from the older answer they all read as joined, and a hole was kept as an addition) */
@@ -480,7 +482,7 @@ const matesOffSaid = (off: ReturnType<typeof mateStatus>): string => {
 /** What is said of the steps made before that a change leaves unable to be made (`in_1365`). */
 const cannotBeMadeSaid = (scene: Scene, broke: readonly string[], outcome: Session["outcome"]): string => broke.length && broke.every((id) => outcome.passed?.includes(id)) ? skippedNamed(scene, broke, outcome.errors[broke[0]!]!, true) : lostALine(scene, broke) ? `${stepRowName(scene, broke[0]!)} has lost a line of its sketch: open the sketch and draw it again there, Unlink the body, or undo` : `${broke.map((id) => stepRowName(scene, id)).join(", ")} cannot be made any more: ${plainError(outcome.errors[broke[0]!], scene)}; undo takes the change back`;
 /** Whether the first of these is a linked extrusion with a line of its sketch gone (`relinkline.ts`). */
-const lostALine = (scene: Scene, broke: readonly string[]): boolean => { const st = scene.steps.find((x) => x.id === broke[0]); if (st?.type !== "extrude" || !isLinked(st)) return false; const lost = lostRefs(scene); return figureRefs(st).some((r) => lost.has(r)); };
+const lostALine = (scene: Scene, broke: readonly string[]): boolean => { const st = scene.steps.find((x) => x.id === broke[0]); if (st?.type !== "extrude" || !isLinked(st)) return false; const lost = lostRefs(scene), refs = figureRefs(st); return refs.some((r) => lost.has(r)) && !refs.every((r) => lost.has(r)); }; // (all of its figure gone: there may be no sketch left to draw in, so the plain sentence with undo is said, `in_4148`)
 /** A step that was there before the command and is now only left out, the rest built (`dec_skip_broken_step`): such a change is not refused or taken back, it is made and the step is said. A step the command makes (`own`) is not: it is refused as any that cannot be made. */
 const onlySkipped = (o: Session["outcome"], id: string, own: readonly string[]): boolean => !!o.passed?.includes(id) && !own.includes(id);
 
@@ -629,7 +631,7 @@ function runOnce(s: Session, c: Command, opts: { watchAll?: boolean; fallback?:
   c = freezeNew(s.history.scene, c); // (a new extrusion starts unlinked: the figures it is made of are kept in the same step of the history, `dec_sketch_body_link`)
   if (!opts.tool) c = relinkRedrawn(s, c).command; // (a lost line of a linked step drawn again is that line, `relinkline.ts`)
   // `watchAll`: the command changes a step already in the history, so any step after it may stop working: those that worked before are watched too
-  let steps = opts.watchAll ? s.history.scene.steps.map((x) => x.id).filter((id) => !s.outcome.errors[id]) : [...stepsOf(c), ...resized(s, c)];
+  let steps = opts.watchAll ? s.history.scene.steps.map((x) => x.id).filter((id) => !s.outcome.errors[id] && !s.outcome.skipped?.[id]) : [...stepsOf(c), ...resized(s, c)]; // (a round that was already left out did not work before: it does not stop the change, `in_4148`)
   // a command that is only a refusal (an action that could not make its command): said, shown, and never kept as a step (`in_1109`)
   const refuse = (function find(x: Command): Extract<Command, { type: "refuse" }> | null { return x.type === "refuse" ? x : x.type === "batch" ? x.commands.map(find).find((y) => !!y) ?? null : null; })(c);
   if (refuse) return { ...s, message: refuse.why, already: undefined, conflict: refuse.soften?.length ? { culprits: [], victims: [], soften: refuse.soften, parts: refuse.into ?? [], ...(refuse.retry ? { retry: refuse.retry } : {}) } : refuse.victims?.length ? { culprits: [], victims: refuse.victims, ...(refuse.retry ? { retry: refuse.retry } : {}) } : null };
@@ -699,8 +701,9 @@ function runOnce(s: Session, c: Command, opts: { watchAll?: boolean; fallback?:
   const fresh = after.planes.filter((p) => !before.planes.includes(p));
   if (fresh.length) {
     const culprits = relationsOf(c);
-    const fresher = after.ids.filter((id) => !culprits.includes(id) && !before.ids.includes(id));
-    const all = fresher.length ? fresher : after.ids.filter((id) => !culprits.includes(id)); // (a sketch that was already in conflict moves to a new plane with the body: its conflicting constraints are named all the same, `in_1045`)
+    const ends = new Set(s.history.scene.relations.filter((r) => r.kind === "arcEnds").map((r) => r.id)); // (an arc's own tie to its ends is not the person's to delete or to read of, `in_4148`)
+    const fresher = after.ids.filter((id) => !culprits.includes(id) && !before.ids.includes(id) && !ends.has(id));
+    const all = fresher.length ? fresher : after.ids.filter((id) => !culprits.includes(id) && !ends.has(id)); // (a sketch that was already in conflict moves to a new plane with the body: its conflicting constraints are named all the same, `in_1045`)
     const victims = opts.trial ? all : fewest(s, c, all, opts); // (only what must go to make it, not all that are in the conflict, `constraints-02`, `in_2590`)
     return { ...s, message: !victims.length ? "that cannot be done without breaking other constraints" : victims.length === 1 ? `that cannot be done without breaking other constraints: ${wordsOf(s.history.scene, victims)} holds what it would move` : `that cannot be done without breaking other constraints: ${wordsOf(s.history.scene, victims)} hold what it would move`, conflict: { culprits, victims, ...(victims.length ? { retry: c } : {}), ...(readOnly ? { readOnly } : {}) } };
   }
@@ -762,7 +765,7 @@ function runOnce(s: Session, c: Command, opts: { watchAll?: boolean; fallback?:
   if (said && !late) return { ...next, conflict: null, checkSeats: undefined, message: said };
   // (a second change made while the first is still awaited: the part answer already knows what the first left out, so what the whole answer is compared with stays as it was before both, and it is still said)
   const awaited = late && s.checkSteps ? { outcome: { ...next.outcome, passed: s.outcome.passed, skipped: s.outcome.skipped, notes: s.outcome.notes, doubts: s.outcome.doubts, marks: s.outcome.marks } } : {};
-  return { ...next, ...awaited, conflict: null, checkSteps: late ? steps : undefined, fallback: late ? opts.fallback : undefined, checkSeats: next.outcome.kernel?.stale && seats.length ? seats : undefined, checkFaces: next.outcome.kernel?.stale && overBefore.length ? overBefore : undefined };
+  return { ...next, ...awaited, conflict: null, checkSteps: late ? steps : undefined, checkErrors: late ? (s.checkSteps && s.checkErrors ? s.checkErrors : Object.keys(s.outcome.errors)) : undefined, fallback: late ? opts.fallback : undefined, checkSeats: next.outcome.kernel?.stale && seats.length ? seats : undefined, checkFaces: next.outcome.kernel?.stale && overBefore.length ? overBefore : undefined };
 }
 /**
  * A step's numbers with what it came to (a cut, a piece joined on, a piece of its own). An extrusion that has just been found to be a cut asks whether it comes out of the far side of what it cuts
@@ -874,9 +877,12 @@ function refreshed(s: Session): Session {
   // (a step the change newly left out, seen only now that the answer is here)
   const passedNow = !now.outcome.kernel?.stale && s.checkSteps ? (now.outcome.passed ?? []).filter((id) => !s.outcome.passed?.includes(id)) : [];
   const skippedNow = passedNow.length ? cannotBeMadeSaid(now.history.scene, passedNow, now.outcome) : null;
+  // (a step the change newly left unable to be made, known only now: said first, as when the answer is there at once; before, only a round left out after it was said, `in_4148`)
+  const brokeNow = !now.outcome.kernel?.stale && s.checkSteps && s.checkErrors ? Object.keys(now.outcome.errors).filter((id) => !s.checkErrors!.includes(id)) : [];
+  const brokeSaid = brokeNow.length ? cannotBeMadeSaid(now.history.scene, brokeNow, now.outcome) : null;
   const unseated = fresh && s.checkSeats ? unseatedSaid(s.checkSeats, now.history.scene) : null;
   const behind = fresh && s.checkFaces ? sketchesLeftBehind(s.checkFaces, now.history.scene) : [];
-  return { ...now, checkPlace: fresh ? undefined : s.checkPlace, message: unseated ?? (behind.length ? LEFT_BEHIND : null) ?? skippedNow ?? leftOut ?? noted ?? said, ...(behind.length ? { conflict: { culprits: [], victims: behind } } : {}), checkFaces: fresh ? undefined : s.checkFaces, checkSeats: fresh ? undefined : s.checkSeats, checkSteps: now.outcome.kernel?.stale ? s.checkSteps : undefined, fallback: now.outcome.kernel?.stale ? s.fallback : undefined, modeFrom: now.outcome.kernel?.stale ? s.modeFrom : undefined };
+  return { ...now, checkPlace: fresh ? undefined : s.checkPlace, message: unseated ?? (behind.length ? LEFT_BEHIND : null) ?? brokeSaid ?? skippedNow ?? leftOut ?? noted ?? said, ...(behind.length ? { conflict: { culprits: [], victims: behind } } : {}), checkFaces: fresh ? undefined : s.checkFaces, checkSeats: fresh ? undefined : s.checkSeats, checkSteps: now.outcome.kernel?.stale ? s.checkSteps : undefined, checkErrors: now.outcome.kernel?.stale ? s.checkErrors : undefined, fallback: now.outcome.kernel?.stale ? s.fallback : undefined, modeFrom: now.outcome.kernel?.stale ? s.modeFrom : undefined };
 }
 /** Ctrl+Z and Ctrl+Y (`in_2023`): at the end, the step is taken off the list and put back on it; `undoLast` and `redoLast` only move the cursor, for what looks at the model one step back. */
 // (with nothing to take back or put back the session is left as it is and that is said, `in_2689`, `print-redo-nothing-says-redid`, `change-undo-words-and-empty-undos`: the scene was derived again all the same, a new object, which the page took for a change and called "Undid: a change" / "Redid: a change")
diff --git a/app/test/relinkline.test.ts b/app/test/relinkline.test.ts
index 6a4c1cb5..5e1f78ef 100644
--- a/app/test/relinkline.test.ts
+++ b/app/test/relinkline.test.ts
@@ -166,3 +166,11 @@ test("Unlink of a broken extrusion keeps the depth given since", () => {
   assert.ok("cmd" in made);
   assert.equal(volume(run(broken, made.cmd)), volume(s) / 2);
 });
+
+test("a linked extrusion whose whole figure was deleted says the plain sentence with undo: there may be no sketch left to draw a line again in (`in_4148`)", () => {
+  const { s, ex, lines } = box();
+  const gone = drop(s, lines);
+  assert.ok(gone.outcome.errors[ex]);
+  assert.doesNotMatch(gone.message ?? "", /has lost a line of its sketch/);
+  assert.match(gone.message ?? "", /cannot be made any more: .*; undo takes the change back$/);
+});
```

## Review

Reviewer's pass over the four repairs. I changed no file: all four are kept as the fixer made them. `npm run typecheck` is clean, `python3 tools/check_i18n.py` and `python3 tools/check_words.py` are OK (no text a person reads was added or changed; the sentences now reached are existing, registered ones). No test was run. My scripts and logs are in `/tmp/claude-0/s/782312896254/scratchpad/t/fixes/session/review/`; each was run against 5174 (repaired) and 5173 (as it was) and the logs compared.

### sketch-01 with sketch-07: kept
- Read: the two lists of the refusal (`session.ts` 704-706) now leave out `arcEnds`, as the four other places that name blocking constraints already do (`session.ts` 339, 400, 683, `runop.ts` 211). `fewest` and `overrideRefusal` only take what is in `victims`, so the arc's tie can no longer be deleted by the button. A conflict made of `arcEnds` alone now gives the plain refusal with no button (before: a button that broke the arc). No accepted decision is contradicted; `dec_hide_structural_constraints` treats the relation as not the person's.
- Seen (`r01.mjs`, logs `r01-*.log`): slot, drag refused: 5173 victims `r_003 (arcEnds), r_009, r_011, r_013` and the word "arcEnds" in the sentence; 5174 victims `r_009, r_011, r_013`, sentence "the Horizontal constraint, the Radius constraint, the Fix in place constraint (3 flash)". After the button the right arc is 11.134 / 11.134 from its centre, both `arcEnds` and the four tangents still listed.
- Neighbours: Ctrl+Z restores all 11 relations and 8.000 / 8.000; Ctrl+Y makes it again (11.134 / 11.134); a second drag of the same corner afterwards goes through and the arc stays an arc (8.404 / 8.404); a rectangle with two lengths and Fix (no arc in the conflict) gives the same victims, button result and undo on both builds; a typed radius of 12 on the slot's arc behaves the same on both builds.
- Left for the owner (as the fixer said): `fewest` deletes three constraints where Fix alone would do.

### first-07: kept
- Read: `lostALine` is now true only when some, not all, of the figure's refs are lost. It has one caller (`cannotBeMadeSaid`), which falls to the existing plain sentence. `dec_relink_redrawn_line` is provisional and does not ask for the old sentence where the whole figure is gone.
- Seen (`r07.mjs`, logs `r07-*.log`): circle, E 10, Link to sketch, sketch deleted twice: 5173 "Extrude 10 mm has lost a line of its sketch: open the sketch and draw it again there, Unlink the body, or undo"; 5174 "Extrude 10 mm cannot be made any more: a part of this step is gone; undo takes the change back". Ctrl+Z brings 1009.99 back.
- Neighbours: one of a linked rectangle's four lines deleted in its sketch: "has lost a line of its sketch…" on both builds, Ctrl+Z restores 1717.255; an unlinked body's sketch deleted: same words and the body stays on both builds; a lone linked circle deleted inside a sketch that still holds another circle: now the plain sentence (the side effect the fixer named; true, but it no longer says that drawing it again in place would mend it). That last one is a wording choice for the owner.
- Test: one case added to `relinkline.test.ts`, no assertion changed; the existing assertion at line 49 (one of four lines) still describes what the code does.

### history-11: kept
- Read: `watchAll` now watches only steps that were neither in error nor left out before the change, which is what its comment says ("those that worked before") and what `resized` already does. A step left out before is no longer able to take a change back, in `runOnce` or in `refreshed` (both read the same `steps`). This holds for every `watchAll` caller (sketch dimensions, a parameter a sketch follows, re-pick, the pencil): the same defect, the same cure. Steps that worked are watched as before.
- Seen (`r11.mjs`, logs `r11-*.log`; m12 with "Extrude 5 mm" deleted so that Sketch 4 and Chamfer 1 mm are broken): Pick again on Sketch 4: 5173 refused, "Chamfer 1 mm could not be made with this change…", nothing changes; 5174 the sketch is placed, the cut is made (volume down by 62.83), Sketch 4's row is clean and the chamfer's row stays marked.
- Neighbours, the same on both builds unless said: with the chamfer left out, the fillet's pencil to 40 is taken and said as before; the left-out chamfer's own pencil 1 to 2 is taken, its row stays marked, Ctrl+Z takes it back; Ctrl+Z and Ctrl+Y of the Pick again on 5174 give back and make again exactly that change ("Undid / Redid: choosing a face"); the chamfer picked again afterwards is made (10 mm3 less, no errors, row clean).
- Worth knowing: after the Pick again goes through, the bar says "a round or chamfer could not be made on the body as it is now and is left out … press Pick again in the History, or undo" about the chamfer that was already left out. It is true and points to the next thing to do; the same sentence appears on 5173 after other edits in this state, so it is not new.
- No test was written for it (the fixer said so); a case for the testing session is still owed.

### history-06: kept
- Read: `checkErrors` holds the steps in error before the awaited change; when the whole answer comes, steps newly in error are said with `cannotBeMadeSaid`, the sentence the at-once path already uses (`session.ts` 748-749). A watched step that fails is still taken back earlier in `refreshed` (`failed`), so this line is reached only where the change stays, as decided (`dec_named_parameters`: the change stays and the step says so). A second change while the first is awaited keeps the first list. Leaving out the second tester's `!passed` filter matches the at-once path, which also counts steps that are only skipped. One difference in order from the at-once path: there a mate message comes before this sentence, here this sentence comes before it; the left-out and note sentences already stood before the mate message in the late path.
- Seen (`r06b.mjs`, logs `r06b-*.log`; base depth tied to h, h = 0 on a fresh page): 5173 "a round or chamfer could not be made on the body as it is now and is left out…"; 5174 "Extrude, Extrude 8 mm, Fillet 1 mm, Linear repeat of a feature cannot be made any more: a distance of 0 makes nothing: type a number above or below 0; undo takes the change back". Geometry and errors are the same on both (432.17, four steps in error): only the words changed.
- Neighbours, identical on both builds: Ctrl+Z after h = 0 restores 23542.23; h = 12 (9142.23, "part of the sketch of this step is over nothing now…"); h = 4 right after (3207.18, "this no longer touches the body…"); two undos; a step suppressed with two steps hanging on it keeps its own sentence ("Extrude 8 mm is suppressed… 2 later steps could not be made without it…") and its undo; a fillet tied to a parameter set to 0 keeps the left-out sentence (the fillet is left out, not in error); Ctrl+Y of h = 0 says "Redid: a change to Extrude" (`r06.mjs`); a step deleted with steps depending on it says nothing when the answer comes, on both builds (`r06.mjs`: not new, not touched, worth a look by the owner).
- A caution on my own first run (`r06.mjs`): when the base had been deleted earlier in the same page, the kernel's answer for h = 0 was already kept, the at-once path spoke, and both builds said the new sentence. The repro needs a fresh page.
- Test: `brokenlag.test.ts` is new and changes no other test. It was not run. The fixer's caution stands: other late-answer tests (`chamferlag`, `holelag`, `matesoddslag`, `openlag`, `pullface`, `untaggedmode`, `session`) may now see this sentence where an unwatched step is newly in error; I found two assertions that a message is null after a late answer (`matesoddslag.test.ts:48`, `suppress.test.ts:303`) and neither case leaves a step newly in error by my reading, but only the testing session can say.

### Files changed (unchanged by the review)
- `app/src/interaction/session.ts`
- `app/test/relinkline.test.ts`
- `app/test/brokenlag.test.ts` (new)
