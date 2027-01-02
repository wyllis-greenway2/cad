---
id: dec_mesh_to_cad
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_4153, in_4154, in_4180
date: 2027-01-01
depends_on:
  - dec_mesh_restore: its "exact faces" kind hands a mesh to Repair mesh's builder, and the tool stands beside Repair mesh; a change to that builder or to what Repair mesh takes changes this
  - dec_mesh_bodies: it reads the mesh from the import step that holds a mesh body, and takes that step out when the CAD part is made
  - dec_scan_fresh_link: the video scan's mesh is its main input, and the direct path reads that scanner's cameras and outlines
alternative_to:
---
# Make CAD: any mesh into a real CAD part at the level it can reach, then made perfect within set limits

The human asked for it (`in_4153`) and let the AI build it overnight on its own defaults (`in_4154`). **Built by the AI, not reviewed by the human: provisional until they approve or reject it.**

**What it does.** Mesh to CAD (`in_4238`: Shape ring under Sculpt, and a button in the bottom bar while a mesh is selected and nothing else is going on; called Make CAD before) takes the mesh of an import (an STL, or a scan) and offers the ways it can be built again as CAD, the best first, each with how far it stands from the mesh:

1. **Exact shapes**: a turned part (one sketch, one revolve), a pulled part or a stack of pulled steps (sketches and extrudes, holes as real circles), or exact faces (flats, rounds, cones, balls) sewn by Repair mesh's builder. Outlines are straight lines and arcs.
2. **Partly free outline**: turned or pulled, where part of the outline is a free curve.
3. **Smooth skin**: a loft through cross-sections (the cage), for parts that are neither.
4. **Stays a mesh**: nothing fits well enough; it says so and changes nothing.

The part is made as ordinary history steps that can be edited, and the import is switched off in the same step of Undo, so one Undo brings the mesh back. Repair mesh itself is not changed.

**Made perfect, within limits the person sets.** After fitting, what is nearly regular is made exactly so: directions upright, parallel or square, lines running smoothly into arcs, equal sizes, shared centres and levels, round numbers, mirror symmetry, even patterns. Each is listed with how far it moved the surface and can be turned off. Sliders with defaults taken from the mesh itself: how far the part may stand from the mesh, the angle below which directions are straightened, the step sizes are rounded to, the smallest detail that is not noise; and whether symmetry and patterns are looked for. Nothing is made perfect that moves the surface further than the limit, and the whole is checked against the mesh again at the end.

**Where it lives.** `app/src/meshcad/` (a folder of its own that can be taken out, like the scan folders; `README.md` there lists how). The engine is plain TypeScript with no new dependency. Its test bed, with parts whose true shape is known, is `prototypes/mesh-cad/`.

**From video directly** is a prototype only (`prototypes/video-cad/`): it fits a turned or pulled part straight to the outlines the cameras saw, since the scanner's mesh stands 1 to 5 mm from the true part on rendered test videos (swollen walls, flat tops, filled hollows). What it reached is in that folder's README; nothing of it is in the app.

## Rationale

A scan is rough and rounded, so Repair mesh, which reads exact CAD exports only (its tolerance is a hundred-thousandth of the part's size), cannot read it; a second reader that allows for noise is needed, and the levels follow from how parts are made: most made parts are turned or pulled, some are a skin, the rest stay a mesh. Giving history steps, not a dumb solid, is what makes the result real CAD (`dec_scope_real_cad`): the person can change a diameter afterwards. Perfecting is kept apart from fitting and held to the mesh by a limit, because the human asked that scan accuracy is not lost (`in_4153`: "we don't want to lose real world scan data accuracy"), while noise is taken out. It is a folder of its own because the human has not yet seen it, so that rejecting it costs nothing.

**Piece by piece** (`in_4242`). A generic tool, not one made for a kind of object: a mesh no single builder explains is taken apart, each piece read by the builder that fits it, and the pieces joined.
First step built: a turned body with swept pieces standing off it (`compiler/pieces.ts`). Joins are filleted, the radius read from the mesh. Straight pieces with one join are read too. Pulled bodies with pieces standing on their flat faces are read too. Not yet: other bodies, bent or twisted pieces.
