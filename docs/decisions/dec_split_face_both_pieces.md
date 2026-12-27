---
id: dec_split_face_both_pieces
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_3347
date: 2026-12-24
depends_on:
  - dec_stable_references: that entry says a reference is a name and is never silently attached to something else; this says what a name means once its face has become two
alternative_to:
---
# A picked face that is later cut in two: the step uses both pieces

The question put (by the AI): "When a face you picked is later cut in two, should the app use both pieces or ask you to pick?" The answer chosen: use both pieces (`in_3347`).

A step that picked one face, and whose face an earlier step later divides, applies to every piece of it. A step that picked one piece of a face already divided keeps to that piece.

What the AI proposed beside the question and the answer did not take up: asking when the pieces are no longer level with each other. Where a step cannot act on both (a sketch on a face needs one plane), it says so; it does not choose one silently. That detail is the AI's and not reviewed.

## When which piece is meant cannot be told

A cut put earlier in the history than one that had already divided the face can leave the face's name on a piece that was never picked. The owner approved mending the two faults this made (`in_3472`); how it is mended is the AI's and not reviewed:

- A pull, a change of a round wall and a hollow take the piece by where the picked face was (its stored point; for a round wall, its two ends), and keep the "?". When that does not single out one piece, the step is not made and says to choose the face again. Pick again then selects nothing by name.
- A round or chamfer takes only edges that lie within the stretch the picked edge had.
- A sketch on a face goes with the piece what is drawn on its plane lies over, one answer for all its figures and holes; a figure drawn exactly to a piece's rim is over that piece. Over pieces at different heights, or over none while not sure, it stays as drawn and says so. Pieces that are level and not in doubt are one plane, as before.

New steps (overnight, `in_3487` answer 4; the design is the AI's and not reviewed) also store the outline of the picked face. When names cannot tell which piece was picked, every piece wholly inside the outline is taken, with the "?"; a piece only partly inside it, or none inside it, makes the step ask. Where the stored point lies on none of the inside pieces, those pieces must reach all sides of the outline's box. A sketch on a face is not ruled off any piece by the outline. Steps without an outline use the point, as above.

A face that a step makes already in pieces (a cut put earlier in the history runs across it) is treated the same: a step made while it was whole takes every piece, a step made on one piece keeps to it, and another number of pieces raises the "?" (`in_3556`; how it is done is the AI's and not reviewed). Not told: the picked piece of such a face removed by a later edit, which can leave a push, projection or sketch on another piece.

With `in_3711` (the AI's, not reviewed): a push or pull on one piece also stores what bounds that piece (`fside`), so it stays on it when the cut is moved or resized; where that no longer says which piece, the step says so or is left out. Steps saved before this, and other references (edges, hollow openings, sketch constraints, mates, round walls), can still land on the other piece.

With `in_3728` (the AI's, not reviewed): the same stored side now covers hollow openings, sketch planes, projections, split from a piece's face, mates, fastener holes, Cut records, edge and corner references and round walls, and a cut records which earlier faces only each body piece has (`pieces`), so a name, material or Move stays on its half; a half trimmed away is said to be gone. A sketch boss left over a gap says it stands apart. Pieces with identical neighbours still cannot be told apart.

With `in_3745` (the AI's, not reviewed): look-alike pieces bounded by two round walls are told apart by which side of the line between the walls' axes they lie on; a drawn cut or boss remembers which figures lay wholly on the body (`footing`) and says so when a later edit leaves one partly over nothing; a History edit that may move a name, colour or Move says so; a radius pull on an unlinked half of a split post changes only that half. A pocket taking part of a hole is left quiet on purpose.

With `in_3825` (the AI's, not reviewed): a turn edited, inserted or removed before a parting cut says that names or Moves may be on another body; repeat copies and loft sections keep their own footing records; a push or hollow on one piece no longer spreads to a piece that was never picked. A size pull on a rounded edge that a later cut divided changes every piece, since the one step owns them.

## Rationale

Before this the app gave the name to the piece nearest to where the face was, so a later step could move to the other piece after a small change of size, with no message (audit findings 6, 27, 51).
