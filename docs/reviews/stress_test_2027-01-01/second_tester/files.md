# VERIFY: files (second tester)

App http://localhost:5173/ build 8f64cfc3, headless Chromium 1280x800. My scripts, outputs and screenshots: /tmp/claude-0/s/782312896254/scratchpad/t/files/verify/
(v01.mjs two tabs, v02.mjs negative cursor, v04.mjs storage full, v06.mjs inch STEP, v15.mjs sphere, v15b.mjs asymmetric mesh, diag15.mjs / diag15p.mjs the `placings` code run in node on the same meshes, patched/meshkeep.ts a scratch copy with the proposed repair). Nothing in the repository was changed; no test suite was run.

## Re-tested

### files-01 two tabs overwrite each other: CONFIRMED, class owner-decision
- Re-run (v01.mjs): store row rev 6 (3 steps, tab A's circle) then rev 7 (3 steps, tab B's rectangle); reopened project: 3 steps, 8 lines, no circle. Neither tab said anything.
- Cause: app/src/platform/store.ts:46-49 (`put` reads the row only to add 1 to `rev`, never compares it) and app/src/platform/projects.ts:55 (`writeLocal` sends no `baseRev` to the local store).
- Intent: the owner ruled on exactly this. docs/human-input.md `in_3175` answer 5: "no this isn't a problem, we will solve with sockets later when we have a server, do nothing but pin it". Pinned in docs/roadmap.md:87. Not to be fixed now.

### files-02 negative cursor hangs the open for ever: CONFIRMED, class fix-obvious
- Re-run (v02.mjs, t/cursor_neg.cad.json, cursor -5): "Working the model out…" at 5 s, 20 s and 45 s, `__cad.opening` 1 throughout, the saved picture of the model stays up (v02-a.png). A box drawn after it: history 0, kernel volume null, nothing in the store. No console error.
- Cause: app/src/operation/history.ts:452 and :531, `while (cur.cursor > cursor) cur = undo(cur);`. `undo` stops at 0 (history.ts:346), so with a negative target the loop never ends. This file reads the body, so the loop runs in the kernel's thread (`replayText`, app/src/kernel-replay.ts:11): the page keeps answering but waits for ever and the kernel is gone. A file that does not read the body would spin the page's own thread instead. app/src/operation/file.ts:70 lets the negative number through (only `typeof f.cursor === "number"`).
- Fix (file.ts:70, `readProject`): refuse a cursor below 0 there (see the structured answer; shared with files-07). Tests: app/test/file.test.ts:52-57 and app/test/reopenfailed.test.ts assert /damaged/ for other damage; none uses a negative cursor; no assertion changes.

### files-04 storage full: empty reason: CONFIRMED, class fix-obvious (the empty reason only)
- Re-run (v04.mjs idb): bar reads "This project could not be kept in the browser: " with nothing after the colon; store empty; menu says "Autosave offline"; reload prompts, then "Work from last time was not kept in a project … Restore it?".
- Cause: app/src/platform/store.ts:50 returns `e.message`, which is an empty string for the browser's quota error; app/src/platform/projects.ts:58 prints it after the colon.
- Fix: fall back to the error's name when the message is empty (store.ts:50). A plain sentence ("the browser's storage is full") and a Save button on that bar are better but are new text for every language file (`dec_languages`) and a design choice: owner's call.
- Tests: none cover `openBrowserStore` or this message (grep of app/test).

### files-06 inch STEP labelled millimetres: CONFIRMED, class fix-obvious
- Re-run (v06.mjs, dl3/inch.step): Units note "As the file says: millimetres" (v06-dialog.png); imported 40 x 20 x 20 mm, volume 15762.1239, so only the label is wrong.
- Cause: app/src/interaction/importunits.ts:10-12. The SI test matches the millimetre line `#527 = ( LENGTH_UNIT() NAMED_UNIT(*) SI_UNIT(.MILLI.,.METRE.) )` that every inch file has as the base of its `CONVERSION_BASED_UNIT('INCH',#526)`, and returns before the inch test.
- Fix: test for the inch conversion unit first. Checked on dl3/inch.step (in), model.step, ap203.step, ap242.step, MODEL.STP, crlf.step (mm), metres.step (m). No test file covers importunits.ts.

### files-07 raw program error for a damaged file: CONFIRMED, class fix-obvious
- Re-run: "This project file is damaged: Cannot read properties of null (reading 'mateNames')".
- Cause: a `null` in `commands` reaches app/src/operation/commands.ts:365 (`c.mateNames`), and app/src/operation/file.ts:88 prints the exception text. file.ts:70 checks only that `commands` is an array.
- Fix: same line as files-02: each command must be an object.

### files-08 nonsense numbers open as fine: CONFIRMED, class larger-work
- Re-run: "Opened a project…", 6 steps, no body, kernel errors s_002 "This object has been deleted"; corner positions in the file are [null, "x", Infinity].
- Cause: app/src/operation/file.ts:72-73 takes the commands as they are; nothing checks the values inside a part. A check of every command's numbers is a validator for the whole command set, not a small repair. Hand-damaged files only.

### files-15 big mesh: original promised, reduced mesh exported: CONFIRMED, but only for a ball; class fix-obvious
- Re-run with the first tester's sphere (v15.mjs): import says "reduced from 516,960 to 99,516 triangles; the original is kept for export"; the STL has 99,516 triangles (4,975,884 bytes) and the line "sphere_517k.stl was changed after import…". Nothing was changed.
- Refutation try with a mesh that is not symmetrical (v15b.mjs, verify/lump_517k.stl, 516,960 triangles): import reduced it to 82,094; the STL has 516,960 triangles (25,848,084 bytes), "with the original triangles of lump_517k.stl, not the simplified ones". So the promise is kept in general; it fails for a sphere (both of the first tester's files were spheres).
- Cause: app/src/compiler/meshkeep.ts:107-110 (`placings`). The search pairs corners of the copy that are as far from the middle as the body's farthest two and gives up after 4,000 tries (`if (++tried > 4000 …) return out`). On a ball thousands of corners are equally far (3,116 of 49,760 within tolerance), so the tries run out before the right pair is met and it returns none; app/src/interaction/originalmesh.ts:32-33 then finds no copy and app/src/interaction/exportfile.ts:50-52 says the body was changed. Run in node on the same mesh: `placings(copy, copy)` gives 0 for the sphere, 1 (the identity) for the lump.
- Fix: in `placings`, try the copy as it stands (no turn) before the search. On a scratch copy of the file (verify/patched/meshkeep.ts) the sphere then gives 1 placing, the identity. A ball that a step has turned is still not found (the message is then still untrue); that needs the search itself changed.
- Tests: app/test/meshkeep.test.ts (lines 30-59) covers `placings` and `originalFor`; the added placing is one the search already finds for those cases and is not listed twice, so no assertion changes.
- Aside: the limit in the code is 500,000 triangles (importfile.ts:29) yet both meshes were reduced to under 100,000, because `decimate` goes on past its target while a collapse costs nothing (meshrepair.ts, "past the target the reduction goes on while it costs nothing"). As written; the import line states the real count.

## Not re-tested (class only)
- files-03 blank page after reload: owner-decision. `in_3175` answer 10: "do nothing, we like blank".
- files-05 "Backup lost connection to server…": owner-decision. The wording is the owner's own (`in_3019`, docs/human-input.md:12501).
- files-09 backup zip cannot be opened: larger-work (a restore from zip is a feature; `dec_backup`, provisional, describes only the way out).
- files-10 long name pushes Recents off screen: fix-obvious in kind (clip the name in `projectLine`, main.ts:3685-3688); not re-run.
- files-11 look-alike rows in Recents: owner-decision (`in_3175` answer 11 "nothing for now" on renaming; thumbnails are a product choice).
- files-12 redo not kept over a reload: owner-decision / idea.
- files-13 meshes with duplicate or stray triangles refused: owner-decision. `dec_import_mesh` (accepted): a mesh that is not closed or has an edge of more than two triangles "is refused with the counts and what to do".
- files-14 wording slips: not-retested; (a) capital first letter of a file name and (b) "cut short" for a PNG named .stl are small defects, the rest polish.
- files-16 file doctor ends silently, three names: owner-decision.
- files-17 privacy notes: owner-decision.
- files-18 reload in the middle of a step: not-a-bug.
- files-19 smaller things: owner-decision / idea.
