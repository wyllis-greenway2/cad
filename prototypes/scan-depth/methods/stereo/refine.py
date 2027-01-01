"""Second pass: match again along each ray, a few mm either side of the first model's surface.

The first pass compares windows through flat planes (facing the camera or level with the page), which is wrong on
slanted faces such as the inside wall of a cup. Here a neighbour is warped through the first model's own depth map
moved by an offset, so the window follows the surface's slant. Neighbours the model hides from a point get no say.
"""
import numpy as np

from common import cv2
from sweep import BEST, MIN_STD, WIN, box, neighbours

OFFSETS = np.arange(-3.0, 3.01, 0.5)  # mm along the ray; positive is deeper
HIDDEN_MM = 2.0  # a neighbour sees a point if its own model depth there is within this


def model_depths(scan, verts, tris):
    """Depth of the mesh in every view, list of [h, w] float32, nan off the mesh."""
    return [scan.mesh_range(verts, tris, i)[0] for i in range(scan.n)]


def refine_view(scan, i, model, offsets=OFFSETS, pad=6):
    """New depth [h, w] and score [h, w] for view i, searched round model[i]."""
    D = model[i]
    ys, xs = np.nonzero(np.isfinite(D))
    x0, y0 = max(xs.min() - pad, 0), max(ys.min() - pad, 0)
    x1, y1 = min(xs.max() + pad + 1, scan.w), min(ys.max() + pad + 1, scan.h)
    d = D[y0:y1, x0:x1]
    on = np.isfinite(d).astype(np.float32)
    d = np.nan_to_num(d, nan=float(np.nanmedian(d)))
    im = scan.gray[i][y0:y1, x0:x1] * on
    count = np.maximum(box(on), 1)
    mean = box(im) / count
    var = np.maximum(box(im * im) / count - mean ** 2, 0)
    u, v = np.meshgrid(np.arange(x0, x1), np.arange(y0, y1))
    K = scan.K
    ray = np.stack([(u - K[0, 2]) / K[0, 0], (v - K[1, 2]) / K[1, 1], np.ones(u.shape)], -1).reshape(-1, 3)
    others = neighbours(scan, i)
    seen = []  # per neighbour: does it see the model's point at this pixel
    for j in others:
        rel = scan.R[j] @ scan.R[i].T
        p = (ray * d.reshape(-1, 1)) @ rel.T + (scan.t[j] - rel @ scan.t[i])
        px = (p[:, :2] / p[:, 2:3]) * [K[0, 0], K[1, 1]] + K[:2, 2]
        there = cv2.remap(np.nan_to_num(model[j], nan=1e6), px[:, 0].astype(np.float32).reshape(d.shape),
                          px[:, 1].astype(np.float32).reshape(d.shape), cv2.INTER_NEAREST, borderValue=1e6)
        seen.append(np.abs(there - p[:, 2].reshape(d.shape)) < HIDDEN_MM)
    score = np.empty((len(offsets), *d.shape), np.float32)
    for k, off in enumerate(offsets):
        each = []
        for j, vis in zip(others, seen):
            rel = scan.R[j] @ scan.R[i].T
            p = (ray * (d.reshape(-1, 1) + off)) @ rel.T + (scan.t[j] - rel @ scan.t[i])
            px = ((p[:, :2] / p[:, 2:3]) * [K[0, 0], K[1, 1]] + K[:2, 2]).astype(np.float32)
            other = cv2.remap(scan.gray[j], px[:, 0].reshape(d.shape), px[:, 1].reshape(d.shape), cv2.INTER_LINEAR) * on
            m = box(other) / count
            w = np.maximum(box(other * other) / count - m ** 2, 0)
            ncc = (box(other * im) / count - m * mean) / np.sqrt(var * w + 1e-3)
            each.append(np.where(vis, ncc, -1))
        each = np.stack(each)
        score[k] = np.partition(each, len(others) - BEST, axis=0)[-BEST:].mean(0)
    p = score.argmax(0)
    yy, xx = np.indices(p.shape)
    best = score[p, yy, xx]
    a = score[np.maximum(p - 1, 0), yy, xx]
    b = score[np.minimum(p + 1, len(offsets) - 1), yy, xx]
    bend = a + b - 2 * best
    inner = (p > 0) & (p < len(offsets) - 1) & (bend < -1e-6)
    sub = np.where(inner, 0.5 * (a - b) / np.where(inner, bend, 1), 0).clip(-0.5, 0.5)
    new = d + offsets[p] + sub * (offsets[1] - offsets[0])
    # a best match at the end of the search range is not a peak; neither is a flat window
    bad = (on == 0) | ~inner | (np.sqrt(var) < MIN_STD)
    depth, sc = np.full(D.shape, np.nan, np.float32), np.full(D.shape, -1, np.float32)
    depth[y0:y1, x0:x1] = np.where(bad, np.nan, new)
    sc[y0:y1, x0:x1] = np.where(bad, -1, best)
    return depth, sc


def refine(scan, verts, tris, log=print):
    model = model_depths(scan, verts, tris)
    out = [refine_view(scan, i, model) for i in range(scan.n)]
    return [o[0] for o in out], [o[1] for o in out]
