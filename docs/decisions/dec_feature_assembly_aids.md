---
id: dec_feature_assembly_aids
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_2689, in_2703, in_2704, in_2705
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
- *Insert file:* the import question with "Where I click next" chosen; the file is held until the next click, and stands on the point clicked, on a face or on the ground plane (the import step's floor placement and a shift; STEP, BREP and the mesh files). Esc lets the file go.
- *Exploded view:* the shown bodies drawn moved straight out from the middle of them all; one slider on a bar and a cross (or Esc, or the same item, then reading Assembled view) to go back. The model is not changed and nothing is saved; while it is on the view is for looking only (turning, zooming, the View choices), and a click says so (`explode.ts`, `ui/explodebar.ts`).
- *Screw in:* a screw (made by the Fastener tool or Add part) and a face inside a hole the Fastener tool cut, of the same size, selected together: the bottom line offers "Put the screw in the hole" and the ring's item is enabled; chosen, the screw is turned and moved so that its seat is on the hole's (flush with the face, or on the floor of a counterbore), as steps named "Screw M4 into its hole". A different size, or a head the hole does not take, is not offered and the reason is said (`screwin.ts`; the screw and the hole are known by what their steps now keep, `operation/fasteners.ts` `screwOfStep`, `holeOfStep`).

**Not built.**
- *Repeats that carry their mates:* wait for `q_body_constraints` (open), as above.
- *Insert:* a drawing (SVG, DXF) and a dropped file are not placed by a click; nothing follows the pointer before the click.
- *Exploded view:* no stages, no saved exploded states, no moving one body by hand, not along the axes of fasteners or mates; sketches and the marks of bodies stay at their true places.
- *Screw in:* nuts and washers; a check of the screw's length against the hole or of a hole already filled; a mate made with it (the screw is placed, not held). A screw made before today keeps no record of what it is and is not recognised (a hole made before today is, by its name in History).
- *Mates:* no list under each body; a row lights its bodies when chosen, not on hover.

**The AI's own choices, for the owner to confirm or correct (none is the owner's decision).**
- The five items sit flat at the end of the Move group, after Glue; no sub-menu. The words: "Mates", "Isolate" / "Exit isolate", "Exploded view" / "Assembled view", "Insert file", "Screw in".
- The mates list is the Constraints list, mates first (the first "not settled" point below, taken this way for now).
- Isolate is the hiding that exists, so it is undoable as hiding is and is kept with the file; which bodies Isolate hid is remembered only for the session (the second "not settled" point, taken this way for now).
- The exploded view is look-only; the slider runs from 0 to 2 times each body's distance from the middle and starts at 0.5 (`settings.assembly`).
- An inserted file stands on the clicked point, its middle over it; with "replace the model" chosen it is put on the XY plane instead.
- A countersunk screw goes only in a countersunk hole and a socket head screw in every other hole but a nut pocket; the head sits flush on the face, or on the floor of a counterbore.
- Screw and hole steps keep new numbers (`fastener`, `fsize`, `flen`, `fseat`; `hole`, `hsize`, `hseat`); files from before open as they did.

**Not settled.**
- Where the mates list is (the Constraints panel, or under each body), and whether Isolate is an undoable step as hiding is or only a state of the view: the section's questions, not answered.
- Which pieces come before a beta.

## Rationale

The assembly tester found the foundations (mates, hiding, import) but not the lists and words an assembly user looks for. The owner's condition keeps one way to each thing: a second tool for what Align, the motion tools or the Fastener tool already do would be clutter.
