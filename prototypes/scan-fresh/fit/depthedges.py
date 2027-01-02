"""The scan's step after the colour outlines: each view's outline again from where the depth model's depth falls off,
keeping the colour outline for the bottom of the part, where depth shows no edge (crosscheck.py, EDGES=depth).

usage: depthedges.py DEPTH_MODEL.onnx WORKDIR      writes WORKDIR/closer/masks.npz; edges/masks.npz is left as it is
"""
import os
import sys

import numpy as np

import crosscheck

work = sys.argv[2]
masks, index, _, changed, _ = crosscheck.outlines(work, crosscheck.engine(sys.argv[1]), alone=True)
os.makedirs(os.path.join(work, "closer"), exist_ok=True)
np.savez_compressed(os.path.join(work, "closer", "masks.npz"), masks=masks, index=index)
print(f"outlines from depth in {changed} of {len(index)} views", flush=True)
