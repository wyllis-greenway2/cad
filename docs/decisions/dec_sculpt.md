---
id: dec_sculpt
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_3565, in_3568, in_3577, in_3578, in_3583, in_3584, in_3590, in_3591, in_3595, in_3603, in_3606, in_3608, in_3609, in_3611, in_3612, in_3615, in_3616, in_3619, in_3621, in_3627, in_3628, in_3634, in_3641, in_3643, in_3649, in_3652, in_3666, in_3668, in_3669, in_3674, in_3676, in_3677, in_3680, in_3682, in_3719, in_3725, in_3729, in_3730, in_3995, in_4009, in_4012, in_4015, in_4020, in_4029, in_4043, in_4032, in_4054, in_4057, in_4061, in_4069, in_4070, in_4076, in_4081, in_4082, in_4091, in_4095, in_4097, in_4098, in_4101, in_4133
date: 2026-12-25
depends_on:
  - dec_mesh_bodies: a sculpted body is a mesh body; a change to what mesh bodies are changes this
  - prin_graph_is_truth: the sculpted mesh is kept in a History step, never edited outside it
alternative_to:
---
# Sculpting brushes

Brushes (add, remove, smooth, flatten) that split, join and turn triangles under them, with mirror and undo by stroke. They work in the
app's own view; there is no separate screen (`in_3568`).

A selected flat face is sculpted alone: the body under it stays exact, as with carving. The brushes move the face's triangles only out of
or into the face, and its edges stay put. The History step keeps the sheet, which is put on the exact body after all the exact steps. A
selected body (or a mesh body) is sculpted whole and becomes a mesh body.

The rules for how fine it gets, approved by the owner:
1. The finest edge follows the brush size: the Triangle size slider sets the radius over it, 2 to 20, starting at 6, the old Coarse (`in_3668`, `in_3669`; it was three buttons).
2. It has a floor, 0.05 mm, low enough for a brush made small by zooming in (the number is the AI's; it was 0.5, 0.25, 0.2).
3. Only bent places get that fine; flat places keep edges up to a third of the brush.
4. A body keeps at most 500,000 triangles; a meter shows the count, and at the limit the brush shapes without adding.

View, Mesh triangles draws the edges of the bodies' triangles (`in_3577`).

A sculpted face's own edges stay exact edges: selected, chamfered, filleted and used by tools as before (`in_3578`); a chamfer or
fillet is made on the exact body and the sculpted sheet is clipped to the smaller face.

Nothing has to be selected: the brush works on whatever flat face or mesh body is under it, and Done keeps a step for each one
brushed (`in_3583`). A selected face or body limits it to that one; a selected exact body is sculpted whole.

Add and remove push a rounded dome, evened out as they go, with touches spaced by the brush's size and not by the pointer's speed.
A right click puts the tool down and keeps what was made, as with other tools (`in_3584`).

**The tool's controls (`in_3668`):** the operation bar at the bottom, with its cross (cancel) and its apply button (done), and three icon buttons: the brushes (Add material, Remove material, Smooth, Flatten; more may come), the paint brush with
sliders for brush size, strength and triangle size (with Mirror and the triangle count; a brush may add its own settings there), and the triangle for showing triangles. Undo and Redo are the app's own and step the strokes. The brush's
reach is the pointer's teal disc lying on the surface. Its size is fixed on the screen, so zooming in makes it finer on the model; a stroke keeps the size it started with.

It is a tool in hand like the others (`in_3590`): the ⋯ list opens with it, choosing anything else puts it down and keeps what was
made, and Enter or a right click does the same. Undo, Redo and Esc go to the brushes.

A face's brushed triangles are a control net: what is drawn and what goes on the body is that net rounded onto gradual curves
(Loop's rules, two levels where it bends, `math/rounded.ts`; `in_3591`). A whole sculpted body is not rounded, so an imported one keeps
its detail.

**Clay (`in_3595`), in place of one sheet per face:** the brushes work the whole body, across its edges, each corner pushed its own
way out. For an exact body the step keeps its surface before and after; the difference is added to and scraped from the exact body
(`compiler/kernel/mesh/clay.ts`), so untouched faces are still picked, pushed and pulled. Where the body is cut back later, added
clay beyond the cut goes with it. A selected face only picks its body. Exact edges under the clay are not offered. Steps sculpted
face by face before this still open as they were made. A curved edge the clay makes cannot be chamfered or filleted: the Smooth
and Flatten brushes round or bevel it instead.

**Smooth strokes (`in_3603`):** adding and removing make the triangles under the brush even first, push along normals averaged with
their neighbours', soften each touch and polish the whole stroke when it ends. Corners never brushed are not rounded. Round
walls are brushed like any other surface.

**Round walls and resizing (`in_3606`):** long triangles are cut before the first stroke, and added clay that no longer reaches the
body after it is resized is dropped.

Where clay meets the body's own faces a line is drawn only where the surface turns by more than the 40 degrees of any edge
(`in_3609`).

**A push cuts the sculpture, or stretches it (`in_3669`, in place of always carrying it, `in_3611`, `in_3612`):** a flat face pushed or pulled cuts: the clay stays where it is and what is beyond the body goes. A round wall given a new radius
stretches it: the clay goes with the wall, fading out inside the body (`math/claymove.ts`). After such a step on a sculpted body a button in the bottom bar says which was done, and a press changes it (the step keeps the choice).
The AI's own: a sculpted face that is pulled out takes its sculpture with it also when cutting, since left behind it would be buried with sealed holes. Holes and cuts made later go through the clay. A change to an earlier step (the
extrude's depth, the sketch) makes no such choice: the clay stays.

**Smoother still (`in_3615`, `in_3616`):** one stroke of add or remove builds to a single height however often it passes, and the next
stroke lays another layer. After Done the light is blended where clay meets the body or other clay, unless the surface turns a
sharp edge.

The difference of before and after is taken with the two a margin apart (`math/claysheath.ts`), so unchanged places leave nothing
behind, and a whole round wall is lit from its axis (`in_3619`).

The finish stays glossy, so the part reads in the world (`in_3627`). The Smooth brush goes over its place several times at each touch
(`in_3628`); a key to smooth with any brush is put off for later.

Where the body is still the one that was sculpted, the sculpted surface is used as it is, its unbrushed triangles still the exact
faces; added and scraped volumes are worked out only when the body was changed since (`in_3634`). The Smooth brush also draws
toward one gentle curve through everything under it, so wide bumps go and no flat place is made.

Against lumps (`in_3641`): a pushing stroke measures from the surface as it found it, the brush follows the pointer a little behind, and
the end of a stroke is polished longer.

Creamy strokes (`in_3643`): an add or remove stroke remembers where each corner stood and its way out, and lays its height by the nearest point of the whole route the brush went, with the hand's wobble taken out of the route when
it ends. Nothing on the surface is averaged during or after a pushing stroke: averaging on uneven triangles was what made the orange peel. The dome's rim is rounder, which also makes the stroke a little narrower.

Where the body was changed since and the clay is added and scraped, an unchanged corner beside a changed one stays at the surface, so thin clay has no pits showing the face through (`in_3643`).

Even triangles (`in_3652`): the soft brushes leave no bunches of small triangles. When an add, remove or smooth stroke ends, what it touched is made again in one size for the stroke's brush: long edges cut, short ones joined, edges turned
until about six triangles meet at each corner, corners spread along the surface, and the heights taken again from the brush's route. Clay is no longer rounded by cutting its bent triangles finer: it goes on the body as brushed.
A tool for sharp features, which would want triangles bunched, is not built.

No pinching (`in_3666`): the gentle surface the Smooth brush draws toward may bend both ways, and the brush fades out softly to its rim, so a raised stroke beside a sunk one smooths into an S and not a corner.

**No needles, no folds (`in_3674`):** as Sculpt opens, long edges are cut and turned so that no needle triangle is left, and each new corner goes on the exact surface's curve, so a round wall stays round. At the end of a stroke a place folded
back on itself is drawn open (faces more than about 127 degrees apart).

**Four more brushes, as Blender has them (`in_3676`, `in_3677`):** Grab drags what is under the brush along the plane facing the eye (no Strength; triangles evened when let go). Inflate pushes each point its own way out, further each time it is gone over. Crease cuts a sharp
groove, Ctrl a sharp ridge. Pinch draws the surface in toward the stroke, Ctrl spreads it. Shift smooths with any tool, Ctrl reverses Add, Remove, Inflate, Crease and Pinch, and F then moving the pointer sets the brush size (a press keeps it).

**A face pushed in slices the sculpture (`in_3682`):** the sculpted surface itself is cut at the new face and stays the body, so its triangles are kept. Where that cannot be the body (a hole drilled since) it is still put together from the exact body and the clay.

Not built (before clay, kept for the record): curved faces, brushing over an edge onto the next face, and both a sculpting and a carving on one face.

Mirror is chosen by axis: any of X, Y and Z, together if wanted, each across the middle of the body (`in_3719`).

Ctrl and the scroll wheel size the brush and + and - step its strength, in both brush tools (`in_3725`); F still sizes it by moving the pointer. A trackpad pinch goes on zooming.

In either brush tool, the first body the brush touches is the only one until Done (`in_3729`, `in_3730`).

**Fit surface (`in_3995`):** a fifth brush. It fits a plane, cylinder, ball or curved sheet (cubic) to what is under it, joined without a sharp edge, and draws the corners onto it, so bumps go without the shrinking of averaging. Its own settings: the surface (Auto or one of the four) and keeping one surface for a whole stroke. Not on a smooth cage. The numbers (50 degrees of bend, 1.3 of the radius) are the AI's (`math/fitsurface.ts`, `math/sculptmesh.ts`).

**Ridge (`in_4009`):** a surface choice of Fit surface. One drag along a ridge or groove, worked on release: each side is fitted as its own sheet with the crest left out, the spine is where they cross, and Roundness softens the meeting (0 to 6 mm). The numbers are the AI's (`math/ridge.ts`).

**Now named Smooth curve (`in_4012`).** A sharp edge under the brush is found from the ways the triangles face, and each side is smoothed by itself so the edge is not rounded over. Ridge goes the whole way from 40 % strength up.

**Smooth form (`in_4015`):** a sixth brush. Each point is drawn onto a cubic patch fitted to the points round it, so bumps go and the shape keeps its size; a sharp edge is left alone. It splits and joins no triangle. Its settings: Breadth (how far a patch looks, 2 to 15 mm) and **Smooth whole body**, one pass an undo step. The numbers are the AI's.

**Surface tension (`in_4020`):** a brush. The facings of the triangles under it are run into one another and the points moved to suit, the volume held. It spares no edge, and thin or oval sections turn rounder the longer it is held. It splits and joins no triangle. The numbers are the AI's.

**Polish and Rebuild blend (`in_4029`):** two brushes. **Polish** evens out how the surface bends (waves in the curvature shorter than Wave length, 5 to 40 mm, go), moves a point at most 0.6 mm a stroke, leaves sharp edges, and has **Polish whole body**. **Rebuild blend** is painted over a lumpy join: on release the triangles there are made even and the surface is solved for again from what is round it, so what was in the area, sharp edges too, is replaced. The numbers are the AI's.

**Magic brush (`in_4054`):** a brush that treats each point by what it is part of. A thin part (a handle) is laid on a tube fitted to the piece of it under the brush, a gently curving centre line with a cross section round it (`math/tube.ts`, `in_4057`), each touch easing it only a little of the way, the roughness first and the form slowly (`in_4069`), under the brush its long triangles split and its crowded ones joined, as the other brushes do but only to the size they are there to begin with, its jagged places smoothed a little without thinning it (`in_4076`) (`in_4070`), its strays pulled in and its triangles made even when the brush is lifted, the flare at the joins left as it is; a thick one gets Smooth form and Polish, which leave sharp edges; in between, a share of each. Its thickness is read as it goes, for lengths in proportion to the body. It does its work every half brush width of the way rather than at every touch, for speed (`in_4061`). On thick parts it splits and joins no triangle. It takes the place of a one-press clean up of the whole body, which left the handle ragged. The numbers are the AI's.

**Zebra stripes (`in_4032`):** a switch in the brush settings. The sculpted body is drawn as mirroring lamps in a ring round the eye, so uneven bending shows as wobbling stripes. A view only; nothing is changed or saved.

**Clean edge** (`in_4133`: a real tool for ragged edges, kept to the edge, leaving no mark on the walls). One drag along an edge; the
work is done when the pointer is lifted (`math/cleanedge.ts`). Short stretch by short stretch the surface on each side is told apart by
the way it faces and fitted as a gently curved sheet; the edge is where the two cross, drawn as one smooth line, and a corner the drag
goes round stays a corner. Points by the edge are put on their sheet or on the edge; the move is whole there and fades to nothing
within the brush's size (the AI's choice of how), so the walls keep no stroke mark. Brush settings: size, strength (full from 40%),
triangle size, and Roundness (0 crisp, up to 6 mm).

## Rationale

Strokes are not replayed: the step keeps the finished triangles, so a long sculpt opens as fast as a short one. The price is that an edit
to an earlier step does not change a body sculpted whole.

**Teeth on a scan (`in_4082`):** while a mesh body is sculpted an edge is drawn hard only past 45 degrees (25 on a body modelled here), so a scan's shallow bends are not drawn as teeth. The Magic brush also takes away the little pyramids of a thin part, turns a diagonal where the surface then bends less, softens shallow bends with Remove ridges off as well, and reads a spike as being as thick as the corners round it.

**Ridge protection and Edge rounding (`in_4095`):** two sliders on Magic, Smooth form and Polish, in place of switches. Protection runs from none (ridges and edges are rounded off) to full (gentle ones are kept too), 60 at first. A protected edge along a long line is made clean: each side is read as its own gently curved sheet, the mesh goes onto it, and the two meet in a knife edge or go round into one another on Edge rounding's radius (none, or 1.8 to 4 mm; 2 at first). Thin parts and what is within a few millimetres of one are not reshaped, so the edges of a thin wall are only kept.

The Magic brush is called **Magic smooth** (`in_4097`).

**Heavy brushes on a thread (`in_4098`):** Magic smooth, Smooth form and Polish are worked off the page's thread, so the view stays live. The page keeps a stroke's touches until the answer is in, and works them itself if the result is needed first (Undo, Done, another brush) or no thread can be had.

**A ridge runs on (`in_4101`):** only a long, narrow turn of the surface, seen over about 2.5 mm, is protected (at least 8 mm long). A shard by itself is not, however sharp. Protecting and sharpening use this one reading (`math/edge.ts`).
