---
id: dec_traced_trim
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_3742, in_3743, in_3749, in_3763, in_3775, in_3782, in_3784, in_3896, in_3902, in_3903, in_3913
date: 2026-12-28
depends_on:
  - dec_mesh_bodies: a trim is triangles on a body that stays exact underneath, as a carving is
alternative_to:
---
# Traced trim: a section run along a path drawn on a surface

Shape, Sculpt, Traced trim: a drag over a part, on any surface (flat, round or mesh), makes one History step. A cross-section (round, bead, ogee, cove, quarter round, bevel, steps, reeded, crown, dentil, rope, or a shape the person drew) runs along the path, raised or cut in, wrapped onto the surface. A drag that is nearly straight on one flat face is made straight; one that comes back to its start is closed. The result is triangles: the body under it stays exact, and a trimmed body is left out of STEP export, as a carved one is.

The path stays where it was drawn when a face is later pushed or pulled; it goes with the body when the body is moved, turned or scaled.

It is drawn freehand, or with the Part cutter's own pen, with all its snaps (`in_3763`): Enter lays trim along the lines and they are not kept. It also follows lines picked before the tool is opened, or pressed while it is in hand: body edges, sketch lines and circles. Its middle, outer or inner edge lies on the line (left or right for an open one), and an offset moves it further.

On an edge it goes over both faces at 45 degrees, or lies on one face or the other (`in_3775`). At a corner the two runs meet in a true mitre, however the section is tilted.

A dentil trim has a solid block on every sharp corner and fits its blocks between corners, so none is cut aslant in a mitre.

A trim over both faces of an edge has a crest that is peaked, as the edge is, or rounded, chosen with a button (`in_3784`); peaked unless chosen.

The section is chosen from the moulding catalog (`dec_moulding_catalog`). A shape of one's own is a closed sketch shape, used as in Loft (a profile, then the trace): select it (with lines, if the trim is to go along them) and open the tool, or choose From a sketch and click it. It is kept at the size it was drawn; its longest straight side is the back that lies on the surface; the step keeps a copy, so a later edit of the sketch does not change the trim. A trim is a height above the surface at each place across, so a shape that hides part of itself under an overhang loses the overhang.

In the Sculpt menu the tools that work on a surface's mesh or cage (Detail mesh, Smooth cage, Deform cage, Mesh detail) stand together (`in_3896`).

The built-in sections are the app's own drawings of the common shapes, each as deep for its width as the stock it is sold as (`in_3903`); no seller's drawings are copied. Choosing a section keeps the width and sets the depth.

An open run ends flush with the body it stops at, and a dentil trim on an open run begins and ends with a whole block (`in_3913`).

## Rationale

The person asked to carve across any surface and to make crown molding and trim (`in_3742`). Carving is already made on triangles, so mesh bodies add nothing new in kind.
