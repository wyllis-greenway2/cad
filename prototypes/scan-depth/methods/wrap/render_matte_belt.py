"""Render the bench's "ceramic" look WITHOUT its glaze, into our own data folder: one pale colour, the embossed
belt's shading (bench/render.py band(): at most 0.2 mm, not in the truth mesh), no highlight and no mirror picture.
usage: render_matte_belt.py SHAPE CAPTURE      (SCAN_DEPTH_DATA must point at a folder of our own)
The bench's code is not edited: two of its values are replaced in this process only. The case keeps the name
<shape>__ceramic__<capture>, so it must never be written into the bench's own data folder."""
import os
import sys

assert "wrap" in os.environ.get("SCAN_DEPTH_DATA", ""), "set SCAN_DEPTH_DATA to a folder under the wrap work folder"
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "bench"))
import numpy as np
import baseline
import render

colour, textured, _ = render.LOOKS["ceramic"]
render.LOOKS["ceramic"] = (colour, textured, (0.0, 150))
render.glaze = lambda p, ray, n, angle: np.zeros(len(p), np.float32)
shape, capture = sys.argv[1], sys.argv[2]
render.make_case(shape, "ceramic", capture, 24, render.Model(shape))
baseline.run(f"{shape}__ceramic__{capture}")
