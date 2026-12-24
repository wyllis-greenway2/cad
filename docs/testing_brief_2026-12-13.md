# Testing brief: the rest of the testing session (2026-12-13, `in_2740`)

For the model that runs the rest. You have no memory of today; this page is all you get from it. Read `CLAUDE.md` first (it is not repeated here), then the last entry of `docs/handoff.md`, then the top of `docs/roadmap.md` (the bullets that name `in_2740` are today's pins; three of them were mended the day after under `in_2741`, see part 1a). The app is `app/`. Branch: `claude/exciting-ptolemy-rdfums`.

## 0. Before you run anything: the owner must ask, in their own words

This brief is not an authorisation. Nothing in it lets you run a test. Only the owner's own message does (`CLAUDE.md`, "Testing"). If the owner has only said "read the brief", ask what to run.

| The owner says | It authorises |
|---|---|
| "run a testing session", "run the full tests", "check for regressions" (no narrowing word) | part 2, steps 1 to 6 (the whole `npm test` included) |
| "run that test", "run the tests of X" | only the named file(s), plus `typecheck` and `check_docs` |
| "run the page checks", "do part 2 step 7" | the page cases of step 7, one at a time |
| "run a page check on X" | that one case only; ask again for the next |
| nothing about tests | `npm run typecheck` and `python3 tools/check_docs.py` only |

`app/` has no `test:browser`, `checks` or `checks:all` (those are `next/`'s, a frozen tree: do not run them). `check_spec.py` reads `next/`'s rows; run it only if the owner says "testing session" with no narrowing, and report it, do not mend it.

## 1. Already tested today: do not repeat

1. **Unit test files, each run alone, all pass now** (several were brought up to date or the code mended; commits `434388bc` to `dc3f75d7`, `4cc9b668`, `92e9edd1`, `1fb548dd`): suppress, reorder, throughcut, throughkernel, projection, featurerepeat, booleankeep, text, scalepoint, sectionsketch, construction, facestep, historynav, compiler, fastenerextend, assemblyaids, actions, operation, session, file, replaykernel, reopen, kernel, kernel-async, booleans, booleanall, extrudecut, cutboth, sketchthrough, sketchcut, pushthrough, repeat, pattern, mirror, pathrepeat, scaling, independent, stepout, engine, controller, world, replayfast, historylean, solidsnapshot, derivecache, consumedcache; also fasteners, perbody, prismkept, partialboolean, sheetkeys, projectghosts, sheet, guideconstraints, solver, sketchmode, sectiongizmo. (`assemblyaids` test 16 was pinned in the morning and passes since `92e9edd1`.)
2. **Known failing, pinned, leave it:** `apartfuse.test.ts` test 2 (`0` against `-0`; the test is out of date). Pinned on 2026-12-12, not looked at today: `menutips.test.ts` (4 tests), `npm run layers` (6 problems), `npm run unused` (35 exports).
3. **Page checks done** (a real page, pointer and keys only):

| Area | Result |
|---|---|
| Build by hand: block, through hole, boss, fillet, second body | passed |
| Suppress and unsuppress a step (a hole; the base block), undo and redo across | passed |
| Drag a History row: legal move, four refused moves with reasons, the rollback bar, pencil after a move | passed |
| Save to `.cad.json`, open in a clean browser, undo after open | passed |
| Undo to empty (18) and redo to the end | passed |
| Reload without clearing storage (no restore question; the project is under "..." > Open) | passed |
| Which step a face is said to be made by (a face in the plane where a cut ends) | **failed, pinned** |
| Through cut: block made taller; pocket stays blind; both ways | passed |
| Through cut through both walls of a tube, tube made taller | failed, **mended on 2026-12-14** (`in_2741`, part 1a): run again |
| Undo order after earlier steps' numbers were changed by their pencils | failed, **mended on 2026-12-14** (`in_2741`, part 1a): run again |
| Repeat of a feature: line, whole body, round; count edited; follows the source | passed |
| Boolean: Subtract and Intersect bubbles, Add, undo | passed |
| Pencil on a Subtract or Intersect row | failed, **fixed** (`4cc9b668`) |
| Scale about a picked point to a typed size; reopen | passed |
| Text on a face: cut, added, changed afterwards, refused change | passed |
| Cross section plane as a reference plane (stop cutting, sketch on it, move, delete) | passed |
| Project: Reference follows the body; Real does not; ellipse on a tilted plane | passed |
| Fastener tool: one by a click, typed distances, round face | passed |
| Clearance hole over a tapped hole left a plug body | failed, **fixed** (`92e9edd1`, the kernel's cut) |
| Two bodies in exactly the same place are taken for one another | failed, **mended on 2026-12-14** (`in_2741`, part 1a): run again |
| Isolate, Exploded view, Screw in | passed |
| Add part | **could not be driven** (nothing in the page opens it; for the owner) |
| Drawing follows a suppressed step; sheet with exploded or isolated model; E and D on a sheet | passed |
| "Update drawing" bar hidden under the bottom line | failed, **fixed** (`1fb548dd`) |

## 1a. Changed after part 1 was written (2026-12-14, `in_2741`): these three are no longer open, and part of part 1 is to be run again

The owner asked for the three pinned items in risky code to be fixed (`in_2741`: "fix the three pinned items in risky code, I am not worried about add part or plain reload right now"). All three are mended, each read by a second reader and mended again (commits `dfb6628b`, `db72e0ae`; `3b4b6b82`, `f6b8bc02`; `bcf9cb3e`, `4da79f9b`). **Do not report them as open.** Add part and the plain reload are left as they were. Only the test files of each area were run afterwards, one at a time; the whole `npm test` was not. This part authorises nothing (part 0 holds).

**Shared code that was changed, so "already tested, do not repeat" no longer holds for what stands on it:**

| What was mended | Shared code touched | What stands on it |
|---|---|---|
| Ctrl+Z after changes at earlier steps takes back the thing last done; a move, turn or scale opened again is undone to its old number wherever it stands | The history: `app/src/operation/history.ts` (`History.order` in place of `lastAt`; `History.replaced` by command, `taken`, `putBack`; `undoOff`, `redoOn`, `insertExec`, `takeBack`, `exec`, `amend`), `app/src/operation/file.ts` (an optional `order` in the file, version still 1), `app/src/interaction/session.ts` (`refreshed`, `putBackLast`), `app/src/interaction/control/modal.ts` (`cancelOp`) | Every undo and redo, the rollback bar, reopening a step, Esc on a reopened step, save and open, the late answers of the worker kernel |
| Two bodies in the same place keep their names | Body identity: `app/src/compiler/kernel/occt/bodies.mjs` (`trackBodies`, `lumpOf`, `lumpsByName`, `moveMarkers`, `cameFrom`), told by `cutFrom` and `combine` in `interpreter.mjs` | Every step that names a body (Move, turn, scale, repeat, Subtract, Intersect, Add, mates), and the naming of bodies after every step |
| A hole through both walls of a tube keeps both when the tube grows | The kernel's cut: `app/src/compiler/kernel/occt/interpreter.mjs` (`throughWay`, `columnsOf`, `layersAlong`, `throughCut`, `THROUGH_UNSURE`, the push of a face), `evaluate.mjs`, `app/src/compiler/kernel/adapter.ts`, `app/src/compiler/compile.ts`, `app/src/compiler/graph.ts` (feature repeat), `app/src/operation/throughcut.ts` (`withWalls`, `throughWalls`; the number `through` now holds more than its four bits) | Every extrude cut, the push of a face, feature repeats of a cut, the question "through?" and its answer |

The same kernel file was also changed on 2026-12-14 by another session for `in_2742` (`cutOrAdd`, commit `519a4285`): a figure pulled through two overlapping bodies. It has no test run yet (roadmap, first bullet).

**Unit test files to run again because of it** (each alone, `node --test test/<name>.test.ts`, when the owner asks; all passed when last run on 2026-12-14 unless listed below):
- History: `undoorder` (new, 9 tests), `historylean`, `historynav`, `reorder`, `suppress`, `file`, `reopen`, `replayfast`, `replaykernel`, `session`, `kernel-async`, `controller`, `matesoddslag`, `gearmate`, `untaggedmode`.
- Body identity: `bodies` (18 tests, 12 new), `kernel`, `perbody`, `independent`, `booleans`, `booleankeep`, `booleanall`, `partialboolean`, `combinedelete`, `combinemove`, `assemblyaids`, `fasteners`, `pattern`, `repeat`, `mirror`, `scaling`, `separatebodies`, `bodyname`, `hiddenbodies`, `movenames`, `projection`, `stepout`, `planetary`.
- The kernel's cut: `throughkernel` (18), `throughcut` (9), `featurerepeat` (18), `cutboth`, `extrudecut`, `extrudemode`, `sketchcut`, `sketchthrough`, `prismkept`.

**Failing when last run, pinned in `docs/roadmap.md`, not news** (do not mend without the owner's word):
- `planetary` test 18 failed **since** the body mend ("planet 3 and ring overlap 0.106 mm3" against 0.1). No longer open: it was a real rub and is mended (`in_2745`, part 1c); the test passed when last run, its limit untouched.
- The same with and without the mends, not looked into: `gizmo` (9 of 106), `tools` (tests 13, 25, 48), `pathholes` 19, `hollowchamfer` 1, `facenames` 7, `pistonhonda` (11, 12, 16, 17, 19, 23), `models` (3, 5, 11), `modeltool` (11, 12, 13), `apartfuse` 2.

**Page cases to do again** (part 3 says how; one at a time, each only when authorised):

| Case | Must be seen | Seen on 2026-12-14? |
|---|---|---|
| Block, boss, cut under the boss; cut switched to both ways, boss's depth by its pencil, block's depth by its pencil; Ctrl+Z three times, Ctrl+Y three times | each Ctrl+Z takes back the thing last done ("Undid: a change to Extrude ..."), each Ctrl+Y puts it back at its own step | yes, right |
| Boss repeated round a point, boss's depth by pencil, the repeat opened again and its count changed; three Ctrl+Z, three Ctrl+Y | count back first, then the depth, then the repeat | yes, right |
| A move that is not the last step (the next step a second move), opened by its pencil, 5 to 9; Ctrl+Z, Ctrl+Y | Ctrl+Z gives 5 and keeps the later step; Ctrl+Y gives 9 | yes, right (worker kernel) |
| The same move opened and changed, then Esc; a new step; Ctrl+Z twice | the first takes the new step, the second does not take the move out of the middle | no (unit test only) |
| A model with changes made at earlier steps saved to a file and opened in a clean browser; Ctrl+Z | undoes in the order things were done | no (unit test only) |
| All of part 1's History rows: suppress and unsuppress with undo and redo across, drag a row, save and open and undo after, undo to empty and redo to the end | as on 2026-12-13 | no |
| A plate slid exactly into another, then Move 8 along Z of the second | the named plate rises; the other keeps its name and its tapped hole | yes, right (read from the kernel's facts per body; the Bodies panel's text was not read) |
| Two bodies in the same place, a pin through both, Subtract the pin from both at once; then Move one by name | the named one moves | no (unit test only) |
| Boolean rows of part 1 (Subtract and Intersect bubbles, cutter kept and gone, Add, undo), the Fastener tool, the clearance hole over a tapped hole, Isolate, Exploded view, Screw in | as on 2026-12-13 | no |
| Tube with a hole through both walls and a hole in the top wall only; the block's depth 20 to 30 by its pencil | both walls of the first hole stay cut, the second stays in the top wall, nothing said; undo and redo | yes, right (by volume, 46446.73; the picture was not looked at) |
| The through cut rows of part 1 (block made taller, pocket stays blind, both ways), repeat of a feature (line, whole body, round; count edited), text cut into a face | as on 2026-12-13 | no |
| One cut of two circles on a tube, one pulled through both walls, one ending in the hollow; then the tube made taller | the shallow hole never reaches the far wall; the deep one ends at its depth in the grown wall with the word "only to its own depth" | no (unit test only) |
| A hole through two flanges of three; the middle flange taken away | the third flange stays whole; a note on the step | no (unit test only) |

**Known and left, not to be reported as new** (roadmap, the bullets that name `in_2741`; the owner's choices are in `dec_feature_through_cut` choice 10 and the last section of `dec_independent_bodies`): with the History bar at an earlier step Ctrl+Z still moves the bar; undo of a repeat's count says "Undid: 1 plane"; in a file opened again, Ctrl+Z of a step that had been opened again takes the whole step; with the kernel answering late, a change at an earlier step that breaks a standing mate is said and not put back; a file saved before 2026-12-14 keeps the tube fault for a cut already marked through until its depth is changed by hand; a cut that ended in a gap, and a cut whose figures differ, are made by their depth as before; a figure pulled with no word of cut or join into two bodies in the same place names the first of equals; a step that names a face on two bodies with the same face in the same place takes the first of equals; a file whose two bodies of the same middle had changed names now has a later step act on the body it names.

## 1b. Changed after part 1a (2026-12-14, `in_2742` and `in_2743`): two more mends in shared code, and what is known of `planetary` 18

The owner asked for the remaining findings to be fixed before the handover (`in_2743`). Two were mended, each read by a second reader and mended again (commits `e9c38672`, `d54a2182`; `52292b1b`, `07144e9f`); the third, `planetary` test 18, was looked into and nothing was changed for it. Before that another session mended `cutOrAdd` for `in_2742` (`519a4285`). Only the test files of each area were run, one at a time; the whole `npm test` was not. This part authorises nothing (part 0 holds). Where it differs from part 1a, this part is the later word: in 1a's "Known and left", "a step that names a face on two bodies with the same face in the same place takes the first of equals" no longer holds for steps made from now on.

| What was mended | Shared code touched | What stands on it |
|---|---|---|
| A flat face in the plane where an extrusion or a cut ends is that step's end only when it faces as that end and is not another step's own by its body and name together; a hole's History row lights the hole's wall (`in_2743`) | `app/src/interaction/faceedit.ts` (`endOfExtrusion`, `facesAsEnd`, `anothersOwn`), `app/src/interaction/control/modal.ts` (`partsOfStep`) | Every pull or typed push of a flat face (which step it edits, or a new push / pull step), "made by the step", "Edit the step that made this", what a History row lights |
| A pull, a round or chamfer, a hollow on two bodies with the same face in the same place is made on the body its face is on and stays on it (`in_2743`) | `run()` in `app/src/compiler/kernel/occt/interpreter.mjs` (every step passes through it; `namedOnBody`, `placesNow`, `alikeOfStep`, `sameOfStep`), `lumpAt` in `bodies.mjs` (new `alike`), `app/src/compiler/graph.ts` (`ofBody`, `others`), `app/src/compiler/body.ts` and `app/src/operation/part.ts` (`stableOthers` on a part), `app/src/interaction/operations.ts` (`bodyOfParts`; the new stored params `fbody`, `fothers`, `eothers`) | Every step that names a face or a line (pull, round, chamfer, hollow), the naming of bodies after such a step, what a new step stores in the file. A step saved before has none of the three params and takes the old path |
| A figure pulled back through two bodies that lie in one another cuts both, not a rod left (`in_2742`) | `cutOrAdd` in `interpreter.mjs` (the trial cut is made on each body by a boolean of its own) | Every extrude with no word of cut or join that meets a body |

**Unit test files to run again because of it** (each alone, `node --test test/<name>.test.ts`, when the owner asks):
- The face edit: `facestep` (14 tests, 8 new), `facekinds`, `pushthrough`, `pullface`, `extrudecut`, `extrudemode`, `hollow`, `historynav`, `featurerepeat`, `reopen`, `stepout`, `throughcut`, `fasteners`, `undoorder`, `historylean`. All passed when last run.
- The body of a face step: `samefacebodies` (new, 37 tests), `bodies`, `kernel`, `perbody`, `independent`, `movenames`, `reorder`, `suppress`, `hollowlimits`, `hollowpockets`, `separatebodies`, `edges`, `bodyedges`, `bodyedgecopy`, `chamferflat`, `chamferlag`, `chamferwhy`, `facechamfer`, `bevelchamfer`, `variablefillet`, `roundcaps`, `roundcontinuity`, `wallround`, `curvededge`, `hiddenbodies`, `throughkernel`, `kernelpieces`. All passed when last run (most after the first mend, `52292b1b`; after the mend that followed the reading only `samefacebodies`, `bodies`, `movenames`, `independent`, `perbody`, `reorder`, `facestep` were run again).
- `cutOrAdd`: `cutoverlap` (written for `in_2742`, **never run**), with `cutboth`, `extrudecut`, `extrudemode`.

**Failing when last run, pinned in `docs/roadmap.md`, not news** (do not mend without the owner's word):
- The same with and without these mends, not looked into: `audit` 18, `modelpanel` 2, `cutface` 4, `menupick` 1, `menutips` 1, 3, 9, `neighbours` 7, `chamfer2` 2, `regionround` 9, 10, `hollowrolled` 1 to 5, and part 1a's list (`gizmo` 9 of 106, `tools` 13, 25, 48, `pathholes` 19, `hollowchamfer` 1, `facenames` 7, and the rest).
- `planetary` test 18 is no longer in this list: the rub was real, the limit of 0.1 is right, and the ring's tips were shortened for it (`in_2745`, part 1c). Nothing is left to look into; do not raise the limit. The kernel missed the same overlap on planet 2, so a pass of the kernel's overlap alone is weak proof; the tip-against-limit test in `planetary.test.ts` is the exact one.

**Page cases to do again** (part 3 says how; one at a time, each only when authorised):

| Case | Must be seen | Seen on 2026-12-14? |
|---|---|---|
| Block, a hole 10 deep, a boss, a fillet, a second body; click the hole's History row | only the hole's wall is lit | yes, right (first mend; not after the mend that followed the reading) |
| The same model; click the second body's bottom, then the block's bottom | each says "made by the step" of its own body's extrusion, not the hole's | yes, right (first mend) |
| A window cut sideways through a block, a hole from the top through the top wall; the window made lower so the hole pokes into the bottom wall; push the hole's floor | the hole's depth changes, no new push / pull step | no (unit test only) |
| A tool part made first, a block of its own round it, the tool subtracted; pull the block's top | the block's depth changes, not the tool's sketch | no (unit test only) |
| A boss whose end is pulled flush with an older wall; pull that face 2 mm | only the boss comes out | no (unit test only) |
| Part 1's rows that pull or push a face (extrude, pull flush with a face, the push through, the step list's lighting) | as on 2026-12-13 | no |
| Two equal plates, the second moved exactly onto the first; round a top edge, pull the top face | each step changes one body only and the step holds `fbody` | yes, right (first mend, by volume per body) |
| The same; then the move changed by 1, by 60, suppressed, and the step dragged before the move | the round and the pull stay on their bodies | no (the first mend was seen with the move changed by 1 and back; the mend after the reading is unit tests only, the page run was not allowed; the drag before the move has no test of its own) |
| A plate with a block standing on it, round a line of the seam | the same body as before these mends (the plate) | no (unit test only) |
| Part 1's rows of round, chamfer and hollow on one body and on bodies apart | as on 2026-12-13 | no |
| The owner's model of `in_2742`: a block pulled into a cylinder, a circle on the block's end pulled back through both | both bodies cut, no rod left | no (read by a script from the owner's file, not a test, not a page) |

**Known and left, not to be reported as new** (roadmap, the bullets that name `in_2743`; `dec_face_edit_by_step`; the last section of `dec_independent_bodies`): the side of an extruded figure and the end of a push / pull are still found by the plane alone, whichever body the face is on; a face of an older body in the plane where a later added boss ends, facing the same way, is told as the boss's end; a floor of a kept-through cut that a later step split is not told as its floor; an older file's extrusion that does not say add or cut is judged by the plane; two faces wholly in the same place are one part in the page, of the later body; while two bodies stand in the same place a *later* step made on a face the first step changed can go to the other body when the earlier move is changed (the owner's choice: may face names follow their bodies in the kernel); a hollow stays at the place it was made when an earlier move changes; `fuseInto` and `partMet` still hand a compound of overlapping bodies to the kernel.

## 1c. Changed after part 1b (2026-12-14, `in_2744` and `in_2745`): the sketch that no longer fades bodies, and the ring's tips

This part authorises nothing (part 0 holds). Only the test files named below were run, one at a time; the whole `npm test` was not, and no page was opened.

- **`in_2744` (commit `ea271ca9`):** opening an old sketch on a world plane again no longer draws the bodies faint; opening a sketch does nothing to the bodies, the open sketch shows through them and is picked through them. `app/src/interaction/frame.ts` (`hiddenItemsOf`: faint only the bodies whose eye is off, as before `in_2677`). `frame.ts` builds every frame. **No test was run for it and it was not seen in a page.**
- **`in_2745` (commits `871a1ef6`, `0cbad90a`):** the ring of a planetary set ends its tooth tips at the interference limit of the planet (and a hair, `RING_TIP_HAIR`); the ring of a helical set has at most one normal module of tip; the planet-and-ring contact ratio counts to that tip. `app/src/operation/gear.ts` (`GearSpec.tipHeight`, `ringTipHeight`, the edge chamfer's limit), `app/src/operation/planetary.ts` (`ringTipOf`, `layoutOf`, `contactRatios`, the advice in `problemsOf`). A lone ring and a saved file are as they were; a saved set gets the new ring the next time it is set (Edit, Move, Rotate).

**Unit test files to run again because of it** (each alone, `node --test test/<name>.test.ts`, when the owner asks):
- The ring: `planetary` (28 tests, about 3 minutes; alone, it is heavy on the kernel's memory), `planetaryedge` (new, 1 test, 33 s, a file of its own for the same reason), `gear`, `gearedge`, `gearchamfer`, `gearfeature`, `gearbox`, `gearmotion`, `helical`, `mesh`, `standin`, `planetaryui`, `reorder`. All passed when last run but `gear` 16, which is pinned.
- **Not run after the change:** `tools` (the teeth `fromRatio` offers for a ratio are ranked by warnings, and more sets warn now; a pinned choice there may be out of date, which would be the test's fault, not the code's).
- The sketch: `hiddenbodies`, `assemblyaids`, `sketchthrough`, `reopen` (none was run after `in_2744`).

**Failing when last run, pinned, not news:** `gear` 16 (the same with and without the change), `pistonhonda` 11, 12, 16, 17, 19, 23, `models` 3, 5, 11, `modeltool` 11, 12, 13.

**Page cases** (part 3 says how; each only when authorised; none seen):

| Case | Must be seen |
|---|---|
| A sketch on a world plane, a body pulled from it, a second body; Edit the sketch | the bodies are drawn as before, not faint; the sketch's lines show through them and can be picked through them |
| The same with one body's eye off | only that body is faint |
| A planetary set, sun 16, planet 12, module 2 | made with five bodies and no warning it did not have; the ring's teeth are visibly shorter (tip circle 38.8 mm, was 38) |
| The same with an edge chamfer of 1.3 mm; then Move and Rotate the set | made, moved and turned with no refusal |
| A set saved before 2026-12-14 with a small planet, opened, then moved | opens as saved; after the move the ring has the shorter tips |

**Known and left, not to be reported as new** (roadmap, the bullet that names `planetary` test 18; `dec_planetary_gears`): spur sets with a planet of up to 7 teeth at 14.5 degrees, 6 at 20, 5 at 25, 4 at 30 are now refused for a contact ratio under 1 (kept or only warned: waiting for the owner); a ring put round a small gear by the plain Mesh tool rubs as before, and a lone helical ring meshed so has too long a tip above about 37 degrees of helix; the sun's tips against a small planet; an edge chamfer above about 0.6 of a module gives a ring's inset outline crossing flanks and nothing refuses it.

## 2. What is left, in this order

Run one thing at a time. Write each result into the table of part 6 as you go.

1. `python3 tools/check_docs.py` (from the repo root). Fix what it reports before going on.
2. `cd app && npm run typecheck`. Must be clean.
3. `cd app && npm test > /tmp/unit.txt 2>&1` **once** (about 330 files, a few minutes; use a 10 minute timeout). Do not rerun the whole set to "see it again"; rerun single files (`node --test test/<name>.test.ts`).
4. List the failing files: `grep -n "^not ok\|^# fail\|^# pass" /tmp/unit.txt` and, for names, `grep -n "✖\|not ok" /tmp/unit.txt`. For each failing file, run it alone and read the first failing assert. Then apply part 4. **A failure in a file of part 1 item 1 is news** (something broke since this afternoon): do not mend it, report it first. The failures listed in part 1a are pinned, not news.
5. `npm run layers`, `npm run manufacturing`, `npm run unused` (from `app/`). The 6 layer problems and about 35 unused exports are pinned already; report only what is new compared with the roadmap pin of `in_2731`.
6. Commit and push anything mended so far.
7. **Page checks, one case at a time** (part 3 says how). For each: do it, say what was seen, save one screenshot. "Must be seen" is the pass mark. Settings is "..." (1368,32) > Settings > Settings page.
   1. **Decimals** (Settings): choose 0, 1, 4, Standard. Must be seen: a 12.5 mm dimension shows 13 at 0 but its box opens at 12.5; no trailing zeros (12.5, never 12.50); History names at Standard show 2 places.
   2. **Shortcuts**: there is no "Shortcuts" row in the "..." list any more; Settings page > Keyboard lists every action in groups (File, Drawing, Fabricate and so on), each with its key or none.
   3. **Family: save.** Change one key in Keyboard. Must be seen: "Custom (not saved)" and "Save as a family"; save with a name; the name is the current family; reload: still there.
   4. **Family: switch.** With a saved family, press Default, then the saved one. Keys change each time, no question asked (nothing unsaved).
   5. **Family: the card.** Change a key (Custom), press another family. Must be seen: a centred card "Save your current settings first?" with Save, Don't save, Cancel. Check each: Cancel changes nothing; Don't save switches and drops the key; Save asks a name, then switches.
   6. **Family: rename, delete.** Each saved family has a row with Rename and Delete. A name already used, or one of the app's own names, is refused with a reason. Delete removes it from the chooser.
   7. **Preset SolidWorks**, 8. **Fusion 360**, 9. **Onshape**: press each family. Must be seen: the keys change; the offer "Your other settings were not changed. X is different in these:" with "Change these settings too". Spot check: SolidWorks Shift+F is Fillet chamfer; Fusion Shift+O opens the ring, H opens the Fastener tool, and after "Change these settings too" wheel forward zooms out; Onshape K opens the ring, J is Move, E is Equal, Shift+E Push pull.
   10. **First-visit card.** In a fresh browser context no card appeared this afternoon, though Handoff 2257 says it is on. Look for it (fresh context, wait 5 s, read the page text). Report what is seen; if no card, do not fix: pin it and tell the owner.
   11. **Views**: Ctrl+1 to Ctrl+7 and Shift+1 to Shift+7 with a body on screen. Each turns the view only (selection kept, an open sketch stays open); while a number is being typed Shift+digit turns nothing. Read `window.__cad.snapshot()` before and after for selection and tool.
   12. **D and W A S D.** Outside game mode D starts Dimension. Hold Space (game mode): W A S D fly the view and D does not start Dimension. Let Space go: D is Dimension again.
   13. **Arrow-key orbit.** Note the screen place of a body corner (`project`), drag-orbit with the pointer, note which world point stays still on screen; reset; hold Left / Right. Must be seen: the keys turn about the same point as the drag.
   14. **Construction lines.** In a sketch, turn the tool's Construction switch on, draw a line and a rectangle: dashed, longer dash, same ink; the rectangle makes no figure to extrude. Select a closed figure, press the bubble: its sides go dashed. A line a step is made from is refused with a reason. The switch stays on to the next tool and goes off when the tool is put away.
   15. **Same height / Same position** (Settings, the two new switches under the automatic constraints): all four on/off pairs. On: a point clicked on the dashed guide level with an older point gets the constraint (drag the older point: it follows). Off: only an offer. A typed size makes none.
   16. **Face finds its step.** Click one face of a block with a boss, History closed. Must be seen: the bottom line says "This face was made by the step ..." and a button "Edit the step that made this"; with History open the row is lit with a line down its left edge. (The wrong-step case for a face in the plane where a cut ends is pinned: do not report it again.)
   17. **Boolean icons.** Ring on empty space > Shape > Boolean: Add, Subtract, Intersect, Parts each have a distinct icon, none blank or broken. Screenshot.
   18. **Colours and sizes.** Nothing should look different from before the style table. Screenshot the empty page, a body selected, a sketch with dimensions, the open ring, History, Settings. If anything looks off, compare with the same screenshots of commit `faa6890b^` (a second worktree: `git worktree add /tmp/old faa6890b^`, `npm install`, `npx vite --port 5174`; stop it and `git worktree remove` after). Never two browser runs at once: do old, then new.
   19. **Game mode lesson.** "..." > Open tutorial; go to the section after the view lessons. Must be seen: "Hold the Space bar down", then Look around, then Fly; letting Space go early starts it again; it passes only after looking, then flying, then ending.
   20. **Drawings: views.** "..." > Drawings; right click the sheet > Add views; add a set; drag a projected view (it slides on its free axis only).
   21. **Drawings: dimensions.** Click a line: a dimension; Shift+click two corners; right click cancels a half-made one; a small round can be picked.
   22. **Drawings: notes and title block.** Ring > Note, type, click away; type into the title block on the sheet; both still there after "3D modeling" and back.
   23. **Drawings: export.** "..." > Save > each of PDF, DXF, SVG: a download event, a file larger than 1 kB, the bar says Saved.
   24. **Backup and restore.** "..." > Open > Back up all projects: a zip downloads. Fresh context, open it by Browse files: the projects are listed again. Report exactly what is asked on the way.
   25. **Open and Save rows.** The "..." list has Open, Save, Drawings, Fabricate, Open tutorial, Settings (no Import, Export, Projects). Ctrl+S saves, Ctrl+O is the file picker.
   26. **The ring's blur.** Open the ring over a body: the background behind it blurs and eases in; closes cleanly, nothing left blurred.
   27. **Sheet keys.** On a sheet: Ctrl+Z, Ctrl+Y, Delete on a selected dimension, Ctrl+S, the ring's key opens the sheet's ring at the pointer; E says "... this is for the 3D model ..."; Ctrl+D speaks in the bar and the browser's bookmark window does not open; with Add views open, or "..." open, D and Delete do nothing behind it; with "..." open the arrows and Enter work the list.
   28. **Seen by reading, never in a page** (Handoff 2259): on a sheet, is the "..." row Parameters dimmed? Does a focused check box of the Drawings window hold the sheet's keys until a click elsewhere? Report only.
   29. **Could not be driven today:** Add part. Nothing opens it; do not write a hook to reach it. Leave it as listed for the owner.
8. Not to be redone, only noted if seen again: the usability notes of today (a digit typed as a repeat begins goes to the distance; a reopened line repeat shows no fields until an arrow is clicked; D on a sheet first puts Measure away; an added isometric view lands over the others).

## 3. How to drive the app in a page

1. Start the server (one only): `cd app && (npx vite --port 5173 --strictPort > /tmp/vite.log 2>&1 &)`; wait until `curl -s --noproxy '*' http://localhost:5173/ | head -c 100` answers. `ss` is not installed: find the process with `pgrep -fa vite` and stop it **by its pid** when done. Stop it before any second browser work.
2. Playwright is not in `app/`. Load it as the block below does. Save the block as `h.mjs` in your scratchpad, write each case as its own small `.mjs` beside it, run with `node case.mjs` and a timeout of 5 minutes (building a model takes about 60 s). Do not add test hooks to the app.

```js
import { createRequire } from 'module';
export const { chromium } = createRequire('/opt/node-tools/node_modules/')('playwright');
export const DIR = process.env.SHOTS || './';
export const W = (p, ms) => p.waitForTimeout(ms);
export async function run(fn) {            // one fresh context = clean storage
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 }, deviceScaleFactor: 1, acceptDownloads: true });
  const p = await ctx.newPage(); const errors = [];
  p.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
  p.on('pageerror', e => errors.push('PAGEERROR ' + e.message));
  try { await p.goto('http://localhost:5173/'); await p.waitForFunction(() => !!window.__cad, null, { timeout: 90000 }); await W(p, 2500); await fn(p, ctx); }
  catch (e) { console.log('THREW', e.stack); } finally { console.log('console errors', errors); await browser.close(); }
}
/** wait until the kernel has answered. Do NOT wait on session.lagging: it never clears. */
export async function settle(p, ms = 600) { await W(p, 250); await p.waitForFunction(() => { const k = window.__cad.state.session.outcome.kernel; return !(k && k.stale); }, null, { timeout: 120000 }); await W(p, ms); }
export const snap = (p) => p.evaluate(() => { const s = window.__cad.snapshot(); return { sel: s.selection, tool: s.tool && s.tool.kind, op: s.op && s.op.kind, panel: s.panel, msg: s.message, vol: s.kernel && s.kernel.volume, err: s.kernel && s.kernel.errors, steps: s.scene.steps, hist: s.history }; });
export const bodies = (p) => p.evaluate(() => (window.__cad.state.session.outcome.kernel?.bodies || []).map(b => [b.id, Math.round(b.volume * 100) / 100]));
export const scr = (p, w) => p.evaluate((w) => { const r = window.__cad.project(w); return Array.isArray(r) ? r : [r.x, r.y]; }, w);   // world mm -> screen px (knows nothing of what is in front)
export const cand = (p, x, y) => p.evaluate(([x, y]) => window.__cad.candidatesAt(x, y).slice(0, 4).map(c => c.ref), [x, y]);   // what a click there would pick
export const shot = (p, name) => p.screenshot({ path: DIR + name });
export const pageText = (p) => p.evaluate(() => document.body.innerText.replace(/\n+/g, ' | ').slice(0, 3000));
const vis = `(e) => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 0 && s.visibility !== 'hidden' && s.display !== 'none' && +s.opacity > 0.05; }`;
export const titles = (p) => p.evaluate((v) => [...document.querySelectorAll('[title]')].filter(eval(v)).map(e => { const r = e.getBoundingClientRect(); return e.title.slice(0, 80) + ' @' + Math.round(r.x + r.width / 2) + ',' + Math.round(r.y + r.height / 2); }), vis);
/** click the visible element whose title starts with (or, exact = true, equals) t */
export async function clickTitle(p, t, exact = false) {
  const pos = await p.evaluate(([t, exact, v]) => { for (const e of document.querySelectorAll('[title]')) if ((exact ? e.title === t : e.title.startsWith(t)) && eval(v)(e)) { const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; } return null; }, [t, exact, vis]);
  if (!pos) throw new Error('no visible element titled ' + t); await p.mouse.click(pos[0], pos[1]); await W(p, 500);
}
/** right click opens the ring; then its bubbles by title, e.g. ring(p, 1000, 650, 'Sketch', 'Rectangle') */
export async function ring(p, x, y, ...path) { await p.mouse.click(x, y, { button: 'right' }); await W(p, 700); for (const t of path) await clickTitle(p, t); }
export async function type(p, s) { await p.keyboard.type(String(s), { delay: 40 }); await W(p, 300); }
export const idle = async (p) => { await p.mouse.click(1250, 200); await W(p, 300); };   // click empty space between steps
export async function exitSketch(p) { const b = p.getByText('Exit sketch').first(); if (await b.isVisible().catch(() => false)) { await b.click(); await W(p, 1500); } }
/** a block w x d x hgt centred on `at`, on the XY plane */
export async function block(p, w = 60, d = 40, hgt = 10, at = [0, 0], ringAt = [1000, 650]) {
  await ring(p, ringAt[0], ringAt[1], 'Sketch', 'Rectangle'); await W(p, 900);
  const a = await scr(p, [at[0] - w / 2, at[1] - d / 2, 0]), b = await scr(p, [at[0] + w / 2, at[1] + d / 2, 0]);
  await p.mouse.click(a[0], a[1]); await W(p, 300); await p.mouse.move(b[0] - 40, b[1] + 30, { steps: 5 });
  await type(p, w); await p.keyboard.press('Tab'); await type(p, d); await p.keyboard.press('Enter'); await W(p, 800);
  await exitSketch(p); await type(p, hgt); await p.keyboard.press('Enter'); await settle(p); await idle(p);
}
/** a circle of diameter d at centre c on the face at height z, then a typed depth (negative cuts) */
export async function circleOp(p, c, d, z, depth) {
  const t = await scr(p, [c[0] + 1, c[1] + 1, z]); await ring(p, t[0], t[1], 'Sketch', 'Circle'); await W(p, 1500);
  const cc = await scr(p, [c[0], c[1], z]), e = await scr(p, [c[0] + d / 2, c[1], z]);
  await p.mouse.click(cc[0], cc[1]); await W(p, 300); await p.mouse.move(e[0], e[1], { steps: 5 }); await type(p, d); await p.keyboard.press('Enter'); await W(p, 800);
  await p.keyboard.press('Escape'); await W(p, 400); await exitSketch(p); await type(p, depth); await p.keyboard.press('Enter'); await settle(p); await idle(p);
}
/** History row matching regex re: hover, then click the row icon whose title starts with t (no t: click the row) */
export async function rowAct(p, re, t, nth = 0) {
  if ((await snap(p)).panel !== 'history') { await p.mouse.click(32, 32); await W(p, 900); }
  const b = await p.getByText(re).nth(nth).boundingBox(); const y = b.y + b.height / 2; await p.mouse.move(b.x + 5, y); await W(p, 400);
  if (!t) { await p.mouse.click(b.x + 5, y); return; }
  const pos = await p.evaluate(([y, t]) => { for (const e of document.querySelectorAll('[title]')) { const r = e.getBoundingClientRect(); if (e.title.startsWith(t) && r.width > 0 && getComputedStyle(e).visibility !== 'hidden' && Math.abs(r.y + r.height / 2 - y) < 14) return [r.x + r.width / 2, r.y + r.height / 2]; } return null; }, [y, t]);
  if (!pos) throw new Error('no icon ' + t + ' on row ' + re); await p.mouse.click(pos[0], pos[1]); await W(p, 600);
}
```

3. **Lessons of today's testers** (each cost a failed run):
   1. State is read from `window.__cad` (read only): `snapshot()` gives selection, tool, op, panel, message (the bottom bar's words), kernel, `scene.steps`, history `{commands, cursor}`, project (the file's text). The Bodies list shows no volumes: use `bodies(p)`. `state.session.outcome.errors` holds each red row's reason.
   2. When you do not know what is on screen, print `titles(p)` and `pageText(p)` and take a screenshot **and look at it** (Read tool) before the next click. Do this at every new window.
   3. `project()` knows nothing of what is in front. A point behind a boss or a far bottom corner gives a pixel that picks something else: check with `cand` before a right click. The home view looks from +x +y +z, so use the near corner (+x, +y).
   4. Entering a sketch turns the view straight on and zooms in, and it stays zoomed after: world points far from the block are then off screen. `scr` them and check they are inside 1400 x 900.
   5. `idle` (1250,200) lands on the body once it has grown: a face is selected, an arrow opens, and the next Ctrl+Z only closes the arrow. Read `snap(p).op` before judging an undo. Move the pointer over the view before Ctrl+Z / Ctrl+Y.
   6. `clickTitle` matches by "starts with": 'Move' also matches a bar button. In the ring use `clickTitle(p, 'Move', true)`. `getByText` without a regex is a substring match and can hit the bar's message.
   7. There are seven `.cad-window` elements: `querySelector('.cad-window')` is not the History panel. Filter by x < 330. History: button (32,32); tabs History (100,34), Sketches (193,34), Bodies (283,34). A row reads "Body 1 · Extrude 10 mm" when the step makes a body, else "Extrude 10 mm" (a cut is also "Extrude"): use a regex and `nth`. Row icon titles: 'Change the numbers of this step', 'Suppress this step', 'This step is suppressed', 'Take this step out', 'Change which bodies this step keeps', 'Change the numbers of this repeat'.
   8. Escape in a sketch can leave the sketch: use `exitSketch`. After Exit sketch a figure is usually selected and a typed number is its depth; a figure overlapping a body's footprint, or a projected figure, is not selected: click inside it first.
   9. Files: "..." (1368,32) > "Save…" opens a dialog with a format select and an Export button (`p.waitForEvent('download')`); "..." > "Open…" is a submenu ("Browse files…" fires `p.waitForEvent('filechooser')`).
   10. Drawings: "..." > Drawings; back with "..." > "3D modeling". The sheet is the svg with the most children; compare path `d` strings for "same picture". Drawings are in `state.session.history.scene.drawings`.
   11. Settings pages and the Fastener tool are plain HTML: use Playwright locators (`getByRole('button', {name})`, `selectOption`).
   12. Never move one body exactly into another (pinned defect: they are taken for one another).
   13. Keys: `p.keyboard.press('Control+1')`, `p.keyboard.down('Space')` ... `up('Space')` for game mode. Key handling reads physical key codes.

## 4. What to do with a failure (go down the list, stop at the first that fits)

1. **Is it in the pinned list (part 1 item 2, or a roadmap bullet)?** Write "pinned already". Do nothing.
2. **Is the failure in `app/src/compiler`, the kernel (`compiler/kernel`), undo / redo, the command list (`operation/history.ts`), History reorder or suppress, `main.ts` wiring, or key handling (`keymap.ts`, `drawingKeys`, `sheetkeys.ts`)?** Do NOT fix. Add a bullet at the top of "Now" in `docs/roadmap.md`: the model or the test, the steps to reproduce, what was seen, what was expected, the file and function if you read it. Run `check_docs`, commit, push, and tell the owner. This holds even if the mend looks like one line.
3. **Is the test out of date?** Only if the behaviour was changed on purpose and you can name the decision entry (`docs/decisions/`) or human input (`in_NNNN`) or commit that says so. Then bring the test up to date so that it checks the new behaviour as strictly as it checked the old, name the input in the commit message, rerun that one file. If you cannot name one, it is not "out of date": go to 4 or 5.
4. **Is it a small local code defect** (one function, in `ui/`, `interaction/` outside the areas of 2, a word, a place on screen)? Fix it, add or extend a unit test that fails without the fix (`test("[in_2740] ...")`), run that one file and `typecheck`, commit, push.
5. **Anything else, or you are not sure which of 2 to 4 it is:** pin it as in 2 and ask the owner.

Always:
- Never weaken a test (no looser number, no removed assert, no `skip`, no `todo`) and never delete a failing one.
- Never run two browser runs or two servers at once (one port).
- A failure in something you did not touch is pinned, not fixed on the spot (`in_1614`).
- After each mended file: `python3 tools/check_docs.py`, commit (`Testing: <what> (in_2740)` or the owner's new input number), `git push origin claude/exciting-ptolemy-rdfums`. No force push.
- Record the owner's words of this session verbatim in `docs/human-input.md` (rule 1) and append a handoff entry at the end (rule 12).

## 5. Tests more likely wrong than the code (the builders said so; check the test first)

- `sectiongizmo.test.ts`, `panes.test.ts`: click positions typed as pixels; panes and section modes changed (roadmap pin of `in_2179`). `sectiongizmo` passed today; `panes` was not run.
- `reshape.test.ts`: the volume 1250 written by hand.
- `tools.test.ts`, `iso606.test.ts`: the list of the ring's ids (the ring changed: `in_2117`, `in_2183` "look" is "normalTo").
- `stepout.test.ts`: asserts that something does **not** happen (they pass for the wrong reason easily; it passed today).
- `presets.test.ts`: pins the whole key table; the after-review commits moved keys (G15, G16 of the review).
- `preferences.test.ts`: lists of actions and of what has no key (changed again in `in_2737`, `in_2739`).
- `style.test.ts`: the layers (z order) table.
- `gizmo`, `bar`, `sheet`, repeat and scale tests that count handles (may count the panes): roadmap pins of `in_2179`, `in_2183`.
- `menutips.test.ts`: 4 tests pinned as out of date; with the owner's go-ahead for that file, bring them up to date by rule 3 (the wording changes are named in the roadmap).

"More likely wrong" is not "wrong": rule 3 of part 4 still wants the input named.

## 6. What to hand back to the owner

1. One table, a row for every file or page case that did not simply pass:

| File or case | Result (passed / failed / could not be driven) | At fault: code or test | What was done (fixed + commit / brought up to date + input / pinned / nothing) |
|---|---|---|---|

2. The counts: unit files run, passed, failed; page cases done, passed, failed, not driven.
3. The pinned list: every new bullet put in `docs/roadmap.md`, one line each, with "for the owner to decide" where a choice is theirs.
4. What was not run and why (not authorised, or blocked).
5. The commits, and that the server is stopped.
