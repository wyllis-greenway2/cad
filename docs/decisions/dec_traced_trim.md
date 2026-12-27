---
id: dec_traced_trim
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_3742, in_3743, in_3749, in_3763, in_3775, in_3782, in_3784
date: 2026-12-27
depends_on:
  - dec_mesh_bodies: a trim is triangles on a body that stays exact underneath, as a carving is
alternative_to:
---
# Traced trim: a section run along a path drawn on a surface

Shape, Sculpt, Traced trim: a drag over a part, on any surface (flat, round or mesh), makes one History step. A cross-section (round, bead, ogee, dentil or rope) runs along the path, raised or cut in, wrapped onto the surface. A drag that is nearly straight on one flat face is made straight; one that comes back to its start is closed. The result is triangles: the body under it stays exact, and a trimmed body is left out of STEP export, as a carved one is.

The path stays where it was drawn when a face is later pushed or pulled; it goes with the body when the body is moved, turned or scaled.

It is drawn freehand, or with the Part cutter's own pen, with all its snaps (`in_3763`): Enter lays trim along the lines and they are not kept. It also follows lines picked before the tool is opened, or pressed while it is in hand: body edges, sketch lines and circles. Its middle, outer or inner edge lies on the line (left or right for an open one), and an offset moves it further.

On an edge it goes over both faces at 45 degrees, or lies on one face or the other (`in_3775`). At a corner the two runs meet in a true mitre, however the section is tilted.

A dentil trim has a solid block on every sharp corner and fits its blocks between corners, so none is cut aslant in a mitre.

A trim over both faces of an edge has a crest that is peaked, as the edge is, or rounded, chosen with a button (`in_3784`); peaked unless chosen.

## Rationale

The person asked to carve across any surface and to make crown molding and trim (`in_3742`). Carving is already made on triangles, so mesh bodies add nothing new in kind.
