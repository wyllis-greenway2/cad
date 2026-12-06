---
id: dec_body_edge_pieces
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_1351, in_1352, in_1363, in_1364, in_1365, in_2073, in_2077, in_2079, in_2078, in_2080, in_2081, in_2088
date: 2026-11-20
depends_on:
  - dec_sketch_lines_and_constraints: the body's edges that lie in a sketch's plane are lines of the drawing (`in_1338`); this says what becomes of the figure of such pieces once a step is made from it
alternative_to:
---
# A figure made partly of the body's edges is copied into the sketch when its step is made

**The fault (`in_1351`, `in_1352`, `in_1363`, `in_1364`):** a drawing across a body's face is cut into pieces wherever its lines meet the body's edges; the pieces are derived from the lines and the edges **as they are now**. A step made from pieces changes those very edges, so after it the pieces could not be derived and **every later change to the model** (the radius, a depth, even the same number typed) left the step with "a part of this step is gone", with no message. Opening a saved file hid it, since a file is replayed step by step. Naming the edges by their lasting names did not help (the pieces cannot be derived from the body after the step at all).

**Chosen (`in_1365`, option A, the AI's recommendation, approved):** when the step is made, the figure's derived loops are **drawn again as lines and arcs of the sketch itself**, in the same plane (`operation/materialize.ts`; the loop's corners and the bulge of each arc, as `drawChain` draws them), and the step uses those. It no longer depends on the body's edges, and the body can change. The step does not carry `cut` or `rim` any more (those said "pieces"). The commands are one batch (the lines, then the step or steps), so one undo takes it all back. The picture while a size is set (the preview) keeps the pieces as they are (`opCommand(…, { raw: true })`); the step made for good has the copy.
**What it costs:** the copy is the figure as it was when the step was made. A later change of the body's size does not move it (a pocket cut from the pieces of a disk's top keeps its size when the disk is made larger). Following the size is option C of the question this replaces (derive the figure against the body before the step); it stays possible later, and is not done.
**Said, not silent:** a change that leaves an earlier step unable to be made is now reported ("step s_008 cannot be made any more: ...; undo takes the change back", `run` in `engine/host/session.ts`); the change stays.
**Old files:** a step made before keeps pieces and `rim`; it keeps the fault of before (any later change loses it) and says so now. Not changed for them. **Changed by `in_2081`:** a step made of nothing but the body's edges, from before they were copied, is made from the names of its edges (a name holds the two ends and the middle: `namedEdge` in `compiler/graph.ts`, used by `profile` only when the body has no such edge now), so it no longer says "a part of this step is gone" (the human's `model_46.json`, step s_020).

**Tests:** `test/bodyedgecopy.test.ts` (the human's `model_5.json`: two end pieces of a cylinder's top pulled down, then the radius larger and smaller, the depth changed and the same number typed: the step stays, no error, and material stays cut), `figurerefs.test.ts`, `pullface.test.ts` (the late kernel). **Not done:** a relation from the copy to the edge it came from; the older files' steps; a revolve, sweep or loft of such figures (only the extrude copies).

## A region of nothing but the body's edges is copied too (`in_2077`, `in_2079`)
The human asked that the edges of the body that bound a chosen region be copied into the sketch when the step is made, as if they had been drawn, so every body from an extrude has a sketch behind it and the body can be moved and changed without the step losing its edges. Done in `operation/materialize.ts`: a figure whose sides are all edges of the body (a rim and a chord, `d/loop@body/e@...`) is drawn again as lines and arcs of its own on the plane of the face that is the region (else a sketch plane or face of the body that all its corners lie in, `operation/edgeplane.ts`, shared with `compiler/graph.ts`). The copies go in the open sketch if one is open on that plane, else a new sketch. Kept as they were: a region with a side that is a curve through space (`path`), or a corner or middle that is off the plane by more than 1e-4, is not copied and the step names the body's edges as before (`compiler/graph.ts` finds the plane, `in_2073`). **Not done:** a copy is not linked to its edge (an offer to tie it to the edge, later); nothing is constrained by itself (`in_2071`). **Not tested.**

## A sketch line on a body edge: which is under the pointer (`in_2078`, `in_2080`)
A copy lies exactly on its edge, so both are in the same place. `candidatesAt` (`interaction/picking.ts`) keeps both as candidates, and which comes first depends on what is being done (`PickOptions.prefer`, set in `pickOpts`): the sketch's while a sketch is open or a sketch tool is armed, else the body's (a fillet, a chamfer, a select). The preferred one is a hair nearer (0.75 px), so a line that is really nearer still wins. Pressing again on the same spot goes on to the other (`selection.click` cycles through the candidates). Before this a tie went to whichever name sorted first. **Not built:** a list on click when the action cannot choose (the cycling is the way to the other one), one highlight for both, the same offer not twice for a copy and its edge. **Not tested.**

## Rationale

A step that is made from something the body can change must not depend on it. Drawing the pieces into the sketch is the smallest change that makes the figure the step's own, and it is what the human described: the edges of the model that take part in a sketch are part of the sketch.

**A round edge of the body inside a drawn figure (`in_2088`):** an edge of the body that lies in the sketch's plane and that nothing drawn crosses (the mouth of a hole) is a hole of the figure drawn round it, as a smaller circle drawn inside a bigger one is: the figure is a ring and the opening is a region of its own (`operation/regions.ts` `Rim`, `operation/loops.ts`). Its circle is derived (never saved, not picked); when a ring is extruded the opening is drawn into the sketch as a circle of its own (`materializeFigures`), so the step does not depend on the body's edge. A drawn figure that has no body edge inside it is as before.
