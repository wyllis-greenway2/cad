"""One build from all views against the median of three builds from every third view. usage: fuse.py POSES MASKS OUT"""
import sys

import cv2
import numpy as np

import carve
import export
import fit

QUANTILE = 0.08


def field_of(pts, axes, views, K, dist):
    verts, _ = carve.build(pts, axes, views, K, dist, QUANTILE)
    body = ((verts.max(0) + verts.min(0)) / 2, float(np.ptp(verts[:, :2], axis=0).mean()))
    return carve.carve(pts, views, K, dist, QUANTILE, body)


def finish(field, axes, views, held, K, dist, out):
    f = field.reshape([len(a) for a in axes]).copy()
    f[:, :, axes[2] < -carve.TALLEST + carve.VOXEL] = -5.0
    verts, tris = carve.largest_part(*carve.surface(f, axes))
    verts = carve.smooth(verts, tris)
    verts = carve.trim(verts, tris, views, K, dist)
    score = []
    for v in held:
        a, b = carve.silhouette(verts, tris, v, K, dist) > 0, v[2]
        score.append((a & b).sum() / (a | b).sum())
    mid = (verts.max(0) + verts.min(0)) / 2
    local = (verts - [mid[0], mid[1], 0]) * [1, -1, -1]
    faces = local[tris]
    if np.einsum("ij,ij->i", faces[:, 0], np.cross(faces[:, 1], faces[:, 2])).sum() < 0:
        faces = faces[:, ::-1]
    rec = np.zeros(len(faces), dtype=[("n", "<f4", 3), ("v", "<f4", (3, 3)), ("a", "<u2")])
    rec["v"] = faces
    with open(out + ".stl", "wb") as fh:
        fh.write(b"silhouette mesh".ljust(80, b" ") + np.uint32(len(faces)).tobytes() + rec.tobytes())
    cv2.imwrite(out + ".png", np.hstack([export.render(faces, y, p) for y, p in ((0.3, 0.45), (1.9, 0.45), (0.3, 1.3))]))
    print(out.split("/")[-1], "overlap on held views", round(float(np.median(score)), 3),
          "worst tenth", round(float(np.percentile(score, 10)), 3), "size", np.ptp(local, axis=0).round(1), flush=True)


views, K, dist = fit.load(sys.argv[1], sys.argv[2])
out = sys.argv[3]
held = [views[i] for i in range(2, len(views), 5)]
used = [v for i, v in enumerate(views) if i % 5 != 2]
axes, pts = carve.grid()
finish(field_of(pts, axes, used, K, dist), axes, used, held, K, dist, out + "/single")
sets = np.stack([field_of(pts, axes, used[k::3], K, dist) for k in range(3)])
for k in range(3):
    finish(sets[k], axes, used[k::3], held, K, dist, f"{out}/set{k + 1}")
finish(np.median(sets, axis=0), axes, used, held, K, dist, out + "/median")
spread = sets.max(0) - sets.min(0)
near = np.abs(np.median(sets, axis=0)) < carve.VOXEL
print("sets differ by more than 2 mm on", f"{(spread[near] > 2).mean():.0%}", "of the surface")
