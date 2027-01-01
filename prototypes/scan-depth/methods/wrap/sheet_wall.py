"""Contact sheet of an unrolled wall.  usage: sheet_wall.py RUN_FOLDER OUT.jpg [routes=a,b] [gain=..] [crop=x0,x1]
Rows: the flat picture, then each named map drawn lit (brought to one rms first, so the pictures compare shape)."""
import sys

import numpy as np

import wrap
from wrap import cv2

run, out = sys.argv[1], sys.argv[2]
opt = dict(a.split("=") for a in sys.argv[3:])
z = np.load(run + "/charts.npz")
routes = opt.get("routes", "belt,depth,shade_all,impression,ps,ps_rows").split(",")
m = z["mask"]
rows, names = [z["pic"]], ["picture"]
for r in routes:
    if r in z.files:
        h = z[r]
        h = h * 0.12 / (np.std(h[m]) + 1e-9) * float(opt.get("gain", 1))
        rows.append(cv2.cvtColor(wrap.shaded(np.where(m, h, 0), 0.2), cv2.COLOR_GRAY2BGR))
        names.append(r)
if "crop" in opt:
    a, b = (int(v) for v in opt["crop"].split(","))
    rows = [r[:, a:b] for r in rows]
for t, n in zip(rows, names):
    cv2.putText(t, n, (6, 18), cv2.FONT_HERSHEY_SIMPLEX, 0.6, (0, 0, 0), 3)
    cv2.putText(t, n, (6, 18), cv2.FONT_HERSHEY_SIMPLEX, 0.6, (255, 255, 255), 1)
im = np.vstack(rows)
s = min(1.0, float(opt.get("width", 1500)) / im.shape[1])
wrap.save_jpg(out, cv2.resize(im, None, fx=s, fy=s, interpolation=cv2.INTER_AREA))
print(out, im.shape)
