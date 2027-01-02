"""DIAGNOSIS (reads truth): how right stereo's depths are by match size, score and local share of full-size matches.
usage: gate_stats.py CASE...   (depth maps of track cams' world "ref")"""
import sys
import cv2
import numpy as np
D = "/tmp/claude-0/s/895284824290/scratchpad/scan-depth-data"
for name in sys.argv[1:]:
    z = np.load(f"{D}/cams/worlds/ref/stereo/{name}/depth_noisy_p_m.npz")
    cams = np.load(f"{D}/cases/{name}/cams.npz")
    true = np.load(f"{D}/cases/{name}/depth_true.npz")["depth"]
    print(name)
    rows = []
    for i in range(0, 72, 4):
        d, s, size, lead, width = z["depth"][i], z["score"][i], z["extra"][i][2], z["extra"][i][0], z["extra"][i][1]
        t = cv2.undistort(np.nan_to_num(true[i], nan=0), cams["K"], cams["dist"]) if cams["dist"].any() else true[i]
        t = np.where(t > 0, t, np.nan)
        on = np.isfinite(t)
        full = ((size == 1) & (s > 0.7)).astype(np.float32)
        dens = cv2.blur(full, (21, 21)) / np.maximum(cv2.blur(on.astype(np.float32), (21, 21)), 1e-3)
        rows.append(np.c_[d[on], s[on], size[on], t[on], dens[on], lead[on], width[on]])
    r = np.concatenate(rows)
    err = np.abs(r[:, 0] - r[:, 3])
    good = err < 1.5
    print("  size score>  share  right(<1.5mm)  median err")
    for size in (1, 2, 4):
        for lo, hi in ((0.5, 0.7), (0.7, 0.85), (0.85, 2)):
            m = (r[:, 2] == size) & (r[:, 1] > lo) & (r[:, 1] <= hi)
            if m.sum():
                print(f"  {size}  {lo:.2f}  {m.mean():.3f}  {good[m].mean():.3f}  {np.median(err[m]):.2f}")
    have = np.isfinite(r[:, 0]) & (r[:, 1] > 0.5)
    print("  local share of full-size matches (21 px): bin, share of pixels, right among those with a depth")
    for lo, hi in ((0, 0.1), (0.1, 0.2), (0.2, 0.3), (0.3, 0.45), (0.45, 0.6), (0.6, 1.01)):
        m = (r[:, 4] >= lo) & (r[:, 4] < hi)
        print(f"  {lo:.2f}-{hi:.2f}  {m.mean():.3f}  has depth {have[m].mean():.3f}  right {good[m & have].mean() if (m & have).any() else 0:.3f}")
