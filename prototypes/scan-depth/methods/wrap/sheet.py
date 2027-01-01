"""Contact sheet of one run's charts.  usage: sheet.py RUN_FOLDER OUT.jpg [faces=top,side-b] [routes=depth,shade,ps]
Per face a row: the flat picture, the truth's relief drawn lit, then each route's relief drawn lit (every map is
first brought to the same rms as the truth's, so the pictures compare shape, not size)."""
import sys

import numpy as np

import wrap
from wrap import cv2

run, out = sys.argv[1], sys.argv[2]
opt = dict(a.split("=") for a in sys.argv[3:])
z = np.load(run + "/charts.npz")
keys = sorted({k.split("/")[0] for k in z.files})
faces = opt.get("faces", "top,top_flat,side-b").split(",")
routes = opt.get("routes", "depth,depth_median,shade_all,shade,impression,ps").split(",")
rows = []
for f in faces:
    if f + "/pic" not in z.files:
        continue
    pic, truth, m = z[f + "/pic"], z[f + "/truth"], z[f + "/mask"]
    rms = max(np.std(truth[m]), 0.05)
    tiles = [pic, cv2.cvtColor(wrap.shaded(truth, 0.2, 1.0), cv2.COLOR_GRAY2BGR)]
    names = [f + ": picture", "truth relief"]
    for r in routes:
        if f"{f}/{r}" in z.files:
            h = z[f"{f}/{r}"]
            c = np.corrcoef(h[m], truth[m])[0, 1]
            h = h * rms / (np.std(h[m]) + 1e-9) * (np.sign(c) if r.startswith("ps") is False else 1)
            tiles.append(cv2.cvtColor(wrap.shaded(h, 0.2, 1.0), cv2.COLOR_GRAY2BGR))
            names.append(f"{r} ({c:+.2f})")
    for t, n in zip(tiles, names):
        cv2.putText(t, n, (6, 18), cv2.FONT_HERSHEY_SIMPLEX, 0.55, (0, 0, 0), 3)
        cv2.putText(t, n, (6, 18), cv2.FONT_HERSHEY_SIMPLEX, 0.55, (255, 255, 255), 1)
    rows.append(np.hstack(tiles))
w = max(r.shape[1] for r in rows)
rows = [np.pad(r, ((0, 4), (0, w - r.shape[1]), (0, 0))) for r in rows]
im = np.vstack(rows)
scale = min(1.0, 2400 / im.shape[1])
wrap.save_jpg(out, cv2.resize(im, None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA))
print(out, im.shape)
