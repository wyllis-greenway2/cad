---
id: dec_sketch_body_isolation_2026_12_14
kind: decision
status: provisional
origin: ai-unreviewed
human_input: in_2816
date: 2026-12-14
depends_on:
  - dec_sketches_told_apart: sketches are things of their own; this entry keeps one from moving another
  - dec_cross_section: the plane's cut is changed to name the bodies it cuts, and its bar holds only the sketch icon
  - dec_hollow: the hollow now names its body in the step
alternative_to:
---
# A sketch, a cut or a hollow acts on what the person chose, and nothing else

The owner (`in_2816`) wants a sketch that refers to other sketches or bodies by snaps and constraints not to be attached to them, a cross section to cut the selected body only, and a hollow to act on the one body selected. What the AI built from that (all by reading; nothing run or seen):

- **Sketches.** With a sketch open, a tap on another sketch's part offers only "Edit <name>" (no bubbles, arrows, drags or delete); snaps to it still work. In the solver, a relation whose first part is of one sketch reads the corners and circles of another sketch on the same plane as fixed references (`compiler/solve.ts`); a drawn figure is written first in the relation. Parts without a sketch id solve as before. The bar's sketch name is an editable box (`ui/toolchip.ts`), a name typed before the first figure waits in `sketchOn.pending`.
- **Cross section.** The plane is placed at the middle of the selected bodies and carries an optional `Plane.bodies` (body ids; absent = all bodies, as old files); only those bodies are cut, capped and clipped. The bar holds one round "sketch on this plane" icon; "Stop cutting" is gone from it (the owner's `in_2816` over `in_2704`). A body some planes cut and others do not is still clipped by all of them in the picture.
- **Hollow.** A new hollow writes `fbody` and a probe point inside the body; with several bodies a hollow whose body is gone fails with a message instead of hollowing every body (an old step without `fbody` reads as before). The preview keeps the stable surface and the moving one for the selected body only.

## Rationale

`in_2816` asked for each; the numbers and the way (weight of references, the field's name, failing a hollow whose body is gone, the second pass that lets a sketch follow one it refers to) are the AI's own and not reviewed. Provisional until the owner has seen them work.
