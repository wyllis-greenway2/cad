# File doctor, stage 1 (throwaway, `in_3366`, `in_3367`)

A coarse STL in, a fine one out: find the flat faces, cylinders, cones, spheres and ring-shaped rounds its corners lie on, then split the triangles and put the new corners on those surfaces. Direction: `dec_mesh_restore`. The restore code itself now lives in the app (`app/src/compiler/meshrestore/`, `dec_file_doctor_preview`); what is here runs it on samples.

```
node samples.ts <folder>          # coarse STLs made by the app's kernel, and each shape's true volume
node run.ts coarse.stl fine.stl
node bench.ts <FreeCAD-library> <folder> 24   # real parts: github.com/FreeCAD/FreeCAD-library, parts CC BY 3.0, not kept here
```

## Meant to learn
Whether the shapes of a CAD part can be found again from a coarse STL well enough to be worth building into the app.

## Learned (2026-12-24, on samples cut by our own kernel at 1.5 mm, 0.6 rad)
Volume, mm3 (true / coarse / restored):

| sample | true | coarse | restored |
|---|---|---|---|
| cylinder | 6283.19 | 6189.86 | 6277.33 |
| plate with a hole | 5993.63 | 6011.55 | 5994.75 |
| cone frustum | 2450.44 | 2369.65 | 2448.04 |
| sphere | 4188.79 | 3937.49 | 4183.55 |
| slot (flat tangent to round) | 2925.38 | 2913.94 | 2923.76 |
| block, every edge filleted | 8124.29 | 8084.96 | 8116.64 |
| post, rims filleted (ring-shaped) | 4485.94 | 4393.60 | 4480.77 |

- Flat, cylinder, cone, sphere work, and with them the fillets of straight edges and their corners (cylinders and spheres).
- A cone cannot be found from where the facets' planes meet (the facets of a triangle strip do not pass through the apex): it is fitted to the corners.
- A fillet round a circular edge (a torus) is fitted too, when at least four rings of corners show it. Two curved surfaces that meet at a slant are still not believed and their triangles stay as they came.
- A closed result is required, else the input is given back.

## Real parts (24 pairs from the FreeCAD parts library, 2026-12-24)
- Each part twice: a coarse STL cut here from its STEP, and the library's own STL beside it (another export). All 48 outputs closed; none took over 1 s (over a minute before the search kept what it had found).
- Bearings, washers, rings, bars and sections: within 0.1% of the true volume after, most within 0.03%.
- Socket head screws were weak; mended the same day (`in_3406`, `in_3413`). The causes: the small round on the head's top edge (radius 0.03 mm) was read as flats or swallowed by the cylinder beside it, and it in turn cast doubt on the whole side of the head. Now all eight coarse screws cut here have every triangle recognised and convert to a solid (one did before). Volume off: M8 and above 0.12% or less, M4 0.39%, M1.6 1.27% (the cause of the last two not examined).
- The shaft coupler: every triangle is recognised now, so the finer mesh works, but it does not convert to a solid. Two holes of one size cross in it, along curves that are neither lines nor circles. Curves drawn through points were tried in the solid builder: the engine still made the bore's face wrongly, and the code was not kept. 30 of 31 test meshes convert.
- The library's own finer STLs of the big screws take longer than they did (M30: 4 s; M64: 10 s, with 1360 triangles still left).
- Volume is a rough measure: it does not show a surface in the wrong place that another makes up for. A distance to the true surface is the measure to add.

## Not learned yet
- Shapr3D's coarse export above all: only our own tessellator and the library's exports have been tried.
- A prism of 12 or more sides that was meant to be flat will be rounded: facets under 40 degrees are read as one curve.
- Freeform surfaces, holes in the mesh, 3MF, large files.
