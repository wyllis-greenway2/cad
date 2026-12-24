---
id: dec_fastener_holes_follow_face
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_3234, in_3235, in_3323, in_3324, in_3330
date: 2026-12-23
depends_on:
  - dec_feature_fastener_tool: this says where what the tool cuts and inserts goes when the body changes later
  - dec_sketch_on_face_follows_body: hand-drawn holes follow their face by that entry; a change there would ask the same of the tool's holes
---
# A fastener hole stays on its face; one that cannot is said

`in_3234` lists "Deepening a body after a fastener Cut buries the countersinks inside it, with no warning" to be mended; `in_3235` approves "to make them follow their face when you deepen the body (hand-drawn holes already do), and to warn when one can't".

1. Every step of a Cut keeps which face it sits on (`operation/holehost.ts`): the end of an extrusion or of a push / pull, the face in an extrusion's sketch plane, or a side standing on a sketch line, with where that face was. A face those cannot name (of a revolve, a loft, a sweep, a shell, a round wall) is kept by its lasting face name, read and never made here. When the face is somewhere else (a depth, a parameter, a moved sketch, a wall thickness, a circle's size, a move, turn or scale of the body before the Cut, a change at an earlier step of the History), what the step drew is taken along, with its screw, washer and nuts. A hole cut right through also keeps the far face and stays through. The length of a screw stays what was chosen.
2. What only the kernel knows is asked with the model and read from its answer (`compiler/hostfacts.ts`): where a named face stands as the hole's step sees it, and the point a turn or a scale kept from the middle of a body was really made about. The model is then made once more with the holes in place. Undo, redo, saving and reopening agree.
3. A hole saved before it kept a face (`in_3323`) is not moved on opening. Just before the first change that could move a face, its record is worked out from the model as it stands, in the same step of the History, so one undo takes back both (`interaction/holeadopt.ts`). Only where there is one answer: the face has the rim of the hole round its mouth and every face that does says the same. Otherwise it stays, and points 5 and 6 cover it.
4. A screw put in with "Screw in" keeps its hole and goes with it (its move only; the sketch it was made from stays). One made before that is given its hole the same way as point 3. A screw, washer or nut that was taken out of its hole since (moved off its axis, or screwed into another hole) stays where the person put it; one moved together with its plate, or only along the axis, still follows.
5. A change that leaves a hole, which was on a face, on none is said and never refused, by what happened: buried or floating; or, where material was added over it and the hole runs on up through it, a plain hole "is longer than it was cut", and a countersink, a counterbore, a nut pocket or a hole with a screw or washer is said to be that many mm under the face. Nothing is said when the change only adds a cut, or changes a cut made after the hole, or of a hole whose whole body was taken out with the step that made it.
6. A hole already buried (an older file) is said when the person changes the body it is in.

`in_3330` asks for the gaps to be closed ("Holes don't follow a push/pull made after the Cut, a face that turns, or curved and fillet faces."); how each is done below is the AI's, not reviewed.

7. A push / pull made after the Cut takes the holes on the pulled face along. At the moment of the pull the step is given the holes whose rim is on that very face, with their hardware (`interaction/holecarry.ts`, `carry`); their drawings are put on the face as pulled, and the pull is made before them in the graph given to the kernel. The History keeps the person's order. Only when nothing but Cuts, their hardware, screws put into holes, moves or turns of that hardware by hand and other such pulls stand between.
8. A face that turns is followed by what turns it: the end of a part turn goes round with the revolve's angle, the end of a loft goes with its section's sketch plane, and only when the face the kernel then has lies just there.
9. A hole on a fillet keeps the two flat faces the fillet is between; its axis is the radius in from them, so a new radius or a moved face takes the hole along.
10. A round wall and a fillet are faces too for point 5: a hole that was on one and is on none is said.
11. Hardware taken out of its hole keeps up with the face without moving (`d`, `lx`), so putting it back by hand does not move it twice.
12. A hole on the end of a push / pull keeps that face's name too: how far out the face is now is the kernel's answer, so it follows a change before the pull. One saved before this has no name and is left as it was.

Not covered, and said or left as it was:
- A pull with another step between it and the Cut (a boss, a fillet, a move of the body, a mirror or repeat): the hole stays and point 5 says it. A push / pull saved before point 7 is not marked.
- A revolve cap after the body was moved or turned by itself, a revolve with an advance, and a loft end whose section was redrawn rather than tilted or moved as a whole.
- A named face moved sideways in its own plane: the hole keeps its place in space along the face, and is said if it ends up off it.
- A fillet with two radii, a fillet of several edges, or one not between two flat faces the record can name; a fillet turned into a chamfer (said).
- A hole cannot be cut on a cone, a sphere, a torus or a spline surface as a round wall can; nothing on those is followed.
- A side of a sketch extrusion whose line turns.
- A hole right through whose far side is not a face with a record keeps the length it was cut.
- A named face of an old file is taken only when nothing but moves and fastener steps come after the hole.
- A "Screw in" hole that looks another way after the change: the screw is not turned again.
- A later move of the plate alone does not carry a screw: it is placed, not held.

## Rationale

A hole that stays at its old height becomes a void inside the part, or floats above it, and the printed or exchanged model is wrong with no sign of it. The record is made at the Cut, when the face is known. For an older hole it is made before a change, from a model the person has seen, and only where one face fits, so an old file is never moved by surprise.
