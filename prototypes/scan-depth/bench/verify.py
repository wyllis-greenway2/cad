"""Checks that a case's files agree with each other.  usage: verify.py CASE...

1. score(truth mesh) must be perfect.
2. The truth mesh drawn through cams.npz (true cameras, lens included) must land on masks_true (9 frames).
3. depth_true must put every object pixel on the truth surface (tested with the shape's formula, not the ray
   tracer that made it), and projecting those points must give back the pixel.
4. The depth at a few hundred pixels must match a fresh ray cast.
"""
import sys

import cv2
import numpy as np
import open3d as o3d

import shapes
from case import load_case
from score import score


def check(name):
    c = load_case(name)
    t = c.truth
    s = score(c, t["verts"], t["tris"])
    perfect = s["volume_overlap"] == 1 and s["cavity_recall"] == 1 and s["false_carve"] == 0 and s["to_truth_mm"]["p99"] == 0
    f = shapes.SHAPES[c.meta["shape"]]
    scene = o3d.t.geometry.RaycastingScene(nthreads=2)
    scene.add_triangles(t["verts"], t["tris"].astype(np.uint32))
    verts, tris = t["verts"].astype(np.float64), t["tris"]
    overlap, off, back, cast, stray = [], [], [], [], 0
    for i in range(0, c.n, 8):
        xy, _ = c.project(verts, i)
        faces = xy[tris]
        a, b = faces[:, 1] - faces[:, 0], faces[:, 2] - faces[:, 0]
        canvas = np.zeros((c.height, c.width), np.uint8)
        for tri in np.round(faces[a[:, 0] * b[:, 1] - a[:, 1] * b[:, 0] >= 0] * 16).astype(np.int32):
            cv2.fillConvexPoly(canvas, tri, 1, shift=4)
        mask = c.masks[i]
        overlap.append((mask & (canvas > 0)).sum() / (mask | (canvas > 0)).sum())
        # the drawing fills every pixel a triangle touches, so it is up to a pixel fatter than the mask; count the rest
        grown = cv2.dilate(mask.astype(np.uint8), np.ones((3, 3), np.uint8)) > 0
        stray += int((mask & (canvas == 0)).sum() + ((canvas > 0) & ~grown).sum())
        depth = c.depth[i]
        assert np.array_equal(np.isfinite(depth), mask)
        v, u = np.nonzero(mask)
        centre, d = c.rays(i, np.c_[u, v])
        p = centre + depth[v, u, None] * d
        off.append(np.abs(f(p)))
        back.append(np.abs(c.project(p, i)[0] - np.c_[u, v]).max())
        pick = np.random.default_rng(i).choice(len(u), 300)
        rays = np.c_[np.broadcast_to(centre, (300, 3)), d[pick]].astype(np.float32)
        cast.append(np.abs(scene.cast_rays(o3d.core.Tensor(rays))["t_hit"].numpy() - depth[v[pick], u[pick]]))
    off, cast = np.concatenate(off), np.concatenate(cast)
    print(f"{name}: score of truth perfect {perfect}; outline overlap min {min(overlap):.4f} median {np.median(overlap):.4f}, pixels more than 1 px apart {stray};"
          f" depth off the surface median {np.median(off):.3f} 99% {np.percentile(off, 99):.3f} max {off.max():.3f} mm;"
          f" back to the pixel within {max(back):.4f} px; against a fresh ray cast max {np.nanmax(cast):.4f} mm"
          f" ({int(np.isnan(cast).sum() + np.isinf(cast).sum())} of {len(cast)} missed)", flush=True)


if __name__ == "__main__":
    for name in sys.argv[1:]:
        check(name)
