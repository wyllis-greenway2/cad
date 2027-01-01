# Findings: scan / sculpt / paint / pictures
(1280x800 headless Chromium, software GL, http://localhost:5173/. Test pictures: /tmp/claude-0/s/782312896254/scratchpad/t/scan/img/, made by mk.py.)

### scan-01  "Line art from a drawing" loses half of a clean black-on-white bracket drawing (and the hole)
- Severity: wrong-result
- Steps: 1280x800, http://localhost:5173/. "..." (1251,29) > Scan Part > Image to sketch > Upload image > img/clean.png (1200x900, 6 px black lines: an L bracket outline and one circle). Scan as > "Line art from a drawing".
- Expected: 6 straight sides and the circle, a closed outline that can be extruded.
- Actual: 3 lines (4 corners): the left side, the bottom-left side and the top; the circle, the inner corner and the right sides are not traced (grey picture shows through). Detail slider: value 0..45 -> 3 lines, 50..95 -> 4 lines (circle still missing), 100 -> 5 lines (circle found, the inner vertical side and the short bottom right still missing). "Line art from a photo" gives 4 lines. Only "Filled shapes" and "Part outline" give a closed shape.
- Reproduced: 2 of 2 fresh pages. Script: repro.mjs 1 (r1.log). Screenshots: a3-drawing.png, a4-drawing-max.png
- User impact: the mode whose name matches the most obvious input (a drawing) fails on the simplest drawing; a person cannot know that "Filled shapes" is the one to pick. I would fix or re-order before launch.

### scan-02  "Longest length" is the corner-to-corner diagonal, which nobody measures
- Severity: confusing
- Steps: Image to sketch > img/noisy.jpg (an 80 x 60 L bracket). Scan as Part outline. Longest length shows 100.
- Expected: a person reads "Longest length" as the longest side and types what the calipers say (80). 
- Actual: the number is the longest distance between any two points of the outline (the diagonal): typing 80 gives a 64 x 48 part. Intended by code (scan2d/interaction/scan.ts:65 `longest`, :133), but the label does not say so and nothing is drawn on the picture to show which length is meant.
- Reproduced: 2 of 2. 
- User impact: every part scanned without a sheet comes out about 20 % small unless the person guesses; draw the measured line on the picture, or let the person click two points and type their distance.

### scan-03  The bare number under "Detail" is a count of lines, not the detail level
- Severity: cosmetic
- Steps: Image to sketch, any picture, Scan as Line art. Under the Detail slider a small "3" is shown; slider at 0 shows "3", at 100 shows "5".
- Actual: it is the number of lines found (scan2d/ui/scanpanel.ts:191), with no word saying so; it reads as the slider's value.
- Reproduced: 2 of 2. Screenshot a3-drawing.png

### scan-04  A new picture keeps the length the previous picture's sheet measured
- Severity: confusing
- Steps: Image to sketch > img/sheet.jpg, Sheet under the part = A4 (Longest length becomes 168.7 mm, measured from the sheet). Change image > img/noisy.jpg (no sheet in it: "No sheet was found..."). Set the sheet to "No sheet".
- Expected: the length goes back to 100, or is shown as not known.
- Actual: "Longest length 168.7" stays, and the new part is made with it (135 x 101 mm for a part that has nothing to do with that number); nothing says the number came from another photo. Same when switching to "Filled shapes" ("Width 168.7").
- Reproduced: 2 of 2 (session, and repro.mjs 2 / r2.log).
- User impact: silent wrong size.

### scan-05  Ctrl+Z while the scan window is open takes the traced sketch away and leaves the window over an empty sketch
- Severity: confusing
- Steps: Image to sketch > img/noisy.jpg; wait for the trace; click on empty canvas; Ctrl+Z.
- Actual: "Undid: 7 points, 6 lines, 1 circle": the sketch under the window is empty, the window still shows all its settings and Done; nothing says the trace was undone. Ctrl+Y brings it back. Moving a slider afterwards asks "You edited this sketch. Replace it with the new trace?".
- Reproduced: 2 of 2.
- User impact: small; undo inside the window should stop at the trace.

### scan-06  "You edited this sketch" is asked of a person who edited nothing
- Severity: confusing
- Steps: make a sketch from a picture, Done. Select the sketch in History, click the pencil "Edit this scan" (257,450). Move the Cleanup slider one notch.
- Actual: "You edited this sketch. Replace it with the new trace? Keep my edits / Replace with new trace", though nothing was edited by hand. (Intended to be safe, dec_scan_sketch_reopen; the words are wrong for this case.)
- Reproduced: 2 of 2.

### scan-07  Undo of a scan takes two presses, one of them named "a change"
- Severity: cosmetic
- Steps: Image to sketch, Done, Ctrl+Z twice.
- Actual: "Undid: a change" (the step that ties the scan to the sketch), then "Undid: 12 points, 12 lines". A scan is two History steps for the person.
- Reproduced: 2 of 2.

### scan-08  "Your scans" is below the fold of the Scan Part screen, with no hint it is there
- Severity: cosmetic
- Steps: 1280x800. Make any scan, Done. "..." > Scan Part.
- Actual: the four cards fill the window (the second row's captions are cut off at the bottom); "Your scans" only appears after scrolling. Screenshot a7-scanstart.png.

### scan-09  Names differ between the card and the window it opens
- Severity: cosmetic
- Steps: Scan Part. Cards: "Sketch / Image to sketch", "Impression / Image to 3D impression". Windows they open: "Scan to Sketch", "Scan to Impression". Three names for each thing.

### scan-10  Sculpt: "Enter or a right click applies" is not true; neither applies
- Severity: broken
- Steps: make a mesh body (Scan Part > Image to 3D impression > img/relief.png > Make 3D > Done). Right-click the body > Shape > Sculpt > Detail mesh. Drag one stroke on the body. Press Enter; press Enter again; right-click on empty canvas (1000,650).
- Expected: the bar's own tooltips say "Detail mesh: Enter or a right click applies, Esc cancels" and "Apply (Enter or right click)": the strokes become a History step and sculpt closes.
- Actual: the first Enter (or right click) puts the brush down, every later one does nothing; "Exit sculpt" stays. Only the small tick button at (820,771) applies (History then gets `sculpt`, volume 1662615 -> 1599547 in my run).
- Reproduced: 3 of 3 (two fresh pages). Script: sc.js (run through srv.mjs / r.sh).
- Cause: interaction/inhand.ts:85 and :71 `if (!emptied(hand) && !hand.stays) hand.done()`, and main.ts:2786 `sculptHand.stays = true`: Enter and right click are switched off for Sculpt while the tooltips still promise them.
- User impact: a person follows the hint, nothing happens, and the next thing they try is Esc, which offers to throw the strokes away. Fix the words or the keys before launch.

### scan-11  Fifteen Sculpt brushes, seven of them a kind of smoothing, with names only
- Severity: confusing
- Steps: in Sculpt click the brush button (502,771). The card lists Add material, Remove material, Smooth, Flatten, Smooth curve, Smooth form, Surface tension, Polish, Rebuild blend, Clean edge, Magic smooth, Grab, Inflate, Crease, Pinch. No tooltip or one-line description on any of them (see() finds no title on the rows).
- User impact: nobody can tell Smooth / Smooth curve / Smooth form / Surface tension / Polish / Magic smooth apart without trying each; a line of words under each, or fewer brushes, would help. All 15 ran one stroke on a 65,000 triangle panel without a console error; "Clean edge" on a flat area answers "Clean edge: no edge found under the drag", which is clear.

### scan-12  Leaving Sculpt with Esc asks through the browser's own confirm box
- Severity: cosmetic
- Steps: in Sculpt after a stroke press Esc (twice if a brush is in hand).
- Actual: a native `confirm()` "Leave sculpting and lose the strokes?" (the only native dialog I met in this area). Good: it asks, and Ctrl+Z afterwards brings the sculpt session back with its strokes.

### scan-13  Impression: the relief can hardly be seen in the normal model view (face washed out to white)
- Severity: confusing (not sure: software rendering here; please look on a real graphics card)
- Steps: Scan Part > Image to 3D impression > img/relief.png > Make 3D > Done. Look at the panel from the front, then sculpt two strokes on it, apply.
- Actual: in the model view the panel's front is an even white/pale grey; the 20 mm relief and the sculpted ridges are nearly invisible (i-brushes.png, k-applied.png). The same body inside Spray paint is drawn matte and every ridge reads clearly (k-pin1.png). So the shape is there (volume 1,662,615 mm3, bbox 300 x 28 x 300) but the default look hides it.
- Reproduced: 3 of 3 pages.
- User impact: a person thinks Make 3D or the brush did nothing. Use the paint view's matte shading for mesh bodies.

### scan-14  Impression: "Read by the local server in 13 seconds"
- Severity: confusing
- Steps: Image to 3D impression > any picture > Make 3D.
- Actual: the note under the title reads "Read by the local server in 13 seconds. Drag to turn." (scan3d/start.ts:582). "The local server" means nothing to a person, and it tells them the picture left the page (POST /__depth, scan3d/platform/depthframe.ts:77). The handoff of in_4135 lists this as unsettled before launch. I could not test what the app says when that server is absent (forbidden to stop it); the code falls back to the in-page model ("Read on the processor in N seconds").
- Reproduced: 4 of 4.

### scan-15  Impression: an unreadable width makes Done fail with "The panel could not be added to the model."
- Severity: confusing
- Steps: Image to 3D impression > img/height.png > Make 3D. In Width type `=50*2` (or `abc`, `0`, `-5`) and Enter: the note says "Type a size above 0." Now type a good Thickness, Enter (the note still says "Type a size above 0." with no hint which box), press Done.
- Actual: "The panel could not be added to the model." with no reason; the bad box is not marked. `1in` and `2 cm` are accepted; formulas are not.
- Reproduced: 2 of 2.

### scan-16  A grey height map is not read as heights
- Severity: idea
- Steps: Image to 3D impression > img/height.png (a dome with rings, bright = high) > Make 3D.
- Actual: the depth model treats it as a photo: the panel bows gently, the rings are faint. README says light-and-shade is only the fallback. People who have a height map (very common for reliefs, lithophanes, coins) would expect a "brightness is height" choice.

### scan-17  Impression window: the brush button of "Smooth all" is cut by the window's edge; stray axis letters on the photo
- Severity: cosmetic
- Steps: Image to 3D impression > picture > Make 3D at 1280x800. Row "Smooth all 10%": its round brush button sits at x=309..333 while the window ends at 331 (f-imp2.png). Before Make 3D, half-hidden "x"/"z" axis letters and arrow heads poke out along the photo's left and bottom edges (f-imp1.png).

### scan-18  Pin picture: deleting a picture that was only previewed says "This picture is on the model ... Its paint stays."
- Severity: confusing
- Steps: body > Shape > Sculpt > Spray paint > tool button > Pin picture > + Add pictures > img/red.png; click 4 pairs of points (picture, then model). Click Delete picture.
- Actual: native confirm "This picture is on the model. Delete it? Its paint stays." The picture was never applied (Done not pressed): after OK the preview and the card are gone and no paint stays. Ctrl+Z then gives no sign of anything (no message, card stays closed); only after opening Pin picture again is the picture back with its 4 pins.
- Reproduced: 2 of 2.
- User impact: small; say "has pins" for that case and show a word after Undo.

### scan-19  Undo of paint and of a scan says "Undid: a change"
- Severity: cosmetic
- Steps: apply Spray paint (tick), Ctrl+Z: "Undid: a change"; Ctrl+Y: "Redid: a change". Same for the `sketchScan` step (scan-07). Sculpt and Impression have proper names ("Undid: Impression").

### scan-20  Views to 3D model: typed Height 200 mm gives a body 187.1 mm tall, floating 6.4 mm above the ground
- Severity: wrong-result
- Steps: Scan Part > Views to 3D model. Upload image > img/front.png (a 400 x 300 px rounded rectangle on a plain background), Add image > img/side.png (200 x 300 px). Leave Height = 200 mm. Make 3D, wait, Done.
- Expected: bbox 266.7 x 133.3 x 200, standing on z = 0.
- Actual: snapshot().kernel.bbox min [-133.26, -0.01, 6.44] max [133.27, 133.55, 193.56]: width and depth are right, the height is 187.12 (6.4 % short, 6.44 mm missing at each end) and the body does not touch the ground. Identical numbers on both runs. The shape is also lumpy for two clean rounded rectangles, and the darker dot in the picture became a bump (w-5.png).
- Reproduced: 2 of 2 fresh pages. Script: repro.mjs 4 (r4.log).
- User impact: the one size the person types is not the size they get. Must be fixed before this scan is offered as making a model to size.

### scan-21  Views to 3D model: about two minutes of "Making the model…" with no progress
- Severity: confusing (timing on a shared 4-core machine with software GL; measured 111 s and 142 s for two 800 x 600 pictures)
- Steps: as scan-20, press Make 3D.
- Actual: a spinner "Making the model…" and nothing else: no step count, no per cent, no word that it may take minutes. Cancel closes the whole window and loses the set-up. (Impression says "This can take a minute." and took 13 to 24 s here.)
- Reproduced: 2 of 2.

### scan-22  Video to 3D model shows a raw program error: "The scan failed: ModuleNotFoundError: No module named 'cv2'"
- Severity: broken (on this server) / confusing (the words)
- Steps: Scan Part > Video to 3D model > New scan > Upload videos > Empty page video: img/empty.mp4 (2 s, white), Object video: img/vid.mp4 (3 s test pattern) > Make 3D.
- Expected: either a model, or plain words ("No page was found in the video" / "The scan service is not available").
- Actual: "Making the model: step 0 of 8", then within 3 s "The scan failed: ModuleNotFoundError: No module named 'cv2'" in the window and as a toast. "Try again" gives the same. The failed scan stays in the list ("Jan 1, 05:05 AM") with only "Try again": there is no way to remove it. This server's Python lacks OpenCV, so nothing past the upload could be tested: no model, no "Clean up" (the automatic cleanup is only offered on a finished video scan), no "Add to model".
- Reproduced: 2 of 2 (Try again). Screenshot v-3.png. Pinned already in the handoff of in_4126 ("the video scan's error words").
- User impact: the fourth card of Scan Part cannot work without a server-side program; where that is missing the card should be dimmed (dec_scan_menu says so) or say it in plain words. Blocks launch of this card.
- Also: "Start camera" with no camera says "The camera is not available." (clear), but the screen calls the same thing "the board", the set-up screen "the page" / "the scan sheet" / "stiff card".

### scan-23  Sketch scan: an unreadable length is silently taken as 100 mm
- Severity: wrong-result
- Steps: Image to sketch > img/noisy.jpg. In "Longest length" type `abc` (or `0`, `-5`, `=40+40`), Enter; or type it and press Done.
- Expected: a refusal ("Type a size above 0", as Impression says), or the box marked.
- Actual: the box keeps `abc`, no message, and the sketch is made with 100 mm (width 80.01 for this part). Done answers "Sketch made from the photo". `1in` (20.32 wide), `2 cm`, `1e3` work. With `0.0001` the note says "The sketch could not be made."; that note then stays up after typing `999999`, although that sketch is made (800 m wide).
- Reproduced: 2 of 2. Cause: scan2d/start.ts `lengthNow()` returns 100 for anything it cannot read.
- User impact: a typo gives a part at the wrong scale with no sign.

### scan-24  Carve face "From a picture": the picture is stretched to the face and carved the moment the file is chosen
- Severity: confusing
- Steps: http://localhost:5173/?demo=box. Right-click the box > Shape > Sculpt > Carve face; click a 40 x 20 face; Pattern = "From a picture (dark is deep)"; Choose a picture > img/height.png (800 x 800, round rings).
- Actual: no preview and no Carve button for this pattern: choosing the file is the step (History gets `carve`, volume 16000 -> 15140.8). The square picture is stretched 2:1, so the rings are ellipses; the rim of the carving is stepped like saw teeth (x-carve2.png). Undo works ("Undid: Carve face 1.5 mm"). The row's caption repeats "From a picture (dark is deep)" twice.
- Reproduced: 1 of 1 (not repeated: say so).
- User impact: a logo comes out squashed; offer fit/fill and a look before it is cut.

### scan-25  An Impression panel is put at the origin, inside whatever is already there
- Severity: confusing
- Steps: ?demo=box (a 40 x 20 x 20 box on the origin). Scan Part > Image to 3D impression > any picture > Make 3D > Done.
- Actual: the 300 x 300 panel's lower left corner is on the origin, so it runs through the box (bbox of the whole becomes -20..300). A sketch scan is placed beside what is there (dec_scan_placing); the panel is not. Intended per scan3d/README ("lower left corner is at the origin"), but the two scans disagree.
- Reproduced: 1 of 1.

### scan-26  Small things
- Severity: cosmetic
- After Cancel (or Done) of any scan window the camera stays in the straight-on front view the scan put it in; the view the person had is not given back (a9-cancelled.png, z-imp-cancel.png).
- "Part outline" used on a line drawing traces both edges of the pen line (two L shapes 0.6 mm apart) and drops the hole; nothing tells the person this mode is for photos of real parts.
- After a length is changed in the sketch scan the view is not fitted again: at 200 mm the sketch runs off the window (a5-done.png).
- In Sculpt and Paint a copy of the brush icon hangs half off the bottom edge under the bar (i-brushes.png at 527,795; k-pin4-neon.png at 678,795).
- History names the Views scan "Cross Impression" ("Undid: Cross Impression"), the card says "Views to 3D model".
- Pinned pictures also colour the side walls of a thin body (k-reopened.png: red top and left edges).

## Not tested / limits of this round
- Video to 3D model beyond the upload (server lacks cv2), so the automatic cleanup ("Clean up") and "Add to model" were never reached.
- What Impression says when the depth server is absent (I may not stop the server).
- A real phone, a real camera, drag-and-drop of files (only file choosers were used), the Sticker, Cage, Stretch, Blend tools of Spray paint, Smooth cage, Deform cage, Mesh detail, Slash, Traced trim, "Repeated shape" and "Find patterns" in the sketch scan, Impression's Brush / Edit lines / Repair.
- Sculpt speed: on this machine (software GL, shared) a 25-step stroke on a 65,000 triangle panel took 11 to 14 s, but plain orbiting the same body took 9 s for 25 steps, so most of it is drawing; I cannot call Sculpt itself slow from here.
- Harness note: lib.mjs `see()` throws on the Video to 3D set-up screen (an element with an empty title and aria-label null); not an app fault.

## Worked well
- Image to sketch, Part outline: accurate. From a noisy JPEG the 80 x 60 bracket came out 80.01 x 59.99, hole centre within 0.2 mm; from a strongly tilted photo on an A4 sheet (no length typed) 125.4 x 112.85 against a true 125 x 112.5, hole radius 10.11 against 10. The tilted photo is laid flat under the lines. Extruding the result gave the volume the outline predicts.
- Bad files are refused in plain words everywhere ("This picture cannot be read."): a text file named .png, an empty file; a 1x1 picture, a blank page ("No part was found. Try a plainer background."), a transparent PNG, an 8000x6000 PNG (2.5 s) and a JPEG with EXIF rotation (shown upright) all behave. No page error or console error in the whole round.
- The live sketch over the picture: drawing in it, the question before a re-trace replaces hand edits (Keep my edits / Replace with new trace), Erase and Undo erasing, Choose area, Cancel giving the project back exactly, Done, "Your scans", and the pencil on a scan's sketch or body that opens the scan again.
- Impression: cancel during the reading leaves nothing behind; Undo/Redo of the step is named ("Undid: Impression"); sizes 1in / 2 cm are read.
- Sculpt: strokes undo one by one with Ctrl+Z, a cancelled session comes back with Ctrl+Z, sculpting a plain solid keeps its other faces exact; all 15 brushes ran without an error.
- Pin picture: four click pairs gave a convincing live preview; opacity at full is solid (171,13,13 on the red), Neon on then off leaves it exactly as it was (pixel-identical outside the bar), Delete asks and Undo brings the picture back with its pins; paint survives closing and reopening the project from Recents. Spray paint's tool list has a line of words per tool.
- Carve face from a picture is quick (2 s) and removes a believable volume.

## Earlier findings re-tried
- docs/reviews/user_testing_2026-12-23.md has no finding in this area (no scan, sculpt, paint or picture entries): nothing to re-try.
- Handoff in_4141 "the neon report": not reproduced here either (neon does not change opacity).
- Handoff in_4131 "the eraser leaves long straight lines": not seen on my clean drawing (erasing the circle removed it cleanly); not tried on a photo.
- Handoff in_4126 "the video scan's error words": still there (scan-22).

## Launch view
- Image to sketch (Part outline, with or without a sheet) is the strongest piece and could ship, once the length box refuses bad input (scan-23) and says which length it wants (scan-02), and "Line art from a drawing" stops losing lines on a clean drawing (scan-01).
- Views to 3D model should not ship as is: wrong height (scan-20), lumpy result from clean pictures, two silent minutes.
- Video to 3D model cannot ship on a server without its Python side; it showed a raw Python error and cannot be judged further (scan-22).
- Sculpt needs its Enter / right-click promise fixed (scan-10) and words on its brushes; Impression and Sculpt results are hard to see in the normal view (scan-13: check on a real graphics card).
- Pin picture and Spray paint worked better than their handoffs feared; only wording (scan-18, scan-19) is left.
