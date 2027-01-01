# Pictures of truth beside the scan's model (and the cleaned one): python show.py <work> <tag> out.jpg ids…
import sys
from pathlib import Path

import cv2
import numpy as np

import grade

W, TAG, OUT, ids = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4:]


def picture(v, t, yaw, pitch, span, mid, size=300):
    v = (v - mid) * [1, -1, -1]  # up is up
    c, s = np.cos(yaw), np.sin(yaw)
    v = v @ np.array([[c, s, 0], [-s, c, 0], [0, 0, 1]])
    c, s = np.cos(pitch), np.sin(pitch)
    v = v @ np.array([[1, 0, 0], [0, c, s], [0, -s, c]])  # look down by pitch: y is away, z up
    xy = v[:, [0, 2]] * [1, -1] * (size * 0.85 / span) + size / 2
    n = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])
    n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
    light = np.abs(n @ [0.35, -0.75, 0.56])
    img = np.full((size, size, 3), 30, np.uint8)
    order = np.argsort(-v[:, 1][t].mean(1))
    if len(order) > 60000:
        order = order[:: len(order) // 60000 + 1]
    pts = (xy[t] * 8).astype(np.int32)
    for i in order:
        cv2.fillConvexPoly(img, pts[i], [int(40 + 200 * light[i])] * 3, cv2.LINE_8, 3)
    return img


rows = []
for i in ids:
    D = f"{W}/case/{i}"
    z = np.load(f"{D}/truth.npz")
    meshes = [(z["v"], z["t"])]
    for name in (f"model_{TAG}.stl", f"clean_{TAG}.stl"):
        meshes.append(grade.load_stl(f"{D}/{name}") if Path(f"{D}/{name}").exists() else None)
    mid = (z["v"].min(0) + z["v"].max(0)) / 2
    span = float(np.ptp(z["v"], axis=0).max()) * 1.15
    row = []
    for m in meshes:
        for yaw, pitch in ((0.5, 0.45), (0.0, 1.5)):
            if m is None or len(m[1]) < 4:
                row.append(np.full((300, 300, 3), 0, np.uint8))
                continue
            v = m[0]
            own = (v.min(0) + v.max(0)) / 2
            row.append(picture(v - [own[0] - mid[0], own[1] - mid[1], 0], m[1], yaw, pitch, span, mid))
        row.append(np.full((300, 6, 3), (0, 140, 255), np.uint8))
    row = np.hstack(row)
    name = str(np.load(f"{D}/truth.npz")["about"])
    cv2.putText(row, f"{i} {name[10:60]}", (5, 14), 0, 0.45, (0, 255, 255), 1)
    rows.append(row)
cv2.imwrite(OUT, np.vstack(rows))
