"""Pictures of what relief.py sees on relief_block's two relief faces.  usage: peek.py CASE COARSE true|noisy OUT.png [key=value]

Rows: top face, side face (y = 118). Columns: brightness, leftover after the fit, height found, true height.
"""
import sys

import cv2
import numpy as np

import common as cm
import relief


def flat(pts, vals, u, v, lo, hi, step=0.25):
    """Values scattered into a picture over (u, v) of the points, mean per cell, holes filled from neighbours."""
    w, h = int((hi[0] - lo[0]) / step), int((hi[1] - lo[1]) / step)
    i = ((pts[:, u] - lo[0]) / step).astype(int)
    j = ((pts[:, v] - lo[1]) / step).astype(int)
    ok = (i >= 0) & (i < w) & (j >= 0) & (j < h) & np.isfinite(vals)
    total, count = np.zeros((h, w)), np.zeros((h, w))
    np.add.at(total, (j[ok], i[ok]), vals[ok])
    np.add.at(count, (j[ok], i[ok]), 1)
    total, count = cv2.GaussianBlur(total, (0, 0), 1.0), cv2.GaussianBlur(count, (0, 0), 1.0)
    return total / np.maximum(count, 1e-6)


def grey(a, lo, hi):
    return np.uint8(np.clip((a - lo) / (hi - lo), 0, 1) * 255)


if __name__ == "__main__":
    name, coarse, cams, out = sys.argv[1:5]
    over = dict(a.split("=") for a in sys.argv[5:])
    fv, ft, moved, info = relief.main(name, coarse, cams, **over)
    case = cm.load_case(name)
    t = case.truth
    rows = []
    for axis, u, v, pick, lo, hi, base in (
            (2, 0, 1, lambda q: q[:, 2] < -36, (63, 116), (147, 180), -40.0),
            (1, 0, 2, lambda q: q[:, 1] < 121.5, (63, -42), (147, 1), 118.0)):
        m = pick(fv)
        tm = pick(t["verts"])
        b = flat(fv[m], info["bright"][m], u, v, lo, hi)
        pics = [grey(b, 0, np.percentile(b, 99.5)),
                grey(flat(fv[m], info["left"][m], u, v, lo, hi), -0.3, 0.3),
                grey(flat(fv[m], info["h"][m], u, v, lo, hi), -2, 2),
                grey(flat(t["verts"][tm], -(t["verts"][tm][:, axis] - base), u, v, lo, hi), -2, 2)]
        rows.append(np.hstack(pics))
    cv2.imwrite(out, np.vstack(rows))
