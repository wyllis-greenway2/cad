---
id: dec_corner_rounds_together
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_2366, in_2367, in_2369
date: 2026-12-10
depends_on:
  - dec_rounds_belong_to_edges: rounds and chamfers belong to their edges and keep the steps they were made by; this entry changes the size of several of those steps with one number, it does not merge them
  - dec_edits_saturate: a size past what the faces allow saturates; equal rounds meeting at a corner is the case the kernel (and the corner piece of a sphere there) makes best
alternative_to:
---
# Pulling a corner where rounds meet changes every round that meets there, to the same size

**The human's model (`in_2367`):** selecting the corner where three fillets meet and using its pull arrow should adjust the three intersecting fillets equally. **Found in `model_70` (`in_2366`):** the corner patch belonged to one step (`s_021`, a round of the vertical edge, the top edge, and an edge along an earlier round); the third fillet at the corner was another step (`s_020`, 9.1). Pulling the patch to 29.1 changed `s_021` only, so a 29.1 round ran into a 9.1 round: the kernel could not make it ("the faces next to it are not wide enough") and the fallback made the straight edges only, leaving a hook and stray lines.

**What is built (`in_2369`; not run, not seen in the page).** A face that is neither flat nor a cylinder and has a fillet or chamfer step behind it (a corner patch) now carries the other round steps that meet at it (`faceedit.ts`, `cornerRounds`, `FaceEdit.edgeSize.also`): the steps whose rounds the patch's own step names among its edges (`enames` `x_<step>:round`), the steps that name a round of it, and the steps whose round faces touch the patch's mesh. One number sets all of them to the same size (a chamfer's second distance scales with its own first), and a fillet/chamfer switch applies to all; one undo takes it back (a batch). A step whose size is locked (`locked: 1`) stays as it is. Pulled back to nothing, all of them are removed. The arrow of a single edge's own round face still changes that edge's step only.

**The AI's answers to the questions it asked (not contradicted by the human):** all the rounds at the corner, not only those of one step; a fillet and a chamfer meeting at a corner get the same number; a locked one is left alone.

**Not known / not done.** Whether the corner patch's own step is found for every corner (it is found by the size of the face or its name, `edgeStep`); whether equal rounds of that size are always makeable (they are the kernel's easy case, but a round still cannot be bigger than the faces it rolls on, and then the saturation of `dec_edits_saturate` is what applies); the per-edge saturation of the three-edge fallback of `model_70` is not changed.

## Rationale

The human thinks of the corner as one thing whose rounds follow each other; the file keeps one step per round, so the pull sets them together. Equal sizes also remove the failure in `model_70`, where a small round next to a large one could not be blended.
