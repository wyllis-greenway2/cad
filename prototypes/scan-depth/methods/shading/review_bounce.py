"""The reviewer's test of light bounced inside a hollow.  usage: SCAN_DEPTH_DATA=<DATA>/shading/review/extra python3 review_bounce.py SHAPE LOOK CAPTURE INSIDE...

The bench's render gives a point 0.12 of the all-round light from directions the object itself blocks
(render.INSIDE). A pale object lights its own inside much more. Each capture here is the bench's own render with
that number changed; it lands in <DATA>/shading/review/extra/cases/<case>__insideNNN with its outline baseline.
Above 1 the blocked directions give more light than open sky: a crude stand-in for a lit wall facing a shaded one.
"""
import shutil
import sys

import common as cm  # puts bench/ on the path
import baseline
import render

if __name__ == "__main__":
    shape, look, capture = sys.argv[1:4]
    for inside in map(float, sys.argv[4:]):
        render.INSIDE = inside
        out = render.make_case(shape, look, capture, model=render.Model(shape), log=lambda *a, **k: None)
        to = out.with_name(f"{out.name}__inside{int(100 * inside):03d}")
        if to.exists():
            shutil.rmtree(to)
        out.rename(to)
        baseline.run(str(to))
