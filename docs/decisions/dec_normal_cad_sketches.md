---
id: dec_normal_cad_sketches
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_1959, in_1958, in_1957, in_1956, in_1955
date: 2026-12-05
depends_on:
  - dec_sketch_whole_after_extrude: this finishes it (rule 4', the sketch stays where it was drawn) and replaces its "joined before the step" rule with sketches that are things of their own
  - dec_sketch_follows_body: stage 2 takes the carrying out; that entry would be retired when stage 2 is approved and built
  - dec_body_edges_show_sketch: stage 3 keeps it, finding the sketch part through the body's moves and not by position
  - dec_stable_references: stage 6 is that entry's unbuilt part (lasting names for edges and curved faces)
alternative_to:
---
# Sketches as usual CAD programs have them: a plan in stages

The human asked (`in_1958`) to make sketches fully like a normal CAD program, and said old files need not keep working. **Approved (`in_1959`)**, with the two choices in it (stage 1: a sketch ends when its plane is left, no Finish button; stage 4: a constraint to a body is a reference). Nothing here is built yet.

1. **A sketch is a thing of its own.** It has a name ("Sketch 1"), a plane, and everything drawn in it. It begins when drawing begins on a plane or a face, and ends when the plane is left (Escape, a right click, an extrude). Drawing on that plane again begins a new sketch; an old one is opened again from its row or its pencil, and what is drawn then belongs to it. It is hidden and shown as one. This replaces "everything joined before the step".
2. **A sketch stays where it was drawn.** A move, turn or scale of a body is a step on top and moves no sketch. `transformFigure` for bodies, `follow` and the reading back (`laterMotion` in `compiler/graph.ts`) go; saved files that used them are not kept working (`in_1958`).
3. **An edge of a body still speaks for its sketch part** (a typed radius, a pull of a wall): found by taking the sketch part through the body's later moves, computed each time, not stored and not by position.
4. **A constraint from a sketch to any edge or face of a body is a reference.** The sketch follows the body; the body is never held or pushed by it. One rule for every edge (from the sketch, from a fillet, from a cut). This gives up `in_205` (a constraint to a body's sketch refusing the body's move).
5. **A sketch drawn on a face of a body is tied to that face** and goes where the face goes (as now, `dec_sketch_on_face_follows_body`), and only that.
6. **Edges and curved faces get lasting names**, so a fillet, a reference or a sketch on a face still finds its edge after the body changes underneath. The largest piece; it belongs with the engine work.
7. **The Model panel lists each sketch as a row of its own**, before the step that uses it, with its eye; a sketch used by two steps is listed once.

**Built so far (typecheck only until the next testing session):**
- Stage 1 (`in_1960`): a drawn part carries `sketch` (`operation/part.ts`), put on by `inSketch` when a command adds it (`interaction/session.ts`): the sketch open on that plane (`Session.sketchNow`), or a new one (`k_001`, ...). A sketch ends when a step is made, when drawing begins on another plane, and when sketch mode is left (Exit sketch, Escape out of it); putting a tool away does not end it, so a line and then a circle drawn in one go are one sketch. A step hides every part of the sketches its figures belong to (`sketchOf`, `operation/ownership.ts`). The pencil of a body and the row of its sketch show that one sketch (`Scene.revealSketch`), and what is drawn while it is shown belongs to it. `sketchName` gives "Sketch 1", ... (not shown anywhere yet: stage 7).
- Stage 2 (`in_1960`): `carrySketches` (`interaction/operations.ts`) carries only what is drawn on a face of the body; `compiler/graph.ts` reads a sketch back through the body's later moves only when its plane is on a body. `transformFigure`, `follow` and `laterMotion` stay for that case (stage 5) and for moving a free figure.
- **Between stage 2 and stages 3 and 4, on a body that has been moved:** an edge no longer finds its sketch part (it is looked for where the edge is: no radius to type on the edge, and a pull of a wall adds a step and does not change the sketch), and a constraint from a drawing to the body's hidden sketch holds to where the sketch was drawn, not to where the body is. Bodies that were not moved are as before.

Order proposed: a testing session first (the rewrite of `consumed` has not been run); then 1 and 2 together; then 3; 4; 5 and 7; 6 with the engine.

## Rationale

`in_1956` showed that a sketch carried by its body cannot be right once one sketch makes several bodies, and `in_1955` to `in_1957` that the human wants what users of other programs expect. Without old files to keep, the carrying can be taken out, which removes more code than it adds.
