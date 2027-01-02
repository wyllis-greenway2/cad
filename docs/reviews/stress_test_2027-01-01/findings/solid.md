# Solid operations: findings (tester `solid`)

All at 1280x800, headless Chromium (software GL), http://localhost:5173/. "demo box" = `/?demo=box` (40 x 20 x 20, volume 16000).
"My box" = empty page, mouse at (600,400), Z, R, click (500,300), type 40 Tab 30 Enter, Esc, type 20 Enter (volume 24000), built by `mkbox()` in `h.mjs`.
Scripts are in this folder; each finding names the one that shows it.

### solid-01  A figure larger than the face it is drawn on, extruded with a minus, ADDS a slab instead of cutting
- Severity: wrong-result
- Steps: /?demo=box. Move mouse to the top face centre (640,198), press C, click (640,198), type 100, Enter (a circle of diameter 100 on the top face, larger than the 40 x 20 face). Esc (the circle is selected, its arrow shows). Type -5, Enter.
- Expected: the owner's rule in `dec_extrude_cut_or_add_rule`: "if you extrude negative it cuts into that body". 5 mm faced off the top: volume 12000, height 15. Or a refusal.
- Actual: volume 51269.908, bbox [-50,-50,0]..[50,50,20], 8 faces: the box keeps its 20 mm height and a 100 mm disc 5 mm thick is added round its top (a mushroom). With -20 the whole box becomes a cylinder of diameter 100 (volume 157079.6 = pi*50^2*20). No message. History reads "Extrude 20 mm".
  With the circle's *inner* region clicked first (click on the face inside the circle, then -20) the app refuses correctly: "nothing would be left of the body (the cut takes all of it away)".
- Reproduced: 3 of 3 (two fresh pages). Scripts: `k1.mjs all`, `k2.mjs 100 -5`. Screenshot: `k2-100_-5-done2.png`.
- Cause (likely): the mode is read from the volume ("cut when the volume fell, else add", same decision); the whole circle as one figure is tried as an add and the union is larger, so it is an add. The sign typed is not looked at.
- User impact: facing off or trimming a part with an oversized sketch (a very common way to cut) silently grows the part instead. Undo recovers. I would fix before launch.

### solid-02  A typed size on a pulled face means two different things: positive sets the total size, negative is a distance
- Severity: wrong-result
- Steps: /?demo=box. Click the top face (640,198). Type 10, Enter. Undo. Click the top face, type -10, Enter. Undo. Click the top face, type 0, Enter.
- Expected: one meaning. Either "10" makes the box 30 high (a pull of 10, as in Fusion/Onshape press-pull and as the arrow drag suggests), or the box is labelled as a total height and "-10" is refused.
- Actual: "10" makes the body 10 high (volume 8000, bbox z 0..10): the number replaced the extrude's 20. "-10" also gives 10 high (20 - 10). "-19.99" gives 0.01 high. "5" on the side face (700,330) makes the box 5 thick. "0" and "-20" delete the whole body ("The whole body was cut away. Undo brings it back"), while Extrude says "a distance of 0 makes nothing". The box beside the arrow is titled "Size (mm)" only in its tooltip; nothing on screen says the number is a total. After a drag the box shows the total (25.2 after a drag of 5.2).
- Reproduced: 2 of 2 fresh pages. Scripts: `d1.mjs`, `d2.mjs`, `m2.mjs solid1` (there a typed -8 on the top face made "Extrude 12 mm").
- User impact: a person typing "5" to add 5 mm gets a 5 mm part; typing "0" deletes the part. `dec_edits_saturate` says an edit that would leave nothing is refused; here it is carried out. Fix or label before launch.

### solid-03  A refused key leaves a different number in the box, and Enter applies it (1e1 -> 11, 2mm+1 -> 2, 5--5 -> 0)
- Severity: wrong-result
- Steps: /?demo=box, click the edge (706,235), type 1e1, Enter. Or: click top face, ring > Shape > Hollow, type 2mm+1, Enter. Or an extrude with 5--5.
- Expected: the entry is refused as a whole, or the box shows plainly what will be applied and Enter needs a second press.
- Actual: "e" is refused with "That key is not allowed in a number box (digits, + - * /, brackets, a unit)", the box keeps "11", and Enter makes a fillet of 11 (volume 14961.327). "2mm+1" keeps "2mm" and makes a wall of 2 (volume 5632) where 3 was meant. "5--5" becomes "5-5" = 0.
- Reproduced: 2 of 2. Scripts: `b2.mjs fexp`, `d4.mjs oform`, `c4.mjs`. Same family as the earlier `history-1` (h*2 -> 2).
- User impact: a fast typist gets a wrong dimension with only a transient message. Scientific notation and a sum after a unit are both ordinary CAD input.

### solid-04  Fillet and chamfer larger than the part are made as cuts that shrink the part (by design), with wording that hides it
- Severity: confusing
- Steps: /?demo=box, click edge (706,235), type 25 (or 1in), Enter. Or press the Chamfer chip and type 25.
- Expected (Fusion/Onshape/FreeCAD habit): a refusal: the faces beside the edge are 20 wide.
- Actual: fillet 25: volume 10702.027, 5 faces, bbox y max 9.495, z max 19.495: the top face and the front face are gone and the part is 0.5 mm smaller in two directions. Fillet 50: the part is half as wide and half as high (bbox y -10..0, z 0..10, volume 2189.7). Chamfer 25: volume 4500, bbox y max 5, z max 15. Fillet 100: refused ("would take all of the body"), good.
  The message for the fillet says "the corner was cut away as far as the faces beside it allow" which is the opposite of what happened (it cut through and past them); the chamfer message is a 60-word sentence about "the kernel's own chamfer". A fillet of exactly 20 (the largest true round, volume 12566.371, exact) also gets the "could not be made as a smooth round" warning although the result is the smooth quarter round.
- Reproduced: 2 of 2. Scripts: `b2.mjs`, `b3.mjs`.
- Decision: `dec_edits_saturate` B (accepted): intended. My note is on the words and on the size of the surprise: overall dimensions of the part change from an edge treatment.
- User impact: a slip of a digit (25 for 2.5) reshapes the part and the step reads "Fillet 25 mm". Not a blocker; rewrite the two messages to say "the part got smaller".

### solid-05  Fillet 1000000000 is accepted and shaves the part; extrude and primitives accept 1e9 mm and 0.000001 mm
- Severity: wrong-result (fillet), idea (the rest)
- Steps: /?demo=box, click edge (706,235), type 1000000000, Enter.
- Expected: "would take all of the body", as 100 and 1000 say.
- Actual: a step "Fillet 1000000000 mm" is made: volume 15996.161, 6 faces, bbox y max 9.995 (the front face moved in by 0.005 mm). Message: the usual "could not be made as a smooth round".
  Also: extrude 1000000000 on a circle gives a body 1,000,000,020 mm high with no remark (bbox z max 1000000020); pull a face to 1e9 likewise; Models > Solids > Box width 1e9 makes a 1000 km box; Sphere diameter 1000000000 left "Working..." on screen with no body statistics after 4 s. Extrude 0.000001 adds a step and a boss one nanometre high (faces 6 -> 8, volume unchanged); extrude -0.000001 adds a step that changes nothing (history 4 -> 5, faces unchanged). Fillet and hollow refuse under 0.01 mm with a clear message; extrude and push/pull have no such floor.
- Reproduced: 2 of 2 (fillet), 1 of 1 each for the others. Scripts: `b2.mjs fhuge`, `c4.mjs`, `e4.mjs`.
- User impact: mostly harmless, but a numerically broken fillet should be refused, and a nanometre boss is a sliver that will break later steps and exports.

### solid-06  Fastener tool: the holes are cut at the screw's nominal size (3.000 mm for M3), not at the fit the panel shows ("normal (3.4 mm)")
- Severity: wrong-result
- Steps: /?demo=box. Right-click (1100,600) > Shape > Fabricate > Fastener tool. Click the top face (600,210). Type: "Clearance hole", Size M3, Fit "normal (3.4 mm)" (the default). Leave "Hole diameter" empty (its hint: "empty: screw size, with the fit as clearance"). Press Cut.
- Expected: four through holes of 3.4 mm: 4 * pi * 1.7^2 * 20 = 726.3 mm3 removed.
- Actual: volume 15434.513, so 565.487 removed = 4 * 141.372 = four holes of diameter 3.000 (computed back from the volume: 3.0000000001). Fit "loose (3.6 mm)" gives the same volume. Typing 3.4 in "Hole diameter" gives 15273.664 = four holes of 3.400, so the typed box works and only the default is wrong. Countersunk M3 (the tool's default type): 164.413 removed per hole = a 3.0 hole plus the 6.72 x 90 degree countersink, again not 3.4.
- Reproduced: 4 of 4 fresh pages (clearance normal, clearance loose, countersunk twice). Scripts: `q3.mjs`, `q4.mjs`, `q1.mjs fastener`.
- Cause: not found. `operation/fasteners.ts:160-169` (`holeStandard`, `holeNumbers`) does take the fit; the number is lost somewhere between the panel and the step that is cut.
- User impact: every default fastener hole is a zero-clearance hole; a printed or machined part will not take its screw, and the panel says otherwise. Fix before launch.

### solid-07  Models > Solids: choosing a primitive swings the view to the top, and nothing is drawn while it is placed and sized
- Severity: confusing (the missing preview may be a headless artefact; please look once in a real browser)
- Steps: /?demo=box (view from the corner). Right-click (1150,650) > Models > Solids > Box. Click the top face of the demo box at (640,198). Type 10 in Width, Depth, Height. Create.
- Expected (`dec_solids`: "a click places it on the ground or a face, the solid is seen as it will be"): the box stands on the top face where I clicked and is visible before Create.
- Actual: as soon as Box is chosen the camera turns to the top view, so (640,198) is no longer the top face but ground behind the body; the new box lands on the ground at y 19..29 (bbox y max 29.11, z max 20). While the pointer moves the Width and Depth boxes follow it (9.46, 6.62) but no rectangle or ghost solid is drawn (screenshots `e1-box2.png`, `g4-onface-prev.png`). In the top view a new solid dropped on an existing body goes to the ground *inside* it (bbox z max stayed 20), where it cannot be seen or clicked.
- Reproduced: 2 of 2. Scripts: `e1.mjs`, `g4.mjs`, `g3.mjs touch`.
- Also: primitives are under Models, not under Shape where push/pull, revolve and Boolean are: I looked in Shape first.
- User impact: the first solid a Tinkercad user drops goes somewhere unexpected. Not a blocker.

### solid-08  Primitive sizes: quiet corrections and a wrong message
- Severity: confusing
- Steps: Models > Solids > Box, click, then in Width type each of: abc; -5; 0.0001; (empty). Polygon prism Sides 3.5. Cone "Top diameter" -5.
- Actual: "abc" and empty make a 20 wide box with no remark (the box still shows "abc"); -5 makes a 5 wide box; 0.0001 is refused with "Every size must be above 0" (it is above 0; the real floor is not said); Sides 3.5 silently makes 4 sides, while 2 and 1000 get "the sides are a whole number from 3 to 64"; cone top -5 is taken as 5.
- Good: all volumes are exact (box 8000, cylinder 6283.185, cone 2094.395, hex prism 5196.152, square pyramid 1333.333, sphere 4188.790, torus 1233.701, frustum 20/30 9948.377); formulas and units work in the boxes ("10*2+5", "1in", "2 cm" gave 25 x 25.4 x 20).
- Note: "Diameter" of a prism or pyramid is across corners, so a 4-sided pyramid of "Diameter 20" has a 14.14 mm side and stands as a diamond to the axes. A label "across corners" would save a surprise.
- Reproduced: 1 of 1 each (2 for abc and -5). Scripts: `e3.mjs`, `e4.mjs`.

### solid-09  Revolve turns about a side of the figure itself by default, not about the longer axis line drawn beside it; the hint says "the longest straight line"
- Severity: confusing
- Steps: empty page, mouse at (600,400), Z. R, click world (10,0), type 10 Tab 20 Enter. L, click world (0,-5) and (0,30) (a 35 mm line on the Y axis). Esc, Esc. Click inside the rectangle. Right-click > Shape > Revolve. Type 360, Enter (without clicking the line).
- Expected: a ring about the drawn line (the longest straight line in the sketch): pi*(20^2-10^2)*20 = 18849.6. Or no default and a prompt to pick the axis.
- Actual: a solid cylinder of radius 10 about the rectangle's own left side: volume 6283.185, bbox x 0.03..20.03. The bar says "turning about the longest straight line: click another line, a point or a face to move the orb there, or click the orb to turn it any way" ("orb" is not explained). Clicking the line first gives the ring (4721.8 for the default 90 degrees, exact for my 10.03 offset).
- Also: the default angle is 90 degrees; a lathe part nearly always wants 360.
- Good: 720 and 1e9 give the full turn, -90 turns the other way (1570.796, exact), 0 is refused with a clear sentence, "45+45" works, a profile that crosses its axis is made as the union (cylinder r 9.99, volume 6270.625, exact).
- Reproduced: 2 of 2. Scripts: `r2.mjs`, `r1.mjs`, `r3.mjs`.

### solid-10  Revolve with a spiral advance smaller than the figure's height gives a body with no faces or edges and 0.8 % too much volume
- Severity: wrong-result (small)
- Steps: as solid-09, but in Revolve type 360, Tab, 10 (advance per turn), Enter.
- Expected: exact geometry; the volume of a helical sweep of this rectangle over one turn is the same as the plain turn, 6283.185.
- Actual: volume 6335.554, kernel faces and edges are null, bbox z -9.935..9.944 where the radius is 10: a faceted body. 90 degrees with advance 5 is exact (1570.792, 6 faces).
- Reproduced: 2 of 2 fresh pages. Script: `r2.mjs 10 360/10`. With an advance of 25 (more than the figure's 20 mm height, so the turns do not overlap) the body is exact again: 6283.192, 6 faces. So it is the overlapping-turns case (`dec_spiral_extrude`, `in_1344`) that falls back to facets.
- User impact: a spring or thread made this way is an approximation with no faces to pick; `dec_scope_real_cad` promises exact geometry. Say so in the step, at least.

### solid-11  A circle that overhangs its face is not selected after Esc, and typed numbers then do nothing, silently
- Severity: confusing
- Steps: /?demo=box. Mouse on (640,198), C, click, type 30, Enter, Esc. Type -20, Enter.
- Expected: as with a circle of 10 (inside the face) or of 100 (round the whole face): the figure is selected after Esc and the number starts an extrude.
- Actual: nothing is selected (the circle is cut into three regions by the face's edges), the digits are swallowed, Enter does nothing, no message; the sketch stays open. Clicking the region inside the face first and typing -20 works and is exact (volume 4960.315 = 16000 - 551.984*20; the body is cut in two).
- Reproduced: 3 of 3. Scripts: `k2.mjs 30 -20`, `k3.mjs`.

### solid-12  "Part cutter" in the Shape ring does nothing visible when chosen with nothing selected
- Severity: confusing
- Steps: /?demo=box, right-click (1100,600) > Shape > Part cutter.
- Actual: the ring closes; no tool in the bar, no message, `tool` is null. Every other Shape item says what it needs ("Select a flat face of the body first (Esc to leave)").
- Reproduced: 2 of 2. Scripts: `a2.mjs`, `a3.mjs`. Not explored further.

### solid-13  Boolean: wording and small dead ends
- Severity: confusing
- Steps: two overlapping bodies, right-click > Shape > Boolean > Subtract, click the body to keep, click the cutter.
- Actual: the choices are "Fuse positive", "Delete negative", "Cut at intersections". Keeping the cutter means unticking "Delete negative", which I found only by trying. Enter with one body picked, with none, or with the same body clicked twice does nothing and says nothing new. Faces selected before opening the tool are ignored (the prompt asks for bodies again).
- Good: the numbers are exact: add 18001, subtract 15001, intersect 999, B minus A 2001, cutter kept 18001 in two bodies (for a 30 x 10 x 10 box overlapping the demo box by 9.99 mm). The preview with + and - badges shows the pocket before Enter. Esc leaves both bodies whole.
- Reproduced: 2 of 2. Scripts: `g2.mjs`, `g5.mjs`.

### solid-14  A click that misses, or a click on another edge, applies the open operation
- Severity: idea
- Steps: /?demo=box, click the top face, type 30, then click the edge (706,235) instead of pressing Enter. Or in Sweep, click beside the next path line.
- Actual: the pull is applied (body 30 high) and the edge is selected; the sweep is made with the path picked so far (one line, volume 847.665 = pi*9*29.98, exact). This is the documented "click in blank space to leave an operation", but it also fires on clicks that are not on blank space, and for a multi-pick tool like Sweep a near miss finishes the job early.
- Reproduced: 2 of 2 (sweep), 1 of 1 (pull). Scripts: `q1.mjs escmid`, `s1.mjs`.

### solid-15  After an extrude made from the top view the screen shows a white rectangle
- Severity: cosmetic
- Steps: empty page, Z, R, click (500,300), 40 Tab 30 Enter, Esc, 20, Enter.
- Actual: the view stays straight down, the new body is a white rectangle with a thin outline, and the bar says "Sketch and body fully independent, edits do not inform each other" (still there from the last round). Nothing shows that a solid now exists (`c1-box.png`). A small turn of the view after the first extrude would.
- Also cosmetic: the little world-plane panes at the origin are drawn through bodies: on the demo box a grey sliver shows on the front face at about (725,365) and a teal patch under the box at (665,465) in every screenshot.

## Not covered (out of time)
Loft; a self-intersecting sweep (basic sweep of one line is exact); text on a body; draft (I found no draft tool in the Shape ring, and extrude has no draft, through-all, to-face or two-direction option: only a signed distance. A -1e9 cut is clipped to the body, so "through all" can be typed as a large number: volume 22429.204 exact); Split body beyond one run (typed 5 on the top face: a copy cut in two, total volume 32000, exact).

## Worked well
- Every volume I could compute by hand matched to the last digit printed: fillet (15785.398), max fillet (12566.371), chamfer (15500), two-distance chamfer (15000), fillet of a whole face with corner blends (15404.130), through hole (22429.204), blind pocket, boss, hollow closed (6784) and open (5632), outward hollow with a minus (7232), thin-wall limits (9.99 of 10), booleans, revolve, all primitives.
- 60 steps on one body (30 pockets): no slow-down (about 4.5 s per pocket including my waits, first and last alike), volume exact (15717.257), 60 undos and 60 redos return exactly the same body, a fillet after them is exact.
- Refusals that leave the model intact and read well: fillet "would take all of the body", hollow "the body is thinner than twice the wall somewhere", "nothing would be left of the body (the cut takes all of it away)", extrude "a distance of 0 makes nothing", "under 0.01 mm, the least a fillet or a chamfer can be", revolve "an angle of 0 turns nothing".
- Formulas and units in the number boxes: "10/2", "10+5", "-(3+2)", "20*2", "5mm", "1in", "2 cm" all right. "1/0" is refused with a sentence.
- Esc during any operation left the body untouched; Ctrl+Z and Ctrl+Y were consistent everywhere I tried; no console or page error in about 150 page loads.
- Variable fillet: three stations with their own boxes on the edge, preview matches the result.

## Earlier findings re-tried
- solid-2 (variable fillet handles shifted): fixed (handles sit at the start, middle and end of the edge; `b3-var-typed.png`).
- solid-4 (editing a fillet to an impossible size commits it): fixed (edit 5 -> 100 is refused, "That size cannot be made: a fillet of that size would take all of the body", the edit stays open, body unchanged).
- "made as a region" message: reworded, better, but see solid-04.
- -100 on a fresh face deletes the whole body: still there in the form of solid-02 (0, -20 and -25 on the top face delete the body, with a message).
- history-1 family (refused letters leave a number that is applied): still there, see solid-03.
- "Sketch and body fully independent, edits do not inform each other": still there.
- solid-1 (hole depth edited with a minus): not re-tried properly (the recipe's coordinates are for 1200 wide; at 1280 the click took the top face).
- ring blur over the reason: not tried.

## Launch view
- The kernel side of this area is in good shape: geometry is exact, it survives long histories, and refusals are mostly clear. I would be comfortable showing it.
- Three things give a wrong part without saying so and should be fixed first: fastener holes cut at nominal size instead of the fit shown (solid-06), an oversized figure with a minus adding material (solid-01), and the two meanings of a typed number on a face, with 0 deleting the body (solid-02).
- Next: a refused key must not leave a different number to be applied (solid-03); refuse the 1e9 fillet and put a floor and a ceiling on extrude sizes (solid-05).
- Words: the oversize fillet/chamfer notes, "Fuse positive / Delete negative", "orb", "Sketch and body fully independent".
- Not tested by me and worth a pass before launch: loft, sweep along a bent path, text on a body, the primitive's preview in a real browser.
