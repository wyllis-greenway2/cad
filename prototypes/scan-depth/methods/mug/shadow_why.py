"""Why own-shadow carving finds nothing on the real mug: two measurements.

usage: shadow_why.py [HALF=A]       (after run_shadow.py)
(1) How bright are the pixels that look into the mug, against the level below which selfshadow.py calls a pixel unlit?
(2) Does the page's shadow turn with the camera? The lamp is found from the page shadow (shading track's shadow.py,
    unchanged) separately for frames grouped by where the camera stands round the mug (8 groups of 45 degrees).
    On the bench the lamp is fixed to the page, so every group gives the same direction. Here a hand turns the page
    under the room's light: the lamp's compass direction on the page should follow the camera's.
"""
import sys

import mugc
import numpy as np

sys.path.insert(0, str(mugc.METHODS / "shading"))
import common as cm  # noqa: E402
import shadow  # noqa: E402
from measure import frame_of  # noqa: E402

half = sys.argv[1] if len(sys.argv) > 1 else "A"
case = cm.load_case(str(mugc.CASES / f"mug_{half}"))
verts, tris, field, axes = cm.hull(case, "hull_noisy_strict")
res = np.load(mugc.R2 / "results" / f"mug_{half}" / "shadow.npz")
centre, top, handle, radius = frame_of(field, axes)
scene = cm.scene_of(verts, tris)
import open3d as o3d
inside, outside = [], []
for i in range(0, case.n, 4):
    C, d = case.rays(i, noisy=True)
    t = scene.cast_rays(o3d.core.Tensor(np.c_[np.tile(C, (len(d), 1)), d].astype(np.float32)), nthreads=2)["t_hit"].numpy()
    ok = np.isfinite(t)
    P = C + t[ok, None] * d[ok]
    r, h = np.hypot(P[:, 0] - centre[0], P[:, 1] - centre[1]), -P[:, 2]
    im = cm.linear_frame(case, i, 1.5).mean(2).ravel()[ok]
    inside.append(im[(r < radius - 8) & (h > 0.75 * top)])
    outside.append(im[(r > radius - 4) & (h > 8) & (h < 0.8 * top)])
inside, outside = np.concatenate(inside), np.concatenate(outside)
level = float(res["level"])
print(f"half {half}: unlit level {level:.3f} (linear light, 0 to 1). Pixels looking into the mug: median {np.median(inside):.3f}, darkest 5% {np.percentile(inside, 5):.3f}, "
      f"share below the level {100 * (inside < level).mean():.2f}%. Outside wall: median {np.median(outside):.3f}, share below the level {100 * (outside < level).mean():.2f}%")

cam = np.array([case.centre(i, True) for i in range(case.n)])
az = np.degrees(np.arctan2(cam[:, 1] - centre[1], cam[:, 0] - centre[0]))
print("| cameras stand at (compass on the page, degrees) | frames | lamp from the page shadow: compass, height above the page | lamp minus camera compass | shadow overlap |")
print("|---|---|---|---|---|")
diffs = []
for lo in range(-180, 180, 45):
    frames = [i for i in range(case.n) if lo <= az[i] < lo + 45]
    if len(frames) < 4:
        continue
    xs, ys, lit = shadow.page_light(case, verts, tris, True, frames)
    L, iou = shadow.light_from_shadow(verts, xs, ys, lit)
    laz, lel = np.degrees(np.arctan2(L[1], L[0])), np.degrees(np.arcsin(-L[2]))
    diff = (laz - (lo + 22.5) + 180) % 360 - 180
    diffs.append(diff)
    print(f"| {lo} to {lo + 45} | {len(frames)} | {laz:.0f}, {lel:.0f} | {diff:+.0f} | {iou:.2f} |", flush=True)
print(f"lamp minus camera compass over the groups: mean {np.degrees(np.angle(np.exp(1j * np.radians(diffs)).mean())):+.0f}, "
      f"spread {np.degrees(np.sqrt(-2 * np.log(np.abs(np.exp(1j * np.radians(diffs)).mean())))):.0f} degrees (a lamp fixed to the page would give differences all round the circle; one that follows the camera, a constant)")
