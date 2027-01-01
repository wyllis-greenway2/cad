"""Cross-sections: truth (grey), outline hull (red line), stereo result (green line).
usage: pictures.py OUT.png RESULT_LABEL CASE...     (RESULT_LABEL as in result_stereo_<label>.npz)
Three cuts per case: through the middle along x, along y, and level with the page at half height.
"""
import sys

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
from scipy.interpolate import RegularGridInterpolator

from common import load_case


def cut(field, axes, a, b, fixed, value):
    """field on the plane where axis `fixed` = value, sampled on axes a x b."""
    f = RegularGridInterpolator(axes, field, bounds_error=False, fill_value=-5)
    grid = np.zeros((len(a), len(b), 3))
    free = [k for k in range(3) if k != fixed]
    grid[..., free[0]], grid[..., free[1]] = np.meshgrid(a, b, indexing="ij")
    grid[..., fixed] = value
    return f(grid)


def draw(out, label, names):
    fig, ax = plt.subplots(len(names), 3, figsize=(10, 3.2 * len(names)), squeeze=False)
    for r, name in enumerate(names):
        c = load_case(name)
        t = c.truth
        hull = np.load(c.dir / ("hull_noisy.npz" if "noisy" in label else "hull.npz"))
        mine = np.load(c.dir / f"result_stereo_{label}.npz")
        mid = [105.0, 148.0, -c.meta["size_mm"][2] / 2]
        x, y, z = (np.arange(a[0], a[-1], 0.5) for a in (hull["x"], hull["y"], hull["z"]))
        for k, (fixed, a, b, title) in enumerate(((1, x, z, "side, y = 148"), (0, y, z, "side, x = 105"),
                                                  (2, x, y, "level, half height"))):
            p = ax[r, k]
            tr = cut(t["sdf"], (t["x"], t["y"], t["z"]), a, b, fixed, mid[fixed])
            p.contourf(a, b, tr.T, levels=[0, 1e9], colors=["#bbbbbb"])
            for f, colour in ((hull, "red"), (mine, "green")):
                p.contour(a, b, cut(f["field"], (f["x"], f["y"], f["z"]), a, b, fixed, mid[fixed]).T, levels=[0],
                          colors=[colour], linewidths=1)
            p.set_aspect("equal"), p.invert_yaxis(), p.set_title(f"{name}: {title}", fontsize=7)
            p.tick_params(labelsize=6)
    fig.suptitle(f"grey truth, red outline hull, green stereo ({label})", fontsize=8)
    fig.tight_layout()
    fig.savefig(out, dpi=70)


if __name__ == "__main__":
    draw(sys.argv[1], sys.argv[2], sys.argv[3:])
