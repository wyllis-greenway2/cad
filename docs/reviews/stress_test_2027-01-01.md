# Stress test of the app, 2027-01-01 (`in_4150`, `in_4151`)

Asked for by the owner: use the app as a person would, try to break it, and say whether it is ready to launch. Obvious faults were repaired on the spot (`in_4151`); every repair is listed here so nothing changed unseen.

## How it was done

- Ten areas, one tester each, driving the real app in a browser by mouse and keys only: whole projects from sketch to exported file, the first ten minutes, sketching, history, solid operations, view and selection, files, device and language, scan, and making (gears, fasteners, drawings, laser, moulds).
- A second tester tried each finding again, looked for the cause in the code, and sorted it: small and certain repair, choice for the owner, larger work, or not a fault.
- Repairs were made in a separate copy of the app, tried in the page, and read by a reviewer who had not written them.
- At the end the testers' scripts (268 of them) were run against the app as it was and the repaired app side by side, to catch anything a repair broke. That found three faults made by the repairs, all in typed number boxes; they were corrected and tried again (below).

**Limits.** A headless browser with software drawing, on one machine: no real phone, no real graphics card, no screen reader. Video to 3D could not be tried (the server here has no OpenCV). **No unit tests were run** (the working agreement: only in a testing session the owner asks for); checks were `typecheck`, `check_docs`, `check_i18n`, `check_words` and the page itself. Tests were written or brought up to date for the repairs and have never been run.

## Is it ready to launch?

**Not yet for the public; close for a small group of invited testers.**

What is solid is the hard part. Every volume and size checked by hand matched the kernel. STEP, STL and 3MF came out watertight and in the right units. Projects saved and reopened exactly. There was no crash, no page error and no console error in any run. Undo, roll back and references held up under abuse. About 100 hostile files were refused cleanly. The core loop works by touch. 22 languages are in place.

What stops a public launch is a short list of things that lose work or give a wrong part without saying so:

1. **Two tabs on one project overwrite each other silently** (`files-01`). The only data loss found.
2. **After a reload the page opens empty and says nothing** (`first-06`, `files-03`, `projects-14`). The work is safe under Open > Recents, but a new person will believe it is gone.
3. **A changed dimension skews the profile** (`projects-01`, `projects-02`, `projects-15`, `sketch-08`). Automatic constraints are off by default (`dec_auto_constraint_toggles`), so a rectangle drawn from lines does not stay square when one length changes. This is as decided, and it is the thing most likely to make a first user think the app is broken.
4. **A new extrusion is not linked to its sketch by default** (`history-14`, `projects-18`), so editing the sketch does not change the body. Same kind of surprise.
5. **Wrong part, silently:** a revolve whose profile radius is edited gives the wrong diameter (`projects-04`); an oversize fillet edit deletes the main body (`history-01`); STL is written in inch numbers when the app is set to inches (`projects-12`); fastener clearance holes are the nominal size in STEP, laser and drawing output and only fitted in STL/3MF/OBJ (`solid-06`, `make-08`).
6. **Typed numbers mean different things in different boxes:** total size on a face, where 0 deletes the body (`solid-02`); absolute for rotate and relative for move (`view-01`); a refused key leaves another number that Enter applies (`solid-03`); Tab in a feature repeat changes the option and adds digits (`history-02`).
7. **Privacy and support before strangers use it:** usage statistics on by default with a notice easy to miss; the Support form has no address and its attachments are ticked by default.
8. **No keyboard or screen reader access** (`device-06`).

Items 3, 4, 6 and 7 are choices, not repairs: they are yours.

## What was repaired (48 findings, fully or in part)

Each was seen again by a second tester before it was touched, tried in the page after, and read by a reviewer. The full record of each (what was wrong, the lines changed, how it was checked, what the reviewer corrected) is in `stress_test_2027-01-01/repairs/`.

**Sketching**
- A typed line length followed by a click is kept and locked (`projects-10`). A typed 0 for a line is refused (`sketch-02`). No padlock on a line's Angle box (`sketch-06`). A circle's rim is picked where it lies on another edge (`sketch-10`). A figure made of crossing pieces extrudes as plain figures do (`sketch-19`). "Delete the blocking constraints" no longer deletes an arc's own inner constraint (`sketch-01`, `sketch-07`).

**History and solids**
- A true message when the whole sketch of a linked body is deleted (`first-07`). "Pick again" is no longer blocked by another broken step (`history-11`). A false message taken away (`history-06`, in part).
- Pushing a face past the floor of a blind hole or pocket no longer leaves a peg (`history-09`, in part: a pocket with a post in it behaves as before).
- A fillet far too large is refused with words (`solid-05`, in part). A primitive is drawn while it is placed (`solid-07`). Text that is not a number is refused in the solids panel (`first-16`, `solid-08`).

**View and selection**
- Signs such as `;` are refused with words in a number box (`view-03`). A round repeat over 0° is refused (`view-09`). Refused text does not stay in a box (`view-10`). Select all leaves hidden bodies out (`view-12`). Hide body and Isolate act on the body under the right click (`view-13`). The ring's Light and quality opens (`view-14`). A stale tooltip gone (`view-16`). A false "what was copied is gone" gone (`view-08`, in part). Home on an empty model returns to the origin (`first-02`, `first-03`, in part).

**Files**
- A project file with a bad cursor or a bad command says "This project file is damaged" (`files-02`, `files-07`). An inch STEP file is labelled inches (`files-06`). Long names fit in Recents (`files-10`). An error with no reason shows its name (`files-04`, in part). A reduced mesh keeps the original on export when it was not turned (`files-15`, in part).

**Device and language**
- In inches, `1 1/2` is one and a half, and feet can be typed by keys (`device-01`). A key taken from another action is said in the row (`device-03`). The page's language is set for assistive tools, and toggles say pressed (`device-07`). One Chinese (Taiwan) label (`device-10`). Words only: `device-04`, `device-11`, `device-22`.

**Making and scan**
- The PDF drawing warns when letters cannot be drawn (`make-03`). Sheet option boxes (`make-06`). The laser message (`make-10`). The gear box takes fractional inches (`make-18`).
- A new picture does not keep the last one's measure (`scan-04`). Delete wording for a previewed picture (`scan-18`). A scan length that cannot be read is refused (`scan-23`). Words only: `scan-10`.

**First ten minutes**
- A press on the tutorial's progress mark keeps what was learned (`first-01`). The language card's layout (`first-13`).

### Three faults the repairs made, found by the replay and corrected

1. A wrong key typed over a selected number brought the old number back, and the next digits were added to it (30, then `q15` typed over it, made 3015). Now only the wrong key is taken out (`ui/chip.ts`).
2. After one refused key, a lone minus or an unfinished sum was put back to the old number in boxes such as Mirror copy's (-5 became 205). Corrected in `main.ts`.
3. Space held to pan in the middle of a typed number wrote a space into it (3, pan, 5 was refused). The space is now written when the key is let go, and only when it was not held for a pan (`recognizer.ts`).

All three were tried again on both builds and now give the same result as before the repairs.

### One change in behaviour to know about

A space tapped between two digits in millimetres (`5 0`) is now refused with words, where it was silently read as 50. This follows from reading `1 1/2` correctly. If you want `5 0` to be 50 again, it is one line in `shared/units.ts`.

## For the owner to decide (107 findings)

These are product choices or touch an accepted decision, so nothing was changed. The ones that matter most, beyond the launch list above:

- **Sketch:** the line tool does not chain (`sketch-05`); polygons have equal sides only (`sketch-04`, `dec_polygon_tool`); no angle dimension between lines that do not touch (`sketch-09`).
- **Numbers:** a comma is always the decimal sign (`device-02`); no upper limit on a length (`view-04`); zoom stops at 5000 mm (`view-11`); in inches a drag steps by 0.1 mm (`device-12`).
- **Bodies:** a typed move on a mated body becomes a sideways shift, against `dec_body_mates` (`view-06`); the "flush" mate flips the body (`view-07`).
- **Making:** Esc undoes a moulding (`make-11`); a moulding turns the body to a mesh without saying (`make-12`); the laser path is at negative coordinates (`make-09`).
- **Files:** "All projects (zip)" cannot be opened by the app (`files-09`).
- **Phone:** the letter keyboard has a to z only (`device-14`); the Add part window cannot be reached.

## Open: real faults that need more than a small repair (37 findings)

Pinned in `docs/roadmap.md`. The largest: the revolve axis kept as numbers (`projects-04`); a feature round repeat refuses a cut groove (`projects-06`); Views to 3D gives the wrong height, 187.1 for 200 (`scan-20`); Video to 3D shows a raw program error (`scan-22`); Line art trace loses lines (`scan-01`).

## Every finding

200 findings: 34 repaired, 14 repaired in part, 107 for the owner, 37 open, 5 not a fault, 3 did not happen again. The testers' own notes are in `stress_test_2027-01-01/findings/`, the second testers' in `second_tester/`.

### Whole projects, start to exported file (`projects`)

| Id | Kind | What | Second tester | Now |
|---|---|---|---|---|
| `projects-01` | wrong-result | Typed line lengths keep no horizontal/vertical; a later dimension change skews the profile | seen again | For the owner: dec_auto_constraint_toggles (accepted, in_2693/in_2694: 'All are off by default') and dec_hints_place_only (accepted). Behaviour is as decided. |
| `projects-02` | wrong-result | Horizontal/Vertical not offered for the last two sides, which tilt at the next edit | seen again | For the owner: suggest.ts cites in_1925/in_1926: implied constraints are not offered ('nothing to offer: it holds'). The real gap (six typed lengths over-dimension a rectiline |
| `projects-03` | confusing | An open sketch shows none of its dimensions | not tried again | For the owner: a product choice |
| `projects-04` | wrong-result | Revolve: profile radius 12.5 -> 15 gives a body of diameter 27.5, silently | seen again | Open: needs more than a small repair |
| `projects-05` | wrong-result | After the radius edit the 12 linked rim grooves stay behind as buried slots | seen again | For the owner: dec_body_edge_pieces (accepted), in_1365: 'option A ... first; C later only if following the diameter is wanted'. As decided, follow-up named and not built. |
| `projects-06` | broken | Feature Round repeat refuses a groove that an extrusion did cut | seen again | Open: needs more than a small repair |
| `projects-07` | confusing | Sketch Round repeat: Enter after choosing the centre applies the default 4 copies | not tried again | For the owner: a product choice |
| `projects-08` | confusing | Regions cut off by a body edge are hard to pick at fit zoom | not tried again | Open: needs more than a small repair |
| `projects-09` | confusing | Z (top view) then drawing on a body face puts the figure on the ground plane | seen again | For the owner: in_194 ('things between the camera and the plane you are sketching on shouldn't interfere with the sketch'), cited on that line. |
| `projects-10` | wrong-result | Line tool: a length typed and then confirmed with a click is thrown away | seen again | **Repaired** |
| `projects-11` | confusing | The Line tool draws single segments, not a chain | not tried again | For the owner: a product choice |
| `projects-12` | wrong-result | With the app in inches, STL is written in inch numbers by default | seen again | For the owner: dec_settings_page (accepted), 'Gaps closed (in_677): ... the Export dialog's units start from the number system'. As decided; it sits against the older dec_expo |
| `projects-13` | broken | Parameter names cannot be typed while drawing: the letters fire hot keys and drop the figure | seen again | For the owner: dec_named_parameters (accepted) lists 'parameters for the bubbles while drawing (a figure's sizes as it is drawn)' under Not done, each needing its own approval |
| `projects-14` | confusing | Reload leaves an empty page with no word about the project | seen again | For the owner: No restore question is as approved (in_2730; dec_frozen_page_recovery). But dec_backup (provisional) says 'the copy is let go and one line says where projects a |
| `projects-15` | confusing | A figure snapped to a body corner or the origin is not tied to it | not tried again | For the owner: a product choice |
| `projects-16` | idea | No horizontal/vertical distance between two points; world axes cannot be picked in a sketch | not tried again | For the owner: a product choice |
| `projects-17` | cosmetic | History rows of through holes still read 'Extrude 5 mm' after the plate is 8 thick | not tried again | For the owner: a product choice |
| `projects-18` | confusing | New extrusions start not linked and the Link button is gone after 6 s | not tried again | For the owner: a product choice |
| `projects-19` | confusing | A dimension's badge sits on the geometry for the next pick and a click on it unlocks the dimension | not tried again | For the owner: a product choice |
| `projects-20` | cosmetic | Orbit by drag goes under the ground; N on a face seen from below looks from above | not tried again | For the owner: a product choice |
| `projects-21d` | confusing | A cancelled Round repeat (Esc) leaves commands in the history | seen again | Open: needs more than a small repair |
| `projects-21` | cosmetic | Small things (file name 'model', one STL for two bodies, unit mix in Settings, typed number extrudes a selected figure, fillet 'still being worked out' once, snap at fit zoom, white hollow floor, build id in the opened message, Ctrl+O) | not tried again | For the owner: a product choice |

### First use and the tutorial (`first`)

| Id | Kind | What | Second tester | Now |
|---|---|---|---|---|
| `first-01` | broken | A press on the tutorial's progress mark (no movement) rewrites what is learned and swaps the practice model | seen again | **Repaired** |
| `first-02` | broken | Empty model: Home (zoom to fit) does nothing, no button brings the origin back; game-mode 'void' part not reproduced | seen again | **Repaired in part**: Home on an empty model; the game-mode case did not reproduce |
| `first-03` | broken | 'Bring the part into view' / 'Bring the origin into view' shown when the part is in full view | seen again | **Repaired in part**: the false sentence; a better one is new text |
| `first-04` | confusing | The tutorial's ghost pointer sits on top of the thing it points at | not tried again | Open: needs more than a small repair |
| `first-05` | confusing | The empty page says nothing about how to begin; tools are behind an unlabelled ring | not tried again | For the owner: The ring without words is decided (in_2106); a one-line hint on the empty page is a product choice. |
| `first-06` | confusing | After a reload the page opens empty and says nothing about the work that is kept | seen again | For the owner: As decided: dec_save_on_every_edit (accepted, in_2574/in_2575) item 3 and in_2730. Nothing is lost (Open > Recents has it). Reopening the last project, or one l |
| `first-07` | confusing | Sketch of a linked body deleted: the message tells you to open a sketch that no longer exists, or Unlink a body that is gone | seen again | **Repaired** |
| `first-08` | confusing | The tutorial links the body to its sketch; the app outside the tutorial does not | not tried again | For the owner: 'default not linked' and both bar sentences are the owner's own (dec_sketch_body_link, in_2862). Why the practice part is linked is worth one question to the ow |
| `first-09` | confusing | Lesson highlights the row's eye, which is invisible until the row is hovered | not tried again | Open: needs more than a small repair |
| `first-10` | confusing | 'Apply it: right-click an empty spot': the ghost pointer rests on the body | not tried again | Open: needs more than a small repair |
| `first-11` | cosmetic | Words in the lessons that do not match the screen | not tried again | Open: left for the owner |
| `first-12` | confusing | Game mode is the fourth lesson and is never explained | not tried again | For the owner: Course order is the owner's (dec_learn_guide, dec_game_mode_hold_space). |
| `first-13` | cosmetic | The 'Choose your language' card opens with the Tutorial chip over its title | not tried again | **Repaired** |
| `first-14` | confusing | The usage-statistics notice is marked as seen when drawn, goes at the first click, and statistics are on by default | seen again | For the owner: dec_feedback_and_friction (accepted): 'On by default, with a switch in Settings; a first-run notice says it is on'; its wording is listed as open there and the  |
| `first-15` | confusing | Support: attachments pre-ticked, third row cut off, Send only makes a download | not tried again | For the owner: dec_feedback_and_friction point 5: 'each a visible choice, on by default'; no address to send to is known unfinished work. The cut-off third row is a small layo |
| `first-16` | wrong-result | Ready-made solids: text that does not read becomes 20 mm silently; 0.01 mm is refused as 'must be above 0' | seen again | **Repaired in part**: text that is not a number is refused |
| `first-17` | confusing | The history lesson is 20 steps; closing the window mid-lesson shows step 1 | not tried again | For the owner: Course design (dec_learn_guide). |
| `first-18` | cosmetic | Undo and Redo are learned by the first Ctrl+Z / Ctrl+Y anywhere; card does not return to where it was after a redo | not tried again | For the owner: As written: interaction/guide/progress.ts:53 'every sequence it ends is learned (one that is not on show yet too: the person knows it, so it never comes)' (dec_ |
| `first-19` | cosmetic | Small things seen on the way (empty colour button, chip icons, 'Y 0' after a move, bar re-centring, empty Cache card, etc.) | not tried again | Open: needs more than a small repair |

### Sketching (`sketch`)

| Id | Kind | What | Second tester | Now |
|---|---|---|---|---|
| `sketch-01` | wrong-result | "Delete constraints to proceed" after a refused drag deletes the arc's internal arcEnds relation and leaves a broken arc | seen again | **Repaired** |
| `sketch-02` | broken | A line with typed length 0 is made: a zero-length line with no message | seen again | **Repaired** |
| `sketch-03` | confusing | Typed sizes: negative made positive silently; "e" dropped from 1e9; letters fire tool keys | seen again | For the owner: dec_sketch_typed_sizes_hold rule 1 and the owner's answer 6 in in_3175 ("a negative typed sketch size (recommended: lock its positive size)" -> "6 yes I will ta |
| `sketch-04` | wrong-result | Polygon tool: hexagon held only by equal sides; dragging a corner makes it irregular | seen again | For the owner: dec_polygon_tool (accepted, origin human, in_1280): "every side made equal in length (equal-length relations) ... the angles are left free (... would need a cir |
| `sketch-05` | confusing | Line tool does not chain | not tried again | For the owner: dec_sketch_typed_sizes_hold, "Not done": sketch-line-no-chain is a question the owner has not yet chosen (in_2586; in_150 chose click-on-vertex continues). |
| `sketch-06` | confusing | A typed angle on a line shows a closed padlock but no angle is kept | seen again | **Repaired** |
| `sketch-07` | cosmetic | Refusal text uses the code word "arcEnds" | seen again | **Repaired** |
| `sketch-08` | wrong-result | A line that snapped vertical is not held vertical: a later constraint tilts it | seen again | For the owner: dec_hints_place_only (accepted) and dec_auto_constraint_toggles (accepted, in_2693/in_2694/in_2706): a snap only places; Settings has a Vertical auto-constraint |
| `sketch-09` | broken | No angle dimension between lines that do not share a corner, and a misleading sentence when a number is typed | seen again | Open: needs more than a small repair |
| `sketch-10` | confusing | In an open sketch, a click on a sketch circle lying on a body edge picks the body's edge first | seen again | **Repaired** |
| `sketch-11` | confusing | Each new shape after leaving starts another sketch on the same plane; regions form across sketches | not tried again | For the owner: dec_normal_cad_sketches rule 1 ("Drawing on that plane again begins a new sketch") and dec_no_sketch_isolation (accepted). |
| `sketch-12` | confusing | One Escape too many leaves the sketch | not tried again | For the owner: dec_normal_cad_sketches, in_2691 answer 5 a: "Esc with nothing else open still leaves the sketch, and says so ... An Esc that never leaves was the other option  |
| `sketch-13` | confusing | Constraint tools drop after one use; a missed click drops the tool silently; Dimension ends on its first click | not tried again | For the owner: The Dimension part is decided and not built: dec_dimensions_measure_then_lock 6 a ("takes clicks one after another ... Not built yet", precise-dimension-tool-on |
| `sketch-14` | confusing | Offset copy is a free copy: no offset distance kept | not tried again | For the owner: dec_sketch_typed_sizes_hold rule 1: "An offset's copy is free and its number has no padlock (in_3176)". |
| `sketch-15` | confusing | After a reload mid-sketch the page comes back empty with no word | not tried again | For the owner: in_3175 answer 10 (blank screen after reload): "do nothing, we like blank". |
| `sketch-16` | cosmetic | Absurd sizes are taken without a word; polygon Edges 1000 becomes 10 | not tried again | For the owner: a product choice |
| `sketch-17` | idea | Two constraints can fold two lines onto each other with no word | not tried again | For the owner: a product choice |
| `sketch-18` | idea | What the sketch tells about its state (which parts are free, all dimensions at a glance) | not tried again | For the owner: Dimensions shown only for the selected part is the owner's choice (in_2691). |
| `sketch-19` | confusing | A new extrusion starts independent for a plain figure but Linked for a figure made of pieces | seen again | **Repaired** |
| `sketch-20` | cosmetic | A measured angle is offered between a line and the arc it is tangent to | not tried again | Open: left for the owner |

### History and editing earlier steps (`history`)

| Id | Kind | What | Second tester | Now |
|---|---|---|---|---|
| `history-01` | wrong-result | A fillet edited to a size bigger than the part deletes the main body and the row is not marked | seen again | For the owner: dec_edits_saturate (accepted) section B: 'There is no size at which it fails', and 'An oversize fillet is kept as made (in_2691, in_2692)': owner, '13 what is w |
| `history-02` | wrong-result | In a repeat of a feature, '3 Tab 12 Enter' repeats the whole body 312 mm away | seen again | For the owner: dec_ui_unification (accepted, in_664): 'make Tab and Shift+Tab step through the options of the open operation (each step chooses it)'. The comment at controller |
| `history-03` | confusing | The pencil never shows the step's present number or its formula | not tried again | For the owner: a product choice |
| `history-04` | confusing | A formula typed at the pencil takes two undos, the first changes nothing | seen again | Open: needs more than a small repair |
| `history-05` | confusing | Adding a parameter with an existing name overwrites it silently; h and H are two parameters; no rename | not tried again | For the owner: Whether the add row refuses an existing name, and whether a parameter can be renamed, are product choices; nothing in dec_named_parameters covers them. |
| `history-06` | confusing | A parameter set to 0 is accepted and the model collapses, with a message about something else | seen again | **Repaired in part**: the false message; accepting 0 is as decided |
| `history-07` | confusing | Number boxes: decimal comma works at the pencil but not in Params; a space or a second dot is dropped and the rest applied | seen again | For the owner: dec_typed_numbers_are_read (accepted, in_2578) point 1: 'A key that would make no sense there (a second point, two signs in a row, + first) is not taken.' Owner |
| `history-08` | confusing | A minus typed into a fillet's pencil turns it into a chamfer, silently | seen again | For the owner: dec_chamfer_two_distances (accepted): 'a minus typed is a chamfer'. A word in the bar when the kind changes would be cheap. |
| `history-09` | wrong-result | Pushing a face down past the floor of a blind hole turns the hole into a peg | seen again | **Repaired in part**: plain holes and pockets; a pocket with a post in it still leaves a peg |
| `history-10` | confusing | A number typed on a selected face is the new total size, not the distance, and nothing on screen says so | not tried again | For the owner: As written in app/src/interaction/operations.ts:98 and :660 ('typing 20 makes a 20 mm block however far the face is now'), part of the one push / pull (dec_one_ |
| `history-11` | broken | 'Pick again' for a sketch's face is refused because another, unrelated step is already broken | seen again | **Repaired** |
| `history-12` | cosmetic | After a cut made while rolled back, the model shows as the bare first block for 1 to 2 seconds | not tried again | Open: needs more than a small repair |
| `history-13` | confusing | One step that cannot be made takes every later step with it, even unrelated ones | not tried again | For the owner: dec_broken_and_rolled_back_say_so (accepted), 'Not done: ... stopping the cascade onto later steps that do not depend on the failed one (the steps are a chain b |
| `history-14` | confusing | New extrusions are not tied to their sketch: editing the sketch does nothing and nothing says so | not tried again | For the owner: dec_sketch_body_link (accepted). A one-line hint on leaving an edited sketch whose extrusion is not linked is a fair idea. |
| `history-15` | confusing | The demo box's rectangle has no horizontal / vertical constraints: setting one side's length makes a trapezoid | seen again | Not a fault |
| `history-16` | cosmetic | Deleting a step sends its sketch to the bottom of the History list | not tried again | For the owner: dec_feature_history_rows (accepted): 'a sketch's own row ... stands before the first step made from it'. A sketch no step uses has no such place; where it shoul |
| `history-17` | cosmetic | Small wording and layout points in History | not tried again | For the owner: a product choice |

### Solid operations (`solid`)

| Id | Kind | What | Second tester | Now |
|---|---|---|---|---|
| `solid-01` | wrong-result | A figure larger than the face, extruded with a minus, adds a slab instead of cutting | seen again | For the owner: dec_body_edge_pieces (accepted), in_3239: 'A closed outline of the body's edges that nothing drawn touches ... when it lies inside a drawn figure ...: the ring  |
| `solid-02` | wrong-result | Typed size on a pulled face: positive sets the total size, negative is a distance; 0 deletes the body | seen again | For the owner: in_2692 (questions 9 and 10 of the walkthrough, cited in the code) for the minus; dec_face_edit_by_step 'A push right through a body (owner's answer, in_3059)'  |
| `solid-03` | wrong-result | A refused key leaves a different number in the box and Enter applies it (1e1 -> 11) | seen again | For the owner: in_3176, default (13): 'a mistyped number shows a message and applies what is visible', taken by the owner ('I will take your recommendations on all else'); nam |
| `solid-04` | confusing | Fillet and chamfer larger than the part are made as cuts that shrink it; wording hides it | seen again | For the owner: dec_edits_saturate B (accepted); 'the oversize fillet is kept as made, the words are mended' (in_2692 question 13, runop.ts:186); the note was reworded under in |
| `solid-05` | wrong-result | Fillet 1000000000 is accepted and shaves 0.005 mm off the part | seen again | **Repaired in part**: the fillet; sizes of extrudes and solids have no limit still |
| `solid-06` | wrong-result | Fastener holes are cut at the screw's nominal size (3.000 mm), not the fit shown (3.4 mm) | the test's own doing | Not a fault |
| `solid-07` | confusing | Models > Solids: view swings to the top and nothing is drawn while a primitive is placed and sized | seen again | **Repaired** |
| `solid-08` | confusing | Primitive sizes: quiet corrections and a wrong message | seen again | **Repaired in part**: text that is not a number is refused |
| `solid-09` | confusing | Revolve turns about a side of the figure itself by default, not the longer line drawn beside it | not tried again | For the owner: dec_spiral_extrude, in_438 (accepted): 'It begins on the longest straight line of the first figure (a line selected with the figure is the one)'. The hint (app/ |
| `solid-10` | wrong-result | Revolve with a spiral advance smaller than the figure's height gives a faceless body with 0.8 % too much volume | the test's own doing | Not a fault |
| `solid-11` | confusing | A circle that overhangs its face is not selected after Esc; typed numbers then do nothing, silently | seen again | For the owner: No entry says which piece should be selected. Which one (the piece on the face, all three) is a product choice; a hint 'click a region to extrude it' would be t |
| `solid-12` | confusing | Part cutter in the Shape ring does nothing visible when chosen with nothing selected | not seen again | Did not happen again |
| `solid-13` | confusing | Boolean: wording and small dead ends | not tried again | For the owner: a product choice |
| `solid-14` | idea | A click that misses, or a click on another edge, applies the open operation | not tried again | For the owner: The documented 'click out to apply' (dec_extrude_cut_or_add_rule: 'applied, by a click out in space or the check mark'). |
| `solid-15` | cosmetic | After an extrude made from the top view the screen shows a white rectangle; world planes drawn through bodies | not tried again | For the owner: a product choice |

### Viewing, selecting, moving, repeats, mates (`view`)

| Id | Kind | What | Second tester | Now |
|---|---|---|---|---|
| `view-01` | confusing | Typed Rotate angle is the body's total angle (absolute); typed Move is an increment; the same angle twice does nothing, silently | seen again | For the owner: No decision entry states it for the rotate box; the owner's words for the mover (docs/human-input.md:1150) ask for "relative based off the starting point, but a |
| `view-02` | cosmetic | "1rad" in the Rotate box turns 1 degree | seen again | For the owner: dec_typed_numbers_are_read (accepted): "A typed number is read, or refused in view; never changed without saying". This is the refusal in view. |
| `view-03` | confusing | "1e9" moves 19 mm, "5;5" moves 55 mm | seen again | **Repaired** |
| `view-04` | wrong-result | A Move of 99999999999999999999 mm is accepted: volume 0, bbox min = max = 1e20 | seen again | Open: needs more than a small repair |
| `view-05` | cosmetic | Wording: "10/0 is not a number yet: finish the sum"; unknown word capitalised | not tried again | For the owner: a product choice |
| `view-06` | wrong-result | Typed Move along the normal of a flush mate becomes a sideways move with no message | seen again | Open: needs more than a small repair |
| `view-07` | confusing | "Flush" turns a body over (other CAD: flush = level, facing the same way) | not tried again | For the owner: dec_body_mates and the owner's in_338 use "flush" for face on face at a gap of 0; a rename or a preview is a product choice. |
| `view-08` | broken | Quick Ctrl+V loses pastes and says "what was copied is gone" | seen again | **Repaired in part**: the false sentence; a quick second paste is said, not queued |
| `view-09` | confusing | Round repeat takes 0 degrees and adds a step that makes nothing | seen again | **Repaired** |
| `view-10` | wrong-result | Repeat boxes show "1e9" / "abc" but apply 1 / 2 | seen again | **Repaired** |
| `view-11` | broken | A model larger than about 4 m cannot be seen whole (zoom-out and Home stop at 5000 mm) | seen again | Open: needs more than a small repair |
| `view-12` | data-loss | Select all (Ctrl+A, Select > All bodies) takes hidden bodies; Delete removes what is not on screen | seen again | **Repaired** |
| `view-13` | confusing | Hide body / Isolate from a right-click on a body ask "Select a body to hide" | seen again | **Repaired** |
| `view-14` | broken | Ring > View > "Light and quality" does nothing | seen again | **Repaired** |
| `view-15` | confusing | In a straight view a short orbit drag is swallowed; Home does not go back to a 3D view | seen again | For the owner: Owner's own words, in_193: "lets make it so that it is a little bit hard to exit orthographic view ... you need to rotate a bit into 3d before it snaps out of o |
| `view-16` | cosmetic | The bottom bar keeps the tooltip of the last tool after it is left | not tried again | **Repaired** |
| `view-17` | idea | Measure between two parallel edges gives "Middle to middle" only | not tried again | For the owner: a product choice |
| `view-18` | confusing | Cross section stays on with no word on screen; with two bodies one can vanish whole | seen again | For the owner: dec_cross_section: a view, not a cut, a plane of the model; it says nothing of a label. A "Section on: Exit" chip, as Isolate and Exploded have, is new design. |
| `view-19` | broken | Seen once: Line repeat with the defaults and Enter made nothing | not seen again | Did not happen again |

### Files, export, import, keeping work (`files`)

| Id | Kind | What | Second tester | Now |
|---|---|---|---|---|
| `files-01` | data-loss | Same project open in two tabs: the later tab silently overwrites the other tab's work | seen again | For the owner: Owner ruled on exactly this: docs/human-input.md in_3175 answer 5, "no this isn't a problem, we will solve with sockets later when we have a server, do nothing  |
| `files-02` | broken | A project file with a negative cursor leaves the page on "Working the model out…" for ever | seen again | **Repaired** |
| `files-03` | confusing | After a crash or a reload the page opens empty with no word that the work is kept | not tried again | For the owner: docs/human-input.md in_3175 answer 10 (blank screen after reload, a hint was recommended): "do nothing, we like blank". |
| `files-04` | confusing | Storage full: the warning has an empty reason and gives no way out | seen again | **Repaired in part**: the reason is no longer empty; a plain sentence and a Save button are new text |
| `files-05` | confusing | Going offline shows "Backup lost connection to server. There is 1 unsaved file." although there is no server | not tried again | For the owner: The wording is the owner's own: docs/human-input.md in_3019 (line 12501): "just say, Backup lost connection to server. There are [x] unsaved files. [Save button |
| `files-06` | confusing | STEP files in inches are labelled "As the file says: millimetres" in the import dialog | seen again | **Repaired** |
| `files-07` | cosmetic | A damaged project file can show a raw program error | seen again | **Repaired** |
| `files-08` | confusing | A project file with nonsense numbers opens as if fine and shows "Nothing in view" | seen again | Open: needs more than a small repair |
| `files-09` | confusing | "All projects (zip)" backup cannot be opened by the app | not tried again | Open: needs more than a small repair |
| `files-10` | cosmetic | A long project name pushes the Recents list off the screen | not tried again | **Repaired** |
| `files-11` | confusing | Recents fills with look-alike rows | not tried again | For the owner: docs/human-input.md in_3175 answer 11 (project renaming): "nothing for now". Thumbnails, and whether the untouched demo is stored on each visit, are product cho |
| `files-12` | idea | An undone step is gone for good after a reload (redo is not kept) | not tried again | For the owner: a product choice |
| `files-13` | confusing | A mesh with a common defect is refused outright and the person is sent to Blender | not tried again | For the owner: dec_import_mesh (accepted, ai-proposed-human-approved): a mesh that is not closed or has an edge of more than two triangles "is refused with the counts and what |
| `files-14` | cosmetic | Small wording slips in file messages | not tried again | For the owner: a product choice |
| `files-15` | wrong-result | Big mesh reduced on import: "the original is kept for export" but the export has the reduced mesh and says it "was changed after import" | seen again | **Repaired in part**: a mesh that was not turned |
| `files-16` | confusing | File doctor: works very well, but its end is silent and its two doors are named differently | not tried again | For the owner: a product choice |
| `files-17` | idea | Privacy: what leaves the page, what is on by default | not tried again | For the owner: a product choice |
| `files-18` | confusing | A reload in the middle of an operation drops what was typed, with no question | not tried again | Not a fault |
| `files-19` | idea | Smaller things a person would trip on | not tried again | For the owner: a product choice |

### Phone, touch, settings, languages (`device`)

| Id | Kind | What | Second tester | Now |
|---|---|---|---|---|
| `device-01` | wrong-result | Inches: '1 1/2', 2', 1' 6" typed without clicking into the box give a silently wrong size | seen again | **Repaired** |
| `device-02` | wrong-result | A comma is always read as a decimal point, also with Decimal mark Point ('1,000' = 1 mm) | seen again | For the owner: As decided: accepted dec_number_marks ("Only what is shown changes ... Typing reads both (`typedNumber`, as before) ... No thousands grouping is shown") and in_ |
| `device-03` | confusing | Keyboard settings: a key given to one action is taken from another (Undo) with the notice out of view | seen again | **Repaired** |
| `device-04` | confusing | Keyboard settings: refused keys say nothing; browser keys (Ctrl+W) can be bound | seen again | **Repaired in part**: a refused key is said; browser keys can still be set |
| `device-05` | confusing | SolidWorks preset: Ctrl + middle drag does not pan | not tried again | For the owner: Accepted dec_selection_tools ("Area select (`in_3878`, the human's design): Ctrl + the wheel's button draws with a round brush"). It conflicts with an older sen |
| `device-06` | broken | Keyboard-only and screen-reader use: no focusable controls on the main screen | seen again | Open: needs more than a small repair |
| `device-07` | confusing | html lang stays "en" in every language; chosen options have no aria state | seen again | **Repaired** |
| `device-08` | idea | prefers-reduced-motion is not honoured | not tried again | Open: needs more than a small repair |
| `device-09` | cosmetic | After a second language change "Teach me" stays in the earlier language | not tried again | Open: needs more than a small repair |
| `device-10` | cosmetic | Traditional Chinese: History tab reads 草圖（複數） | not tried again | **Repaired** |
| `device-11` | cosmetic | Untranslated pieces: "Search settings" placeholder and "Undid:" | not tried again | **Repaired in part**: the search box; "Undid:" is still English |
| `device-12` | confusing | Inches: the default step is still 0.1 mm ("0.0039 in (default)") | seen again | For the owner: Accepted dec_settings_more: "the arrow key step is 0.1 mm ... In inches the arrow key step offers "0.1 mm (default)" first, as none of its inch values is it." A |
| `device-13` | confusing | Phone keypad: no foot mark, no space, decimal key always a point | not tried again | For the owner: The app's own keypad is the owner's directive (in_2817); its layout was set by in_2949, in_2953, in_3009. A foot key needs a slot: layout choice. |
| `device-14` | confusing | Phone: the app's letter keyboard has only a-z, names cannot be typed in the chosen language | not tried again | For the owner: Owner's directive in_2817 ("can we just do our own keyboard instead of it prompting the device keyboard?"), names included by in_2961. Giving name boxes the pho |
| `device-15` | confusing | Phone sketching: the second tap accepts the floating cursor, not the tapped spot | not tried again | For the owner: As written in dec_touch_sketching (in_288) and dec_learn_guide (doTapAim). dec_touch_sketching is provisional / ai-unreviewed, so still open to the owner. |
| `device-16` | cosmetic | Phone: the bottom bar scrolls sideways with nothing to show it | not tried again | For the owner: dec_bar_overflow governs the bar. |
| `device-17` | cosmetic | Phone: the notice's close cross sits under the "..." button | not tried again | Open: needs more than a small repair |
| `device-18` | cosmetic | With History open, the first tap on "..." only closes History | not tried again | For the owner: a product choice |
| `device-19` | cosmetic | Phone landscape: Save window's name box drawn over Cancel and Save | not tried again | Open: needs more than a small repair |
| `device-20` | cosmetic | Small touch targets on a phone (16 to 26 px) | not tried again | Open: needs more than a small repair |
| `device-21` | cosmetic | Tiny window: the "..." menu is cut with no sign that it scrolls | not tried again | Open: needs more than a small repair |
| `device-22` | confusing | Settings wording: Axes and planes Hide acts later; Grid spacing marks "0.1 mm (default)" while Automatic is the default | seen again | **Repaired in part**: the grid's "(default)" mark |
| `device-23` | idea | Keyboard list: duplicate row names, most actions have no key | not tried again | For the owner: a product choice |
| `device-24` | idea | Usage statistics are on by default (opt-out) | not tried again | For the owner: a product choice |

### Scan Part, Sculpt, paint, pictures (`scan`)

| Id | Kind | What | Second tester | Now |
|---|---|---|---|---|
| `scan-01` | wrong-result | "Line art from a drawing" loses most of a clean black-on-white drawing at the default Detail | seen again | Open: needs more than a small repair |
| `scan-02` | confusing | "Longest length" is the corner-to-corner diagonal | not tried again | For the owner: dec_scan_part: "the longest length of the part is typed" is listed under the AI's choices "not asked (to be said to the owner)": a product choice still to be pu |
| `scan-03` | cosmetic | The bare number under Detail is a count of lines | not tried again | For the owner: a product choice |
| `scan-04` | confusing | A new picture keeps the length the previous picture's sheet measured | seen again | **Repaired** |
| `scan-05` | confusing | Ctrl+Z while the scan window is open takes the traced sketch away and leaves the window over an empty sketch | not tried again | Open: needs more than a small repair |
| `scan-06` | confusing | "You edited this sketch" is asked of a person who edited nothing | not tried again | For the owner: dec_scan_sketch_reopen (accepted, human, in_4124/in_4134): "Opened again, the sketch stands as it was left; a change of setting asks before replacing it". Only  |
| `scan-07` | cosmetic | Undo of a scan takes two presses, one of them named "a change" | not tried again | Open: needs more than a small repair |
| `scan-08` | cosmetic | "Your scans" is below the fold of the Scan Part screen | not tried again | Open: needs more than a small repair |
| `scan-09` | cosmetic | Names differ between the card and the window it opens | not tried again | For the owner: dec_scan_menu: the card titles are the owner's (in_4062); "the scans' own windows keep their titles" is listed as the AI's choice. |
| `scan-10` | broken | Sculpt (and Spray paint): the bar says "Enter or a right click applies"; neither applies | seen again | **Repaired in part**: the words now say what applies |
| `scan-11` | confusing | Fifteen Sculpt brushes, seven of them a kind of smoothing, with names only | not tried again | For the owner: a product choice |
| `scan-12` | cosmetic | Leaving Sculpt with Esc asks through the browser's own confirm box | not tried again | Open: needs more than a small repair |
| `scan-13` | confusing | Impression: the relief can hardly be seen in the normal model view | not tried again | For the owner: a product choice |
| `scan-14` | confusing | Impression: "Read by the local server in 13 seconds" | not tried again | For the owner: a product choice |
| `scan-15` | confusing | Impression: an unreadable width, then Done | not seen again | Did not happen again |
| `scan-16` | idea | A grey height map is not read as heights | not tried again | For the owner: a product choice |
| `scan-17` | cosmetic | Impression window: a button cut by the window's edge; stray axis letters on the photo | not tried again | Open: needs more than a small repair |
| `scan-18` | confusing | Pin picture: deleting a picture that was only previewed says "This picture is on the model ... Its paint stays." | seen again | **Repaired** |
| `scan-19` | cosmetic | Undo of paint and of a scan says "Undid: a change" | not tried again | Open: needs more than a small repair |
| `scan-20` | wrong-result | Views to 3D model: typed Height 200 mm gives a body 187.1 mm tall, floating 6.4 mm above the ground | seen again | Open: needs more than a small repair |
| `scan-21` | confusing | Views to 3D model: about two minutes of "Making the model…" with no progress | not tried again | Open: needs more than a small repair |
| `scan-22` | broken | Video to 3D model shows a raw program error: "The scan failed: ModuleNotFoundError: No module named 'cv2'" | seen again | Open: needs more than a small repair |
| `scan-23` | wrong-result | Sketch scan: an unreadable length is silently taken as 100 mm | seen again | **Repaired** |
| `scan-24` | confusing | Carve face "From a picture": the picture is stretched to the face and carved the moment the file is chosen | not tried again | For the owner: dec_mesh_bodies stage 5 as built (interaction/carving.ts:1, :37): "a picture as depths, cut into a flat face"; the window's button is "Choose a picture…", so ch |
| `scan-25` | confusing | An Impression panel is put at the origin, inside whatever is already there | not tried again | For the owner: app/src/scan3d/README.md:36 and :103: "The panel's lower left corner is at the origin"; the sketch scan's placing beside what is there is dec_scan_placing. |
| `scan-26` | cosmetic | Small things (camera not given back, Part outline on a line drawing, view not refitted, stray brush icon, "Cross Impression" name, paint on side walls) | not tried again | Open: needs more than a small repair |

### Drawings, Fabricate, Mouldings, gears, fasteners, text (`make`)

| Id | Kind | What | Second tester | Now |
|---|---|---|---|---|
| `make-01` | confusing | Undo in 3D silently undoes drawing-sheet changes; undo on the sheet refuses to cross a model step | seen again | For the owner: dec_drawings (accepted): "undo and redo reach both in the one order" (in_2712) and "Undo and Redo on a sheet step only the sheets' own steps ... the history is  |
| `make-02` | cosmetic | Changing projection or paper leaves dimensions lying across the neighbouring view and caption | not tried again | Open: needs more than a small repair |
| `make-03` | wrong-result | PDF export turns Arabic text and emoji in a note into "?" and still says "saved the drawing as a PDF" | seen again | **Repaired** |
| `make-04` | confusing | DXF of a sheet is at sheet scale, not model size, and says only "in millimetres" | seen again | For the owner: dec_drawings: the DXF of a drawing is the sheet; the message says "saved the sheet as a DXF". As designed; the label wording is the owner's call (a translated s |
| `make-05` | confusing | Empty sheet open: PDF/SVG/DXF are greyed even when other sheets have views | seen again | For the owner: a product choice |
| `make-06` | cosmetic | Sheet option boxes keep the refused value; decimal comma refused | not tried again | **Repaired** |
| `make-07` | cosmetic | Drawing sheet: small things (overlaps, dashed dimension lines, "Undid: a change", no section views) | not tried again | For the owner: a product choice |
| `make-08` | wrong-result | Clearance hole M6 "normal (6.6 mm)" is 6.0 mm in the laser G-code, DXF/SVG, STEP and the drawing; only STL gets 6.6 | seen again | For the owner: dec_fastener_holes_special (accepted, in_3589): "a screw's hole is drawn at the screw's own size ... it reaches the view and STL, 3MF and OBJ, not STEP, measure |
| `make-09` | wrong-result | Laser cut: tool path goes to negative coordinates with "lower left at 0,0" on; kerf 50 and power 500 % only get a note | seen again | For the owner: The setting's help (routes/laser-outline/index.ts:28) says the part's corner goes to zero, which is what happens; app/test/laser.test.ts:119 accepts x0 = -kerf/ |
| `make-10` | confusing | After a feature on another face, "Laser cut…" answers "draw something, or select a sketch first" | seen again | **Repaired** |
| `make-11` | broken | Mouldings: Escape after laying a trim undoes it | seen again | For the owner: dec_cancel_undo (accepted, origin human, in_3695): "Canceling something in hand (..., the part cutter, Sculpt, Slash) says 'Operation canceled' with an Undo but |
| `make-12` | confusing | A moulding silently turns an exact body into a mesh: no STEP/IGES afterwards | seen again | For the owner: dec_traced_trim (accepted): "The result is triangles: the body under it stays exact, and a trimmed body is left out of STEP export, as a carved one is." |
| `make-13` | idea | Gear teeth are straight facets (12 lines per tooth), not curves | not tried again | For the owner: a product choice |
| `make-14` | cosmetic | Gear panel: some wrong values give no feedback, clamp text disagrees with the rule | seen again | For the owner: in_690 (owner): a number that makes no gear flashes red and goes to the nearest value that works. Pulling back to the nearest value, 0.0001 degrees included, fo |
| `make-15` | confusing | Text: clicking the model while the Text box is open throws the words away | the test's own doing | Not a fault |
| `make-16` | cosmetic | Text: small things (two identical History rows, fonts, 120-character check after Place, angle 1e9) | not tried again | For the owner: a product choice |
| `make-17` | cosmetic | Fastener tool: inserted screw and nut named "Body 2/3"; only M3 to M8; Screw in names an "Add part" tool that is not reachable | seen again | For the owner: dec_feature_fastener_tool: sizes stay M3 to M8 until a second source is read. Whether Add part is made reachable again (dec_parts_interface) or the words are dr |
| `make-18` | wrong-result | Fractional inches: the gear box shows Module 0", Thickness 1/8", and retyping a shown value changes the gear | seen again | **Repaired** |
| `make-19` | cosmetic | Models library: small things (blank shown while a bevel builds, two "Length" labels, uneven History names) | not tried again | For the owner: a product choice |