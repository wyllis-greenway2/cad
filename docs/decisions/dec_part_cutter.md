---
id: dec_part_cutter
kind: decision
status: accepted
origin: human
human_input: in_3543, in_3558, in_3559, in_3570, in_3599, in_3600, in_3626, in_3637, in_3638, in_3642, in_3645, in_3648, in_3654, in_3657, in_3661, in_3663, in_3665, in_3670, in_3697, in_3720, in_3773, in_3783, in_3826, in_3874, in_3876, in_3890, in_3900, in_3907
date: 2026-12-25
depends_on:
  - dec_split_screen: the splitter is the cutter with its lines made by the app
alternative_to:
---
# The Part cutter

The human's: a tool of its own with a scissors icon, with the body operations, picked and let go like any tool. A single line is drawn on the part, one segment at a time from dot to dot, with good snapping (edges, level, upright, lined up with its own dots, so that a flat cut is easy), and the dots can be dragged. The splitter uses the same tool.

**The sketcher's own tools on flat faces** (`in_3599`, `in_3600`): the sketching engine is not made non-planar; where the cutter draws on a flat face it uses the sketcher whole, one face's plane after another. Curved faces come later.

As built, never run: **Shape, Part cutter** puts the Line tool in hand on the part's faces. Each segment is a line of an ordinary sketch on that face (snapping, typed length, constraints, dragging as in any sketch); the next starts at the end of the last; to go round to another face, click the shared edge first. Escape puts the line down (to drag or constrain), Escape again gives the cutter up and the lines stay. Picking the Part cutter (or Line) after putting it down takes the pen up again, free to begin on any face (`in_3626`). Enter, or picking the Part cutter while its pen is in hand, cuts along the last line drawn and all that join it, and hides those sketches: lines in one plane cut straight through from that face (open ends run on past the part); lines on several faces must close into a loop, and the cut is stretched across it.

The AI's own, not reviewed: the above beyond the first paragraph; the cut keeps numbers, so editing a sketch afterwards does not move a cut already made; on curved faces the Part cutter cannot draw for now, which it could before.

**The seam and the look before cutting** (`in_3637`): when the lines close, or cross the part from edge to edge, the surface the cut would follow is shown, see-through, run out past the part into free space, with a scissors button. The button (or Enter, or the cross section's icon, which stands on the surface while the pointer is on it) draws the pieces apart to look at; applying keeps them as separate pieces, in place; giving up goes back to the lines. Both pieces are always kept.

The splitter is built on this tool (`dec_split_screen`).

**One cut, one thing** (`in_3638`): all that is drawn in a session of the cutter, whichever faces it is on, is one item with its own name ("Cut 1"), in History in place of the step, with one eye, one pencil and one cross. The pencil opens it as it was before it was applied: the part whole, the lines shown, the pen in hand; giving up puts the cut back. The cross takes the cut and its lines.

## Round more than one face, and editing (`in_3642`)

The human's: the lines of one cut are one group, active together when the cut is edited; a cut drawn round a wedge is made with straight sides; the exploded preview's slider is usable; Split part uses the app's own window. As built, never run: a loop round more than one face is spanned by flat triangles of the least area between the points drawn, none laid along a face drawn on where that can be avoided (`cutsurface.ts`); dots of different faces at one place move together.

## A cut is a cut, not a sketch (`in_3645`)

The human's: everything drawn in one cutting operation belongs to one cut, with its own name and with edit, hide and exit; edit brings back the cutting mode with the tool in hand; nothing auto hides after the loop is complete; it is called a cut, never a sketch.

As built, never run: the pencil opens the cut with the Line tool in hand; an Exit button (the bar's, or the cross by the cut's name in the view, or the lit pencil) stays while the cutter is up, also once the loop is closed; the words on its row, name and bar say cut. The AI's own, not reviewed: Exit on a cut opened again cuts it as its lines now stand (unchanged: put back where it was in History); on a cut never applied it keeps the lines uncut. The lines of an applied cut stay in view (`in_3648`).

## Always a whole cut; cuts use each other (`in_3648`)

The human's: the lines of an applied cut stay visible; the cut icon shows the pieces drawn apart and an Apply cut button makes the cut; the icon looks like the others; a cut stops at another cut; however little is drawn it describes a complete cut, more lines giving a more detailed joint.

As built, never run: a seam whose end stands on another cut, or points at an earlier one, cuts only the pieces its lines are on, so it meets that cut however it leans or bends (`in_3654`; before, it was trimmed by one flat face of it and could stop short); the preview shows it trimmed to that cut. Lines from face to face that do not close cut the whole plane they lie in, or two half planes folded on a line. The AI's own, not reviewed: the order rule; three or more bends are closed straight across and spanned as a loop, which may not separate the part.

## Preview and cut planes (`in_3657`)

The human's: coming back from the preview keeps the cutting tool; a Preview cuts button on the bar; in the preview each cut plane can be taken in or left out, with buttons to close the preview or apply; a cut plane is selected by clicking its edge, as a cross section plane is.

As built, never run. The AI's own, not reviewed: a plane is a run of joined lines; in the preview a click on its edge leaves it out or puts it back (the last one stays in); a plane left out keeps its lines and is remembered with the cut (`cutoff`); while cutting, a picked plane is taken away by Delete, and a click over the part with the pen up is for drawing, not picking.

A closed loop's cut plane is shown standing out past the part's faces, as an open line's is (`in_3661`).

## The loop is always completed (`in_3663`, changes `in_3657` and the folded half planes)

The human's: the points drawn are control points the cut's path goes through; it is always taken as completing the loop, the rest by the straightest way along the surface. The Close preview button is gone: Exit exploded view does it.

The AI's own, not reviewed: the way is found over the sides of the part's box, not its real surface, so on a part that is not a block it may not follow the surface; it prefers sides not drawn on. Lines all in one plane still cut that plane; lines ending on an earlier cut are left as they were.

## Put away after it is applied; pieces can be deleted (`in_3665`)

The human's: an applied cut hides itself, as a sketch does after its extrusion (this changes the earlier word that its lines stay visible, which now holds while cutting); a single piece can be deleted.

As built, never run. A deleted piece is named in the cut step (`gone`) and left out after the pieces are named, so the others keep their names; with none left the cut goes and the body with it. The AI's own, not reviewed: a cut opened again and changed is cut afresh, so pieces deleted from it come back.

## Lines over curved and mesh surfaces (`in_3670`)

The human's: draw on curved surfaces and across meshes, in the Part cutter first; curved sketching is not decided.

As built, never run (the AI's own, not reviewed). Points are put on the mesh that is shown (`cutmesh.ts`); a line is a straight sketch line between them, on a plane that holds both, which keeps the way over the surface (`surface` on the plane). Lines in one plane cut that plane; other loops are spanned by triangles, completed over the surface and stood out past it, so those cut faces are faceted. Not done: dragging a surface dot (the line goes straight), branching lines, typed lengths on a surface.

Split part's window has a Preview cuts button too (`in_3697`).

The human's (`in_3720`): a line started on a flat face goes on over the edge onto a round one; flat faces stay sketched as usual after a cut down a side; a ring round a cylinder cuts; some snapping on round surfaces.

As built (the AI's own, not reviewed): points snap to dots, sharp edges, and level or in line with the earlier point along the world's axes (within 10 pixels, no mark shown). Lines that go round the part, their clicked points in one plane, cut that plane.

## Joints from Split part (`in_3773`)

The human's: Split part applies Connect's joints, and one joint type menu changes them all.

As built, never run (the AI's own, not reviewed): Split part's window has Joint type (none, pegs and sockets, loose pins, snap hooks, sliding dovetail). Once the cut is kept, each pair of pieces touching face to face gets an ordinary Connect step (`jointsCommand`), all in one change of History. Opening any one of them, the Connect window has "All joints of this cut", ticked. The preview does not show the joints. Whether the pieces can then be put together is not checked.

Tested in a browser at `in_3783` (80 × 40 × 30 block, eight pieces, twelve seams). Pegs, pins and snap hooks: all twelve made. Sliding dovetail: eight, four do not fit (a joint that does not fit is now left out and counted, instead of taking the later ones with it; the AI's own). Changing one joint to pins with "All joints of this cut" changed all twelve. Fixed for it: two pieces of a cut share the face they meet on, so a connector now looks for each face on its own piece, turns the named face to the side the step was made on, and does not call the other piece's side an older name (Connect by hand on split pieces had the same fault). Not checked: whether the pieces can be put together.

## One window for Split part (`in_3826`)

The human's: one window for the automatic split; it opens straight on the preview, with pegs already chosen and shown on the pieces.

As built, never run (the AI's own, not reviewed): Split part's window stays over the preview, with Largest piece, Joint type, Cancel and Apply cuts; the Part cutter's own bottom buttons are not shown for it. A change of size or type shows the pieces anew. The joints are made on the preview's pieces and made again on the kept cut. "Exit Exploded View" goes back to the lines, where the window has Preview cuts. The window's cross gives the split up.

## Draw more cuts, and sheets that are moved (`in_3874`)

The human's: the preview of cuts has Draw more cuts beside Apply cuts, in place of Exit Exploded View (only there); a cut's sheet keeps the knife icon while selected and shows it on hover; a selected sheet has a cross section's mover, which moves its lines; flat and faceted; a sheet moved or turned so it would not go through the body extends to cut right through.

As built, never run (the AI's own, not reviewed): the sheet has arrows, rings and the ball (`cutGizmo`); its lines are made anew on planes marked `through`, one Undo a drag. A moved sheet that is one flat plane cuts that whole plane; a bent one on one face goes through both ways with its ends run out; a faceted one is spanned on its points with a skirt past the part. A place where the plane would miss the body is not taken. A moved sheet no longer stops at an earlier cut.

## + Cut plane, Auto cut, copied planes, right click (`in_3876`)

The human's: a button that adds a cut plane to move; a button that starts the automatic split; a selectable sheet can be copied and pasted; a right click does not put the cutter's tool away. Asked, open: what Auto cut does with planes already added.

As built, never run (the AI's own, not reviewed): Auto cut keeps the planes there and adds only what is needed so no piece passes the size (flat planes square to an axis are counted; others are left as they are and not counted); Cancel goes back to them. Changing the size remakes only its own lines. + Cut plane goes across the middle of the longest side. Copy and Paste are buttons and Ctrl+C, Ctrl+V; a paste stands a tenth of the part further along. A right click ends the line being drawn.

## Tried in a browser (`in_3890`)

On blocks, headless. Mended (the AI's own choices, not reviewed): the cutter's buttons show from the start, not only once a whole cut exists; a straight or bent line on one face, once moved, keeps its sheet and goes through from that face; a paste stands beside its original; a sheet that Undo took is no longer picked; the knife stands on the sheet's highest corner on screen; Split part's preview has Draw more cuts in its window, and at its lines the bar has the cutter's buttons.

## Cuts that did not go through (`in_3900`)

Mended (the AI's own choices, not reviewed). Over an edge: the surface spanned on the lines lay flat on the top face (it was split into two flat halves, each on a face, and the faces were not given to the spanning), and the clicked points were a millionth of a millimetre off the faces, so what dipped in did not meet them. Bent on one face: spanned on its points it lay on that face; lines on one flat face now go straight through from it.

## Tried on a cylinder (`in_3907`)

Headless, nothing changed. Planes, a ring round the side, lines over the top, a line down the side, a wedge by two radii, moving and Auto cut split as drawn. Seen: a wedge drawn down the side to part height cuts a cone from the top's middle, and one down to the bottom rim is closed by a straight line across the bottom, so it comes out smaller than the sector.

## Rationale

The person draws where the cut is wanted; one tool for the model and the splitter keeps one way to learn.
