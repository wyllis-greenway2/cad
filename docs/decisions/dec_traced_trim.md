---
id: dec_traced_trim
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_3742, in_3743, in_3749
date: 2026-12-27
depends_on:
  - dec_mesh_bodies: a trim is triangles on a body that stays exact underneath, as a carving is
alternative_to:
---
# Traced trim: a section run along a path drawn on a surface

Shape, Sculpt, Traced trim: a drag over a part, on any surface (flat, round or mesh), makes one History step. A cross-section (round, bead, ogee, dentil or rope) runs along the path, raised or cut in, wrapped onto the surface. A drag that is nearly straight on one flat face is made straight; one that comes back to its start is closed. The result is triangles: the body under it stays exact, and a trimmed body is left out of STEP export, as a carved one is.

The path stays where it was drawn when a face is later pushed or pulled; it goes with the body when the body is moved, turned or scaled.

It is drawn freehand or point by point (`in_3749`). Point by point uses the Part cutter's way of drawing on a surface: points snap to sharp edges and line up with earlier ones, each pair is joined by the straightest way over the surface, and the turn at a point is mitred. Clicking the last point again, or Enter, lays it; clicking the first closes it.

## Rationale

The person asked to carve across any surface and to make crown molding and trim (`in_3742`). Carving is already made on triangles, so mesh bodies add nothing new in kind.
