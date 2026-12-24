# Missing features found by the walkthrough of 2026-12-12: proposals, not code

The AI's proposals (`in_2689`), none approved. Nothing here is built and nothing in `app/` was changed to write it. Each section is one feature; findings that are the same feature are joined. The findings are those on the track "missing feature" in `migrant_walkthrough_2026-12-12.md` ("## Missing features") and what `migrant_walkthrough_2026-12-12_mends.md` left under "Deferred" for that reason.

**How sure.** "Read" means I opened the file and saw it on 2026-12-13. "Per the walkthrough" means the walkthrough's reader of the code said it and I did not open that place again. Nothing was run: no page, no test. Sizes are S (hours, one or two files), M (a session or two, several files, no engine change), L (engine, compiler or file format, or many files, and it needs a testing session before it can be called done). The sizes are estimates from reading and could be wrong by one step either way.

**The record.** Every feature below has a `docs/decisions` entry: an existing one where the record already speaks of it (named in the section), or a new `dec_feature_<name>` entry, `provisional`, `ai-unreviewed`, that only points here. A provisional entry is not a go-ahead (`CLAUDE.md` rules 3 and 9): each waits for the owner.

**Not in this file, because the owner has already answered them and they wait only to be built:** the game mode rework (`dec_game_mode_hold_space`), parameter names typed into a new operation (question 12 a, with that rework), the detailed display with History rows carrying amounts (`dec_detailed_display`), the Boolean icons (`dec_boolean_icons`), the first-setup presets (`dec_first_setup_presets`) and the auto-constraint toggles (`dec_auto_constraint_toggles`). **Not proposed, by the owner's answer 14 (`in_2692`):** a "New body" choice on extrude; an extrude joins and cuts by the rule the owner stated, and no join notice.

**Against the owner's "Must" list.** `docs/rebuild/production_readiness.md` section A puts as Must: hole, hollow, revolve, mirror and pattern of a body, the three booleans, equal and concentric, polygon, named parameters, edit an earlier step, measuring, a bodies list. All of those exist in `app/` in some form. What the walkthrough found missing sits inside two of them, **hole** (sections 1 and 4) and **pattern** (section 5), and next to a third, **edit an earlier step** (sections 2 and 3). The rest of this file is beyond that Must list; `q_scope_real_cad` (open) already asks which of the "real CAD" features come first, and sections 8 to 11 and 13 are answers it is waiting for.

## Contents and suggested order

| Order | Section | Feature | Size of the smallest useful version | Entry |
|---|---|---|---|---|
| 1 | 1 | A cut that goes right through, and stays through | M, then L | `dec_feature_through_cut` (new) |
| 2 | 2 | A face finds the step that made it | S | `dec_feature_face_to_step` (new) |
| 3 | 3 | History rows: a right-click menu (then reorder, suppress) | S, then L and L | `dec_feature_history_rows` (new) |
| 4 | 6 | Construction geometry in a sketch | M | `dec_feature_construction_geometry` (new) |
| 5 | 4 | A Hole command with a free diameter, and holes on a round face | M | `dec_feature_hole_command` (new) |
| 6 | 12, 14, 15 | Three small ones: Scale from a base point to a size; Subtract keeping its cutters; overlap said after a move | S to M each | `dec_scale_axes`, `dec_boolean_cut` (existing); `dec_feature_overlap_notice` (new) |
| 7 | 13 | Assembly aids, the cheap half (bubbles for two bodies, a mates list, isolate) | S to M | `dec_feature_assembly_aids` (new) |
| 8 | 5 | Repeat or mirror one feature (a hole, a boss) | L | `dec_feature_feature_repeat` (new) |
| 9 | 8, 9 | Driven dimensions; body edges projected into a sketch | M each | `dec_feature_driven_dimensions`, `dec_feature_project_edges` (new) |
| 10 | 7 | Reference planes at an angle or through three points, an axis, a point | M to L | `q_sketch_planes` (existing, open) and `dec_feature_reference_geometry` (new) |
| 11 | 11 | Ready-made box and cylinder | S to M | `dec_feature_primitives` (new) |
| 12 | 16 | Dark theme | M to L | `dec_feature_dark_theme` (new) |
| 13 | 10 | Tolerances on dimensions, decimals shown | S (decimals), L (tolerances) | `dec_feature_tolerances_decimals` (new) |
| 14 | 11 | Text | L | `dec_feature_text` (new) |
| 15 | 13 | Assembly aids, the costly half (insert component, exploded view, bolts, patterns of mated parts) | L each | `dec_feature_assembly_aids`, `dec_parts_insert`, `q_body_constraints` |

**Why this order.**

1. **Silent wrong models first.** A through hole that turns into a blind pocket when the plate is made thicker, with nothing said, was met by two testers (SolidWorks, late-change) and is the only finding here where the model becomes wrong without the user doing anything wrong. The kernel already has the arithmetic for a face push (read: `interpreter.mjs` near line 1202). The cheap half (say so when it happens) can ship before the true through end.
2. **Then what is nearly all there.** A face lighting its History row and a right-click menu on a row are wiring of functions that exist (`faceEdit`, `litStep`, `stepSel`, `doStepPencil`, `ui/menu.ts`). Three testers looked for them. They cost hours and change how the History reads to anyone from a feature-tree program.
3. **Then the two that change what a sketch or a hole can be.** Construction geometry adds a saved flag to drawn parts, so it is cheapest before more files exist, and it is the usual way to centre things. The Hole command reuses the fastener panel and also gives a bolt circle, which takes much of the pressure off feature repeat.
4. **Small independent ones** (scale, subtract, overlap, assembly basics) can be done in any gap; none blocks another.
5. **Feature repeat is late on purpose.** It is the largest, it runs into the same wall `q_copies_linked_or_independent` found (the compiler works on one running shape), and that question is still open. Building it before the owner answers that would be building against an open question.
6. **Reorder and suppress are last of the History work** because `dec_history_navigation` (accepted) says in its rationale why a suppressed-step view was not given; they need the owner to reopen that, not an AI to build past it (rule 4).
7. **Text, exploded view, tolerances, insert component** are each a project of their own and no tester was stopped by lacking them; they are answers to `q_scope_real_cad`.

Sections 1 and 3 touch what everything shares (the engine; the History). Any build of them should be followed by a testing session the owner asks for.

---

## 1. A cut that goes right through, and stays through

Findings: `sw-no-through-all`, `change-no-through-all-hole-goes-blind-when-boss-grows`, the extents part of `precise-missing-reference-and-extents`; and the same kind of silence in `change-cuts-that-fall-off-the-part-are-silent`.

**What users of other programs expect.** Every history-based program gives a cut an end condition: a typed depth (blind), *Through all*, *To next*, *To a chosen face*. A hole meant to go through is made "through all" so that it stays through when the part is made thicker. They also expect a warning mark on a feature that no longer cuts anything.

**What the app has today.**
- A sketch-driven cut has a typed depth and a "both ways" toggle (`cut:both` in `app/src/interaction/bar.ts`, `control/modal.ts`; `both` read in `app/src/compiler/graph.ts` line 295; `dec_cut_tools`). No through end. Read.
- A **face pushed** in as far as the far side or past it goes right through: the kernel works out `deepest` along the normal from the body's bounds and makes the prism stand a little beyond (`app/src/compiler/kernel/occt/interpreter.mjs` lines 1196 to 1206, `in_2071`). Read. This is the arithmetic a through cut needs, in the place where it is not yet used for a sketch's cut.
- The **Fastener hole panel** has a depth where "empty goes right through" (`app/src/ui/holepanel.ts`). Read.
- A typed negative on a face that would go right through is refused in words (`operations.ts` near line 902, `in_2692`). That rule is about a face pull, not about a sketch's cut.
- Nothing notes a cut that used to reach the far side and no longer does, or a cut that meets no body. Per the walkthrough and the mends file.

**Smallest useful version.** Two steps, the first useful alone:
- (a) **Say it.** After a replay, a cut step whose result differs in kind from before (it broke through and now does not; or it removes nothing) gets a note on its History row and one line in the message bar. No new end condition.
- (b) **Through.** A second icon beside `cut:both` on the bar, "Through", which sets a flag on the step. The step then has no depth of its own; it is as long as the body is along its direction.

*To next* and *To a chosen face* are left out of the smallest version (see the questions).

**Pieces.**
| Piece | Size |
|---|---|
| (a) The kernel reports, for an extrude in cut mode, whether the tool's far end came out of the body and whether anything was removed; `compile.ts` carries it to the step; the History row and the message read it | L (engine and compiler; the wording is S) |
| (b1) A step parameter (`through: 1`), the bar icon and its handler in `control/modal.ts`; an empty depth meaning the same is optional | S |
| (b2) `graph.ts` passes it; the kernel extrude in cut mode makes the tool as long as the target's extent along the direction plus a margin (the `deepest` arithmetic) | M in the engine, and it needs a testing session |
| (b3) The cut's ghost (`cutghost.ts`) and the History label ("Cut through") read the flag; the number box shows "through" and not a depth | S to M |
| (b4) "Both ways" with "Through" = through in both directions | S once b2 exists |

**What it touches.** Engine: yes (the extrude op, and for (a) what the kernel reports back). File format: one new optional step parameter; old files open unchanged, a new file in an old build would read the cut as its stored depth, so a depth should still be stored as the fallback. History: the row's label and a note.

**Decisions it bears on.** `dec_cut_tools` (accepted: both ways, the ghost tool), `dec_extrude_cut_or_add_rule` and the owner's rule in `in_2692` (a first extrude that hits another body turns to cutting it: a through cut must say which bodies it goes through), `dec_keys_and_pushthrough_2026_12_12` (what a push through means for a face), `dec_typed_numbers_are_read` (a field showing "through" is a number box that holds a word), `prin_never_box_in`.

**Questions for the owner.**
1. Through **which bodies**: only the body the sketch is on, or every body in the tool's way (the Fastener panel's hint distinguishes "this body" from "right through everything")?
2. Is "Through" an icon on the bar, an empty depth box as in the hole panel, or both?
3. For (a): only say it, or also mark the row as needing attention the way a failed step is marked? And should a cut that now removes nothing be a warning or a refusal of the edit that caused it?
4. Are *To next* and *To a chosen face* wanted at all, or is Through enough?

Entry: `dec_feature_through_cut` (new).

## 2. A face finds the step that made it

Finding: `change-clicked-face-does-not-find-its-feature`.

**What users expect.** Click a face in the model and the feature that made it lights in the tree (and the tree scrolls to it); right click offers "Edit feature" and "Edit sketch". It is how a person finds their way in a model they did not build yesterday.

**What the app has today.** The other direction works: choosing a row selects the step's parts (`stepSel`, `partsOfStep` in `app/src/interaction/control/modal.ts`; `litStep` in `frame.ts` line 499). Read. `faceEdit(scene, ref)` maps a face to its step for pulling (`dec_face_edit_by_step`, accepted), and `doStepPencil` reopens a step. From a face to its row: nothing. Per the walkthrough, faces of some cuts have no step named by `faceEdit`.

**Smallest useful version.** With the History list open, selecting one face or edge of a body lights the row of the step that made it and scrolls it into view. With the list closed, the ring (or the bar) for a selected face has "Edit the step that made this".

**Pieces.**
| Piece | Size |
|---|---|
| In the controller: when the selection becomes one body face or edge, set `stepSel` from `faceEdit(...).step`, falling back to the step of the body | S |
| `ui/panel.ts`: scroll a newly lit row into view | S |
| A ring or bar item "Edit the step that made this" calling `doStepPencil` | S |
| Faces of cuts that `faceEdit` does not name: find the step through the stable names (`dec_stable_reference_mechanism`) | M, and may not be needed at first |

**What it touches.** Engine: no. File format: no. History: the list's lit row only; `stepSel` today also means "Delete takes this step" (`modal.ts` line 1148, read), which is the one risk: see question 1.

**Decisions it bears on.** `dec_face_edit_by_step`, `dec_history_navigation`, `dec_step_reopen`, `dec_history_inspect_2026_12_12`.

**Questions for the owner.**
1. With a row lit from a face click and the History list open, Delete today would delete the lit **step**. Should a row lit this way be only shown (a lighter mark), so Delete still acts on the face's body as it does now?
2. Should the lit row also show when the list is closed (for example the step's name in the message bar)?

Entry: `dec_feature_face_to_step` (new).

## 3. History rows: a right-click menu, then reorder and suppress

Findings: `f360-timeline-habits`, `change-no-reorder-suppress-or-row-menu`, `sw-history-rows-ignore-tree-habits`; and `history-missing-reorder-suppress` of the walkthrough of 2026-12-11.

**What users expect.** Right click a feature: Edit, Edit sketch, Rename, Suppress, Delete, Roll to here. Drag a feature up or down to reorder it. Suppress to switch a feature off without deleting it. Double click to edit (in Fusion 360 and SolidWorks; a slow second click renames).

**What the app has today.** Rows with an eye, a pencil (edit), a bin, a rename on double click, a bar that is dragged to roll back, insert at the cursor (`dec_insert_step`), and failed steps kept and named (`operation/history.ts`: `remake`, `insertExec`, read). No `contextmenu` handler on rows (`ui/panel.ts`; `panelkit.ts` only stops the event, read). No function that moves a command. No suppress flag: `Step` has none (`operation/scene.ts` line 47, read). The no-op rename the same finding reported is already mended (`panel.ts` line 164, read).

`dec_history_navigation` (accepted) chose the cursor on purpose and says a view "with later steps suppressed while keeping their numbers would need the later steps to be left out of the drawing, the picking and the sketches they used up, in every part of the program that reads the list of steps". That is about a suppressed *tail*; suppressing one step in the middle is the same difficulty in a smaller place. It is the reason this is split in three.

**Smallest useful version.** The **row menu only**: right click (and long press) on a row opens `ui/menu.ts` with Edit, Edit sketch (where the step has one), Rename, Roll to here, Delete. Every item calls something that exists.

**Pieces.**
| Piece | Size |
|---|---|
| Row menu on `contextmenu` and long press, items wired to `doStepPencil`, rename, `stepGo`, the bin's action | S |
| Double click on a row edits, rename moves to the menu and F2 (only if the owner says so) | S |
| **Suppress**: a flag on the step that `compiler/graph.ts` skips; a command to set it (undoable); an icon and a faded row; later steps that named what the suppressed step made fail in words as failed steps do now | L (compiler; every reader of the step list that assumes a step made its parts; needs a testing session) |
| **Reorder**: a History function that moves one command and calls `remake()` on the tail, keeping failures as `insertExec` does; row drag in `panel.ts`; refusing a move that puts a step before what it needs, in words | L (the history is a command list, not a step list: one "feature" may be several commands, a sketch and its extrude; that mapping is the hard part) |

**What it touches.** Engine: no for the menu; the compiler for suppress. File format: suppress adds a field on a step or a new command type (old builds would ignore the field and show the step, which is wrong but not corrupt); reorder changes only the order of commands. History: all of it; reorder and suppress change `operation/history.ts`, which undo, redo, insert and open all go through.

**Decisions it bears on.** `dec_history_navigation` and `prin_history_additive` (accepted; reorder is the first operation that would rewrite the command list other than insert), `dec_insert_step`, `dec_step_reopen`, `dec_sketch_belongs_to_step`, `dec_detailed_display`, `dec_stable_references` (a reordered step finds its faces by name or fails).

**Questions for the owner.**
1. Is the row menu wanted, with those five items?
2. Double click on a row: rename as now, or edit (rename to the menu and F2)?
3. A typed number while a row is lit: to that step's number, or as now to the body (`sw-history-rows-ignore-tree-habits`)? `dec_typed_number_goes_where_it_is_aimed` is the entry it would change.
4. Suppress: wanted? It asks for `dec_history_navigation`'s reasoning to be reopened by the owner.
5. Reorder: wanted? If yes, is "drag a row" enough, or also "Move up / Move down" in the menu (which is easier to make safe)?

One thing the walkthrough could not establish by reading: a double click off the name starting a "New sketch" on the ground plane. It needs a replay in a page with the event target logged, in a check the owner authorises; it is a defect, not part of this feature.

Entry: `dec_feature_history_rows` (new).

## 4. A Hole command with a free diameter, and holes on a round face

Findings: `f360-no-hole-command`, `onshape-no-hole-pattern-fastener-refuses-round-face` (its first half; the pattern half is section 5).

**What users expect.** Press H or pick Hole, click a face (or sketch points), type a diameter and a depth or "through", optionally counterbore, countersink or a thread. Any diameter, not only screw sizes. It works on any flat face, including the round top of a boss and a ring-shaped flange face.

**What the app has today.** The Fastener tool (Shape > Fabricate; `app/src/interaction/addpart.ts`, `ui/holepanel.ts`, `holerows.ts`, `holepreview.ts`, `holemove.ts`; `dec_parts_fastener_pilot`, `dec_parts_tool`, accepted). It makes clearance, tapped, counterbored and countersunk holes in rows that follow a face's outline, sizes M3 to M8 only (`FASTENER_SIZES`, `operation/fasteners.ts` line 15, read), with a "Drill to" field and a depth where empty is through (read). It refuses a face whose edges are whole circles, because `readFaceOutline` keeps only lines with two different ends (`operation/pathmaps.ts` line 85, `p.a !== p.b`, read): a boss top and a ring-shaped face give "the face has no straight or curved edges to follow". H does nothing. A plain hole can be made as a circle and a cut, which is what the testers fell back to.

**Smallest useful version.** Three pieces that each stand alone:
1. `readFaceOutline` accepts a closed circular edge as a loop. That alone lets the existing tool work on a boss top and gives a **bolt circle** on a flange, with the row code that exists.
2. A **Custom** size in the panel: a typed diameter, no thread, no matching fastener.
3. A **Hole** entry (and the H key) that opens the same panel on the picked face with one hole at the picked point.

**Pieces.**
| Piece | Size |
|---|---|
| A closed circle edge as an outline (two arcs) in `readFaceOutline`; rows along it | S to M (the row spacing rules along a closed round path want a read of `holerows.ts`) |
| "Custom" beside `FASTENER_SIZES` with a diameter field; the receiver kinds that need a thread table are hidden for it | M |
| Hole entry in the ring, the H key in `keymap.ts`, one hole at the picked point with its place editable by the existing `holemove.ts` | M |
| The refusal sentence of Round repeat naming where the Fastener tool is ("Shape > Fabricate > Fastener tool") | S |

**What it touches.** Engine: no (the kernel's hole making exists). File format: the custom size is a value the existing steps would carry; to be confirmed when read for the build. History: the hole's row; it is edited by the panel reopening, as now.

**Decisions it bears on.** `dec_parts_fastener_pilot`, `dec_parts_tool`, `dec_parts_tolerance` (fits for the listed sizes; a custom diameter has none), `dec_path_repeat` (rows along an outline), `dec_standard_terms` (is it "Hole"?), `dec_ui_conventions` (the H key), `dec_untouched_items_2026_12_12` (gaps-09: a hole wall refused by Repeat with a message).

**Questions for the owner.**
1. Is "Hole" a separate entry beside the Fastener tool, or the Fastener tool renamed and widened?
2. Is H free for it (with the game mode keys moving, `dec_game_mode_hold_space`)?
3. A custom hole's place: by the panel's offsets from the face's edges as fastener rows are, or by a sketch point, or both?

Entry: `dec_feature_hole_command` (new). The existing fastener entries are not duplicated.

## 5. Repeat or mirror one feature (a hole, a boss)

Findings: `f360-no-feature-pattern-mirror`, `change-no-feature-repeat-or-mirror-and-mirror-of-repeat-refused-with-id`, the pattern half of `onshape-no-hole-pattern-fastener-refuses-round-face`.

**What users expect.** Select a feature (a hole, a boss with its fillet), choose Pattern or Mirror, give a count and spacing or a plane. The copies are part of the same body, follow the seed when it is edited, and are one row in the tree with editable numbers.

**What the app has today.**
- Repeat of a **whole body** (linear, circular, path) and Mirror copy of a body: a `pattern` step (`compiler/graph.ts` line 508, read; `operation/repeat.ts` `placements`; `dec_repeat_parameters`, `dec_path_repeat` accepted; `dec_mirror_copy` provisional).
- Repeat and mirror of **sketch figures** (`PatternRecord` in `operation/repeat.ts`, read). So a hole can be repeated today by repeating its circle before the cut; that is the working route and nobody is told it.
- A sketch repeat has no History row; a mirror of repeated circles is refused (the wording was mended, the refusal stays).
- A round wall selected with Repeat is refused with a message (gaps-09, `dec_untouched_items_2026_12_12`); Mirror copy with a boss's face selected silently takes the whole body (unchanged, per the mends file).
- The compiler works on **one running shape**; a step reaches one body only through `params.body` (`q_copies_linked_or_independent`, "looked at, not built", `in_2688`). A feature repeat is "run these steps again somewhere else on the same body", which is the thing that entry found the compiler cannot do by addition.

**Smallest useful version.** Not the general feature. In order:
1. **Tell and show what exists (S).** When Repeat or Mirror is refused for a hole or a boss, say the working route ("repeat its circle in the sketch") and offer to open that sketch. List sketch repeats as rows under their sketch in History with a pencil that reopens them (`editPattern` exists, per the walkthrough). Give Mirror the same refusal as Repeat when a face of a boss is selected, instead of mirroring the body.
2. **Mirror of a repeat in a sketch (M).** Allow a pattern whose seeds are another pattern's copies.
3. **Repeat of a cut or boss by its tool (L).** For a feature that is one extrude (add or cut) from a sketch: a `pattern` step that names that step, and the compiler makes the extrude's tool body once, places copies of the tool by `placements()`, and adds or cuts them all. This covers holes, slots, pockets and bosses, not their rounds, and avoids replaying arbitrary steps.
4. **A feature with its rounds (L and more).** Replaying several steps at each place, with every face and edge they name mapped to the copy. This is the wall named above; not proposed until the owner has answered `q_copies_linked_or_independent`.

**Pieces.** As numbered above, with their sizes. Piece 3 in detail: a way to name the feature from a picked face (`faceEdit` / `figureBehindFace`, S); the step and its compile in `graph.ts` and the kernel (L); the bar with count and spacing, reusing the body repeat's (M); the History row (S); stable names for the copies' faces so later rounds and holes can refer to them (M to L, `dec_stable_reference_mechanism`).

**What it touches.** Engine and compiler: yes from piece 3. File format: a new mode of the `pattern` step (old builds would not know it; this is the kind of change `production_readiness.md` B3 asks a version rule for). History: a row, and for piece 1 new child rows under a sketch.

**Decisions it bears on.** `dec_repeat_parameters`, `dec_path_repeat`, `dec_mirror_copy` (provisional), `q_copies_linked_or_independent` (open), `dec_untouched_items_2026_12_12` (gaps-09), `dec_stable_reference_mechanism`, `dec_sketch_belongs_to_step` (a repeated circle consumed by a cut), `dec_face_edit_by_step` (pulling a face of a copy: the seed's step, or refused?).

**Questions for the owner.**
1. Is piece 1 (say the sketch route, show sketch repeats in History) wanted now, on its own?
2. Is "a feature is one extrude" (piece 3) a useful enough meaning of feature repeat, or is it not worth doing without the rounds?
3. Pulling a face of a copy: changes the seed and all copies, or is refused with words?
4. The answer to `q_copies_linked_or_independent` (linked or independent copies; do independent copies keep steps) decides piece 4.

Entry: `dec_feature_feature_repeat` (new).

## 6. Construction geometry in a sketch

Finding: `precise-no-construction-geometry`; `sketch-missing-tools` of the walkthrough of 2026-12-11 lists the construction toggle too.

**What users expect.** Any sketch line or circle can be switched to "construction" (dashed): it takes part in constraints and dimensions but is not part of the profile. Centre lines, a diagonal to centre a hole in a rectangle, a bolt-circle circle. Also: the midpoint of an edge can be picked, and Symmetric about a centre line.

**What the app has today.** No construction flag: `Line` and `Circle` in `app/src/operation/part.ts` have none (read; the only non-profile kinds are `cut` for a section's edge and `derived` for a body's round edge). A drawn line that crosses a profile splits it into regions. There are Midpoint, Coincident, Symmetric about a line, a midpoint snap while drawing (`hold.ts`), and body corners and edges as outside anchors for a sketch (`operation/anchors.ts`, `dec_no_sketch_isolation`). Per the walkthrough: Symmetric and Vertical between a centre and wall edges are not applied.

**Smallest useful version.** A toggle on a selected drawn line or circle ("Construction"), saved with the sketch, drawn dashed, left out of regions and so out of every extrude, revolve and export. Nothing else changes: the solver, snaps and constraints treat it as any other part.

**Pieces.**
| Piece | Size |
|---|---|
| A `construction` flag on drawn lines, arcs and circles in `operation/part.ts`, a command to set it (undoable), saved | S |
| `operation/loops.ts` and `regions.ts` leave such parts out of figures | M (regions is where the risk is: a line that used to split a face stops splitting it, and a step that used the split region must say so) |
| The dashed look (`ui/view`), the toggle in the Sketch ring or the bar, and its key | S to M |
| Export (SVG, DXF), Offset, sketch repeat and paste: skip, or carry the flag | M (several files) |
| Optional: the middle of a body edge as a pickable point; Symmetric about two lines | M, separate |

**What it touches.** Engine: no (the kernel sees regions only). File format: one optional field on a part; an old build opening a new file would treat the line as real and split the profile, so the file's version rule matters here. History: none, beyond the toggle being a command.

**Decisions it bears on.** `dec_normal_cad_sketches` (the staged plan for sketches), `dec_helpers_one_rule` (a helper is a constraint that nearly holds: construction parts must still offer helpers), `dec_no_sketch_isolation`, `dec_sketch_whole_after_extrude` and `dec_sketch_belongs_to_step` (what an extrude takes from a sketch), `dec_detailed_display`, `dec_standard_terms` ("Construction").

**Questions for the owner.**
1. Wanted? (It is the one sketch feature all four engineering testers' programs share.)
2. Toggling a line that an existing step's region depends on: refuse in words, or allow and let the step fail in words?
3. Are construction parts exported to DXF and SVG (as a separate layer or dashed), or left out?

Entry: `dec_feature_construction_geometry` (new).

## 7. Reference planes at an angle or through three points, an axis, a point

Finding: items 2 and 3 of `precise-missing-reference-and-extents`.

**What users expect.** Planes made from references: offset from a face, at an angle to a face about an edge, through three points, midway between two faces, tangent to a cylinder. A work axis (through two points, along a cylinder) to revolve or pattern about. A work point. All of them listed in the tree and following what they were made from.

**What the app has today.** The offset plane (the `offsetplane` button in `ui/toolchip.ts`; `Plane.from` in `operation/part.ts` so it follows the plane it was offset from, `in_2212`, read). Sketching on a face, whose plane follows the face by its lasting name (`dec_sketch_on_face_follows_body`). Section planes as generic sheets (`dec_sheet_planes`). The revolve's own axis and, since `dec_untouched_items_2026_12_12`, the world axes as a revolve axis. `q_sketch_planes` (open, `in_383`) already proposes an inserted plane placed freely with the Move and Rotate handles, which would give an angled plane **by hand**, not by reference.

**Smallest useful version.** Answer `q_sketch_planes` first: a plane inserted and turned by the mover covers "a plane at 30 degrees" for most hobby work. Then one referenced kind: **a plane at an angle to a face about one of its straight edges**, stored as (face name, edge name, angle), following both.

**Pieces.**
| Piece | Size |
|---|---|
| The inserted plane of `q_sketch_planes` (Move and Rotate working on a plane alone) | M |
| A plane by reference: angle about an edge; through three points; midway between two parallel faces. Each is a small record like `Plane.from`, re-derived when the body changes | M each, L together with the names lasting through edits (`dec_stable_reference_mechanism`) |
| A work axis as a part (two points, a cylinder's axis), usable by revolve and circular repeat | M to L (a new kind of part: picking, drawing, saving, the lists) |
| A work point | M, low use |

**What it touches.** Engine: no. File format: new plane records; a new part kind for an axis. History: the owner would have to say whether a plane is a row (today planes are parts under sketches).

**Decisions it bears on.** `q_sketch_planes` (open: nothing here should be built before it is answered), `dec_sheet_planes`, `dec_ui_plane_selection`, `dec_sketch_on_face_follows_body`, `dec_stable_reference_mechanism`, `dec_revolve_body_face`, `dec_unified_orb`.

**Questions for the owner.**
1. `q_sketch_planes` as it stands.
2. Beyond a hand-placed plane, which referenced planes are wanted first: angle about an edge, three points, midplane?
3. Are a work axis and a work point wanted at all, given revolve and circular repeat can already take an edge or a world axis?

Entries: `q_sketch_planes` (existing, open) for the inserted plane, not duplicated; `dec_feature_reference_geometry` (new) only for what that question does not ask: planes by reference, an axis, a point.

## 8. Driven (reference) dimensions

Finding: item 5 of `precise-missing-reference-and-extents`.

**What users expect.** A dimension that only reports: shown in brackets or grey, it follows the sketch and never constrains it. Adding a dimension to a fully defined sketch offers "make it driven" and not only a refusal.

**What the app has today.** Every sketch dimension is a constraint the solver enforces. The Tape and the measure report give read-only numbers for a selection (`dec_measure_report`) but nothing stays on the sketch. Over-constraining is refused with an offer to delete constraints. Per the walkthrough the solver's relation would need a "reference" flag; the solver is a vendored module (`app/src/compiler/solver/solver.mjs`), and I did not read how relations are stored.

**Smallest useful version.** A flag on a dimension relation: shown, not enforced. Set from the dimension's own bubble ("Driven"), and offered when a new dimension would over-constrain. Shown in brackets.

**Pieces.**
| Piece | Size |
|---|---|
| The flag on the relation, left out of the solve, its value computed for display after each solve | M (depends on how relations are passed to the solver: to be read first) |
| The bracketed look in the dimension drawing and in the Constraints list | S |
| The offer in place of the refusal when a dimension would over-constrain | S to M |
| A driven dimension's value usable in a parameter formula | L, not in the smallest version |

**What it touches.** Engine: the sketch solve only. File format: an optional field on a relation (an old build would enforce it and may then refuse the sketch as over-constrained: the version rule again). History: none.

**Decisions it bears on.** `dec_normal_cad_sketches`, `dec_detailed_display` (all dimensions shown), `dec_standard_terms` ("Under-defined" and the degrees of freedom: a driven dimension removes none), `dec_measure_report`, `dec_named_parameters` if one exists for `app/` (a driven value as a name).

**Questions for the owner.** 1. Wanted? 2. Called "Driven" or "Reference"? 3. Offered automatically when a dimension would over-constrain, in keeping with "offer, never automatic" (answers 1 and 2)?

Entry: `dec_feature_driven_dimensions` (new).

## 9. Body edges projected into a sketch

Finding: item 4 of `precise-missing-reference-and-extents`; related, `sw-flange-sketch-cannot-be-edited` (deferred, not a missing feature: it hangs on whether a region bounded by body edges stays tied to the sketch).

**What users expect.** "Project" or "Convert entities": pick edges or a face of the body and they appear in the sketch as geometry that follows the body, usable in profiles and as references for dimensions.

**What the app has today.** Body corners and lines as fixed outside anchors of a sketch's solve (`dec_no_sketch_isolation`, `operation/anchors.ts`). A whole face's edges copied into a sketch as drawn parts (`faceSketchCommand` in `app/src/interaction/offsetbody.ts` line 383, used from `control/modal.ts`, read): a **copy**, which does not follow the body afterwards. A round body edge shown as a derived circle of the drawing (`Circle.derived`, never saved, `in_2088`). `dec_body_edge_pieces` chose independent copies for regions bounded by body edges.

**Smallest useful version.** A "Project" entry in the Sketch ring: the picked body edges (any, not only one face's) become sketch parts **tied to the edge's lasting name**, redrawn when the body changes, usable in a profile, not draggable. Where the name is lost, the part stays where it was and says so.

**Pieces.**
| Piece | Size |
|---|---|
| The entry, picking edges while a sketch is open, the projection onto the sketch's plane (lines and circles; an edge at an angle becomes an ellipse or spline, refused at first) | M |
| The tie: a record (sketch part, edge name), re-derived when faces are made, as `Plane.stable` is for a plane on a face | M to L |
| The look (a different ink), refusing a drag in words, Delete removing the tie | S |

**What it touches.** Engine: no. File format: the tie record on the part. History: none of its own.

**Decisions it bears on.** `dec_no_sketch_isolation`, `dec_body_edge_pieces` (accepted, chose the independent copy: a tied projection is the alternative it weighed), `dec_body_edges_show_sketch`, `dec_sketch_follows_body`, `dec_sketch_on_face_follows_body`, `dec_stable_reference_mechanism`.

**Questions for the owner.** 1. Should a projected edge follow the body (tied), or is today's copy enough if it gets its own entry and name? 2. If tied: does that also answer `sw-flange-sketch-cannot-be-edited`, that is, should `dec_body_edge_pieces` be reopened?

Entry: `dec_feature_project_edges` (new).

## 10. Tolerances on dimensions, and how many decimals are shown

Finding: item 6 of `precise-missing-reference-and-extents`.

**What users expect.** A Settings choice of decimals (0.1, 0.01, 0.001) and of units. On a dimension, a tolerance (plus and minus, or a fit such as H7) that is shown and exported to drawings; some programs let the model be built at the middle or the limit of it.

**What the app has today.** Units in Settings and unit letters read in number fields (answer 11 a, `dec_typed_numbers_are_read`). A fit and clearance for fastener holes (`dec_parts_tolerance`) and one clearance for hard bodies. I found no decimals setting in `ui/settings.ts` or `shared/settings.ts` (searched, not exhaustively read). No tolerance on a dimension. There are no 2D drawings, which is where tolerances are mostly read.

**Smallest useful version.** Only the **decimals choice** in Settings, applied where lengths are written (`interaction/lengths.ts`). Tolerances on dimensions are not worth building before there is somewhere to show them (a drawing, or the detailed display).

**Pieces.**
| Piece | Size |
|---|---|
| A "Decimals" choice in Settings, stored with the preferences, read by the length formatting | S |
| A tolerance on a dimension (two numbers or a named fit), saved, shown beside the dimension in the detailed display | M |
| Building the model at a limit of the tolerance; exporting tolerances (STEP with product information) | L each |

**What it touches.** Engine: no, until a model is built at a limit. File format: a field on a dimension. History: none.

**Decisions it bears on.** `q_scope_real_cad` (open; it lists "units and tolerances" among what real CAD expects), `dec_parts_tolerance`, `dec_settings_page`, `dec_detailed_display`, `dec_measure_report` (its numbers' rounding), `dec_manufacturing_definitions`.

**Questions for the owner.** 1. A decimals choice: wanted, and does it also change what the measure report shows? 2. Tolerances: now, or with 2D drawings (`q_scope_real_cad`)?

Entry: `dec_feature_tolerances_decimals` (new).

## 11. Ready-made box and cylinder; Text

Finding: `print-no-text-no-primitives`. Two features, one finding; they are sized and entered apart.

### 11a. Box and cylinder

**What users expect.** People from Tinkercad and Shapr3D start from a box or a cylinder with typed sizes. Engineers do not miss it.

**What the app has today.** A rectangle or circle and an extrude (two tools, several clicks). The Models panel makes whole parts from number fields (gears, bearings, pistons: `operation/modelkinds.ts`, `interaction/modeltool.ts`, `dec_model_panel`), which is the pattern to copy.

**Smallest useful version.** Two entries, Box and Cylinder, each one tool with size fields (width, depth, height; diameter, height) and a live preview, on the selected plane or the ground. Applying it issues what a user would have issued by hand: a sketch with its dimensions and one extrude, in one undo. The result is an ordinary editable sketch and step, not a new kind of body.

**Pieces.** Ring entries and icons (S); the tool with its fields, reusing the model tool's bar and preview (M); the batch command that makes the sketch, its dimensions and the extrude (S to M).

**What it touches.** Engine: no. File format: no (ordinary commands). History: a sketch and an extrude, as by hand.

**Decisions it bears on.** `dec_model_panel`, `dec_operation_packaging` (an operation is a table entry), `dec_extrude_cut_or_add_rule` and `in_2692` (a box placed on a body's face joins it by the rule), `q_lean_ui` (open: fewer entries in the ring, and this adds two), `dec_learn_guide` (the tutorial teaches rectangle and extrude).

**Questions for the owner.** 1. Wanted, given the tutorial teaches the two-step way? 2. Where: the Sketch ring, Shape, or Models? 3. Sphere, cone and torus too, or only these two?

Entry: `dec_feature_primitives` (new).

### 11b. Text

**What users expect.** Type a word, choose a font and height, place it on a face, then extrude or cut it (labels, part numbers, embossing for print).

**What the app has today.** Nothing: no text tool, no font in the repository, no font row in `docs/licenses.md` (searched). SVG import brings in outlines, so text converted to paths elsewhere can be imported today; that is the workaround to say. Closed spline loops (`operation/splinering.ts`) and regions with holes (`interaction/regions.ts`) exist, per the walkthrough.

**Smallest useful version.** One bundled font with an open licence, a text box and a height, the outlines put into the open sketch as ordinary lines and splines that can then be extruded. Not editable as text afterwards (it is geometry); a second version keeps the string.

**Pieces.**
| Piece | Size |
|---|---|
| Choose a font and a parser; record both licences in `docs/licenses.md` first (rule 10; no GPL) | S, and it is the gate |
| Glyph outlines (quadratic or cubic curves) to sketch lines and splines, letters with holes as regions | L (curve conversion, many small parts per letter: sketch speed with hundreds of parts is unknown) |
| The tool: text box, height, placement on the plane | M |
| Text that stays editable (a record of string, font, size that regenerates its parts) | L |

**What it touches.** Engine: no. File format: none for outlines; a record for editable text. History: one command. Bundle size: a font file and a parser are shipped.

**Decisions it bears on.** `docs/licenses.md` and rule 10, `dec_spline_and_cams` (splines in sketches), `dec_exchange_gaps` (SVG text on import), `dec_work_limits_hold` (how many parts a sketch may hold), `dec_speed_rules`.

**Questions for the owner.** 1. Wanted before the engineering features above? 2. One bundled font, or the user's own font file opened from disk (no licence to carry)? 3. Is geometry-only text (not editable as a string) acceptable for a first version?

Entry: `dec_feature_text` (new).

## 12. Scale: from a base point, to a size

Finding: `print-scale-sinks-part-below-bed`.

**What users expect.** Scale about a chosen point (often the bottom middle, so a part stays on the bed), and "make it 80 mm long" as well as a factor.

**What the app has today.** A `scale` step, uniform or per axis (`dec_scale_axes`, accepted), about a pivot that defaults to the middle of the body's box: `const pivot = op.pivot ?? bodyCentre(...)` (`app/src/interaction/operations.ts` near line 1258, read). So the step **already stores a pivot** (`px`, `py`, `pz`); what is missing is a way for the user to set it, a length in place of a factor, and the number box shown before a digit is typed (`numberShown` in `frame.ts` line 586, read).

**Smallest useful version.** On the scale bar: a choice "About: middle / bottom middle / the orb", and a second field "Size along X, Y or Z" that turns a typed length into the factor from the body's box. The field shown at once.

**Pieces.** The pivot choice on the bar, using the mover orb that Move, Rotate and Revolve already carry (M); the size field and its conversion (S); the field shown at once for scale (S, but see the question).

**What it touches.** Engine: no. File format: no (the pivot is already a step parameter). History: the row's label could say the size.

**Decisions it bears on.** `dec_scale_axes`, `dec_unified_orb`, `dec_typed_numbers_are_read`, and `in_194` (only the chosen axis shows its number: the mends run left `print-rotate-turns-camera-no-axis` alone for that reason, and the same input bears on showing the scale field at once).

**Questions for the owner.** 1. Is "bottom middle" the default for Scale, or the middle as now with the choice offered? 2. Does `in_194` allow the scale number to show before a digit is typed?

Entry: `dec_scale_axes` (existing, accepted) is the feature's entry; no new entry. If the owner says yes, the answer is added there.

## 13. Assembly aids

Finding: `multi-assembly-vocabulary-gaps`.

**What users expect.** Insert a part from a file and place it; a list of mates that can be edited, suppressed and deleted; mates offered when two parts are selected; isolate (hide all but the selection); exploded view; patterns that carry mated parts; a bolt put into a hole.

**What the app has today.**
- Mates between faces of two bodies, standing mates provisional (`dec_body_mates` accepted, `dec_standing_mates` provisional, `q_mate_persistence` and `q_body_constraints` open); glue; hard bodies.
- Alignment offers between two whole bodies exist but only when begun from the Align item: `bodyAligns` is gated on `s.alignBodies` (`app/src/interaction/frame.ts` line 601, read).
- Hiding bodies (`hideBodies` command, `control/bodies.ts`, `dec_hidden_bodies`). No isolate.
- Import of STEP, BREP, meshes and projects (`interaction/importfile.ts`, `dec_import`); the import lands where the file says, not by a click (`print-import-lands-unframed-on-top`, left to the owner).
- Fastener **holes** only; a screw put into a hole is drafted and not built (`dec_parts_insert`, provisional).
- Body repeats do not copy mates. No exploded view anywhere.

**Smallest useful version.** The three cheap ones, each alone:
1. Alignment bubbles when exactly two bodies are selected, without first choosing Align.
2. A "Mates" group in the Constraints panel listing each mate with its two bodies, lighting them on hover, with Delete.
3. Isolate: "Hide the others" for the selection, and "Show all".

**Pieces.**
| Piece | Size |
|---|---|
| Bubbles for two selected bodies (drop the `alignBodies` condition when the selection is only bodies) | S; the clutter is the question, not the code |
| Mates list from `mateStatus` in the Constraints panel | M |
| Isolate and Show all over `hideBodies` | S |
| Insert a file as a body placed by a click (import, then the mover open on it) | M |
| Patterns of mated parts (a repeat that copies its mates) | L |
| Exploded view (a view state that offsets bodies along their mate axes, not saved in the model) | L |
| Bolts: `dec_parts_insert` as drafted | L |

**What it touches.** Engine: no for the cheap half. File format: no for the cheap half; an exploded view is view state, saved or not is a question. History: Isolate must not be a history step (hiding is a command today: read `commands.ts` line 337).

**Decisions it bears on.** `dec_body_mates`, `dec_standing_mates`, `q_body_constraints`, `q_mate_persistence`, `dec_body_alignment` (Touching, Same axis wording is a recorded choice), `dec_hidden_bodies`, `dec_import`, `dec_parts_insert`, `dec_untouched_items_2026_12_12` (answer 24 b: the view does not move by itself, which bears on placing an insert), `dec_bubble_layout` (more bubbles), and the owner's answer 3 b ("too cluttered") as a caution for piece 1.

**Questions for the owner.**
1. Bubbles for two selected bodies with no Align chosen: wanted, or clutter (answer 3 b)?
2. A mates list: in the Constraints panel, or in the Bodies list under each body?
3. Is hiding by Isolate an undoable step as hiding is now, or only a view state?
4. Insert component, exploded view, bolts, patterns of mated parts: which, if any, before a beta?

Entry: `dec_feature_assembly_aids` (new) for the mates list, isolate, two-body bubbles, insert by a click and exploded view. Bolts stay with `dec_parts_insert`; mate behaviour stays with `q_body_constraints`.

## 14. Subtract that keeps its cutters

Finding: `multi-subtract-consumes-tool-and-orphans-mate`.

**What users expect.** A "Keep tools" tick on Combine > Cut, so the cutting body stays (a lid cut by its own screw, a mould).

**What the app has today.** The owner already decided this ground. `dec_boolean_cut` (accepted): one Combine replaced "Add / Subtract / Intersect / keep the tools"; then at the owner's word the Boolean group has Add, Subtract, Intersect, each a plain step where "the first body chosen is the one that stays; the others are used up, `keep` off", and **Parts**, the picker where each part is kept or tossed, which covers "the tools kept". The engine still honours a `keep` parameter (`compiler/graph.ts` line 550; `actions.ts` line 309, read). So keeping the cutters is possible today through Parts; it is not discoverable from Subtract.

**Smallest useful version.** A switch on the bar while Subtract waits for its cutters, "Keep the cutting bodies", which sets `keep: 1`. Or, with no new control: Subtract's message says "to keep the cutter, use Parts".

**Pieces.** The switch as an option in `optionsOf` for the waiting Subtract (S); or the sentence (S). Separately, a mend and not a feature: the red "A mate is not true and could not be put back" after a correct Subtract, by removing the mates whose parts belong only to the consumed bodies in the same batch (as Delete does, `actions.ts`, `in_315`) and saying so (S to M).

**What it touches.** Engine: no (the parameter exists). File format: no. History: the row could say "kept".

**Decisions it bears on.** `dec_boolean_cut` (accepted; the owner chose `keep` off for the three plain items, so a switch is a change to an accepted entry and is the owner's to make, rule 4), `dec_independent_bodies`, `dec_boolean_icons`, `dec_body_mates`.

**Questions for the owner.** 1. A "Keep the cutting bodies" switch on Subtract (and Intersect), or only a sentence pointing to Parts, or nothing? 2. May the mate message be mended as described?

Entry: `dec_boolean_cut` (existing, accepted); no new entry.

## 15. Overlap said after a move

Finding: `multi-no-interference-notice-on-move`.

**What users expect.** An interference check: a command that lists the pairs of parts that overlap and by how much, with the overlap coloured. Few programs warn on every move; all have the command.

**What the app has today.** The Tape reports the overlap of a chosen pair (`app/src/interaction/overlap.ts`, `requestOverlap`, read; the kernel's intersect). Hard bodies refuse to be moved into each other, when the user has made them hard (`dec_hard_bodies`). A contact worker off the main thread (`contact-worker.ts`). Nothing for ordinary bodies after a move.

**Smallest useful version.** A View item "Check overlaps": every pair of bodies whose boxes meet is tested, and the pairs that overlap are listed with their volume and tinted. No automatic notice.

**Pieces.**
| Piece | Size |
|---|---|
| "Check overlaps": box pre-filter, the intersect per pair in the worker, a list and a tint | M |
| The automatic notice after a step that moves or adds a body ("Body 3 now goes into Body 2: 565 mm3") | M, and a cost on every move for models with many bodies |

**What it touches.** Engine: uses the existing intersect, in the worker. File format: no. History: no.

**Decisions it bears on.** `dec_hard_bodies`, `dec_measure_report` (the Tape's overlap wording), `dec_per_body_checks` (what is worked out of a body is worked out once), `dec_speed_rules`, and the owner's stated dislike of notices that interrupt (answer 14: "we don't really need a join notice because its annoying"), which argues for the command and against the automatic notice.

**Questions for the owner.** 1. The command only, or also the notice after a move? 2. If a notice: once per pair until it is cleared, and can it be switched off in Settings?

Entry: `dec_feature_overlap_notice` (new).

## 16. Dark theme

Finding: `laptop-no-dark-theme` (and `firstrun-18` of the walkthrough of 2026-12-11 lists it as not found).

**What users expect.** A page that follows the operating system's dark setting, or a Theme choice. Most CAD programs default to a dark or mid-grey view.

**What the app has today.** The 3D scene's colours come from one place, `settings.theme` (`app/src/shared/settings.ts` line 69, read by `ui/view.ts`, read). The chrome does not: colour literals are spread over about thirty files in `app/src/ui/` (counted by a search for hex and rgba literals: `guidedemo.ts` 35, `panel.ts` 18, `guide.ts` 16, `guideworld.ts` 16, `look.ts` 14, `controls.ts` 13, `settings.ts` 13, `bubbles.ts` 11 and so on) and `app/index.html`. No `prefers-color-scheme`. The four body looks are fixed colours (`dec_view_looks`, accepted, names the see-through colour by its hex).

**Smallest useful version.** A dark **view** only is not useful (white panels on a dark scene). The smallest useful one is: the chrome's colours named in one palette (`ui/look.ts`), a second palette, a Theme choice in Settings (Light / Dark / As the system), and a second `settings.theme` for the scene.

**Pieces.**
| Piece | Size |
|---|---|
| Move the chrome's literals to one palette or CSS variables | M to L (about thirty files; mechanical, but it cannot be checked without looking at every panel in a page) |
| A dark set for the chrome and for `settings.theme`; the view re-reading it without a reload | M |
| The Settings choice, stored with the preferences; `matchMedia` and the `color-scheme` meta | S |
| Icons, the tutorial's drawings (`guidedemo.ts`, `guideworld.ts`) and the body looks in the dark set | M, and it is design work the owner would want to see |

**What it touches.** Engine: no. File format: no (a preference). History: no. It touches nearly every file in `ui/`, so it conflicts with any other UI work going on at the same time; it wants a quiet moment and a page look the owner authorises.

**Decisions it bears on.** `dec_view_looks` (accepted, with colours), `dec_ui_unification` (the shapes everything is made of live in `ui/look.ts`: the palette belongs there), `dec_settings_page`, `dec_first_setup_presets` (a preset could set it), `dec_body_look_and_feel`.

**Questions for the owner.** 1. Wanted before a beta? 2. Follow the system by default, or light by default with a choice? 3. Who picks the dark colours: the AI proposes a set shown on a prototype page (as the Boolean icons are to be shown), or the owner gives them?

Entry: `dec_feature_dark_theme` (new).

---

## What all of this says about the file format

Five of these add something saved in the project file: a through flag on a cut (1), a suppress flag (3), a new pattern mode (5), a construction flag (6), a driven flag (8), plus plane and projection records (7, 9). The project file is `format: "cad-project", version: 1` and refuses only a *newer* version number (`app/src/operation/file.ts` line 34, read). None of these would raise the number as the code stands, so an older build would open a newer file and quietly read it wrongly (a construction line as a real one, a through cut as blind). `production_readiness.md` B3 asks for the version rule to be written "before a single file is in the wild". That rule is not a feature and is not proposed here, but it should be decided before the first of these five is built.

## The questions in one list, shortest first

Answers of one letter or word are enough for most; the section has the detail.

1. (1) Through cut: through which bodies; icon, empty box or both; note only or a marked row; To next / To face wanted?
2. (2) A row lit from a face click: shown only, or does Delete then take the step?
3. (3) Row menu yes or no; double click renames or edits; typed number to the lit step; suppress; reorder.
4. (6) Construction geometry yes or no; toggling a line a step depends on; exported or not.
5. (4) Hole: its own entry or the Fastener tool widened; the H key; placed by offsets or a sketch point.
6. (12) Scale: default base point; may the number show at once (`in_194`).
7. (14) Subtract: a keep switch, a sentence, or nothing; mend the mate message.
8. (15) Overlaps: the command only, or also a notice.
9. (13) Two-body bubbles; where the mates list lives; isolate as a step or a view state; which of the costly four.
10. (5) Feature repeat: piece 1 now; is one-extrude repeat enough; a pulled copy's face; and `q_copies_linked_or_independent`.
11. (8, 9) Driven dimensions and their name; projected edges tied or copied.
12. (7) `q_sketch_planes`; which referenced planes; axis and point at all.
13. (11) Box and cylinder, where; Text now or later, bundled font or the user's.
14. (16) Dark theme: when, default, who picks the colours.
15. (10) Decimals; tolerances now or with drawings.
16. The file version rule, before any of sections 1, 3, 5, 6, 8.
