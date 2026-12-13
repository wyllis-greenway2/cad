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

**Not settled.**
- Where the mates list is (the Constraints panel, or under each body), and whether Isolate is an undoable step as hiding is or only a state of the view: the section's questions, not answered.
- Which pieces come before a beta.

**Not built (2026-12-13).**

## Rationale

The assembly tester found the foundations (mates, hiding, import) but not the lists and words an assembly user looks for. The owner's condition keeps one way to each thing: a second tool for what Align, the motion tools or the Fastener tool already do would be clutter.
