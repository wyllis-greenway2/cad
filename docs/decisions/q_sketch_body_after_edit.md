---
id: q_sketch_body_after_edit
kind: question
status: open
origin: ai-unreviewed
human_input: in_2856, in_2857, in_2858, in_2859, in_2860, in_2861, in_2035, in_2036, in_2910, in_2911
date: 2026-12-15
depends_on:
  - dec_face_edit_by_step: the sketch is changed only by changing the sketch and a pull of a wall is a step after it (`in_2035`, `in_2036`); any change to that is a change here
  - dec_sketch_belongs_to_step: the sketch is the step's recipe, the body the result
alternative_to:
---
# After an extrusion: what a body edit, a body lock and a moved sketch mean for each other

The human sees (`in_2856`) the sketch and body half-divorced: a pull of the body's diameter or a move of the body does not touch the sketch (as approved, `in_2036`), yet a sketch edit rebuilds the body with the pull stacked on top, moving the sketch throws the stacked pulls away, and a locked body diameter is broken by a sketch edit. Also a bug: the lock icon on a body pull's number bubble cannot be clicked (it closes the bubble).

AI's proposal, **not approved**: keep the stable sketch and the stacked modifications (what Fusion and Onshape do), but (1) a sketch edit keeps the stacked steps (they are named by stable faces; a moved sketch is a move of the whole body, not a rebuild that forgets them), (2) a lock on a body number is a constraint on the final result: a sketch edit that would break it is refused as a locked sketch length is (`in_208`), or the lock is shown broken, (3) a pull that is exactly the step's own number (the wall of an unmodified extruded circle, the end of an extrusion) may write through to the sketch's dimension, as SolidWorks' Instant3D does, so there is one place for that number. Which of these, if any, is for the human to decide.

The human then asked (`in_2857`) whether the half-married state is wanted or only expected, and leaned to fully married or fully divorced. The two poles, AI's reading, not approved: **married** (every number lives in one place, the recipe; a pull of a feature's own number writes to it, other edits are visible steps in the list, locks live on the owner) or **divorced** (an extrude copies the sketch into the body and keeps it only as a reusable drawing; no recipe, no rebuild, no lock conflict, no history editing). The AI leans married, since the project is history-based CAD (`dec_scope_real_cad`).

The human pointed out (`in_2858`) that fully married breaks on placement: a body moved or turned would drag the whole sketch or tear one figure off its plane. AI's refinement, not approved: **married for shape, never for placement.** The body is `placement ∘ recipe(sketch)`: a diameter, depth or edge size is a number of the recipe and is written there (one home, one lock; a pull of a locked number is refused as a locked sketch length is, `in_208`; a figure that several steps share asks whether to change both or only this body, which then gets a visible step); a move or turn of a body is one placement transform on that body, the sketch stays on its plane where it was drawn, and an edit of the sketch is rebuilt and then placed again, so the move survives.

Asked (`in_2859`) whether neither would move the other, the AI answered that it is one-way: the body follows the sketch (moving or resizing a figure in the sketch is a change of the recipe, so the body is rebuilt there), but the sketch never follows a body's placement; only a shape number goes back from the body to the sketch.

Asked (`in_2860`) whether a recipe replay would put the moved body relative to the new birth place, and what happens to bodies tied by constraints to others or to the world: AI's answer, not approved: yes, placement steps replay as relative changes on the newly extruded body (a turn about a point stays a turn about that point of the body); a body whose place is fixed by a constraint or mate keeps the constraint and the body shifts to satisfy it, and when the edit cannot satisfy it (a lock, two constraints that now disagree) the edit is refused with the conflict shown, never quietly broken (`dec_sketch_belongs_to_step` rule 3). Not checked: whether placement steps are stored relative or absolute today.

Asked (`in_2861`) whether to offer both and per body or per file: AI's answer, not approved: offer both, **per body** (a sketch can make several bodies, and a file mixes a designed part with a frozen one), new bodies start linked (history-based CAD, `dec_scope_real_cad`), "Unlink from sketch" is one undoable step that freezes the body as it is now and frees the sketch (shown, reusable, as in `dec_sketch_whole_after_extrude`); there is no re-link, since the sketch may have changed (a new extrude is the way back). A file-level default for new bodies is possible; the state stays on the body. The same linked-or-independent question is open for copies (`q_copies_linked_or_independent`).

The owner's later direction on shared numbers and constraints (`in_2910`, `in_2911`) is written as rules 6 to 8 of `dec_sketch_body_link`, provisional.

## Rationale

`in_2035`, `in_2036` chose the stable sketch with modifications after it; `in_2856` shows what that leaves open at its edges (locks, a moved sketch), not that the choice itself was wrong.
