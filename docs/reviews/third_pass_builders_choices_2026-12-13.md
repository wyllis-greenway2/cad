# The builders' own choices in the third pass (2026-12-13)

Asked for in `in_2708`. Every choice below was made by an AI builder or by the AI reader who mended its work, in the builds of `in_2704` to `in_2707` (Handoff 2230). **None has been reviewed by the owner; none was seen in a page or tested.** The words are the builders' own reports, gathered by feature and numbered so each can be answered by its number (for example "C4 no"). Under each feature the choices of the first build come first, then those made when a reader's defects were mended ("after review"); where a later one changes an earlier one it says so. The same choices are also in each feature's decision entry.

## A. Colours in one place

- **A1.** **Where the one place is.** I put it in `shared/style.ts`, beside `settings.ts`, not in `ui/look.ts`. The 3D settings and two interaction files need it, and `shared` is the layer every other layer may read.
- **A2.** **The form.** CSS custom properties (`C.name`) for anything that is CSS, and plain values (`V`, `HEX`) for SVG attributes, script keyframes and the 3D view. I kept script keyframes on plain values to be safe, so those would not follow a live swap.
- **A3.** **The 140 names**, by what a colour is for (`paper`, `ink`, `line`, `teal`, `danger`, `rowLit`, ...). Many are used once, because near-duplicates were not merged. Which of the pale teals, greys and dark pills are really one colour is the owner's call with a page in front of them.
- **A4.** **`#fff` is two names**: `paper` (what things are drawn on) and `onDark` (words on a dark pill or filled button). Both are `#fff` today.
- **A5.** **The guide's pictures** (guidedemo.ts, guideworld.ts) are treated as drawings of the app, so their colours are named from the table rather than left as artwork.
- **A6.** **What stays outside the table**: the exported file's layer colours in flatfile.ts and the mask white/black in icons.ts.
- **A7.** **`theme.background` is named `paper`**, the page's white, not the lights' white; the value is the same.
- **A8.** **index.html gets its colours from a small build plugin** in vite.config.ts as well as from `installStyle` at start. The plugin is there so the bottom bar's top line and the page font are right before any script runs.

*After review:*

- **A9.** The names of the sizes, by what each is for (for example TEXT_SIZE.note, RADIUS.box, LAYER.window). Where one number served unlike things it has two names (7px is RADIUS.row and RADIUS.knob; 14px is RADIUS.drop and RADIUS.wordButton).
- **A10.** Sizes are plain values in the code, not CSS custom properties; only index.html reads them as properties. A size does not change with a theme, and this keeps every CSS string character for character as it was.
- **A11.** Where the line falls between a styling value (moved: type, corners, edge widths, gaps, layers) and a measure of one thing (left: padding, margin, width, height, offsets). If the owner wants the measures on a scale too, that is a change of look and needs saying.
- **A12.** Gaps and z-index layers were moved although the reviewer named only font sizes, radii and borders; gap:8px was the most repeated value of all, and the stacking order was spread over 36 files.
- **A13.** halfOf(height) for round things, so the corner follows the height. In ui/look.ts and ui/toolchip.ts this replaced typed halves (18, 13, 22) with halfOf(36), halfOf(26), halfOf(TOUCH_MIN): same values.

## B. Face to step, decimals, shortcuts


*Face to step:*

- **B1.** Where a face does not say which step made it (a round edge, an imported or pasted body, a face no step accounts for), the step that made the body is lit instead and the bottom line says "This face is on a body made by the step ...". The alternative is to light nothing.
- **B2.** The lit row gets a line down its left edge so it can be told apart from a row chosen by clicking (which Delete does take).
- **B3.** The offer "Edit the step that made this" is a button on the bottom line (where "Edit sketch" is offered), not a ring item, because the ring does not change shape with the selection.
- **B4.** With History open the bottom line stays empty, since the lit row shows its own pencil.
- **B5.** Two or more faces selected light nothing.

*Decimals:*

- **B6.** Choices are Standard, 0, 1, 2, 3, 4, with Standard the default. A chosen number is used as it is in either number system. Four is the most because measurements are cleaned of noise at 4 places.
- **B7.** Angles and areas follow the same choice as lengths. Scales, ratios, counts, weights and percentages keep 2 places.
- **B8.** Trailing zeros are never written (12.5, not 12.50).
- **B9.** A box that is read back on Enter is never coarser than Standard: with 0 chosen a dimension shows 13 for 12.5 but its box opens at 12.5, so Enter alone does not change the size. More places do show in the box.
- **B10.** Rough lengths in notes ("about 12.3 mm apart", fastener hints) keep one place fewer than Standard, as before.
- **B11.** History step names showed up to 3 places in mm; at Standard they now show 2 like every other length. The path repeat's "N mm apart; the path is N mm long" likewise goes from 3 to 2.
- **B12.** Fastener and hole notes, the motion finder's words and the path repeat's note now say lengths in the number system in use (inches when inches are on) instead of always "mm".

*Shortcuts:*

- **B13.** The Shortcuts row was removed outright. No row was added to the Settings list (Parameters, Settings page, Clear cache) to open the page at Keyboard, to keep that list short. The owner may want one, since the row was added at their word in in_2691.

*After review:*

- **B14.** The base face of an extrusion (the one on the sketch) reads "is on a body made by the step ..." rather than "was made by the step ...". The same row lights either way.
- **B15.** When an edge's two neighbouring faces cannot both be found for certain, the edge is shown as on the body's step rather than guessed. Some edges that used to say "made by the step X" will now say "on a body made by the step X".
- **B16.** Beyond what the reviewer named, the "Limit of ... before invalid geometry" messages (fillet, and Fastener row spacing) and the size asked for beside them also keep at least Standard places. Otherwise a limit of 2.6 against 3 asked for would read "Limit of 3 mm ... asked for (3 mm)" with Decimals 0.
- **B17.** Set values and limits show more places when more are chosen, never fewer than Standard. This is the same rule as a box that is read back.

## C. Construction lines


None of these was asked; each is listed in the decision entry for the owner.

- **C1.** The look is the normal line ink with a longer dash, not a dash-dot centre line and not another colour.
- **C2.** The tool's Construction switch stays on from figure to figure and from one drawing tool to the next, and goes off when the tool is put away, so dashed lines are not drawn by surprise in a later sketch.
- **C3.** A line that a step in History is made from cannot be made construction; it is refused with the reason. The check reads the step's part names, so it is a heuristic for lines that only cross an extruded figure.
- **C4.** An offset is construction only when everything picked for it is construction; one ordinary line in the selection gives ordinary lines.
- **C5.** The switch is not in the ring menu, to keep the ring's shape and avoid clutter.
- **C6.** Selecting a closed figure and pressing the bubble makes all its sides construction. This means the bubble also appears whenever a closed sketch figure is selected.
- **C7.** A rectangle or circle drawn as construction leaves its lines selected, since there is no closed figure to select.
- **C8.** Trim treats construction lines as lines to cut at.
- **C9.** The scene version stays 1, at the cost that an older build cannot open a file that holds construction lines.

*After review:*

- **C10.** A line drawn onto an extruded figure after the extrude was made can still be made construction. That step names whole sides and loses nothing, so only a change that would take away a piece a step names is refused.
- **C11.** A step whose pieces were already missing before the change does not block the switch; the refusal is only for pieces this change would remove.
- **C12.** After an undo takes the tool's plane away, the re-armed tool keeps Construction on rather than going back to off, the same as from figure to figure.

## D. Section planes as reference planes

- **D1.** The sketch lives on a second plane lying on the section plane, tied by `from`, not on the section plane's own part. I chose this because every sketch path already works on such a plane (it is what an accepted Offset plane is). The price is two planes in the same place. The section plane is still chosen by its border; how the pointer finds the sketch's plane was not looked at in a page.
- **D2.** Opening a sketch makes that plane at once, as one undo step. If the sketch is left empty, an empty plane is left behind; it is used again next time.
- **D3.** An arrow of the orb no longer switches a plane's cutting back on. Before, a plane that was not cutting "cut from the first click" on an arrow (built under in_2179). Now the arrow only lays the plane across it and the bar says it is not cutting. I read in_2704 as: cutting is switched by its button and nothing else.
- **D4.** The plane's square now goes to a new middle and normal by the shortest turn of its own u and v, where it used to be rebuilt square to the world's axes. This stops a sketch spinning in the plane on a move. A plane that had been turned by hand and is then laid across an arrow may sit differently in its own plane than before.
- **D5.** A sketch plane that the user moves off the section plane with Move stays tied and keeps following the section plane from where it is, as an offset would. A new sketch on the section plane then gets a new plane.
- **D6.** A corner of the sketch that was pinned in place is let go when the plane moves, as when a sketch's own plane is moved.
- **D7.** Deleting the plane keeps the sketch rather than refusing the delete. The `from` is now also taken off an Offset plane whose parent plane is deleted.
- **D8.** Words on screen: "Sketch on this plane"; with the cut off the bar reads "This plane does not cut the view: it is a plane to sketch on". The name "cross section plane" is kept.

*After review:*

- **D9.** A drawing tool alone no longer starts a sketch on a selected cross section plane; you press "Sketch on this plane" or the pencil first. Your words were "you can sketch on them after clicking to select them". If a tool key with the plane selected should go straight onto the plane, it is one line to put back. The price is that a sketch begun right after making a cross section lands on the moving plane, not on the cut face.
- **D10.** The pencil with the plane selected still goes onto the plane, whatever the pointer was over. Reading the old code, the pencil with a cross section plane selected opened no usable sketch before, so I judged no working path was lost.
- **D11.** The tie is passed on for every plane that has one, not only cross section planes. A shape moved by itself off an Offset plane of a drawn plane now also keeps following that drawn plane; before, it was let go. This matches what already happened when the shape was alone on its plane.
- **D12.** A shape moved right off the cross section plane (out of its surface) stays tied and keeps following the plane's moves from where it is. A whole sketch plane moved off already behaved this way.

## E. Through cuts stay through


Nine choices of mine are listed in the decision entry for the owner to confirm or change:

- **E1.** Cuts made before this are not marked; only a cut made or edited by hand from now on is judged. The other reading is to judge every cut when a file is opened. The one exception is a file from before `in_436`, whose cuts are judged once on opening; the body is meant to be the same.
- **E2.** A kept cut that no longer touches the body at all cuts nothing and keeps its mark, so it cuts through again when the body comes back under it.
- **E3.** "Through" means the cut came out of the far side of every portion it reaches. A cut through one wall that ends inside a second wall is an ordinary cut.
- **E4.** A step of several figures cut together is judged as one: it is kept through only when all of them come out.
- **E5.** The History row says "Cut through" only in the detailed display; the plain display is unchanged.
- **E6.** A depth tied to a named parameter is not judged again when the parameter changes.
- **E7.** A copied or pasted cut is judged where it lands; it does not take the mark of the cut it was copied from.
- **E8.** Moving a kept-through cut's sketch keeps the mark: it cuts through wherever it now stands.
- **E9.** The ghost is drawn 1 mm past the far side (`THROUGH_PAST` in cutghost.ts).

Two further choices are not in the entry's list:

- **E10.** Turning "both ways" on judges only the new way and leaves the existing way's mark; turning it off forgets the other way's mark.
- **E11.** If the kernel cannot make the longer cut, the cut is made at its stored depth with a message, not refused.

*After review:*

- **E12.** Which portions a kept-through cut takes right through is worked out from the stored depth on every recompute (choice 10 in the decision entry). The cost: a hole made through both walls of a tube stays through both only while its depth still wholly passes the far wall. If the tube grows so the depth ends inside the far wall, the far wall gets a blind hole and the user must deepen the cut. The alternative is to store how many walls the cut came out of.
- **E13.** When that happens the step shows a message: "this cut is kept through the part of the body it was made through; further along it ends inside another part of the body, which it cuts only to its own depth (make the cut deeper, or make a second cut, to go through that part too)". The owner may prefer no message, or other words.
- **E14.** Judging at the moment a cut is made is unchanged (existing choice 3): a cut that goes through one wall and ends inside a second is an ordinary cut.

## F. Suppress a step

- **F1.** The icon is a circle with a bar across it ("switched off"); the word on screen is "Suppress" everywhere.
- **F2.** Nothing is asked before suppressing, even when later steps need the step (the bin asks twice). Nothing is lost and the same icon puts it back; the message says how many later steps failed.
- **F3.** A suppressed step has no pencil until it is unsuppressed, because the pencil opens a step on the model as made and this one is not made. Its bin stays.
- **F4.** A step of a gear, cam or planetary set has no suppress icon; the key says in words that it cannot be suppressed by itself.
- **F5.** The sketch of a suppressed extrusion stays put away as it was; suppressing does not show it again.
- **F6.** A step is not suppressed while a tool, an operation, a repeat or a step's numbers are open ("finish or close what is open first"). A press on the row's icon first closes an open operation and keeps what it made, as every press in the list does.
- **F7.** Sketch rows have no suppress icon; faded steps to come have no icons, but a suppressed one among them is struck through.
- **F8.** The keyboard action sits in the Edit group as "Suppress / unsuppress step".
- **F9.** On desktop the row icons are 23 px wide with no gaps so the name keeps its length; on touch they stay 26 px and the name loses 14 px.
- **F10.** The Bodies and Sketches lists get the same four icon places (the fourth empty), so the icons line up across the three lists.

*After review:*

- **F11.** The words of the new error: "the body it works on is not there: the step that made it is suppressed".
- **F12.** The joining word "Also:" between the suppress sentence and a warning about a mate, a constraint or a sketch.
- **F13.** When the answer comes late and there is nothing to add (no later step failed, nothing left hanging), the message on screen is left as it is rather than said again.
- **F14.** While the answer is awaited, only the plain sentence is said, with no count, even where some failures are already known from building the graph.

## G. Keys for every tool and complete presets

- **G1.** Where a program uses one of the app's letters (X, O, M, E, F), the app's action is left with no key in that preset rather than moved to another letter. Which key it should move to was not said.
- **G2.** In the Onshape preset E is Equal, so Push pull is Shift+E only. A person from Onshape loses the app's plain E for Push pull.
- **G3.** Three matches are not the same thing as the program's command: Fusion's H (Hole) opens the Fastener tool, V (Toggle Visibility) hides the selected body but does not show it again, and I (Measure) is the tape measure.
- **G4.** The Models makers (gears, cams, bearings, drives, wheels, about fifty rows) get no keyboard action, to keep the list from filling up. The commands on a gear's or keyed part's own icon and the two finger-only Select switches (Add mode, Drag select) are left out too.
- **G5.** The Keyboard row is called "Arc"; the ring still calls the same tool "Curve". The ring's word was not changed.
- **G6.** The isometric view looks from the front, right and top, the usual CAD one. The app's Home view looks from the other side.
- **G7.** Front is the view from -Y with X running to the right, matching what the Y key's first press shows.
- **G8.** A standard view only turns the view: nothing is selected, no world plane is switched, an open sketch stays open.
- **G9.** A key on a dimmed command says what it needs and does nothing more: select first, then press.
- **G10.** Pivot / stop turning and Glue / unglue have one key each, as the ring has one button for each pair.
- **G11.** Onshape's letters mean one thing in a sketch and another outside it; here a key is one action everywhere, so I, T, H, V, B, E act as constraints in the model view too.
- **G12.** Alt with a digit can also be set as a key (only Ctrl and Shift were asked for).
- **G13.** While a number is being typed, Shift+digit turns no view at all, even on a keyboard where it types a harmless symbol.
- **G14.** The Settings hint for "Wheel forward" now adds "The Fusion 360 preset sets it too."

*After review:*

- **G15.** Which key each displaced action moves to: Shift with its own letter where the preset leaves that free (SolidWorks Fillet chamfer Shift+F; Fusion 360 ring menu Shift+O, Look along X Shift+X); in Onshape, where Shift+O and Shift+M are constraints, the ring menu is K and Move is J. The owner named no keys.
- **G16.** Fillet chamfer in the SolidWorks preset was moved too (Shift+F). The reviewer did not name it, but it was the same kind of dropped key.
- **G17.** In game mode a flying key with Shift held flies even when the person set Shift with that letter on an action by hand, not only for a preset's keys. That action then works only outside game mode, as plain D already does for Dimension.
- **G18.** P (Fusion 360) and U (Onshape "Use") open the Project tool.
- **G19.** New keyboard actions beyond those the reviewer named: Rename this project. Delete a project is left out because it opens a list to choose from.
- **G20.** Words: the Keyboard row "Clearance: next value"; a new group heading "Fabricate" in Settings, Keyboard; Clear cache by a key says "the cache is cleared".
- **G21.** Clear cache and Clearance can now be given a key that acts with no confirmation, the same as pressing their rows.
- **G22.** The list of what has no keyboard action, and its reasons (KEY_LEFT_OUT).

## H. Key binding families


All ten are listed in dec_key_binding_families for the owner to confirm or change.

- **H1.** Cancel gives up the switch: nothing is saved and nothing is replaced.
- **H2.** A third button, "Don't save", takes the other family and lets the changed keys go. The owner named only Save and Cancel; without it the only way to drop unwanted keys is to save them and then delete the family.
- **H3.** A saved family holds keys only. A program's family also sets its preset's four other settings, and Default puts those four back to the app's own. "Put every key back" is the way to take only the app's keys.
- **H4.** Only the keys decide whether something is unsaved. A mouse, wheel, constraint or display setting changed by hand is replaced by a program's family or by Default with no question; the note under the chooser says which settings a family sets.
- **H5.** Rename and Delete sit on a row for each saved family, so one can be renamed or deleted without taking it.
- **H6.** "Save as a family" shows only while the keys are custom.
- **H7.** Names: no two families alike (capitals and spaces aside), none of the app's own names, 40 letters at most.
- **H8.** The chooser is in the Keyboard section, which is last on the page; "Start from a preset" used to be first, and it was removed rather than kept beside the chooser.
- **H9.** The question is a centred card with the page dimmed behind it, in the app's window look. The Import and Export dialog could not be reused: it sits beside the model, below the Settings page's layer, and has no third button or name check.
- **H10.** The words on screen: "Key binding family", "Current family", "Custom (not saved)", "Save as a family", "Don't save", and the note under the chooser.

*After review:*


All are in `q_key_binding_family_choices` for the owner to confirm or change. The ones new or changed in this fix:

- **H11.** A program's other settings (constraints made automatically, detailed display, middle button, wheel) are offered under the chooser after its family is taken, with the button "Change these settings too". The alternatives are to bring back "Start from a preset" as a section, or to offer nothing because each setting has its own row.
- **H12.** The offer shows only until the Settings page is closed, and only for the family just pressed; pressing the lit family brings it back.
- **H13.** Default gets the same offer: it lists where the app's own settings differ and puts back only those, on a press.
- **H14.** The words: "Your other settings were not changed. X is different in these:", "Change these settings too", the new note under the chooser, and the wheel hint "Zooms out: as in SolidWorks and Fusion 360."
- **H15.** A press outside the question's card must both begin and end on the dimmed area to count as Cancel, and clicks on the page are ignored for 450 ms afterwards.

Still awaiting the owner from the first build: the "Don't save" button, Rename and Delete rows, the name rules, the chooser's place on the page, the card's look, and "Put every key back" asking the same question.


## I. Same height and same position across toggles


All are recorded as the AI's own in dec_auto_constraint_toggles:

- **I1.** The old single switch (hintConstraints) and a stored plain "yes" in cad.autoConstraints do not turn the two new kinds on. Otherwise a browser that kept the old yes would have had both on without anyone choosing it, and the existing tests that set hintConstraints would have changed behaviour.
- **I2.** No preset turns either on.
- **I3.** Only the click that finishes a figure and a dragged corner make them; a typed finish does not.
- **I4.** A guide constraint that is refused says nothing (the other kinds report the first refusal). The guide is found by the app, not picked by the person, so the offer simply stays.
- **I5.** The hint text under the rows: "A point put level with another point, on the dashed guide, stays level with it." and "A point put straight above or below another point, on the dashed guide, stays in line with it."
- **I6.** A rectangle whose corner lands on a guide can get one constraint per corner that lines up (two corners level with the same older point), unless the second is already implied, in which case it is skipped. This mirrors what is offered today.

*After review:*

- **I7.** A guide that runs along a line of the corner's own is not made by itself when that line is level or upright and nothing yet holds it so. That level is the line's own Horizontal or Vertical, which has its own switch and offer. So with only Same height on, a level line drawn free makes nothing and offers both Horizontal and Same height. With Horizontal on too, Horizontal is made, and Same height to a third point is made only if the existing constraints do not already say it. The other reading left the Horizontal offer answering "already true".
- **I8.** The points earlier clicks put (a figure's first corner, a circle's centre, a spline's points) count as put on a guide, not only the finishing click, because the dashed guide shows before the first click too.
- **I9.** When a size was typed, the finishing click's point does not count at all, even if only one of two sizes was typed.
- **I10.** If making the click over with the guides gives anything other than the first result plus the guides, the guides are dropped without a message and stay offers.

## J. Reorder history rows by dragging

- **J1.** A move that breaks what a step needs is refused rather than allowed and shown failed. The decision entry had this as "not settled" and the owner has not answered it; the build follows the task text.
- **J2.** On touch: press and hold, then drag; a plain swipe still scrolls the list.
- **J3.** A step is moved only at the last step of the history; at an earlier step no row is dragged.
- **J4.** No move while a tool, a repeat or a step's numbers are open (said at the row). An open operation is closed first, keeping what it made, as other presses in the list do.
- **J5.** The mouse threshold is 5 px, the line is 3 px, the dragged rows are dimmed to 40 %.
- **J6.** The moving rows stay where they are, dimmed, while the line moves; the row does not follow the pointer.
- **J7.** Escape cancels a drag; it is the only key involved.
- **J8.** A sketch's own row is not draggable; it goes wherever its first step goes.
- **J9.** Nothing can be dropped between the steps of a gear, cam or planetary set, and a group whose steps are not together is not moved at all.
- **J10.** All the wording: the refusals ("X cannot go before Y: it works on the body that step makes", "... needs a body before it: there would be none for it to work on", and so on), the sentence after a move, and the pointer words added to a row ("Drag to move this step to another place in the list").

*After review:*


All are listed in dec_feature_history_rows.md for the owner; none was asked.

- **J11.** A move still does not reorder the list of commands. The other way would let the bar stand at every row again, but is a much larger change.
- **J12.** Where the bar cannot be put, the app says so and shows nothing else. The alternative was to show the list as it was before the move.
- **J13.** The pencil of such a step opens it at the last step, on the model as it is now.
- **J14.** A change at an earlier step that a later move cannot follow is refused with "go to the last step". The alternative was to keep it and mark the move failed.
- **J15.** Cuts and joined steps never cross a step that adds material, even where a face name ties the cut to one step. This is conservative; the alternative is to allow it and say afterwards that the bodies changed.
- **J16.** The unmarked first step is marked as standing apart, inside the move's command, when a move leaves it no longer first.
- **J17.** The wording of the new refusals and of the row "A move of a step in the list".

## K. Plus and minus bubbles on Boolean bodies

- **K1.** A kept body is written by name in a new `kept` list on the step, not with the older `keep: 1`, which can only say "every cutter" and cannot say the first body of an Intersect. `keep: 1` is still read.
- **K2.** In Intersect, a body at plus stays whole beside the overlap. The overlap takes the name of the first body that is used up; if every body is kept, the overlap is a new body named after the step.
- **K3.** Subtract shows its bubbles during the second prompt, not as a third stage, so the plain case has the same number of confirms as before. Intersect gained one confirm (it had none).
- **K4.** A bubble on a whole body shows only the sign, no letter (Parts shows A, B, A∩B). Its tooltip reads "Removed by Subtract (click to keep it as a body of its own)" or "Kept as a body of its own after Subtract (click to have it removed)". Parts' own words ("kept" / "tossed") were left alone.
- **K5.** While Intersect's bubbles are up, the operation bar has a switch for each by body name ("Body 2 kept" / "Body 2 removed"). No Joined / Separate for the two tools.
- **K6.** Intersect with more than two bodies puts a bubble on each (the owner said "both bodies").
- **K7.** The messages shown while the tools ask, e.g. "Intersect: Enter or the check makes it. A body marked − is removed; click its bubble for + to keep it as well (Esc to leave)".

*After review:*


Two choices of mine for the owner to confirm or change, recorded as items 7 and 8 in dec_boolean_cut.md:

- **K8.** Redo, while a reopened Subtract or Intersect step has its bubbles up, is refused with the line "Subtract: apply it (Enter) or leave it (Esc) before Redo" (or "Intersect: ..."), the same way an open repeat refuses it. Dropping the bubbles silently would have left the model part way through History.
- **K9.** Any move in History gives the bubbles up without a message, as choosing something else already did. This applies to the Parts tool's bubbles too, not only Subtract's and Intersect's.

One smaller choice: on undo, only Subtract's and Intersect's bubbles are put away without undoing anything; the Parts tool was left as it was.


## L. Scale about a chosen point to a typed size


These were not said in in_2705 and are marked as the AI's in dec_scale_axes:

- **L1.** Points offered: the middle (the start), or any corner, edge middle, face middle or circle centre picked on the model. The proposal's "bottom middle" has no button of its own; it is one click on the bottom face.
- **L2.** The mark is the mover's existing orb, and picking reuses its orient mode (the body is drawn as wireframe while picking, as for Move and Turn). The scale's orb is only placed, never turned.
- **L3.** A face clicked gives the middle of the face, not the spot clicked (for Move and Turn the orb goes to the spot clicked).
- **L4.** The one size box of a scale all together means the body's longest side, named by its axis. The alternative is a size box for each of X, Y and Z in the chip (four numbers); say if that is wanted.
- **L5.** Words: "Scale about", "Middle", "Picked point", "Factor", "Size X", "Size". SolidWorks says "Centroid"; "Middle" is the app's word elsewhere.
- **L6.** Tab only lands on the two bar buttons and Shift+Enter presses one. Picked point waits for a click and Middle would let a picked point go, so neither is chosen just by landing on it.
- **L7.** No new key binding.
- **L8.** A scale with nothing typed now shows Factor 1 in its chip, where it showed 0.

*After review:*

- **L9.** The words on the bar while the point is picked are mine: "Scale about a picked point" and "Click the point that stays still". The owner may want different wording.
- **L10.** That bar shows the Scale icon, not the orient icon.
- **L11.** After a pull that leaves Scale open, a size typed before the pull is dropped and the keys go back to the Factor box. The Size box then shows the body's current length and Factor shows 1.
- **L12.** If the body's box cannot be measured after the step, the Size box is hidden instead of showing a stale number.
- **L13.** The Size box still names the longest side, and that is now re-chosen from the body as it is after the pull. For a uniform scale this is the same axis as before.

## M. Fastener tool extension

- **M1.** The list of typed values and which hole type shows which: hole diameter for clearance, countersunk, counterbored, nut pocket and drill + tap; thread, pitch and tap drill for hole to tap and drill + tap; counterbore diameter and depth; countersink diameter and angle.
- **M2.** The fits are named "close / normal / loose", with ISO 273's fine / medium / coarse in the row's hint. The panel had no fit row before and always cut the normal one.
- **M3.** "In rows" stays the default. One fastener is a choice in the panel, not a new tool or key.
- **M4.** A click places; a press that moves away is handed back to the view as a drag. Side effect: on touch, a long press on the selected face does not open the ring while "one, by a click" is on.
- **M5.** The two reference edges are the nearest two that are not parallel (within about 11 degrees, `settings.fastener.parallelSin`), kept until the fastener is placed anew or an edge is selected with the face.
- **M6.** Snap distance is 10 px (`settings.fastener.snapPx`). Snapping obeys the existing "snaps on" setting and Alt.
- **M7.** Countersink angle is limited to 60° to 120°. With a typed angle the countersink is still as wide at the surface as the standard head unless its diameter is typed.
- **M8.** Odd numbers are not refused (a hole smaller than the screw, say); only what cannot be cut is.
- **M9.** "(typed sizes)" is appended to the History name. It also means a typed hole at the same spot as a standard one is not refused as "already cut".
- **M10.** A typed counterbore depth is where the screw head sits (on the washer there, if one is inserted).
- **M11.** A number typed for a hole type that is not showing is kept silently for when that type returns.
- **M12.** One fastener on a cylinder wall measures "From the end" from the lower end, and the angle from the middle of a partial face (from an arbitrary mark on a full cylinder, shown by the curved line).
- **M13.** Row defaults moved to `settings.fastener` (spacing 30, inset 10, row gap 8 mm).
- **M14.** I did not add sizes from memory; that needs the owner to allow the source hosts and say which sizes.

*After review:*

- **M15.** On a round wall, a place or typed number past the end or side is held at that end or side and said so in the panel's line ("Held at the end of the round face"). On a flat face a fastener off the face is still left where it is and said. The round wall differs because there is no surface past its end to go in from.
- **M16.** A typed angle past the side of a partial wall stops at the side the number is past, not the nearer side round the back.
- **M17.** In game mode the hold-back is kept (a still click at the crosshair places the fastener) and movement is counted from dx/dy, rather than switching the hold-back off in game mode.
- **M18.** While a hole is held and no plan can be worked out, pointer moves are kept from the view (the hole is still held) rather than turning into a drag of the view.

## N. Projection tool

- **N1.** A reference line is construction geometry: it takes snaps, constraints and dimensions but closes no profile. To extrude an outline you choose Real. This is my reading of the question the decision entry left open.
- **N2.** Both readings of "what is projected" are offered as a bar choice, with Body outline first.
- **N3.** "Outline" means the edge of the body's shadow on the plane, through holes included.
- **N4.** Each body clicked becomes its own projection, following its own body.
- **N5.** Reference lines look like construction lines but in purple (#8a4fa8) with a shorter dash.
- **N6.** The on-screen words are "Project", "Body outline", "Faces and edges", "Construction", "Reference", "Real", and "Delete projection".
- **N7.** The preview while the tool waits is always drawn as reference lines, whichever kind is chosen.
- **N8.** Curves the kernel cannot give exactly are drawn as a spline through points and said, rather than refused.
- **N9.** When the source is gone, reference lines stay where they last were rather than disappearing.
- **N10.** Construction and Real wait for the kernel's answer; if it has not come yet the tool says "try again in a moment".
- **N11.** A file containing a reference projection is always opened by replaying against the kernel.
- **N12.** Deleting a whole sketch silently takes its reference projections with it.
- **N13.** I updated the Sketch ring list in `test/iso606.test.ts`, which was already out of date (it was missing Offset plane, added under in_2144); it now includes both Offset plane and Project.

I replaced the entry's "Not settled" list with these as "the AI's own choices, to confirm or change".


*After review:*

- **N14.** When the body changes, each reference line is matched to whichever new line looks most like it, with no limit on how different the two may be. This follows what the app already does for a constraint to a body edge that disappears (in_309). The alternative is a limit beyond which the line counts as gone.
- **N15.** A reference line the body no longer shows, but which a constraint, dimension or drawn line uses, is kept in place. It is not deleted together with what uses it, and the edit is not refused.
- **N16.** Reference lines do not move while a size is being dragged; they update when the pointer is released.
- **N17.** A constraint between a built sketch and a reference line never holds the sketch still; the sketch follows the body. The one exception is a projected face or edge that the sketch's own step made.

## O. Repeat a selected feature

- **O1.** A feature is selected by a face of it or by its History row; the row counts only when nothing is selected in the view.
- **O2.** With a feature selected, Repeat begins on the feature, with "The whole body" one press away on the bar and a sentence saying so. The other reading of "offer" would begin on the body with the feature one press away.
- **O3.** A flat face whose step cannot be repeated on its own still repeats the whole body, as before, and says why. A round face (hole, pin) is refused, as it was before.
- **O4.** A mirror of a feature starts with its plane through the middle of the body; a mirror of the body starts at the body's side as before.
- **O5.** The first spacing of a line repeat of a feature is a quarter more than the feature's width, and the arrows start in the feature.
- **O6.** Linked / Independent is not asked for a feature repeat, and "Make independent" does not take such a step.
- **O7.** A copy is the feature's extrusion alone; rounds and later steps on the feature are not copied.
- **O8.** A cut still being judged for through (just made) is copied at its depth; the copies are kept through from the next time the model is made.
- **O9.** A copy that would cut or add nothing where it lands is made as the kernel makes it; nothing is checked beforehand.
- **O10.** Words on screen: "This feature", "The whole body", "What is repeated", "Linear / Circular repeat of a feature", "Mirror copy of a feature", "Path repeat of a feature".
- **O11.** Switching a reopened repeat back to the whole body stores an empty `feature` word in the step rather than removing the key.

*After review:*

- **O12.** A hole's History row that lit its sketch circle now means the feature, not the circle. To repeat the circle in its sketch, select the circle itself; the row then stops being the chosen one.
- **O13.** Mirror with exactly one flat face of a feature selected begins on the whole body in that face, with the feature offered. This goes against earlier choice 2 ("Repeat begins on the feature") for this one case, because that selection already had a meaning. The other reading: begin on the feature and offer the body in that face.
- **O14.** A mirror begun from a History row that lit one flat face (a pocket's floor) begins on the feature, and its "The whole body" puts the plane at the body's side, not on that face, because the face was not picked as a plane.
- **O15.** After a Line/Round switch the message is now the sentence saying which of the two is repeated; before, a switch cleared the message.
- **O16.** New on-screen words: 'Mirroring the whole body in the face selected. "This feature" on the bar mirrors only <name>'.

## P. Assembly aids in the alignment menu


These are mine, not the owner's; all are listed in the decision entry.

- **P1.** The five items sit flat at the end of the Move group after Glue, with no sub-menu. The words are "Mates", "Isolate" / "Exit isolate", "Exploded view" / "Assembled view", "Insert file" and "Screw in" (two words at most, as the menu rule requires).
- **P2.** The mates list is the existing Constraints list with mates first, not a new panel and not under each body. This takes one side of the entry's first "not settled" point.
- **P3.** Mate names use the Constraints' words (flush is "Coincident", coaxial is "Concentric") in the form "Kind: Body A and Body B".
- **P4.** Isolate is the existing hiding, so it is undoable and saved with the file. Which bodies Isolate hid is remembered only for the session. This takes one side of the second "not settled" point.
- **P5.** The exploded view is look-only. Its slider runs from 0 to 2 times each body's distance from the middle and starts at 0.5 (`settings.assembly`).
- **P6.** An inserted file stands on the clicked point with its middle over it. With "replace the model" chosen it goes on the XY plane instead.
- **P7.** A countersunk screw goes only in a countersunk hole. A socket head screw goes in every other hole except a nut pocket, which is refused. The head sits flush on the face or on a counterbore's floor.
- **P8.** Screw and hole steps carry new params (`fastener`, `fsize`, `flen`, `fseat`; `hole`, `hsize`, `hseat`); the file version is unchanged.
- **P9.** The offer for screw and hole, and the Exit isolate button, are on the bottom status line.

*After review:*

- **P10.** The Isolate line gives way to every other bottom-line note. The other choice was to show Exit isolate as a second button beside them.
- **P11.** A file waiting for its click is dropped when another tool begins, with "<name> was not inserted: ..." said. It is not kept for afterwards.
- **P12.** The waiting line reads "<name> waits for its place: click (or tap) a face of a body, or the ground" and its button reads "Do not insert".
- **P13.** Exploded view is refused while the Fastener panel is open or a file waits ("close the Fastener panel first ..."). The panel is not closed for the user.
- **P14.** Undo and Redo are refused while the exploded view is on.
- **P15.** Nothing can be imported while the exploded view is on, and that includes opening a project file.
- **P16.** A hole belongs to a body when its mouth lies on that body's bounding box within a new setting, `settings.assembly.mouthTolMm` (0.05 mm). The same tolerance decides "at or under the mouth".
- **P17.** A scaled screw, or a hole in a scaled body, is refused as no longer its size. A turn with no recorded pivot is refused with advice to take that Rotate step out of History or make the screw or hole again.

## Q. Text on bodies


The decision entry had left the font and editability open; the task asked for a choice of fonts and editable text. These are my own choices, listed in dec_feature_text.md for you to confirm or change:

- **Q1.** The three fonts are DejaVu Sans, DejaVu Serif and DejaVu Sans Mono, regular weight only, with about 340 characters each.
- **Q2.** "Height" means the height of a capital letter in mm. A new text starts at 10 mm in DejaVu Sans, then with the last answers given in the visit.
- **Q3.** One line per text, spaced as the font says, with no kerning.
- **Q4.** The text is asked for in a question and then placed by one click. The angle is typed in the question; there is no handle to turn it.
- **Q5.** There is one ring item, "Text": with a text selected it opens that text again. A "T" button beside a selected text does the same.
- **Q6.** Extruded letters follow a change in reading order (the second figure of the old text becomes the second of the new). A change that would leave a step without its figure is refused. New letters are not extruded automatically.
- **Q7.** A text's lines cannot be moved by hand, taken apart or deleted one by one. Delete takes the whole text, and moving, turning or scaling a letter as a sketch figure takes the whole text.
- **Q8.** A round face is refused in words, even when a plane lies behind it.
- **Q9.** The limits are 0.5 to 2000 mm and 120 characters; they and the starting values are in settings.text.
- **Q10.** No default key.
- **Q11.** The text's position is kept in the plane's own coordinates, at the left end of the base line.
- **Q12.** The app holds font outlines as data files made by a tool, instead of shipping .ttf files and a font library.
- **Q13.** The icon is a capital T. The on-screen words are "Text", "Edit text", "Height (mm)", "Angle (degrees)", "Place", "Where it is", "Where I click next" and "Delete text".

*After review:*

- **Q14.** In a plate with the letters as holes, making the text shorter is not refused. The holes of the letters that are gone come out of the plate (it is whole there) and the bar says "no longer cut out". An extruded letter that would be left with no figure is still refused, as before. The alternative is to refuse the plate too and ask for the step to be deleted first.
- **Q15.** When a change is kept and run() said something about it (a later step that cannot be made now, a constraint that holds nothing), that message is shown instead of the tool's own "Text changed" or "The letters are selected..." words. The letters are still selected.
- **Q16.** A hole drawn by hand inside an extruded letter is kept as that letter's hole when the font or words change. Before, it was silently dropped.
- **Q17.** The new on-screen words: "Text: that could not be done, and nothing was changed"; "One new figure is not in those steps yet: select it and use Push pull"; "One letter that is gone is no longer cut out".

## R. Game mode lesson in the tutorial

- **R1.** What passes the section: a flight in which the view was flown, then ended. A tap of Space does not pass it. Someone who already flies with the keys never sees it. Looking around is asked for on the way but is not required to pass.
- **R2.** Looking and flying are counted afresh each flight: let Space go early and the section starts again at "hold Space".
- **R3.** Touch and pen get no game mode steps, only the one honest sentence in the last step.
- **R4.** The last step carries four things in one tag (how it ends, D as Dimension, the Toggle setting, touch). It is the longest sentence in the guide and could be split into more steps.
- **R5.** A trackpad's "Look around" teaches the arrow keys first and says many laptops switch the trackpad off while a key is down.
- **R6.** A key held down no longer counts as "hands busy" for the guide. This applies to every lesson; without it no tag could appear while Space is held.
- **R7.** The undo/redo icon under a key picture is now drawn only for Ctrl + Z and Ctrl + Y. Before, the "Press Esc" picture also had an undo arrow under it.
- **R8.** The thresholds: turning counts after 40 px of pointer travel (the existing `scrollPx`, arrow keys on the same scale); flying after 0.4 s.
- **R9.** All the step names, titles and sentences are mine.

*After review:*

- **R10.** Someone who already flies is now shown the section once. They go through it in a few seconds or put it away with the x. The other lessons are passed by doing the thing whether shown or not; this section now differs from them on purpose, so nobody misses what D is outside game mode or where Hold and Toggle are set.
- **R11.** Looking around is now needed to pass, because the Fly step comes only after the Look step and flying counts only on the Fly step.
- **R12.** Step 1 is now the long tag: five sentences (begin, end, the Hold or Toggle setting, the touch screen). If that is too much, the setting and the touch screen sentence are the ones to drop or to give a step of their own.
- **R13.** The D and Dimension sentence sits on the Fly step, beside the flying keys.
- **R14.** Someone who lets Space go before the Fly step has shown starts again at "Hold the Space bar down" and does not pass.

## S. The record of in_2704


Choices of mine for the owner to confirm:

- **S1.** The right-click menu on a History row is written as not settled and not to be built. "F3 sure" covered the item as a whole, but in_2704 speaks only of suppress and reorder and gives the right button to the drag.
- **S2.** The Hole entry is renamed to dec_feature_fastener_tool. The dark-theme entry keeps its id, dec_feature_dark_theme, though its subject is now one place for colours.
- **S3.** Fastener tool: I listed the typed values (clearance diameter, pilot or tap drill, thread diameter and pitch, depth, counterbore, countersink). I also wrote that a typed value is kept and the default is only offered again. Holes on a round face (boss top, flange) are counted as part of "polishing".
- **S4.** Assembly aids, my sorting against "not overlap":
     - Overlaps Align, so not added: alignment offers when two bodies are selected.
     - To build: a mates list, Isolate, inserting a file placed by a click, an exploded view.
     - Outside the accepted part: repeats that carry their mates, because they rest on the open q_body_constraints.
     - The menu these extend is the ring group now called Move.
- **S5.** Feature repeat: the first build is a feature that is one extrude; a feature repeated with its rounds waits on q_copies_linked_or_independent.
- **S6.** Projection tool: I read "reference line" as one that follows the body and cannot be dragged, and "real line" as an independent copy. What is projected (whole silhouette, picked faces or picked edges) is left open.
- **S7.** A face finds its step: until the owner says otherwise, the lit row is only shown and Delete acts as it does today.
- **S8.** One place for colours: the look must not change; whether sizes, radii, line widths and fonts move in the same pass is left open, colours first.
- **S9.** Shortcuts under Settings: read as the Shortcuts row leaving the "..." list, with the keys reached through Settings only. That row was added at the owner's word in in_2691.
- **S10.** Cross section planes: the note on what a sheet already has (a "does not cut" type, a face to sketch on) is from the record, not from the code or a page.
- **S11.** Plus and minus on the bodies: recorded as changing "the first body chosen stays, the others are used up" for whichever tools it is applied to. Which tools ask and what each sign starts as are left to the owner.
- **S12.** Through cut, left unsettled: what happens to a cut that no longer reaches the body after an edit, and whether the History row says the cut is being kept through.

## T. The record of in_2705 to in_2707

- **T1.** **Which choices "9 all fine" covers.** The C1 to C16 list is not in the record, and the second-pass report lists far more than sixteen choices. I wrote that the second pass's choices are read as standing and his to change, and that the record cannot say line by line which were among the sixteen. The owner or the orchestrator should confirm that reading, or supply the list.
- **T2.** **Standard view order.** Front, back, left, right, top, bottom, isometric for digits 1 to 7 is recorded "as the point was put". It comes from the task text; the owner's words name no views.
- **T3.** **The alignment label.** I recorded only that the section is not renamed Assembly. The entry had said the ring's group is labelled Move in the app, so I added that whether the label should read Alignment is to be asked, not assumed.
- **T4.** **Boolean bubbles.** "Starts at minus, a click turns it to plus and keeps that body" and "Add asks nothing" follow the note under in_2705, not the owner's quote. How a kept body is stored, and what Intersect keeps of a plus body, are left to the build.
- **T5.** **Key binding families.** Left as not said: what Cancel does, whether a family holds only keys or also mouse and wheel, how it sits beside "Start from a preset", and renaming or deleting a saved family.
- **T6.** **Game mode lesson.** Its steps, wording and the touch or trackpad form are left as not said.
- **T7.** **Scale.** Which fixed points are offered, the default, and which length the typed size means are left to the build.
- **T8.** **Two new entries, not sections.** I made them separate entries with origin human, because dec_learn_guide is provisional and cannot carry an accepted decision.
- **T9.** **Fusion's wheel.** Recorded as the owner's choice, with a line that it does not make the unchecked fact about Fusion's installed direction checked.
