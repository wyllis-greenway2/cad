"""Check a result against frames it was not built from.

usage: reproject.py METHOD [METHOD...]
(1) Outlines. The result of half A is drawn into every third of the 90 views whose pipeline outlines belong to half B, and the other
    way round: overlap (shared / joined area), the share of the outline the result does not cover ("lost") and the
    area the result adds outside it ("extra", as a share of the outline). The outline model (hull) is the yardstick.
(2) Edges inside the outline. The result is drawn as a depth picture into the 16 held-out frames (in neither half, no
    outline). Where its depth jumps by more than 4 mm between neighbours, away from its own outline, the result claims
    an edge (a rim in front of the inside, the handle in front of the wall). Share of those pixels where the frame
    really has a strong edge (brightness slope in the top 20% of the object's inside, within 2 px); 0.20 is chance.
"""
import sys

import numpy as np
import open3d as o3d
from scipy import ndimage

import mugc
from mugc import cv2
from case import load_case
from measure import load


def cast(verts, tris, K, dist, R, t, width, height):
    """z depth of a mesh at every pixel of a camera with a lens; nan where it is not hit."""
    scene = o3d.t.geometry.RaycastingScene(nthreads=2)
    scene.add_triangles(np.float32(verts), np.uint32(tris))
    pix = np.stack(np.meshgrid(np.arange(width), np.arange(height)), -1).reshape(-1, 1, 2).astype(np.float64)
    d = np.c_[cv2.undistortPoints(pix, K, dist).reshape(-1, 2), np.ones(len(pix))] @ R
    rays = np.c_[np.tile(-R.T @ t, (len(d), 1)), d].astype(np.float32)
    hit = scene.cast_rays(o3d.core.Tensor(rays), nthreads=2)["t_hit"].numpy()  # d has camera z = 1, so this is z depth
    return np.where(np.isfinite(hit), hit, np.nan).reshape(height, width)


def outlines(method, step=3):
    """Every step-th outline of the other half."""
    rows = []
    for half, other in ("AB", "BA"):
        _, _, verts, tris = load(half, method)
        o = np.load(mugc.CASES / f"mug_{other}{mugc.SUFFIX}" / "outlines.npz")
        iou, lost, extra = [], [], []
        for i in range(0, len(o["R"]), step):
            sil = np.isfinite(cast(verts, tris, o["K"], o["dist"], o["R"][i], o["t"][i], 720, 720))
            m = o["masks"][i]
            iou.append((sil & m).sum() / (sil | m).sum()), lost.append((m & ~sil).sum() / m.sum()), extra.append((sil & ~m).sum() / m.sum())
        rows.append((np.median(iou), np.percentile(iou, 10), np.median(lost), np.percentile(lost, 90), np.median(extra)))
    return np.mean(rows, 0)


def depth_picture(c, i, verts, tris):
    return cast(verts, tris, c.K, c.dist, *c.cam(i, True), c.width, c.height)


def edges(method, c):
    hit, count = [], []
    for half in "AB":
        _, _, verts, tris = load(half, method)
        for i in range(c.n):
            z = depth_picture(c, i, verts, tris)
            on = np.isfinite(z)
            inner = ndimage.binary_erosion(on, iterations=6)
            zz = np.where(on, z, 0)
            jump = (ndimage.maximum_filter(zz, 3) - ndimage.minimum_filter(zz, 3) > 4.0) & inner
            g = cv2.GaussianBlur(cv2.cvtColor(c.frame(i), cv2.COLOR_BGR2GRAY).astype(np.float32), (0, 0), 1.0)
            slope = ndimage.maximum_filter(np.hypot(cv2.Sobel(g, cv2.CV_32F, 1, 0), cv2.Sobel(g, cv2.CV_32F, 0, 1)), 5)
            strong = slope > np.percentile(slope[inner], 80)
            hit.append(strong[jump].sum()), count.append(jump.sum())
    return sum(hit) / max(sum(count), 1), sum(count) / len(count)


if __name__ == "__main__":
    held = load_case(str(mugc.R2 / "held"))
    print("| method | outline overlap with the other half's outlines: median (10% worst) | outline lost: median (90% worst) | extra outside | claimed inner edges: px a frame | of them on a real edge (chance 0.20) |")
    print("|---|---|---|---|---|---|")
    for method in sys.argv[1:]:
        o = outlines(method)
        share, n = edges(method, held)
        print(f"| {method} | {o[0]:.3f} ({o[1]:.3f}) | {o[2]:.3f} ({o[3]:.3f}) | {o[4]:.3f} | {n:.0f} | {share:.2f} |", flush=True)
