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

**Other steps (not built yet; why).** A move, rotate or scale is not a "live" operation: each drag adds a step on top, its number is the increment of that drag, and the orb, the frames and the locked axes are built on that, so opening one again means making it live (one step for the whole operation, its number the total) and the sketches it carried made again with it (they are commands beside the step: taking back the whole command and making it again does that). That is a change to how the mover works, and was not done blind. Hollow records no selection (`parts` is empty; its faces are a string), a loft and a sweep several sketches and their joining options, and a mirror (a `pattern` step of mode "mirror") is opened today as a linear repeat, which is wrong (pinned in the roadmap). A repeat already comes back as a repeat (`doRepeatEditStep`). Each kind needs its own way back.

## Rationale

A step edited again used to open as something else (a push / pull of its face): its kind could not be changed back, the two distances were lost and the picture shook or refused (`in_2138`). The human asked for the rule to hold in general.
