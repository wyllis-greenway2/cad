# User-testing session, 2026-12-23 (`in_3174`)

The owner asked for the app (`app/`) to be used as a regular user would, to find bugs and UI / UX problems. Nine testers used it in headless Chromium (software GL) with real mouse, keyboard and touch input, one area each: first-time use, sketching, solid operations, history and bodies, moving and viewing, files and export, phone / small window / settings, tutorial and mini lessons, and the other tools. A second tester then tried to refute each finding from a fresh page, checked `docs/decisions` and searched the roadmap, handoff and reviews. Build `7285fd4c`.

**100 findings: 86 confirmed, 11 are how the owner or a decision asked for it, 2 were artefacts of the test, 1 did not reproduce.** Some confirmed rows are the same fault seen by two testers. No code was changed, and no test suite was run.

Limits: one browser engine, software rendering, no real phone, pen or trackpad. Causes and `file:line` are the second tester's reading of the code, not proven by a fix. Screenshots and repro scripts were in the session's scratch folder and are not kept; the steps below stand alone. Line numbers are from the tested build. The AI's ranking and grouping, not reviewed by the owner.

## Worst first

1. **Two tabs on one project: the later one silently overwrites the other** (`files-1`). The browser store writes with no revision check.
2. **Trim in one sketch cuts another sketch's line** (`sketch-2`); deleting the second sketch then leaves the first one open. Against `in_2816`.
3. **The pencil on an extrude can do something else than asked:** a minus typed on a hole's depth makes the hole vanish with no word (`solid-1`); on a step whose sketch was deleted it does nothing and the next number typed moves the body (`history-3`); on the demo box `h*2` is applied as 2 (`history-1`).
4. **A negative typed size shows a closed padlock and locks nothing** (`sketch-4`).
5. **Tutorial:** the chamfer lesson animates the fillet drag and accepts a fillet as a chamfer, and the reverse (`guide-02`, `guide-03`); a person who already has a solid is told "Your solid is gone" (`guide-01`).
6. **A refused typed dimension never clears** and any click tries it again (`sketch-1`).
7. **Scrolling far out keeps moving the camera's target** to millions of mm and the grid is gone on the way back (`view-02`). `dec_review_rest_2026_12_12` calls it already fixed.
8. **A History row loses its body eye** once the body's sketch is deleted (`history-2`).
9. **Japanese, Korean and Chinese call Vertical and Perpendicular by one word** (`narrow-1`).

## Patterns behind many rows

- **The tool ring's blur hides the reason it gives** (`first-02`, `view-01`, `advanced-1`, `guide-08`). The blur itself is `in_2681`; the reason being under it is the fault.
- **The floating number box lands on the bottom bar** and covers buttons or messages (`sketch-8`, `solid-3`, `narrow-7`, `advanced-10`, `history-7`, `view-09`).
- **Badges are drawn over open panels** (`solid-13`, `narrow-9`, `advanced-12`).
- **Typed or written work is dropped quietly** (`advanced-6`, `advanced-7`, `advanced-8`, `files-11`, `solid-8`, `first-12`).

## All confirmed findings

### Data loss (1)

#### `files-1` Same project open in two tabs: the later tab silently overwrites the other tab's work

- **Steps:** Viewport 1280x800. 1) Open http://localhost:5173/?demo=box (creates a project). 2) In tab A and tab B open '...' (1248,32) > Open... > Recents and click the same project (I used one opened from a file, 'bracket · 6 steps'). 3) In tab A press R, click (150,600), move to (250,620), type 11, Tab, 11, Enter: 'Sketch 2' rectangle appears. 4) In tab B (not reloaded) press C, click (150,600), move, type 7, Tab, 7, Enter. 5) Reload, then Recents > open that project. Repro snippets: (scratch file, not kept) then tab2.js.
- **Expected:** Both edits are kept, or a warning says the project is open in another tab, or the second tab forks a copy.
- **Actual:** Only tab B's circle is there. Tab A's rectangle is gone with no warning. The exported project has 4 lines (the original box sketch only) and 1 circle.
- **Second tester:** Repeated with two tabs on a demo-box project opened from Recents: tab A drew a rectangle, then the un-reloaded tab B drew a circle. After reload and reopen the circle is there and the rectangle is gone (4 steps), with no warning. Cause: app/src/platform/projects.ts writeLocal calls local.put with no baseRev, and the IndexedDB put (app/src/platform/store.ts:60-65) overwrites with rev+1 without any check. Only the memory and server path refuses a stale write (store.ts:29).
- **Decision:** dec_save_on_every_edit item 5 promises that a conflict keeps both versions, but it is written and built only for server sync.
- **Already recorded:** Not recorded as a bug. docs/reviews/migrant_walkthrough_2026-12-12.md:592 lists 'Editing in two tabs at once ...' as not checked.

### Wrong result (8)

#### `sketch-2` Trim from a sketch opened on blank space splits one outline across two sketches; deleting the new sketch removes sides of the old one

- **Steps:** 1280x800, fresh page. Z; R, click (300,250), click (600,550), Escape; C, click (600,400), click (700,400), Escape, Escape. Click blank (1000,200). Right-click (900,200), pencil bubble (900,88) (bar says 'A new sketch begins here. Sketch 1 is already on this plane'), scissors bubble (873,309), click the rectangle side inside the circle (600,450). Escape, Exit Sketch (745,777). History button (32,32), Sketches tab, click Sketch 2, press Delete.
- **Expected:** Trim either edits Sketch 1 (pieces stay in Sketch 1) or cannot cut another sketch's lines.
- **Actual:** The two remaining stubs of Sketch 1's right side are created in Sketch 2 (command log: new lines with sketch k_002 joined to corners of k_001, original side deleted). Selecting Sketch 1 shows its outline without them. Deleting Sketch 2 silently removes them and leaves Sketch 1 an open shape with no right side and no warning.
- **Second tester:** Reproduced by the same clicks. Trim in Sketch 2 cut Sketch 1's right side. After selecting Sketch 2 and pressing Delete, Sketch 1 is left open with no right side. No words are said (message and conflict are null). The detail 'no warning' is only partly right: the circle and two popped 'Coincident with circle' badges flash red briefly, which does not say that sides were lost. Likely cause: interaction/control/pointer.ts:540-548 trimUnder takes any drawn line or circle from candidatesAt, with no filter on the open sketch, and the pieces take the new sketch's id.
- **Decision:** Violates in_2816 (in an active sketch, another sketch offers only 'Edit [name]' and cannot otherwise be edited). dec_sketch_body_isolation_2026_12_14 (provisional, ai-unreviewed) says 'no bubbles, arrows, drags or delete'; trim was missed.

#### `sketch-4` A negative typed size is accepted but silently not locked, although its padlock shows closed

- **Steps:** Fresh page, 1280x800. Z; C, click (400,400), move to (500,400), type -10, Enter. Or: R, click (600,500), move to (400,300), type -30, Tab, 20, Enter.
- **Expected:** A negative diameter is refused like 0 is ('the size must be above 0'), or whatever is made keeps the typed size locked as the closed padlock says.
- **Actual:** -10 makes a circle of diameter 10 with no diameter constraint. For the rectangle only the 20 is locked; the -30 side is made 30 long but has no length constraint. The chip showed a green closed padlock for the negative value.
- **Second tester:** Circle with -10 gave a circle and 0 relations. Rectangle -30 x 20 gave 5 relations (4 H/V and only 1 length). Both sizes showed closed green padlocks before Enter. A typed 0 is refused with 'the size must be above 0'. Cause: interaction/control/modal.ts:292-295 locks only when the typed value is > 0 (a negative diameter is passed to lock() because want[0] is only tested for truth, yet no constraint results, probably refused by the solver and dropped at :339). The chip padlock is painted from !!f.typed (ui/chip.ts:120).
- **Decision:** Violates dec_sketch_typed_sizes_hold item 1 (typed sizes become locked dimensions; its rationale calls a padlock over a number not kept a false statement).

#### `solid-1` Editing a hole's depth with the sign used to make it removes the hole, leaving an 'Extrude N mm' step that does nothing

- **Steps:** 1200x800, /?demo=box. Move mouse to (100,400), press C, click (590,215), type 4, Enter. Esc. Click (578,215), type -8, Enter (hole made: volume 15899, 8 faces). Open History (32,32), click the step 'Extrude 8 mm' (77,266), click its pencil (245,266), type -10, Enter. Repro script: (scratch file, not kept)
- **Expected:** A 10 mm deep hole, since -8 made an 8 mm hole. Otherwise the app should refuse, or say the step now does nothing. The history label should show that the step is a cut.
- **Actual:** The hole disappears (volume back to 16000, 6 faces). The history shows 'Extrude 10 mm' with no error or message. Typing +10 in the same edit gives the 10 mm hole, so the sign meaning is reversed between creating and editing. The label drops the sign and never says cut or hole. Typing -100 did the same.
- **Second tester:** Repeated with real input. The hole made with -8 (volume 15899, 8 faces) goes back to 16000 and 6 faces after pencil, -10, Enter. The row reads 'Extrude 10 mm' with no error and the bottom bar is empty. The minus meaning 'the other way' at the pencil is built on purpose (the box shows the depth unsigned), so a cut then goes into the air. The fault a user feels is that it does nothing, silently, and the row never says it is a cut. +10 was not re-run by me; the code agrees it keeps the cut. Cause: app/src/interaction/operations.ts:847 (asStepNumber sets base 0 and scale=wayOf(value)) with :871, so typed -10 becomes +10. Nothing checks that a cut step no longer meets the body.
- **Decision:** dec_step_reopen.md:31: 'A number typed keeps the way the step goes; a minus typed is the other way'. That is the AI's change under in_3017, with the owner asked to confirm it, not the owner's own word. A cut that meets nothing and says nothing is noted in dec_feature_feature_repeat.md item 9 (copies) and dec_feature_through_cut item 2.
- **Already recorded:** roadmap.md:13 lists the in_3017 AI recommendations for the owner to see. The vanishing hole itself is not recorded.

#### `history-1` A formula with a parameter typed into a step's value box is applied as a different number ("h*2" gives 2 mm)

- **Steps:** 1280x800, open http://localhost:5173/?demo=box. Click the History icon (32,32), click the '...' tab (307,77), then Params (330,118). Name 'h', value '30', Enter. Click the History tab (63,77), the Extrude row (108,170), its pencil (245,170). Type h*2. Or click the number bubble that appears at (629,77), select all, type h*2 and press Enter.
- **Expected:** Extrude 60 mm. The Params page says a parameter name or formula can be typed 'in place of any number'. At the least, the value should be refused and left at 20.
- **Actual:** A message says 'That key is not allowed in a number box (digits, + - * /, brackets)'. When typing directly, 'h' and '*' are dropped and '2' is kept. In the second route the bubble visibly reads 'h*2'. In both cases Enter applies it as Extrude 2 mm, so the box shrinks to a slab.
- **Second tester:** Reproduced on ?demo=box with h=30: typing h*2 at the Extrude pencil gives the 'key not allowed' message, leaves 2 in the box, and Enter makes 'Extrude 2 mm'. NARROWER THAN REPORTED: on a box I drew and extruded myself, the same pencil opens a real extrude operation, takes 'h*2' and gives 60 mm. The demo box fails because reopenExtrude returns null for it (checked in the page; why it returns null I did not determine). The pencil then falls back to a push/pull of the top face, and formulaKey has no entry for pushpull, so letters are refused and the leftover digits are applied. The bubble route is also real: it shows 'h*2' while the value stays at the last accepted number (5 in my run), and Enter applies that number. Cause: app/src/interaction/control/modal.ts:485-486 (formulaKey), modal.ts:784-785 (refused text is not stored but stays in the input), modal.ts:636-641.
- **Decision:** dec_named_parameters (in_2634) says an extrusion's depth pencil takes a name, so the demo-box result violates it. Push/pull not tying is listed as Not done, but silently applying the leftover digits is not asked for.
- **Already recorded:** Partly: docs/reviews/customer_walkthrough_2026-12-11.md history-parameters-cannot-drive-steps (audit and in_2634 treat it as fixed). dec_named_parameters 'Not done' lists push/pull face handles as taking no names.

#### `history-3` The pencil on an extrude whose sketch was deleted does nothing, and a number typed next moves the body

- **Steps:** As history-2 (make an unlinked extrude, delete Sketch 1), then click the 'Body 1 - Extrude' row, click its pencil, type 10, press Enter. Seen with two bodies present, on an extrude edited to 40 mm, at an orbited view.
- **Expected:** Either the depth becomes 10 mm, or the pencil is absent or disabled, or a message says the depth can no longer be edited.
- **Actual:** The pencil only selects the body and shows move arrows, with no message. Typing 10 and Enter adds a new step 'Move 10 mm X' and moves the body sideways. The row still reads 'Extrude 40 mm'.
- **Second tester:** Reproduced with a single body. The pencil on the orphaned 'Extrude 20 mm' only selects the body and shows move arrows, with no message. Typing 10 and Enter adds 'Move 10 mm X' and shifts the body; the depth stays 20. Undo recovers it. Likely cause: reopenExtrude returns null when the figure is gone (app/src/interaction/roundedit.ts:101-102). openStep (modal.ts, the face fallback after it) then finds no own-number arrow and ends with stepEdit on a step with no number fields, leaving the body selected so digits start a Move.

#### `view-02` Scrolling out past the zoom limit keeps sliding the camera away to millions of mm; scrolling back in loses the grid and cannot zoom closer

- **Steps:** 1280x800, fresh ?demo=box. Mouse at (640,300). Scroll the wheel out (deltaY=100) 60 times. Then scroll in (deltaY=-100) 60 times.
- **Expected:** Zoom-out stops at the limit and the view stays put. Scrolling back the same amount returns near the start.
- **Actual:** Distance clamps at 5000 after about 20 notches but the camera target keeps moving: (4965,4965,2727) at 25 notches, (6945716,6945716,4401912) at 60. A 'Nothing in view / Reset camera' chip appears. After 60 notches back, distance is stuck at the 0.3 minimum with target (74,74,57), and the ground grid is gone.
- **Second tester:** Reproduced with the pointer on the box and on blank space (300,700): distance stops at 5000 while the target keeps running (6.9 million mm after 60 notches; 'Nothing in view / Reset camera' chip). 60 notches back leaves distance 0.3, target (74,74,57) and no ground grid. The picture itself looks near the start view and Reset camera is offered. I did not check 'cannot zoom closer'. Cause: the maxDistance stop exists only on the no-anchor branch (app/src/interaction/camera.ts:194); the anchored branch (camera.ts:212-221) clamps distance but keeps moving the target.
- **Already recorded:** docs/reviews/customer_walkthrough_2026-12-11.md camera-06; dec_review_rest_2026_12_12 lists it as 'Found already fixed' (it is not fixed with an anchor)

#### `guide-02` Chamfer lesson demonstrates the drag the wrong way, and accepts a fillet as a completed chamfer

- **Steps:** 1280x800. ... menu > Open tutorial (pick None or another, Mouse if asked), then choose 'Fillet and chamfer' in the list at the top. Finish 'Round the edge': click the highlighted edge (496,277), drag from (476,243) outward to (445,190), click an empty spot (1170,690). In part 2 click the edge (496,277) again. The card says 'Drag the arrow in, past the edge.' Follow the animated pointer: drag from (476,243) to (445,190). Click empty (1170,690).
- **Expected:** The animation drags inward, the same way as the text. A fillet is not accepted as the chamfer exercise.
- **Actual:** The animated pointer drags outward, away from the block, exactly as in the round lesson (frames h.png). Following it makes a fillet (radius badge 7.4). The lesson accepts it, says 'Apply it', then 'Complete!', and records fillet/chamfer as learned. The block has a round and no chamfer.
- **Second tester:** Reproduced. In the chamfer part, frames of the animated pointer show it dragging outward (up and left, away from the block) although the text says 'in, past the edge'. Following it made a round on that edge, and fillet/chamfer was recorded as learned with no chamfer on the block. Cause: interaction/guide/mini/kit.ts:55 gives every 'pull' step world {kind:'pull'} with no way:'in', and mini/fillet.ts:10 finishes both chapters on 'added:round', which covers either shape.

#### `guide-03` Round-an-edge lesson is also completed by making a chamfer

- **Steps:** 1280x800, http://localhost:5173/?demo=box. Click an edge (706,232), press 'Teach me' (893,777). Click the highlighted edge (496,277). The card says 'Drag the arrow away from the block.' Do the opposite: drag from (476,243) to (540,354). Click empty (1170,690).
- **Expected:** The lesson notices a chamfer was made and asks again.
- **Actual:** A 15.1 chamfer is made, the lesson says 'Apply it', marks fillet/fillet learned and moves on to the chamfer part.
- **Second tester:** Reproduced through Teach me on the demo box. Dragging the arrow inward in 'Round the edge' made a 15.1 chamfer, the card said 'Apply it', and after clicking empty space fillet/fillet was recorded and the chamfer part began. Cause: mini/fillet.ts:10 done:['added:round'] does not tell round from chamfer.

### Broken feature (4)

#### `sketch-1` A refused typed dimension stays pending: red highlight and number box never clear, and any click retries it

- **Steps:** Fresh http://localhost:5173/ at 1280x800. Press Z, wait 2 s, press R, click (300,250), click (600,550), press Escape twice. Click the bottom side (450,550), type 25, Enter. Click blank (1000,150), click the top side (450,250), type 40, Enter. Wait 10 s. Then click blank space.
- **Expected:** The refusal flashes and fades as described, the typed 40 is dropped (or stays visibly editable beside its line), and clicking elsewhere cancels it.
- **Actual:** After about 4.5 s the 'Delete constraint to proceed' button disappears, but three sides and their badges stay solid red indefinitely. A detached box reading '40' with a closed padlock stays at the bottom of the screen over the message text, and the message still says '(it flashes)'. The dimension operation is still open (state.op.kind = dimension, typed '40'). Clicking blank space does not cancel it: it re-submits 40, is refused again and the button comes back. Only Escape clears it.
- **Second tester:** Reproduced with real mouse and keys. 10 s after Enter, three sides and their badges are still solid red, the box '40' with a closed padlock sits over the message text, and the button is gone. A click on blank space brings the button back (the 40 is re-submitted), and it was still there 8 s and another click later. Escape ends it. Likely cause: interaction/control/modal.ts doEntry (about lines 443-455): a refused commit returns with s.op still open and the typed number kept. interaction/frame.ts:696 (`s.op && previewHeld.length`, set at frame.ts:545) then draws a permanent t:0 red flash instead of the fading one.
- **Decision:** in_366 / in_1720: the flash and button stay a moment longer and then fade. app/src/interaction/controller.ts:371-374 (in_2689 sw-stale-delete-constraint-offer) intends the offer to go with the next click; here the click re-submits and brings it back.

#### `history-2` After deleting an unlinked body's sketch, the body's History row loses its hide/show eye; a hidden body cannot be shown again from History

- **Steps:** Run (scratch file, not kept) against the driver (1280x800, empty page). By hand: click (972,776), press Z, press R, click (400,250) and (550,380), Escape, type 20, Enter. Click (1100,500), open History (32,32), click the Sketch 1 row (58,122), click its trash (268,122) twice. Then click the eye on the 'Body 1 - Extrude 20 mm' row (222,122). To see the hidden case, select the body, hide it with the eye in the bottom bar, then use the History row's eye.
- **Expected:** The row's eye hides and shows the body, as it did before the sketch was deleted and as it still does in the Bodies tab.
- **Actual:** The row's eye has been replaced by the eye for the (now deleted) sketch. It shows crossed out although the body is visible. Clicking it only flips the icon and nothing changes in the view. When the body is hidden, clicking the crossed eye on its History row does not bring it back. Likely cause, from reading the code: interaction/panels.ts:305 adds a sketch eye when the extrude has no sketch left, and ui/panel.ts:401-402 puts it in the same slot as the body eye.
- **Second tester:** Reproduced with repro-orphan.js and by hand. After Sketch 1 is deleted, the body row's eye is the sketch eye: it shows crossed out while the body is visible, and clicking only flips the icon. With the body hidden from the bottom bar, the History row eye does not bring it back (row greyed, body stays hidden). The Bodies tab eye and the bottom-bar eye still work, so there are workarounds. Cause: app/src/interaction/panels.ts:305 adds 'sketch' to an extrude row with no sketch, and app/src/ui/panel.ts:401-402 both call put(0, ...), so the sketch eye overwrites the body eye.

#### `files-2` Support saves the request as a download and says 'send that file to us' without any address

- **Steps:** 1) /?demo=box. 2) '...' > Support ('Get real human support'). 3) Type a message and the email tester@example.com. 4) Send.
- **Expected:** The message is sent, or the app says where to send the file. It should not promise an answer it cannot receive.
- **Actual:** A help-request-*.json is downloaded with the toast '(no address to send it to is set up yet): send that file to us ... Your messages in this window, where our answer will show'. No email, URL or other destination is given. The form says 'so we can answer' up to this point.
- **Second tester:** Sent a request with an email: a help-request json downloads and the bar says no address is set up, 'send that file to us', with no destination, and that the answer will show here. app/src/main.ts:957; endpoint and email are empty in shared/settings.ts (platform/help-send.ts).
- **Decision:** dec_feedback_and_friction (in_2851, provisional). The missing address is pending an owner setting; the wording is not something the owner asked for.
- **Already recorded:** app/src/platform/help-send.ts header: 'No address is known yet: the owner sets both'. dec_feedback_and_friction 'Replies need a server, which does not exist yet'.

#### `guide-01` A user who already has a solid is never taught Extrude, then is told "Your solid is gone" and to press Ctrl+Z

- **Steps:** 1280x800, mouse, clear site storage. Open http://localhost:5173/?demo=box. Click ... (1247,32), Open tutorial (1094,258), 'None or another' (718,270), 'Mouse' (561,222). The progress bar already has a segment filled, and localStorage cad.learn.v2 shows learned:["solid"] before the learner has done anything. Orbit (drag 300,300 to 600,320), pan (middle-drag 300,400 to 500,360), zoom (wheel both ways), click Z (680,717) to choose the plane, click the X on the Game mode card (1243,151). Draw the circle as told: right-click (400,500), pencil (400,388), Circle (492,436), click (400,400) and (480,400), right-click (700,600), click Exit Sketch (702,777).
- **Expected:** The next lesson is 'Pull it into a solid'. The user's own hidden model should not count as work done in the practice model.
- **Actual:** The extrude lesson is skipped because the user's box marked it learned. The card says 'Your solid is gone. The lessons that follow need the solid. Press Ctrl + Z to take the delete back, or draw a circle and pull it up again.' The learner never had a solid and deleted nothing. Pressing Ctrl+Z as told removes the circle they just drew, then the card switches to 'Redo'.
- **Second tester:** Reproduced from cleared storage on ?demo=box. cad.learn.v2 already had learned:["solid"] before the tutorial was opened. After orbit, pan, zoom, plane, circle and Exit Sketch the card read 'Your solid is gone ... Press Ctrl + Z to take the delete back'. Ctrl+Z removed the new circle, the card changed to 'Redo', and undo was recorded as learned. With no model loaded, 'Pull it into a solid' appears correctly. Cause: app/src/learn.ts:864 runs known() on whatever project is on screen, including the user's own, and lessons.ts:1051 counts any existing extrude as 'solid' learned. It persists in storage into the practice project.

### Confusing (41)

#### `first-02` Delete on an empty selection leaves the ring open over its own explanation, which is blurred and unreadable

- **Steps:** 1280x800, fresh page (empty model). Right-click at (640,400). Click the trash icon at (568,314). Wait 2 s or more.
- **Expected:** The ring closes, or the message stays readable: 'Delete: Click it (Esc to leave) / Select something to delete, or right click on it'.
- **Actual:** The ring stays up and the new message and its bar at the bottom are under the blur, so the click seems to do nothing except highlight the icon.
- **Second tester:** Seen: empty model, right-click, trash. 3 s later the ring is still up, and 'Delete: Click it (Esc to leave) / Select something to delete' is under the blur. Clicking blank space closes the ring and leaves the readable prompt with x and trash, so it is recoverable (m0.png); I rate it confusing, not broken. Likely cause: the ring's onBlocked callback dispatches runAction 'why:...' (app/src/main.ts:579). The reducer returns menu:null (app/src/interaction/control/modal.ts:1019), but runAction is excluded from the line that hides the ring (app/src/main.ts:2280), so ring.hide() is never called. This should affect every dimmed item with a 'select ...' reason, not only Delete.
- **Decision:** Violates dec_menu_picking 'Built after (in_951)': a dimmed item that needs a selection can be pressed and 'the menu steps aside'.

#### `first-08` Jargon messages after ordinary actions

- **Steps:** (a) Extrude a first rectangle (type 10 Enter): the bar says 'Sketch and body fully independent, edits do not inform each other' with a 'Link' button. (b) Exit a sketch with one circle: 'Under-defined: 3 degrees of freedom' (seen on the tutorial's Exit sketch step). (c) Click an edge where two things overlap: the bar says '1 of 2 here'. (d) Type 100 as a fillet on a 10 mm thick plate: a two-line message saying it 'was made as a region'.
- **Expected:** Plain wording a first-time user can act on.
- **Actual:** The messages use internal terms ('inform each other', 'made as a region', 'degrees of freedom', '1 of 2 here') without saying what to do. In (d) a large part of the plate is removed; that saturation looks intentional (dec_edits_saturate) but the wording does not make the result clear.
- **Second tester:** Seen: (a) after the extrude; (c) as '2 of 5 here' on clicking an edge of the demo box again; (d) typing 100 as a fillet cuts away a large part of the plate and shows a long 'made as a region' message. (b) I did not reproduce: a plain circle Exit sketch in the simple display showed the pull hint. Only (d) is a defect candidate: developer wording that does not say the size was reduced or that much of the part was removed (app/src/compiler/kernel/occt/interpreter.mjs:1996). The saturation itself is meant (dec_edits_saturate).
- **Decision:** Parts are meant: (a) is the owner's exact sentence (in_2862, dec_sketch_body_link); (b) 'Under-defined ... degrees of freedom' is his chosen standard term (in_2701, dec_standard_terms); (c) 'N of M here' follows in_1724 / row K49.

#### `sketch-3` A shape drawn with typed sizes takes several undos to remove

- **Steps:** 1280x800, fresh page. R, click (500,500), move to (800,500), type 30, Tab, type 20, Enter, Escape. Press Ctrl+Z twice.
- **Expected:** One Ctrl+Z removes the rectangle just drawn.
- **Actual:** Each typed size is its own history entry: the first two undos only remove the width and height locks ('Undid: 1 dimension'), with no visible change to the rectangle. A third undo is needed to remove it.
- **Second tester:** After R, typed 30 Tab 20 Enter, Escape: Ctrl+Z said 'Undid: 1 dimension', then 'Undid: 1 dimension', then 'Undid: 4 points, 4 lines'. Three undos for one rectangle. Cause: interaction/control/modal.ts:339 runs each typedLocks relation as its own command after the figure, not in the figure's batch as the guide constraints are (modal.ts:336-337).
- **Decision:** No entry asks for this. dec_auto_constraint_toggles keeps constraints made with a figure in one undo.

#### `sketch-5` Offset (and arc height) show a closed padlock on the typed number but keep nothing; the offset copy has no constraints

- **Steps:** 1280x800, fresh page. Z; R, click (300,250), click (600,550), Escape, Escape. Click inside (450,400), right-click there, pencil (450,288), offset bubble (345,440), type 5, Enter. Then drag the outer top-right corner (653,197) to (750,150). Arc: arc tool, click (300,400), click (600,400), move to (450,300), type 2, Enter.
- **Expected:** A closed padlock means the number is held, and the offset of a rectangle stays a rectangle with its offset distance (or no padlock is shown).
- **Actual:** The '5' chip shows a closed green padlock, but no offset dimension or horizontal/vertical constraint is added. Dragging one corner of the copy makes it an irregular quadrilateral. The typed arc height likewise shows a closed padlock and only an arcEnds relation is stored.
- **Second tester:** Offset 5: the chip showed a closed padlock, lines went from 4 to 8 and relations stayed 4, and dragging a corner of the outer copy made an irregular quadrilateral. In my run the outer outline is the one dragged. Arc with typed height 2: closed padlock, and only the arcEnds relation in the command log. For offset the padlock is the generic chip lock for any typed number (ui/chip.ts:120). For the arc, typedLocks returns early for kinds other than rect, circle and line (interaction/control/modal.ts:281).
- **Decision:** dec_dimensions_measure_then_lock rule 5 (typed numbers become locked dimensions, arc listed with a radius measure) is not met for the arc. dec_sketch_typed_sizes_hold covers only rect, circle and line. I found no entry saying an offset is meant to be a free copy.

#### `solid-2` Variable fillet handles and value boxes are shifted along the edge, one floating off the body

- **Steps:** 1200x800, /?demo=box. Click the top front edge (666,235). Click 'Variable' (607,777). Type 3, Tab, 8.
- **Expected:** Handles at the start, middle and end of the edge, about (502,298), (666,235) and (830,172), each with its value beside it.
- **Actual:** The double arrows are at about (578,268), (745,204) and (878,153), shifted 50-80 px along the edge line. The third arrow and its value box '3' (946,78) float in empty space past the end of the edge, so it is unclear which point each value belongs to.
- **Second tester:** Same positions as reported: arrows near (578,268), (745,204) and (878,153) on an edge running (502,298)-(831,172). The end arrow and its '3' box float past the end. Cause: the start, cut and end handles are built correctly (gizmo.ts:246-250), then the whole gizmo is slid by the click offset. app/src/interaction/control/handles.ts has that offset in the edge branch (by = u*dot(p - e.mid, u)), and e.mid is a quarter along the edge (operations.ts:669), so a click in the middle shifts everything by 25%. It is applied at handles.ts:176, which exempts only the two-distance arrows (line 175). Station arrows need the same exemption.
- **Decision:** in_1946/in_1950 ask for the arrow near the click. That covers the single constant-size arrow, not the per-station arrows.

#### `solid-4` Editing an earlier fillet or hollow accepts an impossible size that creating it refuses

- **Steps:** 1200x800, /?demo=box. Click edge (666,235), type 5, Enter. History (32,32), click 'Fillet 5 mm' (70,218), pencil (245,218), type 100, Enter. The same happens with a hollow: hollow 2 mm, then edit its Wall to 15.
- **Expected:** The same refusal as at creation: keep the old size and let the user type again.
- **Actual:** The preview bar says the size cannot be made, but Enter commits it anyway. The step turns red ('Fillet 100 mm x' or 'Hollow 15 mm x') and the fillet or hollow vanishes from the body. The user has to undo or edit again.
- **Second tester:** Fillet: creating with 100 is refused and the tool stays open. Editing 5 to 100 previews 'That size cannot be made', but Enter commits a red 'Fillet 100 mm x' and the fillet is gone. A bar message then explains it and suggests undo. Hollow 2 edited to 15 likewise becomes a red 'Hollow 15 mm x' with a message (I did not re-check hollow creation at 15). So it is not silent, but the edit path and the create path disagree. Cause: the pencil commit uses setStepParams and reports the failure afterwards (session.ts EDITS/noted) instead of refusing as nothingLeft/commitOp do at creation.
- **Decision:** A step that cannot be made staying in the list, red, with why, is the recorded behaviour (dec_history_navigation, cited by dec_failed_round_leaves_the_rest). It is aimed at steps broken by earlier changes; I saw no owner words saying a direct pencil edit should commit one.
- **Already recorded:** handoff.md:7973 (in_2634): history-oversize-fillet-after-edit-is-silent was fixed by saying it after the change.

#### `solid-6` Preview of a refused push shows an inverted body growing downward below the ground

- **Steps:** 1200x800, /?demo=box. Click the top face (590,210), drag its arrow from (590,125) to (590,60), release, type -100.
- **Expected:** The preview keeps the last valid shape, or marks the value as invalid.
- **Actual:** A large translucent solid extends down below the origin, as if this would be the result. Only after Enter does a message say the cut is not possible.
- **Second tester:** Repeated after a drag and also on a fresh face: while -100 is in the box, a large translucent solid extends below the ground. After a drag, Enter refuses it ('there is 20 mm of the body behind this face'). On a fresh face, Enter deletes the whole body instead, so the preview is wrong either way. The refusal is only checked at commit (operations.ts nothingLeft, called from modal.ts commitOp); the live preview does not check it.
- **Already recorded:** Related only: solids-push-through-flips-body in dec_solids_minors_2026_12_12 ('Not changed'). The inverted preview is not recorded.

#### `solid-8` A mistyped number is silently turned into a different number (1.2.3 becomes 1.23)

- **Steps:** 1200x800, /?demo=box. Click the top face (590,210), type 1.2.3, Enter. Related: typing 1e2 rejects the 'e' with a message, leaves 12, and Enter commits 12 mm.
- **Expected:** The invalid input is flagged and not committed.
- **Actual:** The second dot is dropped without a message and the extrude becomes 1.23 mm. For 1e2 the body becomes 12 mm.
- **Second tester:** Typed with 200 ms between keys. 1.2.3 shows 1.23 with no message and commits it (volume 984). 1e2 shows 'That key is not allowed in a number box', keeps 12 and commits 12 mm (volume 9600), so that case is at least announced. Cause: app/src/shared/numbers.ts:47 returns null for a second dot, and the null is dropped silently (operations.ts typeOp).

#### `history-4` Delete-sketch warning says the extrude 'cannot be made without it', but the body stays

- **Steps:** Empty page: draw a rectangle, extrude 20 (as in history-2), open History, click Sketch 1, click the trash once, read the message, click the trash again. The bar after extruding says 'Sketch and body fully independent'.
- **Expected:** A warning that matches the outcome, for example that the body stays but its depth and link can no longer be edited.
- **Actual:** The warning reads 'Extrude 20 mm is made from this sketch and cannot be made without it: press delete again to delete the sketch anyway'. The body remains, which suggests to the user that it would be lost. On ?demo=box, where the body really is lost, the message is the same, so the two cases cannot be told apart. The bar also still offers 'Link' for the orphaned body, and pressing it answers 'Its sketch is gone, so there is nothing to link'.
- **Second tester:** Reproduced the exact warning, 'Extrude 20 mm is made from this sketch and cannot be made without it: press delete again...'. The body stays after the second click. The orphaned body's bar still offers 'Link', which answers 'Its sketch is gone, so there is nothing to link'. The message at app/src/interaction/control/bodies.ts:67 is the same whether or not the body will survive. I did not rerun the demo-box deletion; the code uses the same string there.
- **Already recorded:** The warning itself was added for change-delete-first-sketch-no-warning (docs/reviews/migrant_walkthrough_2026-12-12_mends.md, 'mended'). The mismatch with the outcome is not recorded.

#### `history-5` Automatic body names renumber: an existing 'Body 1' becomes 'Body 2', and 'Body 2' becomes 'Body 1'

- **Steps:** ?demo=box, open History. Drag the teal bar under the last row (160,198) up to (160,135) so the extrude is rolled back. Press C, click (900,600) and (960,600), Escape, type 10, Enter. Drag the bar (160,246) down to (160,330). Then open the Bodies tab, click Body 1 and press Delete.
- **Expected:** A body keeps the name it was given. The original box stays 'Body 1' and the new cylinder gets the next free number. Sketch names already behave this way.
- **Actual:** The original box is now 'Body 2' and the newly inserted cylinder is 'Body 1'. Deleting 'Body 1' then renames the box back to 'Body 1'.
- **Second tester:** Reproduced: with the extrude rolled back, a new cylinder is 'Body 1'. Rolling forward, the original box reads 'Body 2 · Extrude 20 mm'. Deleting 'Body 1' (the cylinder) turns the box back into 'Body 1'. The default name is the body's index among the current bodies, not a stored number: app/src/interaction/panels.ts:97 (bodyNumber). Renamed bodies are not affected.

#### `history-6` An internal step id is shown to the user: 'Step s_003 cannot be made any more'

- **Steps:** ?demo=box, click the front top edge (706,235), press F, type 4, Enter. Open History, click the Extrude row (108,170), click its trash (291,170) twice.
- **Expected:** The message names the step as the list does, for example 'Fillet 3 mm cannot be made any more'.
- **Actual:** The bottom bar reads 'Step s_003 cannot be made any more: there is no body yet; undo takes the change back'. No s_003 appears anywhere in the interface. The broken Fillet row also moves above 'Sketch 1' in the list.
- **Second tester:** Reproduced (Fillet 4 mm, then trash on the Extrude twice): the bar reads 'Step s_003 cannot be made any more: there is no body yet; undo takes the change back', and the red Fillet row moves above Sketch 1. Cause: app/src/interaction/session.ts:341 (cannotBeMadeSaid) joins raw step ids instead of scene.names or stepLabel.
- **Decision:** dec_body_edge_pieces says such a change is reported, and its example shows 'step s_008'. It records the behaviour as built, not an owner request for ids.
- **Already recorded:** The same id message is quoted inside other findings in docs/reviews/customer_walkthrough_2026-12-11.md (around lines 223-225, and inspect-delete-edge-destroys-body, 'cryptic step s_002'). The id itself was not pinned as a fault of its own in what I grepped.

#### `view-01` Ring menu stays on screen, blurring everything, after choosing an item that cannot run (Play, Pivot, Path repeat, Exploded view with one body); the explanation is unreadable

- **Steps:** Viewport 1280x800, fresh ?demo=box. 1) Right-click the top face at (600,230). 2) Click 'Move' (638,335). 3) Click 'Play' (495,190). Wait 6 s. Also seen: Move > Pivot; Repeat > Path repeat; View > Exploded view with only one body.
- **Expected:** The ring closes and the reason ('Select a body on a pin or a rod...') is readable, or the ring stays and nothing blurs the reason.
- **Actual:** The ring stays up with the whole page blurred, including the message and instruction at the bottom. state.menu is already false, but the icons are still in the DOM and still clickable (clicking Move at (575,339) in this leftover ring starts Move). It goes away only after Esc or a click. The message, once readable, says 'Play: Click it (Esc to leave)', which does not say what to click.
- **Second tester:** Reproduced with Move > Play: the ring stays and the whole page is blurred, the bottom-bar reason included. The ring staying after a blocked item is by design, and so is the blur behind the ring; blurring the reason is the defect. The claim is overstated on readability: after one click on empty space the ring goes and the full reason ('Select a body on a pin or a rod (the first body of a coaxial mate)') is clearly shown with Play armed. I did not try Pivot, Path repeat or Exploded view. Likely cause: a dimmed bubble calls why:<id> and keeps the ring up (app/src/main.ts:579, ui/ring.ts bubble handlers), while the scrim (shared/style.ts:396, LAYER.ringScrim 1009) covers the bottom bar.
- **Decision:** dec_menu_picking (in_538: the ring stays open); in_2681 (ring fades what is behind it). Neither asks for the reason to be blurred.

#### `view-03` Line repeat silently does nothing for 5000 copies or a spacing of 0

- **Steps:** 1280x800, fresh ?demo=box. Right-click (600,230) > Repeat (562,335) > Line repeat (638,125). Either click the Copies box (226,500), Ctrl+A, type 5000, Enter; or just type 0 (goes to Apart) and press Enter.
- **Expected:** A message with the allowed range, with the tool staying open so the value can be fixed.
- **Actual:** The preview vanishes, Enter closes the tool, no message, nothing is added. The next Ctrl+Z says 'Undid: Extrude 20 mm', so the box itself is undone. (101 copies is accepted.)
- **Second tester:** Reproduced for 5000 copies and for typing 0: the preview goes, Enter closes the tool with no message and nothing added, and Ctrl+Z then says 'Undid: Extrude 20 mm'. Cause: placements() returns [] above MOST=200 (app/src/operation/repeat.ts:22,34), so patternCommand returns null (interaction/pattern.ts:~78) and Apply is silent. The '200 copies' message exists only in compiler/graph.ts:880, which is never reached.
- **Decision:** Goes against in_2670 item 4 (cap the input, flash red, 'Limit of [x] before invalid geometry'), recorded in dec_history_inspect_2026_12_12 for gears and fasteners; repeats were not covered.

#### `view-04` Round repeat puts its default axis far off screen, so neither the axis ball nor the copy preview is visible

- **Steps:** 1280x800, fresh ?demo=box. Right-click (600,230) > Repeat (562,335) > Round repeat (702,183).
- **Expected:** Axis, centre ball and preview of the 4 copies are visible (or the view fits to show them).
- **Actual:** Only fragments of rings at the left edge and a corner of one copy behind the bottom bar; the 'n 4 / 360' box floats alone. The message says 'click the ball at the centre', but no ball is on screen. Pressing Enter then Home shows the four bodies spread widely.
- **Second tester:** Reproduced: only partial rings at the left edge, a corner of a copy under the bar and the n/360 box; no centre ball on screen although the message says to click it. After Enter and Home the four bodies are widely spread. Cause: the default pivot is 1.5 body widths along +X from the body's middle (app/src/interaction/pattern.ts:55, x = mid + ext*1.5 = 60 for the 40 mm box) and the view is not fitted to it.

#### `view-07` Measure panel does not close with Esc or a blank click once tape mode has ended

- **Steps:** 1280x800, fresh ?demo=box. Right-click (600,230) > View > Tape measure (499,279). Click corner (382,227), Shift+click corner (870,172). Press Esc several times, then click empty space (1100,600).
- **Expected:** Esc (or leaving the tool) closes the Measure panel.
- **Actual:** The tape chip and tool are gone (state.tape false) but the large 'Measure' panel stays over the upper left until its own X is clicked.
- **Second tester:** Reproduced: the tape is already off after the Shift+click (a selection change turns it off), and the Measure panel stays through four Esc presses and a blank click; only its X closes it. Cause: app/src/interaction/controller.ts:347 sets tape:false without closing panel 'measure' (control/modal.ts:901, Esc, does the same).
- **Decision:** Violates dec_measure_report point 1 (the tape measure entry 'closes it when the tape goes off')

#### `view-08` Repeat > Copy from a right-click on a body says 'Select something to copy', unlike Line or Round repeat, which take the body under the click

- **Steps:** 1280x800, fresh ?demo=box. Right-click the top face (600,230) > Repeat (562,335) > Copy (498,277).
- **Expected:** Copies the thing that was right-clicked, as the other Repeat items do.
- **Actual:** Nothing is copied; the message is 'Select something to copy'.
- **Second tester:** Reproduced: 'Select something to copy', nothing copied. Line and Round repeat work with nothing selected on the single body. Cause: doCopyCapture uses only the selection (app/src/interaction/control/modal.ts:~1813), while the repeats fall back to the body (interaction/operations.ts:~698, pattern.ts:33-37). dec_copy_paste's 'capture what is selected' is the AI's own unreviewed reading.

#### `files-3` After a reload the canvas is empty with no hint that the work was kept

- **Steps:** 1) Fresh /. Draw a rectangle (R, two clicks, 30 Tab 20 Enter), Escape, E, 15, Enter. 2) Press reload.
- **Expected:** The last project reopens, or a visible 'Resume last project' prompt appears.
- **Actual:** A blank model with no message. A user would think the work is lost. It is only found through '...' > Open... > Recents (three clicks). The menu's 'Saved' label next to Save... also reads as saved to a file, although it only means kept in this browser (it shows on a demo box never saved). The README says every load starts fresh, so this may be intended; the discoverability is the problem.
- **Second tester:** Fresh page, drew and extruded a box, reloaded: empty scene, and no line or prompt over 7 seconds. The work is in Recents. Starting empty is what the owner asked for. The missing pointer is not: dec_backup says that otherwise 'one line says where projects are', but projectsHint (app/src/main.ts:2392) only shows a line when some project is more than 3 days old and not backed up. I did not see the 'Saved' label claimed for the menu: the '...' list opened on the reloaded page showed none.
- **Decision:** Blank start is intended (in_663, in_1217). The absent hint contradicts dec_backup 'Also built (in_2730)' (provisional).
- **Already recorded:** migrant_walkthrough_2026-12-12_mends.md:416 mentions reload-reopens-last as not decided.

#### `files-4` Recents fills with indistinguishable 'Project <date time>' entries and duplicates, with no rename

- **Steps:** 1) Load /?demo=box a few times, and open the same .cad.json file twice through Open... > Browse files. 2) Open... > Recents.
- **Expected:** Projects can be named or renamed or have thumbnails; reopening the same file does not pile up identical rows.
- **Actual:** Rows such as two 'Project 2026-12-22 23:37 · 2 steps' and two 'bracket · 6 steps', no thumbnails, and I found no way to rename. Also reads '1 steps'.
- **Second tester:** Opening bracket.cad.json twice gave two 'bracket · 8 steps' rows beside several 'Project <date time>' rows, with no thumbnails. The 'no way to rename' part is overstated: the name can be changed from the History panel's title corner per the code (projectRenameTo, app/src/main.ts around 1938, in_2752), which I did not click through; Recents itself offers only open and delete. '1 steps' follows from the unpluralised `${m.steps} steps` at main.ts:1928 (read in code, not seen on screen).
- **Already recorded:** migrant_walkthrough_2026-12-12_mends.md:416 (print-projects-cannot-be-named: each load still makes a new row; rows have no thumbnails).

#### `files-5` Laser cut keeps bad machine values even though the file was never saved

- **Steps:** 1) /?demo=box. '...' > Fabricate > Laser cut... 2) Set Work area width 10, Make the file, and do not press 'Save the file'. 3) Reload and repeat with Kerf 50, then Rapid speed 0. 4) Reload, open Laser cut again, Next.
- **Expected:** Values from an unsaved or cancelled run are not stored in the machine library; impossible values are refused with a message.
- **Actual:** The dialog shows width 10, kerf 50 and rapid speed 1 (0 was silently changed to 1), and the machine is now 'My laser (version 3)'.
- **Second tester:** Width 10, then kerf 50, then rapid 0, each with only 'Make the file' and never 'Save the file'. After reload the machine showed width 10, kerf 50, rapid 1. app/src/main.ts:1861-1869 stores the answers, the machine and the project's plan before the 'Before you cut' dialog. app/src/interaction/manufacture.ts:192 clamps rapid and sizes with Math.max(1, ...) without saying so. A 'remember' option, on by default, governs the library save.

#### `files-6` Laser cut accepts a negative kerf and the output ignores it

- **Steps:** 1) /?demo=box. Fabricate > Laser cut. 2) Kerf -30. 3) Make the file > Save the file.
- **Expected:** The field refuses a negative kerf, or says it will be treated as 0.
- **Actual:** Only a note 'Kerf is below 0 mm'. The file is saved with the path on the drawn line (X0..40, Y0..20), so the typed value was silently not applied.
- **Second tester:** Kerf -30 gives only the note 'Kerf is below 0 mm'. The saved Drawing.nc runs on the drawn line (X40, Y20). The schema declares min 0 (manufacturing/routes/laser-outline/index.ts:11) but registry.ts:43 only reports it, and prepare.ts:110 applies the offset only when kerf > 0.
- **Decision:** dec_laser_outline_route: 'Findings (advice, never a block)', so not refusing is by design; silently ignoring the value without saying so is not covered.

#### `files-9` Opening a project file with an unknown command does nothing: no message, only an uncaught TypeError

- **Steps:** 1) Take a saved .cad.json and replace "commands" with [{"type":"nonsense"}] ((scratch file, not kept) 2) Fresh /. Open... > Browse files > that file.
- **Expected:** 'This project file is damaged', as for other broken files.
- **Actual:** Nothing happens and no message is shown. The console has PAGEERROR 'Cannot read properties of undefined (reading ok)' at operation/history.ts:367. This needs a hand-edited or corrupted file.
- **Second tester:** Browse files with the bad-command project: no message, the scene stays empty, PAGEERROR 'Cannot read properties of undefined (reading ok)' at operation/history.ts:367 by way of file.ts:86. file.ts:59 checks only that commands is an array, not the command types. Rated below broken-feature because it needs a hand-edited or corrupted file.

#### `files-10` A bad 'Scale by' value closes the import dialog, so the file has to be picked again; a blank field is reported as 0

- **Steps:** 1) Fresh /. Open... > Browse files > an STL. 2) Clear 'Scale by' (or type 0 or -2). 3) Import.
- **Expected:** The dialog stays open with an inline error on the field.
- **Actual:** The dialog closes and a toast says 'The scale must be above 0 and below 10000 (it was 0): nothing was imported', even when the field was blank.
- **Second tester:** With 'Scale by' cleared, Import closes the dialog and the bar says 'The scale must be above 0 and below 10000 (it was 0): nothing was imported'. The check runs after the dialog has returned (app/src/main.ts:2101), and a blank field becomes 0.
- **Already recorded:** The main.ts:2101 comment cites files-05, which added the message so the value is no longer dropped silently; the closing dialog is not recorded.

#### `files-11` A half-written Support message is lost on Escape

- **Steps:** 1) '...' > Support. 2) Type a long description in the message box. 3) Press Escape. 4) Open Support again.
- **Expected:** The draft is kept, or closing asks first.
- **Actual:** The message box is empty. Only the email is remembered.
- **Second tester:** Typed a long message, pressed Escape, reopened Support: the message box is empty. app/src/main.ts around 941-946: when the dialog returns null the typed values are discarded, and only the email is stored (HELP_EMAIL_KEY).
- **Decision:** dec_feedback_and_friction keeps what was typed only across a validation refusal; nothing covers closing the window.

#### `narrow-1` Japanese, Korean and Chinese (both) use the same word for the Vertical and Perpendicular constraints

- **Steps:** 390x844 touch (any size). Open http://localhost:5173/, then the ... button, Settings, choose 日本語. Scroll to the automatic constraints section (自動で作られた拘束).
- **Expected:** Vertical and Perpendicular have different names (e.g. 鉛直 and 直交).
- **Actual:** Both rows read 垂直, one after 水平 and one after 平行, so the user cannot tell which switch is which. The locale tables confirm that "Vertical" and "Perpendicular" are identical in ja.ts (垂直), ko.ts (수직), zh.ts and zhtw.ts (垂直). The screen was checked in Japanese only.
- **Second tester:** Reproduced at 390x844: in Japanese Settings the automatic constraints list has 垂直 twice (after 水平, and after 平行). The tables have identical strings for both keys: app/src/locales/ja.ts, ko.ts, zh.ts and zhtw.ts, line 778 ("Perpendicular") and line 1014 ("Vertical"). Only Japanese was checked on screen; the other three were read from the tables. It is a translation error: "Vertical" should be 鉛直 in ja and needs its own word in ko and zh.
- **Decision:** dec_languages only says the machine translations are to be read by a person before being relied on; it does not intend this.

#### `narrow-2` Dark theme: the body's edge lines are practically invisible

- **Steps:** Open http://localhost:5173/?demo=box at 800x500 (also seen at 390x844). ... then Settings, Theme Dark, Done. Edge lines is at its default, Show.
- **Expected:** Edges are clearly visible, as in the light theme (dark outlines on light faces).
- **Actual:** Edges are near-black on dark grey faces over a near-black background. The box reads as soft shaded patches, the outline and face boundaries are hard to see, and picking an edge would be guesswork.
- **Second tester:** Reproduced at 800x500 with ?demo=box and theme Dark. The faces can be told apart by shading, but the edge lines are nearly invisible on the near-black body and background. This is software GL, but the cause is the colour values: the dark body is 0x111114 (shared/style.ts:196 DARK_VIEW) while the edge colour stays settings.theme.bodyEdge, which is dark and read once (ui/view.ts:107). applyTheme in main.ts does not change it. The black body is the owner's ask; faint edges are not.
- **Already recorded:** docs/handoff.md:9856: "Not done: the body's edge colour (`#2a2a2d`) stays dark on a black body, so edges may be faint"

#### `narrow-5` A refused typed size still shows as applied: green lock on the refused value, and at 0 the preview flattens the body

- **Steps:** 390x844 touch, ?demo=box. Close the statistics banner. Tap the top face (190,340). Drag the hand knob from (190,182) up to (190,112). Tap the number chip (172,30), tap 0 (147,816), then Enter (338,816).
- **Expected:** A refused value is marked as invalid (not locked), and the preview keeps the last valid size.
- **Actual:** The bar says 'That size would leave nothing of the body...', but the chip shows 0 with a green closed lock, as if accepted, and the body is drawn collapsed flat. The same green lock appears on an invalid entry in inch mode (a lone " character).
- **Second tester:** Reproduced with real touch events at 390x844. After typing 0 and Enter, the bar gives the refusal, the chip keeps '0' with a green closed lock, and the body is drawn flattened to an outline. Pressing apply leaves it in that state; Cancel restores the body, so no data is lost. The lock comes from ui/chip.ts:120 (paintLock is driven by f.typed alone, with no notion of a refused value). The refusal text is from interaction/operations.ts:974-989 (nothingLeft), and the preview still applies the typed value.
- **Decision:** The refusal itself is intended (dec_edits_saturate, in_2578). dec_drag_preview_without_kernel says a refused size keeps the picture it had; the flattened preview goes against that intent.

#### `narrow-8` Cancelling a push/pull leaves an orange '-1' history badge, and Redo brings the cancelled change back

- **Steps:** 390x844 touch, ?demo=box. Close the banner (232,816). Tap the top face (190,340), drag the knob (190,182) up 42px and release, then tap the X at bottom left (38,816). Then tap + (195,803) and the left arrow, redo (95,803).
- **Expected:** Cancel discards the operation and leaves history as it was: no badge and nothing to redo.
- **Actual:** The History button gets an orange '-1' badge. Redo reports 'Redid: a change to Extrude 27.8 mm' and applies what was cancelled. This may be intended design (cancel implemented as undo).
- **Second tester:** Reproduced: after Cancel the body is restored but History shows an orange '-1', and Redo reports 'Redid: a change to Extrude 32.9 mm' and applies the cancelled pull. Cause: interaction/control/modal.ts:922-926 (cancelOp) calls takeBackLast, which at the end of history is a plain undo (operation/history.ts:219), leaving the step as a redo. The code comment there says that at an earlier step the step is removed, not left to come.
- **Decision:** dec_interaction_spec (in_244): Esc cancels and 'an operation takes back every step it made'. It does not say the step should remain redoable.
- **Already recorded:** docs/reviews/migrant_walkthrough_2026-12-12/bodies-move-align-copies-booleans.md:289: 'the cancelled step stays as a redo and the History button gets an unexplained orange -1 badge' (also migrant_walkthrough_2026-12-12_raw.json:1867).

#### `guide-04` Lesson says 'Click the front edge of the top' but highlights the back edge

- **Steps:** 1280x800. Open tutorial, choose 'Fillet and chamfer' in the list (or select a box edge and press Teach me). Look at step 1.
- **Expected:** The text and the highlight refer to the same edge.
- **Actual:** The highlighted and pointed-at edge is the far back-left one (from about 298,348 to 694,206). A learner who clicks a real front edge, for example (753,395), is also accepted.
- **Second tester:** The highlighted edge is the far back-left one while the text says 'front edge of the top'. Clicking the real front edge (753,395) is accepted and moves on. Cause: mini/fillet.ts:4 FRONT is the y=-20 edge, which is at the back in the default view (the camera looks from +X,+Y).

#### `guide-05` Fillet lesson cards show pictures of a different operation (circle, cylinder extrude)

- **Steps:** 1280x800. Open tutorial > 'Fillet and chamfer'. Watch the small picture in the card at each step: Pick an edge, Round or Chamfer the edge, Apply it.
- **Expected:** The picture shows an edge being clicked, then an edge being rounded or chamfered.
- **Actual:** 'Pick an edge' shows a filled circle being clicked. 'Round the edge' and 'Chamfer the edge' show a circle being pulled up into a cylinder. 'Apply it' shows a circle.
- **Second tester:** Seen: 'Pick an edge' shows a circle being clicked, 'Round the edge' and 'Chamfer the edge' show a cylinder being pulled up, 'Apply it' shows a circle. Cause: mini/kit.ts:50-59 has one generic picture per kind of gesture (click uses the circle scene, pull uses the extrude scene).
- **Already recorded:** docs/roadmap.md:9 (8) records card pictures differing from the page, but only for the beginner course, not these mini-lesson pictures.

#### `guide-07` Undoing a mistake in mid-tutorial jumps to the last lessons (Undo, Redo)

- **Steps:** 1280x800, tutorial up to 'Pick the circle' (circle drawn, sketch exited). Press Ctrl+Z.
- **Expected:** The lesson stays on track, for example by asking to redo or draw the circle again, without counting a final lesson as done.
- **Actual:** The card changes to 'Redo: Press Ctrl + Y' out of order, the progress bar jumps forward, and undo (then redo) are recorded as learned, so those lessons are never taught.
- **Second tester:** With the circle drawn and the sketch exited, Ctrl+Z switched the card to 'Redo: Press Ctrl + Y' and recorded undo. Ctrl+Y then recorded redo, so neither lesson will be taught. The solid lesson did come back after the redo, so the course recovers. Cause: progress.ts:56-58 did() learns any sequence whose action happens, even one not yet shown (the comment there says this is intended by the builder, not by an owner entry), and pick() then falls through to the redo sequence.
- **Already recorded:** tutorial_adversarial_2026-12-18_pass3.md:23 trackpad-W6 (out-of-order Redo lesson, unverified).

#### `guide-08` The lesson instructions are blurred unreadable while the circle menu is open

- **Steps:** 1280x800, tutorial at 'Open the circle menu'. Right-click (400,500).
- **Expected:** The card for 'Open Sketch' / 'Pick Circle' stays readable, since it is telling the user what to pick.
- **Actual:** The menu's background blur covers the lesson card too. 'Click the pencil' and 'Click the circle' cannot be read; only the highlight on the icon helps.
- **Second tester:** With the ring open the whole card ('Open Sketch / Click the pencil') is unreadable behind the blur. The real ring icon is still highlighted. Cause: the full-page backdrop blur in ui/ring.ts:25-33 (z 1009, shared/style.ts:396) sits above the guide card.
- **Decision:** in_2725 asks for the background blur behind the ring; it does not say the lesson card should be blurred.
- **Already recorded:** docs/roadmap.md:9 (3) 'the tool ring blurs the tutorial card while it says Click the circle'.

#### `guide-10` Returning from the tutorial does not restore the user's camera

- **Steps:** 1280x800, ?demo=box. Note where the box is (x about 382 to 871). Open tutorial, then press 'Return to model' (817,777).
- **Expected:** The model comes back with the view it had.
- **Actual:** The model is back but the camera differs: the box is larger and lower (x about 313 to 924, y 175 to 703) and the Z label now overlaps the top face. A toast says 'Opened Project <date>' although the user opened nothing.
- **Second tester:** Stronger repro: orbit and zoom the demo box, open the tutorial, press Return to model. The camera went from azimuth -0.71, elevation 0.98, distance 141 to 0.785, 0.5, 93, so the user's view is fully lost. The toast reads 'Opened Project <date>'. Cause: main.ts:1970 learnKeepFrom saves no camera, and learnLeave (main.ts:1990-1997) reopens through adopt (main.ts:875), which refits.

#### `advanced-1` The reason a tool cannot start is shown behind the ring's blur and cannot be read

- **Steps:** Viewport 1280x800. Load /?demo=box. Right-click empty space at (1100,600), then choose Shape > Fabricate > Material (bubbles by tooltip). The same happens with Shape > Boolean > Subtract, and with Move > Screw in.
- **Expected:** A readable message such as 'Select a body first', or the ring closes and the message shows.
- **Actual:** The ring stays open with its blur over the whole page, including the message bar at the bottom ('Select a body first', 'Subtraction... needs two bodies'). The text is an unreadable smudge. Pressing Escape closes the ring and clears the message too, so the user never learns why nothing happened.
- **Second tester:** Reproduced with /?demo=box, ring > Shape > Fabricate > Material. 'Select a body first' is in the page, but the whole bottom bar is blurred and unreadable while the ring stays open. Escape closes the ring and the message goes with it. I did not repeat Subtract or Screw in. Cause: the ring scrim is position:fixed;inset:0 with backdrop-filter at LAYER.ringScrim 1009 (app/src/ui/ring.ts:25, app/src/shared/style.ts:396), and the message bar sits below it. The owner asked for the background blur (in human-input around line 10774) but not for the reason to be hidden behind it. dec_phone_sweep_2026_12_14 item 6 already lifts the ring's tips above the blur for this same kind of problem.
- **Decision:** dec_phone_sweep_2026_12_14 item 6 (tips not washed out by the blur); nothing says the message should be blurred

#### `advanced-2` Invalid bearing number is 'taken back' to 627.499, a bearing that does not exist

- **Steps:** 1280x800, load /. Right-click (640,200) > Models (737,256) > Bearings (529,212) > Deep groove (751,188). Click (800,500), then (900,500). Click the 'Bearing number' box (257,325), Ctrl+A, type 9999. Press Create, then Create again.
- **Expected:** The last valid number is restored (607/608), or the bad value stays flagged and nothing is made.
- **Actual:** The box becomes 627.499 and stays red. The message reads 'Bearing number 9999 is taken back to 627.499'. The next Create builds a 627 bearing with 627.499 still in the box.
- **Second tester:** Reproduced exactly: the box shows 627.499, stays red, and the message says 9999 is taken back to 627.499. A second Create builds a 627 with 627.499 still in the box. Taking a bad number back to the nearest working one is intended (in_690, in_1240). A fractional catalogue number is not. Cause: the 'number' field lacks the whole flag (app/src/operation/modelkinds.ts:240), so modelFix halves between floats (app/src/interaction/modeltool.ts:188-189) and stops at the edge where rounding still finds 627.
- **Decision:** in_690 / dec_hub_spoke (take-back to nearest value) covers the snapping, not the non-existent number

#### `advanced-4` 'Done' in the gear panel must be pressed twice, and Cancel after the first Done no longer cancels

- **Steps:** 1280x800, load /. Right-click (640,200) > Models (737,256) > Gears (617,310) > Spur gear (565,283). Click (700,500), then (800,500). Press Create, then Cancel. Open History (32,32), click 'Body 1' (108,121), click the gear badge (715,630), choose 'Edit gear'. Set Teeth to 30, wait, press Done once. Then press Cancel.
- **Expected:** Done applies the change and closes the panel.
- **Actual:** The first Done applies 30 teeth but the panel stays open with Cancel and Done, and only an outline preview is shown. Cancel then keeps the 30 teeth. A second Done would be needed to close it. (Cancel before any Done does revert.)
- **Second tester:** Reproduced via History > Body 1 > gear badge > Edit gear, Teeth 30. The button keeps saying 'Done' with a change pending. Clicking it runs setGear (history 1 to 2 commands) and the box stays open. Cancel then keeps 30. The real bug is the label: it should read 'Update' (in_951), and staying open after an update is intended (in_1259). Likely cause: for a gear with a body, operationResult previews the setGear (app/src/interaction/frame.ts:473-486). entryOf is given that preview scene (frame.ts:660 and 806), so gearChanged (tools.ts:585-602) compares the typed spec with the already-changed record and returns false (entry.ts:151). The click handler uses the real scene (modal.ts:772) and sees a change.
- **Decision:** Violates in_951 ('it should say update when unapplied changes exist'); staying open after applying matches in_1259

#### `advanced-6` An out-of-range gear value is silently discarded when Done is pressed

- **Steps:** After creating a gear (advanced-4, panel showing Done), set Teeth to 999999 (the box goes red, 'a gear needs 3 to 500 teeth'). Press Done.
- **Expected:** The panel stays open on the invalid field, or a message says the value was not applied.
- **Actual:** The panel closes, the old tooth count is kept, and no message about the rejected value is shown.
- **Second tester:** Reproduced after Create: Teeth 999999 turns red with 'a gear needs 3 to 500 teeth'. Done closes the box silently, the gear keeps 20 teeth, and no message appears. Cause: app/src/interaction/control/modal.ts:772 treats !gearChanged as 'nothing changed'. gearChanged returns false when the typed numbers make no gear (tools.ts:598-599, target null), so the gearFix and message path at modal.ts:324-326 is never reached.
- **Decision:** Violates in_690 (a number that makes no gear flashes red and goes to the nearest that works)

#### `advanced-7` Clicking the canvas with the Text panel open throws the typed text away

- **Steps:** 1280x800, load /. Right-click (640,200) > Sketch (640,88) > Text (548,136). Type HELLO WORLD. Click on the grid at (700,500) to put it there.
- **Expected:** The text is placed at the click, or the panel stays open.
- **Actual:** The panel closes, nothing is placed, and the text is lost without a message. The user has to press 'Place' first and then click.
- **Second tester:** Reproduced: typed HELLO WORLD and clicked the grid. The box closed, nothing was placed and no message appeared. Cause: the question is a modal dialog whose invisible full-page veil treats any press outside the card as Cancel (app/src/ui/dialog.ts:38). It looks like a side panel, so clicking the model to place the text is a natural act.
- **Decision:** dec_feature_text describes 'the question, then one click'; it does not say an outside click discards the words

#### `advanced-8` An invalid text height closes the Text panel and loses the text

- **Steps:** Open the Text panel as in advanced-7. Type Ab, click Height (260,193), Ctrl+A, type 0, press Place.
- **Expected:** The Height box is flagged and the panel stays open.
- **Actual:** The panel closes and only a bottom message remains ('Text: the height is from 0.5 to 2000 mm'). The text has to be retyped.
- **Second tester:** Reproduced: Height 0 then Place closes the box, leaving only 'Text: the height is from 0.5 to 2000 mm'. The words are gone. The height field is not flagged; only its static note states the range. Cause: app/src/main.ts:1820-1823 validates after the dialog has closed, and lastText keeps only font, height and angle, not the words.
- **Decision:** dec_feature_text says the question shows under the words what it would refuse before it is closed; for a bad height the words' note did not flag it, or not visibly

#### `advanced-9` Edit text refusal names an internal step id (s_004) that the History panel never shows

- **Steps:** Place HELLO with the Text tool (click at (500,500)), press E, type 5, Enter. Open History (32,32), click 'Sketch 1', click the T badge. Type HI, press Change.
- **Expected:** The step is named as History names it (for example 'Body 3 - Extrude 5 mm').
- **Actual:** 'Text: the step s_004 in History is made from a letter the changed text would not have...'. No s_004 appears anywhere. The edit panel also closes, so the new text is lost.
- **Second tester:** Reproduced: placed HELLO, extruded 5, then Sketch 1 > T badge > HI > Change. The bar says 'the step s_004 in History is made from a letter...'. History rows read 'Body 1 - Extrude 5 mm' and so on, with no s_004. The dialog is closed, so the new words are lost. The refusal itself is intended; the internal id is not. Cause: app/src/operation/text.ts:146 (and :218) use st.id instead of stepLabel or the body name.
- **Decision:** dec_feature_text: the change is refused with the reason (refusal intended, wording with id not)
- **Already recorded:** Same class (internal ids shown to users) noted in docs/reviews/migrant_walkthrough_2026-12-12.md:223 and :423 for other messages; this text message is not recorded

#### `advanced-13` One 'Cut' in the Fastener tool adds four history rows with identical names

- **Steps:** 1280x800, load /?demo=box. Right-click (1100,600) > Shape > Fabricate > Fastener tool. Click the top face (600,210). Press Cut (2 holes, M3 countersunk). Press Close and open History (32,32).
- **Expected:** One step for one Cut, or steps that can be told apart.
- **Actual:** History shows Sketch 2, 'Countersunk hole M3', Sketch 3, 'Countersunk hole M3', including sketches the user never drew. A single Ctrl+Z does remove all of them.
- **Second tester:** Reproduced: one Cut of 2 holes adds Sketch 2, 'Countersunk hole M3', Sketch 3, 'Countersunk hole M3', with identical names and sketches the user never drew. I did not re-check that a single Ctrl+Z removes them all. The step's own name comes from params.label (app/src/interaction/panels.ts:56-58), with no index or grouping.
- **Already recorded:** Related: docs/reviews/migrant_walkthrough_2026-12-12_mends.md:60 ('one row for a patterned cut (grouping, not built)') and change-history-rows-cannot-be-told-apart (partly mended)

#### `advanced-14` Gears and library parts appear in History only as 'Extrude N mm'

- **Steps:** Create a spur gear (advanced-4) and open History (32,32).
- **Expected:** A step such as 'Gear, 20 teeth', so it can be found and edited.
- **Actual:** 'Body 1 - Extrude 5.1 mm' with 'Figure as drawn'. Editing the gear's numbers takes selecting the body, then the small gear badge, then 'Edit gear'.
- **Second tester:** Reproduced: a spur gear shows in History only as 'Body 1 - Extrude 5.1 mm' with a 'Figure / as drawn' child. Editing goes through selecting the body, then the gear badge, then Edit gear. stepLabel names by step type unless params.label is set (app/src/interaction/panels.ts:56-58), and the gear extrude sets no label.
- **Already recorded:** Related: docs/reviews/migrant_walkthrough_2026-12-12.md:309 (history rows cannot be told apart, partly mended); gears are not mentioned

### Cosmetic (32)

#### `first-04` Pressing E, F, M or D with nothing selected says 'Click it now (Esc to leave)' above 'Select ... first'

- **Steps:** 1280x800, fresh page. Press E (also F, M or D).
- **Expected:** One clear instruction, such as 'Select a closed figure first'.
- **Actual:** Two stacked messages: 'Click it now (Esc to leave)', where nothing says what 'it' is and there is nothing to click, and 'Select a closed figure first'. The same wording appears from the ring ('Delete: Click it (Esc to leave)'). The extrude tool chip also shows a ruler icon, which reads as Measure. Pressing R, by contrast, shows no instruction at all, only an unlabelled rectangle chip.
- **Second tester:** Seen: E, F, M, D on an empty model each show 'Click it now (Esc to leave)' above 'Select ... first'; R shows only an x and a rectangle chip. The two-line wording follows an accepted entry, although 'it' reads badly from a key. The real bug is the icon: E's chip is a ruler. Cause: app/src/ui/icons.ts has no 'extrude' icon, so iconSvg (icons.ts:271) falls back to ICONS.dimension, the ruler.
- **Decision:** The wording is meant: dec_review_rest_2026_12_12 'A waiting pick says it once (firstrun-05): the bubble says what it needs, the bar "Click it now"' (and dec_sketch_minors_2026_12_12).

#### `first-09` Constraint offer bubble shifts position as the pointer moves toward it (after a ring was opened and closed)

- **Steps:** 1280x800, plate with hole as above, zoomed out 6 notches. Click the top face (480,400): a yellow '-' bubble appears near (480,490). Right-click (480,400), press Escape, wait 3 s. Move the mouse to (480,491), then to (480,549).
- **Expected:** The bubble stays where it is so it can be pointed at and clicked.
- **Actual:** Repeatable twice in a row: with the pointer at y=491 the bubble sits at y=549; with the pointer at y=549 it sits at y=511. It settles near y=489 after a few further moves, so it can be reached only by chasing it.
- **Second tester:** Partly confirmed. Three identical runs: the bubble is at y=489 after selecting the top face, 514 with the ring open, 529 after Esc, then creeps 538, 543, 546, 548, 549 by one step per pointer move and stays there. It does not return to 489. I did not see the reported flip to 511 or an inability to reach it. Likely cause: ring.rect() is in the things bubbles keep clear of (app/src/main.ts:2675), the placement keeps the pushed-to spot after the ring closes, and the easing moves only 0.4 of the way per redraw (app/src/ui/bubbles.ts:368) while redraws stop when the pointer is still.

#### `first-10` Menu says 'Save…' but opens a window titled 'Export' with an 'Export' button

- **Steps:** Fresh page with any model: '...' (1248,32), then 'Save…'.
- **Expected:** A window titled Save with a Save button, or a menu item named Export.
- **Actual:** Title 'Export', button 'Export'. The Format dropdown text is cut off ('Project (.cad.json): th'). The Support form's dropdown is cut off the same way ('Something went wron').
- **Second tester:** Seen: '...' then 'Save…' opens 'Export' with an 'Export' button. The Format list reads 'Project (.cad.json): th', and the Support form's list reads 'Something went wron' (s0.png). Cause: app/src/interaction/transfer.ts:98-125 return title and ok 'Export'; the row is renamed at app/src/interaction/appmenu.ts:14. Also drawings.ts:283-285.
- **Decision:** in_2728 asked to rename Import and Export to Open and Save; the dialog's title and button were left as 'Export'.

#### `first-11` Recent projects list says '1 steps'

- **Steps:** Make a project with a single step, reload, '...' then 'Open…' then 'Recents'.
- **Expected:** '1 step' (the delete confirmation already says '1 step').
- **Actual:** 'Project 2026-12-22 23:26 · 1 steps · 7 min ago'.
- **Second tester:** Seen under '...', Open…, Recents: 'Project 2026-12-23 00:08 · 1 steps · just now'. Cause: app/src/main.ts:1928 uses `${m.steps} steps` with no singular. The locale key '{0}{1} · {2} steps · {3}{4}' is affected too.

#### `first-12` A mistyped number '1..2' is silently taken as 1.2

- **Steps:** With the plate above, click a vertical edge, type 1..2, press Enter.
- **Expected:** The second dot is visibly rejected, or the entry is flagged.
- **Actual:** The box shows 1.2 and a 'Fillet 1.2 mm' step is made without any notice.
- **Second tester:** Seen: typing 1..2 on a selected edge shows 1.2 in the box before Enter, then makes 'Fillet 1.2 mm'. The second dot is ignored by design in code (app/src/shared/numbers.ts:47, 'one decimal point ... in each number'; appendTyped returns null). The value is visible before applying, so the harm is small. I found no decision entry on it.

#### `sketch-6` Trim tool shows a ruler (measure) icon instead of scissors

- **Steps:** Draw a rectangle and a circle (as in sketch-2), right-click blank (900,200), pencil (900,88), scissors (873,309), move over the sketch.
- **Expected:** The toolbar button and the pointer badge show the scissors that were pressed.
- **Actual:** Both show a ruler, which reads as if a measure tool was chosen. Likely cause: ui/icons.ts has 'scissors' but no 'trim' key, so iconSvg('trim') falls back to ICONS.dimension.
- **Second tester:** The ring bubble shows scissors, but the bar button and the pointer badge show a ruler once trim is armed. Cause as reported: ui/toolcursor.ts:25 and ui/toolchip.ts:332 call iconSvg(kind) with 'trim'; ui/icons.ts has 'scissors' (line 60) and no 'trim', so iconSvg (icons.ts:271) falls back to ICONS.dimension.
- **Decision:** Contradicts docs/handoff.md Handoff 174 and 183 (scissors icon at the pointer while trim is on).

#### `sketch-7` Polygon Edges box accepts 2 (and 0 or 1 likely) and still reads it while a triangle is drawn

- **Steps:** 1280x800, fresh page. Z; right-click (400,300), pencil (400,188), pentagon bubble (511,286). Click (500,350), move to (560,350), press Tab, type 2, Enter. Only 2 was tried.
- **Expected:** Fewer than 3 edges is refused with a message, or the box changes to 3.
- **Actual:** A triangle is made, the Edges box keeps reading 2 for the next polygon, and nothing is said.
- **Second tester:** Typed 2 gives a triangle and no message. The box reads 'Edges 2' while typing and again before the next centre is placed. One detail is wrong: once the next centre is set and the triangle is being drawn, the box reads 3, not 2. Only 2 was tried. Cause: interaction/tools.ts:330-332 clamps silently to 3..64, and control/modal.ts:236 (stays) carries the raw typed text '2' to the next polygon.
- **Decision:** dec_polygon_tool says at least 3, at most 64, so the clamp is intended. It does not say the box should keep showing the rejected number.

#### `sketch-8` The number chip drops onto the bottom toolbar and covers the tool buttons

- **Steps:** 1280x800, fresh page. R, click (500,500), move to (800,500), type 30, Tab, 20, Enter, and do not move the mouse. Or arm the polygon tool from the ring (Edges chip).
- **Expected:** The chip stays by the pointer or above the toolbar, or is not shown until the next point.
- **Actual:** A chip reading '0' (or 'Edges 6') is drawn at the bottom centre on top of the close and tool buttons. Once the mouse moves, the rectangle's '0' chip follows the pointer before any first point is placed, which also reads as meaningless.
- **Second tester:** With the mouse still after typed Enter, a '0' chip sits at bottom centre over the close and rectangle buttons. The 'Edges 6' chip does the same when polygon is armed from the ring, covering bar buttons. On the first mouse move the '0' chip follows the pointer. It is transient: it moves away as soon as the mouse moves. Likely the chip has no anchor without a pointer position (interaction/frame.ts about line 1003 uses tool.cursor or the last point, neither set right after arming); I did not trace the fallback placement in ui/chip.ts.

#### `solid-3` After placing a circle by typed size, the next '0' value box covers the circle tool button in the bottom bar

- **Steps:** 1200x800, /?demo=box. Move mouse to (100,400), press C, click (590,215), type 4, Enter, wait 5 s without moving the mouse.
- **Expected:** The empty value box for the next circle stays near the cursor or is hidden.
- **Actual:** A '0' box sits at about (600,760), on top of the circle tool button in the bottom toolbar. It moves back to the cursor once the mouse moves.
- **Second tester:** Repeated. With the mouse still after typing 4 and Enter, an empty '0' input sits at about (562-616, 752), covering the circle tool button in the bottom bar. It happens to anyone who types the size and has not moved the mouse yet.

#### `solid-7` Extrude accepts absurd sizes such as 999999999 mm without any warning

- **Steps:** 1200x800, /?demo=box. Click the top face (590,210), type 999999999, Enter. Open History (32,32).
- **Expected:** A sensible upper limit or a warning.
- **Actual:** Accepted. The history shows 'Extrude 999999999 mm' (1000 km) and the body runs off the screen. Undo recovers it.
- **Second tester:** 999999999 is accepted and the History row reads 'Extrude 999999999 mm' (kernel volume 8e11). Undo recovers it. It takes a deliberate or very unlikely typo.
- **Decision:** dec_solids_minors_2026_12_12.md:15: 'the huge and tiny distances are not limited'. That is the AI's choice, not owner words that I found.
- **Already recorded:** walkthrough_audit_2026-12-12.md:58 (solids-invalid-numbers-ignored-silently: huge or tiny extrudes left as they are). roadmap.md:241 notes the kernel's absolute size limit.

#### `solid-10` 'Length 40' label sits on top of the fillet/chamfer handle of the selected edge

- **Steps:** 1200x800, /?demo=box. Click the top front edge (666,235).
- **Expected:** The measure label is offset so the double-arrow handle is fully visible and grabbable.
- **Actual:** The label (about 658-757 x 223-247) covers part of the double arrow, which is the main way to fillet or chamfer by dragging.
- **Second tester:** The 'Length 40' bubble covers the middle of the double arrow after clicking the middle of the edge. The arrow tips stick out on both sides, so part of it is still grabbable. The arrow stands at the click point and the length bubble at the edge middle, so they collide whenever the click is near the middle.
- **Decision:** in_1946 puts the arrow near the click.
- **Already recorded:** Related: solids-edge-length-field-next-to-fillet-arrow (customer_walkthrough_2026-12-11.md:448, not changed per dec_solids_minors). That is about the number reading as the fillet size, not the overlap.

#### `solid-12` Pressing E with nothing to extrude shows 'Click it now (Esc to leave)' and a ruler icon

- **Steps:** 1200x800, / (empty model). Press E. Pressing F on /?demo=box also shows 'Click it now'. The ruler icon also appears as the action button while extruding a circle.
- **Expected:** One clear instruction and an extrude icon.
- **Actual:** 'Click it now (Esc to leave)' is stacked above 'Select a closed figure first'. 'It' refers to nothing, and the button shows a ruler.
- **Second tester:** E on an empty model shows 'Click it now (Esc to leave)' over 'Select a closed figure first', with a ruler icon on the action button. F on the box shows the same two-line prompt with a fillet icon. The ruler icon also showed during the circle extrude pencil edit. Source of the vague message: app/src/interaction/control/modal.ts:213 (and :959).
- **Already recorded:** firstrun-05 (customer_walkthrough_2026-12-11.md:393; audit line 162 points to dec_review_rest_2026_12_12) and precise-raw-names-and-solver-noise ('Click it' prompts, migrant_walkthrough_2026-12-12.md:482). Still visible.

#### `solid-13` History warning badge is drawn over the open History panel

- **Steps:** 1200x800, /?demo=box. Click edge (666,235), type 5, Enter. Open History (32,32), click the Extrude step (108,170), pencil (245,170). An orange '-1' appears over the panel title. Suppressing the extrude shows a red '!' the same way.
- **Expected:** The badge is hidden or moves with the panel while the panel covers the history button.
- **Actual:** The '-1' or '!' badge floats on top of the panel header next to the close X and the project name.
- **Second tester:** The '-1' and red '!' show on the open panel's header. They are marks on the History button, which becomes the panel's close X, and app/src/ui/controls.ts:23 keeps them on purpose when the icon is swapped; they are positioned at controls.ts:121 and the lines after. They do not cover any text or control in my screenshots, so the effect is very minor.
- **Already recorded:** The badges themselves are recorded (handoff.md:7869, in_2598). Their look over the open panel is not.

#### `history-7` The typed-value box and the rename box overlap the bottom-bar buttons and the error message

- **Steps:** 1280x800. From an empty page extrude a rectangle in the top view (as in history-2), open History, click the body row, click the pencil, type 0, Enter. For rename: select a body and click its name button in the bottom bar.
- **Expected:** The value box sits clear of the Cancel and Apply buttons and of the message text. The rename box does not cover the Link button.
- **Actual:** The value box covers the middle of the red message 'Nothing is made: a distance of 0 makes nothing...' and the top of the X and Apply buttons. The rename box runs under or over the Link button.
- **Second tester:** Reproduced in the top view: the value box with '0' covers the middle of the red message and the top of the X and Apply buttons. The rename box abuts and slightly runs under the Link button. The value box position comes from the arrow's screen anchor; here the extrude direction points at the eye, so it lands on the bar. I did not check other views.

#### `history-8` Two bodies can be given the same name with no warning

- **Steps:** With two bodies, open the Bodies tab, click Body 2, click the 'Body 2' button in the bottom bar, type 'Body 1', Enter.
- **Expected:** A warning or a suffix, so the two rows can be told apart.
- **Actual:** The list shows two identical 'Body 1' rows, and History shows two 'Body 1 - Extrude ...' rows.
- **Second tester:** Reproduced on the demo box plus a cylinder: renaming Body 2 to 'Body 1' is accepted with no word. History shows 'Body 1 · Extrude 20 mm' and 'Body 1 · Extrude 10 mm'. I found no uniqueness check in app/src.
- **Already recorded:** Only duplicate sketch names are noted (customer_walkthrough_2026-12-11.md history-row-order-and-names, 'duplicate sketch names are accepted'). Body names are not.

#### `view-06` Exploded view slider bar and the X/Y/Z/undo buttons are drawn on top of each other

- **Steps:** 1280x800, fresh ?demo=box. Click the top face twice quickly (600,230) to select the body, Ctrl+D, Esc, click (1150,650), press Home. Right-click (1150,650) > View > Exploded view.
- **Expected:** The slider bar sits above the view buttons without overlap.
- **Actual:** The view buttons cover the lower part of the Reset button and the slider track (bar at y about 657-691, buttons at 677-711). It only separates after the message line is dismissed.
- **Second tester:** Reproduced: the Redo/X/Y/Z/Undo row covers the lower half of Reset and the slider track while the message line is shown; elementFromPoint in the lower part of Reset hits Redo, though the upper part of Reset still works. Cause: app/src/ui/explodebar.ts:11 sits at barLiftPx 60 (shared/settings.ts:102) plus --bar-h (tool chip only), while ui/controls.ts:~176 lifts the buttons by the whole bottom bar including the message line. previewbar.ts and motionbar.ts use the same formula and probably overlap too (not checked).

#### `view-09` A section position typed far outside the model leaves its number box stranded in the bottom-left corner, over the bottom bar

- **Steps:** 1280x800, fresh ?demo=box. Right-click (600,230) > View > Cross section. Drag the X arrow from (585,325) to (500,361). Type 500, Enter.
- **Expected:** The value box stays by a visible handle, or the out-of-range value is limited or explained.
- **Actual:** 'X 509.6' sits at the screen's bottom-left corner; the model looks uncut and nothing indicates where the plane went.
- **Second tester:** Reproduced: after Enter 'X 509.6' sits at the bottom-left corner over the bottom bar and the model looks uncut. Also seen: the box showed 500 while typing but the result was 509.6, so the typed number was added to the dragged offset; that may be worth a separate look. The chip is evidently clamped to the page edge when its anchor is off screen.

#### `view-10` app/README.md is out of date for view keys and click counts (H does nothing; two and three clicks are swapped)

- **Steps:** Read 'What you can do now' in app/README.md. Fresh ?demo=box: go to a Z view and press H. Double-click a face, then triple-click a face.
- **Expected:** H does a home view; two clicks look at the plane and three select the object, as written.
- **Actual:** No key is bound to H by default (Zoom to fit is the Home key). Two clicks select the whole body; three select the face and turn to look at it (entering sketch mode).
- **Second tester:** H does nothing (Home key zooms to fit). Double click selects the body; triple click selects the face and enters sketch mode. The app behaviour for clicks is what the owner asked; only app/README.md is stale ('two look straight at the plane, three select the object', 'N and H keys'). H is unbound (app/src/interaction/preferences.ts:62).
- **Decision:** in_1387 / dec_cross_section (double click selects the body, triple click goes normal)
- **Already recorded:** docs/reviews/walkthrough_audit_2026-12-12.md:68 (H unbound and README line 14 still says it); customer_walkthrough firstrun-03

#### `files-7` Deleting the only drawing sheet leaves a red 'click a sheet to see its settings' error over the panel's close button

- **Steps:** 1) /?demo=box. '...' > Drawings. 2) Scroll the left panel to the bottom and click 'Delete sheet' with only one sheet.
- **Expected:** A neutral empty state with 'Add sheet'.
- **Actual:** A red error banner tells the user to click a sheet when none exists, and it overlaps the X close button. Ctrl+Z does bring the sheet back.
- **Second tester:** After Delete sheet on the only sheet, a red 'click a sheet to see its settings' banner covers the panel's X, although no sheet exists. app/src/interaction/drawingtools.ts:37 puts that hint in the warn slot for the no-drawing case.

#### `files-8` Drawing views show visible outline edges as dashed: hidden lines are drawn on top of or under coincident visible edges

- **Steps:** 1) /?demo=box. '...' > Drawings. 2) Click the 'Front' thumbnail (73,140), then 'Isometric' (73,350). Hidden lines is on by default.
- **Expected:** Where a hidden edge coincides with a visible one, only the solid line is drawn and exported.
- **Actual:** On screen the Front view's bottom edge (and at 5:1 the top edge) looks dashed. The SVG contains a dashed path of the same 4 lines beneath the solid path, which is duplicate geometry for anyone using the lines for cutting. The PDF render looked solid.
- **Second tester:** The Front view's bottom edge looks dashed on screen. The exported SVG has a dashed path of the same 4 rectangle lines as hidden geometry under the visible ones. Hidden pieces are emitted unfiltered (app/src/operation/sheetops.ts:83, sheetsvg.ts:123); I saw no step that removes hidden segments coinciding with visible ones. PDF and DXF were not checked.

#### `files-12` Importing a microscopic mesh is refused with a message about holes

- **Steps:** Import a closed 12-triangle cube of side 0.00001 mm ((scratch file, not kept)
- **Expected:** A message that the model is too small, suggesting a scale or unit.
- **Actual:** 'This mesh has no closed body in it; holes of 64 edges or fewer are filled for you, the ones in this mesh are bigger or not simple', although the mesh is closed.
- **Second tester:** The 0.00001 mm closed cube is refused with 'This mesh has no closed body in it; holes of 64 edges or fewer are filled for you, the ones in this mesh are bigger or not simple'. compiler/meshfile.ts:225 returns the no-body error, and interaction/importfile.ts:132 appends the holes text whenever repair is on, whatever the reason. Probably the tiny vertices are welded together (inferred, not traced). An edge case.

#### `narrow-3` German sketch mode: wrong plural "4 Freiheitsgrads", untranslated "Exit Sketch 1" and "Sketch 1 ist offen"

- **Steps:** 800x500 (seen at 800x500). Settings, Deutsch, Fertig. Reload http://localhost:5173/. Press R, click (300,200), click (450,300), press Escape twice, click the pencil button next to 'Skizze 1' in the bottom bar (423,477). Then click at (400,250).
- **Expected:** 'Freiheitsgrade', a translated exit button, and 'Skizze 1' everywhere.
- **Actual:** The status reads 'Unterbestimmt: 4 Freiheitsgrads'. The button reads 'Exit Sketch 1'. The message reads 'Sketch 1 ist offen: ...' while the chip and history say 'Skizze 1'.
- **Second tester:** Reproduced at 800x500 in German. The pencil is in the History panel's Skizze 1 row (in my run the bottom bar was empty until the row was selected). Seen: 'Sketch 1 ist offen: ...', button 'Exit Sketch 1', status 'Unterbestimmt: 4 Freiheitsgrads'. Causes: interaction/frame.ts:1649 passes an English plural 's' into the {1} slot (locales/de.ts:2074 'Freiheitsgrad{1}'); ui/toolchip.ts:284 builds `Exit ${sketchName}` as one unregistered string; interaction/control/modal.ts:1512 inserts the English sketchLabel into the translated pattern.
- **Decision:** dec_languages: a text built from parts in code is not translated (a stated limit, not an owner wish).
- **Already recorded:** Partly: docs/handoff.md:9744 says numbers and plurals are not per language; handoff 9750/9760 mention the {1} plural trick. The Exit button and sketch name are not recorded.

#### `narrow-4` Untranslated strings in German and Japanese: Keyboard settings, Decimals value, history step name

- **Steps:** Settings, Deutsch (or 日本語). Tap the 'Tastatur- und Mauseinstellungen' row and scroll through it. Separately, open ?demo=box and then the History button.
- **Expected:** All interface text is translated.
- **Actual:** In German, every unset key reads 'Set a key'; the trackpad speed chips read 'Low / Medium / High'; the group headings read 'Edit', 'Motion', 'Drawing', 'Standard views', 'Game mode'. The history row reads 'Body 1 · Extrude 20 mm' beside 'Skizze 1'. In Japanese, the Decimals dropdown reads 'Standard'. '0.1 mm (Standard)' also keeps a decimal point while other German values use a comma ('0,7 pt').
- **Second tester:** Reproduced. German Keyboard settings show 'Set a key', 'Low/Medium/High', and group headings 'Edit', 'Motion', 'Drawing', 'Standard views', 'Game mode'. The History row reads 'Body 1 · Extrude 20 mm' beside 'Skizze 1'. The Japanese Decimals dropdown reads 'Standard'. Causes: ui/settings.ts:147 ('Set a key'), :168 ('Standard'), :333 (raw group name). The German dropdown shows '0.1 mm (Standard)' with a point, while its drawing options use a comma ('14,4 pt'). tools/i18n_baseline.json does not list these, so the check appears not to see them.
- **Decision:** dec_languages: text built from parts in code is not translated.
- **Already recorded:** Only in general: docs/handoff.md:10217 and dec_languages note some texts are not yet translated; these strings are not named.

#### `narrow-6` Invalid unit entry gives a garbled message with three quote marks

- **Steps:** 390x844 touch, ?demo=box, Settings, Inches, Done. Tap the top face, drag the knob up, tap the chip, tap the 'mm /' key, tap the " key (147,716), then Enter.
- **Expected:** A readable message, e.g. that the inch mark needs a number before it.
- **Actual:** The bar shows '""" is not a length yet: a unit after the number is mm, cm, m or in, and only a length takes one'. The list also leaves out the " sign that the keypad itself offers.
- **Second tester:** Reproduced: the bar shows three quote marks followed by 'is not a length yet: a unit after the number is mm, cm, m or in, and only a length takes one', and the chip keeps a lone quote mark with a green lock. Cause: interaction/control/modal.ts:315 (notYet) wraps the text in quotes and leaves the inch mark out of the unit list. Only an unlikely input (a unit with no number) triggers it.

#### `narrow-7` After finishing a rectangle, a stray '0' number chip sits on top of the bottom bar's Cancel and tool buttons

- **Steps:** 800x500 mouse, fresh http://localhost:5173/ (seen in dark theme and German). Press R, click (300,200), move to (450,300), click, and hold the mouse still.
- **Expected:** No number box, or one next to the cursor, never covering the bar's buttons.
- **Actual:** A chip reading '0' with a lock appears at about (355-445, 448-473), covering the top half of the X (cancel) and rectangle buttons. It stays until the mouse moves; then it follows the pointer, still showing a single '0' although no first corner is placed.
- **Second tester:** Reproduced at 800x500: after the second click a '0' chip with a lock sits at the bottom middle over the Cancel and rectangle buttons, and stays while the mouse is still. When the mouse moves it follows the pointer. It does not block clicks: it has pointer-events none with a mouse, and elementFromPoint and a click at the X reach the button. So the harm is visual. Cause: a value entry with no anchor is placed at the bottom middle; main.ts:2725 filters that out only for touch (the in_2957 fix), not for a mouse.
- **Decision:** in_2957 fixed the same box over the bar for touch only.

#### `narrow-9` Phone: the '-1' history badge is drawn on top of the open History panel

- **Steps:** Do narrow-8 up to the cancel, then tap the History button (34,34) at 390x844.
- **Expected:** The badge is hidden or sits with the close button without covering content.
- **Actual:** The orange '-1' circle overlaps the panel between the close X and the 'History' tab.
- **Second tester:** Reproduced at 390x844: the orange '-1' circle sits on top of the open History panel, between the close X and the History tab. The badge is added in ui/controls.ts:121 (behind()) to each list button, including the one that becomes the panel's close button. It only appears while the history is behind its end, for example through narrow-8.

#### `guide-09` The demonstration circle on the canvas looks like a real circle

- **Steps:** 1280x800, tutorial at step 'Draw a circle' (after picking Circle). Do not click; watch the canvas.
- **Expected:** The demonstration is visibly a hint (accent colour, faded), distinct from the user's geometry.
- **Actual:** A solid black circle with a centre point, grey fill and a 'Ø 15.5' dimension chip appears, indistinguishable from drawn geometry, then vanishes and reappears.
- **Second tester:** The looping demonstration draws a charcoal circle, centre dot, grey fill and a diameter bubble like real geometry. A mouse-and-pointer glyph moves with it and it loops, which limits the confusion. It is a deliberate build choice (ui/guideworld.ts:237 'drawn as the app's own circle tool draws it'). in_2618 asks for real-looking snap lines, not explicitly for this, so I have not marked it intended.

#### `guide-12` 'Draw a circle first' card has a large empty picture box

- **Steps:** Tutorial after the circle is drawn and the sketch exited: click the circle, press Delete.
- **Expected:** A picture, or no picture area.
- **Actual:** A blank grey rectangle about 240x130 sits under the text.
- **Second tester:** Reproduced by selecting the circle and pressing Delete: 'Draw a circle first' has a large blank picture box. Cause: notice.ts:8 builds notices with a 'keys' scene, and drawFirst passes an empty key list (notice.ts:34).
- **Already recorded:** docs/roadmap.md:9 (7) records an empty picture box, but for the 'Bring the part into view' notice.

#### `guide-13` On a phone the tutorial progress slider is only about 60 px wide

- **Steps:** 390x844 touch. ... > Open tutorial > None or another > Touch screen.
- **Expected:** A slider long enough to drag to a chosen lesson, for example on its own row.
- **Actual:** About 15 lessons are squeezed into a track of roughly 60 px between Pause and the input-type button. I looked at it but did not try dragging it on touch.
- **Second tester:** At 390x844 touch the progress track is about 68 px wide between Pause and the input-type button (ui/guide.ts:242 flex:1, min-width:60px). I did not test dragging it.

#### `advanced-10` The depth chip '0' sits on top of the bottom toolbar after drawing a circle on a face

- **Steps:** 1280x800, load /?demo=box. Press c. Click the top face at (620,215), then (650,215).
- **Expected:** The value chip appears next to the circle, or not at all.
- **Actual:** A '0' chip with a lock is drawn over the circle tool button and the other buttons at about (640,760), and it stays there until Escape.
- **Second tester:** Reproduced: right after the second click, with the pointer unmoved, the '0' chip for the next circle sits over the bottom bar at about (640,760). The tester's 'stays until Escape' is overstated: as soon as the mouse moves, the chip jumps to the pointer. Cause: a chip with no anchor defaults to bottom middle, [innerWidth/2, innerHeight-40] (app/src/ui/chip.ts:132).

#### `advanced-11` Panel error banner is printed under the close X

- **Steps:** Open the gear panel (advanced-4) and type 0 in Teeth. The bearing panel with 9999 does the same.
- **Expected:** The banner sits below the header, clear of the close button.
- **Actual:** The banner takes the top row. The X is drawn over its first letters and the title and fields jump down.
- **Second tester:** Seen on both the bearing box (9999) and the gear box (999999): the red banner takes the top row, the close X is drawn over its first letter, and the title and fields shift down. Cause: the warn and suggest note boxes are appended before panelTitle (app/src/ui/gearbox.ts:43-47).

#### `advanced-12` Canvas badges and icons draw over panels and popup menus

- **Steps:** (a) Type in the gear panel: the gear cursor badge sits over the Teeth field or the Done button. (b) With the gear selected from History, click the gear badge: the rotate orb is drawn over the 'Edit gear / Helix / Mesh gear' menu. (c) While an edited gear recomputes, the History row's eye, pencil and trash icons show through the Gear panel.
- **Expected:** Panels and menus sit above all canvas overlays.
- **Actual:** The overlays are painted on top of them.
- **Second tester:** (a) The gear badge sits over the Teeth field and, after Done, by the Done button. (c) The History row's eye, pencil and trash icons show through the Gear box while it is edited. (b) The orb over the Edit gear menu did not overlap at my gear position; I saw it only in the tester's gear-edit.png, which is clear. Layers: menu is '10', window, chip and bubble menu are '9', bubble is '8' (app/src/shared/style.ts:374-384); the badges and panels are not separated enough. I did not trace which element carries which layer.

## Not counted

As asked for, by the second tester's reading; listed because a person still stumbled on them.

- `first-01` (intended) Ring menu blurs the tutorial card at the very steps that tell you which ring icon to click. in_2681: the 'animation box' must not sit over the ring, 'The circle menu should always be the highest order ... also can we make it so it always fades everything behind it while it is open'. The blur is in_10834-era work, and dec_phone_sweep_2026_12_14 item 6 exempts only the held-finger tooltips.
- `first-03` (intended) Ring menus are unlabelled icons only, up to about 16 at once, and offered the same when nothing is selected. in_2106 ('okay lets remove fading'); dec_menu_picking: 'No bubble is drawn faded'; dec_sketch_keys_and_fields and dec_boolean_icons: 'The ring stays icon-only with the name in the tooltip and nothing dimmed (in_2106)'.
- `first-05` (intended) Inside a sketch, right-click no longer offers the drawing tools; they are behind the pencil again. dec_normal_cad_sketches:66 ('Right click > Sketch while a sketch is open ... stays in the open sketch', in_2691 4a); in_1385: the ring's pencil is what goes into the sketching submenu.
- `first-06` (intended) Selecting an edge shows a 'Length 10' box next to the Fillet tool, which reads as the fillet size. in_2682 (approved: 'the edge length labelled and moved from the fillet arrow'); dec_touch_hints_labels_2026_12_12: the measured length is shown as 'Length 20'.
- `first-07` (intended) A hole cut into a face is listed in History as 'Extrude 10 mm'. in_2198 (history rows only name the operation); dec_detailed_display: only the detailed display names a cut ('Cut 5 mm'), approved in in_2694.
- `solid-5` (intended) Pushing a face by exactly the body's thickness deletes the whole body, while a larger push is refused. in_2661 and in_3059: a push right through erases the whole body, typed or dragged. A step's own number still refuses in words (dec_face_edit_by_step.md:36, dec_step_reopen).
- `solid-9` (intended) Esc after a finished handle drag reverts the change the model already shows. in_244: 'enter or right click should apply, and escape should cancel'; dec_interaction_spec.md:62: Esc takes back every step the operation made since it began.
- `solid-11` (test-artifact) Right-click radial menu is icons only, with no labels or hover tooltips. in_058: 'icons for everything, and go light on text... We can have tooltips that help on hover'.
- `view-05` (intended) Cross section stays on after clicking elsewhere, with no off switch; Esc does nothing to it and it is not listed in History. in_2816 ('we only need a cut to sketch icon on the cross section plane in the full width bottom bar area. We dont need anything'), dec_sketch_body_isolation_2026_12_14; it supersedes the on/off button of in_2670
- `narrow-10` (test-artifact) Settings has a 'Cache' card with no controls and unclear text. dec_description_cache (cache on in a built app or with ?cache=1); the Cache section is from in_2779.
- `guide-06` (not-reproduced) After the game-mode steps the next target is off to the side, hidden behind the lesson card, and the next sketch is framed off-centre. in_3119 asked for the view to come back after the game mode lesson, and it does.
- `guide-11` (intended) Hidden-model banner reads as a broken sentence. in_3149: 'Your model is hidden while in tutorial. Close tutorial to ["Return to model" button]'
- `advanced-3` (intended) An impossible wheel bore is silently replaced by a number the user never typed. dec_hub_spoke 'Typed numbers (in_1240)': taken back to the nearest value that works, field marked red, reason said; in_1243 extends it to all model boxes
- `advanced-5` (intended) Cancel right after Create does not remove the new gear. in_1259 and dec_hub_spoke 'Unified workflow, all tool boxes': Done and Cancel (Esc) close the box
