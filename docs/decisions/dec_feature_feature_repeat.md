---
id: dec_feature_feature_repeat
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_2689, in_2703, in_2704
date: 2026-12-13
depends_on:
  - dec_repeat_parameters: a feature repeat is that entry's Repeat used on a feature; it keeps its numbers and reopens as those repeats do
alternative_to:
---
# Repeat or mirror one feature (a hole, a boss) through the Repeat tools that exist

**Where it came from.** Proposed by the AI from the walkthrough of `in_2689` (section 5 of `docs/reviews/migrant_walkthrough_2026-12-12_features.md`). `in_2703`: "F8 this sounds good but it also doesn't sound like a new tool, couldn't we reuse our already existing repeat patterns for when a feature is selected?" `in_2704`: "F8 Okay".

**Decided.**
- **A feature can be repeated or mirrored.** With a feature selected (a hole, a slot, a pocket, a boss), the Repeat tools that exist (linear, circular, along a path, mirror) work on that feature and not on the whole body.
- **It is not a new tool.** No new menu item, bar or key: the same Repeat, with the same numbers, reopened the same way.

**How far the first build goes (the AI's plan from the section, not approved piece by piece):** a feature that is one extrude, added or cut, from a sketch; its tool body is placed at each place and added or cut. Where Repeat still cannot take what is selected it says so and names the way that works (repeating the circle in the sketch).

**Outside this entry:** a feature repeated together with its rounds and other later steps replayed at each place. That meets the limit of the compiler recorded in `q_copies_linked_or_independent` (open) and waits for that question; nothing here depends on its answer.

**Not settled:** what pulling a face of a copy does (today a copy's face says no step of its own: it is on the body, and a pull of it does what a pull of such a face always did). How a feature is selected for Repeat was not said by the owner; it is built as both a face of it and its History row (the AI's choice 1 below).

**Built (2026-12-13, third pass, `in_2705`; checked by reading, `npm run typecheck` and `check_docs` only: nothing was run or seen in a page, and no test was run).**

- **What the person sees.** With a face of a feature selected (the wall of a hole, the side or top of a boss, the floor of a pocket: any face that finds its step as its own, `dec_feature_face_to_step`), or with the feature's row chosen in the History list and nothing selected, Line repeat, Round repeat and Mirror copy begin on **that feature**. The bar shows a choice of two, **This feature** and **The whole body**, with the one in force lit, and a sentence says which is being repeated and where the other is. Pressing the other changes what is repeated; the numbers stay. Path repeat takes a face of the feature with the lines of the path, and its dialog has the same choice at the top ("What is repeated"). With the body itself selected, or a face that the body's own extrusion made, Repeat is the repeat of the body it always was and shows no choice.
- **The step.** It is the repeat step that exists (`pattern`, with its mode and numbers) with one word more, `feature`: the id of the step repeated (`app/src/operation/featurerepeat.ts`). A repeat step without the word repeats the body. **The file's version does not change**: a file from before reads as it did; a file saved now opens in an older copy of the app as a repeat of the whole body. It is one step: one Ctrl+Z, saved with the file, listed in History as "Linear repeat of a feature" (and "Circular repeat", "Mirror copy", "Path repeat of a feature").
- **Editable.** Its pencil in the History list opens it as the repeat or mirror it is, with its numbers; the bar shows the same choice, so a repeat of a feature can be turned into a repeat of the whole body and back (an empty `feature` is the body).
- **How the copies are made.** The compiler asks the kernel for the feature's own extrusion again at each place (`compiler/graph.ts`, case "pattern"): the feature's sketches carried to the place, its depths, its figures, the figures cut out of it, both ways if it goes both ways, added or cut as the feature is. Each copy is made onto the model as the copy before left it. The places are the very ones the kernel puts the copies of a body at (the same count, spacing, angle, axis, turned mover, mirror plane, path rules), so switching between the feature and the body leaves the copies where they were.
- **Through cuts stay through.** A feature that is a cut kept through (`dec_feature_through_cut`) is kept through at every place: each copy is told so as the feature is, and is made long enough to pass the body as it is now.
- **A sketch on a face.** A feature drawn on a face of the body follows that face when the body changes; its copies follow by the same amount (one small addition to the kernel's sketch, `on.via` in `kernel/occt/interpreter.mjs`: the face is looked for with the feature's own plane and the move is carried to the copy's place).
- **Moves between the two steps.** A move or turn of the whole model, or of the body whose face the feature was drawn on, made after the feature and before its repeat, carries the feature's tool first, so the copies stand by the feature where it is when the repeat is made.
- **Mirror.** The copy's plane faces the other way and its depth is the other sign, so the tool goes the mirrored way with the drawing unchanged. Begun on a feature, the mirror plane starts through the middle of the body (the AI's choice 4).
- **Refused, in words.** Each of these is said and names what works:
  - a step that is not an extrusion (a fillet or chamfer, a push / pull of a face, a revolve, loft, sweep, hollow, Boolean): "... cannot be repeated on its own yet: only an extrusion that adds to a body or cuts it can be repeated on its own so far";
  - a round face that no extrusion owns up to (a hole that is part of the body's own outline, a revolved pin): refused, naming the Fastener tool's rows and repeating the circle in the sketch;
  - a flat face whose step cannot be repeated on its own: the whole body is repeated, as before this, and a sentence says so and why (the AI's choice 3);
  - a gear's own step, a slanted extrusion, an extrusion that has not yet said whether it adds or cuts;
  - a repeat whose feature was deleted, is suppressed, or now stands after it in History: the repeat stays in the list, red, with why, and is made again when the feature is back (as failed steps are, `dec_insert_step`, `dec_feature_history_rows`);
  - a scale of the body between the feature and its repeat, a turn about a point that was not recorded, or a move of one body of several when the feature does not say which body it is on.
- **Files.** `app/src/operation/featurerepeat.ts` (the step's word, what can be repeated, the places), `app/src/interaction/featurerepeat.ts` (what the selection says, the choice, the words), `compiler/graph.ts`, `compiler/compile.ts` (a copy's failure is the repeat's), `kernel/occt/interpreter.mjs` (`on.via`), `interaction/operations.ts` (`startOp`, `Op.feat`), `pattern.ts`, `mirror.ts`, `pathrepeat.ts`, `options.ts`, `controller.ts` (the intent `repeatWhat`), `control/modal.ts`, `roundedit.ts`, `panels.ts`. Tests, written to be run later and **not run**: `app/test/featurerepeat.test.ts`.

**The AI's own choices, for the owner to confirm or change (none was asked):**

1. **A feature is selected by a face of it or by its History row.** Both. The row counts while it is the chosen row, whatever choosing it lit in the view (changed after review, below); it stops counting when something else is selected.
2. **With a feature selected, Repeat begins on the feature**, with the whole body one press away on the bar, and says so. (The other reading of "offer": begin on the whole body as before, with the feature one press away.) The task's words were "repeat that feature on its body instead of the body".
3. **A flat face whose step cannot be repeated on its own still repeats the whole body**, with a sentence that says so, so that Repeat with a face of the body selected keeps working as it did; a round face (a hole, a pin) is refused, as it was before this.
4. **A mirror of a feature begins with its plane through the middle of the body**, where the twin of a hole or boss usually goes; a mirror of the body begins at the body's side as before. Switching between the two on a new mirror puts the plane back where that choice begins. With **one flat face** of a feature selected the mirror begins as it always did, of the whole body in that face, with the feature offered (changed after review, below).
5. **The first spacing of a line repeat of a feature is a quarter more than the feature is wide** (as a body's is of the body), and the arrows start in the feature.
6. **Linked or Independent is not asked of a repeat of a feature**: its copies are made with the body, there is no body to stand alone. "Make independent" does not take such a step.
7. **A copy is the feature's extrusion alone**: rounds, chamfers and later steps on the feature are not on the copies (the entry's "Outside this entry").
8. **A cut that is still being judged** (the moment after it is made, before the kernel has answered whether it is through) is copied at its depth; the copies are kept through from the next time the model is made.
9. **A copy that would cut or add nothing where it lands is made as the kernel makes it**: a cut that meets no material cuts nothing and says nothing; nothing is checked beforehand.
10. **The words on screen**: "This feature", "The whole body", "What is repeated", "Linear repeat of a feature". "Feature" is the standard term (`dec_standard_terms`).

**After review (2026-12-13, `in_2705`; a reviewer read the first build and named four defects; all four were real and are fixed. Checked by reading, `npm run typecheck` and `check_docs` only; no test was run).**

- **The History row of a through hole did not reach the feature.** Choosing a row also selects what the step is about, and for a hole that goes through that is the circle it was drawn as, or its body: Repeat then repeated the circle or the body without a word. Now the chosen row is read first: if its step can be repeated on its own, Line repeat, Round repeat and Mirror begin on that feature, whatever the row lit, with the choice on the bar and the sentence. A row that is no feature (the body's own extrusion, a fillet) leaves what it lit to be read as any selection is, as before. *The AI's choice:* a hole's row that lit its sketch circle now means the feature, not the circle; to repeat the circle in its sketch, select the circle itself (the row then stops being the chosen one).
- **Mirror with one flat face selected had lost its meaning** when the face was of a feature (the floor of a pocket, the top or a flat side of a boss): that face used to be the mirror plane for the whole body. That is given back: with exactly one flat face selected by hand, Mirror begins as it always did, the whole body mirrored in that face, and the bar offers "This feature" beside it, with the sentence "Mirroring the whole body in the face selected. "This feature" on the bar mirrors only ...". Pressing "The whole body" again puts the plane back on the face. A round face (the wall of a hole), several faces of the feature, or its History row still begin on the feature. *The AI's choice, against choice 2 for this one case:* what the selection already meant is kept and the new thing is offered.
- **Switching between Line and Round could change what was repeated without a word**, when the other kind had been set aside before the choice was changed. The choice now goes with every switch, and the sentence that says which is repeated is shown after it.
- **A repeat of a feature with more than 200 copies made nothing and said nothing.** It now fails with "that is more than 200 copies", as a repeat of a body does, so its row is red.
- Tests added to `app/test/featurerepeat.test.ts` (four, named `[in_2705]`, **not run**); the first goes through the page's own row click, not a state the page cannot produce. One older assertion was brought up to date (the body selected with a hole's row chosen is now the feature).
- Not changed: the tool menu's grey-out sentence for Repeat reads the selection without the chosen row, so for a row that could not be repeated it may differ from what the tool says when pressed.

**Known limits of what is built (read from the code, not seen running).**

- A boss copied to where it does not touch its body: the kernel joins what touches and leaves the rest as a piece of its own, which is then named after the copy and has no History row of its own.
- Deleting the feature's step does not warn that a repeat uses it; the repeat is then shown failed with why.
- The row of a repeat of a feature lights the body, not the feature and its copies.
- Path repeat of a feature is begun from a face of the feature, not from its History row; and it is changed, as every path repeat of a body is, by selecting the body and pressing Path repeat.
- A face of a copy finds no step of its own (`dec_feature_face_to_step`): it falls to the body's step.
- A model of 24 or more parts made in pieces (`kernel/pieces.ts`) treats each copy as one more cut or piece; that path was read, not run.

**A testing session is to be asked for**: it changes the compiler (a new branch of the repeat step, and the extrusion's operation is now built in one place for the feature and its copies) and adds a field to the kernel's sketch. To try in a real page: a hole in a plate repeated along a line and round a point; the plate made thicker afterwards (the holes stay through); a boss mirrored; the switch on the bar both ways; the repeat opened again from History and its count changed; undo and redo; save and open; a hole drawn on a face of the body after the body was moved.

## Rationale

The owner: it is the Repeat that exists, aimed at a feature, so the user learns nothing new and the screen gains nothing. Starting with one extrude covers holes, slots, pockets and bosses without replaying arbitrary steps.
