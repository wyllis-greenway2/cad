# Findings: area `view` (moving, viewing, selecting, assembly)

All at viewport 1280x800, mouse, headless Chromium (software GL), http://localhost:5173/?demo=box unless said. Scripts and screenshots are in this folder.

### view-01  A typed Rotate angle is the body's total angle, a typed Move distance is an increment; rotating "30" twice does nothing the second time, silently
- Severity: wrong-result (for the person's expectation) / confusing
- Steps: ?demo=box. Double-click the body (640,430). Press M. Click the orb above the arrows ("Moving: tap to turn", 640,303). Type 90, Enter: box is now 20x40 (bbox x -10..10, y -20..20). Esc, double-click the body, M, orb, type 360, Enter.
- Expected: as in Move (10, 10, 10 gives 30 mm, three steps) and as in Fusion/Onshape: each typed angle turns the body by that much. 360 leaves it as it is.
- Actual: the second typed value is treated as the angle the body should END at about that axis: 360 adds a step `rotate value:-90` and the box turns BACK to 40x20. After that: 720.5 adds a 0.5 deg step, 45 adds 44.5, -90 adds -91. Typing the same angle twice (30, then 30) adds nothing and says nothing. While typing, the box starts empty (it does not show "the body is at 30 now"), so nothing tells the person the number is absolute. Move typed 10 three times gives x +30 (relative).
- Reproduced: 2 of 2 (b6.mjs, b7.mjs). Screenshot: b7-rot-typing.png
- User impact: a person turning a part 90 and then 90 more gets nothing the second time; with other numbers the part ends at an angle they did not ask for. Would fix before launch (or show the current angle in the box).

### view-02  Units typed in the Rotate box are dropped: "1rad" turns to 1 degree, "45deg" shows as 45
- Severity: wrong-result
- Steps: as view-01, in the Rotate box type `1rad`, Enter.
- Expected: 57.3 degrees, or a refusal ("rad is not a unit here").
- Actual: the box shows "1" (the letters vanish as typed) and the body is set to 1 degree. No word.
- Reproduced: 2 of 2 (b6.mjs). 
- User impact: small; silent wrong number.

### view-03  Scientific notation in a Move distance silently becomes another number: "1e9" moves 19 mm, "1e-9" moves -8 mm, "5;5" moves 55 mm
- Severity: wrong-result
- Steps: double-click the body (640,430), M, type `1e9`, Enter.
- Expected: refused ("not a number"), like `abc` is ("Abc is not a parameter, or has no value").
- Actual: the `e` never reaches the box (it shows "19"); Enter makes `Move 19 mm X` (bbox x -1..39). `1e-9` shows "1-9" and moves -8 mm (bbox x -28..12). `5;5` gives 55.
- Reproduced: 2 of 2 (b5.mjs).
- User impact: a pasted or engineering-style number gives a wrong move with no warning. Not a blocker, but cheap to refuse.

### view-04  A huge Move distance is accepted and destroys the body's numbers: 99999999999999999999 mm gives volume 0 and a zero-width bounding box
- Severity: wrong-result
- Steps: double-click the body (640,430), M, type 99999999999999999999, Enter.
- Expected: a limit with a message (in_2670 item 4 asks for "Limit of [x]" on inputs), or at least the body keeps its volume.
- Actual: step `move value 1e20` is added; kernel reports volume 0, bbox x min = max = 1e20; "Nothing in view: Reset camera" appears; Reset camera cannot show it. Undo recovers.
- Reproduced: 2 of 2 (b5.mjs).
- User impact: a slip of the finger (extra zeros) silently makes a broken body; any export after it would be rubbish.

### view-05  Message wording on Move: "10/0" says "is not a number yet: finish the sum or take the last sign away"; an unknown word is capitalised ("Abc is not a parameter")
- Severity: cosmetic
- Steps: M on the body, type 10/0, Enter; or type abc, Enter.
- Expected: "cannot divide by 0"; the word as typed.
- Actual: as in the title. The sum is finished; the advice does not apply. The bar capitalises the person's own text (the message in state is lower-case `abc`).
- Reproduced: 2 of 2 (b5.mjs).
- User impact: small.

### view-06  A typed Move along the normal of a flush mate becomes a 0.045 mm sideways move, with no message
- Severity: wrong-result
- Steps: ?demo=box. Double-click the body (640,430), Ctrl+C, Ctrl+V (Body 2 appears at x 30..70), Esc, Home. Click the top of body 1 (project of 0,0,20), Shift+click the top of body 2 (50,0,20). Click the chip "Mate: flush faces" (small icon row, about 484,520): body 1 is turned over and now lies z 20..40. Esc. Double-click body 2's front face (project of 50,-10,10), press M, type 0, Tab, 0, Tab, 30, Enter.
- Expected: body 2 goes up 30 and body 1 follows (dec_body_mates: "a body flush against a dragged one follows along the normal"), or the move is refused with words.
- Actual: a step `move vx:0.044878 vy:0 vz:0` is added: body 2 shifts 0.045 mm in X (bbox max x 70 -> 70.045), nothing moves in Z, no message. With -30 the same (vx 0.044905). Without the mate the same keys give vz 30 exactly. A typed X 30 (sliding along the mate) gives exactly 30.
- Reproduced: 3 of 3 (d4.mjs, d5.mjs mate, d5.mjs mate 0,0,-30).
- User impact: the person asked for 30 mm, got a hair's width somewhere else, and the history now carries a 0.045 mm step that puts every later dimension off by that much. Must fix before launch if assemblies are in.

### view-07  "Flush" means the opposite of what Fusion/Onshape/SolidWorks users know: two faces that are already level get one body turned upside down
- Severity: confusing
- Steps: as view-06 up to the chip. Both tops are at z 20, facing up (what other CAD calls flush).
- Expected: "flush" = in one plane, facing the same way: nothing to do here. The face-to-face relation is called Mate/Touching elsewhere (and the app's own align chip beside it is called "Touching").
- Actual: "Mate: flush faces" rotates body 1 by 180 about X and 180 about Z (two rotate steps) so it lies face down on the plane, z 20..40, no preview, no word. The same relation has two names on the same screen (chip "Touching", icon "Mate: flush faces") and "Level with it" / "Mate: parallel faces" is the one that is flush in other programs.
- Reproduced: 3 of 3 (d3.mjs, d4.mjs). Screenshot: d3-Mate__flush_faces.png
- User impact: migrants will press it expecting no movement and see a part flip. Rename ("face to face") or show a preview.

### view-08  Ctrl+V pressed quickly loses pastes and says "what was copied is gone"
- Severity: broken (minor)
- Steps: ?demo=box. Double-click the body, Ctrl+C, Ctrl+V, wait; then Ctrl+V ten times 80 ms apart; wait 3 s.
- Expected: 11 copies (12 bodies), or the extra presses ignored without a false message.
- Actual: 8 bodies (7 pastes landed). The bar reads "what was copied is gone". One more Ctrl+V afterwards works ("Pasted a copy of its own").
- Reproduced: 2 of 2 (c6.mjs, d1.mjs).
- User impact: the message is untrue and alarming; holding the key a little long drops copies.

### view-09  Round repeat accepts a spread of 0 degrees and adds a step that makes nothing; Line repeat refuses the same case
- Severity: confusing
- Steps: right-click the top face > Repeat > Round repeat; copies 2, degrees 0, Enter.
- Expected: as Line repeat with 0 apart: "copies 0 apart would lie on each other".
- Actual: step `pattern circular count 2 angle 0` is added; volume 16000, one body, nothing on screen changes. (Also: 3 copies over 720 is accepted and gives 3 copies at 0/240/480.) A mirror plane through the body's own middle (type 10 for a plane along Z on the demo box) likewise adds a step with no effect.
- Reproduced: 2 of 2 (c4.mjs round '2|0').
- User impact: dead steps in the history.

### view-10  Repeat number boxes show what was typed but apply something else: "1e9" apart applies 1 mm; "abc" copies applies the default 2
- Severity: wrong-result (minor)
- Steps: Repeat > Line repeat. Click the Apart box, Ctrl+A, type 1e9, Enter.
- Expected: refused, or the box never shows the letters.
- Actual: the box reads "1e9", the step is made with dx 1 (volume 16400, copies fused 1 mm apart). With "abc" in Copies the box reads "abc" and 2 copies are made. The message "that key is not allowed in a number box (digits, + - * /, brackets)" is only seen afterwards.
- Reproduced: 2 of 2 (c2.mjs '2|1e9', 'abc|').
- User impact: what is on screen is not what is applied.

### view-11  A model larger than about 4 m cannot be seen whole: zoom-out and Home stop at distance 5000 mm
- Severity: broken (for large models)
- Steps: empty page http://localhost:5173/. Dismiss the statistics note (678,734). Mouse to (400,400), Z. R, click (500,400), move to (600,330), type 6000, Tab, 4000, Enter. Esc. Type 2500, Enter (body 6000 x 4000 x 2500 mm, volume 6e10). Esc, Esc, Home. Orbit (drag 300,600 to 500,450). Scroll out 30 notches.
- Expected: Home fits the body; it can be zoomed out until it is small.
- Actual: Home sets distance 5000 (the cap) with the target at the body's centre; the screen is filled by one face (k1-out-6000.png), and no amount of scrolling goes further. With 100000 x 80000 x 50000 the camera sits inside the body. There is no message.
- Reproduced: 2 of 2 sizes (k1.mjs 6000 4000 2500; k1.mjs 100000 80000 50000). Screenshot: k1-out-6000.png
- Cause: app/src/interaction/camera.ts:156 (fit is clamped to settings.view.maxDistance) and :88, :203-208 (zoom clamp).
- User impact: furniture, a room, a boat hull, a sheet of plywood with parts: the whole cannot be looked at. For "real CAD" this blocks those users; make the cap follow the model's size.

### view-12  Select all (Ctrl+A, or Select > All bodies) takes hidden bodies too, and Delete then removes what is not on screen
- Severity: data-loss (undo brings it back) / confusing
- Steps: ?demo=box. Double-click the body, Ctrl+C, Ctrl+V, Esc, Home. Double-click Body 2 (project of 50,0,20). Click the eye "Hide this body" in the bottom bar (or "Isolate"). Esc. Ctrl+A. Delete.
- Expected: only what is shown is selected ("selected bodies: 1"), or a word that a hidden body is included.
- Actual: "selected bodies: 2"; Delete removes both, the hidden one too (kernel: no bodies left). The same through the ring: Select > All bodies. Home also frames hidden bodies (the camera centres between the shown and the hidden one).
- Reproduced: 2 of 2 (j3.mjs with Isolate, j4.mjs with the eye).
- User impact: a person who isolates one part to clean up around it and presses Ctrl+A, Delete loses the rest of the assembly without seeing it go; they find out on Exit isolation.

### view-13  Hide body and Isolate from a right-click on a body ask "Select a body to hide" instead of taking the body under the click
- Severity: confusing
- Steps: two bodies (as view-12). Right-click Body 2's top > View > Hide body. Or > View > Isolate.
- Expected: the body that was right-clicked is hidden / isolated (as Repeat > Copy and Line repeat now do).
- Actual: nothing is hidden; the bar says "Select a body to hide (Esc to leave)" / "Select the bodies to keep in view (Esc to leave)".
- Reproduced: 2 of 2 (e1.mjs Isolate, j2.mjs Hide body).
- User impact: two extra clicks and a moment of "did it not work?".

### view-14  Ring > View > "Light and quality" does nothing
- Severity: broken (minor)
- Steps: ?demo=box. Right-click blank space (1100,650) > View > Light and quality.
- Expected: the Light and quality window (as the sun button in the XYZ stack opens: click XYZ at 1251,771, then 1251,529).
- Actual: the ring closes and nothing opens; state.panel stays null, no message. The sun button works (Light angle, Light height, Brightness, Soft light, All parts gloss, Quality).
- Reproduced: 2 of 2 (m2.mjs, m3.mjs). Screenshot: m3-light-ring.png, m3-light-btn.png
- User impact: a dead menu item.

### view-15  In a straight view (X/Y/Z/N or Normal to) a short orbit drag is swallowed, and Home does not go back to a 3D view
- Severity: confusing
- Steps: ?demo=box, press X. Drag (300,600) to (350,560): nothing moves (azimuth 0, elevation 0, straight true). Drag (300,600) to (600,400): the view orbits. Press N on a selected face, then Home: the camera is fitted but stays straight (azimuth -1.571, elevation 0).
- Expected: the view starts turning with the drag (or shows that it is held); Home gives the familiar 3D home view, as in Fusion/Onshape.
- Actual: as in the steps. A 64 px drag gives no response at all; there is no key for "back to the 3D view".
- Reproduced: 2 of 2 (b1.mjs, b2.mjs; Home in b1.mjs and m2.mjs).
- User impact: "the view is stuck" for a moment; small, but it is the first thing a new person does.

### view-16  The bottom bar keeps the tooltip of the last tool after it is left ("Isolate: Enter or a right click applies, Esc cancels")
- Severity: cosmetic
- Steps: right-click > View > Isolate, Esc. Hover the bottom bar (640,771). Same after Move, Hide body, Gear.
- Expected: no tooltip of a tool that is not on.
- Actual: the bar element keeps `title="Isolate: Enter or a right click applies, Esc cancels"` (read from the page after Esc, through several later actions).
- Reproduced: 4 of 4 tools (e1.mjs, e2.mjs, j2.mjs, h4.mjs).
- User impact: small; a misleading hint.

### view-17  Measure between two parallel edges gives "Middle to middle" only, not the distance between the lines
- Severity: idea
- Steps: two boxes (Ctrl+C, Ctrl+V). View > Tape measure. Click the edge y=10,z=20 of body 1, Shift+click the edge y=10,z=0 of body 2.
- Expected: the distance between the two parallel lines (20 mm here), as two parallel faces give "Distance".
- Actual: Angle 0, Middle to middle 53.85 mm. (All other numbers checked were right: corner to corner 94.34 with 90, 20, 20 along X, Y, Z; faces 0 deg / 0 mm; 90 deg; areas 800 mm2; body to body 10 mm; volume, surface 4000 mm2, centre of mass.)
- Reproduced: 1 of 1 for the edge case (f2.mjs); numbers stable over 2 runs (f1.mjs, f2.mjs).
- User impact: the number a machinist wants for two edges is missing.

### view-18  Cross section stays on with no word on screen; with two bodies one of them can vanish whole
- Severity: confusing
- Steps: two boxes side by side (Ctrl+C, Ctrl+V, Home). Right-click body 2's top > View > Cross section. Esc.
- Expected: something like "Exit Exploded View" / "Exit Isolation" that says a section is on and ends it.
- Actual: the plane is put at the middle of the assembly (x = 25, between the bodies), so body 2 is cut away completely. After Esc only a thin grey frame remains; the bar shows one small eye button. The section is a part in the model ("Undid: 1 plane" / "Undid: a change" on Ctrl+Z). Wireframe after it still shows one body.
- Reproduced: 2 of 2 (e1.mjs two bodies; e2.mjs one body: cut and hatch are right at x=0 and at a typed 5).
- User impact: "where did my part go?" A chip "Section on: Exit" would do.

### view-19  Not sure, seen once: Line repeat with the defaults and Enter made nothing
- Severity: broken (flaky, unconfirmed)
- Steps: ?demo=box, right-click (600,330) > Repeat > Line repeat, wait about 1 s, Enter.
- Actual: in 1 of 6 runs no pattern step was added and no message shown (i1.mjs first run); the other 5 made 2 bodies (i2.mjs at waits of 0.2 to 3 s, i1.mjs second run). Could be the shared machine; worth a look at Enter arriving before the preview is ready.
- Reproduced: 1 of 6.

## Worked well
- Measure panel: every number checked against the maths was right, and it closes with Esc now.
- Line repeat limits: 0, negative, 2.5 copies, 0 apart, 201 and 5000 copies are all refused in plain words ("Limit of 200 copies before invalid geometry"). 200 round copies gave the right ring (volume 307034 against 307876 for the true annulus) in about 26 s with "Working... Cancel".
- Overlapping and touching copies fuse cleanly (40 apart: 32000 mm3, 6 faces), as dec_path_repeat says.
- Move by typed X, Tab Y, Tab Z; units ("1in" = 25.4, "2 cm" = 20); sums ("10+5*2"); comma decimal ("1,5"). Undo of each is one step and the camera does not jump on undo.
- Scale: factor and resulting size side by side, refusals for 0, negative and over 100 m.
- Click cycling on a corner ("2 of 5 here"), double-click for the body, triple-click to face a surface, Select similar / Same surface / All faces, edges, vertices: all gave the counts expected (12, 24, 16).
- Exploded view: slider, "Apply" moves the bodies for real (+-50 mm, one undo, "Reassemble").
- Deleting the original of a linked repeat is refused with a clear way out.
- Gears: a meshing partner lands at the right centre distance (10 mm for 20+20 teeth, module 0.5) and Play turns both; it looks good.
- Round repeat now zooms out so the axis and preview are in view.
- Align chips (Touching, Centred) move the right body and undo in one step.

## Earlier findings re-tried
- view-01 (ring stays and blurs the reason after a blocked item): fixed for Move > Play (the ring goes, the reason is readable; the reason itself, "a body on a pin or a rod (the first body of a coaxial mate)", is still jargon).
- view-02 (scrolling out slides the target to millions of mm): fixed (160 notches out: target stays within 530 mm, distance 5000; 80 back in returns to the start). At the 0.3 mm end the grid is not drawn and the point under the cursor drifts a little.
- view-03 (Line repeat silent for 5000 copies / 0 apart): fixed (both refused with words).
- view-04 (Round repeat axis off screen): fixed.
- view-07 (Measure panel does not close with Esc): fixed.
- view-08 (Repeat > Copy from a right-click says "Select something"): fixed for Copy; the same thing is still there for View > Hide body and View > Isolate (view-13).
- guide-10 and the others outside this area: not tried.

## Launch view
- Viewing, selecting, measuring, repeats and the gear play are in good shape for small parts; I would ship those.
- Must fix first: view-06 (a typed move on a mated body turns into a 0.045 mm move elsewhere) and view-12 (Select all + Delete takes hidden bodies).
- Should fix first: view-01 (typed rotate is absolute while move is relative), view-11 (nothing over about 4 m can be seen whole), view-04/03/10 (numbers that are silently changed or unbounded).
- Mates need one more pass on words ("flush" is the other thing in every other CAD program) before migrants use them.
- Not covered for lack of time: Path repeat, Align's click-through flow, Pivot/Glue/Link joints/Screw in, Part cutter, colours and materials, camera after opening a file, touch.
