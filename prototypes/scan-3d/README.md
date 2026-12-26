# scan-3d (throwaway, `q_photo_to_cad`, step B of `docs/scan_pipeline_plan.md`)

Camera positions and a cloud of coloured points from the frames that Scan 2 saved, with COLMAP (`pycolmap`), on the owner's computer (CPU):

    bash prototypes/scan-3d/run.sh

Writes `scans/<name>/3d/`: COLMAP's model, `points.ply` and `view.html` (turnable; the camera's path).

Scan part's "Choose video…" starts it by itself and takes back `top.jpg` (the table seen from above) to trace into a sketch.

**Meant to learn:** does casual phone video give camera positions, and are there enough points on the object to go on to a shape?
**Not for the product as it is:** the ready-made package has GPL parts built in (see `docs/licenses.md`).
**Not run** by the AI (the calls were checked against the package's own signatures). **Learned:** nothing yet.
