"""Extra captures of one shape with the lamp somewhere else, to test shadow carving with several lamp directions.

usage: SCAN_DEPTH_DATA=<DATA>/shading/extra python3 lamps.py SHAPE LOOK CAPTURE TURN_DEGREES...
Each capture is the bench's own render with the lamp turned round the upright axis by that many degrees; it lands in
<DATA>/shading/extra/cases/<shape>__<look>__<capture>__lampNNN with its outline baseline. The bench is not touched.
This stands for filming the object again after moving the lamp (or turning object and page under a fixed lamp).
"""
import shutil
import sys

import numpy as np

import common as cm  # puts bench/ on the path
import baseline
import render

if __name__ == "__main__":
    shape, look, capture = sys.argv[1:4]
    first = render.LIGHT.copy()
    for turn in map(float, sys.argv[4:]):
        a = np.radians(turn)
        render.LIGHT = np.array([[np.cos(a), -np.sin(a), 0], [np.sin(a), np.cos(a), 0], [0, 0, 1]]) @ first
        out = render.make_case(shape, look, capture, model=render.Model(shape))
        to = out.with_name(f"{out.name}__lamp{int(turn):03d}")
        if to.exists():
            shutil.rmtree(to)
        out.rename(to)
        baseline.run(str(to))
