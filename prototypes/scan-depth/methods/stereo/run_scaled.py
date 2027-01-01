"""How much camera error can stereo take?  usage: run_scaled.py FACTOR CASE...

Makes cameras whose error is FACTOR times the bench's noisy ones (turn and position error both scaled; this reads
the true cameras, to build the test input only), carves the outline hull for them as the bench does for hull_noisy
(TRUE outlines, 8% of views may disagree), then runs stereo as usual. Writes result_stereo_noisy_x<FACTOR>.json.
"""
import json
import sys

import numpy as np

import cams
import fuse
from common import Scan, cv2
from run import depth_maps, mesh_of, row, score

factor = float(sys.argv[1])
for name in sys.argv[2:]:
    scan = Scan(name, "noisy")
    c = scan.case
    for i in range(scan.n):
        turn = cv2.Rodrigues(cv2.Rodrigues(c.R_noisy[i] @ c.R[i].T)[0] * factor)[0]
        centre = c.centre(i) + factor * (c.centre(i, noisy=True) - c.centre(i))
        scan.R[i] = turn @ c.R[i]
        scan.t[i] = -scan.R[i] @ centre
    print(f"{name} x{factor:g}: camera error px (median, 95%%) %.2f %.2f" % cams.camera_error(scan), flush=True)
    scan.hull = cams.carve_hull(scan, 0.08)
    hs = score(c, scan.hull["verts"], scan.hull["tris"])
    print(f"| {name} | outline hull, error x{factor:g} | {row(hs)} |", flush=True)
    depths, scores = depth_maps(scan, f"noisy_x{factor:g}")
    field = fuse.solid(scan, fuse.confirm(scan, depths, scores))
    verts, tris = mesh_of(field, scan.hull["axes"])
    s = score(c, verts, tris)
    (c.dir / f"result_stereo_noisy_x{factor:g}.json").write_text(json.dumps(dict(s, hull=hs), indent=1))
    print(f"| {name} | stereo, error x{factor:g} | {row(s)} |", flush=True)
