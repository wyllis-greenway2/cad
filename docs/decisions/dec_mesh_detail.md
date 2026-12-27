---
id: dec_mesh_detail
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_3813, in_3814, in_3817, in_3819
date: 2026-12-27
---

# A mesh body can be given fewer or more triangles

Mesh detail (Shape, Sculpt) works on one mesh body that is already made (the Detail mesh tool sets the coarseness only of what sculpting makes). A slider goes over 5 to 100 percent, and above that splits every triangle into four, once or twice, as far as a mesh body's limit allows. The result is shown with its triangle edges and count before it is kept. Done keeps one History step, `meshDetail`, on top of the body as it was, so Undo takes it back.

Finer adds no detail: it is for sculpting or bending afterwards. A body with exact faces is refused.

Opening it again on the same body changes that step, so the finer mesh under it can be had again (100 percent removes the step). A body sculpted since cannot go back without losing the sculpting: the tool says so and works on the body as it is. A setting that would not leave a closed surface is refused in the preview; if a step fails only since the change, the change is taken back and said. Very coarse thin parts get a warning, not a check.

## Rationale

The owner asked to make a static mesh coarser or finer, seen first and undoable.
