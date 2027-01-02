"""Sections through the page middle: truth, combo's start hull and combo's result.  usage: pictures.py OUT.png CASE...
Reads truth (for the picture only). The section is the plane y = 148 (x to the right, height up)."""
import sys

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
from scipy.ndimage import map_coordinates

import lib

names = sys.argv[2:]
xs, hs = np.arange(40, 170.5, 0.5), np.arange(-2, 100.5, 0.5)
X, H = np.meshgrid(xs, hs, indexing="ij")
P = np.stack([X, np.full(X.shape, 148.0), -H], -1).reshape(-1, 3)


def cut(field, ax):
    idx = [(P[:, k] - a[0]) / (a[1] - a[0]) for k, a in enumerate(ax)]
    return map_coordinates(np.float32(field), idx, order=1, cval=-9).reshape(X.shape)


fig, axs = plt.subplots(1, len(names), figsize=(3.6 * len(names), 3.2), dpi=80)
for a, name in zip(np.atleast_1d(axs), names):
    t = np.load(lib.ROOT / "cases" / name / "truth.npz")
    h = np.load(lib.WORLD / "cases" / name / "hull_noisy_strict.npz")
    r = np.load(lib.ROOT / "combo" / "results" / f"{name}.npz")
    a.contourf(X, H, cut(t["sdf"], (t["x"], t["y"], t["z"])), levels=[0, 1e9], colors=["#d9d9d9"])
    a.contour(X, H, cut(h["field"], (h["x"], h["y"], h["z"])), levels=[0], colors=["#1f77b4"], linewidths=1, linestyles="dashed")
    a.contour(X, H, cut(r["field"], (r["x"], r["y"], r["z"])), levels=[0], colors=["#d62728"], linewidths=1.2)
    a.set_title(name.replace("__", " "), fontsize=9)
    a.set_aspect("equal")
    a.set_xlim(50, 160), a.set_ylim(-2, 98)
    a.tick_params(labelsize=7)
fig.suptitle("grey: truth, dashed blue: start hull, red: combo", fontsize=9)
fig.tight_layout()
fig.savefig(sys.argv[1])
