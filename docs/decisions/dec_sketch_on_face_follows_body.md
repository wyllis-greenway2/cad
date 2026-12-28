---
id: dec_sketch_on_face_follows_body
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_233, in_234
date: 2026-11-08
depends_on:
  - dec_sketch_follows_body: this widens it (not only the sketches an extrude used are carried when the whole body is moved, turned or scaled)
---
# A sketch drawn on a face of the body belongs to the body and goes with it

The human, `in_233`: "I feel like sketches on faces should belong to the faces and move with them, what do you think?"; approved as recommended in `in_234` ("Yes please build it that way").

1. A plane made from a face of the body (`planeForDrawing`, when something is drawn on a face: a sketch tool, or the offset of the face's edges) says so: `onBody`. The new plane a carried sketch gets keeps it.
2. A move, a turn or a scale of the whole body carries every sketch drawn on such a plane, with the sketches that made the body, in the same command (`transformFigure`, one undo). While the body is dragged the picture of those sketches is moved by the same numbers as the body (no kernel).
3. A free drawing that merely lies where a face is (for example on the XY plane under a body whose bottom face is there) has no link and stays where it is.
4. Since then (`dec_normal_cad_sketches` stage 6) a sketch drawn on a face also follows the face when it is pushed or pulled or the depth behind it changes, along the face's normal; a face that is gone or turned leaves the sketch where it was drawn, and that is said. Fastener holes follow by their own record (`dec_fastener_holes_follow_face`). Files made before the link have none on their planes: a sketch drawn on a face then stays where it is.
5. Constraints tied to something outside the body keep holding the sketch (`in_205`), as for the extruded ones.
6. Added with `in_3636` (the AI's, not reviewed): a number changed in History (or a linked value or parameter) that moves a body by a move, turn, scale or a repeat of the same count carries the sketches on the moved faces too, by the same motion, in the same command (`interaction/editcarry.ts`). A carry that would break a constraint is not made, and that is said. Where an edit takes a face out from under its sketch and nothing can carry it, it is said once.

**After a cut** (`in_3905`, AI's fix, not reviewed): a cut's own lines go with the piece that now has their face, not with the piece that kept the body's name.

## Rationale

The same reasoning as `dec_sketch_follows_body` (a sketch must not be left where its body used to be), for what is drawn on the body afterwards. The link is recorded when the sketch is drawn, not found by position, so a free sketch that happens to be coplanar with a face is never dragged along.
