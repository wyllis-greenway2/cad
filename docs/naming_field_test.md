# Naming field test (`in_3580`), 2026-12-26

Varied parts and operations, History edits and some journeys in the running app. Found by AI agents and each re-run by a second one; not reviewed by the owner. Items 1 to 8 were worked on under `in_3636` (see "After the mends"); the list below is as found. None was caused by the mends of `in_3556` (the same on the app before them, except where said).

## Something else is changed, nothing said
1. **Bent square tube (sweep).** Push the end face, or put a boss or hole on it, then drag the path's end point: the push pulls a side wall, or the boss leaves the end. Seen in the app. Cause: the sweep's `end` role takes any flat face parallel to the end direction (`facenames.mjs`, role loop).
2. **Two faces made flush.** Pull a ledge +3, then the tower beside it +6, then change the ledge pull to 12: the whole top rises 6, not only the tower. The merged face keeps both old names.
3. **Halves of a split body.** Push a face of a half, then put a notch or pocket into History before the split: another face moves. The half faces are named by rank.
4. **Drawn repeat, rows and columns.** Extrude one copy, then change the row count: the body jumps to another copy (copies are numbered by running position, `repeat.ts`).
5. **Grooved shaft or bore.** Push one of the two round walls, then move the groove so the other is longer: the other wall is pushed.
6. **Split round top.** Cylinder with a rounded top rim, a slot cut across the flat that stops at its outline; pull one half: both rise. Seen in the app. Against `dec_split_face_both_pieces`.

## A step quietly does nothing
7. **A face moved sideways leaves its sketch behind.** A move distance or repeat spacing changed in History: a pocket or hole on the moved copy or body is gone, or cuts air, with no mark (also a revolve angle turned the other way). Editing the number in History does not carry the sketches, a new Move does (`dec_sketch_on_face_follows_body`). No check says that a cut removed nothing.
8. **Drag History rows** (a circular repeat below a fillet): a chamfer lands on a seam edge and vanishes. A "?" is shown on its row; after Keep it the "?" goes and the chamfer is still missing. Seen in the app.

## Said, but no good way to recover
9. A linked extrusion whose sketch line is deleted and drawn again stays broken; no Pick again, Unlink and Link refused; only Undo.
10. A lost drawing dimension turns red and keeps showing its old number, with no words; it can only be deleted and placed again (not checked on the older app).
11. A split body whose halves swap which is bigger: "face not found" though the face is there.

## A "?" that is not needed
12. Hollow with a boss, a chamfered boss rim and a constraint to it: changing the wall thickness flags the constraint.

## Usability, not naming (seen in the app, not re-checked)
A downward drag then a typed 8 adds instead of cutting; the number on a side push is the whole width and unlabelled; undo of a suppress says "Undid: a move"; unsuppressing a pocket under a boss leaves the boss a floating body and says only "unsuppressed"; a mate shows in History as two rotates and a move; after a reload the screen is empty with no message; thin stripes on a top face after sketching on it.

## Not exercised
Loft, path repeats, planetary, bevel and worm gears, drawing dimensions beyond one, phone and touch, STEP files from other programs; Pick again and Keep it by clicks only in part.

## After the mends (`in_3636`, the AI's, not reviewed)
Checked by replaying the reproductions; only items 1, 6 and 8 in the running app.
1. Mended: the push, boss and hole stay on the tube's end. If the path edit tilts the end, the sketch is marked "turned".
2. Said, not mended: the pull still moves the whole joined face, now with "?".
3. Mended for halves of a plain split. Grid, drawn and slice splits are not changed and probably share the fault.
4. Mended: each copy is named by its row and column. Older files with several rows renumber.
5. Mended for a push of one wall. If the groove slides off an end, the push shows "?".
6. Said, not mended: where only the round separates the two halves, the pull of one is refused with a message. It cannot be pulled.
7. Mended for move distance and repeat spacing in History (the sketches go along). A changed repeat count, revolve angle, path repeat or later Boolean is only told. A cut that takes nothing now shows "?". Still quiet: a cut that misses only partly, one figure of several missing, a sketch that slides onto a notch inside its face.
8. Mended: the chamfer stays. A "?" still shows after the drag.

## Items 9 to 12 (`in_3685`, the AI's, not reviewed)
Items 9, 10 and 11 clicked through in the running app; 12 not.
9. Mended for a line drawn again exactly where it was (`dec_relink_redrawn_line`), and Unlink works on the broken body. A line redrawn differently (also after a trim or split) stays broken: there is no Pick again for an outline. Dimensions and marks on the deleted line are not restored. Revolve, loft and sweep are not tested.
10. Mended: "lost" in place of the number, and Pick again. As before, a near enough other line can be taken for the measured one.
11. The swapped halves case works, and the U-shaped half pushes the face and says it was in several pieces. A hollow finds its body by the named face in the plain case. Not mended: a hollow where the old body has a face level with the named one; "lower top / taller" (the floor really moves to the other half). Seen, older than these mends and not touched: after a slot moves, a push or pull on a body cut in two can land on the other piece with nothing said.
12. Mended: the needless "?" is gone for new constraints. Files saved earlier still show it.
