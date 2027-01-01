"""Reviewer's test: does stereo still work when the outline hull comes from sloppy cutouts, not the true outlines?

usage: review_masks.py GROW CASE...
GROW pixels: every true outline is grown (GROW > 0) or shrunk (GROW < 0) by that many pixels, and its edge is made
ragged (each frame gets its own smooth wobble of about +-1.5 px). The hull is carved from those masks with the noisy
cameras, as the bench carves hull_noisy (8% of views may disagree). Stereo then runs as usual on that hull.
The true masks are read only to make the bad ones. Writes DATA/stereo_review/<case>/masks_<GROW>.json.
"""
import json
import sys

import numpy as np

import cams
import fuse
import run
from common import DATA, Scan, cv2
from run import depth_maps, mesh_of, row, score

sys.path.insert(0, str(__import__("common").HERE.parents[1] / "bench"))
import baseline  # noqa: E402

run.WORK = DATA / "stereo_review"


def sloppy(mask, grow, rng):
    m = mask.astype(np.uint8)
    sd = cv2.distanceTransform(m, cv2.DIST_L2, 5) - cv2.distanceTransform(1 - m, cv2.DIST_L2, 5)  # + inside
    wobble = cv2.GaussianBlur(rng.normal(size=mask.shape).astype(np.float32), (0, 0), 6)
    wobble *= 1.5 / wobble.std()
    return sd + grow + wobble > 0


grow = float(sys.argv[1])
for name in sys.argv[2:]:
    scan = Scan(name, "noisy")
    c = scan.case
    rng = np.random.default_rng(5)
    proxy = cams._Proxy(scan)
    proxy.masks = np.stack([sloppy(m, grow, rng) for m in c.masks])
    axes = scan.hull0["axes"]
    field = baseline.outline_field(proxy, axes, False, 0.08)
    verts, tris = baseline.mesh_of(field, axes)
    scan.hull = dict(verts=verts, tris=tris, field=field, axes=axes)
    hs = score(c, verts, tris)
    print(f"| {name} | outline hull, cutouts {grow:+g} px ragged | {row(hs)} |", flush=True)
    depths, scores = depth_maps(scan, f"noisy_masks{grow:+g}", redo=True)
    f2 = fuse.solid(scan, fuse.confirm(scan, depths, scores))
    v2, t2 = mesh_of(f2, axes)
    s = score(c, v2, t2)
    out = run.WORK / name / f"masks_{grow:+g}.json"
    out.write_text(json.dumps(dict(s, hull=hs), indent=1))
    print(f"| {name} | stereo on that hull | {row(s)} |", flush=True)
