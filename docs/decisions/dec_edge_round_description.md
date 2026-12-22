---
id: dec_edge_round_description
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_2233, in_2234, in_2237, in_2241, in_2256, in_2258, in_2270, in_2278
date: 2026-12-08
depends_on:
  - dec_rounds_belong_to_edges: the description is about the edges a fillet or chamfer belongs to, and what the step records stays what an edge's own history can find again; a change there changes what the description may hold
  - dec_chamfer_two_distances: the faces, arrows and Swap faces it describes are that decision's, and `in_2224` and `in_2226` changed them
alternative_to:
---
# What can be done to an edge is worked out once, in one place

**Asked** (`in_2233`): "instead of having zillions of edge cases, should we just have a unifying rule and singular declaration and group somewhere in our code?" The AI's answer was yes, and the human asked for this entry (`in_2234`). **Approved (`in_2237`: "approve it, do all three stages"); built as below.**

## The problem, as it stands

The same few facts about the edges a person has selected are decided again in several places, each with its own conditions, and each fix of this session (tangent edges, a round neighbour, a reopened step, the bar before a pull) patched one of them:
- `startOp`, edge case (`interaction/operations.ts`): leaves out edges with no corner, refuses if none is left, builds the arrows' places and `vary`, `rimVary`, `max`.
- `chamferFaces` (same file): which faces the two distances can lie along, and in which order (including the round face beside one flat face).
- `sizeKinds` (`interaction/options.ts`): which choices are offered (Variable needs `vary`, Two distances needs a face, Swap needs two).
- `gizmo.ts`: asks again for `vary`, `last.ends` and two faces before it draws the two arrows; `entry.ts` asks again for the bubbles.
- `autoRoundOp` (`options.ts`) and `confirm` (`frame.ts`): when the bar shows.
- `edgeStep` (`interaction/faceedit.ts`): which face belongs to which step.
- the kernel's `edgeMod` (`compiler/kernel/occt/interpreter.mjs`): which face is the first one.

## The rule

**One function, `roundCapabilities(scene, edges)`, says everything the other places need, and they only read it.** Proposed shape (names are the AI's):
- `edges`: the selected edges that can be rounded, each with its kind (`flat-flat`, `flat-round`, `rim`, `curve`, `tangent`), its ends and middle; `dropped` with a reason for the ones left out; `ok: false` with the line for the person when none is left.
- `faces`: the faces a first distance can be measured along (flat or round), in a fixed order, each with its direction at the edge, a point on it and where an arrow along it lies; empty unless the edges share a face.
- `kinds`: the choices offered, as data (fillet, chamfer, constant, variable, two distances, swap, sections), each with `on`.
- `limit`: the largest size (`max`).

`startOp` makes it once and keeps it on the operation (`Op.round`); the options bar, the gizmo, the bubbles, the controller's `sizeKind` and `autoRoundOp` read it; a reopened step (`reopenRound`) makes it the same way, from the body before the step. What a step records stays small and stable: the edge's lasting name, the first face's direction (`face`), the numbers. The kernel keeps its one edge-relative lookup of the first face (`dec_rounds_belong_to_edges`: the face is found beside the edge, never by where it was).

## Stages

1. **Build it beside the old code.** `roundCapabilities` in one file (`operation/roundcaps.ts`, with `meetsSmoothly`, `roundNeighbour` and `facesOfEdge` moved or called from it); `startOp` stores it; nothing reads it yet. Seen in a page that it says what the old code says, for the bodies this session used (cube, shallow arc, tangent semicircle, rim, several edges, edges with no common face).
2. **Move the readers one at a time** (options, gizmo, entry, controller, `autoRoundOp`), each seen in a page after, delete the check it replaces.
3. **Then the same for `edgeStep`** (the face of a step by its name, `in_2226`) so that it asks the description, not its own geometry.

## What it does not change

How the kernel makes a round or a chamfer, the steps in files already made, the order a body is made in, and the interface a person sees (this is meant to be invisible).

## Choices for the human (answered, `in_2237`)

1. Do it, in the stages above, or only stage 1 and see. **All three stages.**
2. The place: a new `operation/roundcaps.ts` (recommended: it needs the scene and nothing of the interface), or inside `operations.ts`. **`operation/roundcaps.ts`.**
3. Whether the same should later be done for a face (push / pull has its own set of conditions: `faceKinds`, `chosenFace`), by the same rule. **Yes (`in_2241`): see "The same for faces" below.**

## Risks

It touches `operations.ts`, `options.ts`, `gizmo.ts`, `entry.ts`, `controller.ts`, `frame.ts` and `faceedit.ts`; the only check is looking at a page, and the tests that read `sizeKinds` and options (`gizmo.test.ts`, `variablefillet.test.ts`) would need bringing up to date in a testing session (`in_1384`). The AI has not read every reader: stage 1 starts by listing them all, and anything found that decides this too is added here before stage 2.

**Since (`in_3017`; the owner: "I had a fillet and chamfered offered on cylinder rim last time I checked"; the how is the AI's own, no test run): a rim in two half circles.** A rim the kernel keeps as two half circles, each the other's twin, was counted as neither straight nor a rim, so the bar offered nothing (row 25 of `docs/reviews/modelling_session_2026-12-17.md`). `kinds` in `operation/roundcaps.ts` now gives Fillet and Chamfer for it. Constant / Variable stay with a rim of one closed edge: on two halves each half would get its own start and end, which is untried.

## Rationale

Every case added so far was a new combination of the same facts (what the faces beside the edge are, whether they share a face, whether the edge has ends, whether a step is open), and a new condition in each reader that cared. One description turns a new case into one change in one function, and makes "does the bar show, are there arrows, is Swap offered" follow from the same answer instead of agreeing by accident.

## What was built (`in_2237`, Handoff 1892)

- **`operation/roundcaps.ts`** has `roundCapabilities(scene, refs)` giving `{ edges, dropped, vary, rimVary, limit, faces, twoDistances, swap }` (or `ok: false` with the words); `facesOfEdge`, `roundNeighbour`, `meetsSmoothly` (from `operation/rims.ts`) and `edgeLimit` (from `interaction/operations.ts`) live there. `startOp` makes it once and keeps it as `Op.round`; the Op's `vary`, `rimVary`, `max` and `chamfer` are gone (the compiler found every reader).
- **Readers now only read:** the options (`sizeKinds`: Two distances is `round.twoDistances`, Swap is `round.swap`), the arrows and bubbles (`gizmo.ts`, `entry.ts`), the keys (`modal.ts`, `controller.ts`), the size limit (`operations.ts`), a reopened step (`roundedit.ts`), `frame.ts`. `chamferFaces` is a plain read of `round.faces`.
- **Checked in a page:** 16 selections on four bodies (a cube; a body with a shallow arc side; one with a tangent semicircle side; a cylinder) with the old code and the new one gave the same operation, bar, arrows and answers to Two distances / Swap / Variable; the reopened bevel beside a round face, Swap and Enter, and a swapped chamfer through pushes, gave what they did before.

**Not as proposed (said, not hidden):** (1) *Where each arrow goes* (`Op.edges`: the middle, direction and ends of each edge) is still made in `startOp`, with `curveMid` and `edgeDirection`; moving it is a smaller step still to take. (2) `kinds` is not data: the options code turns the flags into its list. (3) *Stage 3 (`edgeStep`)*: a flat face the step made is known by its lasting name (`in_2226`); a fillet's face (a rolled face) has no lasting name in the scene (`stable` is null), so it is still found by its size; giving rolled faces a name is a change in `compiler/body.ts` and the kernel's naming, not done.

## The same for faces (`in_2241`)

What a selected face can do was decided in many readers by combinations of `curved`, `rounded`, `roundAxis`, `edit.kind` and `faces.length` (the options bar, the growth limit, the arrow's grab, the drag frame, the dimension). Now one function, `faceCapabilities(scene, refs)` in `interaction/facecaps.ts`, says it once and `startOp` keeps it as `Op.face`:
- `kind`: `flat` (one flat face of the body), `flats` (several flat faces, each along its own normal), `wall` (a round post or hole along an axis; pulling changes the radius), `turned` (a wall made by turning, with an axis in space), `ball` (a sphere made by turning), `bevel` (the face of a fillet or chamfer: its size changes).
- `kinds`: the choices of Move / Extrude / Extend the bar offers (`[]` for everything but `flat` and `flats`; no Move for `flats`).
- `ok: false` with the words when the selection is none of these.

Readers only read `op.face.kind` / `op.face.kinds`. Data the arrow needs (`curved`, `roundAxis`, `edit`, `origin`, `normal`) stays on the Op, as the edge's arrow places did.

**Built in this session (`in_2241`):** `faceCapabilities` and `Op.face`; the readers that tested the flag combinations (`faceKinds` in `options.ts`, `growth` in `hard.ts`, the dimension in `operations.ts`, the drag frame in `frame.ts`, the arrow grab in `control/handles.ts`) read the kind. The face's arrow place (`origin`, `normal`) is still made in `startOp` per kind, as for edges. Checked in a page: the same operation, bar and arrow for a flat face, several faces, a round post, a bevel and a fillet, before and after.

## What lies beside an edge comes from the kernel (`in_2256`)

`roundNeighbour` and `meetsSmoothly` found the faces beside an edge from the scene's face parts (an end point of the edge among a wall's triangle vertices, then the wall's axis and the edge's middle). That is a guess from shapes the kernel had already cut up: a chord cut across a post has the wall at both its ends and was taken for a side of it (`in_2254`), and the radius test that stopped that works only for a wall with one radius.

Now the kernel says it (`compiler/kernel/occt/evaluate.mjs`): for each edge of the part, `sides` (one entry for each surface that meets there: its unit direction at the edge's middle, `plane` or not) and `smooth` (two surfaces with the same direction there). They are on the line part (`Line.sides`, `Line.smooth`, `compiler/body.ts`). `meetsSmoothly` reads `smooth`; `roundNeighbour` returns null when every side is flat. What is left of the old search is only to find which face part is the round one (for its axis and arrow place); the radius test stays for that. Parts from older kernels or other sources without `sides` fall back to the old search.

Not done: giving the round neighbour by the kernel's own face (a name or index) instead of finding its part by its vertices, which would end the search altogether and make a turned wall (no single radius) exact too. **Not seen in a page** at the time of writing: no page check was asked for (`in_1773`); the test `roundcaps.test.ts` (`in_2255`) and the earlier recorders should be run in a testing session.

**Curved edges keep their arrow (`in_2258`):** the kernel's `smooth` is read only for straight edges. A curved edge (a rim, an arc) is never refused as smooth, as before the kernel version, even where the kernel says its two surfaces run into each other (a fillet's seam).

**The round neighbour is named by the kernel (`in_2270`):** for a straight edge, each round side of `Line.sides` that is a cylinder carries the kernel's own `cyl` (a point of its axis, the axis direction, the radius). `roundNeighbour` finds the face part that is that cylinder (same axis, same radius, centre on the axis) instead of looking for the edge's ends among the wall's triangle corners. A wall may be a post, a hole or a turned (tilted-axis) cylinder: all are cylinders to the kernel, so the turned walls are exact too. Still by the old search: a side that is a cone, a sphere or a torus (no `cyl`), as before. The radius test stays as a second check.

**`startOp` for a face goes by class (`in_2278`):** the push / pull part of `startOp` asks `faceCapabilities` once (it refuses with its words when the selection is none of the classes) and its branches are the classes: `flats`, `wall` / `turned` (a round piece cut from a circle, or a whole round wall), `ball`, `bevel` (the round face of a fillet or chamfer; a flat chamfer face goes by the flat branch with its size) and `flat`. The class goes on the operation (`op.face`) from there, so the old wrapper that worked it out again is gone. Seen in a page, before and after: 7 saved models (every face one at a time, two, three) and the cube, cylinder, chamfered and filleted cubes gave the same operation, bar and handles. Not covered: a turned (tilted-axis) wall and a ball (no model of them at hand).
