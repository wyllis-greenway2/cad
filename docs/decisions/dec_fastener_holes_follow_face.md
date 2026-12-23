---
id: dec_fastener_holes_follow_face
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_3227, in_3228
date: 2026-12-23
depends_on:
  - dec_feature_fastener_tool: this says where what the tool cuts and inserts goes when the body changes later
  - dec_sketch_on_face_follows_body: hand-drawn holes follow their face by that entry; a change there would ask the same of the tool's holes
---
# A fastener hole stays on its face; one that cannot is said

`in_3227` lists "Deepening a body after a fastener Cut buries the countersinks inside it, with no warning" to be mended; `in_3228` approves "to make them follow their face when you deepen the body (hand-drawn holes already do), and to warn when one can't".

1. Every step of a Cut keeps which face it sits on (`operation/holehost.ts`): the end of an extrusion or of a push / pull, the face in an extrusion's sketch plane, or a side standing on a sketch line, with where that face was. When the face is somewhere else (a depth, a parameter, a moved sketch plane, a move or turn of the body before the Cut, a change at an earlier step of the History), what the step drew is taken along, with its screw, washer and nuts. A hole cut right through also keeps the far face and stays through. Where two extrusions could equally have made the face (two pieces of one height), the face's name says which; the back end of an extrusion that goes both ways is kept too.
2. It is done where the model is compiled, from the record alone (no kernel face names), so undo, redo, saving and reopening agree.
3. A change that leaves a hole, which was on a face, on none is said and never refused: "a hole is no longer on a face of the body: it is buried or floating. ...". Nothing is said when the change only adds a cut, or changes a cut made after the hole (a later cut may take the face away on purpose), or of a hole whose whole body was taken out with the step that made it.
4. Holes cut before this kept no face. They are not moved on opening; the warning of point 3 covers them.

Not covered: a hole on a body turned (about an axis not along its face) or scaled before the Cut by the Rotate or Scale tool, which keep their point from the middle of the body, so that where the face went cannot be worked out here (left in place, said; a hole cut before such a turn or scale is not checked); a hole on a curved surface; a face that only a later step moves (a push / pull, or a pull of the whole face stacked as a prism, made after the Cut: said, not followed); a side whose line turns; faces of revolve, loft, sweep, hollow, imported and copied bodies; a screw put in later with "Screw in" (it keeps its own move); the length of an inserted screw, which stays what was chosen; a hole already buried in an opened file is not said until a later change can see it on a face.

## Rationale

A hole that stays at its old height becomes a void inside the part, or floats above it, and the printed or exchanged model is wrong with no sign of it. The record is made at the Cut, when the face is known, not guessed from positions later, so an old file is never moved by surprise.
