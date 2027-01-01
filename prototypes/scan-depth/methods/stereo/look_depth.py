"""Picture of one view's depth map: frame, match score, kept depths' error against truth (measuring only).
usage: look_depth.py OUT.png CASE CAMS FRAME"""
import sys

import numpy as np

import fuse
from common import Scan, cv2
from run import depth_maps

out, name, cams, i = sys.argv[1], sys.argv[2], sys.argv[3], int(sys.argv[4])
scan = Scan(name, cams)
depths, scores = depth_maps(scan, cams)
kept = fuse.confirm(scan, depths, scores)
true = scan.case.depth[i]
ys, xs = np.nonzero(np.isfinite(true))
box = np.s_[ys.min() - 5:ys.max() + 5, xs.min() - 5:xs.max() + 5]
frame = cv2.undistort(scan.case.frame(i), scan.K, scan.case.dist)[box]
sc = cv2.applyColorMap((np.clip(scores[i][box], 0, 1) * 255).astype(np.uint8), cv2.COLORMAP_VIRIDIS)
err = np.clip(np.abs(kept[i] - true)[box] / 3, 0, 1)  # 3 mm = full red
e = cv2.applyColorMap((np.nan_to_num(err) * 255).astype(np.uint8), cv2.COLORMAP_JET)
e[~np.isfinite(kept[i][box])] = (60, 60, 60)  # grey: no depth kept
e[~np.isfinite(true[box])] = 0
cv2.imwrite(out, np.hstack([frame, sc, e]))
ok = np.isfinite(kept[i]) & np.isfinite(true)
print("kept", ok.sum() / np.isfinite(true).sum(), "median err", np.median(np.abs(kept[i] - true)[ok]))
