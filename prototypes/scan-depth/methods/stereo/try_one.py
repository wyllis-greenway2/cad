"""First look: depth maps of a few frames against the true depth.  usage: try_one.py CASE [true|noisy] [frames]"""
import sys
import time

import numpy as np

from common import Scan
from sweep import depth_map

name, cams = sys.argv[1], (sys.argv[2] if len(sys.argv) > 2 else "true")
frames = [int(a) for a in sys.argv[3].split(",")] if len(sys.argv) > 3 else [0, 30, 60]
s = Scan(name, cams)
s.gray
for i in frames:
    t0 = time.time()
    d, sc, near, far = depth_map(s, i)
    true = s.case.depth[i]  # truth, for measuring only (clean cases have no lens bend, so pixels line up)
    for thr in (0.3, 0.5, 0.7, 0.85):
        ok = (sc > thr) & np.isfinite(true)
        e = np.abs(d - true)[ok]
        print(f"frame {i} score>{thr}: {ok.sum() / np.isfinite(true).sum():.2f} of object, err median {np.median(e):.2f}"
              f" p90 {np.percentile(e, 90):.2f} mm, over 2 mm {np.mean(e > 2):.3f}", flush=True)
    e0 = np.abs(near - true)[np.isfinite(true) & np.isfinite(near)]
    print(f"   hull front: err median {np.median(e0):.2f} p90 {np.percentile(e0, 90):.2f}; {time.time() - t0:.1f} s")
