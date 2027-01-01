"""Shared by the checks. Nothing here uses the bench's own projection, ray or lens code, only its documented
conventions (BENCH.md): p_cam = R p + t, OpenCV lens numbers, whole pixel numbers are pixel middles."""
import os
import sys
from pathlib import Path

os.environ.setdefault("OMP_NUM_THREADS", "2")
import cv2
import numpy as np

cv2.setNumThreads(2)
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from case import CASES, load_case  # noqa: E402  (only to find and read files)


def all_cases():
    return sorted(p.name for p in CASES.iterdir() if (p / "meta.json").exists() and p.name.count("__") == 2)


def lens(x, y, dist):
    """Ideal picture-plane point to distorted one, written out by hand (Brown model)."""
    k1, k2, p1, p2, k3 = dist
    r2 = x * x + y * y
    rad = 1 + k1 * r2 + k2 * r2 ** 2 + k3 * r2 ** 3
    return x * rad + 2 * p1 * x * y + p2 * (r2 + 2 * x * x), y * rad + p1 * (r2 + 2 * y * y) + 2 * p2 * x * y


def project(pts, R, t, K, dist):
    """World points to pixels and depth along camera z."""
    p = np.float64(pts) @ R.T + t
    x, y = lens(p[:, 0] / p[:, 2], p[:, 1] / p[:, 2], dist)
    return np.c_[K[0, 0] * x + K[0, 2], K[1, 1] * y + K[1, 2]], p[:, 2]


def pixel_rays(R, t, K, dist, w, h):
    """Camera middle and a world direction per pixel middle (camera z = 1), by undoing the lens with 30 rounds."""
    u, v = np.meshgrid(np.arange(w, dtype=np.float64), np.arange(h, dtype=np.float64))
    xd, yd = (u - K[0, 2]) / K[0, 0], (v - K[1, 2]) / K[1, 1]
    x, y = xd.copy(), yd.copy()
    for _ in range(30):
        ex, ey = lens(x, y, dist)
        x, y = x - (ex - xd), y - (ey - yd)
    d = np.stack([x, y, np.ones_like(x)], -1).reshape(-1, 3) @ R
    return -R.T @ t, d


def bilinear(im, xy):
    """im [h,w] sampled at float pixel positions; nan if any of the four neighbours is nan or outside."""
    h, w = im.shape
    x0, y0 = np.floor(xy[:, 0]).astype(int), np.floor(xy[:, 1]).astype(int)
    ok = (x0 >= 0) & (y0 >= 0) & (x0 < w - 1) & (y0 < h - 1)
    x0, y0 = np.where(ok, x0, 0), np.where(ok, y0, 0)
    fx, fy = xy[:, 0] - x0, xy[:, 1] - y0
    out = (im[y0, x0] * (1 - fx) * (1 - fy) + im[y0, x0 + 1] * fx * (1 - fy)
           + im[y0 + 1, x0] * (1 - fx) * fy + im[y0 + 1, x0 + 1] * fx * fy)
    return np.where(ok, out, np.nan)
