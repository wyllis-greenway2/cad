"""DIAGNOSIS (reads truth): a vertical section through the page middle, result against truth, as text.
usage: section.py CASE RESULT.npz [axis=y|x]   # = both solid, T truth only (result removed true solid), r result only"""
import sys
import numpy as np
from scipy.ndimage import map_coordinates
D = "/tmp/claude-0/s/895284824290/scratchpad/scan-depth-data"
name, res = sys.argv[1], np.load(sys.argv[2])
t = np.load(f"{D}/cases/{name}/truth.npz")
axis = dict(a.split("=") for a in sys.argv[3:]).get("axis", "y")
xs, zs = np.arange(40, 171, 2.0) if axis == "y" else np.arange(90, 210, 2.0), np.arange(-100, 1, 2.0)
def inside(f, ax, ay, az):
    P = np.stack(np.meshgrid(xs, zs, indexing="ij"), -1).reshape(-1, 2)
    p = np.c_[P[:, 0], np.full(len(P), 148.0), P[:, 1]] if axis == "y" else np.c_[np.full(len(P), 105.0), P[:, 0], P[:, 1]]
    idx = [(p[:, k] - a[0]) / (a[1] - a[0]) for k, a in enumerate((ax, ay, az))]
    return (map_coordinates(f, idx, order=1, cval=-9) > 0).reshape(len(xs), len(zs))
a, b = inside(t["sdf"], t["x"], t["y"], t["z"]), inside(res["field"], res["x"], res["y"], res["z"])
for k in range(len(zs)):
    line = "".join("#" if a[i, k] and b[i, k] else "T" if a[i, k] else "r" if b[i, k] else "." for i in range(len(xs)))
    if set(line) != {"."}:
        print(f"{zs[k]:5.0f} {line}")
