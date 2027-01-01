"""Shaded pictures of results as two of the case's own cameras see them (geometry only: grey by surface direction).

usage: views.py OUT.jpg HALF METHOD [METHOD...]      top row: a view from high up, bottom row: a low view
"""
import sys

import numpy as np
import open3d as o3d

import mugc
from mugc import cv2
from case import load_case
from measure import load

out, half, methods = sys.argv[1], sys.argv[2], sys.argv[3:]
c = load_case(str(mugc.CASES / f"mug_{half}{mugc.SUFFIX}"))
down = np.degrees(np.arcsin(c.R_noisy[:, 2, 2]))
frames = [int(np.argmax(down)), int(np.argmin(np.abs(down - 40))), int(np.argmin(down))]
hv = load(half, "hull")[2]
rows = []
for i in frames:
    xy, _ = c.project(hv, i, True)
    mid, side = (xy.min(0) + xy.max(0)) / 2, int(max(np.ptp(xy, axis=0)) * 1.15)
    u, v = np.meshgrid(mid[0] - side / 2 + np.arange(side), mid[1] - side / 2 + np.arange(side))
    centre, d = c.rays(i, np.stack([u, v], -1), noisy=True)
    d /= np.linalg.norm(d, axis=1, keepdims=True)
    tiles = []
    for m in methods:
        _, _, verts, tris = load(half, m)
        s = o3d.t.geometry.RaycastingScene(nthreads=2)
        s.add_triangles(np.float32(verts), np.uint32(tris))
        hit = s.cast_rays(o3d.core.Tensor(np.c_[np.tile(centre, (len(d), 1)), d].astype(np.float32)), nthreads=2)
        n, t = hit["primitive_normals"].numpy(), hit["t_hit"].numpy()
        shade = np.abs(np.einsum("ij,ij->i", n, d)) * 0.75 + 0.2 * np.abs(n @ np.float64([0.5, 0.3, -0.8]))
        im = np.where(np.isfinite(t), 40 + 215 * np.clip(shade, 0, 1), 255).reshape(side, side).astype(np.uint8)
        im = cv2.resize(im, (300, 300), interpolation=cv2.INTER_AREA)
        cv2.putText(im, m, (6, 16), cv2.FONT_HERSHEY_SIMPLEX, 0.45, 0, 1, cv2.LINE_AA)
        tiles.append(im)
    rows.append(np.hstack(tiles))
cv2.imwrite(out, np.vstack(rows), [cv2.IMWRITE_JPEG_QUALITY, 80])  # give OUT a .jpg name: a png of this is over 200 kB
print(out, "frames", frames, "looking down", down[frames].round(0))
