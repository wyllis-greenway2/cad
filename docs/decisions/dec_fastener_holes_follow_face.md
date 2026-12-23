---
id: dec_fastener_holes_follow_face
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_3234, in_3235, in_3250, in_3251
date: 2026-12-23
depends_on:
  - dec_feature_fastener_tool: this says where what the tool cuts and inserts goes when the body changes later
  - dec_sketch_on_face_follows_body: hand-drawn holes follow their face by that entry; a change there would ask the same of the tool's holes
---
# A fastener hole stays on its face; one that cannot is said

`in_3234` lists "Deepening a body after a fastener Cut buries the countersinks inside it, with no warning" to be mended; `in_3235` approves "to make them follow their face when you deepen the body (hand-drawn holes already do), and to warn when one can't".

1. Every step of a Cut keeps which face it sits on (`operation/holehost.ts`): the end of an extrusion or of a push / pull, the face in an extrusion's sketch plane, or a side standing on a sketch line, with where that face was. A face those cannot name (of a revolve, a loft, a sweep, a shell, a round wall) is kept by its lasting face name, read and never made here. When the face is somewhere else (a depth, a parameter, a moved sketch, a wall thickness, a circle's size, a move, turn or scale of the body before the Cut, a change at an earlier step of the History), what the step drew is taken along, with its screw, washer and nuts. A hole cut right through also keeps the far face and stays through. The length of a screw stays what was chosen.
2. What only the kernel knows is asked with the model and read from its answer (`compiler/hostfacts.ts`): where a named face stands as the hole's step sees it, and the point a turn or a scale kept from the middle of a body was really made about. The model is then made once more with the holes in place. Undo, redo, saving and reopening agree.
3. A hole saved before it kept a face (`in_3250`) is not moved on opening. Just before the first change that could move a face, its record is worked out from the model as it stands, in the same step of the History, so one undo takes back both (`interaction/holeadopt.ts`). Only where there is one answer: the face has the rim of the hole round its mouth and every face that does says the same. Otherwise it stays, and points 5 and 6 cover it.
4. A screw put in with "Screw in" keeps its hole and goes with it (its move only; the sketch it was made from stays). One made before that is given its hole the same way as point 3. A screw, washer or nut that was taken out of its hole since (moved off its axis, or screwed into another hole) stays where the person put it; one moved together with its plate, or only along the axis, still follows.
5. A change that leaves a hole, which was on a face, on none is said and never refused, by what happened: buried or floating; or, where material was added over it and the hole runs on up through it, a plain hole "is longer than it was cut", and a countersink, a counterbore, a nut pocket or a hole with a screw or washer is said to be that many mm under the face. Nothing is said when the change only adds a cut, or changes a cut made after the hole, or of a hole whose whole body was taken out with the step that made it.
6. A hole already buried (an older file) is said when the person changes the body it is in.

Not covered, and said or left as it was:
- A push / pull made after the Cut is a later step of the History: the hole is not moved by it (point 5 says what it did). Moving it would mean making the pull before the Cut, which rewrites the person's History.
- A named face that now looks another way (turned by a change of a revolve's angle, a loft section tilted): a name and a plane do not say where on the face the hole went.
- A named face moved sideways in its own plane: the hole keeps its place in space along the face, and is said if it ends up off it.
- A face with no lasting name (a cone, a sphere, a torus, a spline surface, a fillet) is not followed; nothing on a curved surface other than a round wall is.
- A side of a sketch extrusion whose line turns.
- A named face of an old file is taken only when nothing but moves and fastener steps come after the hole.
- A "Screw in" hole that looks another way after the change: the screw is not turned again.
- A later move of the plate alone does not carry a screw: it is placed, not held.

## Rationale

A hole that stays at its old height becomes a void inside the part, or floats above it, and the printed or exchanged model is wrong with no sign of it. The record is made at the Cut, when the face is known. For an older hole it is made before a change, from a model the person has seen, and only where one face fits, so an old file is never moved by surprise.
