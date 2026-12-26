---
id: dec_solids
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_3689, in_3692, in_3705, in_3706
date: 2026-12-26
depends_on:
alternative_to:
---
# Solids under Models, made directly

Models has a Solids group (moved from Shape, in_3705, in_3706; Sculpt, Slash and Carve face are one Sculpt group in Shape): box, cylinder, cone, polygon prism, pyramid, sphere, sphere of polygons, torus, and the regular solids (tetrahedron, octahedron, dodecahedron, icosahedron). A solid is one step of the History (`solid`), a body of its own, not a sketch: a click places it on the ground or a face, the solid is seen as it will be, its numbers are typed in a box beside it or set with the pointer, and a click, Enter or Create makes it. The faces are worked out in `operation/solidshapes.ts` (the preview and the flat-faced solids use the same ones); cylinder, cone, sphere and torus are the kernel's exact surfaces.

The first build (sketch plus extrude) was rejected by the owner: the point is solids that are hard to make from sketches, seen as solids while their numbers are typed. The list of shapes and the step's form are the AI's, not yet reviewed. A solid starts at 20 mm (the AI's choice, not reviewed), so it is seen as soon as it is placed. A solid's numbers cannot yet be changed after it is made.

## Rationale

The owner asked for it (the inputs named above).
