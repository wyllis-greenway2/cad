"""DIAGNOSIS (reads truth): among the depths the pixel gate keeps, how right they are by "lead" (how far the best
plane's score stands above planes more than 3 away) and how many sit on the hull's own surface.
usage: lead_stats.py CASE...   (combo's world)"""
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
    rows = []
    for i in range(0, c.n, 4):
        d, s, size, lead = z["depth"][i], z["score"][i], z["extra"][i][2], z["extra"][i][0].astype(np.float32)
        t = cv2.undistort(np.nan_to_num(true[i], nan=0), c.K, c.dist) if c.dist.any() else true[i]
        near = scan.hull_range(i)[0]
        on = np.isfinite(near).astype(np.float32)
        full = ((size == 1) & (s > 0.7)).astype(np.float32)
        local = cv2.blur(full, (21, 21)) / np.maximum(cv2.blur(on, (21, 21)), 1e-3)
        keep = (full > 0) & (local >= 0.6) & (t > 0)
        rows.append(np.c_[d[keep], t[keep], lead[keep], near[keep]])
    r = np.concatenate(rows)
    good, on_hull = np.abs(r[:, 0] - r[:, 1]) < 1.5, np.abs(r[:, 0] - r[:, 3]) < 1.0
    print(f"{name}: {len(r)} gated depths, right {good.mean():.3f}, on the hull's surface {on_hull.mean():.3f}, right among those {good[on_hull].mean():.3f}, right among the rest {good[~on_hull].mean():.3f}")
    for lo, hi in ((-9, 0.02), (0.02, 0.05), (0.05, 0.1), (0.1, 0.2), (0.2, 0.4), (0.4, 9)):
        m = (r[:, 2] >= lo) & (r[:, 2] < hi)
        if m.sum():
            print(f"   lead {lo:5.2f} to {hi:4.2f}: share {m.mean():.3f}, right {good[m].mean():.3f}, on hull {on_hull[m].mean():.3f}")
