"""How much does the light on one spot of the object change from view to view?

usage: light_moves.py CASE_DIR [hull=hull_noisy]
Spots on the outline model's skin, brightness in linear light (blurred 3 px) in every view that sees the spot face
on (cosine over 0.5, nothing in the way). Per spot: (90% - 10%) / median over its views. Median over spots.
With a lamp fixed to the object's table a matte spot keeps its brightness (bench); here the page is turned under
the room's light, so it does not.
"""
import sys

import mugc
import numpy as np

sys.path.insert(0, str(mugc.METHODS / "shading"))
import common as cm  # noqa: E402

case = cm.load_case(sys.argv[1])
hull = dict(a.split("=") for a in sys.argv[2:]).get("hull", "hull_noisy")
verts, tris, _, _ = cm.hull(case, hull)
normals, tris = cm.normals_of(verts, tris)
pick = np.arange(0, len(verts), max(1, len(verts) // 6000))
light, facing = cm.gather(case, verts[pick], normals[pick], cm.scene_of(verts, tris), True, range(0, case.n, 2), min_facing=0.5, blur=3.0)
seen = np.isfinite(light).sum(0)
ok = (seen >= 6) & (normals[pick][:, 2] > -0.5)  # not the top
with np.errstate(all="ignore"):
    swing = (np.nanpercentile(light[:, ok], 90, 0) - np.nanpercentile(light[:, ok], 10, 0)) / np.nanmedian(light[:, ok], 0)
print(f"{case.name}: {ok.sum()} spots on the sides, seen by {np.median(seen[ok]):.0f} views; brightness swing over views, median {np.median(swing):.2f}, "
      f"10% to 90% of spots {np.percentile(swing, 10):.2f} to {np.percentile(swing, 90):.2f}")
