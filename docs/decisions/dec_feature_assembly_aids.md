---
id: dec_feature_assembly_aids
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_2689, in_2703, in_2704, in_2705, in_3093, in_3094, in_3095, in_3103, in_3098, in_3100, in_3105, in_3111, in_3116, in_3892, in_3893, in_3899, in_3908, in_3904
date: 2026-12-13
depends_on:
  - dec_body_mates: the mates list shows that entry's mates; a change to what a mate is changes it
  - dec_hidden_bodies: isolate is that entry's hiding applied to every body but the selection
  - dec_body_alignment: the Align tool and its offers are what these aids must not repeat, and its menu is where they go
alternative_to:
---
# Assembly aids, where they do not overlap what exists, in the alignment menu

**Where it came from.** Proposed by the AI from the walkthrough of `in_2689` (section 13 of `docs/reviews/migrant_walkthrough_2026-12-12_features.md`, items F7 and F15 of the list put to the owner). `in_2703`: "F7 Sure but how many of these overlap with alignment tools and animate tools we already have?" and "F15 yes, the bolts may want to be associated in some way with our fastener cutting tool that cuts fastener holes and or puts fasteners in them." `in_2704`: "F7-F15 okay lets build any assembly stuff we need but not overlapp, it should probably just extend alignment/assembly tool menu we already have. Maybe we should rename that section assembly"

**Decided.**
- **The assembly aids are built where they do not overlap** the alignment, motion and fastener tools the app has. Where a tool that exists already does the thing, that tool is used or mended, and no second one is added.
- **They extend the menu the alignment tools are in** (the ring's group that holds Align, Play, Link joints, Pivot and Glue); they are not a new menu.
- **Bolts** are tied to the Fastener tool, which cuts the holes and puts fasteners in them (`dec_feature_fastener_tool`, `dec_parts_insert`); they are not a separate assembly tool.
- **The section keeps its name; it is not renamed Assembly** (`in_2705`: "4 no lets actually keep it alignment"). The rename was the owner's own maybe in `in_2704` ("Maybe we should rename that section assembly"), put back to him as point 4 of ten and turned down. Nothing on screen is renamed by this. (The owner's word for the section is alignment; this entry had the ring's group that holds Align labelled Move in the app. If the label should read Alignment, that is to be asked, not taken from this answer.)

**The pieces of the proposal, and how each stands against "not overlap" (the AI's sorting by reading the record, for the owner to correct):**
- *Alignment offers when two bodies are selected:* overlaps the Align tool, which makes the same offers once it is chosen. Not added as a second thing; whether Align's offers should also come without choosing Align is a question about Align.
- *A list of mates* (each with its two bodies, lit on hover, with Delete): nothing like it exists. To build.
- *Isolate* (hide the others, show all): hiding exists, isolate does not. To build, over the hiding that exists.
- *Insert a file as a body placed by a click:* import exists and lands where the file says. To build as an extension of import.
- *Exploded view:* nothing like it exists; it is large. To build after the ones above.
- *Repeats that carry their mates:* nothing like it exists; it is large and rests on how mates behave (`q_body_constraints`, open). Not part of what is accepted here until that is answered.

**Built (2026-12-13, third pass; checked by reading and `npm run typecheck` only, nothing run or seen in a page).** Five items at the end of the ring's Move group (the one that holds Align, Play, Link joints, Pivot and Glue; its label is not changed), each also a key action with no key:
- *Mates:* opens the Constraints list, where each mate's row now says its kind and its two bodies ("Concentric: Body 2 and Body 1", "Angle 30°: ...", "Coincident, 5 mm apart: ..."), in the word the ring's Constraints have for that kind; the row is renamed as a body's is, lights its two bodies when chosen, and has Delete (`panels.ts` `mateLabel`).
- *Isolate:* the selected bodies (or the bodies of the selected faces and edges) stay and every other shown body is hidden, by the hiding the app has (`dec_hidden_bodies`). The same item then reads Exit isolate and shows exactly the bodies it hid; the bottom line says "Isolated: N other bodies are hidden" with an Exit isolate button (`control/assembly.ts`).
- *Insert file:* the import question with "Where I click next" chosen; the file is held until the next click (the bottom line says that it waits, with Do not insert), and stands on the point clicked, on a face or on the ground plane (the import step's floor placement and a shift; STEP, BREP and the mesh files). Esc lets the file go.
- *Exploded view:* the shown bodies drawn moved straight out from the middle of them all; one slider on a bar and a cross (or Esc, or the same item, then reading Assembled view) to go back. The model is not changed and nothing is saved; while it is on the view is for looking only (turning, zooming, the View choices; not Undo), and a click says so (`explode.ts`, `ui/explodebar.ts`).
- *Screw in:* a screw (made by the Fastener tool or Add part) and a face inside a hole the Fastener tool cut, of the same size, selected together: the bottom line offers "Put the screw in the hole" and the ring's item is enabled; chosen, the screw is turned and moved so that its seat is on the hole's (flush with the face, or on the floor of a counterbore), as steps named "Screw M4 into its hole". A different size, or a head the hole does not take, is not offered and the reason is said (`screwin.ts`; the screw and the hole are known by what their steps now keep, `operation/fasteners.ts` `screwOfStep`, `holeOfStep`).

**After review (2026-12-13; checked by reading and `npm run typecheck` only, nothing run or seen in a page).** A reviewer read the first build and named seven defects. What was done about each:
- *The tests looked for the five items on the ring's first level, which holds only the groups,* and read the bottom line from the selection bar. Both were certain failures against correct code. The tests now open the ring's tree out and read the bottom line where it is (`Frame.notices`).
- *The Isolate line stood in the way of other lines.* While anything was isolated the bottom line said only "Isolated: ...", so a selected face was no longer offered "Edit the step that made this", and a cutting plane lost its "Stop cutting". The Isolate line now comes last: it shows only when the line has nothing else to say. Exit isolate is in the ring all the while. (The reviewer also said the screw-and-hole line could hide the face-to-step offer. It cannot: that offer is for exactly one face or edge selected, and the screw line needs two or more. Nothing was changed there.)
- *A hole wall was matched to the wrong hole.* The first build took the last hole cut on the face's axis, whichever body it was in: with two plates bolted together, each with its own hole, the top plate's wall could be read as the bottom plate's hole, and the outside of any round post on that axis was read as a hole. A hole's step does not record which body it cut, so the face now has to show it: it is the inside of something round (not the outside of a post, boss or shaft); it lies at or under the hole's mouth; and the mouth is on the body the face is on. Of several holes on one axis it is the one whose mouth is nearest above the face.
- *A screw or a hole was followed wrongly through later steps.* Moves and turns that carried no sketch with them were skipped, so the screw could be put beside or askew of the hole and the app said "the screw is in the hole". Every move and turn of the body is now followed. Where the place cannot be told (a turn about a point that was not recorded, or a scale, after which the screw or hole is no longer its size) nothing is offered and the reason is said in the ring and when Screw in is pressed, as feature repeat says it.
- *A file waiting for its click was invisible and outlived its moment.* It now shows on the bottom line for as long as it waits ("part.step waits for its place: click a face of a body, or the ground") with a **Do not insert** button (Esc does the same; the button is for a screen with no keys). It is let go, and that is said, when another tool or operation begins, when the Fastener panel or a dialog tool is opened, and when the project is changed. Insert file is refused with the reason while a tool, a sketch or the Fastener panel is open.
- *The exploded view was look-only in one direction.* It is now refused, with the reason, while the Fastener panel is open or a file waits for its click; while it is on, the Fastener panel does not open, the hole and file clicks are not taken, and nothing is imported (⋯ list, key or dropped file). Undo and Redo no longer work while it is on: they change the model. (The reviewer named Add part in the ⋯ list; the app has no such row, parts are added from the Fastener panel, which is covered.)

**Not built.**
- *Screw in, after review:* a round hole of another body that lies on the hole's axis, under its mouth, inside a body whose box holds the mouth is still taken for the hole (not met in an ordinary joint; a washer in a counterbore and a nut under a plate are told apart). The file-waiting line and the page's refusals are in `main.ts`, which no unit test reaches: they are checked by reading only.
- *Repeats that carry their mates:* wait for `q_body_constraints` (open), as above.
- *Insert:* a drawing (SVG, DXF) and a dropped file are not placed by a click; nothing follows the pointer before the click.
- *Exploded view:* no stages, not along the axes of fasteners or mates; sketches and the marks of bodies stay at their true places.
- *Screw in:* nuts and washers; a check of the screw's length against the hole or of a hole already filled; a mate made with it (the screw is placed, not held). A screw made before today keeps no record of what it is and is not recognised (a hole made before today is, by its name in History).
- *Mates:* no list under each body; a row lights its bodies when chosen, not on hover.

**The AI's own choices, for the owner to confirm or correct (none is the owner's decision).**
- The five items sit flat at the end of the Move group, after Glue; no sub-menu. The words: "Mates", "Isolate" / "Exit isolate", "Exploded view" / "Assembled view", "Insert file", "Screw in".
- The mates list is the Constraints list, mates first (the first "not settled" point below, taken this way for now).
- Isolate is the hiding that exists, so it is undoable as hiding is and is kept with the file; which bodies Isolate hid is remembered only for the session (the second "not settled" point, taken this way for now).
- The exploded view is look-only; the slider runs from 0 to 2 times each body's distance from the middle and starts at 0.5 (`settings.assembly`).
- An inserted file stands on the clicked point, its middle over it; with "replace the model" chosen it is put on the XY plane instead.
- A countersunk screw goes only in a countersunk hole and a socket head screw in every other hole but a nut pocket; the head sits flush on the face, or on the floor of a counterbore.
- After review: the Isolate line gives way to every other line (the other choice: show Exit isolate as a second button beside them). A waiting file is let go when another tool begins, not kept for after it. The exploded view is refused while the Fastener panel is open, not opened by closing the panel for the user. Undo and Redo are refused in the exploded view. A hole is told to be of a body by its mouth lying on that body's box, within `settings.assembly.mouthTolMm` (0.05 mm).
- Screw and hole steps keep new numbers (`fastener`, `fsize`, `flen`, `fseat`; `hole`, `hsize`, `hseat`); files from before open as they did.

**Not settled.**
- Where the mates list is (the Constraints panel, or under each body), and whether Isolate is an undoable step as hiding is or only a state of the view: the section's questions, not answered.
- Which pieces come before a beta.

## Rationale

The assembly tester found the foundations (mates, hiding, import) but not the lists and words an assembly user looks for. The owner's condition keeps one way to each thing: a second tool for what Align, the motion tools or the Fastener tool already do would be clutter.

## Isolate and the exploded view, changed (`in_3093`)
This replaces what is said above about where these two are and about the Isolate line. **Ring:** both are in the **View** group, after Hide body. **Isolate** is also a button of the bottom bar beside Hide, when whole bodies are selected and there are others in view. **While isolated** a breathing **Exit Isolation** button stands at the bottom of the page whatever else is open, and on the row of each body in view in the History and Bodies lists (`ui/isolatebutton.ts`). The bottom line's "Isolated: ..." words and the bar's cross are gone. An operation whose step is already made is put away first, its step kept.
**Why both were slow:** the view was painted with the bodies' colours at every frame, with no check that anything had changed, and painting builds the hidden bodies' and the moved bodies' meshes again (`ui/view.ts` `setBodyColors`).

**Isolate is for whole bodies only (`in_3095`),** one or many; a selected face or edge offers nothing. Its bar button is a button of its own with the word on it (`ui/isolatebutton.ts`), not one of the bottom line's icons, so no message there takes it away.

## A body no longer passes another (`in_3098`)
The owner saw two discs fly past the plate that stood outside them. Each body moved by its box's middle, and an L-shaped bracket's middle is past the discs beside its upright. Now, along each axis, the bodies' meshes are looked through and one that lies wholly before another keeps counting as before it (`explodePlaces`); where the box middles already agree, nothing changes. Bodies that reach round one another keep their box middles. The way it is judged (a grid of 96 cells, at most one cell in ten the other way, the two giving way equally) is the AI's choice, not seen by the owner. Read and typechecked only.

**Isolate froze with many bodies (`in_3100`):** the list of hidden bodies was made again for every face and edge asked about, at every move of the pointer. Asking about one body no longer makes the list; the hidden and exploded pictures are worked out in one pass over the bodies.

## Exit Exploded View (`in_3103`)

While the view is exploded a breathing **Exit Exploded View** button stands at the bottom of the page, as Exit Isolation does. The bar's cross and Esc stay. Read and typechecked only.

## Parts moved by hand in the exploded view (`in_3111`)

This replaces the saved views and the free drag built just before it. **The owner's:** the exploded view is for viewing only; a clicked part is moved with the regular mover orb; there are no saved views; where things were last left is remembered; a Reset takes the hand moves off the automatic explode.

**The AI's choices, told to the owner before the build:** the Move tool's arrows and ball, no turn rings; a drag anywhere else turns the view; what is dragged is kept for each unit of the slider, and below 0.1 nothing is moved; the slider's place and the moves are written in the project file (`explodes`), beside the model, so Undo does not reach them.

Checked once in a headless browser on the owner's assembly (mouse, not touch): a click, the Z arrow, the ball, a drag of empty space, Reset, and reopening the kept copy.

## Undo in the exploded view (`in_3116`)

Ctrl+Z and Ctrl+Y step through where the bodies have been placed (drags and Reset) since the view was opened. The model's history is not touched while the view is open.

## Applying the explosion, and Reassemble (`in_3892`, `in_3893`; tried once in a browser, `in_3899`)

**The owner's:** the exploded view offers to really move the parts to where it draws them; the parts belong to that explosion step; later they are all moved back by the same amounts; a part moved on its own since then will not mate again, and the person is warned. Nothing special beyond a bulk move and its opposite.

**Built.** **Apply** on the exploded view's bar makes one History row, **Explode** (an ordinary Move step for each body moved, tagged; `operation/explosion.ts`, `interaction/explosion.ts`), and leaves the view. All editing then works on the model as it is. A **Reassemble** button stays at the bottom and makes one row of the opposite moves. Sketches on a body's faces go with it, as with any move. The view-only exploded view is unchanged; what is said above (the model is not changed) holds until Apply.

**The AI's choices, listed to the owner before the build:**
- While bodies are apart, standing mates are neither solved nor put back, and nothing is called untrue.
- Glue and hard bodies do not act on the two moves.
- A body made while apart (a piece cut off) goes back with the body in whose place it lies (the box kept at Apply); else it stays, and that is said.
- The Explode and Reassemble rows cannot be taken out or suppressed while steps follow them, have no numbers to edit, and no step is dragged past them.
- A body moved or turned alone while apart: said in the bottom line. For a move it offers **Just making room**, which makes Reassemble take that move back too; a turn has no such offer.
- One explosion at a time.

**Not covered:** screws through two parts cannot be made while apart; Connect on unlike faces places the joint by its own centring, not by where the parts will be; exports and drawings made while apart show the parts apart.

**Tried in a browser (`in_3899`).** A scripted page on a made-up model (a standing mate, a screwed-in screw, a pocket on a face): Apply, Reassemble, the lone-move warning (the real Move tool too), Just making room, a split while apart, the refusal to delete Explode, undo, redo and reopening behaved. **Found, and mended (`in_3904`, tried in a browser, `in_3908`):** after a lone move that is not counted, the standing mate was put back only at the next unrelated change. Reassemble now puts the standing mates back itself, in the same step of Undo. Its Move steps then stand after the Reassemble row, so they are taken out before that row can be.
