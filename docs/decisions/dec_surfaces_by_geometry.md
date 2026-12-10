---
id: dec_surfaces_by_geometry
kind: decision
status: provisional
origin: ai-unreviewed
human_input: in_2388, in_2392, in_2394
date: 2026-12-10
depends_on:
  - dec_one_pull_push: the region rule and the order (edit the maker step, else a pulled step placed early) are reused for round walls; a change to that rule changes this entry
  - dec_face_edit_by_step: the maker step is still edited first; this entry only covers a face that has no step to edit
  - dec_rounds_belong_to_edges: rounds and chamfers keep meaning "the size of the decoration" and stay out of this rule
alternative_to:
---
# Every surface is treated by its own geometry, not by where it came from (proposal, not yet approved)

**Asked (`in_2392`):** "when a surface comes into existence it just treats all surfaces the same and lets you adjust diameter or move in space, regardless of where it came from", and for turned things "adjust the diameter of the rotate to the central rotate axis line".

**Proposal (AI, to be approved):**
1. **A flat face** is moved along its normal by push/pull and by the Mover (as now).
2. **A round wall (a cylinder)**: push/pull changes its radius about its axis; the Mover moves the whole wall sideways (a hole or a post moves). The wall's normal says which way an arrow is: pulling adds material, so a post's radius grows and a hole's shrinks.
3. **A wall of a turned body** is a cylinder about the revolve axis and follows the same rule: its radius changes about that axis and its shoulders follow. Only the selected wall changes; the rest of the profile stays.
4. The method is the one of `dec_one_pull_push`: change the step that made the face while that comes to the same thing (a circle's radius, a revolve's profile line, `faceEdit`); otherwise a pushed step that works from the surface, with the region rule (pull: body plus the region between the old and the new surface, push: body less the part of it, bounded by the neighbours), placed early when rounds follow, and with a lasting name for the wall (`cax`). A radius that reaches zero saturates.
5. **Not in this rule:** fillet and chamfer faces (they are decorations of edges and keep their own size edit), cones, spheres, tori and free-form faces (still refused with a message), and the Mover on a part of a round wall (an arc) until the whole wall works.

**Why now:** a survey of 113 models (`in_2380`, Handoff 1979) found Move refused on every curved face whose source figure is not found (22 of 107 drawn-cylinder walls, nearly all revolve, cone, torus and B-spline faces), and push/pull refused on most curved faces that are not whole circles. Walls whose radius a push changed (`rod-fillet`, `wall-round`) have no circle left to find.

**Open (for the human):** the sign of the arrow on a hole; whether a wall of a spindle changes alone (proposed) or the whole profile; arcs of a wall (a gear's tooth tips) and walls tangent to flat sides (the stadium case, `dec_one_pull_push`).

**Consequences if accepted:** the refusals "a round face cannot be moved on its own" and "can be selected but not pushed or pulled yet" go for cylinder walls and their tests are brought up to date; build order: push/pull of a cylinder, then a turned wall, then the Mover on a whole wall.

## Rationale

The design already says a body is what its surfaces enclose and that editing a face repositions its surface (`dec_one_pull_push`). The code only does that for flat faces, and for round walls only when the source can be found one shape at a time. Treating a cylinder by its geometry extends the same region rule instead of adding another recogniser, and keeps the maker-step edit as the first choice so history stays meaningful. Provisional: the human has not yet approved the details.
