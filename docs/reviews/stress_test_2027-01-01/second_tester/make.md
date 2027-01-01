# Second tester: area `make` (verification of FINDINGS.md)

All re-runs: fresh headless page per script, 1280x800, http://localhost:5173/ (`?demo=box` unless said), real mouse and keys only, state read through `window.__cad.snapshot()`.
Scripts, screenshots and downloaded files: /tmp/claude-0/s/782312896254/scratchpad/t/make/verify/ (they import the first tester's helper `../my.mjs`).
Nothing in the repository was edited; no test or check was run; the dev server was not touched.

Summary: 19 findings. Re-run 11 (confirmed 10, artefact 1), confirmed by reading the code 1, not re-tested 7.
Fix-obvious: make-03, make-10, make-18. Owner's decision: make-01, 04, 05, 08, 09, 11, 12, 14, 17. Artefact: make-15.

## Re-run

### make-01 Undo in 3D takes back sheet changes: CONFIRMED, owner-decision
- Run `verify/v01.mjs`: Front + Top added, Projection set to Third angle (history 5 -> 6 commands, all `setDrawing`), Back to 3D, Ctrl+Z twice: "Undid: a change" twice, volume stays 16000, history 6 -> 4. Back on the sheet: First angle again and the Top view is gone (views = ["Front"]). Then a fillet in 3D, back on the sheet, Ctrl+Z: "nothing more to undo on the sheets: the steps before are the model's (go back to 3D modeling to undo those)".
- Cause: one history line for model and sheets; only the sheet side scopes undo (`app/src/main.ts:1947`, `sheetCanStep()`); in 3D every command is undone in order.
- Intent: `dec_drawings` (accepted) says it in words: "undo and redo reach both in the one order" (`in_2712`) and "Undo and Redo on a sheet step only the sheets' own steps ... the history is one line" (the AI's choice there). So the behaviour is as decided. What is not decided: that the 3D message for a sheet step is only "Undid: a change" with nothing on screen changing. Naming the sheet in that message would be a small improvement; scoping 3D undo to the model is a product choice.

### make-03 PDF writes Arabic and emoji in a note as "?" and says only "saved the drawing as a PDF": CONFIRMED, fix-obvious
- Run `verify/v03.mjs`: notes `مرحبا`, `smile 😀 end`, `日本語` on a Front view. The sheet on screen shows all three. `pdftotext` of the PDF: `?????` and `smile ? end`; the rendered page (`verify/v03pdf_cjk-1.png`) shows "日本語  ?????  smile ? end" (Japanese drawn as outlines, correct). Message each time: "saved the drawing as a PDF". 3 of 3 exports.
- Cause: `app/src/operation/pdfscripts.ts:5` has fonts only for latin, sc, tc, jp, kr, deva, beng, thai; Arabic, Hebrew and emoji fall to "latin", `shaper.can()` is false, and `app/src/operation/sheetpdf.ts:71` writes them in Helvetica with "?" for each letter. `app/src/interaction/drawings.ts:300-305` (`drawingPdf`) sets `short` only when the font fetch threw (`short: failed`), so the warning message at `drawings.ts:321` is never chosen for this case.
- Intent: no decision asks for a silent "?"; `dec_languages` lists right-to-left as a known limit, which is a reason to warn, not to stay silent.
- Fix (not applied), `app/src/interaction/drawings.ts`, `drawingPdf`:
```diff
   if (words.size && fonts) try { shaper = await prepareShaper([...words], language.code, fonts); } catch { failed = true; }
-  return { bytes: pdfOf(pages.map((q) => ({ size: sheetMm(q.d), ops: pdfOpsOf(q.d, q.lines, q.no, shaper).ops })), title, shaper), short: failed };
+  const unwritten = [...words].some((w) => !pdfCanWrite(w, shaper)); // (a word no font at hand can write, as a note in Arabic: it comes out as "?", and that is said)
+  return { bytes: pdfOf(pages.map((q) => ({ size: sheetMm(q.d), ops: pdfOpsOf(q.d, q.lines, q.no, shaper).ops })), title, shaper), short: failed || unwritten };
```
  The message then is the existing, already translated "saved the PDF, but its font was not fetched: some words are English or ?" (no new string). A sentence of its own ("some letters have no font in the PDF and are written as ?") would be better but needs a new string in every locale.
- Tests: `app/test/pdfscripts.test.ts:29-35` calls `drawingPdf` and asserts `bad.short === true`, `good.short === false` for Japanese pages with fonts; both still hold (with the fonts the shaper can write every word). No assertion changes.

### make-04 Sheet DXF is at sheet scale: CONFIRMED, owner-decision
- Run `verify/v05.mjs`: Front of the 40 x 20 x 20 box at the fitted 5:1; DXF VISIBLE lines 115,122 -> 315,222, so 200 x 100 (= 5 x the part). No `$INSUNITS`. Message "saved the sheet as a DXF, in millimetres".
- Cause: `app/src/interaction/drawings.ts:325` writes `dxfOf(sheetOpsOf(...))`, the sheet as drawn (paper millimetres).
- Intent: `dec_drawings` describes the DXF of a drawing as the sheet; the message says "the sheet". As designed. The option label "DXF: the lines for CAD and CNC programs, in millimetres" (`drawings.ts:281`) invites the misreading; a wording change touches every locale, so it is the owner's call. The model-size flat DXF exists on the model side (face or sketch, Save in 3D).

### make-05 Empty sheet open: PDF, SVG, DXF greyed: CONFIRMED (partly), owner-decision
- Run `verify/v05b.mjs`: sheet 1 with a Front view, "+ Add sheet", Save…: pdf, svg, dxf options disabled, Project selected.
- Correction to the finding: the reason is not only in a hover title. The dialog shows the sentence "PDF, SVG and DXF are not offered: there are no views on the sheet to export" (`verify/v05b_save.png`).
- Cause: `app/src/interaction/drawings.ts:275` (`none` is asked of the open drawing only), so "All N drawings" cannot be reached from an empty sheet.
- Minor; offering "All drawings" PDF from an empty sheet is a small product choice.

### make-08 Clearance hole M6 "normal (6.6 mm)" is 6.0 in laser, STEP, drawing: CONFIRMED, owner-decision
- Run `verify/v08.mjs`: Fastener tool, Clearance hole, M6, one by a click, Cut: volume 16000 -> 15434.513 = 16000 - pi/4 * 6.000^2 * 20 (565.49). Top face selected, Laser cut…, Make the file: hole path radius 2.920 to 2.929 about its centre = 3.000 - 0.075 (half the 0.15 kerf), so the hole is cut 6.0 mm, not 6.6.
- Cause: `app/src/interaction/fastenercut.ts:82-85`: the hole is drawn at the screw's size and the ISO 273 room is a clearance of its wall; the laser route takes the face's outline from the true model (`app/src/interaction/exportsketch.ts:91-99`), which carries no clearance.
- Intent: `dec_fastener_holes_special` (accepted, `in_3589`): "a screw's hole is drawn at the screw's own size ... As every clearance, it reaches the view and STL, 3MF and OBJ, not STEP, measures or drawings: there the hole is the screw's size." So STEP, the drawing and the measure are as decided. The laser file and the flat DXF/SVG of a face are not named in the decision, and `dec_laser_outline_route` lists "a body's face as the part's source" as only the face's outline. Whether 2D outputs should carry clearances (or at least say "the clearances are not in this file", as the STEP message does) is for the owner; applying them is larger work (offsetting the face loops by each wall's clearance), and a sentence needs a new translated string.
- In my view this is the one item of the area a laser user will actually be hurt by: the panel says 6.6 and the plate comes out 6.0.

### make-09 Laser path starts at X-0.075 Y-0.075; out-of-range kerf and power are only notes: CONFIRMED, owner-decision
- Run `verify/v08.mjs` (first part), defaults on the demo box: `G0 X-0.075 Y-0.075 Z0`, outline X -0.075..40.075, Y -0.075..20.075 (kerf 0.15, "Part to the corner" on). Kerf 50 / power 500 not re-run (first tester: 2 of 2).
- Cause: `app/src/manufacturing/routes/laser-outline/prepare.ts:89`: the shift to the corner is taken from the drawn outline's box (`-box.min`), and the kerf offset (`prepare.ts:108-112`) then moves the outside path half a kerf further out.
- Intent: the setting's own help says "Move the part so its lower left corner is at the machine's zero" (`routes/laser-outline/index.ts:28`), which is what happens; `app/test/laser.test.ts:119` accepts either (x0 = -kerf/2 or 0, "moved to the corner as a whole"). `dec_laser_outline_route` (accepted): findings are "advice, never a block", including "settings out of their limits", so Kerf 50 and power 500 as notes are as decided.
- If the owner wants the path kept at or above zero, the change is small (not applied):
```diff
   const toCorner = s.toCorner !== false;
-  const shift: Point2 = !layout.packed && toCorner && box ? [-box.min[0], -box.min[1]] : [0, 0];
-  const origin: Point2 = toCorner && (layout.packed ? box0 : box) ? ((layout.packed ? box0 : box)!.min as Point2) : [0, 0];
+  const out = !layout.packed && toCorner && kerf > 0 ? kerf / 2 : 0; // (the beam's path round the part lies half a kerf outside it: that too is kept from going below zero)
+  const shift: Point2 = !layout.packed && toCorner && box ? [out - box.min[0], out - box.min[1]] : [0, 0];
+  const at0 = layout.packed ? box0 : box;
+  const origin: Point2 = toCorner && at0 ? [at0.min[0] - out, at0.min[1] - out] : [0, 0];
```
  It would need `app/test/laser.test.ts:116` changed (the hole's path is asserted about (10,10); it would be about (10.1,10.1)), and a packed layout with margin 0 has the same half kerf below zero and is not covered by this.

### make-10 After a feature on another face "Laser cut…" says "draw something, or select a sketch first": CONFIRMED, fix-obvious
- Run `verify/v08.mjs`: untouched demo box, nothing selected: Laser cut… opens and makes a file. After one fastener hole in the top face, nothing selected: the row only says "Draw something, or select a sketch first" (`verify/v08_nosel_nodialog.png`). With the top face selected it works (43 cut moves, hole + outline).
- Cause: `app/src/interaction/exportsketch.ts:104-105`: with nothing selected everything drawn must lie on one plane; the hole's circle is on a second plane, and the true reason ("the drawing is on 2 planes: select the sketch to export (a figure, its lines, or its plane)") is thrown away, because `app/src/main.ts:613` passes only `canExportFlat(...)` (a boolean) and `app/src/interaction/appmenu.ts:34` has one fixed reason. The message is false here: something is drawn.
- Fix (not applied), two lines:
  `app/src/interaction/appmenu.ts:32-34`
```diff
-export const fabricateRows = (can: { laser?: boolean; laserLayers?: boolean; laserTable?: boolean } = {}, clearance = 0): AppRow[] => [
+export const fabricateRows = (can: { laser?: boolean; /** why not, when the drawing says it itself */ laserWhy?: string; laserLayers?: boolean; laserTable?: boolean } = {}, clearance = 0): AppRow[] => [
   { id: "split:screen", label: "Split part…", enabled: true, why: null }, // (`dec_split_screen`)
-  { id: "laser", label: "Laser cut…", enabled: can.laser ?? true, why: "draw something, or select a sketch first" },
+  { id: "laser", label: "Laser cut…", enabled: can.laser ?? true, why: can.laserWhy ?? "draw something, or select a sketch first" },
```
  `app/src/main.ts:31` and `:613`
```diff
-import { canExportFlat } from "./interaction/exportsketch.ts";
+import { canExportFlat, sketchPieces } from "./interaction/exportsketch.ts";
...
-const fabricateList = () => fabricateRows({ laser: canExportFlat(state.session), laserLayers: ..., laserTable: ... }, scene(state.session).clearance ?? 0);
+const fabricateList = () => { const flat = sketchPieces(state.session.history.scene, state.session.click.selection); return fabricateRows({ laser: flat.ok, ...(flat.ok ? {} : { laserWhy: flat.error }), laserLayers: ..., laserTable: ... }, scene(state.session).clearance ?? 0); };
```
  (keep `canExportFlat` in the import only if main.ts still uses it elsewhere; it is used once, at 613, so the import can become `sketchPieces` alone.) All four possible reasons are already registered in `app/src/locales/en.ts` (2565, 2583, 2644, 2845 `"the drawing is on {0} planes: ..."`, 3268). Whether a reason built with a number is matched by the translator when shown as a row's `why` should be read before applying (the same text is already shown by Save in 3D).
- Tests: `app/test/laserapp.test.ts:114-118` calls `fabricateRows({ laser: false })` and expects the old sentence; with no `laserWhy` the default stays, so no assertion changes. `app/test/exportflat.test.ts` covers `sketchPieces` and is untouched.
- The hint the first tester asks for ("select the flat face to cut") is not in the 2-planes sentence; that wording is a separate, translated-string change.

### make-11 Mouldings: Escape after laying a trim undoes it: CONFIRMED, owner-decision
- Runs `verify/v11.mjs`, `verify/v11b.mjs`: cove on the top back edge, volume 16000 -> 16128.10; Escape: 16000, bar "Undid: Traced trim" with an Undo button; Ctrl+Z (or Ctrl+Y): 16128.10 again and the tool back in hand; Enter keeps the trim and puts the tool down, and Escape after that changes nothing. 2 of 2.
- Cause: `app/src/interaction/inhand.ts:57` (Esc calls the hand's `cancel` when it has no `escape`), `app/src/main.ts:2832-2840` (`slashHand.cancel = slashCancel`), `app/src/main.ts:3468-3474` (`slashCancel` undoes every step made since the tool was taken up and keeps them for Undo).
- Intent: `dec_cancel_undo` (accepted, origin human, `in_3695`): "Canceling something in hand (an operation, ..., the part cutter, Sculpt, Slash) says 'Operation canceled' with an Undo button; Ctrl+Z or the button goes back into it with nothing lost." Traced trim is the Slash hand. So Esc = cancel is as decided, and the way back works. Two things the owner may still want: the notice reads "Undid: Traced trim", not "Operation canceled" as the decision words it; and whether Esc should cancel a tool whose every stroke is already a History step (Enter / right click keep) is his call.

### make-12 A moulding turns the body into a mesh, no STEP afterwards: CONFIRMED, owner-decision
- Run `verify/v11.mjs`: after the trim the snapshot has 7 faces / 11 edges; Save… > STEP: "a mesh body has no exact surfaces to write as STEP, IGES or BREP: export it as STL, 3MF or OBJ", no file.
- Intent: `dec_traced_trim` (accepted): "The result is triangles: the body under it stays exact, and a trimmed body is left out of STEP export, as a carved one is." As decided. A word when the first trim is laid ("this body is now a mesh for export") is an idea for the owner.

### make-14 Gear panel: wrong values, feedback: CONFIRMED in part, owner-decision (small defects inside)
- Runs `verify/v14.mjs`, `verify/v14b.mjs` (20 teeth, module 2, thickness 5, bore 5):
  - Teeth 2: banner "a gear needs 3 to 500 teeth", Update: "Teeth 2 is taken back to 6", field 6. The gear itself is not rebuilt by that Update (volume 6005.63 and 44 mm across for 24 s, Update still offered): the first press only corrects the number, a second press builds. Rule says 3, value goes to 6 (most likely the smallest count whose root circle clears the 5 mm bore; the sentence gives the wrong reason).
  - Teeth "abc": the box reads "20c" (a and b refused, c taken).
  - Module 0, Thickness 0, Thickness -5: no Update offered, no message, no red; the box keeps the number.
  - Pressure 0 -> "taken back to 0.0001"; Bore -3 -> "the bore must be smaller than the gear's root circle: Bore -3 is taken back to 0".
- Intent: `in_690` (owner): a number that makes no gear "flashes ... red and goes to the nearest direction the user input". Pulling back to the nearest value is his rule; 0.0001 degrees is the literal nearest. The small defects (the "c" in a count box, silence on Module 0 / Thickness 0, the reason given for Teeth 2 and Bore -3) are real but cosmetic and spread over the gear box code; no single contained repair.

### make-15 Text: clicking the model while the Text box is open throws the words away: ARTEFACT (not reproduced)
- Run `verify/v15.mjs` (fresh page, ring > Sketch > Text, type HELLO WORLD, click the grid at 700,650): the box stays open with "HELLO WORLD" in it, nothing is lost. Same with words typed after clicking into the field, and (`verify/v15b.mjs`) with a box re-shown after a refused height.
- Why the first tester saw it: in `t3.mjs` the step comes after a placed-and-escaped text; repeating that exact sequence (`verify/v15b.mjs`) the third `pick('Sketch','Text')` did not open the box at all (no Place button, focus on BODY), the typed letters went to the page ("that key is not allowed in a number box") and the "empty box on reopening" is simply a new box. The check there read "dialog: false" as "the click closed it".
- The earlier defect (advanced-7) is fixed: `app/src/ui/dialog.ts:47-50` keeps a question open on an outside press once something was typed in it.
- Left open, not chased: why the ring's Text did not open the box right after Esc, Esc out of a waiting text tool (could be the helper's ring timing).

### make-18 Fractional inches: gear box shows Module 0", Thickness 1/8", and retyping the shown value changes the gear: CONFIRMED, fix-obvious
- Run `verify/v18.mjs` (`/`, Settings > Length format > Fractional inches, Models > Gears > Spur gear): the box reads Module = 0", Backlash = 0", Thickness = 1/8", Bore = 1/8", Edge chamfer = 0" (`verify/v18_box.png`). Create: 11 x 11 x 3 mm, 200.03 mm3. Typing the shown 1/8" into Thickness offers Update; after it the gear is 11 x 11 x 3.175, 211.70 mm3.
- Cause: `app/src/interaction/entry.ts:339` (`inUnits`): every length field, the boxes of a panel included, is written with `lengthText(n)`, which in a fraction format rounds to the nearest 1/16".
- Intent: contradicts `dec_length_formats` (accepted): "A box that is read back is never in fractions. A number box opened for typing or Enter shows decimal inches ... so Enter alone cannot round a size to 1/16." `lengthBoxText` (`app/src/shared/units.ts:71`) exists for exactly this and is not used here.
- Fix (not applied), `app/src/interaction/entry.ts`:
```diff
-import { typedLength, lengthText, lengthWithUnit, unitAfter, units, liveLength } from "../shared/units.ts";
+import { typedLength, lengthText, lengthBoxText, lengthWithUnit, unitAfter, unitName, units, liveLength } from "../shared/units.ts";
...
 export function inUnits<T extends Entry | null>(e: T): T {
   if (!e || units.system === "mm" || (e.panel && !e.followUnits)) return e;
+  const box = !!e.panel; // (a box that is read back is never in fractions, `dec_length_formats`: decimal inches, with the unit's name)
   const fields = e.fields.map((f) => {
     const u = f.unit ?? e.unit;
     if (u !== "mm") return f;
     const n = Number(f.value);
-    return { ...f, ...(f.typed || f.value === "" || !Number.isFinite(n) ? {} : { value: lengthText(n) }), unit: unitAfter(u) };
+    return { ...f, ...(f.typed || f.value === "" || !Number.isFinite(n) ? {} : { value: box ? lengthBoxText(n) : lengthText(n) }), unit: box ? unitName(u) : unitAfter(u) };
   });
-  return { ...e, fields, unit: unitAfter(e.unit) } as T;
+  return { ...e, fields, unit: box ? unitName(e.unit) : unitAfter(e.unit) } as T;
```
  Module then reads 0.0197 in, Thickness 0.1181 in.
- Tests: `inUnits` is used in `app/test/gearbox.test.ts:40`, `unitsboxes.test.ts:18`, `unitssaid.test.ts:83`, `units.test.ts:43-45`, `decimals.test.ts:84-86`, `cams.test.ts:195`. All run in decimal inches; none sets a fraction format, and the `decimals.test.ts` entry with Decimals = 1 is a bubble (no `panel`), so its path is unchanged. For a panel in decimal inches `lengthBoxText` differs from `lengthText` only when the Decimals choice is below Standard (it never shows fewer places), which no panel assertion uses. No assertion should need to change; `app/test/lengthformats.test.ts` has no panel case and would be the place for a new one.
- Not covered by this fix: the Module hint's list ("... 1/16", 1/8", 1/8", 3/16", 3/16"", from `unitsSaid`, `app/src/shared/units.ts:203`), and the drawing dimension 1 9/16" for 40 mm (that is the format doing what `dec_length_formats` says).

## Confirmed by reading only

### make-17 Screw in names a tool that is not in the interface: CONFIRMED (code), owner-decision
- `app/src/interaction/screwin.ts:140`: "select a screw (made by the Fastener tool or by Add part) ...". `addPartDialog` (`app/src/interaction/addpart.ts:50`) is exported and called from nowhere in `app/src` (grep). Either the window is to be reachable again (`dec_parts_interface`) or the words go; the sentence is in every locale, so either way it is the owner's choice. The body names "Body 2 / Body 3" and the M3 to M8 range (`dec_feature_fastener_tool`: sizes stay M3 to M8 until a second source is read) were not re-tested.

## Not re-tested (cosmetic or idea)

| id | title | class |
|---|---|---|
| make-02 | Dimensions lie across the neighbouring view after a projection or paper change | larger-work (dimension placement on refit; cosmetic) |
| make-06 | Sheet option boxes keep the refused value; decimal comma refused | fix-obvious in kind, cosmetic; not examined |
| make-07 | Drawing sheet small things (overlap of Back to 3D, dashed dimension lines, "Undid: a change", no section views) | owner-decision |
| make-13 | Gear teeth are straight facets | owner-decision (exact involute is larger work) |
| make-16 | Text small things (two identical rows, fonts, 120-character check after Place) | owner-decision |
| make-19 | Models library small things (blank shown while a bevel builds, two "Length" labels, names) | owner-decision |

## Other notes
- In `verify/v14b.mjs` the gear box's first Update after a corrected number does not rebuild; it only puts the corrected number in the box. Reads as intended (the person confirms the corrected value), but it costs a second press with no word that one is needed.
- The first tester's helper (`node daemon.mjs`, pid 26857, port 7791) was left as it is; it is not mine to stop.
