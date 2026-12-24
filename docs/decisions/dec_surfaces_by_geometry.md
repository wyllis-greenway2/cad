---
id: dec_surfaces_by_geometry
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_2388, in_2392, in_2394, in_2395
date: 2026-12-10
depends_on:
  - dec_one_pull_push: the region rule and the order (edit the maker step, else a pulled step placed early) are reused for round walls; a change to that rule changes this entry
  - dec_face_edit_by_step: the maker step is still edited first; this entry only covers a face that has no step to edit
  - dec_rounds_belong_to_edges: rounds and chamfers keep meaning "the size of the decoration" and stay out of this rule
alternative_to:
---
# Every surface is treated by its own geometry, not by where it came from

**Asked (`in_2392`):** "when a surface comes into existence it just treats all surfaces the same and lets you adjust diameter or move in space, regardless of where it came from", and for turned things "adjust the diameter of the rotate to the central rotate axis line".

**Decided (`in_2395`, the recommendations as written):**
1. **A flat face** is moved along its normal by push/pull and by the Mover (as now).
2. **A round wall (a cylinder)**: push/pull changes its radius about its axis; the Mover moves the whole wall sideways (a hole or a post moves). The wall's normal says which way an arrow is: pulling adds material, so a post's radius grows and a hole's shrinks.
3. **A wall of a turned body** is a cylinder about the revolve axis and follows the same rule: its radius changes about that axis and its shoulders follow. Only the selected wall changes; the rest of the profile stays.
4. The method is the one of `dec_one_pull_push`: change the step that made the face while that comes to the same thing (a circle's radius, a revolve's profile line, `faceEdit`); otherwise a pushed step that works from the surface, with the region rule (pull: body plus the region between the old and the new surface, push: body less the part of it, bounded by the neighbours), placed early when rounds follow, and with a lasting name for the wall (`cax`). A radius that reaches zero saturates.
5. **Not in this rule:** fillet and chamfer faces (they are decorations of edges and keep their own size edit), cones, spheres, tori and free-form faces (still refused with a message), and the Mover on a part of a round wall (an arc) until the whole wall works.

**Why now:** a survey of 113 models (`in_2380`, Handoff 1979) found Move refused on every curved face whose source figure is not found (22 of 107 drawn-cylinder walls, nearly all revolve, cone, torus and B-spline faces), and push/pull refused on most curved faces that are not whole circles. Walls whose radius a push changed (`rod-fillet`, `wall-round`) have no circle left to find.

**Answered by the approval:** the arrow follows the wall's normal (a hole shrinks when pulled); a spindle wall changes alone; arcs of a wall (a gear's tooth tips) are left for later; a wall tangent to flat sides is the stadium case of `dec_one_pull_push`.

**Consequences if accepted:** the refusals "a round face cannot be moved on its own" and "can be selected but not pushed or pulled yet" go for cylinder walls and their tests are brought up to date; build order: push/pull of a cylinder, then a turned wall, then the Mover on a whole wall.

## Built (Handoff below; typecheck only, nothing run)

- Push/pull of a round wall of a world axis whose step cannot be found (`facecaps.ts`, `operations.ts`): it is a pull step on its own surface (`cylRadius`), as a whole round wall already was; a wall about a tilted axis is still refused unless its circle is found.
- The Mover on a whole round wall (`c@`) with no figure behind it: a pull step with `cmove: 1` and `mx my mz` (`graph.ts`, kernel `cylMove` in `interpreter.mjs`): a post is cut out and put where the wall now is, a hole is filled and cut again; made before the rounds that follow, as a pull is.
- Then (`in_2398`): a wall about a **tilted axis** (a turned body) takes the same two operations: the kernel turns the shape so the axis lies along a world axis, does the op, and turns it back (`inAxisFrame`; the step stores the axis direction as `cdx cdy cdz`, and `lo`/`hi` are taken along it). **Pieces:** the Mover is offered on any round wall that is not a fillet or a chamfer (`wholeWall`), and the kernel refuses a piece of a wall (its area is not the whole way round) with a message instead of taking what is not its own. **Rotate** on a wall says why it does nothing (a wall turned about its own axis is the same wall). **A lasting name:** a moved wall keeps its name at its new place (`pulled.o1`, `facenames.mjs`).
- Changed from the first plan: a revolve's profile line is **not** edited as the maker step. `in_2036` (a sketch is changed only by changing the sketch; the side of an extruded figure pulled is a step of its own) says the same for a turned wall, and the generic step already changes the diameter about the axis with the shoulders following.
- Then (`in_2942`, a bug report from the owner, not an approval of anything here: "the pull wall code is not working, it is supposed to bring the geometry in, now it just makes up its own shapes ... it just makes a pipe"): point 4's "bounded by the neighbours" had never been built for round walls (`cylRadius` fused or cut a plain ring between the wall's lowest and highest point, exact only between flat ends square to the axis), and it showed once `dec_sketch_body_link` made a wall pull of a new extrusion this step. It is built now. **How** it is built (which faces are carried on, which side, what is done when one cannot be, what stays the plain ring) is the AI's own and is not part of this accepted entry: it is in `dec_wall_pull_carries_ends` (provisional, not reviewed by the owner), with the questions it leaves in `docs/roadmap.md`.
- Not built: moving a piece of a wall (an arc of a post, a wall cut in two) by itself; the Mover and push/pull on a wall that is stacked of several faces one above another.

## Rationale

The design already says a body is what its surfaces enclose and that editing a face repositions its surface (`dec_one_pull_push`). The code only does that for flat faces, and for round walls only when the source can be found one shape at a time. Treating a cylinder by its geometry extends the same region rule instead of adding another recogniser, and keeps the maker-step edit as the first choice so history stays meaningful. Accepted at `in_2395`.
