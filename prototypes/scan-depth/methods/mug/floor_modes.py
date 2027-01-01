"""The steepest views, which alone see the mug's floor: where does one-picture depth put the floor under each of
methods/mono's own ways of tying the network's number to mm?

usage: floor_modes.py [CASE=mug_At] [MIN_DOWN=65]       (after run_mono.py CASE step=1, for the cached network output)
Modes of mono.align (round 1 used "hull"): "hull" fits on all hull pixels the depth agrees with; "rim" only on hull
pixels within 6 crop px of the outline; "page" only on the paper round the object; "page+rim" on both, half each.
Printed: height above the page of the depth points within 8 mm of the mug's axis, per view and mode, and the
fitted scale a (inverse depth per unit of the network's number; near 0 = the network switched off).
"""
import sys

import mugc
import numpy as np

sys.path.insert(0, str(mugc.METHODS / "mono"))
import mono  # noqa: E402
from measure import frame_of  # noqa: E402

name = sys.argv[1] if len(sys.argv) > 1 else "mug_At"
min_down = float(sys.argv[2]) if len(sys.argv) > 2 else 65
c = mono.load_case(str(mugc.CASES / name))
field, axes, _, _ = mugc.load_field(c.dir / "hull_noisy.npz")
centre, top, handle, radius = frame_of(field, axes)
inv, boxes = mono.depth_maps(c)
h = mono.load_hull(c, True)
sc = mono.scene(h["verts"], h["tris"])
down = np.degrees(np.arcsin(c.R_noisy[:, 2, 2]))
MODES = ("hull", "rim", "page+rim", "page")
print("| view looks down | " + " | ".join(f"{m}: floor mm (scale)" for m in MODES) + " |")
print("|---|" + "---|" * len(MODES))
for i in np.argsort(-down):
    if down[i] < min_down:
        break
    page, sheet, hull, _ = mono.view_geometry(c, i, boxes[i], sc, True)
    cen, dirs = c.rays(i, mono.crop_pixels(boxes[i]).reshape(-1, 2), True)
    cells = []
    for mode in MODES:
        z, coef = mono.align(inv[i], page, sheet, hull, mode, warp=True, tol=(3.0, 2.0, 1.0))
        if coef is None:
            cells.append("no fit")
            continue
        z = np.fmax(np.fmin(z, page), hull)
        P = cen + z.reshape(-1, 1) * dirs
        m = np.isfinite(z.ravel()) & np.isfinite(hull.ravel()) & (np.hypot(P[:, 0] - centre[0], P[:, 1] - centre[1]) < 8)
        cells.append(f"{np.median(-P[m, 2]):.0f} ({coef[0]:.4f})" if m.sum() > 50 else "axis not seen")
    print(f"| {down[i]:.0f} | " + " | ".join(cells) + " |", flush=True)
