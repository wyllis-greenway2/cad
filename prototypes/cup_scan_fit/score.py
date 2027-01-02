"""Scanned size against the dataset's true box.  usage: score.py DIR...  (needs truth.npz and mesh_world.npz)"""
import sys

import numpy as np

for d in sys.argv[1:]:
    truth, mesh = np.load(d + "/truth.npz"), np.load(d + "/mesh_world.npz")
    local = (mesh["verts"] - truth["centre"]) @ truth["rotation"]  # into the box's own axes
    got, true = np.ptp(local, axis=0), truth["size"]
    ratio = got / true
    # Only proportions matter to us, so also judge with the best single scale factor taken out.
    shape = ratio / np.exp(np.log(ratio).mean())
    print(f"{d.rsplit('/', 1)[-1]:22} true {true.round()} got {got.round()}  size error {np.abs(ratio - 1).max():.0%}"
          f"  proportion error {np.abs(shape - 1).max():.0%}")
