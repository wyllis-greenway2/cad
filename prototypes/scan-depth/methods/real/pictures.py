"""Upright cut through the middle of the object (the plane y = 148): truth green, outline hull blue, result red.

usage: pictures.py OUT.png VARIANT_FOLDER_NAME:RESULT.npz ...     e.g. cup__textured__phone__v144__RRR:result_stereo_noisy.npz
Fields are drawn as found (not placed), 6 px a mm.
"""
import sys
from pathlib import Path

import cv2
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "bench"))
from case import CASES  # noqa: E402

S = 6
tiles = []
for arg in sys.argv[2:]:
    name, file = arg.split(":")
    d = CASES / name
    t = np.load(d / "truth.npz")
    x0, x1, z0 = t["x"][0] - 8, t["x"][-1] + 8, t["z"][0] - 8
    w, h = int((x1 - x0) * S), int((2 - z0) * S)
    im = np.full((h, w, 3), 255, np.uint8)

    def draw(field, x, y, z, colour, thick):
        j = int(np.argmin(np.abs(y - 148)))
        sl = (field[:, j, :] > 0).astype(np.uint8).T  # rows z, columns x
        step = x[1] - x[0]
        big = cv2.resize(sl, None, fx=S * step, fy=S * step, interpolation=cv2.INTER_NEAREST)
        cs = cv2.findContours(big, cv2.RETR_LIST, cv2.CHAIN_APPROX_NONE)[0]
        off = np.int32([(x[0] - step / 2 - x0) * S, (z[0] - step / 2 - z0) * S])
        cv2.drawContours(im, [c + off for c in cs], -1, colour, thick)

    hull = np.load(d / "hull_noisy.npz")
    res = np.load(d / file)
    draw(hull["field"], hull["x"], hull["y"], hull["z"], (255, 160, 60), 1)
    draw(t["sdf"], t["x"], t["y"], t["z"], (0, 170, 0), 2)
    draw(res["field"], res["x"], res["y"], res["z"], (0, 0, 255), 1)
    cv2.putText(im, f"{name.split('__phone')[0]} {name[-3:]} {file[7:-4]}", (4, 14), 0, 0.4, (0, 0, 0), 1)
    tiles.append(im)
hh = max(t.shape[0] for t in tiles)
tiles = [cv2.copyMakeBorder(t, 0, hh - t.shape[0], 0, 6, cv2.BORDER_CONSTANT, value=(255, 255, 255)) for t in tiles]
cv2.imwrite(sys.argv[1], np.hstack(tiles))
