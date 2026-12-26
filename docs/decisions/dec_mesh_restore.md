---
id: dec_mesh_restore
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_1802, in_1805, in_1809, in_3614, in_3694, in_3709, in_3712
date: 2026-12-03
depends_on:
  - dec_import_doctor: it is the "make it better" choice of the import flow
alternative_to:
---
# Restore a mesh: one recognition engine, two results (a smoother mesh, an editable solid)

The human asked whether a coarse STL (such as Shapr3D's free export) can be upscaled (`in_1802`) and saw that the same tool could turn an STL into a real solid (`in_1805`). **Direction, approved (`in_1809`); nothing is built; in the base plan.**

**Why it can work for parts made in CAD:** the vertices of a coarse mesh lie on the true surface and only the flat triangles between them cut across, so a ring of vertices on one circle can be fitted back to the circle, and the planes, cylinders, cones and spheres can be found and rebuilt. One recognition engine gives two outputs: a clean fine mesh for printing, or an exact solid with real faces you can edit (push and pull, cut, round, extrude from).

**Honest limits:** detail that is lost entirely (a feature smaller than a facet, a thin fillet that collapsed) cannot be invented; free-form surfaces are approximated; **smooth blends (fillets) are the unsolved part in the research** (a 2025 paper: manual post-processing is always required). The tool says what it recognised and what it estimated, and marks the guesses. A realistic first target is planes, cylinders, cones and spheres with sharp edges, with blends as a stretch.

**The origin is kept** (`dec_import_doctor`): the original mesh stays, so a restore can be repeated.

**Not yet researched:** the commercial mesh-to-CAD tools (Fusion, FreeCAD, Geomagic Design X and others), to know how high the bar is. Today's import joins coplanar triangles into flat faces and leaves curved parts faceted (`dec_import_mesh`, "not built: fitting cylinders and spheres").

**On mesh bodies too (`in_3614`):** the doctor is offered on a mesh body of up to 40,000 triangles (12,000 until `in_3694`) (not one with crumbs or smoothing set). It is taken only when it comes out a solid; otherwise the part stays the mesh body it is.

A curve is not recognised where one step of it spans far more of the way round than the others, or a sphere where many corners lie flat on one face of it: a flat end read as round made a solid larger than the part with nothing to show it.

**Held to the mesh that came in (`in_3709`):** a restored solid, or a smoothed mesh, is refused when it stands more than 3 % of the part's size from the mesh (1.2 % when the bulge is also steep for its facet), or loses a mesh corner by more than 2 % (`meshrestore/stray.ts`). The other checks compare it with the doctor's own recognised surfaces, so a surface read wrongly passed them. Over about 500 good conversions of exact parts none came near; it catches gross misreadings only, not a small one such as a 1 % dome.

**Repair mesh in the ring (`in_3712`).** Besides the offer after an import and the History row's button, the doctor is opened by Repair mesh in the Shape ring (bandaid icon; the row's button has the same icon and words). When it cannot be used the item is dimmed and says why: not a mesh import, already repaired, cleaned or smoothed, or too many triangles. A preview of a part with surfaces not made out says that making it a solid may not work, not that the mesh is fine.

## Rationale

It rescues people from coarse exports and from downloaded models with no source file (a common complaint: "no STEP, not remixable"), it makes imports first-class parts that can be edited, and it is one engine for two features. It runs locally, so it costs the company nothing to give.
