# scan-3d (throwaway, `q_photo_to_cad`, step B of `docs/scan_pipeline_plan.md`)

Camera positions and a cloud of coloured points from the frames that Scan 2 saved, with COLMAP (`pycolmap`), on the owner's computer (CPU):

    bash prototypes/scan-3d/run.sh

Writes `scans/<name>/3d/`: COLMAP's model, `points.ply` and `view.html` (turnable; the camera's path).

Scan part's "Choose video…" starts it by itself and takes back `top.jpg` (the table seen from above) to trace into a sketch.

**Meant to learn:** does casual phone video give camera positions, and are there enough points on the object to go on to a shape?
**Not for the product as it is:** the ready-made package has GPL parts built in (see `docs/licenses.md`).
**Learned (2026-12-26, the owner's first video: a mug on a dark wooden table, 12 s, 1080x1920, run by the AI on 4 cores):** with COLMAP's
usual settings 8 of 49 frames were placed. With fainter detail counted, up to 100 frames, looser acceptance of a frame and the best of four
tries, 78 of 100, in about 6 minutes (4.5 of them matching); runs vary. The points are mostly the mug's raised pattern, the camera's path
has jumps (some positions are likely wrong), and the straight-down picture is useless for a tall object: it is meant for flat parts.
**Untried:** a flat part, and video to sketch.

**Solid from outlines (`solid.py`).** The object is cut out of each placed picture (U2-Netp) and the space over the table is carved by those
outlines; `solid.stl` comes out closed, about 8000 triangles, and Scan part adds it as a mesh body at a typed longest length.
**Learned (the owner's 22 live pictures of a mug):** positions good, the white glaze gave almost no points, but the outlines were nearly
perfect and give a recognizable mug with its handle (21 placed, about 2 minutes on 4 cores). Hollows stay filled, sides never photographed
stay too big. **Untried:** the button in the app, other objects, an object with a busy background beside it.

**Learned (a 12 s video going right round the mug, 100 frames).** Matching every frame with every other placed only 54: the pattern that
repeats round the mug let the far side be taken for the near side, and the mapper split into pieces. A video now compares each frame with its
ten neighbours only (**not yet run on that video**). The carving also took away whatever a picture cut off at its edge; it no longer does.

