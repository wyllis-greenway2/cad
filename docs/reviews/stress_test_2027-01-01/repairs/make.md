# Fixes, group `make` (on the spot, `in_4151`)

Working copy: /tmp/claude-0/s/782312896254/scratchpad/fix (nothing committed). Checks run: `npm run typecheck` (clean), `python3 tools/check_i18n.py` (OK, 7557 texts in 21 languages), `python3 tools/check_words.py` (OK). No test was run. No new text for a person was written: every message used is already in `app/src/locales/`.
Page scripts (port 5174, mouse and keys only): /tmp/claude-0/s/782312896254/scratchpad/t/fixes/make/ (`c03.mjs`, `c18.mjs`, `c18b.mjs`, `c10.mjs`, `c06.mjs`, driver `lib.mjs` + `my.mjs`). The whole diff of the files only this group touched: /tmp/claude-0/s/782312896254/scratchpad/t/fixes/make/make.diff.

## make-03: fixed
- What was wrong: a note in a script the PDF has no font for (Arabic, Hebrew, emoji) was written as "?" and the message still said only "saved the drawing as a PDF".
- Changed: `app/src/interaction/drawings.ts`, `drawingPdf`: `short` is now also true when a word of the sheet can be written by no font at hand after the fonts were fetched. `exportDrawings` then says the existing, already translated sentence "saved the PDF, but its font was not fetched: some words are English or ?". The PDF itself is as before.
```diff
diff --git a/app/src/interaction/drawings.ts b/app/src/interaction/drawings.ts
index 23c06db6..6ac39ec7 100644
--- a/app/src/interaction/drawings.ts
+++ b/app/src/interaction/drawings.ts
@@ -299 +299 @@ function pdfOpsOf(d: Drawing, lines: Record<string, ViewPieces>, no: [number, nu
-/** The PDF of the sheets. The fonts its words need beyond the ones at hand are fetched first (`in_3342`); where that fails the file is still made, and `short` says so. */
+/** The PDF of the sheets. The fonts its words need beyond the ones at hand are fetched first (`in_3342`); where that fails, or a word is in a script none of them has, the file is still made, and `short` says so. */
@@ -304 +304,2 @@ export async function drawingPdf(pages: readonly { d: Drawing; lines: Record<str
-  return { bytes: pdfOf(pages.map((q) => ({ size: sheetMm(q.d), ops: pdfOpsOf(q.d, q.lines, q.no, shaper).ops })), title, shaper), short: failed };
+  const unwritten = [...words].some((w) => !pdfCanWrite(w, shaper)); // (a word no font at hand can write, as a note in Arabic or an emoji: it comes out as "?", and that is said, `in_4151`)
+  return { bytes: pdfOf(pages.map((q) => ({ size: sheetMm(q.d), ops: pdfOpsOf(q.d, q.lines, q.no, shaper).ops })), title, shaper), short: failed || unwritten };
```
- Checked (`c03.mjs`, fresh page, Front view, notes typed by keys): Arabic note: message "saved the PDF, but its font was not fetched: some words are English or ?" (before: "saved the drawing as a PDF"), pdftotext `?????`; emoji note: same message, `smile ? end`; with a Japanese note added the message stays (the Arabic is still "?"). A sheet with only Latin text is not touched by this path (`words` is empty, so `unwritten` is false); the existing test of Japanese with fonts (`pdfscripts.test.ts:29-35`, `good.short === false`) still holds by reading: the shaper can write every word there.
- Tests: none added (a unit test needs a Drawing with a note and the font files; the existing assertions in `app/test/pdfscripts.test.ts` need no change). Not run.
- Left for the owner: the sentence says "its font was not fetched", which is only roughly the reason here (there is no font for the script at all). A sentence of its own ("some letters have no font in the PDF and are written as ?") needs a new text in 21 languages: his call. Writing Arabic or emoji properly in the PDF is larger work (`dec_languages` lists right-to-left as a known limit).

## make-06: fixed
- What was wrong: in the Drawings panel, Text size and Line weight kept showing a refused entry (0, abc, 9999) while the sheet kept the old size, and "14,4" with a decimal comma was refused.
- Changed:
  - `app/src/ui/drawingbox.ts`, the text row of `createDrawingBox`: the box remembers what the sheet has and goes back to it when it is left (while the person is still in the box after Enter, the refused text stays to be corrected).
  - `app/src/interaction/drawingtools.ts`, `panelChange` (`inkText`, `inkLine`): the number is read with `typedNumber` (decimal comma, as every number box, `dec_typed_numbers_are_read`) instead of `Number`.
```diff
diff --git a/app/src/interaction/drawingtools.ts b/app/src/interaction/drawingtools.ts
index c16efd6d..bd94897c 100644
--- a/app/src/interaction/drawingtools.ts
+++ b/app/src/interaction/drawingtools.ts
@@ -7 +7 @@ import type { Scene } from "../operation/scene.ts";
-import { withMark } from "../shared/numbers.ts";
+import { withMark, typedNumber } from "../shared/numbers.ts";
@@ -72 +72 @@ export function panelChange(scene: Scene, d: Drawing, selected: string | null, i
-      const pt = Number(text.replace(/\s*(pt|points?)\s*$/i, "")), [lo, hi] = id === "inkText" ? [4, 72] : [0.2, 8];
+      const pt = typedNumber(text.replace(/\s*(pt|points?)\s*$/i, "").trim()) ?? NaN/* (a decimal comma is read, as in every number box, `dec_typed_numbers_are_read`, `in_4151`) */, [lo, hi] = id === "inkText" ? [4, 72] : [0.2, 8];
diff --git a/app/src/ui/drawingbox.ts b/app/src/ui/drawingbox.ts
index 434661cc..7689c3fd 100644
--- a/app/src/ui/drawingbox.ts
+++ b/app/src/ui/drawingbox.ts
@@ -51 +51,3 @@ export function createDrawingBox(host: HTMLElement, h: DrawingBoxHandlers) {
-      setters.push((n) => { if (n.kind === "text" && document.activeElement !== input) input.value = n.value; });
+      let held = r.value; // (what the sheet has: a refused text does not stay in the box once it is left, or box and sheet would disagree, `in_4151`)
+      input.addEventListener("blur", () => { input.value = held; });
+      setters.push((n) => { if (n.kind === "text") { held = n.value; if (document.activeElement !== input) input.value = n.value; } });
```
- Checked (`c06.mjs`): Text size 14.4 at the start. 0, -5, abc, 9999 then Tab: refused with the same message, box reads 14.4 again. The same then Enter: the box keeps the typed text while focused, and reads 14.4 once left. "14,4" Enter: no message, 14.4. "12" Tab: 12. "10 pt" Enter: 10. Line weight: abc refused and back to 1.42; "0,7": 0.7; 99 refused, back to 0.7. These two rows are the only `text` rows of that panel (`data-field` list: inkText, inkLine), so nothing else gets the new blur.
- Tests: added `[in_4151] a sheet's text size in points is read with a decimal comma...` in `app/test/lengthformats.test.ts` (not run).
- Note: `typedNumber` also reads a sum ("10+2"), as the other number boxes do.

## make-10: fixed
- What was wrong: after a feature on another face (one fastener hole), Fabricate > "Laser cut…" was dimmed and said "draw something, or select a sketch first", though something was drawn; the real reason (the drawing lies on 2 planes) was thrown away.
- Changed: `app/src/interaction/appmenu.ts`, `fabricateRows`: takes an optional `laserWhy`; `app/src/main.ts`, `fabricateList`: asks `sketchPieces` (the same question `canExportFlat` asked) and passes its own reason to the dimmed row. The import of `canExportFlat` in main.ts became `sketchPieces` (it was used only there in main.ts; `transfer.ts` still uses `canExportFlat`).
```diff
diff --git a/app/src/interaction/appmenu.ts b/app/src/interaction/appmenu.ts
index 57626911..2c512d2e 100644
--- a/app/src/interaction/appmenu.ts
+++ b/app/src/interaction/appmenu.ts
@@ -32 +32 @@ export const scanRows = (can: { video?: boolean } = {}): AppRow[] => [
-export const fabricateRows = (can: { laser?: boolean; laserLayers?: boolean; laserTable?: boolean } = {}, clearance = 0): AppRow[] => [
+export const fabricateRows = (can: { laser?: boolean; /** why not, when the drawing says it itself (as "on 2 planes"), `in_4151` */ laserWhy?: string; laserLayers?: boolean; laserTable?: boolean } = {}, clearance = 0): AppRow[] => [
@@ -34 +34 @@ export const fabricateRows = (can: { laser?: boolean; laserLayers?: boolean; las
-  { id: "laser", label: "Laser cut…", enabled: can.laser ?? true, why: "draw something, or select a sketch first" },
+  { id: "laser", label: "Laser cut…", enabled: can.laser ?? true, why: can.laserWhy ?? "draw something, or select a sketch first" },
--- a/app/src/main.ts
+++ b/app/src/main.ts
@@ -31 +31 @@ import { iconKey } from "./ui/icons.ts";
-import { canExportFlat } from "./interaction/exportsketch.ts";
+import { sketchPieces } from "./interaction/exportsketch.ts";
@@ -613 +621 @@ const settingsPage = createSettings(document.body, () => ({ language: language.c
-const fabricateList = () => fabricateRows({ laser: canExportFlat(state.session), laserLayers: !whyNoLayers(state.session), laserTable: parseLibrary(webStore.get("cad.library")).library.settings.length > 0 }, scene(state.session).clearance ?? 0);
+const fabricateList = () => fabricateRows({ ...((flat) => (flat.ok ? { laser: true } : { laser: false, laserWhy: flat.error }))(sketchPieces(scene(state.session), state.session.click.selection))/* (the dimmed row gives the drawing's own reason, not "draw something" when something is drawn, `in_4151`) */, laserLayers: !whyNoLayers(state.session), laserTable: parseLibrary(webStore.get("cad.library")).library.settings.length > 0 }, scene(state.session).clearance ?? 0);
```
- Checked (`c10.mjs`, `?demo=box`): untouched box, nothing selected: the dialog opens and a file is made (4 cut moves) as before. After one M6 clearance hole in the top face (volume 15434.513), nothing selected: the row now says "The drawing is on 2 planes: select the sketch to export (a figure, its lines, or its plane)". Top face selected: works, 43 cut moves. Empty model (`c06.mjs`, first part): the row says "nothing to export yet: draw something, or select a sketch or a flat face of a body" (the reason Save in 3D already gives; before: "draw something, or select a sketch first"). All these sentences were already in the locale files (the one with a number as a `{0}` pattern, which the page translates when it is shown).
- Tests: `app/test/laserapp.test.ts`: the existing assertion (no `laserWhy`: the old sentence) holds unchanged; one line added for `laserWhy` (not run).
- Left for the owner: the 2-planes sentence does not say "or select the flat face to cut", which is what helps a laser user here; that is a change of a translated text.

## make-18: fixed
- What was wrong: with Length format "Fractional inches" the gear box (and every model or solid panel) showed its sizes rounded to 1/16" (Module 0", Thickness 1/8"), against `dec_length_formats` ("a box that is read back is never in fractions"), so typing the shown 1/8" changed a 3 mm gear to 3.175 mm.
- Changed: `app/src/interaction/entry.ts`, `inUnits`: the fields of a panel are written with `lengthBoxText` (decimal inches) and the unit's name ("in"); a bubble that follows the pointer is as before.
```diff
diff --git a/app/src/interaction/entry.ts b/app/src/interaction/entry.ts
index 57083a4f..0767f091 100644
--- a/app/src/interaction/entry.ts
+++ b/app/src/interaction/entry.ts
@@ -6 +6 @@ import { typedNumber, roundedText, angleText } from "../shared/numbers.ts";
-import { typedLength, lengthText, lengthWithUnit, unitAfter, units, liveLength } from "../shared/units.ts";
+import { typedLength, lengthText, lengthBoxText, lengthWithUnit, unitAfter, unitName, units, liveLength } from "../shared/units.ts";
@@ -334,0 +335 @@ export function inUnits<T extends Entry | null>(e: T): T {
+  const box = !!e.panel; // (the boxes of a panel are read back: never in fractions but in decimal inches, with the unit's name, `dec_length_formats`; Module read 0" and a retyped 1/8" changed the gear, `in_4151`)
@@ -339 +340 @@ export function inUnits<T extends Entry | null>(e: T): T {
-    return { ...f, ...(f.typed || f.value === "" || !Number.isFinite(n) ? {} : { value: lengthText(n) }), unit: unitAfter(u) };
+    return { ...f, ...(f.typed || f.value === "" || !Number.isFinite(n) ? {} : { value: box ? lengthBoxText(n) : lengthText(n) }), unit: box ? unitName(u) : unitAfter(u) };
@@ -341 +342 @@ export function inUnits<T extends Entry | null>(e: T): T {
-  return { ...e, fields, unit: unitAfter(e.unit) } as T;
+  return { ...e, fields, unit: box ? unitName(e.unit) : unitAfter(e.unit) } as T;
```
- Checked (`c18.mjs`, `c18b.mjs`, screenshot `c18_box.png`; Settings > Length format > Fractional inches; Models > Gears > Spur gear): the box reads Module 0.0197 in, Backlash 0.0006 in, Thickness 0.1181, Bore 0.1378 (before: 0", 0", 1/8", 1/8"). Create: 11 x 11 x 3 mm, 200.03 mm3. Thickness 0.25 + Update: 6.35 mm thick, 423.40 mm3 (right). Typing 1/8" on purpose: 3.175 mm (right, that is what was typed). A rectangle's bubble in the same format still shows fractions (9/16", 7/16"). In decimal inches the panel text differs from before only when Decimals is set below Standard (then the box keeps 4 places, as the decision asks).
- Tests: added `in fractional inches the gear box stays decimal inches...` in `app/test/gearbox.test.ts` (not run). The other callers' tests (`unitsboxes`, `unitssaid`, `units`, `decimals`, `cams`) run in decimal inches at Standard and are not changed by this.
- Left for the owner (not part of this repair, seen while checking):
  - Retyping the shown 0.1181 still offers Update and makes the gear 2.9997 mm thick (0.1181 in is not exactly 3 mm). That is the same in plain decimal inches today: four places cannot hold 3 mm. Showing more places in a read-back box, or not counting a retyped shown value as a change, is a design choice.
  - The Module hint's list of common sizes is still written in the fraction format ("... 0.0591, 1/16", 1/8", 1/8", 3/16", 3/16"", from `unitsSaid` in `app/src/shared/units.ts`): wrong-looking, and a change of what a person reads.

## Files changed by this group
- app/src/interaction/drawings.ts (make-03)
- app/src/ui/drawingbox.ts, app/src/interaction/drawingtools.ts (make-06)
- app/src/interaction/appmenu.ts, app/src/main.ts (import line and `fabricateList` only) (make-10)
- app/src/interaction/entry.ts (make-18)
- tests, not run: app/test/lengthformats.test.ts, app/test/laserapp.test.ts, app/test/gearbox.test.ts

## Review
Reviewer of group `make`. Read the diff of the six source files and three test files, the callers (`exportDrawings`, `drawingPanel`/`createDrawingBox`, `fabricateList` and `transfer.ts`, every `followUnits` panel in `entry.ts`) and `dec_length_formats`. Read checks on the working copy: `npm run typecheck` clean, `check_i18n` OK (7557 texts, 21 languages), `check_words` OK. No test was run. I changed no source file: nothing corrected, nothing reverted. My page scripts (port 5174, mouse and keys): /tmp/claude-0/s/782312896254/scratchpad/t/fixes/make/review/ (`r03.mjs`, `r06.mjs`, `r10.mjs`, `r10de.mjs`, `r18.mjs`, `r18b.mjs`).

- **make-03: kept.** Diagnosis right (`short` was only ever "the fetch failed"). Seen: Arabic note: "saved the PDF, but its font was not fetched: some words are English or ?", text `?????`. Neighbours, all still "saved the drawing as a PDF": no note; a Latin note; plus a Japanese note; plus Greek and Cyrillic; the whole page in Japanese (title block in Japanese, fonts fetched). SVG of the sheet with the Arabic note: "saved the sheet as an SVG, in millimetres" (not touched). By reading: `drawingPdf` called with no `fonts` and a non-Latin word now answers `short: true` (before `false`); the only caller in `src` always passes fonts, and `pdfscripts.test.ts` passes fonts in both calls, so nothing asserted changes. The sentence's "font was not fetched" is loose for this case, as the fixer says: the owner's call.
- **make-06: kept.** Seen: 0, abc, 9999 refused with the message and the box back at 14.4 once left (after Enter the typed text stays while focused); "14,4" 14.4; 20; "10 pt" 10; 18.5; "1e1" 10 (as before); "6+6" 12 (new: a sum is read, as other number boxes); " 16 " 16; empty leaves the value. Line weight "0,7" 0.7, abc refused and back, 2. Ctrl+Z / Ctrl+Y move the boxes with the sheet (line 0.7 -> 1.42 -> 0.7). Clicking into another box commits a good value (22) and puts a bad one ("zz") back to 22. Escape in the box commits what was typed (7), as before the change. The two boxes are the panel's only `text` rows, so the new blur reaches nothing else.
- **make-10: kept.** `sketchPieces(scene(state.session), selection)` is the very question `canExportFlat` asked, so when the row is live or dimmed is unchanged; only the reason differs. Seen: demo box untouched: dialog opens; after one M6 hole, nothing selected: "the drawing is on 2 planes: select the sketch to export (a figure, its lines, or its plane)", no dialog; top face selected: dialog opens; empty model: "nothing to export yet: draw something, or select a sketch or a flat face of a body"; one rectangle drawn on an empty model: dialog opens; Laser layers… still says its own "select lines or a figure of the drawing first". In German the reason is shown translated ("Die Zeichnung liegt auf 2 Ebenen: …"), so the `{0}` pattern is met. The added test line only adds; the old assertion is unchanged.
- **make-18: kept.** Follows `dec_length_formats` ("A box that is read back is never in fractions"). Seen, gear box: Fractional inches: Module 0.0197 in, Backlash 0.0006, Thickness 0.1181, Bore 0.1378; Create 11 x 11 x 3 mm; Thickness "1/4" -> 6.35 mm and the box then reads 0.25; "5mm" -> 5 mm, box 0.1969. Feet and inches: the same decimal inches with "in". Decimal inches, Standard: same values as before. Decimal inches with Decimals 0: the boxes keep 4 places (this is the one change outside the fraction formats; it is what `boxText` and the decision ask). Millimetres: 0.5, 0.02, 3, 3.5, untouched. Solids > Box in Fractional: Width, Depth, Height in decimal inches with "in". A rectangle's bubble in Fractional still shows 7/16", 3/8". The existing bubble test in `decimals.test.ts` (no panel) is not on the changed path. Still open, as the fixer said: the Module hint's "Common:" list is in fractions in the fraction formats.

Tests (not run, read only): the new ones assert what the repairs do and weaken nothing; `textPoints` rounds to a tenth, so `=== 14.4` holds.
