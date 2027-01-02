"""DIAGNOSIS (reads truth): among the depths the pixel gate keeps, how right they are by "two-way texture"
(smaller eigenvalue of the grey slopes' matrix in the match window: a lone edge scores low, speckle high).
usage: corner_stats.py CASE...   (combo's world)"""
import os
import sys
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import numpy as np
import lib
from lib import cv2
scom = lib.track("stereo", "common")
for name in sys.argv[1:]:
    z = np.load(lib.WORLD / "stereo" / name / "depth_noisy_p_m.npz")
    scan = scom.Scan(name, "noisy")
    c = scan.case
    true = np.load(c.dir / "depth_true.npz")["depth"]
    rows, all_on = [], []
    for i in range(0, c.n, 4):
        d, s, size = z["depth"][i], z["score"][i], z["extra"][i][2]
        t = cv2.undistort(np.nan_to_num(true[i], nan=0), c.K, c.dist) if c.dist.any() else true[i]
        on = np.isfinite(scan.hull_range(i)[0])
        full = ((size == 1) & (s > 0.7)).astype(np.float32)
        local = cv2.blur(full, (21, 21)) / np.maximum(cv2.blur(on.astype(np.float32), (21, 21)), 1e-3)
        corner = np.log10(cv2.cornerMinEigenVal(scan.gray[i], 7, ksize=3) + 1e-12)
        keep = (full > 0) & (local >= 0.6) & (t > 0)
        rows.append(np.c_[d[keep], t[keep], corner[keep]])
        all_on.append(corner[on & (t > 0)])
    r, a = np.concatenate(rows), np.concatenate(all_on)
    good = np.abs(r[:, 0] - r[:, 1]) < 1.5
    print(f"{name}: all object pixels, log10 two-way texture at 10/50/90%: {np.round(np.percentile(a, [10, 50, 90]), 2)}; gated: {np.round(np.percentile(r[:, 2], [10, 50, 90]), 2)}")
    for lo, hi in ((-20, -1), (-1, -0.5), (-0.5, 0), (0, 0.5), (0.5, 1), (1, 1.5), (1.5, 2), (2, 9)):
        m = (r[:, 2] >= lo) & (r[:, 2] < hi)
        if m.sum() > 50:
            print(f"   {lo:5.1f} to {hi:4.1f}: share of gated {m.mean():.3f}, right {good[m].mean():.3f}")
