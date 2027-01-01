"""Fusion settings compared on saved depth maps.  usage: try_fuse.py CAMS CASE..."""
import sys

import fuse
from baseline import mesh_of
from common import Scan
from run import depth_maps
from score import row, score

for name in sys.argv[2:]:
    scan = Scan(name, sys.argv[1])
    depths, scores = depth_maps(scan, sys.argv[1])
    kept = fuse.confirm(scan, depths, scores)
    loose = [__import__("numpy").where(s > fuse.MIN_SCORE, d, float("nan")) for d, s in zip(depths, scores)]
    for label, d, kw in (("hull 6 mm, weight 0.15", kept, dict(reach=6.0, hull_weight=0.15)),
                         ("hull 6 mm, weight 0.3", kept, dict(reach=6.0, hull_weight=0.3)),
                         ("hull 6 mm, weight 0.5", kept, dict(reach=6.0, hull_weight=0.5))):
        verts, tris = mesh_of(fuse.solid(scan, d, **kw), scan.hull["axes"])
        print(f"| {name} | {label} | {row(score(scan.case, verts, tris))} |", flush=True)
