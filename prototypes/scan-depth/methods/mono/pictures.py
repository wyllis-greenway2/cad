"""Cross-sections: truth (grey), baseline hull (red line), mono result (blue line).
usage: pictures.py CASE RESULT.npz OUT.png [noisy=0]
Left: the upright slice through the object's middle along x (y fixed). Middle: along y. Right: level slice at
half height. Fields are positive inside; 4 px a mm."""
import sys
import cv2
import numpy as np
from scipy.ndimage import map_coordinates
import mono

name, res, out = sys.argv[1:4]
noisy = "noisy=1" in sys.argv
c = mono.load_case(name)
t = c.truth
h = mono.load_hull(c, noisy)
r = np.load(res)
mid = (t["verts"].min(0) + t["verts"].max(0)) / 2
lo, hi = t["verts"].min(0) - 6, t["verts"].max(0) + 6
S = 4  # px a mm


def look(field, ax, pts):
    idx = [(pts[..., k] - ax[k][0]) / (ax[k][1] - ax[k][0]) for k in range(3)]
    return map_coordinates(np.float32(field), idx, order=1, cval=-5)


def slice_pts(fixed):
    a, b = [k for k in range(3) if k != fixed]
    ga = np.arange(lo[a], hi[a], 1 / S)
    gb = np.arange(lo[b], hi[b], 1 / S)
    A, B = np.meshgrid(ga, gb)
    p = np.zeros(A.shape + (3,))
    p[..., a], p[..., b], p[..., fixed] = A, B, mid[fixed]
    return p


tiles = []
for fixed in (1, 0, 2):
    p = slice_pts(fixed)
    tr = look(t["sdf"], (t["x"], t["y"], t["z"]), p) > 0
    im = np.full(p.shape[:2] + (3,), 255, np.uint8)
    im[tr] = (190, 190, 190)
    for field, ax, col in ((h["field"], (h["x"], h["y"], h["z"]), (0, 0, 230)), (r["field"], (r["x"], r["y"], r["z"]), (230, 90, 0))):
        m = (look(field, ax, p) > 0).astype(np.uint8)
        cs, _ = cv2.findContours(m, cv2.RETR_LIST, cv2.CHAIN_APPROX_NONE)
        cv2.drawContours(im, cs, -1, col, 1)
    tiles.append(im)
H = max(x.shape[0] for x in tiles)
tiles = [cv2.copyMakeBorder(x, 0, H - x.shape[0], 0, 8, cv2.BORDER_CONSTANT, value=(255, 255, 255)) for x in tiles]
im = np.hstack(tiles)
cv2.putText(im, f"{name}{' noisy' if noisy else ''}: truth grey, hull red, mono blue", (4, H - 6), cv2.FONT_HERSHEY_SIMPLEX, 0.45, (0, 0, 0), 1)
cv2.imwrite(out, im)
