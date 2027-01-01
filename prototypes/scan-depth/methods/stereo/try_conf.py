"""Which depths can be trusted? Saved depth maps against the true depth (measuring only), split by the size the
match came from, the width of its peak and its score.  usage: DEPTH_TAG=_m try_conf.py CASE CAMS
"Too deep" (over 2 mm behind the true surface) is the harmful kind: it carves true material away."""
import sys

import numpy as np

from common import Scan, cv2
from run import depth_maps

scan = Scan(sys.argv[1], sys.argv[2])
depths, scores = depth_maps(scan, sys.argv[2])
extra = depth_maps.extra
c = scan.case
mx, my = cv2.initUndistortRectifyMap(c.K, c.dist, None, c.K, (c.width, c.height), cv2.CV_32FC1)
err, size, width, lead, score = [], [], [], [], []
for i in range(0, scan.n, 3):
    true = cv2.remap(c.depth[i], mx, my, cv2.INTER_NEAREST, borderValue=np.nan)
    ok = np.isfinite(true) & np.isfinite(depths[i]) & (scores[i] > 0.5)
    err.append((depths[i] - true)[ok]), score.append(scores[i][ok])
    lead.append(extra[i][0][ok]), width.append(extra[i][1][ok]), size.append(extra[i][2][ok])
err, size, width, lead, score = (np.concatenate(a).astype(np.float32) for a in (err, size, width, lead, score))
print(f"{scan.name} {sys.argv[2]}: {len(err)} depths with score over 0.5")


def line(label, m):
    if m.sum() > 200:
        e = err[m]
        print(f"  {label:34s} {m.sum():7d}  within 1.5 mm {np.mean(np.abs(e) < 1.5):.2f}  too deep {np.mean(e > 2):.2f}"
              f"  too near {np.mean(e < -2):.2f}")


for f in (1, 2, 4):
    line(f"size 1/{f}", size == f)
    for lo, hi in ((0, 0.5), (0.5, 1), (1, 2), (2, 4), (4, 100)):
        line(f"size 1/{f}, width {lo}..{hi} mm", (size == f) & (width >= lo) & (width < hi))
    for lo, hi in ((0.5, 0.7), (0.7, 0.85), (0.85, 1.01)):
        line(f"size 1/{f}, score {lo}..{hi}", (size == f) & (score >= lo) & (score < hi))
    for lo, hi in ((-1, 0.05), (0.05, 0.15), (0.15, 0.3), (0.3, 3)):
        line(f"size 1/{f}, lead {lo}..{hi}", (size == f) & (lead >= lo) & (lead < hi))
