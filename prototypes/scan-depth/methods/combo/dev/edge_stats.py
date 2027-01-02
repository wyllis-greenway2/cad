"""DIAGNOSIS: where the depths the pixel gate keeps sit: how far from the hull's outline in the picture, and how
much of the 21 px window round them is on the object.  usage: edge_stats.py CASE...   (combo's world)"""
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
    dist, part, total, n_on = [], [], 0, 0
    for i in range(0, scan.n, 4):
        s, size = z["score"][i], z["extra"][i][2]
        on = np.isfinite(scan.hull_range(i)[0])
        full = ((size == 1) & (s > 0.7)).astype(np.float32)
        frac = cv2.blur(on.astype(np.float32), (21, 21))
        local = cv2.blur(full, (21, 21)) / np.maximum(frac, 1e-3)
        keep = (full > 0) & (local >= 0.6) & on
        d = cv2.distanceTransform(on.astype(np.uint8), cv2.DIST_L2, 3)
        dist.append(d[keep]), part.append(frac[keep])
        total += keep.sum()
        n_on += on.sum()
    dist, part = np.concatenate(dist), np.concatenate(part)
    print(f"{name}: gated {total / n_on:.3f} of object pixels; of them within 4 px of the outline {np.mean(dist <= 4):.3f}, "
          f"within 8 px {np.mean(dist <= 8):.3f}; window less than 75% on the object {np.mean(part < 0.75):.3f}")
