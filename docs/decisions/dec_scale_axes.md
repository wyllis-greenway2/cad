---
id: dec_scale_axes
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_387, in_388, in_2703, in_2705
date: 2026-11-15
depends_on:
alternative_to:
---
# Scaling along x, y or z alone, or all together: the recipe is stretched

`in_387` asks for the scale tool to scale along x, y or z independently or all together, perhaps with x y z arrows and an extra arrow for "all together". Today scale is one number, uniform, about a pivot (`scale` step, `transform` in the kernel, `Rigid.k` for the sketches that follow).

**Finding.** The kernel build has no shape-level general transform: `gp_GTrsf` exists but `BRepBuilderAPI_GTransform` is not in the wasm build (checked), so a solid cannot be stretched along one axis by the kernel as it is. Stretching also turns flat faces and cylinders into free-form surfaces, which the app's face editing, anchors and select-similar rely on being flat or round.

**Decided (`in_388`): option 1.** The options were:
1. **Stretch the recipe, not the solid:** a per-axis scale rewrites the sketches and distances the body was made from (profile points along the plane's axes, extrusion depths along the third), so the result is still exact prisms and cylinders-become-ellipses are not needed; works for bodies made of extrusions aligned to the axes, refused for the rest (with the reason). Most work, best result for printing parts.
2. **Per-axis scale only where it is exact:** boxes and prisms (a body whose faces are all flat and axis-aligned) are rescaled by moving their faces; anything else offers the uniform scale only.
3. **Rebuild the kernel with the general transform** and accept free-form surfaces after a stretch (face edits and anchors then stop working on that body).

Uniform ("all together") scale with the new arrow layout can be built at once under any option. **Recommendation:** option 1 (or 2 as its first slice), uniform arrow first.

**Changed (`in_517`):** the handles are arrows with heads (no balls), all standing at the middle of the body and as long as the mover's, so on a thin body they are apart and not tied to the body's corner. The all-together arrow runs out along (1, 1, 1), at the same angle to X, Y and Z (for a drawn figure: along the sum of the axes of its plane). *AI's pick of the two layouts offered in `in_517` (the other: the opposite corner, pointing away from each axis): the human has not said which; say if the other is wanted.* **Bug fixed:** a pull on a second axis made the first axis's factor again on the body already stretched (X pulled to 2, then Y: X came out 4). A stretch along axes is now a *live* operation (`isLive`): a later pull takes the earlier step out and makes it again with the totals.

## Rationale

Recorded because production code for it needs an accepted entry (`CLAUDE.md` rule 9) and the choice changes how scale is built.

## A fixed point for Scale, and a typed target size (`in_2689`, `in_2703`, `in_2705`; built 2026-12-13, see "Built" below)
From the walkthrough of `in_2689` (section 12 of `docs/reviews/migrant_walkthrough_2026-12-12_features.md`, part of item F6): a choice of the point a scale is made about (the middle as now, the bottom middle, or a picked point) and a field that takes a length ("make it 80 mm long") and turns it into the factor. The owner asked what was meant (`in_2703`: "F6 what do you mean? scale to a point? like you could click a destination point to scale to?") and the next message (`in_2704`) did not come back to it. The AI put it again as point 8 of the ten after `in_2704`: Scale gets a choice of the point that stays still and a typed target size. The owner (`in_2705`): "8 sure".

**Approved:** (1) the person can choose the point a scale is made about, the point that stays still; (2) a size can be typed in place of a factor, and the app turns it into the factor. **Not said, left to the build and to be marked there as the AI's:** which points are offered and which one a scale starts on (the proposal had the middle as now, the bottom middle, or a picked point); where the size is typed and which of the body's lengths it means; how it sits with a stretch along one axis (above).

### Built (2026-12-13, third pass; `app/src/interaction/scalepoint.ts`, tests in `app/test/scalepoint.test.ts`, written to be run later and not run)

**The point that stays still.**
- The scale of a body now carries the orb every mover has (`in_440`), where its arrows start: it is the mark of the point that stays still. It begins at the middle of the body (of several bodies: the middle of their middles, `in_2582`), as before.
- A click on the orb selects it, with the app's existing orient mode: a click on a corner, an edge or a face of the body then puts the point there (a corner: the corner; an edge: its middle; a face: its middle; a circle: its centre). The orb's own arrows move it, a number can be typed for its place along X, Y or Z, and the orb can be dragged, when it sticks to the same places. A click on the orb again, Enter or a right click keeps the point; Esc puts it back.
- The bar of an open Scale has two buttons under "Scale about": **Middle** and **Picked point**. Picked point begins the picking (and ends it, pressed again); Middle lets a picked point go. The one in force is lit.
- All of Scale works about that point: the all-together arrow, a typed factor, a typed size, and the stretch along X, Y or Z.
- **Stored on the step, old files as before.** Nothing was added to the file format: a scale step already kept the point it is about (`px`, `py`, `pz`), which until now was always the middle. A scale opened again from the History list comes back with its point (the orb stands on it), and a step with no point is about the middle of the body's box, as the kernel always took it.

**The typed size.**
- A scale all together shows two boxes in its number chip: **Factor** and **Size X** (or Y or Z). A length typed in the size box makes the factor that gives the body that length; a factor typed or pulled makes the size box show the length it gives. The left and right arrow keys go between the two boxes; a click in either works on a touch screen.
- A scale along axes shows, in the bubble at each axis arrow, the factor and beside it the **Size** along that axis; a length typed there sets that axis's factor alone.
- The lengths are those of the body's box as the scale began (for a scale opened again: before that step), so the size shown is the size the body will have.

**After review (2026-12-13, same pass; two defects a reviewer named, both real, both fixed):**
- *A size typed after the arrow was pulled was wrong.* Letting go of the all-together arrow makes a step and leaves Scale open, but the lengths were still those from before the pull: a 40 mm box pulled to 80 read "40" in its size box, and "80" typed made a 160 mm body. The lengths are now measured again when that pull makes its step (`sizesAfterStep` in `scalepoint.ts`, called where the arrow is let go in `control/handles.ts`), and a size typed before the pull is let go, so the box reads what the body is now and a length typed is the length it gets. A stretch along axes and a scale opened again from the History list are not changed: their factors are totals from the lengths as begun, and each pull takes the earlier step out and makes it again.
- *The bar said "Orient the mover" while a scale's point was being picked.* It now reads "Scale about a picked point", with "Click the point that stays still" beside the buttons and the Scale icon (both wordings are the AI's, in `SCALE_POINT_WORDS`). Move and Turn keep "Orient the mover".

**The AI's own choices, for the owner to confirm or change (none was said in `in_2705`):**
1. *Which points are offered:* the middle (the start), or any corner, edge middle, face middle or circle centre picked on the model. The proposal's "bottom middle" is not a button of its own: it is the middle of the bottom face, one click with Picked point.
2. *The mark is the mover's orb,* not a new mark, and picking reuses its orient mode (the body is drawn as wireframe while a point is picked, as for Move and Turn). Unlike the mover's, the scale's orb is never turned: a scale works along the world's X, Y and Z.
3. *A face clicked gives the middle of the face,* not the spot of the click (for Move and Turn the orb goes to the spot clicked): a middle can be found again and is what the owner's task named.
4. *Which length the one size box means:* the body's longest side as the scale began, named by its axis ("Size X"). The other choice was a size box for each of X, Y and Z in the one chip (four numbers in it); say if that is wanted.
5. *The words:* "Scale about", "Middle", "Picked point", "Factor", "Size X", "Size". (SolidWorks says "Scale about: Centroid"; "Middle" is the app's word everywhere else.)
6. *The two bar buttons are not stepped into by Tab:* Tab lands on them and Shift+Enter presses one, as for the bar's switches, because Picked point waits for a click and Middle would let a picked point go.
7. *No new key binding.*

**Not built, and why:**
- *A drawn figure's scale* (a sketch figure selected, no body) keeps its middle and its one factor: the task named the body, and a figure with arcs has no exact box to read a length from yet.
- *A stretch along axes is still not a step that can be opened again* (it rewrites the recipe, above), so its point is used when it is made and is not kept after the Scale is closed; while the Scale stays open, moving the point after an axis was pulled takes effect at the next pull or Enter.
- *The point is a place, not a tie to the corner or face it was picked on:* if an earlier step is changed so that the corner moves, the scale is still about the old place. Tying it would need the lasting names of `dec_stable_reference_mechanism` on the scale step; not asked.
- *No choice of the size in the History list's plain numbers:* the step's row still says "Scale × factor"; the size is typed with the step opened again.
