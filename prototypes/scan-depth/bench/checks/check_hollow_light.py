"""How dark are the hollows in the frames?  usage: check_hollow_light.py CASE...

A surface pixel counts as "hollow" when its ray runs more than 8 mm through the ideal outline hull before it meets
the true surface (air that no outline can remove lies in front of it), as "open" when it runs less than 1 mm.
8 mm because the cap outlines leave over a flat top is up to 6 mm thick; rays that graze a flat top still pass, so
on flat-topped shapes some of the top counts as hollow. Printed per case: the share of object pixels that are
hollow, the median grey of hollow and of open pixels, their ratio, and the share of hollow pixels darker than the
5% darkest open pixel (how far a plain brightness threshold would get).
Every 6th frame. Reads truth: a measurement of the renders, not a method.
"""
import json
import sys

import cv2
import numpy as np
from scipy import ndimage

from common import load_case, pixel_rays

for name in sys.argv[1:]:
    c = load_case(name)
    g = np.load(c.dir / "scoregrid.npz")
    hull = g["hull"].astype(np.float32)
    lo = np.float32([g["x"][0], g["y"][0], g["z"][0]])
    hollow, open_ = [], []
    for i in range(0, c.n, 6):
        grey = cv2.cvtColor(c.frame(i), cv2.COLOR_BGR2GRAY)
        centre, d = pixel_rays(c.R[i], c.t[i], c.K, c.dist, c.width, c.height)
        m = cv2.erode(c.masks[i].astype(np.uint8), np.ones((3, 3), np.uint8)).ravel() > 0
        p = centre + c.depth[i].ravel()[m, None] * d[m]
        unit = d[m] / np.linalg.norm(d[m], axis=1, keepdims=True)
        inside, going = np.zeros(len(p), np.float32), np.ones(len(p), bool)
        for step in np.arange(1.0, 40.0):  # walk back towards the camera, 1 mm at a time, while still in the hull
            going &= ndimage.map_coordinates(hull, (p - step * unit - lo).T, order=1, mode="constant") > 0.5
            inside += going
        hollow.append(grey.ravel()[m][inside > 8])
        open_.append(grey.ravel()[m][inside < 1])
    hollow, open_ = np.concatenate(hollow).astype(float), np.concatenate(open_).astype(float)
    out = dict(case=name, hollow_share=round(len(hollow) / (len(hollow) + len(open_) + 1e-9), 3))
    if len(hollow) > 200:
        out.update(hollow_grey=float(np.median(hollow)), open_grey=float(np.median(open_)),
                   ratio=round(float(np.median(hollow) / np.median(open_)), 2),
                   hollow_darker_than_open_5pct=round(float((hollow < np.percentile(open_, 5)).mean()), 2))
    print(json.dumps(out), flush=True)
