# Area `first`: first-time use and the tutorial

Build 8f64cfc3 01-01_03:46. Headless Chromium, 1280x800, software GL, mouse and keyboard only. Everything is in
`/tmp/claude-0/s/782312896254/scratchpad/t/first/`. `s.mjs` drove one long-lived page step by step (the whole Beginner Lesson, screenshots `c1`..`c91`);
the other scripts (`a*`, `b*`, `d*`, `e*`, `g*`, `k*`, `m*`, `n*`, `r*`) each start from a fresh page with cleared storage (`h.mjs`, `fast.mjs` are helpers).
"Tutorial start" below = `...` (1251,29) > Open tutorial > English > None or another > Mouse.

### first-01  Touching the tutorial's progress mark skips lessons and marks them learned, once Undo/Redo was used early
- Severity: broken
- Steps: fresh page, tutorial start. Rotate, pan, zoom (skip or do game mode), click the ground plane, ring > pencil > Circle, click (500,450) and (560,450). Press Ctrl+Z, then Ctrl+Y (any beginner does this). Show the bar (click the "Tutorial" chip at 650,29). Press the round mark on the progress line and release it where it is (or move it 6 px and back).
- Expected: nothing changes; the mark stands at the lesson I am in.
- Actual: the mark stands two lessons to the right of the lesson on the card (tip says "Next: Make it a solid" while the card is "Draw a circle, step 4"). Releasing it jumps to that lesson: `learned` goes from `orbit,pan,zoom,plane,undo,redo` to `orbit,pan,zoom,game,plane,circle` (game mode and the circle lesson are marked learned though never finished, undo/redo are un-learned) and the practice model is swapped. In the long run the same touch jumped from "Change the diameter" to "Move the body", marking "side" and "edge" learned (c63, c64).
- Reproduced: 2 of 2. Script: `r1.mjs` (and the `s.mjs` run). Screenshots: `r1-a.png`, `r1-b.png`, `c63.png`.
- Cause: the mark is placed by the number of learned lessons, but a press reads its x as "the first k lessons in course order" (`app/src/ui/guide.ts:322-332`, `finish` at :356-362). Undo and Redo are the last two lessons of the course but are learned the first time Ctrl+Z / Ctrl+Y is pressed, so count and order disagree.
- User impact: a learner who only touches the bar loses two lessons and their drawing without a word. Should be fixed before launch.

### first-02  On an empty model the view can be lost for good: Home does nothing, and game mode (taught in lesson 4) flies into a white void
- Severity: broken
- Steps: (a) fresh page, no tutorial: middle-drag from (900,600) to (200,150) four times. The page is plain white: no grid, no axes, no planes (`r3-a.png`). Press Home, double-click, F, 0: nothing (`camera.target` stays [-129.6, 245.0, -149.4]). Ring > View has no "reset view". (b) tutorial start, hold Space and press W, A, S, D half a second each as the Fly step asks: on release the camera is at target [51,-44,84] looking up, the screen is white, and the tutorial goes on with "Open the circle menu: right-click an empty spot" (`r2-x.png`); the "Choose a plane" lesson is passed over, and the circle tool then says "click on a surface to draw on".
- Expected: Home (the key the tutorial itself names: "Press Home to fit the model in the window") brings the origin back when there is no model; the tutorial sees that the planes are out of sight.
- Actual: no key or button brings the origin back. Only Z shows a grid again, still without the origin (`r2-w.png`). A reload is the way out.
- Reproduced: (a) 1 of 1 scripted + seen in the tutorial run; (b) 1 of 1 (the first run ended in view by luck). Script: `r3.mjs`; `s.mjs` run for (b).
- User impact: a first-time user is lost in the first five minutes with nothing to click. Should be fixed before launch ("Zoom to fit" with nothing to fit should go to the home view).

### first-03  "Bring the part into view" / "Bring the origin into view" are shown when the part is in full view; the real reason is something else
- Severity: broken
- Steps: (a) tutorial start, do the view lessons and game mode, choose the ground plane. Draw a rectangle first (ring > pencil > Rectangle, two clicks), Esc, then the circle so that it overlaps the rectangle, right-click, Exit. Card: "Bring the part into view. The lesson points at a part you cannot see now. Press Home to fit the model..." with the circle in the middle of the window (`c26.png`). Home changes nothing (`c28.png`). (b) in the history lesson delete the sketch from its row (trash twice), click Bodies: "Bring the origin into view ... Press Z" with the origin dead centre (`c43.png`); pressing Z leaves the same card (`c44.png`). (c) after the history lesson with that notched solid: the same "Bring the part into view" over a solid that fills the window (`c60.png`).
- Expected: the card says what is wrong ("this lesson needs one plain circle / a round solid: start the lesson again") or simply accepts the figure.
- Actual: a false instruction that can be followed for ever. In (a) ignoring it and clicking inside the circle works; in (b) closing the History window brings the right card ("Your solid is gone ... Ctrl+Z"); in (c) only dragging the progress mark gets out.
- Reproduced: (a) 1 of 1 in the long run; a second try without game mode learned fell back to the "Game mode" card instead (same cause, `r2-overlap-home.png`); a rectangle that does not overlap the circle is fine (`r2.mjs rect`). (b), (c) once each.
- Cause: `app/src/interaction/guide/notice.ts:38-44`: "hidden"/"hiddenEmpty" is said whenever a step applies but its target resolves to nothing, whatever the reason.
- User impact: the tutorial tells a beginner to fix the wrong thing; they will think the app is broken. Fix before launch (at least the wording).

### first-04  The tutorial's ghost pointer sits on top of the thing it points at: button labels, the number being set, the amber icon
- Severity: confusing
- Steps: Beginner Lesson. "Leave the sketch": the ghost mouse covers the word "Exit" of the real button, leaving only its pencil (`c84.png`); I then clicked the visible part, the pencil, and got the rename field over the whole bottom bar (`c85.png`). "Set the distance / Apply it": the ghost covers the distance chip (`c54.png`). "Make it concentric: click the amber icon": the icon is under the ghost and its halo (`c82.png`). "Click Offset plane": ghost covers the button (`c52.png`). "Under-defined" message overlapped by the ghost (`c20.png`).
- Expected: the ghost stands beside its target.
- Reproduced: on every visit to these steps (5 places). Script: `s.mjs` run.
- User impact: the learner cannot read what they are told to press; in the Exit case the natural click does something else. Worth fixing before launch.

### first-05  The empty page says nothing about how to begin; every tool is behind an unlabelled right-click ring
- Severity: confusing (the ring without words is decided: `in_2106`)
- Steps: open the page with cleared storage (`a1-empty.png`). Read the screen; right-click (`a1-ring.png`); hover an icon (`a3-hover-Sketch.png`).
- Actual: the only sentence is the usage-statistics notice. No "right-click for tools", no "start the tutorial", no key list (?, F1, H do nothing). The ring is nine icons with no words (names only as the browser's own delayed tooltip); in Models > Solids "Polygon sphere" and "Regular solids" have the same icon and the torus is the eye that means View one level up (`e1-solids.png`). A person who knows Fusion gets a solid in six inputs (R, click, click, E, 10, Enter: 394 mm3 = 2.88 x 13.68 x 10, correct; `k1.mjs`); a person who knows no CAD has nothing to go on and the tutorial is the 7th row of the "..." menu.
- Reproduced: 2 of 2.
- User impact: most first visits will end here. A one-line hint on the empty page ("Right-click for tools. New here? Open the tutorial") would do more than any other change in this area.

### first-06  After a reload the page opens empty and says nothing about the work that is kept
- Severity: confusing (reads as data loss)
- Steps: fresh page. Z, ring > pencil > Circle, click (700,450), (760,450), right-click. Wait 6 s. Reload. Also with ring > Models > Solids > Box, Enter.
- Expected: the work is back, or an offer "Open Project 2027-01-01 04:33?".
- Actual: empty page, `history.count` 0, no message in the first 6 s (`g5-sketch.png`). The project is under "..." > Open... > Recents ("1 step, just now"). In the tutorial the same reload also closes the tutorial without a word (`g2-a.png`); Open tutorial then resumes, but the practice drawing is gone.
- Reproduced: 4 of 4 (`g3.mjs plain`, `g3.mjs tut`, `g5.mjs sketch`, `g5.mjs body`).
- User impact: a beginner who presses F5 believes the app lost their model. I would fix before launch (reopen the last project, or say where it is).

### first-07  Deleting the sketch of a body: the message tells you to open a sketch that no longer exists, and the body vanishes from the Bodies list
- Severity: confusing
- Steps: tutorial (or any circle pulled by its arrow, which is "Linked" there). History > Sketches > trash on Sketch 1: warned ("Press delete again to delete the sketch anyway": good). Trash again.
- Actual: "Extrude 10.9 mm has lost a line of its sketch: open the sketch and draw it again there, Unlink the body, or undo" while the list says "No sketches" and Bodies says "No bodies" (`c42.png`, `c43.png`); `kernel.volume` null. Then "A part of this step is gone". Ctrl+Z brings all back.
- Reproduced: 1 of 1 (not repeated from a fresh page).
- User impact: two of the three ways out that the message names cannot be done. Not a blocker.

### first-08  The tutorial links the body to its sketch; the app outside the tutorial does not
- Severity: confusing (logical inconsistency)
- Steps: tutorial: pull the circle by its arrow: bar says "Linked. Edits to body or sketch inform each other" [Unlink from sketch] (`c33.png`), and later the Offset plane lesson moves the body with the sketch (bbox z 8.6..19.5). Outside the tutorial, same gesture on a rectangle (`k2.mjs drag`) or typed (`k1.mjs`): "Sketch and body fully independent, edits do not inform each other" [Link to sketch].
- Reproduced: tutorial 1, outside 3 of 3.
- User impact: what the lessons show (the solid follows its sketch) does not happen in the person's own first model. Also both sentences are jargon for a first extrude (earlier first-08, still there).

### first-09  "Hide the body / Show the sketch: click the eye on its row": the eye is invisible until the row is hovered, so the lesson highlights an empty square
- Severity: confusing
- Steps: tutorial, history lesson steps 3, 5, 8 (`c36.png`, `c39.png`; after hover `c37.png`).
- Reproduced: 3 of 3 steps. With touch there is no hover at all (not tried).
- User impact: small, but it is a "where?" moment in the longest lesson. The card's picture also shows the same open eye for hide and for show.

### first-10  "Apply it: right-click an empty spot": the ghost pointer rests on the body, not on an empty spot
- Severity: confusing
- Steps: tutorial, "Change the diameter", drag the arrow (Ø 53.8; volume 45465.76 = pi x 26.9^2 x 20, correct). Card "Apply it. Right-click an empty spot"; the ghost mouse stays at (645,410) on the top face for as long as I watched (`c68.png`, `c69.png`).
- Reproduced: 1 of 1 (two screenshots 1.5 s apart).
- User impact: text and animation disagree. Also the same title "Apply it" asks for a right-click here and a left click in the Offset plane lesson (`c54.png`).

### first-11  Words in the lessons that do not match the screen
- Severity: cosmetic
- Items (each seen in the long run): "Click a pane by the origin" under the title "Choose a plane" (`c12.png`; `app/src/locales/en.ts:558`). "Open the circle menu" for the ring, three steps before "Pick Circle: click the circle" (two different circles). "Click Exit sketch" and the picture's "Exit sketch" button; the real button reads "Exit". "Click the History icon again" when the icon has become an X (`c49.png`). "Drag a curved arrow" for rings with knobs (`c78.png`). The Offset plane picture shows the buttons in another order than the real bar (`c52.png`). "(D is Dimension outside game mode.)" before Dimension has ever been met. "Complete! ... close the tutorial with the X" with three X on screen (`c90.png`).
- User impact: each is a second of doubt; together they make the lessons feel unfinished.

### first-12  Game mode is the fourth lesson and is never explained
- Severity: confusing
- Steps: tutorial after Zoom: "Game mode. Hold Space down to enter game mode", then four arrow keys, then W A S D, then let go (`c6.png`). About 12 key presses before anything is drawn; the card never says what game mode is for. "Move the mouse or press the arrow keys" did not count my mouse moves (may be headless: no pointer lock; not sure). E pressed while Space is held arms Extrude.
- User impact: a person who came to make a part flies around an empty grid first, and can end in first-02. I would move it after the first solid or make it optional.

### first-13  The "Choose your language" card opens with the "Tutorial" chip on top of its title
- Severity: cosmetic
- Steps: fresh page, "..." > Open tutorial (`b1-open.png`): "Choose you[Tutorial]ge".
- Reproduced: 2 of 2 fresh pages (`b1-open.png`, `b4.png`).
- User impact: the very first tutorial screen looks broken.

### first-14  The usage-statistics notice is marked as seen when it is drawn, goes at the first click, and is on by default
- Severity: confusing (privacy)
- Steps: fresh page: `localStorage cad.usageNoticed` is "1" at load. Reload without touching anything: the notice is not shown again (`d1.mjs`). Any click on the page removes it. It says "Switch off in Settings" but is not a link; Settings is an 11,000 px page (the search box finds "usage").
- What works: Settings > Usage statistics > Off empties the outbox at once (533 -> 21 bytes), nothing more is recorded, and it stays off after a reload (`d3.mjs`). "Show what would be sent" lists the events in plain words (`d2-sent.png`). No request left the page in any run ("nothing is sent yet: no address is set").
- User impact: a person who reloads or clicks at once never reads that statistics are on. For a launch in the EU an opt-out that can be missed is a risk; at least keep the notice until it is dismissed by its X and make "Settings" in it a link.

### first-15  Support: all three attachments are pre-ticked, the third is cut off below the fold, and Send only makes a download
- Severity: confusing
- Steps: `?demo=box`, "..." > Support (`d4-support.png`): "Send the project with its steps", "Send a picture", "Send the last things done" are all ticked; the third row is half hidden behind the buttons. Type a message and tester@example.com, Send: "Your request is saved as help-request-....json in your downloads (no address to send it to is set up yet): send that file to us" (85 kB: message, email, project, picture, environment of 19 fields, last events).
- What works: empty message and bad email are refused with plain words; Escape keeps the typed message (earlier files-11: fixed); the type list is no longer cut off.
- User impact: "send that file to us" with no address is a dead end (earlier files-2: still there). Needs an address before launch; the whole project being ticked by default deserves one visible line.

### first-16  Models > Solids: empty size fields, wrong input taken silently, every solid dropped on the same spot
- Severity: confusing
- Steps: ring > Models > Solids > Box (`e2-Box-1.png`): Width, Depth, Height are empty with no default shown and no unit. Enter makes 20 x 20 x 20 (volume 8000, correct). Typed: "-5" makes a 5 wide box; "abc" makes 20 with no message; "0.0001" says "every size must be above 0" (it is above 0); "1e9" makes a box 1,000 km long with no question; a second Box lands on the first at the origin (volumes add: two bodies, one visible). The tool's button at the bottom is a ruler (the Dimension icon).
- What works: "1in", "2 cm", "10+5", "1,5" are understood (25.4 x 20 x 10 = 5080 added, correct). Cylinder 6283.19, sphere 4188.79, cone 2094.40, torus 1233.70, pyramid 1333.33: all correct. Two clicks in the view set width and depth.
- Reproduced: `e3.mjs`, `e4.mjs` once each (nine boxes).
- User impact: as a beginner's shortcut this is the fastest way to a solid in the app (3 clicks + Enter) and it is hidden three levels deep in the ring. Show the defaults in the fields and say when input was not understood.

### first-17  The history lesson is 20 steps, and shutting the window in the middle sends you back to step 1
- Severity: confusing
- Steps: tutorial, "Open the history" ... "Leave the sketch" (History, Bodies, eye, Sketches, eye, eye, Bodies, eye, Sketches, pencil, close, turn, Cross section, Offset plane, drag, apply, Cross section, turn, Normal to, Exit). Closing the History window at step 9 shows "Step 1: Open the history" (`c48.png`); it does pick up at step 9 after reopening.
- User impact: this one lesson is longer than all the others together and mixes four ideas (lists, visibility, cut view, offset plane). Consider splitting it.

### first-18  Undo and Redo are "learned" by the first Ctrl+Z / Ctrl+Y anywhere; after a redo the card does not come back to where it was
- Severity: cosmetic
- Steps: tutorial with a rectangle drawn in the open sketch ("Leave the sketch" on the card). Ctrl+Z, Ctrl+Y: the rectangle is back, the card says "Step 1: Open the circle menu" instead of "Leave the sketch" (`c21.png`, `c22.png`).
- Note: the earlier jump to the Undo lesson (guide-07) is gone. This is the root of first-01.

### first-19  Small things seen on the way
- Severity: cosmetic
- "Colour and finish" button is an empty white circle when the body is light grey (`c66.png`, 661,771).
- Clicking the top face of the practice cylinder shows two unexplained bubbles, "Clearances" and "Keep this horizontal" (`c66.png`).
- The chamfer size chip keeps the round-corner icon (`c75.png`).
- After a move the chip reads "Y 0", not how far it went (8.9) (`c77.png`).
- The bottom bar re-centres when a message chip comes or goes, so a button moves from under the pointer (Cross section 551 -> 530; I missed it once).
- Settings: the "Cache" card is an empty box (`d1-settings.png`).
- "Sketch 1" label slides under the bottom bar when the circle is large (`c25.png`).
- The progress line has no lesson names or marks until it is hovered; the bar folds away by itself after the first lesson and comes back only through the "Tutorial" chip.
- Orbit can go under the ground plane; "straight" views are then from below and the sketch is mirrored (`c55.png`).
- The card's X skips the lesson (its tooltip says "Close"); 1 to 4 s pass with no card before the next one.

## Worked well
- Fusion habits work at once: R, click, click, E, 10, Enter is a correct solid; units and sums in number fields ("1in", "2 cm", "10+5").
- Every volume I checked against the maths was right: extrude, diameter pull (45465.76), chamfer 8.7 on the rim (39758.87 = cylinder minus 2 pi x 24.0 x 37.845), through cut (r 5.4), five ready-made solids.
- The tutorial forgives most wrong moves: wrong ring item ("Put this away first: press Esc"), a tap where a hold is asked ("Hold Down: keep the Space bar pressed"), a rectangle in place of the circle, a skipped lesson, undo in the middle, a deleted solid ("Your solid is gone: Ctrl+Z").
- The card stays sharp above the ring's blur; its little animations match the text in all the steps I compared frame by frame (ring, pencil, chamfer in / round out).
- Return to model gives back my own model and my own camera; a linked sketch cannot be deleted by one slip.
- Messages with nothing selected are now one plain line ("Select a closed figure first (Esc to leave)"); Save... opens "Save".
- Statistics: Off really is off, and "Show what would be sent" is honest and readable.
- No console error, page error or dialog in any run; nothing was slow beyond a second.

## Earlier findings re-tried
- guide-01 ("Your solid is gone" over a person's own box): fixed (`g1.mjs`: only what was really done is learned).
- guide-02 (chamfer step animates the fillet drag): fixed in the Beginner Lesson (`c73.png`); the mini lesson "Fillet and chamfer" not tried.
- guide-03 (mini lesson accepts a fillet as a chamfer): not tried.
- guide-07 (undo jumps to the Undo/Redo lessons): fixed; what is left is first-18 and first-01.
- guide-08 (ring blur over the card): fixed.
- guide-10 (camera not restored on Return to model): fixed.
- guide-12 (empty picture box): not seen.
- first-02 (ring stays over its blurred reason): fixed (`n1.png`).
- first-04 ("Click it now" + ruler icon on E): fixed for E; the ruler is still the icon of the ready-made solids (first-16).
- first-08 (jargon after the first extrude, "Under-defined: N degrees of freedom"): still there.
- first-10 (Save... opens "Export", cut-off lists): fixed.
- first-11 ("1 steps"): fixed ("1 step").
- files-2 (Support only downloads a file, no address): still there.
- files-11 (Support draft lost on Escape): fixed.
- Not tried: first-09, first-12, the mini lessons, touch and pen.

## Launch view
- I would not ship this area as it is: the product inside is sound (geometry right, no crashes), but the first five minutes are not.
- Must fix: first-01 (bar skips lessons), first-02 (view lost on an empty model, Home dead), first-03 (false "bring into view"), first-06 (reload opens empty with no word).
- Should fix: first-04 (ghost over its target), first-05 (one line of help on the empty page), first-14 and first-15 (statistics notice that can be missed; Support with no address).
- The tutorial is close: it survived almost every wrong move I made. It needs its wording pass (first-11), a shorter history lesson and game mode moved out of the way.
- Not covered here: the 37 mini lessons, touch, pen, trackpad and the other 21 languages of the tutorial.
