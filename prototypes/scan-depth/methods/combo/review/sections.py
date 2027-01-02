"""Sections against truth: outline carve (8%, page cameras), combo's start hull, combo.  usage: sections.py OUT.png TAG CASE...
Two cuts per case through the page middle: y = 148 (top row) and x = 105 (bottom row). Truth is read for the picture only."""
import sys
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
from scipy.ndimage import map_coordinates

DATA = Path("/tmp/claude-0/s/895284824290/scratchpad/scan-depth-data")
out, tag, names = sys.argv[1], sys.argv[2], sys.argv[3:]
s, hs = np.arange(-70, 70.5, 0.5), np.arange(-2, 105.5, 0.5)
S, H = np.meshgrid(s, hs, indexing="ij")
planes = [np.stack([105 + S, np.full(S.shape, 148.0), -H], -1), np.stack([np.full(S.shape, 105.0), 148 + S, -H], -1)]


def cut(field, ax, P):
    idx = [(P[..., k].ravel() - a[0]) / (a[1] - a[0]) for k, a in enumerate(ax)]
    return map_coordinates(np.float32(field), idx, order=1, cval=-9).reshape(S.shape)


fig, axs = plt.subplots(2, len(names), figsize=(2.6 * len(names), 4.6), dpi=90, squeeze=False)
for col, name in enumerate(names):
    t = np.load(DATA / "cases" / name / "truth.npz")
    h = np.load(DATA / "cases" / name / "hull_noisy.npz")
    r = np.load(DATA / "combo" / "results" / f"{name}_{tag}.npz")
    top = float(-t["z"][np.nonzero((t["sdf"] > 0).any((0, 1)))[0].min()])
    for row, P in enumerate(planes):
        a = axs[row, col]
        a.contourf(S, H, cut(t["sdf"], (t["x"], t["y"], t["z"]), P), levels=[0, 1e9], colors=["#d0d0d0"])
        a.contour(S, H, cut(h["field"], (h["x"], h["y"], h["z"]), P), levels=[0], colors=["#1f77b4"], linewidths=0.9, linestyles="dashed")
        a.contour(S, H, cut(r["field"], (r["x"], r["y"], r["z"]), P), levels=[0], colors=["#d62728"], linewidths=1.1)
        a.set_aspect("equal"), a.set_xlim(-62, 62), a.set_ylim(-2, top + 12), a.tick_params(labelsize=6)
        if row == 0:
            a.set_title(name.replace("__phone__v144__RRR", " FOUND").replace("__", " "), fontsize=7)
fig.suptitle("grey: truth. dashed blue: outline carve (8%). red: combo. top: cut along x, bottom: cut along y. mm", fontsize=8)
fig.tight_layout()
fig.savefig(out)
