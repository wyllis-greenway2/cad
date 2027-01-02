# Findings: area `make` (drawings, fabricate, mouldings, models library, gears, fasteners, text)

All at viewport 1280x800, headless Chromium (software GL), http://localhost:5173/?demo=box unless said. Scripts and screenshots are in this folder
(/tmp/claude-0/s/782312896254/scratchpad/t/make/). Helper: my.mjs (real mouse/keys only; reads through window.__cad and the DOM).

### make-01  Undo in 3D silently undoes drawing-sheet changes; undo on the sheet refuses to cross a model step
- Severity: confusing (borders on data-loss: sheet work disappears with nothing on screen to show it)
- Steps: "..." > Drawings, click Front, Top (view thumbnails in the Drawings panel). Set Size A4, Projection Third angle. "Back to 3D". Press Ctrl+Z twice.
- Expected: undo in 3D undoes model steps only, or says "undid a change on Drawing 1" and shows it.
- Actual: bar says "Undid: a change" twice, nothing moves in 3D; back in Drawings the sheet is First angle again (in the first run three presses also took back Portrait). The reverse is asymmetric: on the sheet, Ctrl+Z after a model edit says "nothing more to undo on the sheets: the steps before are the model's (go back to 3D modeling to undo those)", so a sheet change made BEFORE the last model edit cannot be undone on the sheet at all without first undoing the model edit in 3D.
- Reproduced: 2 of 2. Script: r1.mjs. Screenshot: r1.png, r1b.png
- User impact: a person pressing undo in 3D a few times loses title-block / sheet settings without knowing. Not a launch blocker alone, but should be fixed (separate undo scopes, or name what was undone).

### make-02  Changing projection (or paper/scale) leaves dimensions lying across the neighbouring view and its caption
- Severity: cosmetic / wrong drawing
- Steps: Drawings, add Front and Top. Click the top edge of Front, click 35 px above it (40 mm). Click the left edge, click 40 px left (20 mm). Set Projection to Third angle (ANSI).
- Expected: Top moves above Front and the 40 mm dimension keeps clear of it (or flips side).
- Actual: the 40 mm dimension line and text are now drawn through the Top view's lower edge and on top of the caption "Top 2:1" (r1.png). With A4 portrait + 1:1 the "20 mm" text also sits on the view outline (d9y.png). "Fit to sheet" also ignores dimensions: after A3 to A4 the 40 mm text crossed the border frame (d11.png).
- Reproduced: 2 of 2. Script: r1.mjs. Screenshot: r1.png, d9y.png
- User impact: the exported PDF has overlapping text; user must drag every dimension again after a sheet change.

### make-03  PDF export turns Arabic text and emoji in a note into "?" and still says "saved the drawing as a PDF"
- Severity: wrong-result
- Steps: Drawings, add Front. Right-click the view > Note, click an edge of the view, type `مرحبا` (or `smile 😀 end`), Enter, click away. "..." > Save… > PDF > Save.
- Expected: the PDF shows the text (the sheet on screen does), or the export warns.
- Actual: pdftotext and the rendered page read `?????` and `smile ? end`; first seen with `Ø12 H7 ±0.05 日本語 مرحبا 😀 <b>&` which came out as `Ø12 H7 ±0.05 ??? ????? ? <b>&` (pdf1-1.png). The message is only "Saved the drawing as a PDF". SVG and DXF keep the text. Narrowing: Japanese and Cyrillic alone ARE drawn correctly (as outlines, pdf2-1.png), so it is right-to-left scripts and emoji, and any string that mixes them with CJK, that fail.
- Reproduced: 3 exports on 2 fresh pages (the mixed string once, then Arabic alone and emoji alone). Script: r3.mjs.
- Cause (likely): app/src/interaction/drawings.ts:294-304: `pdfCanWrite` and the "font was not fetched" warning are asked only about interface words passed through `t(...)`; a note's own text that the shaper cannot write falls back to WinAnsi Helvetica without the `short` flag being raised.
- User impact: a drawing with an Arabic or Hebrew note prints question marks with no warning. Should warn before launch.

### make-04  DXF of a sheet is at sheet scale, not model size, and says only "in millimetres"
- Severity: confusing (wrong-size part if sent to CNC)
- Steps: Drawings with Front at 2:1 (the default "Fit to sheet" on A3 for the 40x20x20 box). Save… > "DXF: the lines for CAD and CNC programs, in millimetres".
- Actual: the Front outline in the DXF is 80 x 40 (LINE 122.5736,182 to 202.5736,222 on layer VISIBLE), i.e. the paper at 2:1, together with border and title block. No $INSUNITS in the header (AC1009), dimensions are loose LINE+TEXT, not DIMENSION entities.
- Expected: either model-size geometry, or the option label says "the sheet as drawn, at the sheet's scale" so nobody cuts a double-size part.
- Reproduced: one DXF examined (dl/*Drawing 1.dxf); the SVG and PDF of the same sheet agree on 80 x 40, so it follows from the sheet scale. Not re-run a second time.
- User impact: the label invites CNC use; the file is only right at 1:1.

### make-05  Empty sheet open: PDF/SVG/DXF are all greyed even when other sheets have views
- Severity: confusing
- Steps: Drawings with views on sheet 1, "+ Add sheet" (sheet 2 becomes the open one), Save….
- Actual: PDF, SVG, DXF are disabled (reason only in the option's hover title: "there are no views on the sheet to export"); "All N drawings" cannot be chosen.
- Reproduced: 1 of 1 tries by hand (d13.png), deterministic from drawings.ts:279-287.
- User impact: small; a person thinks export is broken.

### make-06  Sheet option boxes keep the refused value; decimal comma refused
- Severity: cosmetic
- Steps: Drawings panel > Text size (pt): type 0, -5, abc, 9999, 14,4 then Enter.
- Actual: the refusal is good ("0 is not a size in points (4 to 72)") but the box keeps showing the refused text while the sheet keeps the old value, so box and sheet disagree; "14,4" is refused (the earlier review notes the German interface shows "14,4 pt"; I did not switch language).
- Reproduced: one pass over both boxes (Text size and Line weight), 10 values, all the same way.

### make-07  Drawing sheet: small things
- Severity: cosmetic
- "Back to 3D" and the measure button sit on top of the sheet's title block / the "+ Add sheet" text at 1280x800 (r1.png, d11.png).
- Dimension lines are drawn dashed (SVG `stroke-dasharray="1.6 0.8"`); drawing standards use thin continuous lines for dimension lines, dashes mean hidden edges.
- Undo messages on the sheet are "Undid: a change" for everything (delete sheet, paper size, projection).
- The exported SVG carries the editor's interactive parts (transparent hit strokes, `cursor:move`, a hover <style>), harmless but untidy in Inkscape.
- Section views, detail views, centre lines, diameter/radius symbols on demand: not found anywhere (ring on the sheet offers Measure, Note, Add views, Scale, Hidden lines, Delete, All sheets, Sheet). A CAD user expects at least a section view.

### make-08  A "Clearance hole M6, normal (6.6 mm)" is 6.0 mm in the laser G-code, the DXF/SVG, the STEP file and the drawing; only STL gets 6.6
- Severity: wrong-result (for every route except the mesh export)
- Steps: /?demo=box. Right-click empty space (1100,650) > Shape > Fabricate > Fastener tool. Type "Clearance hole", Size M6 (Fit shows "normal (6.6 mm)"), Holes "one, by a click". Click the top face (screen point of model [5,0,20], about 598,213). Cut. Close. Click the top face to select it. "..." > Fabricate > Laser cut… > (Next) > Make the file.
- Expected: the cut hole is 6.6 mm (path radius 3.3 - kerf/2 = 3.225), since the panel promised 6.6.
- Actual, by numbers:
  - kernel: volume drops by exactly pi/4 * d^2 * 20 with d = 3.000, 4.000, 5.000, 6.000, 8.000 for M3..M8 (h2.mjs), i.e. nominal size;
  - laser file Drawing.nc: hole path radius 2.920 to 2.929 = 3.0 - 0.075 kerf, so the hole comes out 6.0 (h4.mjs);
  - STEP: CIRCLE radius 1.5 for M3, message "the clearances are not in this file" (h3.mjs);
  - STL: hole diameter 3.400 for M3, message "with the clearances" (h3.mjs);
  - Drawings: the measure on the hole reads "Ø 6 mm".
- Reproduced: 3 runs, 3 sizes (h2.mjs, h3.mjs, h4.mjs).
- Cause / intent: dec_clearance_tool (accepted) says parts are modelled at true size and clearances are applied on output; app/src/interaction/fastenercut.ts:82 draws the hole at the screw's size. But only the mesh export applies them. The laser route and the STEP/DXF/drawing outputs do not, and the laser route does not say so.
- User impact: a laser-cut or machined plate gets holes the bolt does not pass through, although the tool said "6.6 mm". I would not launch the fastener tool + laser route with this; at minimum the laser file, DXF and drawing must apply or loudly state the clearance.

### make-09  Laser cut: tool path goes to negative coordinates although "lower left at 0,0" is on; kerf 50 and power 500 % only get a "Note"
- Severity: wrong-result (machine alarm) / confusing
- Steps: /?demo=box, "..." > Fabricate > Laser cut… > Make the file with defaults (kerf 0.15).
- Actual: `G0 X-0.075 Y-0.075 Z0` then cuts to X40.075 Y20.075. With the part's corner put at the machine origin, the kerf-compensated path starts below 0 in both axes: a GRBL machine homed at 0,0 with soft limits raises an alarm or hits the stop. With Kerf 50 the file runs X-25..65, Y-25..45 and the dialog says only "Note: Kerf is above 2 mm". Cut power 500 gives `M4 S5000` on a power scale of 1000 with only "Note: Cut power is above 100 %". Cut passes 1.5 silently becomes 2 passes. `Z0` is written in the first G0 even for a machine with no Z.
- Expected: the move-to-origin keeps the whole path (with kerf) at >= 0; nonsense values are refused like Kerf -30 now is ("cannot be below 0"), speed 0 and passes 0 are refused correctly.
- Reproduced: 2 of 2 (f3.mjs, f4.mjs; files in dl/*Drawing.nc).
- User impact: first cut of a new user may trip limit switches; low cost to fix.

### make-10  After any feature on another face, "Laser cut…" answers "draw something, or select a sketch first"
- Severity: confusing (dead end until you guess to select a face)
- Steps: /?demo=box, cut one fastener hole in the top face (make-08 steps), Escape, "..." > Fabricate > Laser cut….
- Actual: the row does nothing but say "Draw something, or select a sketch first", although the part has a sketch and a body. It works once the top FACE is selected (then the outline with the hole is cut), which the message never says. On the untouched demo box it works with nothing selected.
- Cause: app/src/interaction/exportsketch.ts:101-109: with no selection all drawn lines are taken and must be on one plane; the real error ("the drawing is on 2 planes: select the sketch to export") is replaced by the generic reason in app/src/interaction/appmenu.ts:34. The hint should be "select the flat face to cut".
- Reproduced: 2 of 2 (h4.mjs first and second variant).
- Also: the part is called "Drawing" in the file name, G-code header and messages ("Laser outline may not suit Drawing: the drawing is 40.0 × 20.0 mm"), which collides with the Drawings feature; the project's name is not used for the file.

### make-11  Mouldings: Escape after laying a trim undoes it
- Severity: broken (work lost on the key that everywhere else just leaves the tool; redo brings it back)
- Steps: /?demo=box. "..." > Mouldings > click "cove". Click the top back edge of the box (screen point of model [0,-10,20]). The trim appears (volume 16000 -> 16128.10). Press Escape once.
- Expected: the tool is put away, the trim stays.
- Actual: volume back to 16000, bar says "Undid: Traced trim". Ctrl+Y restores it. Clicking empty space instead keeps it.
- Reproduced: 2 of 2 (mo2.mjs, mo3.mjs).
- User impact: every user presses Esc to leave a tool.

### make-12  A moulding silently turns an exact body into a mesh: no STEP/IGES afterwards
- Severity: confusing / wrong-result for a "real CAD" promise
- Steps: as make-11 (keep the trim). "..." > Save… > STEP > Export.
- Actual: "a mesh body has no exact surfaces to write as STEP, IGES or BREP: export it as STL, 3MF or OBJ". The snapshot reports 7 faces / 11 edges for box + trim. Nothing warned when the trim was laid that the part stops being exact; History calls the step "Traced trim" while the menu says "Mouldings" and the tool "Trim: cove" (three names).
- Also by numbers: "Fit to part" turned the 19.05 x 15.88 cove into about 1.77 x 0.53 mm on a 40 mm edge (bbox grew by 1.768 in y and 0.529 in z), a different aspect from the stock profile; with "Cut in" the same volume is removed (16000 - 128.4). Fillet afterwards still worked on the mesh body (2 mm on a vertical edge: -17.27 mm3, expected 17.17).
- Reproduced: STEP refusal seen in 1 run (mo3.mjs); the 7 faces / 11 edges mesh reading in 3 runs (mo1, mo2, mo3).
- User impact: a user decorating a part loses exact export with no notice; should be said before launch.

### make-13  Gear teeth are straight facets (12 lines per tooth), not curves
- Severity: idea (exact-geometry promise)
- Steps: / > right-click > Models > Gears > Spur gear, click twice, Teeth 20, Module 2, Thickness 5, Bore 5, Backlash 0, Create.
- Actual: numbers are right: tip diameter 44.00 = m(z+2), thickness 5, volume 6032.3 mm3; a meshing 30-tooth partner ("Gear: edit it or add a meshing one" > Mesh gear) lands at centre distance 50.000 = m(z1+z2)/2 with tip diameter 64.00; helix 30 deg gives tip diameter 50.17 (normal-module convention, correct). But the sketch has 240 straight lines for 20 teeth and the STEP (977 KB for one gear) has 1365 LINE entities: every flank is a few flat facets. Fine for printing; a CAD user importing the STEP sees a faceted involute.
- Reproduced: 3 of 3 (g3.mjs, g6.mjs, g8.mjs).

### make-14  Gear panel: some wrong values give no feedback, clamp text disagrees with the rule
- Severity: cosmetic / confusing
- Module 0, Thickness 0, Thickness -5: nothing happens, no red, no message, the box keeps the bad number (other fields do say "... is taken back to ...").
- Teeth 2 or -5: "a gear needs 3 to 500 teeth: Teeth 2 is taken back to 6" (rule says 3, clamp says 6).
- Pressure 0: "must be between 0 and 35 degrees: Pressure 0 is taken back to 0.0001"; 60 becomes 34.9999: both are nonsense gears offered as the nearest valid value.
- Bore -3: "the bore must be smaller than the gear's root circle: Bore -3 is taken back to 0" (wrong reason).
- Teeth "abc": a and b are refused ("that key is not allowed in a number box") but c is accepted and the box reads "20c".
- Teeth 20.5 silently becomes 21. Formulas (10*2+4 -> 24) and units (Module "1in" -> 25.4) work.
- Each Update of a 20-tooth gear took about 5 s on the loaded test machine (4.8 to 5.9 s measured, load average 13-17), so not counted as slow.
- Reproduced: 1 full pass (g7.mjs) + spot repeats in g4.mjs.

### make-15  Text: clicking the model while the Text box is open still throws the words away
- Severity: confusing
- Steps: right-click > Sketch > Text, type HELLO WORLD, click the grid to place it (without pressing Place).
- Actual: box closes, nothing placed, no message; reopening shows an empty Text field. (= advanced-7, still there.)
- Reproduced: 2 of 2 (t3.mjs).

### make-16  Text: small things
- Severity: cosmetic / idea
- One engrave of two letters adds two identical History rows "Extrude 1 mm | Extrude 1 mm" (one per letter); a cut is named "Extrude".
- Only DejaVu Sans / Serif / Mono: "日本", emoji, and even "≈" and "√" are refused ("DejaVu Sans has no outline for ..."). The refusal is clear and keeps the box open, but there is no way to engrave CJK text.
- The 120-character limit is enforced only after Place (the field takes 130 characters, then "at most 120 characters in one text (this has 130): make it in two").
- Angle 1e9 is accepted without comment. Height 1e3 is accepted (1000 mm), "abc" turns into 0 and is refused correctly.
- Numbers check out: 'H' at height 10 has bbox height exactly 10.00 and extrudes to 3.00; "Ab" height 5 engraved 1 mm removes 15.03 mm3; editing the text afterwards ("Ab" -> "HI" -> "Xy") re-makes the engraving ("Text changed, and the steps made from its letters with it").

### make-17  Fastener tool: screw and nut put in by "Insert: yes" are named "Body 2", "Body 3"; only M3 to M8
- Severity: cosmetic / idea
- Steps: Fastener tool, Counterbored, M4, "one, by a click", Nut "pocket on the other side", Insert "yes", click the top face, Cut.
- Actual: works in about 7 s, the tool picks "Screw M4 x 16 mm: the longest standard length that fits the 16 mm the hole has" (good). History: "Counterbore hole M4 | Body 2 | Body 3": the parts are not named as what they are. Sizes stop at M8 (no M2, M2.5, M10, M12), no inch (UNC) sizes, no hex-head bolt.
- The message of Move > Screw in names a tool that does not exist in the interface: "select a screw (made by the Fastener tool or by Add part) ..." (app/src/interaction/screwin.ts:140; addPartDialog in app/src/interaction/addpart.ts:51 is not opened from anywhere I could find: no "Add part" in the ring, the "..." menu or the Models group).
- Reproduced: 1 run (h5.mjs) + code read.

### make-18  Fractional inches: the gear box shows Module 0", Backlash 0", and retyping a shown value changes the gear
- Severity: wrong-result (display loses the number; round trip changes geometry)
- Steps: / . "..." > Settings > first drop-down (Decimal) > "Fractional inches", close. Right-click > Models > Gears > Spur gear, click (640,450), click (700,450).
- Actual: the box reads Module = 0", Backlash = 0", Thickness = 1/8", Bore = 1/8"; the Module hint lists 'Common: 0.0197, 0.0315, 0.0394, 0.0492, 0.0591, 1/16", 1/8", 1/8", 3/16", 3/16"' (2.5 and 3 mm both "1/8", 4 and 5 mm both "3/16""). Create gives a gear 11 x 11 x 3 mm (module 0.5 mm, thickness 3 mm). Typing the shown 1/8" back into Thickness offers Update and the gear becomes 3.175 mm thick.
- Expected: small engineering values keep enough digits in inch display (decimal inch or finer fractions), and module is not a length to be shown in fractions (inch users use diametral pitch).
- Reproduced: 2 of 2 (u1.mjs, u2.mjs; u2.png).
- Other inch observations (same runs): drawing dimension of the 40 mm edge reads 1 9/16" (= 39.69 mm; true value 1.5748") with the standard precision; the laser form converts to six decimals ("Work area width (in) = 15.748031", "Kerf (in) = 0.005906"); Fastener fits read "close (0.126 in) / normal (0.1339 in)"; sizes stay metric only.

### make-19  Models library: small things
- Severity: cosmetic
- While a bevel gear builds, the unfinished blank is shown: the snapshot alternates between 51746 mm3 / 64 x 64 x 29.5 (a big cylinder with tooth prisms, s_Gears_Bevel_Bevel.png) and the finished 7939.8 mm3 / 42.81 x 42.8 x 11.29 for about 10 s (s4.mjs). The result is right (40 + 2*2*cos45 = 42.83).
- Keyed shaft box has two fields both labelled "Length" (s1.mjs output).
- History names are uneven: gears are now good ("Body 1 · Gear, 20 teeth", "Ring gear, 20 teeth", "Rack, 10 teeth", "Pulley, 20 teeth", "Sprocket, 20 teeth", bearing "Inner race"/"Outer race"), but the Geneva plate is "Body 1 · Cam | Body 2 · Extrude 6 mm | Body 3 · Extrude 3 mm | Extrude 6 mm", and inserted screws/nuts are "Body 2/3".
- After Esc Esc in the gear box the bottom hint still reads "Gear: Enter or the pulsing button finishes the figure" and the gear tool stays in hand; History showed "Working the model out…" for a while.
- In /?demo=box a grey slot on the front face and a teal tab under the box are visible from the start (p0.png); I could not tell what they are (plane handles seen through the body?).
- Numbers that checked out: bearing 625 = 16 x 16 x 5; sprocket ISO 08B 20 teeth = 87.01 across; GT2 20-tooth pulley bbox 12.13 (OD 12.22 less the groove at the axis); ring gear, rack, planetary set, torus, sphere all built with no kernel errors.

## Worked well
- Drawings: views appear in 1-2 s, first/third angle places Top correctly, the drawing follows a model edit, sheet sizes are exact (PDF MediaBox 1190.55 x 841.89 pt for A3, A4 595 x 842), views are true to the stated scale in SVG/PDF (80 x 40 mm at 2:1), hidden lines are on their own dashed layer in DXF, dimension values were right (40, 20, Ø 5, Ø 6). Refusals for bad text size / line weight are clear. Deleting the last sheet and undoing it works.
- Laser route: kerf offset is right by numbers (40.15 x 20.15 for kerf 0.15, holes inward), inside cuts come before the outline, packing fits exactly what fits (4 of 12 on 100 x 50) and says how many did not, the time estimate matches length/speed, speed 0 / passes 0 / negative kerf or gap are refused with the field named.
- Gears: tip diameters, helix convention, mesh centre distance (50.000 for 20+30 teeth at module 2), ratio field, formulas and unit suffixes in number boxes; out-of-range values are mostly pulled back with a sentence. Fillet on a gear edge and STEP/STL export work.
- Fastener tool: ISO 273 fits (M3 3.2/3.4/3.6 ... M8 8.4/9/10) and tap drills (2.5, 3.3, 4.2, 5.0, 6.75) are right; one Cut is one History row and one undo; the screw length is chosen sensibly; "Insert: yes" puts a real screw and nut in.
- Text: cap height is exact, engraving and editing the words afterwards work, refusals keep the box open with a clear reason.
- No page errors or console errors in any run.

## Earlier findings re-tried
- advanced-4 (Done twice in the gear box): fixed, the button reads "Update".
- advanced-6 (out-of-range teeth silently dropped): fixed, "Teeth 999999 is taken back to 500".
- advanced-7 (click on canvas discards the text): still there (make-15).
- advanced-8 (bad text height closes the box): fixed, the box stays with the words.
- advanced-9 (s_004 in the edit-text refusal): fixed, the edit now carries the steps.
- advanced-13 (one Cut = four identical rows): fixed for a single hole (one row "Clearance hole M3"); two letters of text still give two identical "Extrude 1 mm" rows.
- advanced-14 (gear named "Extrude 5.1 mm"): fixed ("Gear, 20 teeth").
- files-7 (red banner after deleting the only sheet): fixed.
- files-8 (visible edges dashed in views): not seen on the box or the gear.
- Laser kerf -30 accepted: fixed (refused). Kerf 50 / power 500 %: still only notes (make-09). Machine values kept after a run: still kept (by the "Keep this machine" option; not judged).
- advanced-5, the gear banner over the close X, the blurred message behind the ring: not tried.

## Launch view
- Drawings, gears, text and the laser maths are in good shape: numbers were right everywhere I could check, and nothing crashed.
- Must fix first: make-08 (fastener clearance missing from laser/DXF/STEP/drawing output), make-11 (Esc undoes a moulding), make-03 (PDF question marks without a warning), make-18 (fractional-inch gear box), make-09 (negative laser coordinates).
- Should fix: make-01 (undo crossing between model and sheets), make-12 (moulding makes a mesh without saying), make-10 (laser "select a sketch first" dead end), make-04 (DXF scale wording).
- Missing for a CAD audience: section views, fastener sizes beyond M3-M8, a reachable "Add part" window, curved gear flanks.
- I would ship Drawings and Gears as they are with the PDF warning added; I would hold the Fastener-to-laser route and Mouldings until the items above are done.

Note for whoever cleans up: an early helper of mine (`node daemon.mjs`, pid 26857, cwd this folder, port 7791, with one headless Chromium) is still running; the session's permission system refused my attempt to stop it.
