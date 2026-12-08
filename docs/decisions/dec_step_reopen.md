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

## Rationale

A step edited again used to open as something else (a push / pull of its face): its kind could not be changed back, the two distances were lost and the picture shook or refused (`in_2138`). The human asked for the rule to hold in general.
