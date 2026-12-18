---
id: dec_step_reopen
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_2138, in_2139
date: 2026-12-07
depends_on:
alternative_to:
---
# A step opened again comes back in the state it was left in

**The rule (`in_2138`, `in_2139`, for every step; rounds first).** Going back to edit a step, by its row in the History list, by its pencil, or by clicking what it made (a round's face), opens the operation that made it, with the options it was made with, so it can be changed in every way it could be made: the kind (fillet or chamfer), the size, one distance or two, the sections of a size that changes along the edge. The step is changed, not made again: what the operation makes replaces the numbers of that step (`setStepParams` with `replace`, `Op.roundStep`) and the rest of the step stays (its edges, its names, a lock). The steps after it are made again on the new answer, as for any change of a step.

**Rounds, built.** `roundedit.ts` reads the step's `parts` and finds the edges as they stood just before the step (the history's cursor before the command that makes it), starts the fillet / chamfer operation on them (so the arrows, the faces a chamfer measures along and the limit are the operation's own), and fills it from the step's `mode`, `value`, `d2` and `face`, `end` and `sizes`. A selected round's face brings the operation up by itself (`activeOp`); the pencil of its step opens it. When the edges cannot be found as they were (an earlier step was changed since), the face is pulled as before (a push / pull of the face, which can only change the size, the kind and, for two distances, both together).

**Extrusions, built (the pencil only).** `reopenExtrude`: the extrude operation on the figure as it stood before the step, with the step's depth (a negative one is the other way); what it makes changes the depth of the step only (`Op.stepOpen`), so what the step decided (adding, taking away, a body of its own) and its holes stay. Several figures extruded together, and a figure made of a body's edges, are opened by the end face as before. Clicking the end face still pulls the face (its arrow stands on the end, and it changes the same depth).

**Revolves, built (the pencil).** `reopenRevolve`: the revolve operation on its figure as it stood before the step, the orb on the step's line (`ax..az`, `dx..dz`), the angle, and the spiral (the step keeps the advance of all its turns, the operation that of one turn). What it makes changes those numbers and the line only (`Op.stepOpen`). Several figures turned together are opened as before.

**Moves, turns and scales of a whole body, built (the pencil; `in_2140`).** `reopenMotion`: the operation on the body as it stood before the step, with the step's total (a move along one world axis, or along a turned line; a turn about an axis, or about the line the step names, with its pivot; a scale factor with its pivot). It is live for these steps only (`Op.stepOpen` with `Op.wasCmd`, `motionOpen`): the first change takes out the command that made the step, **with the sketches it carried**, and makes one again with the total; later changes do the same (`takeBackLast` and `runOp`, as every live operation); the step keeps its name (`withStepId`); typed numbers are the total, as the bubble shows it; Esc puts the old command back. Only when the step is the command just before the cursor (a step changed again later is not opened this way), one plain step of a body (not several turns typed together, a stretch along axes, a part of a body or a figure), and not dragged free or by the orb (those add steps on top, as a new move does). A move, turn or scale that is made new stays as it was: not live, each drag a step on top.

**Sketches carried (`dec_normal_cad_sketches`, stage 2).** A body's own sketch is not carried by a move, turn or scale; only a sketch drawn **on a face of that body** is (`carrySketches`, commands beside the step). The command taken out and made again holds those, so they are made again with the new total.

**Hollow, loft, sweep and the mirror of a body, built (the pencil; `in_2141`).** Each comes back as the operation that made it, on what it was made from as it stood before the step (`reopenHollow`, `reopenLoft`, `reopenSweep`, `reopenMirror`), and what it makes changes that step's numbers (`setStepParams`; the step's name, figures and body stay). *Hollow:* the wall, the mode (open, keep, closed) and the faces named; the step records no body (it hollows the one before it), so this is for one body. *Loft:* its sketches in their order, smooth or ruled, split to match, each start point and direction; a distance typed between sketches (which moves them) is not offered here. *Sweep:* its shape and path, placed "Along the line" or "From the sketch" as it was. *Mirror:* the mirror operation with the plane the step has (it was opened as a linear repeat); a mirror of a drawn figure is a record of copies, not a step, and is opened as before. A repeat already comes back as a repeat (`doRepeatEditStep`). When what the step was made from cannot be found as it was, the step opens as before (its numbers).

## The pencil's number is the step's own (`in_3017`; the AI's proposal, built on the owner's "I will take your recommendations"; not yet stated to the owner, not reviewed, no test run, not seen in a page)

Rows 6, 7, 19, 23 of `docs/reviews/modelling_session_2026-12-17.md`; the recommendation was in the list answered by `in_3017` (group 2: what the pencil's number means).

- **An extrusion or a push / pull opened by its pencil shows that step's own number, as a size with no sign, and says "Depth" or "Distance"**, not "Size" (`asStepNumber` in `interaction/operations.ts`, used by `reopenExtrude` and `doStepPencil`). A number typed keeps the way the step goes; a minus typed is the other way and stays visible in the box. **This differs from one sentence above** ("with the step's depth (a negative one is the other way)"): a pocket kept as -5 now shows 5, and 9 typed stays a pocket of 9 (before, 9 turned the cut into the air and the pocket was gone). The sentence above is left as the owner approved it; the owner is asked to confirm the change (`docs/roadmap.md`, "The AI's recommendations built under `in_3017`").
- The number box in the History list follows the same rule. A parameter's name typed at a pocket's pencil or in its box is tied the way the pocket goes (kept as `-(wall)`, shown as `wall`; `formulaGoesWithStep`, `formulaShown`), the second name typed as well as the first (after review). A formula an old file keeps with its own sign is shown and taken as it is.
- The number the step already has is refused in words ("the step is 5 mm already: type another number"); 0 says a distance of 0 makes nothing and does not remove the step. A number that would push the step's face as far as the body goes is refused with the words a face gives ("that cut would go right through: ...", after review); the History list's own box still takes it (it did before; a question for the owner).
- An extrusion or push / pull whose end face no longer edits that step opens as its number box in the list, not as a new pull under the step's name. A click on a face (not the pencil) still shows the thickness, "Size", as before.
- **A line repeat opened again by its pencil** opens with the same arrow in use as a new repeat (`cnt:x`), so its two bubbles (Copies, Apart) are there (`openRepeat`).
- Tests written, not run: `app/test/pencilnumber.test.ts`.

**Answers of the owner on the pencil and the number box (`in_3057`, `in_3059`, questions 1 and 11 of `in_3017`; built `in_3059`):** the number box of an open pull on a locked number takes the typed number and the lock goes with it, as typed keys do (the arrow still refuses). A push right through a body (typed or dragged, plain, rounded or turned) deletes the body and the bar says "The whole body was cut away. Undo brings it back"; a step's own number (pencil or History box) refuses what would take the body away, in the same words for both.

## Rationale

A step edited again used to open as something else (a push / pull of its face): its kind could not be changed back, the two distances were lost and the picture shook or refused (`in_2138`). The human asked for the rule to hold in general.
