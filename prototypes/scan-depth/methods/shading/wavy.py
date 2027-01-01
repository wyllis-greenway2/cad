"""An extra test shape for the slope reading: a block with SMOOTH bumps, 1.5 mm high, 16 mm apart, on its top and on
the face y = 118. Rendered with the bench's own renderer into this track's data folder (not into the bench's cases).

usage: SCAN_DEPTH_DATA=<DATA>/shading/extra python3 wavy.py [look] [capture]
The environment variable keeps the new case out of the bench's folder. Baseline hulls are made too.
"""
import sys

import numpy as np

import common as cm  # puts bench/ on the path
import baseline
import render
import shapes


def wavy_block(p):
    x, y, h = shapes.local(p)
    sx = np.sin(2 * np.pi * x / 16)
    top = 40 + 1.5 * sx * np.sin(2 * np.pi * y / 16)
    front = -30 - 1.5 * sx * np.sin(2 * np.pi * h / 16)
    return np.minimum.reduce([x + 40, 40 - x, 30 - y, y - front, h, top - h])


shapes.SHAPES["wavy_block"] = wavy_block

if __name__ == "__main__":
    look, capture = (sys.argv[1:] + ["plain", "clean"])[:2]
    out = render.make_case("wavy_block", look, capture)
    baseline.run(str(out))
