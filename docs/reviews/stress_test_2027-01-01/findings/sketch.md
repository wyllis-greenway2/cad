# Sketch area: findings (tester `sketch`, 2027-01-01)

All at viewport 1280x800, mouse, http://localhost:5173/ (empty start), headless Chromium + software GL.
Scripts and screenshots are in /tmp/claude-0/s/782312896254/scratchpad/t/sketch/ . `h.mjs` holds the helpers
(`con` = right-click ring > Constraints > item, then click the parts; `dim` = click the part(s), type a number, Enter;
`at` reads a part's screen place from the read-only scene so clicks land on the moved geometry).
"Slot" below = press Z; L, click (400,500), (700,500), Esc; L, click (700,400), (400,400), Esc; ring > Sketch > Curve,
click (700,500), (700,400), (760,450), then (400,400), (400,500), (340,450), Esc; Tangent on each line/arc pair (4x);
Horizontal on the bottom line; select bottom line, type 40 Enter; select each arc, type 8 Enter.

### sketch-01  "Delete constraints to proceed" after a refused drag deletes the arc's own internal constraint and leaves a broken arc with tangents that no longer hold
- Severity: wrong-result
- Steps: build the Slot, then ring > Constraints > Fix, click the bottom-left corner (bar: "Fully defined: nothing in this sketch can move"). Click blank (1150,120). Drag the top-right corner (where top line meets right arc, about (761,366)) by (+120,-90). The drag is refused, four things flash red and a button "Delete constraints to proceed" appears at (622,87). Click it.
- Expected: the fewest user constraints that block the drag are removed (for example the fix or one radius), and the figure stays a valid slot: arcs stay arcs, the four Tangent constraints that are still listed still hold.
- Actual: 4 relations are deleted in one go: `arcEnds` of the right arc (r_003, an internal relation that keeps both arc ends at one radius), Horizontal, Radius 8 and Fix. After it: right arc centre (11.824,-2.457), ends (11.503,-13.901) and (22.946,10.724): the ends are 11.45 mm and 17.25 mm from the centre, so it is no longer a circular arc. The four `tangent` relations are still in the model, but the top line meets the right arc in a visible sharp corner. Extruding it 10 gives a body (vol 11424, 6 faces) from this outline with no word. Bar before the click names it with a code word: "the arcEnds constraint, the Horizontal constraint, the Radius constraint (4 flash)". One Ctrl+Z puts all four back ("Undid: deleting 3 constraints, 1 dimension").
- Reproduced: 2 of 2. Script: g1.mjs (arg 1), g1b.mjs. Screenshots: g1-refused.png, g1-deleted.png
- User impact: one click on the offered button silently destroys much more than needed and leaves geometry that contradicts the constraints shown; I would fix before launch (never offer to delete arcEnds; delete the fewest).

### sketch-02  A line with typed length 0 is made: a zero-length line with no message
- Severity: broken
- Steps: Z; L; click (500,400); move to (600,400); type 0; Enter.
- Expected: "Nothing is made: the size must be above 0" as the circle tool says for 0 (and as a second click on the first point says: "Second point is on the first").
- Actual: a line whose two ends are both at (-13.24, 0) is added (1 history step), selected, with a "Horizontal: click to apply" offer; no length constraint, no message. It is invisible on screen.
- Reproduced: 2 of 2. Script: f2.mjs (D), g1.mjs (arg 2). Screenshot: g1-line0.png
- User impact: invisible degenerate geometry in the sketch that can later upset closed-outline detection and the solver; not a blocker alone.

### sketch-03  Typed sizes: a negative number or a negative formula result is silently made positive; "e" is dropped from 1e9; letters typed by mistake fire tool keys
- Severity: confusing
- Steps: Z; C; click (400,300); move to (470,300); type the text; Enter. Read the diameter.
- Actual: "-10" -> diameter 10 locked; "5e-7" is shown in the box as "5-7" and gives diameter 2 (= |5-7|); "1e9" is shown as "19" and gives 19; "1e400" -> 1400; "abc" -> the c restarts the circle tool and the first point is silently lost; line "-20" -> length 20. "0" and "0.001" are refused with a clear sentence; "10+5", "2*(3+4)", "1in" (25.4), "2 cm" (20), "10,5" (10.5), "1/3", ".5", "=5", "10mm" all work correctly (good).
- Expected: a negative size is refused with a sentence (or flips the direction for a line/rectangle); a formula whose result is negative is refused.
- Reproduced: 2 of 2 (b1.mjs, g1.mjs arg 2).
- User impact: a typo gives a plausible wrong size with no word. Low, but cheap to fix.

### sketch-04  Polygon tool: the hexagon is held only by "equal sides"; dragging one corner makes an irregular hexagon
- Severity: wrong-result (CAD design)
- Steps: Z; ring (right click at (1000,200)) > Sketch > Polygon; click (500,400), click (600,400); Esc. Drag the corner at upper right (e_001.p1) by (+60,-70).
- Expected: a regular polygon stays regular (Fusion/Onshape keep it on a construction circle; only centre, size and turn are free: 4 degrees of freedom).
- Actual: only 5 `equalLength` relations are stored; bar says "Under-defined: 7 degrees of freedom". After the drag the corners are (-3.09,2.57) (-2.84,14.85) (-14.08,9.89) (-23.21,1.67) (-19.26,-9.96) (-7.01,-9.07): equal sides, unequal angles. The typed Diameter is also not kept as a dimension.
- Reproduced: 2 of 2. Script: f1.mjs B. Screenshot: f1-B.png
- User impact: a hex for a nut or a wrench flat cannot be trusted after any drag, and it cannot be fully defined without a lot of hand work. Should be fixed before launch, or at least before calling it a polygon tool.

### sketch-05  Line tool does not chain: each pair of clicks is a separate line, so a closed outline needs every corner clicked twice
- Severity: confusing (known, `sketch-line-no-chain`, not decided)
- Steps: Z; L; click (300,500), (520,520), (560,330), (330,300), (300,500).
- Actual: 2 unconnected lines (4 points), and a third line started. To chain, each corner must be clicked a second time (click-click on the same vertex), which works and shares the point.
- Expected (every other CAD): the next segment starts where the last ended until Esc/double click/closing.
- Reproduced: 2 of 2 (c1.mjs, c2.mjs). Screenshot: c1-before-close.png
- User impact: the first thing a CAD user tries (draw an outline with L) gives scattered segments; high on my list for launch.

### sketch-06  A typed angle on a line shows a closed padlock but no angle is kept (only the length)
- Severity: confusing
- Steps: Z; L; click (500,300); move to (600,300); type 30, Tab, 45, Enter.
- Actual: both boxes show "Locked: the number typed is also a constraint, this size is kept"; the line is made 30 long at 45 degrees, but only `length 30 locked` is stored. Dragging an end turns the line freely.
- Reproduced: 2 of 2 (f2.mjs D3, k1.mjs). Same family as earlier sketch-4/sketch-5 (padlock over a number that is not kept).

### sketch-07  Refusal text uses the code word "arcEnds"
- Severity: cosmetic
- Steps: as sketch-01 up to the refused drag. Bar/state message: "that cannot be done without breaking other constraints: the arcEnds constraint, the Horizontal constraint, the Radius constraint (4 flash) hold what it would move".
- Reproduced: 3 of 3 (e3.mjs, g1.mjs).

### sketch-08  A line that snapped vertical is not held vertical: a later constraint tilts it with no sign
- Severity: wrong-result (CAD design; small numbers, silent)
- Steps: Z; L, click (640,200), (640,600), Esc (a line exactly on the Y axis: x = 0 at both ends). C, click (500,350), (540,350); click (820,450), (850,450); Esc. Ring > Constraints > Symmetric; click the first centre, the second centre, then the line.
- Expected: the axis line stays vertical (it was drawn along the Y axis and looks vertical), or the app says that it is free.
- Actual: the line's ends move to (0.064, 18.92) and (-0.037, -18.92): tilted by about 0.15 degrees. Nothing on screen shows it. No Vertical (or on-axis, or origin) relation was made when the line was drawn; the rectangle drawn from the origin is likewise not tied to it (a "Fix to origin: click to apply" offer only appears when the corner is selected later).
- Reproduced: 2 of 2. Script: r1.mjs (arg 2). Screenshot: r1-sym.png
- Decision: `dec_hints_place_only` (hints place, they do not constrain) is the owner's choice; the consequence here is the finding.
- User impact: parts come out a fraction of a degree off square without the user ever knowing; people coming from Fusion/Onshape assume a line drawn on the snap is kept so. I would at least mark lines that look H/V but are not held, before launch.

### sketch-09  An angle between two lines that do not share a corner cannot be dimensioned, and typing a number with two lines selected gives a misleading sentence
- Severity: broken (missing basic dimension)
- Steps: Z; L, click (300,500), (500,470), Esc; L, click (320,300), (520,350), Esc. (a) Click one line, Shift-click the other, type 30, Enter. (b) Ring > Constraints > Angle, click both lines.
- Actual: (a) no number is offered for the pair; the bar says "That number has nothing to go to: select two parts to measure (corners or lines)" although two lines are selected. (b) "The lines do not share a corner (Esc to leave)", and nothing is made. 0, 400 and -45 typed afterwards do nothing either.
- Expected: the angle between any two lines can be measured and locked (every sketcher does this), or the sentence says what to do instead.
- Reproduced: 2 of 2. Scripts: q1.mjs (arg 1), r1.mjs (arg 1). Screenshot: r1-angle.png
- User impact: a common dimension (angle of a slanted side to a base it does not touch) is not available; workaround is a construction line. Not a blocker, but the sentence must be fixed.

### sketch-10  In an open sketch, a click on a sketch circle that a body edge lies on picks the body's edge first; Delete then says "An edge or face cannot be deleted"
- Severity: confusing
- Steps: http://localhost:5173/?demo=box . C, click the top face at (620,230), move to (680,230), type 10, Enter, Esc. E, type -5, Enter (a 5 deep hole; volume 15607.30, correct). Click "Link to sketch" (619,771). History (29,29) > click the "Sketch 2" row > press the pencil on the bottom bar (646,771) ("Sketch 2 is open"). Close History. Click blank, then click the circle's rim (about (752,324)). Press Delete.
- Actual: first click selects `b/body/e@...` (the hole's edge; bar offers Fillet / Chamfer) although Sketch 2 is the thing being edited; Delete: "An edge or face cannot be deleted: select the body, or change its steps in History". A second click on the same spot gets the sketch circle ("2 of 3 here").
- Expected: while a sketch is open its own geometry wins the first click.
- Reproduced: 2 of 2. Scripts: m2.mjs, m2b.mjs. Screenshot: m2-pick.png
- Good to know (same run): with the link on, typing 20 on the circle gave volume 14671.45, which is right (the 20 mm circle hangs over the face edge; 16000 - 5 x 265.72), 200 gave 12000 (right), deleting the circle gave 16000 with "Extrude 5 mm has lost a line of its sketch: open the sketch and draw it again there, Unlink the body, or undo" (clear, though it says "a line" for a circle, and there is no warning before the delete), and Ctrl+Z brought the hole back.

### sketch-11  Each Esc-Esc then a new shape starts another sketch on the same plane, and closed regions are formed across different sketches
- Severity: confusing
- Steps: Z; R, click (300,250), (500,450), Esc, Esc. C, click (800,400), (860,400), Esc, Esc. C, click (500,350) (on Sketch 1's right side), (560,350), Esc, Esc. Click at (470,350) (inside the half of the last circle that lies in the rectangle). E, type 10, Enter.
- Actual: three sketches (labels "Sketch 1 | Sketch 2 | Sketch 3" on one plane) for what the person thinks of as one drawing. The half-disc between Sketch 3's circle and Sketch 1's side is one selectable figure (bar: "Sketch 1. 1 of its 3 figures is selected") and extrudes to a body of 504.99 (= pi x 5.67^2 / 2 x 10, right number). The circle clicked onto Sketch 1's side gets no on-line relation, so the figure is an accident of position.
- Expected: either sketches are separate (no figures across them), or shapes drawn on a plane that already has a sketch go into it. Today it is half of each.
- Reproduced: 2 of 2 (n1.mjs; f2.mjs D3 shows the second sketch appearing). Screenshot: n1-two.png, n1-two-ex.png
- Note: with the ring (right click > Sketch) the bar does say "A new sketch begins here. Sketch 1 is already on this plane" with an 'Edit "Sketch 1"' button, and the old sketch is drawn hatched grey: that part is clear and good. With the keys R / C / L after leaving, nothing is said.

### sketch-12  One Escape too many leaves the sketch
- Severity: confusing
- Steps: in an open sketch with a tool on: Esc puts the tool away, Esc again clears the selection, Esc again ends the sketch ("Sketch ended | Edit sketch"). With nothing selected the second Esc already ends it.
- Actual: people press Esc until "everything is off"; here that closes the sketch, and the next shape drawn goes to a new sketch (sketch-11). The "Edit sketch" button that appears is a good way back, but it goes away.
- Reproduced: many times (e2.mjs, f1.mjs).
- Idea: Esc never leaves a sketch (Fusion, Onshape); only the Exit button does.

### sketch-13  Constraint tools: one use and they drop; a click on blank with one armed drops it with no word; the right click means "ring" or "apply" depending on state
- Severity: confusing
- Steps: ring > Constraints > Tangent, click a line and an arc: made, tool gone. For four tangents the ring is opened four times (right click, Constraints, Tangent = 3 clicks each). With the tool armed, a click that misses (geometry moved after the last solve) drops the tool silently and a following Esc ends the sketch.
- Also: the Dimension key D says "Select two parts to measure (corners or lines)" but one click on a line ends the tool with that line's length (known, `precise-dimension-tool-one-click`, "not built yet"); a click on a circle's middle says "that cannot be used here".
- Reproduced: 3 of 3 (e1.mjs, e2.mjs, c3.mjs).
- Idea: keep a constraint tool on until Esc, as the drawing tools are.

### sketch-14  Offset copy is a free copy: no offset distance, no horizontal/vertical kept (earlier sketch-5, still there)
- Severity: confusing
- Steps: Z; R typed 60 x 40; C inside; Esc. Click inside the rectangle (650,450), ring > Sketch > Offset, type 5, Enter.
- Actual: 4 new lines at 5 mm outside, no relations added; bar goes to "Under-defined: 13 degrees of freedom". (-30 is refused with a good sentence: "That offset leaves nothing: it passes the middle. Type a smaller number".)
- Reproduced: 1 of 1 here + earlier round. Script: k2.mjs (4). Screenshot: k2-offset.png

### sketch-15  After a reload in the middle of sketching the page comes back empty with no word
- Severity: confusing (files area; seen from the sketch side)
- Steps: Z; R, typed 60 x 40, Enter; start a second rectangle (click (800,300), type 25); reload.
- Actual: empty page, nothing offered, no sentence. The rectangle is safe: "..." > Open… > Recents > "Project <date> · 1 step · just now" opens it (9 parts, 6 relations). The half-drawn second rectangle is gone (expected).
- Reproduced: 3 of 3 (q3.mjs, q4.mjs).
- User impact: looks like data loss until Recents is found.

### sketch-16  Absurd sizes are taken without a word
- Severity: cosmetic
- Steps: Z; C, click (640,400), type 100000000, Enter. Home.
- Actual: a 100 km circle, locked; the whole screen turns teal; Home cannot show it (camera stops at distance 5000). Polygon: Edges typed 1000 becomes 10 (the box stops taking digits past 64) with no sentence; Edges 2 now says "A polygon has at least 3 edges: 3 is used" (good).
- Reproduced: 2 of 2 each (q1.mjs arg 3, s1.mjs). Screenshot: q1-huge-fit.png

### sketch-17  Two constraints can fold two lines onto each other with no word
- Severity: idea
- Steps: two free lines; Parallel, Equal, then Coincident on their right ends.
- Actual: both lines now have identical ends (-20.949,4.688)-(-4.718,1.241): one hides the other, the sketch shows one line. No warning that geometry is now doubled. (Two identical circles drawn on top of each other are likewise accepted; extrude gives one cylinder of the right volume 3141.59.)
- Reproduced: 2 of 2. Script: k3.mjs (2).

### sketch-18  What the sketch tells about its state
- Severity: idea
- Good: the bar says "Under-defined: N degrees of freedom" and "Fully defined: nothing in this sketch can move", and the count was right at every step I checked (two lines 8, +2 arcs 10, each tangent -1, horizontal -1, length -1, each radius -1, fix -2 = 0).
- Missing: nothing shows WHICH parts are still free (no colour change for defined geometry; a fully defined slot looks the same as a free one, see e3-c.png), and locked dimensions are only shown for the selected part (owner's choice, `in_2691`), so one cannot read a finished sketch at a glance or check it against a drawing. A "show all dimensions" switch in easy reach would answer both.
- A refused drag shows only the red flash and the button "Delete constraints to proceed" at the top of the screen (622,87); the sentence that says why is not on screen in that case (g1-refused.png), while other messages sit at the bottom.

### sketch-19  A new extrusion starts "independent" for a plain figure but "Linked" for a figure made of pieces
- Severity: confusing
- Steps: (a) circle, E, 10, Enter: bar "Sketch and body fully independent, edits do not inform each other [Link to sketch]". (b) bow-tie of four lines (or a rectangle with a circle trimmed into a keyhole), click one lobe, E, 10, Enter: bar "Linked. Edits to body or sketch inform each other [Unlink from sketch]".
- Expected: one default (`dec_sketch_body_link`: new extrusions start not linked).
- Reproduced: 2 of 2 for (b) (f2.mjs F, k3.mjs 1), 3 of 3 for (a).

### sketch-20  A measured "Angle 84.42°" is offered between a line and the arc it is tangent to
- Severity: cosmetic
- Steps: Slot; select a line and its neighbouring arc. A bubble "Angle 84.42° (measured: click the number to type one and lock it)" appears (the angle to the arc's chord, it seems). For a tangent pair the number means nothing to the user and locking it would fight the tangent.
- Reproduced: 2 of 2 (e1.mjs, e3.mjs).

## Worked well
- The solver: a slot with 4 tangents, horizontal, length 40, two radii and a fix came out exactly right, and stayed right after radius 8 -> 12 and length 40 -> 25 (every end checked against its centre to 0.001). Redundant constraints are answered with "Already true of this sketch (other constraints make it so), so it was not added" and an "Add as read-only" choice; contradictory ones are refused with the blocking dimension flashing and "Delete constraint to proceed". "It is held level already: it would have no length" for Vertical on a horizontal side is a model message.
- Typed sizes: formulas and units (10+5, 2*(3+4), 1in, 2 cm, 10,5, 1/3, .5) all give the right number; 0 and 0.001 are refused with a clear sentence.
- Trim: cutting a rectangle side and a circle into a keyhole keeps the pieces joined (on-circle, coincident, vertical relations are added); the extruded keyhole has the right volume (9459.97). Self-crossing outline: each lobe is its own figure with the right volume (894.92).
- Sketch on a body face and on all three base planes: right plane, right volumes (6000 each; hole 15607.30). Linked sketch edits rebuild the body with correct numbers.
- Undo/redo: one step per shape (with its typed sizes), per constraint, per delete; the bar names what was undone ("Undid: 4 points, 4 lines").
- Deleting a side or a corner that a dimension hangs on removes the dimension cleanly and undo restores all of it.
- 191 rectangles (764 lines, 764 relations) in one sketch: drawing slows from about 0.27 s to 0.5 s per rectangle, drag and undo still answer in 1-2.5 s on this slow machine. No page errors or console errors in any run.
- "A new sketch begins here" with the old sketch hatched grey and an 'Edit "Sketch 1"' button is clear.

## Earlier findings re-tried
- sketch-1 (refused typed dimension never clears): fixed (red and box gone after 8 s; a blank click does not re-submit).
- sketch-2 (trim in one sketch cuts another's line): fixed ("That is part of Sketch 1: edit that sketch to trim it").
- sketch-3 (several undos for one typed shape): fixed (one undo).
- sketch-4 (negative typed size, padlock but no lock): changed: now locked at the positive value without a word (see sketch-03).
- sketch-5 (offset / arc height padlock, copy has no constraints): offset still there (sketch-14); arc now asks "Radius" while drawing; the typed arc radius was not re-tried.
- sketch-6 (trim shows a ruler): fixed (scissors on the bar and at the pointer).
- sketch-7 (polygon Edges 2): fixed with a sentence; 1000 becomes 10 silently (sketch-16).
- sketch-8 (number chip on the bottom bar): not tried.
- sketch-line-no-chain: still there (sketch-05).
- precise-dimension-tool-one-click: still there (sketch-13).

## Launch view
- The constraint solver and the numbers are trustworthy; I found no wrong solve and no crash in about 40 runs. That is the hard part and it is in good shape.
- Must fix first: sketch-01 (the offered button deletes an arc's internal constraint and leaves a broken outline) and sketch-02 (zero-length line).
- Should fix first, because every CAD user will hit them in the first ten minutes: the line tool does not chain (sketch-05), the polygon is not regular once touched (sketch-04), lines that look vertical/horizontal are not held (sketch-08), no angle between lines that do not meet (sketch-09).
- The flow around sketches (Esc leaves the sketch, each new shape after that is a new sketch, figures across sketches, constraint tools that drop after one use) costs the most time and confusion; it needs one pass by someone watching a new user.
- I would not ship the sketcher as "ready for CAD users" today; after the six items above it is close.
