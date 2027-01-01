"""Cup, true cameras: first model, then one and two refine passes, each scored.  usage: try_refine.py CASE [cams]"""
import sys

import numpy as np

import fuse
from baseline import mesh_of
from common import Scan
from refine import refine
from run import depth_maps
from score import row, score

name, cams = sys.argv[1], (sys.argv[2] if len(sys.argv) > 2 else "true")
scan = Scan(name, cams)
depths, scores = depth_maps(scan, cams)
kept = fuse.confirm(scan, depths, scores)
field = fuse.solid(scan, kept)
verts, tris = mesh_of(field, scan.hull["axes"])
print("first  |", row(score(scan.case, verts, tris)), flush=True)
for n in (1, 2):
    d2, s2 = refine(scan, verts, tris)
    merged = [np.where(s > fuse.MIN_SCORE, d, k) for d, s, k in zip(d2, s2, kept)]
    kept = fuse.confirm(scan, merged, [np.where(np.isfinite(m), 1, -1) for m in merged])
    field = fuse.solid(scan, kept)
    verts, tris = mesh_of(field, scan.hull["axes"])
    print(f"pass {n} |", row(score(scan.case, verts, tris)), flush=True)
np.savez_compressed(scan.case.dir / f"result_stereo_{cams}_refined.npz", verts=verts, tris=tris, field=field,
                    x=scan.hull["axes"][0], y=scan.hull["axes"][1], z=scan.hull["axes"][2])
