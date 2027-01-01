"""Vertical cuts of a bench result against the truth.  usage: bench_section.py CASE RESULT.npz OUT.png [HULL.npz]
Two cuts through the object's middle (along x, then along y), 8 px a mm: result solid grey, truth outline red,
and (if given) the outline hull's outline blue. RESULT/HULL hold field (positive inside), x, y, z.
"""
import sys
import cv2, numpy as np
from skimage import measure
sys.path.insert(0, __file__.rsplit("/", 1)[0] + "/../../bench")
from case import load_case

c = load_case(sys.argv[1]); r = np.load(sys.argv[2]); t = c.truth
hull = np.load(sys.argv[4]) if len(sys.argv) > 4 else None
S = 8
mid = np.array(c.meta["aim"])


def cut(g, axis):
    """the field of g on the plane through the middle holding `axis` fixed: [other axis, z]"""
    k = int(np.argmin(np.abs(g[("x", "y")[axis]] - mid[axis])))
    return (g["field"] if "field" in g else g["sdf"]).take(k, axis=axis), g[("y", "x")[axis]], g["z"]


panels = []
for axis in (1, 0):
    f, a, z = cut(r, axis)
    img = np.full((len(z) * S, len(a) * S, 3), 255, np.uint8)
    img[cv2.resize((f > 0).T.astype(np.uint8), None, fx=S, fy=S, interpolation=cv2.INTER_NEAREST) > 0] = (150, 150, 150)
    for g, col in ((dict(field=t["sdf"], x=t["x"], y=t["y"], z=t["z"]), (0, 0, 255)),) + (((hull, (255, 120, 0)),) if hull is not None else ()):
        ft, at, zt = cut(g, axis)
        for line in measure.find_contours(ft, 0.0):
            pa = np.interp(line[:, 0], np.arange(len(at)), at); pz = np.interp(line[:, 1], np.arange(len(zt)), zt)
            pts = np.c_[(pa - a[0]) / (a[1] - a[0]) + 0.5, (pz - z[0]) / (z[1] - z[0]) + 0.5] * S
            cv2.polylines(img, [pts.astype(np.int32)], False, col, 1)
    panels.append(img)
hh = max(p.shape[0] for p in panels)
cv2.imwrite(sys.argv[3], np.hstack([cv2.copyMakeBorder(p, 0, hh - p.shape[0], 0, 10, cv2.BORDER_CONSTANT, value=(255, 255, 255)) for p in panels]))
