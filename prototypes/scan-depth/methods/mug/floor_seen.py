"""Where does one-picture depth put the mug's floor, frame by frame, before any fusion?

usage: floor_seen.py [CASE=mug_At]       (after run_mono.py CASE step=1)
For every fitted view: the height above the page of the depth points within 8 mm of the mug's axis (the middle of
the floor, if the view sees it). Printed for views that look down more than 50 degrees, steepest first.
"""
import sys

import mugc
import numpy as np

sys.path.insert(0, str(mugc.METHODS / "mono"))
import mono  # noqa: E402
from measure import frame_of  # noqa: E402

name = sys.argv[1] if len(sys.argv) > 1 else "mug_At"
c = mono.load_case(str(mugc.CASES / name))
field, axes, _, _ = mugc.load_field(c.dir / "hull_noisy.npz")
centre, top, handle, radius = frame_of(field, axes)
d = np.load(mono.OUT / name / "z_1_1_hull_1_8_3-2-1.npz")
down = np.degrees(np.arcsin(c.R_noisy[:, 2, 2]))
rows = []
for i, box, z in zip(d["i"], d["boxes"], d["z"]):
    if down[i] < 50:
        continue
    cen, dirs = c.rays(i, mono.crop_pixels(box).reshape(-1, 2), True)
    P = cen + z.reshape(-1, 1) * dirs
    m = np.isfinite(z.ravel()) & (np.hypot(P[:, 0] - centre[0], P[:, 1] - centre[1]) < 8)
    if m.sum() > 50:
        h = -P[m, 2]
        rows.append((down[i], m.sum(), np.median(h), np.percentile(h, 10), np.percentile(h, 90)))
print("| view looks down, degrees | depth points within 8 mm of the axis | their height above the page: median (10% to 90%) mm |")
print("|---|---|---|")
for r in sorted(rows, reverse=True):
    print(f"| {r[0]:.0f} | {r[1]} | {r[2]:.0f} ({r[3]:.0f} to {r[4]:.0f}) |")
steep = [r[2] for r in rows if r[0] > 65]
print(f"{name}: views over 65 degrees: {len(steep)}, floor heights {np.round(sorted(steep), 0).tolist()}; views 50 to 65: {len(rows) - len(steep)}, "
      f"median of their heights {np.median([r[2] for r in rows if r[0] <= 65]):.0f} mm")
