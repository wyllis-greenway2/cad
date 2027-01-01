"""Does the lead of the best plane over far planes tell good depths from bad?  usage: try_lead.py CASE CAMS FRAME
Full size only. Prints, per band of lead, how many pixels and their depth error against truth (measuring only)."""
import sys

import numpy as np

from common import Scan, cv2
from sweep import depth_map

scan = Scan(sys.argv[1], sys.argv[2])
i = int(sys.argv[3])
d, s, near, far = depth_map(scan, i)
ys, xs = np.nonzero(np.isfinite(near))
lead = np.full(d.shape, np.nan, np.float32)
box = np.s_[max(ys.min() - 6, 0):ys.max() + 7, max(xs.min() - 6, 0):xs.max() + 7]
lead[box] = depth_map.lead
c = scan.case
mx, my = cv2.initUndistortRectifyMap(c.K, c.dist, None, c.K, (c.width, c.height), cv2.CV_32FC1)
true = cv2.remap(c.depth[i], mx, my, cv2.INTER_NEAREST, borderValue=np.nan)  # truth in the frame without lens bend
ok = (s > 0.5) & np.isfinite(true)
print(f"{sys.argv[1]} frame {i}: score over 0.5 on {ok.sum() / np.isfinite(true).sum():.2f} of the object")
for lo, hi in ((-1, 0.02), (0.02, 0.05), (0.05, 0.1), (0.1, 0.2), (0.2, 0.4), (0.4, 3)):
    m = ok & (lead >= lo) & (lead < hi)
    if m.sum():
        e = np.abs(d - true)[m]
        print(f"  lead {lo:5.2f}..{hi:4.2f}: {m.sum():6d} px, err median {np.median(e):5.2f} mm, over 2 mm {np.mean(e > 2):.2f}")
