"""How the found cameras' error is laid out: per ring, and whether neighbours share it.  usage: camshape.py CASE...

After the one rigid move of the scene (measure.placement), per frame the mean shift of truth corners in px (found
camera and lens against true). Prints per ring the median size of that shift and its mean, and the correlation
of the shift between one kept frame and the next (15 degrees on). The bench's imitation beside it.
"""
import sys
from pathlib import Path

import cv2
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "bench"))
from case import load_case  # noqa: E402
from measure import placement, px  # noqa: E402


def shifts(c, K, dist, R, t, ok):
    p = placement(c, K, dist, R, t, ok)
    Rw, tw = np.float64(p["R"]), np.float64(p["t"])
    v = np.float64(c.truth["verts"])[::200]
    back = (v - tw) @ Rw
    low = v[:, 2] > -10  # corners near the page, and those high up
    out = []
    for i in range(c.n):
        d = px(back, K, dist, R[i], t[i]) - px(v, c.K, c.dist, c.R[i], c.t[i])
        out.append(np.r_[d.mean(0), d[low].mean(0), d[~low].mean(0)])
    out = np.array(out)
    out[~ok] = np.nan
    return out


for name in sys.argv[1:]:
    c = load_case(name)
    cr = np.load(c.dir / "cams_real.npz")
    for label, s in (("found", shifts(c, cr["K"], cr["dist"], cr["R"], cr["t"], cr["ok"])),
                     ("imitation", shifts(c, c.K, c.dist, c.R_noisy, c.t_noisy, cr["ok"]))):
        n = c.n // 3
        print(name, label)
        for k, ring in enumerate(("low", "middle", "high")):
            r = s[k * n:(k + 1) * n]
            both = np.isfinite(r[:, 0]) & np.isfinite(np.roll(r[:, 0], 1))
            lag = np.mean([np.corrcoef(r[both, a], np.roll(r[:, a], 1)[both])[0, 1] for a in (0, 1)])
            r = r[np.isfinite(r[:, 0])]
            print(f"  ring {ring}: shift size median {np.median(np.linalg.norm(r[:, :2], axis=1)):.2f} px, mean shift ({r[:, 0].mean():+.2f}, {r[:, 1].mean():+.2f}), "
                  f"next-frame correlation {lag:+.2f}, near the page {np.median(np.linalg.norm(r[:, 2:4], axis=1)):.2f} px, "
                  f"high up {np.median(np.linalg.norm(r[:, 4:6], axis=1)):.2f} px")
