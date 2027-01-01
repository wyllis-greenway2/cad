"""What is lost when depth is measured in every second or third frame only (saved full depth maps, blanked).
usage: try_stride.py CASE CAMS"""
import sys

import numpy as np

import fuse
from baseline import mesh_of
from common import Scan
from run import depth_maps
from score import row, score

scan = Scan(sys.argv[1], sys.argv[2])
depths, scores = depth_maps(scan, sys.argv[2])
for stride in (1, 2, 3):
    d = [x if i % stride == 0 else np.full_like(x, np.nan) for i, x in enumerate(depths)]
    kept = fuse.confirm(scan, d, scores, k=8 * stride)
    verts, tris = mesh_of(fuse.solid(scan, kept), scan.hull["axes"])
    print(f"stride {stride} |", row(score(scan.case, verts, tris)), flush=True)
