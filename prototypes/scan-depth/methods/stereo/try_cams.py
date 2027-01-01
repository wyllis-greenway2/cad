"""Outline camera correction on noisy cameras: error before and after (against truth, measuring only), and the
hull's score before and after.  usage: try_cams.py CASE [rounds] [quantile]"""
import sys
import time

import numpy as np

import cams
from common import WORK, Scan
from score import row, score

name = sys.argv[1]
rounds = int(sys.argv[2]) if len(sys.argv) > 2 else 3
quantile = float(sys.argv[3]) if len(sys.argv) > 3 else 0.02
scan = Scan(name, "noisy")
print("camera error px (median, 95%%) at the start: %.2f %.2f" % cams.camera_error(scan), flush=True)
t0 = time.time()
for r in range(rounds):
    s = cams.outline_shifts(scan)
    scan.R, scan.t = cams.turned(scan, s)
    print(f"round {r}: mean step {np.abs(s).mean():.2f} px; camera error now %.2f %.2f; {time.time() - t0:.0f} s"
          % cams.camera_error(scan), flush=True)
    scan.hull = cams.carve_hull(scan, 0.08 if r < rounds - 1 else quantile, step=2 if r < rounds - 1 else 1)
print(f"hull with corrected cameras, quantile {quantile} |", row(score(scan.case, scan.hull["verts"], scan.hull["tris"])))
(WORK / name).mkdir(parents=True, exist_ok=True)
np.savez_compressed(WORK / name / "cams_outline.npz", R=scan.R, t=scan.t, **{k: v for k, v in scan.hull.items() if k != "axes"},
                    x=scan.hull["axes"][0], y=scan.hull["axes"][1], z=scan.hull["axes"][2])
