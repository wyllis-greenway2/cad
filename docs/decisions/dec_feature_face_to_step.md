---
id: dec_feature_face_to_step
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_2689, in_2703
date: 2026-12-13
depends_on:
  - dec_face_edit_by_step: the step a face belongs to is found by that entry's mapping from a face to its step; if that mapping changes, what lights changes
  - dec_history_navigation: the lit row is that entry's chosen step, which Delete acts on; lighting a row from a face click must not change what Delete does without the owner saying so
alternative_to:
---
# A face finds the step that made it

**Proposed by the AI from the walkthrough of `in_2689` (section 2 of `docs/reviews/migrant_walkthrough_2026-12-12_features.md`); approved by the owner (`in_2703`: "F2 sure").**

**Decided.** Selecting one face or edge of a body lights the History row of the step that made it and scrolls it into view. With the list closed, the selection offers "Edit the step that made this" (an offer, nothing is opened by itself).

**Not settled (the section's two questions were not answered):** whether a row lit this way is only shown, so that Delete still acts on the face's body as it does now, or becomes the chosen step that Delete takes; whether the step's name also shows while the list is closed. Until the owner says, the row is only shown and Delete does what it does today.

**Built (2026-12-13, third pass after `in_2704`; compiled, not run and not seen in a page).** `app/src/interaction/facestep.ts` (`stepOfPart`, `stepOfSelection`), `frame.ts` (`madeStep`, `madeNow`, the bottom line in `continueNote`), `ui/panel.ts` (the row's look and the scroll), tests in `app/test/facestep.test.ts` (written, never run).
- *Which step.* A face is told the way a pull of it tells it (`faceEdit`, `dec_face_edit_by_step`): the end of an extrusion or of a push / pull, a fillet or chamfer, the side of an extruded figure, the wall of an extruded circle. A straight edge is the later, in the order of History, of the steps of the two faces it lies between, when both are found for certain and each says its step (`edgeStep`); otherwise it falls to choice 1.
- *The row.* With History open and exactly one face or edge of a body selected (no tool, operation or drag going on), the row of that step is lit with a line down its left edge, its pencil shows, and it is scrolled into view once. It is not the chosen step: `stepSel` is not set, so Delete acts on what is selected in the view as before.
- *The offer.* With the History list not open, the bottom line says "This face was made by the step Extrude 10 mm" (or "This edge ...") with the button **Edit the step that made this**, which opens History and that step as its pencil does. Nothing opens until it is pressed.

**The AI's own choices, for the owner to confirm or change:**
1. Where the face does not say which step made it (a round edge, a face of an imported or pasted body, a face that no step's sketch or size accounts for), the step that made **the body** is lit instead, and the bottom line says so in other words ("This face is on a body made by the step ..."). The other choice is to light nothing there.
2. The lit row has a line down its left edge so that it can be told from a row that was chosen by clicking it (that one Delete does take).
3. The offer is on the bottom line, where a selected sketch is offered "Edit sketch", not an item of the ring: the ring does not change shape with the selection (`in_975`).
4. With History open the bottom line stays empty, because the lit row has its own pencil.
5. Two or more faces selected light nothing (the entry says "one face or edge").

**After review (2026-12-13; compiled, not run).** Three things the first build got wrong, mended:
- In a model of one body (the usual case) a face carries no word of which body it is on, so the fall-back to the body's step (choice 1) found nothing and such a face lit no row: the base face of an extrusion, round edges, faces of a revolve, loft, sweep or imported body. The body is now found as everywhere else in the app (`bodyOfPart`: the only body there is).
- The straight edge a fillet leaves along a flat face, or where a cylinder's wall meets a flat face, was said to be made by the extrusion, because only flat faces were counted as neighbours. Where the kernel says a side of the edge is round, that round face is now found and its step counts, so that edge is the fillet's.
- A flat face now counts as a neighbour of an edge only if it is of the same body and has both ends of the edge among its own corners (it was: lying in the face's plane and inside its box, over every body). Whenever the two neighbours are not both found, the edge is not credited to a step as its own: it falls to choice 1.
- The first test asserted that all six faces of a block find the extrusion; that was right about what is meant and would have failed against the code. It now also says the base face finds it as the body's step, and a new test covers the fillet's edges.

**The AI's own choice in this mending, for the owner:** 6. the base face of an extrusion (the one on the sketch) is told as "on a body made by the step ...", not "made by the step ...", because a pull of that face does not name the extrusion today (`faceEdit`); it lights the same row either way.

**Mended on the owner's ask (`in_2743`; the rule is the AI's own, `dec_face_edit_by_step`, "Which face is the end of an extrusion").** A flat face lying in the plane where an extrusion or a cut ends was said to be made by that step, whichever body it was on (the bottom of a second body "was made by" a hole in the first). It is now that step's only when it faces as the step's end does and it is not another step's own (on a body that step made, under its name, where the step found cannot have worked on that body); otherwise it falls to choice 1 (the step that made its body). The other direction: the History row of a cut also lights its round walls, by the kernel's name of them (`partsOfStep` in `interaction/control/modal.ts`), so a hole that went through lights its wall and not the circle it was drawn as.

**Not built:** the step's name shown anywhere else while the list is closed (the second open question below); a face of a hollow's inside, of a Boolean or of a loft, sweep or revolve finds its step only as far as `faceEdit` does today, and otherwise falls to choice 1.

## Rationale

The row-to-parts direction exists; the face-to-row direction is wiring of functions that exist, and it is how a person finds their way in a model.
