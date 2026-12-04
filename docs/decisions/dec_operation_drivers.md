---
id: dec_operation_drivers
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_1861
date: 2026-12-03
depends_on:
  - dec_operation_packaging: this is the addendum its "Amended after the review" section asks for before the second slice; if the packaging rules change, the drivers do
  - dec_task_handles: the three handles (orb, pull arrow, grab) are the only ways to drive an operation; each operation below says which
  - dec_unified_orb: the orb's modes (move, turn, panes, a second arrow for a count) are what the copies and the revolve use
---
# What drives each operation, what replaces `Ghost`, and the ordered pick list (before the second slice)

Written after reading the code (`interaction/operation.ts`, `controllers/tasks.ts`, `controllers/selection.ts`, the engine's `pattern`, `mirror`, `revolve`, `loft` and `sweep`). Three facts shape it:
1. **`Operation` has one pull arrow and no orb.** Move and turn are not an `Operation` at all: they are `controllers/bodymovecontrol.ts` and the orb, with their own steps (`interaction/bodymove.ts`).
2. **`Selection` holds one `Picked` of one kind** (a sketch's parts, or a body's faces and edges, or one region). The tools read only `needs[0]`. A tool that needs a region and then a line (revolve), a profile and a path (sweep), two or more regions (loft) or a body and a plane (mirror) has nowhere to keep what it was given.
3. **The engine's revolve, loft and sweep take whole sketches**, not a region of a sketch as extrude does (`region.pick`); sweep's path is straight legs only; loft needs the same number of lines in every section.

## 1. What replaces `Ghost`
**Decided (`in_1860`): the two ghosts stay.** Not removed. The packaging entry said "`Ghost` goes"; the code says otherwise: extrude and push show their ghost at once, while the preview worker's answer (R18) comes some time after each change (newest first), so the ghost is the feedback in that first moment (`main.ts`: the ghost is drawn only while there is no preview). **Rule: `Ghost` keeps its two forms (a prism, a face moved) and gets no third; a new operation has `ghost: null` and shows the preview worker's real result.** Hollow already does this. If the human finds a new operation's preview too slow to follow a drag, the fix is the preview's speed (a coarser tolerance while dragging), not a ghost of its own. 

## 2. What drives each operation
`OpNumber` gains what a count and an angle need: `step` (what the arrow keys add: 0.1 mm, 1 for a count, 1 degree), `min`, `integer`, `unit`. `numbers` may be empty (sweep and loft have only chips). `Operation.arrow` becomes `Operation.handle`: a pull arrow as now, or an orb (`{ frame, modes }`, with `withFrame(frame)` giving the operation the frame was moved to), or none. The orb is the one that exists (`dec_unified_orb`); an operation says which modes and which second arrow it has and nothing more.

| Operation | Needs, in order | Handle | Numbers (first is the arrow's) | Engine step |
|---|---|---|---|---|
| Hollow, chamfer, extrude, push | as built | pull arrow | as built | as built |
| **Mirror** | a body; then a plane (a face or a line clicked, or the orb placed) | the orb, as the sketch plane's is: the plane is what it moves | none | `mirror` (there) |
| **Repeat, linear** | a body | the orb in move mode: its movement is the step from one copy to the next; the short second arrow is the count | `count` (whole, 2 or more, arrow keys +1) | `pattern` linear (there) |
| **Repeat, circular** | a body; the axis is the orb's chosen ring | the orb in turn mode, its pivot the axis | `count`, `deg` (the whole turn, 360 at first) | `pattern` circular (there) |
| **Copy** | a body | the orb in move mode | none (a linear repeat of 2) | `pattern` linear, count 2 (there) |
| **Scale**, uniform and per axis (`in_1860`; the old prototype had both, `dec_scale_axes`) | a body | the orb in scale mode, as the old gizmo: an arrow for each axis, one diagonal arrow for all together, the panes | `k` for all together, or `kx`, `ky`, `kz` (each above nothing; 1 at first) | uniform: **new** `scale` (the kernel's transform about a point; faces keep their ids). Per axis: **new** `stretch`, as `dec_scale_axes` option 1 (accepted): the recipe is stretched, not the solid (the sketches' points along the plane's axes and the distances along the third), so bodies made of extrusions aligned to the axes stay exact prisms and cylinders; a body that is not is refused with the reason. The kernel build has no general transform to stretch a solid with |
| **Revolve** | a closed region; then the axis, which is the orb: it begins on the plane's own axis, and a click on a line or an edge of a sketch puts the orb there (its point and direction are the axis), as the old prototype's (`in_1860`) | the orb in turn mode: the angle is its ring | `deg` (1 to 360, 360 at first); advance (a screw) later | `revolve` (there), **needs a region pick** |
| **Sweep** | a closed region; then an open path | none | none; chips | `sweep` (there, straight legs only: **the path of lines and arcs is ported**, `in_1860`) |
| **Loft** | two or more closed regions, in order | none | none; chips (smooth, ruled) | `loft` (there, same number of lines only: **matching sections of different line counts is ported**, `in_1860`) |

A copy of a body is a body of its own (named from the body it copies, as the engine does). The sketch's mirror, repeat, copy and offset are the same entries with the sketch as target (`dec_operation_packaging` 4) and come after the body's.

**Built (`in_1862`, typecheck only): the number fields and the handle's name.** `OpNumber` has `step`, `min`, `integer`, `unit`; `okNumber` and `stepped` (`interaction/operation.ts`) are what the controller uses for the arrow keys and for a typed value, so a count that is not whole or is below its least is refused and the operation stays; `numbers` may be empty (`activeOf` is then null); `Operation.arrow` is `handle` with a `kind`. **Only the pull arrow exists** (`PullHandle`, `kind: "pull"`): the orb variant is added with mirror, the first operation that uses it, not before (a variant nothing builds would be code nobody has seen work). K89.

## 3. The ordered pick list
One small pure thing, `interaction/picklist.ts`: `PickList(needs)` holds `{ need, pick }[]` in order, `add(pick)` takes a pick if it is of the kind the current need asks for (a region for `region`, a face or a line for `plane`), says which need is next, and when it is full (a `many` need is full by right click or Enter, with its least number met). It is not a second selection: a pick the tool takes is shown by the selection's own highlight, and the sentence on the notice line says which pick comes next ("Loft: pick the second shape (2 of at least 2)"); **no new overlay**. What is already selected when the tool is armed fills the first need if it fits (as now). Picks across planes (loft) are regions of different sketches, each by its plane's key and a place inside it (`RegionPick`).
The three factories of `controllers/tasks.ts` (`extrude`, `face`, `move`) become the one `operate(spec, resolver)` of `dec_operation_packaging` 2: it walks the needs with the pick list, and when it is full calls the resolver (the `operationFor` of `bodyops.ts`, or a region's) to get the `Operation`. Move and turn stay the orb's own (`mover`) until the operation's handle can be an orb; then they are folded in.

## Sweep and loft work as the old prototype's did (`in_1861`)
The human asked for the new app to do sweep and loft like the old prototype. What that is, from the old code (`app/src/interaction/sweep.ts`, `loft.ts`, `app/src/compiler/loftmatch.ts`, `app/src/operation/path.ts`), to be ported and each behaviour written as a requirement row before it is built: **sweep**: a closed figure carried along a path of lines and arcs drawn anywhere, the path named by its lines so a later edit of them is followed; two placements of the shape (chips: on the path, or where the sketch is, `dec_sweep_modes`); a wireframe preview. **Loft**: two or more closed sketches in the order picked, joined side to side; sections of different numbers of sides matched by `loftmatch`; chips for smooth or ruled, the start point shifted, an outline reversed, a section split; the start points shown; a wireframe preview (here: the preview worker's result). Where the old behaviour is not clear from the code, the row says so and the human is asked.

## 4. Order, and the test
Slice 2: `OpNumber`'s fields and `handle`, then mirror, repeat, copy (no engine piece), then `scale` (one engine piece). Slice 3: the pick list, then revolve (region pick in the engine), loft, sweep. Each slice repeats the test of `dec_operation_packaging` (no controller, overlay or handle of its own; preview and refusal free; the lines counted against the old code for the same behaviours).

## The human's answers (`in_1860`)
1. **Ghosts: keep the two.**
2. **Scale: the old prototype had per-axis and uniform; learn from it.** Both are built (the table), per axis by stretching the recipe as `dec_scale_axes` decided. Uniform comes first in the slice because it needs no recipe rewrite; per axis follows as its own piece.
3. **Sweep and loft: take what the old prototype did.** (The question was whether the engine's limits are lifted before or with the page side.) The old sweep followed a path of lines **and arcs**, and the old loft joined sections with **different numbers of sides**, matching their outlines (`app/src/compiler/loftmatch.ts`, with chips to shift the start, reverse and split; `app/src/operation/path.ts` for the path). The new engine's `sweep` takes straight legs only and its `loft` the same number of lines in every section, so the engine pieces are ported in slice 3 with their page side, not left for later; the chips of the old loft (smooth or ruled, shift, reverse) are chips of the operation.
4. **Revolve: the orb, and a click on a sketch line or edge puts it there** (the table).

## Rationale
The three facts above are what the first slice did not have to face (one pull arrow and one number were enough). Writing down which of the three handles each operation uses, and the one list that collects its picks, keeps the second and third slices to entries and descriptions instead of a controller each, which is what `dec_operation_packaging` is meant to prove.

**Built (`in_1863`, typecheck only): mirror, the first operation driven by the orb.** `OrbHandle` (`kind: "orb"`, `id`, `frame`) joins `PullHandle`; `Operation.withFrame` takes the frame the orb was moved or turned to; `mirrorOp` has no number and no option and plans one `mirror` step (`mirrorSteps`); the orb starts at the +X side of the body's box with the plane normal along X; the controller says `orbDriven()` and the page routes the orb's target and `set` to it (`main.ts`). Not yet there: the plane drawn as a pane, a click on a face or line as the plane (waits for the PickList). K90.

**Built (`in_1864`, typecheck only): repeat, in a line and round an axis** (`repeatOp`, `repeatSteps`, `body:repeat`). One operation with two chips (the table's two rows are one tool, as the bar has one place for it): the orb's place is the step, or its own axis is the axis; `count` is 3 at first, `deg` appears round an axis. Differs from the table: no second short arrow for the count (the number is typed or stepped, as K89), and the orb stays in move mode, not turn mode: the orb's own axis is the one chosen (turning the orb turns the axis). K91.

**Built (`in_1865`, typecheck only): copy** (`copyOp`, `body:copy`): the orb is where the copy goes; one `pattern` linear step of count 2; shares the orb's start with repeat. K92.

**Built (`in_1866`, typecheck only): scale, all together** (`scaleOp`, `scaleSteps`, `body:scale`; engine `scale` step and `K.scale`, the kernel's `gp_Trsf` scale through `BRepBuilderAPI_Transform` as move and turn are). The orb is the pivot and the one number the factor; the orb's scale mode with an arrow for each axis, and per axis (`stretch`), are not built. The kernel call is proven by `next/dev/orb-ops-check.ts` (`in_1867`: scale by 2 is 8 times the volume and the faces keep their ids; a refused factor of nothing; the linear and circular patterns, mirror and copy as the orb operations make them). K93.

**Built (`in_1868`, typecheck only): scale each way alone** (`interaction/stretch.ts` `stretchRecipe`, the chip "Each way alone" on `scaleOp`, `Plan` gains `refuse`). The stretch is a plan that rewrites the whole recipe, so it has no step of its own and the step list shows no entry for it (the model is as if drawn that size); undo goes back to the recipe before. Whole model only (the chip is off with several bodies). Not built: the orb's scale mode with an arrow for each axis. K94.

**Built (`in_1871`, typecheck only): revolve** (`revolveOp`, `revolveSteps`, the Revolve tool of kind `extrude` with arg `revolve`: `createOperations`' `start(mode)` says what a click in a closed figure opens, `ToolHost.extrude.start(mode)`; `Operation.label` names it in the history). The orb is the axis, begun on the figure's left side along its plane's v axis; the number is the angle. **Found while building it:** per-axis scale refused every sketch the page makes (`stretch.ts` knew only the engine's `sketchPolygon` and `sketchCircle`, not the constrained `sketch`): it now stretches `sketch` (points, circles, picks, dimension numbers; refusing the relations that would not hold). K96, K94.

**Loft, first piece built (`in_1873`, typecheck only): the engine's matching.** `engine/steps/loftmatch.ts` (the old `loftmatch` for straight sides: split to match, reverse, shift; pure) and the `loft` step's params `split`, `shift`, `rev` (K97, K98; an engine check in `dev/orb-ops-check.ts`, written, not run). **Limits found:** the engine's loft takes the corners of straight sides only (`profilePoints` drops an arc's mid point and refuses a circle), so the old loft's *circle turned into arcs* and arcs in a section are **not** possible until the kernel's loft takes wires with arcs (one more engine piece); a loft whose sections hold holes is not built either (the old one lofted the holes and cut them).

**What the old loft did, read from its code, for the page side to be built (each becomes a row when built; the ones marked ? are the human's to say):**
1. Two or more closed sketches, picked in the order they are to be joined, each in a plane of its own; the first is the step's figure, the rest its siblings.
2. Chips: Smooth or Ruled; Split to match; for each sketch with sides, Start k (the start moves to the next corner, a dot shows it) and Reverse k.
3. A number at each start dot: the start corner, 1 to the number of sides, a typed number moves it.
4. The distance from each sketch to the next, as a number on the line between their middles, measured along the earlier sketch's plane normal (chip Along normal) or along the straight line (chip Straight line); typing it moves that sketch and all later ones along that line. ? *The new app has no such number yet: do you want the distances as numbers of the loft (the first one the arrow's), or do you place the sketches by hand and have no distance number?*
5. Where the sketches have unequal sides and Split is off: refused, in words, with what to turn on.
6. The loft joins or cuts a body it meets, as an extrusion does. ? *In the new app an extrude joins the body as it is now (add) or cuts when pulled in: should a loft add only?*
7. Not built in the old one either: a point at an end (cone, dome), dragging the start dots, guides, tangent ends, a looped loft.
8. Preview: a wireframe; here the preview worker's result.

**Loft, page side built (`in_1875`, typecheck only):** `loftOp` (`interaction/operations.ts`, a `LoftOperation` with `sections`), `loftSteps`, the Loft tool (kind `extrude`, arg `loft`), `Operation.withPick` (a click in another figure while it is open: `controllers/operationcontrol.ts`) and `Operation.say` (the pick list's sentence on the notice line), the pick list in use for the first time. **Answers I took, to be said otherwise by the human:** the distances between the sketches are **not** numbers (the shapes stand where drawn; the old loft moved them by typed distances) and the loft **adds only** (it never cuts). **Also changed:** an operation whose plan is refused (`Plan.refuse`) is now said and **stays open** instead of closing. Not built: the shapes picked are not shown lit (the selection holds one value), start dots, holes in a shape, arcs and circles (the kernel's loft). K99.
