---
id: dec_wall_pull_carries_ends
kind: decision
status: provisional
origin: ai-unreviewed
human_input: in_2942, in_3488
date: 2026-12-16
depends_on:
  - dec_surfaces_by_geometry: its point 4 (a pushed step works from the surface, "bounded by the neighbours") is what this builds for round walls; a change to that rule changes what is built here
  - dec_speed_rules: a rough answer while a size is dragged leaves the kernel's check of the whole body out and is made again whole on release; the carried wall follows that, and its cost per frame is measured against it
alternative_to:
---
# A pulled round wall carries the faces it ends on to its new place (how; the AI's own, not reviewed)

`in_2942` is the owner's bug report ("it is supposed to bring the geometry in, now it just makes up its own shapes ... it just makes a pipe"). It asks for the result; it approves none of the choices below. They are the AI's, made to mend the bug, and stay provisional until the owner has seen them. The open ones are put as questions in `docs/roadmap.md`.

**What is built** (`carriedWallRing`, `wallNeighbours`, `sideSolid`, `cornerAt` in `app/src/compiler/kernel/occt/interpreter.mjs`; tests in `app/test/wallcarry.test.ts`):
1. **When.** The kernel's `cylRadius` reads the faces next to the wall on every pull. If every one of them is a flat face square to the axis at one of the wall's two ends, or a flat or straight round face along the axis, the plain ring between the wall's two ends is made, as it always was (it is exact there). If any is anything else (a slanted face, a cone, a round face across the axis, a step part of the way up), the wall is carried on.
2. **What is carried on.** Flat faces, straight round faces and cones (a chamfer, a countersink), each as the kernel's half-space of the face's own surface, without end. The ring is made far longer than the wall and kept to one side of each.
3. **Which side.** The material's side of a face the wall meets in a convex corner (the face a hole is drilled into, a post's top); the air's side of one it meets in a concave corner (a blind hole's floor, the plate or bar a post stands on). The corner is read at three places along each shared edge.
4. **Faces taken together.** Neighbours that meet each other the other way about than each meets the wall (a step across the end; the sides and end of a slot let into the wall), and two flat faces along the axis that face each other across a slot or stand back to back across a rib, are one group: what is taken off the ring is what is on the wrong side of all of them at once, and of that only the pieces that lie against those faces (a surface carried on without end also passes the far side of the wall).
5. **Only the wall's own pieces.** Of what is left of the ring, only the pieces that lie against the wall are used. A round or coned surface kept on its outside leaves another piece further along the axis (through one wall of a tube: a plug in the wall opposite; a post on a bar: a ring under the bar); it is dropped.
6. **An end no face closes all the way round** (a wall ended by a crossing hole of its own size, which touches it at two points): that end is cut off square where the wall ended, and the step carries a note saying so.
7. **What cannot be carried on gets the plain ring and a note on the step, not a refusal**: a ball, a ring (torus), a round (fillet) or a free-form face next to the wall; a face that runs on from the wall with no corner; a face that lies behind the wall at one place and in front of it at another; a face the kernel cannot read; a result the kernel calls invalid. The note says the wall was moved between its own two ends only. Chosen so that no file that opened before fails; the owner may prefer a refusal (roadmap).
8. **A wall with a rounded end** (`in_2055`) moves with its round as before, and its other end is not carried on; if that other end is not square the step now says so.
9. **The wall** is every face of the same cylinder joined to the one found, or lying within the two ends the step names (a stack `findCylinder` found).
10. **While dragging** the kernel's check of the carried body is left out (as every step's rough answer, `dec_speed_rules`); the whole answer is checked once, in the step, and not again by the compiler.

**Approved by the owner (`in_3488`, question 5: "5 yes"):** a hole or post on a slope widened until it reaches past a neighbouring part gives what drawing it that size from the start gives: cut into the taller block, run the post down the side. This paragraph is the owner's; the rest of the entry stays the AI's.

**Built for holes (`in_3488`).** A hole made larger is not ended by the sloped flat face it comes out of: where material joined to its wall goes on past that face's plane (a taller block beside it), the new circle is cut through it. Material across air is left. This is only where the hole comes out into open air: with anything on the hole's own line past that face (a part above that it stops short of, the floor under a hollow's lid) the face ends the cut as before. The kernel does not know where the hole's sketch is, so a hole sketched part of the way up the taller block and cut downward is also cut to the top of the block. Square mouths, floors, chamfers, rounds, and a sloped face that forms a step or a slot with other faces end the cut as before. The step carries `past` (params), written on new pulls only, so a saved pull replays as it was. A body with nothing past the plane costs no extra boolean.

**Not built: the post.** A post grown past the edge of its sloped face still overhangs. Drawn that size from the start it would reach down to the plane of its sketch, which the wall's faces do not say; running it to the body's lowest point, or to the first material below, is a guess that is wrong for a post sketched above that. It needs the post's own extrude to be known at the pull; put to the owner.

**What it is not.** The ring is bounded by the faces the wall touches *now*, carried on as endless surfaces, not by the body. Where the wall at its new place would meet a face it does not touch now, the result is not what a hole or post of the new radius would have been. Two cases replayed (scratch, `in_2942`; the first is what `past` now cuts): a hole in a low slanted face grown by 6 into the riser of a higher part beside it leaves that part hanging over the hole (319 mm3 more than the same hole cut at the new radius, which cuts through it); a post on a slanted face grown by 4 past the face's edge overhangs with its underside on the carried-on plane (441 mm3 less than a post of that size, which reaches down to its sketch). Which is right is a question for the owner (roadmap).

**Saved files replay differently.** Every saved wall pull (`pushPull` with `cax`) whose wall has a slanted, coned, stepped or cross-holed end is made differently on open: the pipe, the lip under a slanted top, the step under a chamfer, the skin over a cross hole are gone. A later step that pointed at a face or an edge of one of those (a round on the step's edge, a pull of the pipe's flat end) will not find it and will fail or be skipped with its own message. This includes the commonest wall of all, a bore with a chamfered mouth. No file was searched for such steps.

**Cost** (scratch timing on the owner's file, one more pull of the wall, the steps before it remembered): 115 to 133 ms for the plain ring before; 380 to 390 ms now (five trims of the ring about 150 ms, the join with the body about 220 ms: the ring shares surfaces with the body). The first mend took 820 ms. Whether a drag frame may cost that, or should show the plain ring until release, is a question for the owner (roadmap).

## Rationale

The owner's file: an upright hole in a cylinder turned 29.5 degrees, its wall pulled in by 3.04. The plain ring stood out of the slanted top as a pipe (23764.29 mm3); carried on, the body is 22496.923 against 22496.924 for the same model cut at 7.97. A fallback with a note was preferred to a refusal because the plain ring is what every such file had until now. Flat, round and coned faces are the ones a half-space can be made of in this kernel build (no `BRepAlgoAPI_Defeaturing`, no `gp_Cone`); a cylinder or cone made again from its numbers and fused to the body it came from gave an invalid solid (`in_2373`), so the face's own surface is used.
