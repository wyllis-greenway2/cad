---
id: dec_tool_region
kind: decision
status: provisional
origin: ai-proposed-human-approved
human_input: in_2498, in_2499, in_2500, in_2504, in_2510, in_2511, in_2522, in_2531, in_2532, in_2536, in_2538
date: 2026-12-10
depends_on:
  - dec_tool_preview: this entry replaces the sampled walls of its rule 5 for a pull; the body-plus-tool drawing, the blue and the eps of rules 1 to 4 stay
  - dec_one_pull_push: the region is the kernel's own step of the face pull (the slab between the old and new plane, cut by a solid for each neighbour), so the preview cannot differ from it
  - dec_drag_preview_without_kernel: kernel answers per drag value lagged (7 to 50 ms each, about 190 ms behind); this entry asks the kernel once
---
# A pull is drawn from the kernel's own region, clipped on the graphics card

**Asked (`in_2498` to `in_2500`):** the preview should be exactly what the kernel will do, and still fast. **Approved to build (`in_2510`, `in_2511`), after the prototype `prototypes/region-slice` (`in_2504`); provisional until the human has tried it.**

## The rule
1. **Once, when a flat face's arrow is shown (the face is selected; before the arrow is pressed, `in_2532`), the kernel is asked for the region of the pull at a far reach `H`** (twice the body's diagonal and 20): the face's own `faceExtend` with a `region` flag, which stops after the slab has been cut by the solid of each neighbouring surface and before it is joined to the body or taken from it. It is asked through the kernel's export queue (`exportMesh`), so it does not replace the session's drag answers. The graph is the session's steps without the rounds and chamfers that end the list (the pull is made before them and they are made again after it, `dec_one_pull_push`), plus the step.
2. **While the arrow is dragged nothing more is asked of the kernel for the tool.** For a pull to the value `h` the tool is that region cut by the plane `h` along the face's normal: the graphics card clips it there and caps the cut (`ui/view/toolpass.ts`), the outline of the cut is the cap's edge. The region at `h` is the region at `H` cut at `h` because the neighbours do not depend on the value (measured on `model_90`: the region 17 to 32 ms, once; the clip and cap 0.15 ms a frame).
3. **What it covers.** A pull (a positive value) of a flat face that has a plain region. **Not covered, and drawn as before by the sampled tool (`toolOf`, `neighbours.ts`):** a push or a cut (the cap needs the stencil bits its boolean uses); a round wall; an edit of a step; a face whose neighbours are tangent round walls (the kernel moves them with the face and makes no region) or are a cone, a sphere, a torus or a free-form surface (the kernel refuses them); a request the kernel refused or lost. **While the answer is awaited the sampled tool is not drawn** (`in_2531`, `in_2532`: it sprang a spike on `model_97`'s first drag): the body stands as it was and the face alone is drawn where the arrow has taken it, with no walls, until the region arrives. A region that failed when the arrow was shown is asked for again only when the arrow is dragged.
4. **A face that carries a round or a chamfer on its edge is not drawn from the region** (`in_2535`, `in_2536`). The region is the plain pulled piece and the round is made again only when the step is made, so the pull showed a block with the old round left under it while a push carried the round. Such a pull is drawn by the sampled tool, as the push is (`sweepOf` says the face carries a slope). The sampled tool starts from the kernel's picture of the body but works the moved shape out in the page: it can differ from what the kernel makes (a round that no longer fits at the new place).
5. **The blue** (the pulled face hidden behind the body) is not drawn for a region tool; the pulled face is the teal cap.
6. **Known limits.** The region is meshed once, finer than the screen's (0.02 mm, 0.1 rad: it is small, and the coarse mesh showed the round walls as flat facets, `in_2522`); a pull longer than `H` stops at `H`; the cap's outline is the section of the region's mesh, not the exact curve; first-time checks in a page of a pull with a carried round, a cylinder neighbour at the far reach and a body with several lumps are open.
7. **The sampled tool gives way to the kernel's answer (`in_2537`, `in_2538`, to be tried by the human).** While the arrow moves and the kernel is behind, the sampled tool is drawn. When the kernel's answer for the value the arrow is at has come, that answer is drawn instead. The tool's moved surface is compared with that answer once (`ghostShare`, the measure of `dec_arrow_ghost`: 70 per cent of the sampled triangles within 0.5 mm); when it does not match, the sampled tool is not drawn again until the arrow is let go, and the kernel's answers are, a little behind the arrow. The region tool (rule 2) is not compared: it is the kernel's.

## Rationale
The sampled walls (`in_2484`, `in_2485`) were a second solver that had to agree with the kernel's and sprang a spike on `model_90`. Taking the shape from the kernel cannot disagree with it. The prototype showed the region is small (72 triangles on `model_90`), cheap to ask for once and exact to clip, where asking per drag value costs the lag that `dec_drag_preview_without_kernel` measured.
