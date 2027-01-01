"""How well do a case's cameras line neighbouring frames up on the object's own surface?

usage: camcheck.py CASE_DIR [hull=hull_noisy] [step=3] [cams=noisy]   (cams=true hull=hull: a bench case's true cameras, as a control)
For every step-th frame and its 2 nearest neighbours (by viewing direction): the neighbour is laid over the frame
through the outline model's side skin (heights 5 mm to 0.8 of the top, where the outline model is near the true
surface), then the shift in pixels that lines the two up best is searched (-6..6 px, correlation of fine brightness).
With right cameras and a right surface the shift is 0. Prints its size over all pairs, and the correlation reached.
Works on bench cases too (gives the bench's imitation of page cameras for comparison).
"""
import sys

import mugc
import numpy as np

sys.path.insert(0, str(mugc.METHODS / "stereo"))
from common import Scan, cv2  # noqa: E402
from sweep import neighbours  # noqa: E402

opts = dict(a.split("=") for a in sys.argv[2:])
scan = Scan(sys.argv[1], opts.get("cams", "noisy"), opts.get("hull", "hull_noisy"))
step = int(opts.get("step", 3))
top = -scan.hull["verts"][:, 2].min()
Kinv = np.linalg.inv(scan.K)
fine = lambda g: g - cv2.GaussianBlur(g, (0, 0), 4)


def at(im, x, y):
    """Picture values between pixels (cv2.remap in rows of 4096: it refuses, or goes wrong on, one long row)."""
    n, pad = len(x), (-len(x)) % 4096
    return cv2.remap(im, np.pad(x, (0, pad)).astype(np.float32).reshape(-1, 4096), np.pad(y, (0, pad)).astype(np.float32).reshape(-1, 4096),
                     cv2.INTER_LINEAR).ravel()[:n]


# The fine brightness next to the outline is the jump to the background, not the surface: on a first try that alone
# gave the bench's TRUE cameras a "shift" of 6 px. So pixels within 10 px of the outline are left out, in both frames.
inner = lambda near: cv2.erode(np.isfinite(near).astype(np.uint8), np.ones((21, 21), np.uint8)) > 0
shifts, best, zero = [], [], []
for i in range(0, scan.n, step):
    near = scan.hull_range(i)[0]
    ys, xs = np.nonzero(inner(near))
    P = ((np.c_[xs, ys, np.ones(len(xs))] @ Kinv.T) * near[ys, xs][:, None] - scan.t[i]) @ scan.R[i]
    side = (-P[:, 2] > 5) & (-P[:, 2] < 0.8 * top)
    ys, xs, P = ys[side], xs[side], P[side]
    ref = fine(scan.gray[i])
    for j in neighbours(scan, i, 2):
        xy, z = scan.project(P, j)
        nj = scan.hull_range(j)[0]
        xr, yr = np.round(xy[:, 0]).astype(int), np.round(xy[:, 1]).astype(int)
        inb = (xr > 8) & (xr < scan.w - 9) & (yr > 8) & (yr < scan.h - 9)
        vis = inb.copy()
        vis[inb] = np.abs(nj[yr[inb], xr[inb]] - z[inb]) < 1.5  # the same skin is in front in the neighbour too
        vis[inb] &= inner(nj)[yr[inb], xr[inb]]
        if vis.sum() < 3000:
            continue
        other = fine(scan.gray[j])
        a = ref[ys[vis], xs[vis]]
        a = (a - a.mean()) / (a.std() + 1e-6)
        score = np.zeros((13, 13))
        for dy in range(-6, 7):
            for dx in range(-6, 7):
                b = at(other, xy[vis, 0] + dx, xy[vis, 1] + dy)
                score[dy + 6, dx + 6] = np.mean(a * (b - b.mean()) / (b.std() + 1e-6))
        py, px = np.unravel_index(score.argmax(), score.shape)
        sub = []
        for k, (p, line) in enumerate(((py, score[:, px]), (px, score[py]))):
            if 0 < p < 12:
                den = line[p - 1] + line[p + 1] - 2 * line[p]
                sub.append(p - 6 + (0.5 * (line[p - 1] - line[p + 1]) / den if den < 0 else 0))
            else:
                sub.append(p - 6)
        shifts.append(np.hypot(*sub)), best.append(score.max()), zero.append(score[6, 6])
shifts = np.array(shifts)
print(f"{scan.name} {scan.cams} cameras: {len(shifts)} pairs; shift that lines neighbours up: median {np.median(shifts):.2f} px, 90% {np.percentile(shifts, 90):.2f}, "
      f"worst {shifts.max():.2f}; correlation at that shift {np.median(best):.2f}, with no shift {np.median(zero):.2f}; "
      f"focal {scan.K[0, 0]:.0f} px, so 1 px is {np.degrees(1 / scan.K[0, 0]):.3f} degree")
