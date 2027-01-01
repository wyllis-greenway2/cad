# Fixes of group `files` (2027-01-01, on the owner's go-ahead `in_4148`)

Working copy: /tmp/claude-0/s/782312896254/scratchpad/fix (nothing committed). Checks run: `npm run typecheck` (clean), `python3 tools/check_i18n.py`
(OK: 7557 texts in 21 languages; no text a person reads was added or changed), and the original steps in the real page at http://localhost:5174/
(mouse, keyboard, real file chooser and downloads). No test was run. Scripts, outputs and pictures: /tmp/claude-0/s/782312896254/scratchpad/t/fixes/files/
(`lib.mjs`/`h.mjs` are the testers' drivers pointed at port 5174; `files.diff` is the diff of my files; `main-part.diff` my two lines of `main.ts`,
which other fixers edit too).

## files-02 (negative cursor) and files-07 (raw program error): fixed, one repair
- What was wrong: a project file whose "cursor" number was below 0 made the app wait for ever ("Working the model out…") and lose its kernel; a file with
  a `null` among its commands was refused with the program's own words ("Cannot read properties of null (reading 'mateNames')").
- What was changed: `app/src/operation/file.ts`, `readProject` (the one place both `fromTextSteps` and `fromSnapshots` read a file through): a cursor
  that is not 0 or more, or a command (also one inside a batch) that is not an object, is refused as "this project file is damaged" (the existing
  sentence). New small helper `wholeCommands` beside it. The endless loops themselves (`history.ts:449` and `:530`, `while (cur.cursor > cursor) cur = undo(cur)`)
  are left as they are: the file is their only outside source of a cursor.
- Checked (`f02.mjs`, fresh page each): `cursor_neg.cad.json`: message "This project file is damaged" within 6 s, `__cad.opening` 0; a box drawn after it:
  2 steps, volume 9000 (30 x 20 x 15), so the kernel lives. `commands_null_items.cad.json`: "This project file is damaged", nothing after it.
  Neighbours: `cursor_2.cad.json` opens at cursor 2 of 6 (volume 16000) as before; `cursor_big.cad.json` says "does not replay: the replay and the file
  do not agree" as before; a good file (`dl/project__model.cad.json`) opens, 2 steps, volume 16000. No console errors.
- Tests: added to `app/test/file.test.ts`: "[in_4148] a cursor below 0, or a command that is no object, is a damaged file said plainly ..." (not run).
  No existing assertion changed.
- Left for the owner: files-08 (nonsense numbers inside a command open as fine) is not touched: a check of every command's values is larger work.

## files-04 (storage full: nothing after the colon): fixed (the empty reason only)
- What was wrong: when the browser's storage was full the bar read "This project could not be kept in the browser: " with no reason.
- What was changed: `app/src/platform/store.ts`, `put` of `openBrowserStore`: when the error has no message its name is given (`e.message || e.name`).
- Checked (`f04.mjs idb`, quota set to the usage through the browser's own developer protocol): bar now reads "This project could not be kept in the
  browser: QuotaExceededError"; the rest as before (menu "Autosave offline", after a reload "Work from last time was not kept in a project … Restore it?").
- Tests: none (nothing in `app/test` covers `openBrowserStore`; it needs a browser's IndexedDB).
- Left for the owner: "QuotaExceededError" is the browser's word, not a plain one. A sentence such as "the browser's storage is full" and a Save
  button on that bar are new text for every language file and a design choice.

## files-06 (inch STEP labelled millimetres): fixed
- What was wrong: the import dialog of a STEP file in inches said "As the file says: millimetres" (the size came in right; the label was wrong, and a
  person who then chose "Inches" or "Millimetres" by hand got a body scaled by the wrong factor, because the same reading is used for that).
- What was changed: `app/src/interaction/importunits.ts`, `stepUnits`: the inch conversion unit is looked for first (every inch file also has a
  millimetre line, the base its inch is stated in, and that line was found first).
- Checked (`f06.mjs`): `dl3/inch.step`: "As the file says: inches" (picture `f06-dialog.png`), imported 40 x 20 x 20 mm, volume 15762.12 (as before).
  The same file with "Inches" chosen by hand: the same 40 x 20 x 20; with "Millimetres": 1.5748 x 0.7874 x 0.7874, "scaled by 0.03937…" (its numbers
  read as millimetres: right). `dl3/model.step`, `MODEL.STP`, `crlf.step`: millimetres; `metres.step`: metres, as before.
- Tests: none added (no test file covers `importunits.ts`; not run, so I kept to the page check).
- Left for the owner: a STEP file that defines an inch unit but states its lengths in millimetres (two unit contexts in one file; rare) would now be
  labelled inches. Reading which unit the geometry's context names is a larger parse.

## files-10 (long project name pushes Recents off the screen): fixed
- What was wrong: a project with a very long name made the Recents list as wide as the name, so "‹ Back" and the other rows left the window.
- What was changed: `app/src/main.ts`, `projectLine` in `projectsList`: the name is cut to 40 characters with "…" by the existing `clipName`
  (`interaction/panels.ts`, now imported in `main.ts`). The stored name, the History title and the delete question are untouched.
- Checked (`f10.mjs`, 1280 x 800): three projects, one with a 240-character name: its row reads "nnnn…(39)… · 6 steps · just now" (61 characters), the
  panel spans x 742 to 1241, "‹ Back", the other rows and both trash cans are inside the window (picture `f10-recents.png`). Short names are shown whole.
- Tests: none (the list is built inside `main.ts`; `clipName` itself is unchanged).

## files-15 (big ball: "the original is kept for export", but the reduced mesh was exported): fixed for a ball that was not turned
- What was wrong: a ball-shaped mesh reduced on import was exported with its reduced triangles and the line "was changed after import", though nothing
  had been changed.
- What was changed: `app/src/compiler/meshkeep.ts`, `placings`: the copy as it came (only moved or evenly scaled, no turn) is tried before the search,
  which on a ball runs out of its 4,000 tries. The search still runs after it and still finds the other ways; the same way is not listed twice.
- Checked (`f15.mjs`): `sphere_517k.stl`: import "reduced from 516,960 to 99,516 triangles; the original is kept for export"; Save as STL: "516,960
  triangles, 50 × 50 × 50 mm, 25.8 MB; with the original triangles of sphere_517k.stl, not the simplified ones", file 25,848,084 bytes, 516,960
  triangles (before: 99,516). Neighbour `verify/lump_517k.stl` (not symmetrical): still 516,960 triangles with the original, as before.
  (Two runs of the lump were spoilt by the page reloading under the script while other fixers saved files; the third ran through.)
- Tests: added to `app/test/meshkeep.test.ts`: "[in_4148] a copy that stands as it came, or only moved and evenly scaled, is found first ..." (not run).
  It checks the new first placing on a cube; a ball big enough to run the search out is too large for a unit test. No existing assertion changed
  (a placing the search already finds is not listed twice, so the counts of the tetrahedron cases stay 1).
- Left for the owner: (1) a ball that a step has turned (Move with a rotation, a pattern) is still not found, and the export still says it "was changed
  after import": that needs the search itself changed. (2) Where the search runs out, the only way known is now "as it came"; for a copy that is
  exactly symmetrical while its original is not, and a body turned onto itself, the which-way-round check has less to go on than it would with a full
  search. I hold that for not reachable in practice (a reduced mesh is not exactly symmetrical), but it is a changed edge.

## The diff
See `/tmp/claude-0/s/782312896254/scratchpad/t/fixes/files/files.diff` (copied below) and `main-part.diff`.

```diff
diff --git a/app/src/compiler/meshkeep.ts b/app/src/compiler/meshkeep.ts
index b54cf9bc..c812b717 100644
--- a/app/src/compiler/meshkeep.ts
+++ b/app/src/compiler/meshkeep.ts
@@ -102,6 +102,8 @@ export function placings(copy: Mesh, body: Body): Placing[] {
   const firsts = rs.filter((r) => like(len(r), len(b1)));
   const seconds = rs.filter((r) => like(len(r), len(b2)));
   const fb = frame(b1, b2), out: Placing[] = [];
+  const same: Placing = { from: a.middle, to: b.middle, scale, R: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], mirrored: false }; // (as it came, or only moved and evenly scaled: tried first, so a ball, where the search runs out of tries, is still found, `in_4148`)
+  if (corners.every((q) => near(unplaced(same, q)))) out.push(same);
   let tried = 0;
   for (const r1 of firsts) for (const r2 of seconds) {
     if (!like(len(sub(r1, r2)), len(sub(b1, b2)))) continue;
diff --git a/app/src/interaction/importunits.ts b/app/src/interaction/importunits.ts
index 4d2bbbfa..29b4c418 100644
--- a/app/src/interaction/importunits.ts
+++ b/app/src/interaction/importunits.ts
@@ -7,9 +7,9 @@ const HEAD = 400_000; // (the units stand near the top of every file that has th
 const latin = (b: Uint8Array): string => new TextDecoder("latin1").decode(b.subarray(0, HEAD));
 
 function stepUnits(t: string): Unit | null {
+  if (/CONVERSION_BASED_UNIT\(\s*'(INCH|IN)'/i.test(t)) return "in"; // (first: an inch file also has a millimetre line, the base its inch is stated in, `in_4148`)
   const m = /LENGTH_UNIT\(\)[^;]*?SI_UNIT\(\s*(\.(MILLI|CENTI|KILO|MICRO)\.|\$)\s*,\s*\.METRE\.\s*\)/i.exec(t);
   if (m) return m[2]?.toUpperCase() === "MILLI" ? "mm" : m[2]?.toUpperCase() === "CENTI" ? "cm" : m[2] ? null : "m";
-  if (/CONVERSION_BASED_UNIT\(\s*'(INCH|IN)'/i.test(t)) return "in";
   return null;
 }
 /** The units flag of an IGES global section (its 14th parameter): 1 inches, 2 millimetres, 6 metres, 10 centimetres. */
diff --git a/app/src/operation/file.ts b/app/src/operation/file.ts
index a90e3152..d3c8063c 100644
--- a/app/src/operation/file.ts
+++ b/app/src/operation/file.ts
@@ -56,6 +56,9 @@ const orderOf = (f: Partial<ProjectFile>): { order?: number[] } => {
 /** The `failed` of a file, when it is a list (an entry that is no place in the list of commands names none). */
 const failedOf = (f: Partial<ProjectFile>): { failed?: ReadonlySet<number> } => (Array.isArray(f.failed) ? { failed: new Set(f.failed) } : {});
 
+/** Every command of the list is an object, and so is every command inside a batch (`in_4148`). */
+const wholeCommands = (cs: readonly unknown[]): boolean => cs.every((c) => { if (!c || typeof c !== "object") return false; const inner = (c as { commands?: unknown }).commands; return !Array.isArray(inner) || wholeCommands(inner); });
+
 /** The project's text read: its base, its commands and where the cursor stands; or why it is not a project. */
 function readProject(text: string): Result<{ base: Scene; commands: Command[]; cursor: number; order?: number[]; failed?: ReadonlySet<number> }> {
   let j: unknown;
@@ -68,6 +71,7 @@ function readProject(text: string): Result<{ base: Scene; commands: Command[]; c
   if (!f || f.format !== "cad-project") return err("this is not a project file");
   if (f.version !== 1) return err(`this project file is from a newer version (${String(f.version)})`);
   if (!f.base || !Array.isArray(f.commands) || typeof f.cursor !== "number") return err("this project file is damaged");
+  if (!(f.cursor >= 0) || !wholeCommands(f.commands)) return err("this project file is damaged"); // (a cursor below 0 would be undone towards for ever, and a command that is no object gave the program's own error text: `in_4148`)
   try {
     const read = f.linkMark === LINK_MARK ? { base: f.base, commands: f.commands } : beforeLink(f.base, f.commands);
     return ok({ base: fromJSON(read.base), commands: read.commands, cursor: f.cursor, ...orderOf(f), ...failedOf(f) });
diff --git a/app/src/platform/store.ts b/app/src/platform/store.ts
index efe9dbaa..54d8645d 100644
--- a/app/src/platform/store.ts
+++ b/app/src/platform/store.ts
@@ -42,7 +42,7 @@ export function openBrowserStore(): ProjectStore | null {
         const row: Row = { id, name: info.name, rev: (was?.rev ?? 0) + 1, changedAt: info.at ?? Date.now(), steps: info.steps, ...(info.remoteRev !== undefined ? { remoteRev: info.remoteRev } : {}), ...(info.pending ? { pending: true } : {}), text };
         await run("readwrite", (s) => s.put(row));
         return { ok: true, meta: metaOf(row) };
-      } catch (e) { return { ok: false, kind: "refused", error: e instanceof Error ? e.message : String(e) }; }
+      } catch (e) { return { ok: false, kind: "refused", error: e instanceof Error ? e.message || e.name : String(e) }; } // (a full store's error has no message, only its name: `in_4148`)
     },
     async remove(id) { try { await run("readwrite", (s) => s.delete(id)); } catch { /* (nothing to take away) */ } },
   };
diff --git a/app/test/file.test.ts b/app/test/file.test.ts
index 789e6829..7970f127 100644
--- a/app/test/file.test.ts
+++ b/app/test/file.test.ts
@@ -62,6 +62,14 @@ test("a file that is not ours, damaged, or from a newer version is refused with
   assert.match(bad(JSON.stringify(j)), /does not replay/);
 });
 
+test("[in_4148] a cursor below 0, or a command that is no object, is a damaged file said plainly (not a wait without end, not the program's own error)", () => {
+  const bad = (text: string) => { const r = openSession(kernel, text); assert.equal(r.ok, false); return r.ok ? "" : r.error; };
+  const file = (change: (j: { commands: unknown[]; cursor: number }) => void) => { const j = JSON.parse(saveText(project().s)); change(j); return JSON.stringify(j); };
+  assert.match(bad(file((j) => { j.cursor = -5; })), /damaged$/);
+  assert.match(bad(file((j) => { j.commands = [null, 1, "x", ...j.commands]; })), /damaged$/);
+  assert.match(bad(file((j) => { j.commands = [{ type: "batch", commands: [null] }, ...j.commands]; })), /damaged$/);
+});
+
 test("[in_3057] a file saved now carries the link mark; a file from before it reads each unmarked extrusion as not linked", () => {
   const { s } = project();
   const j = JSON.parse(saveText(s));
diff --git a/app/test/meshkeep.test.ts b/app/test/meshkeep.test.ts
index 89fa5ad5..322153e3 100644
--- a/app/test/meshkeep.test.ts
+++ b/app/test/meshkeep.test.ts
@@ -36,6 +36,14 @@ test("a copy moved, turned, scaled or mirrored is found and the original follows
   }
 });
 
+test("[in_4148] a copy that stands as it came, or only moved and evenly scaled, is found first, before the search (a ball runs the search out of tries)", () => {
+  for (const body of [cube, mapped(cube, (x, y, z) => [x * 3 + 7, y * 3, z * 3 - 2])]) {
+    const first = placings(cube, body)[0]!;
+    assert.equal(first.mirrored, false);
+    first.R.forEach((row, i) => row.forEach((x, j) => assert.equal(x, i === j ? 1 : 0)));
+  }
+});
+
 test("a changed body is not the copy", () => {
   assert.equal(placings(tet, mapped(tet, (x, y, z) => [x, y, z === 5 ? 5.01 : z])).length, 0);
   assert.equal(placings(tet, mapped(tet, (x, y, z) => [x * 2, y, z])).length, 0);
@@ -231 +231 @@ import { goneLines, goneBodies, changeWords } from "./interaction/undoghost.ts";
-import { stepLabel as stepLabelOf, stepsBehind, rowsBroken, rowsUnsure, bodiesOfStep } from "./interaction/panels.ts";
+import { stepLabel as stepLabelOf, stepsBehind, rowsBroken, rowsUnsure, bodiesOfStep, clipName } from "./interaction/panels.ts";
@@ -3688 +3697 @@ async function projectsList(mode: "open" | "delete" = "open") {
-    return { label: `${here}${m.name} · ${steps} · ${when}${waiting}` };
+    return { label: `${here}${clipName(m.name, 40)} · ${steps} · ${when}${waiting}` }; // (a long name cut with "…": the list grew as wide as the name and left the window, `in_4148`)
```

## Review (second pair of eyes, 2027-01-01)

Read: the diff of the fixer's files, the callers (`fromTextSteps`, `fromSettled`, `replayText`; `projects.ts:58`; `transfer.ts:228-235`; `originalmesh.ts`
`originalFor`), `dec_import_mesh` (lines 24-27) and the two added tests. Checks: `npm run typecheck` clean, `python3 tools/check_i18n.py` OK (7557 texts,
21 languages; no text a person reads was added or changed, so `check_words` had nothing to read). No test was run. Page checks at port 5174, my own
scripts and outputs: /tmp/claude-0/s/782312896254/scratchpad/t/fixes/files/review/ (`r02.mjs`, `r04.mjs`, `r06.mjs`, `r10.mjs`, `r15.mjs`, inputs in `in/`).

- **files-02: kept.** Every way a file is read goes through `readProject` (also the kernel thread's replay and the reading of a replay's answer), so the
  endless undo cannot be reached from a file any more. Seen: cursor -5, -1 and -0.5 each say "This project file is damaged" within 6 s, `opening` 0, and a
  box drawn after it has volume 9000. Neighbours: cursor 0 opens (2 steps, all undone), cursor 1 opens at 1, `cursor_2` opens at 2 of 6 (volume 16000),
  `cursor_big` says "does not replay: the replay and the file do not agree", the good file opens (16000), a file without the link mark opens (16000).
- **files-07: kept.** `null`, a number, a text or an empty list in place of a command, and a `null` inside a batch, each say "This project file is damaged"
  with nothing of the program's own words; a box drawn after it: 9000. Neighbour: a good file whose two commands are put inside one batch still opens
  (1 step, volume 16000), so a sound batch is not refused. The added test asserts only new cases; no assertion was changed.
- **files-04: kept.** Bar: "This project could not be kept in the browser: QuotaExceededError". Neighbours: with room given back, the next step is kept
  (one row in the store, 3 steps, menu says "Saved", bar gone); with no shortage there is no bar and the project is kept as before. An error that has a
  message still shows its message (the name is used only when the message is empty).
- **files-06: kept.** `inch.step`: "As the file says: inches", 40 x 20 x 20, volume 15762.12; with Inches by hand the same; with Millimetres 1.5748 x
  0.7874 x 0.7874. Neighbours: the unit written `( 'inch'` (small letters, a space) is read as inches; a millimetre file, and the same file with a
  DEGREE conversion unit added, say millimetres (11827.43); a centimetre file says centimetres (ten times the size); `metres.step` says metres.
  The fixer's open edge stands: a file that defines an inch unit but states its lengths in millimetres would be labelled inches (its size by default is
  still right; only a unit chosen by hand would scale wrongly).
- **files-10: corrected.** The cut itself is right (a 240-character name, 60 Chinese characters, 41 letters: each row is name 39 + "…", all rows, Back and
  trash cans inside the 1280 window; a 40-letter name and a short one are whole; choosing a row opens that project, whose full name is still the title).
  Fault found: a name with an emoji at the cut (38 letters then 🚀) was cut through the middle of the emoji and showed a broken sign before "…".
  What I changed: `app/src/interaction/panels.ts`, `clipName`: a first half of such a sign left at the end of the cut is dropped
  (`.replace(/[\ud800-\udbff]$/, "")`, comment cites `in_4148`). The helper's two other users (the "Edit …" buttons of `frame.ts`) gain the same and
  nothing else changes for them. Seen after it: the row reads "aaaa…a…" with no broken sign. Not changed: the list is still as wide as its longest row
  (40 wide characters make it 730 px), which a narrow phone window may not hold; that is the list's layout, not this repair.
- **files-15: kept.** The new first placing passes the same test as every placing of the search (every corner of the body is a corner of the copy,
  volume and area agree), so a changed body cannot pass by it; where the search does not run out the set of placings is the same as before (only
  the order: "as it came" first, which `originalFor` reads the same way). This agrees with `dec_import_mesh` ("Where no step of the model turns a
  body, it is taken as it came"). Seen: `sphere_517k.stl` exports 516,960 triangles, 25,848,084 bytes, "with the original triangles". Neighbours:
  the ball moved 5 mm with Move (so a turning step is in the model): 516,960 triangles and the file's box is x -20..30 (the original followed the move);
  after Undo: x -25..25 again; the lump the same three ways (516,960 each, box moved by 5 and back); a small ball that was not reduced exports its 2,208
  triangles with no word about originals. The fixer's two open edges stand as written (a ball turned by a step is still called changed; where the search
  runs out, a copy exactly symmetrical with an original that is not, turned onto itself, could not be told apart: not reachable with a reduced mesh in
  practice).

Final list of changed files for this group: `app/src/operation/file.ts`, `app/src/platform/store.ts`, `app/src/interaction/importunits.ts`,
`app/src/main.ts` (two lines), `app/src/compiler/meshkeep.ts`, `app/src/interaction/panels.ts` (reviewer, one line), `app/test/file.test.ts`,
`app/test/meshkeep.test.ts`. Nothing reverted. Nothing committed.
