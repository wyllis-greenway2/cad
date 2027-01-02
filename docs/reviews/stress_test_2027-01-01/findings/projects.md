# Area `projects`: three whole parts, empty page to exported file

Build 8f64cfc3 01-01_03:46, http://localhost:5173/, viewport 1280x800, headless Chromium (software GL), mouse and keyboard only.
Folder: /tmp/claude-0/s/782312896254/scratchpad/t/projects/ (scripts `*.js` are run through the small page server `srv.mjs`; `boot.js` loads the helpers `h*.js`; downloads in `dl/`; file checker `chk.py`).
Coordinates in steps are model coordinates in mm; the scripts turn them into screen points with `__cad.project()` (read only) and then click there.

## What was built, and did the numbers hold

| Part | Actions (about) | kernel volume | hand calculation | bbox | Files checked |
|---|---|---|---|---|---|
| L bracket 60x50x40, t=5, 4 holes d5, fillet 5, 4 chamfers 2 | 100 | 20781.9028 | 21000 - 392.699 + 214.602 - 40 = 20781.903 | 60 x 50 x 40 | STL 2196 tris, watertight, vol 20782.38; 3MF mm, same mesh; STEP AP214, 1 solid, 17 faces, SI mm |
| same, t 5 -> 8 (after repairing the sketch, see 01-03) | +40 | 32162.2833 | 32640 - 628.319 + 214.602 - 64 = 32162.283 | 60 x 50 x 40 (moved 1 mm) | STL vol 32162.86, STEP 1 solid 17 faces |
| Box 80x50x30, wall 2, 4 posts 7x7x24 with d3 x 10 holes, 12x6 cut-out, lid 80x50x2 + lip 75.6x45.6x3 | 230 | 44731.3367 | 26389.257 + 18342.08 = 44731.337 | 80 x 120 x 30 (lid beside) | STL 2140 tris, 2 shells watertight; 3MF 2 objects (26389.37 / 18342.08); STEP 2 solids "Body 1", "Body 2" |
| same, len 80 -> 100 (one parameter) | 3 | 53707.3367 | 30629.257 + 23078.08 = 53707.337 | 100 x 120 x 30 | STL vol 53707.45; STEP 2 solids, 50 faces |
| Knob d25 x 15, D hole d6 (4.5 across flat) x 10, 12 grooves d2 | 85 | 6857.69849 | 7363.10778 - 227.46669 - 12 x 1.54413 x 15 = 6857.69852 | 24.92 x 24.92 x 15 (true: grooves sit on the axes) | STL 3696 tris watertight vol 6856.13; STEP 1 solid 29 faces |
| same, d25 -> 30 | 4 | **8403.95, d = 27.5** | 10096.67 expected | 27.5 x 27.5 x 15 | wrong, see 04 and 05 |
| Bracket in inches 2.5 x 2 x 1.5, t 0.2, 2 holes d0.2, fillet 0.2, 2 chamfers 0.08 | 60 | 21123.4128 mm3 | 21139.3126 - 205.9259 + 211.0016 - 20.9754 = 21123.413 | 63.5 x 50.8 x 38.1 mm | STL in INCH units (2.5 x 2 x 1.5), see 12; 3MF unit="inch"; STEP INCH conversion unit |

Project file (.cad.json) saved through Save, page reloaded, reopened through Open > Browse files (real file chooser): `snapshot().project` string identical and same kernel numbers, for the bracket and for the box (2 of 2).
Every kernel volume of every intermediate step (about 25 checks) matched the hand value to 1e-6 or better. The geometry kernel and the exporters did not produce one wrong number when the model was what I meant. The wrong results below all come from the sketch and history layer.

---

### projects-01  Changing a typed sketch length skews the profile: drawn lines keep no horizontal / vertical
- Severity: wrong-result (from a default the owner chose, `dec_auto_constraint_toggles`: all automatic constraints off)
- Steps: fresh page. Z. L; for each side of the L profile click the start corner, move the pointer along the side, type the length, Enter: points (-30,-25) (30,-25) (30,-20) (-25,-20) (-25,25) (-30,25), lengths 60, 5, 55, 45, 5, 50 (script `b1.js`). Esc, E, 40, Enter. History > link icon on the body row. (holes, fillet, chamfers as in the table). History > Sketch 1 > pencil "Edit this sketch". Click the 5 mm end side at (30,-22.5), click the number badge, type 8, Enter.
- Expected: the base becomes 8 thick and stays a right-angled L (while drawing, the pointer showed the "horizontal" hint on each side).
- Actual: the six sides keep their six lengths and nothing else (relations: 6 x length, 0 horizontal, 0 vertical), so the L turns into a wedge: kernel volume 24182.72, bbox y -26.5 .. 25.0001, x max 29.99. History then shows "Sketch 2 x Pick again" (its face is gone) and a red "!" on the History button. No message says the shape is no longer square.
- Reproduced: 2 of 2 (second time after adding 4 of the 6 H/V by hand, see 02). Script: `b1.js` then the calls in NOTES.md. Screenshot: `b29.png`, `b33.png`
- Cause: `shared/settings` autoConstraints all false by default; the Fusion 360 preset does not switch them on either (checked: all still false after choosing it).
- User impact: anyone coming from Fusion/Onshape draws with lines, trusts the horizontal/vertical hint, and gets a bent part at the first dimension change. I would not launch with the line tool leaving "hinted" sides unconstrained unless the first-run flow says so loudly. At least the Fusion/SolidWorks/Onshape presets should turn Horizontal, Vertical, Join corners and On line on.

### projects-02  "Horizontal / Vertical: click to apply" is not offered for the last two sides, which then tilt at the next edit
- Severity: wrong-result
- Steps: after 01, Ctrl+Z. In the open Sketch 1 select each side in turn; click "N more that fit", then "Horizontal: click to apply" / "Vertical: click to apply". Sides 1-4 take it. For side 5 (top, 5 long) and side 6 (left, 50 long) the offer is absent. Then set the end side 5 -> 8 as in 01.
- Expected: all six sides can be made H/V (a consistent redundant constraint is harmless), or the app says the sketch is over-dimensioned.
- Actual: no offer for the last two (they are implied at that moment by the six lengths). After 5 -> 8 the implication is gone and those two sides tilt: volume 26514.55, bbox x -30.168 .. 29.832, y -26.498 .. 26.502 (`b33.png`). To get a sound sketch I had to unlock the 55 and the 45 first, then the two offers appeared.
- Reproduced: 1 of 1 build, deterministic given the relations (not re-run from a fresh page: say so). Screenshot `b33.png`
- User impact: the repair path for 01 has its own trap. Typing a size on every side (which the chips invite) over-dimensions the figure silently.

### projects-03  An open sketch shows none of its dimensions
- Severity: confusing
- Steps: any sketch with locked sizes; History > Sketch > pencil (or click a side). `b28.png`.
- Expected: as in Fusion/Onshape/FreeCAD, the locked dimensions are drawn on the sketch so one can see what drives it and click the one to change.
- Actual: nothing is shown until one element is selected, then only that element's badges. I could not see that the L had 6 lengths and no H/V, nor which of two "5" sides is which. "Under-defined: 2 degrees of freedom" is said, but not which part is free (no colour for free / fixed geometry).
- Reproduced: every sketch (6 sketches). Screenshot `b28.png`
- User impact: editing a part later means hunting for dimensions by clicking each line. High friction for the "change a key dimension" job; not a blocker by itself.

### projects-04  Revolve: changing the profile's radius 12.5 -> 15 gives a body of diameter 27.5, not 30, with no word
- Severity: wrong-result
- Steps: fresh page. Y (view of XZ). R, click the origin, move up-right, type 12.5, Tab, 15, Enter. Esc. Right-click > Shape > Revolve, type 360, Enter (volume 7363.1078 = pi x 12.5^2 x 15, correct). History > Sketch 1 > pencil. Click the bottom side at (6.25,0,0), click the number badge, type 15, Enter.
- Expected: radius 15: bbox +-15, volume 10602.875.
- Actual: bbox -13.75 .. 13.75, volume 8909.3604 (= pi x 13.75^2 x 15). The rectangle is not held anywhere (2 degrees of freedom: its corner drawn on the origin is not tied to it), so the solver grew it 1.25 to each side; the revolve keeps its axis as fixed numbers (`"ax":0,"ay":0,"az":7.5,"dx":0,"dy":0,"dz":-1` in the step), so the profile now straddles the axis and the larger half wins. No message, no "!".
- Reproduced: 2 of 2 (knob project, and fresh page `repro_revolve.js`). Screenshot `repro_revolve.png`, `k20.png`
- Cause: revolve step stores the axis as coordinates, not as the sketch line it was picked from ("Turning about the longest straight line"); plus auto "Fix to origin" off.
- User impact: the exported knob is 27.5 mm and the user typed 15 for the radius. Silent wrong size in the STL and STEP (`dl/knob30.stl`: 27.5 x 27.49 x 15). Launch blocker in my view: tie the axis to the line, and/or refuse or warn when a revolve profile crosses its axis.

### projects-05  After the same edit the 12 linked grooves stay behind as buried lens-shaped slots
- Severity: wrong-result
- Steps: knob as in the table (grooves: circle d2 on the top face with its centre "On the edge of the body", the part of it inside the face extruded -15; sketch Round repeat 12 about the origin; the 11 other inside parts extruded -15; all 12 steps linked in History). Then 04's edit.
- Expected: grooves follow the rim (the first centre is constrained onto the body's edge), or the steps fail visibly.
- Actual: volume 8403.951 = 8909.360 - 227.467 - 12 x 1.54413 x 15: each cut is still the old lens between r 11.5 and the OLD rim 12.5, now inside the body (rim at 13.75). Picture: circles on the top face, smooth side (`k20.png`). No error, History rows unchanged ("Extrude 15 mm" x 12).
- Reproduced: 1 of 1 (not repeated from scratch: the build is 85 actions).
- User impact: a pattern on a rim does not survive a diameter change and nothing says so.

### projects-06  Feature Round repeat refuses a groove that an extrusion did cut: "This hole was not made by an extrusion that cuts"
- Severity: broken
- Steps: knob before the repeat: body of revolution d25 x 15; on the top face a circle d2 centred on the rim (12.5,0,15); click the part inside the face; E, -15, Enter (volume drops by 1.54413 x 15: it is a cut). Click the groove's round wall; right-click > Repeat > Round repeat.
- Expected: the repeat of that cut starts (the brief: "12 grip grooves made by a circular repeat").
- Actual: bar: "This hole was not made by an extrusion that cuts, so it cannot be repeated on its own yet (...): a row of holes is made with the Fastener tool ..., or by repeating the circle in the sketch". The step is `extrude depth -15` of a region bounded by a body edge and the circle; its addStep has no `mode:"cut"` although it cuts. With the groove's straight edge selected instead, Round repeat silently starts repeating the WHOLE BODY (4 knobs in a ring, `k9.png`).
- Reproduced: 1 of 1 on the knob; a second try on the demo box was spoiled by my own mis-click, so treat as seen once.
- Cause (reading): `app/src/interaction/featurerepeat.ts:108-112` (`roundNotFeature`) is what is said when the face finds no step that made it.
- Work-around used: repeat the circle in the sketch (07), then select and cut 11 regions one by one (08): about 45 extra actions.
- User impact: the normal way to make knurling / grip grooves / bolt circles on a rim is not available; the message blames the user's feature wrongly.

### projects-07  Sketch Round repeat: Enter after choosing the centre applies the default 4 copies
- Severity: confusing
- Steps: in Sketch 3 select the circle, right-click > Repeat > Round repeat. Bar: "type the number of copies and press Enter. To turn them about another point, click the ball at the centre, click that point and press Enter". Click the ball (758,253), click the origin, press Enter (as the second sentence says), meaning to type 12 next.
- Expected: Enter confirms the centre; the count is still to be typed.
- Actual: the repeat is made at once with 4 copies. One Ctrl+Z takes it back. Typing 12 first, then ball, point, Enter works. Also the default centre is an arbitrary point 3 mm beside the circle, never the origin or the body's axis.
- Reproduced: 1 of 1 each way. Screenshot `k11.png`
- User impact: small; reword, or default the centre to the origin / nearest circular edge.

### projects-08  Regions cut off by a body edge are hard to pick: the circle and its centre win, and E then says "Select a closed figure first"
- Severity: confusing
- Steps: knob sketch with 12 circles d2 centred on the rim, view fitted (1 mm = 13.5 px). Shift-click inside each small region at r 12.1: the centres are selected (`q_028.c0_e_022_c`...). At r 11.72: the circles. E then shows "Select a closed figure first (Esc to leave)" and stays armed; the typed -15 and Enter are dropped.
- Expected: a click inside a closed region selects the region (lowest rank but the only thing whose inside I am in), or a selected circle counts as its region(s).
- Actual: I had to zoom in 6 notches on each of the 11 regions, shift-click, zoom out (33 actions). Same on the bracket: 5 mm edges at fit zoom pick the corners (`b/body/v@30,-20,0`) instead of the edge, 4 zoom-click-Home rounds for 4 chamfers.
- Reproduced: 2 of 2 radii on the knob, 1 of 1 on the bracket.
- User impact: small features need constant zooming; there is no "select the same feature on all copies", no edge chain / tangent chain pick, no window select that I found for regions.

### projects-09  Pressing Z (top view) and then drawing on a body's face puts the figure on the ground plane inside the solid
- Severity: confusing (wrong-result for the user who does not notice)
- Steps: box with four posts (tops at z = 26). Click blank, press Z. Press C, click on a post top at (34.5,19.5) (under the pointer: `b/body/f@0,0,1,26`), type 3, Enter; three more.
- Expected: circles on the post tops (the face under the pointer), as happens in any orbited view (same clicks without Z: plane `d/p_093` at z 26).
- Actual: all four circles are made on `w/XY` at z = 0, inside the 2 mm floor where they cannot be seen; the bar talks of "Sketch 3. 1 of its 4 figures is selected: pull the arrow...". A second Z press flips the view to look from below.
- Reproduced: 2 of 2 (`tool.plane: "w/XY"`, cursor z 0 with the face z 26 under the pointer).
- Decision: `in_384` / `in_1385` (a world plane that is "on" takes the drawing). Intended, but top view is exactly where people draw holes on top faces.
- User impact: holes "disappear"; a later extrude goes from the ground. Suggest: a face under the pointer wins over the world plane, or say "drawing on the ground plane" in the bar.

### projects-10  Line tool: a length typed and then confirmed with a click is thrown away
- Severity: wrong-result (small)
- Steps: fresh page, Z, L, click (300,600), move to (500,600), type 30 (chip shows 30, padlock), click at (520,600).
- Expected: a 30 mm line toward the click (the Rectangle tool does exactly that: R, click, 40, Tab, 20, click gives 40 x 20, both locked).
- Actual: a 20.81 mm line to the click, no length relation. The typed number is lost without a word.
- Reproduced: 2 of 2. Script `repro_a.js`
- User impact: a wrong length that looks dimensioned while typing. Line and Rectangle should behave the same.

### projects-11  The Line tool draws single segments, not a chain
- Severity: confusing
- Steps: L, click, click, click: the third click starts a new, unconnected line. Type a length + Enter also ends the figure. An L profile takes 6 x (click start, move, type, Enter) and each start must be clicked on the previous end.
- Expected: polyline until Esc / double-click / closing on the start (Fusion, Onshape, FreeCAD, SolidWorks).
- Reproduced: 3 of 3. Screenshot `a4.png`
- User impact: every profile costs twice the clicks; first-minute surprise for any CAD user. (The profile did close correctly: corners were joined and the figure extruded to exactly 21000.)

### projects-12  With the app in inches, STL is written in inch numbers by default
- Severity: wrong-result risk (printing)
- Steps: Settings > Number system > Inches. Build the 2.5 x 2 x 1.5 in bracket. Ctrl+S, format STL, Save (defaults).
- Actual: header "CAD binary STL: bracket_in, in, Z up", vertex bbox 2.5 x 2.0 x 1.5, volume 1.2891. The dialog does have Units: Millimetres | Inches, preselected to Inches. STEP carries INCH as a conversion unit and 3MF says unit="inch", so those are right.
- Expected: STL has no unit field and Cura, Bambu Studio and most slicers read it as mm: the part arrives 25.4 times too small (2.5 mm long). Default STL to mm whatever the display unit, or warn at export.
- Reproduced: 1 of 1 (deterministic). Files `dl/bracket_in.stl`, `.3mf`, `.step`
- User impact: every inch user's first print is a crumb. Easy fix; I would fix before launch.

### projects-13  Parameter names cannot be typed while drawing: the letters fire hot keys and kill the figure
- Severity: broken (against the Params page text "Type it in place of any number")
- Steps: Params: len = 80. R, click a corner, move, type `len`.
- Actual: `l` switches to the Line tool (the rectangle is dropped), `e`, `n`, `w`, `i`, `d` fire Extrude / Normal-to / ... ; the first time this turned the view, started Dimension ("Select two parts to measure") and left a stray plane part in the project. The same name typed into a finished side's badge ("Type a new number") works: `linkRelation r_013 expr "len"`, and `len-2*wall-2*clr` works too.
- Reproduced: 2 of 2 (`repro_a.js` G; box build). Also: after adding a parameter the focus leaves the Params boxes, so typing the next name fires hot keys as well (seen once: "wid" started the Rectangle tool).
- User impact: parametric work needs draw-with-numbers then re-type each as a name (4 extra actions per dimension).

### projects-14  Reload leaves an empty page with no word about the project
- Severity: confusing (looks like data loss)
- Steps: build the bracket (26 steps), wait, reload the page.
- Expected: README: "after a reload the last session is offered back"; `dec_save_on_every_edit`: "one line says where" the work is.
- Actual: empty scene, bar empty 2.5 s after load ("X | Y | Z | XYZ"), `snapshot().resume` null. The project is intact under "..." > Open > Recents ("Project 2027-01-01 03:58 - 26 steps - 2 min ago").
- Reproduced: 2 of 2 (bracket, box).
- User impact: a hobbyist who hits F5 believes the work is gone. Reopen the last project, or show the line.

### projects-15  A freshly drawn figure snapped to a body corner / the origin is not tied to it, so it does not follow
- Severity: confusing (same root as 01; owner default)
- Steps: box: select the floor, right-click > Sketch, R, click the inner corner (38,23,2), move inward, 7, Tab, 7, Enter, x4. Points land exactly on the corners, bar says "Under-defined: 8 degrees of freedom".
- Actual: to make the posts follow the walls I had to select 8 sides and click "On the edge of the body close to it: click to apply" for each (24 actions); one degree of freedom was still left and nothing shows which. Once done, len 80 -> 100 moved all four posts correctly.
- Reproduced: 1 of 1.
- User impact: with defaults, "snapped" means nothing later. Cost on this box: about 50 of the 230 actions were constraint repair.

### projects-16  No horizontal / vertical distance between two points; world axes cannot be picked in a sketch
- Severity: idea (missing for Fusion/Onshape users)
- Steps: open Sketch 1, select a corner, Shift-click the origin: offers are "Distance 39.05 mm" (straight line only), Same height, Same position across, Coincident. Shift-click on the X axis line inside a sketch picks only `w/XY` and the Shift-click on blank clears the whole selection.
- Actual: I could not say "this corner is 30 left and 25 below the origin". The bracket's profile therefore floated and moved 1 mm when the thickness changed (bbox -31..29, -26..24). "Fix in place" exists as an offer but is not what a parametric model wants.
- Reproduced: 1 of 1.

### projects-17  History rows of through holes still read "Extrude 5 mm" after the plate is 8 thick
- Severity: cosmetic / confusing
- Steps: bracket after t = 8: the four hole rows read "Extrude 5 mm"; the holes are 8 deep (volume proves it: the through-cut rule works, well done). Rows never say cut, hole or through in the default display. Twelve identical "Extrude 15 mm" rows on the knob.
- Expected: "Cut through" (dec_feature_through_cut says so for the detailed display) in the normal display too, and a feature name one can set (rename exists by double click, but 12 renames...).
- Reproduced: 2 of 2 models.

### projects-18  New extrusions start "not linked" and the Link button is gone after 6 s
- Severity: confusing (owner decision `dec_sketch_body_link`, `in_2862`, `in_3660`)
- Steps: E, 40, Enter: bar "Sketch and body fully independent, edits do not inform each other [Link to sketch]". I pressed Home, looked, and the button had gone; the click landed on nothing. Linking then took: History, find the row, click its chain icon. On the box I clicked 10 chain icons, on the knob 12, each one a rebuild.
- Actual vs a Fusion user's habit: a sketch edit not changing the body is the opposite of what history CAD does; there is no "link all" and no setting to start linked that I found.
- Reproduced: every extrude (about 30).
- User impact: parametric users pay one action per feature and get silently non-parametric models if they forget. Please consider a setting "new extrusions start linked" (and put it in the Fusion/SolidWorks/Onshape presets).

### projects-19  A dimension's badge sits on the geometry needed for the next pick, and a click on it unlocks the dimension
- Severity: confusing
- Steps: box, Sketch 3 on a post top (7 x 7 mm on screen about 50 px): lock the centre's distance to one edge (badge appears at (903,328)); now Shift-click the other edge's middle at (903,329).
- Actual: the click hits "Locked: click to unlock (keep it as a measurement)": `setRelationValue r_103 locked:false`, no message. The second edge is not selected.
- Reproduced: 1 of 1 (then avoided by clicking elsewhere on the edge).
- User impact: silent loss of a lock on small features.

### projects-20  Orbit by drag is steep and goes under the ground; N on a face seen from below looks from above
- Severity: cosmetic / confusing
- Steps: drag on blank space 150 px up: elevation goes from +1.07 to -0.35 rad (0.006 rad/px is fine sideways but a short vertical drag puts the camera under the part; `c4.png`, `b37.png`). With the camera at el -1.57 I clicked the part (picked the bottom face `f@0,0,-1,0`), pressed N: camera el +1.57.
- Reproduced: 4 times for the under-ground drag; N once.
- User impact: I lost the view about six times in three builds. A floor stop (or a stiffer last 10 degrees) would help; Home does not reset the elevation when it is negative? (Home kept el -0.2.)

### projects-21  Small things
- Save dialog proposes the file name "model", not the project's name; STEP `FILE_NAME('CAD model', ...)` and product "Body 1" likewise. (cosmetic)
- STL of a two-body project is one file with both shells by default; "Only the selected bodies" needs a body selected before Ctrl+S. A "one file per body" choice would suit box + lid. (idea)
- Settings in inches: "Arrow key step 0.0039 in (default)", grid "0.1 mm (default)" mix of units. (cosmetic)
- A cancelled Round repeat (Esc) leaves commands in the history (`batch addPart plane`, `deleteParts` per cancel; empty page, 2 of 2). Ctrl+Z then reports "Undid: deleting 2 points, 1 line" for something the user never did. (confusing)
- Typing a number with a figure still selected extrudes it: with the rectangle selected, right-click > Shape > Revolve mis-clicked, "360" + Enter made a 360 mm tall extrusion. Fine as a rule, surprising in this order. (seen once)
- Fillet: F, 5, Enter on the bracket's inside edge once answered "the model is still being worked out: try again in a moment" and needed a second Enter. Not reproduced on the demo box with 0 / 300 / 1000 ms waits (3 tries): report as seen once.
- Snap: starting a rectangle 2.2 mm from a body corner at fit zoom snaps onto the corner; zoomed in, x still went to -38 instead of -37.8 (grid). Dimensions fixed it. No way to switch snap off for one click that I found (there is a Setting). (friction)
- Hollow floor is drawn the same white as the page background in top view (`c17.png`): the box looks bottomless. (cosmetic)
- "Opened a project saved by CAD build 8f64cfc3 01-01_03:46 on 2027-01-01": build ids are not for users. (cosmetic)
- Ctrl+O opens the system file chooser directly (no Recents); fine, just different from "..." > Open.

## What a Fusion 360 / Onshape user would miss
- Polyline, auto H/V/coincident while drawing, dimensions shown on the sketch, free/fixed colouring, horizontal and vertical dimensions, dimension to the origin axes.
- Centre rectangle, midpoint/symmetry as a quick way to centre the USB cut-out (I dimensioned 34 from one edge, so it went off-centre at len = 100: my choice, but the centred way costs construction geometry).
- Feature pattern of any cut; pattern about the body's axis by default; mirror of features (4 posts = 4 rectangles + 8 constraints here).
- "Through all" as a visible word on the hole (the behaviour is there and right).
- Edge chain / tangent chain selection, select-other list for things behind each other, a way to pick hidden faces (I had to orbit for every inside corner; picks through the near wall landed on the wall, rightly).
- Linked-by-default features, rename in bulk, a feature tree that says what each row is.
- Measure: works well by selecting two things (distance shown at once), but no readout of body volume / mass / bounding size in the UI that I found; I read them from the export toast ("60 x 50 x 40 mm").
- One export per body.

## Worked well
- Numbers. Every volume and bbox matched hand calculation to 1e-6 or better; STL/3MF meshes are watertight with no degenerate triangles; STEP has the right solids, names and units; project save > reload > open is byte-identical in `snapshot().project`.
- Through holes stay through when the plate gets thicker (5 -> 8), with no option to remember. Fillet and chamfers survived the thickness change.
- Hollow: select the top face, Shape > Hollow, 2, Enter: exact open box in 6 actions.
- Parameters with formulas (`len-2*wall-2*clr`): box 80 -> 100 rebuilt 19 steps and two bodies exactly (53707.3367) in about 3.5 s, lid and lip included.
- Distance from a circle centre to a body edge: select both, a measured number appears, one click locks it; "Fully defined: nothing in this sketch can move" is clear and reassuring.
- Region picking without Trim (the D hole: circle + chord, click the big part, E -10) is nicer than Fusion.
- Export toast gives triangles, size and file size; the Save dialog explains each format in a line; 3MF keeps bodies as named objects.
- Inches end to end: typed 2.5 / 0.2 / 0.08 become exact 63.5 / 5.08 / 2.032 mm, History reads in inches, STEP and 3MF carry the unit.
- Undo grouped sensibly (one Ctrl+Z for a whole round repeat); "The whole body was cut away. Undo brings it back" is a good message.

## Earlier findings re-tried
- history-1 (formula with a parameter in a step's number box): partly still there in another place: names typed while drawing fire hot keys (projects-13); names in a sketch badge work.
- solid-1, history-2, history-3, sketch-1, sketch-2, sketch-4, files-1, view-02: not tried (outside the three builds).
- "The floating number box lands on the bottom bar" pattern: not seen in these builds at 1280x800.
- "Badges are drawn over ..." pattern: seen in a new form (projects-19: a badge over the next thing to pick).

## Launch view
- As a replacement for Fusion for everyday printed parts: not yet. The kernel, export and file round trip are ready; the sketch defaults are not.
- Must fix first: 04 (revolve gives a wrong diameter silently), 01/02/15 (nothing drawn is constrained by default, so the first dimension change bends or strands the part; at least make the CAD presets switch auto constraints and "start linked" on), 12 (STL in inches), 14 (reload looks like data loss).
- Should fix: 06 (feature repeat of a rim groove), 09 (Z then draw lands in the ground), 10 (typed line length dropped on click), 13 (names in draw chips), 03 (show dimensions in a sketch).
- The box with parameters shows what the app can do when the model is constrained: one number, two bodies, exact. Getting there took 230 actions, about 50 of them constraint repair and 22 link clicks.
- With those five must-fix items done I would ship it to hobbyists as a beta; today a Fusion user would hit 01 or 18 within the first ten minutes.
