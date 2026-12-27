"""Two questions that need no new video.  usage: experiments.py POSES.npz MASKS.npz

1. Shapes whose truth is known, seen from the real camera positions: how much of each can silhouette
   carving recover, with perfect cutouts and with flawed ones?
2. How many frames are needed before more stop helping (real cutouts, scored on frames never used)?
"""
import sys

import cv2
import numpy as np

import carve
import fit

CX, CY = 105.0, 148.0  # middle of an A4 sheet


def box(p, lo, hi):
    """Positive inside; lo and hi are (x, y, height) from the middle of the sheet."""
    q = np.c_[p[:, 0] - CX, p[:, 1] - CY, -p[:, 2]]
    return np.minimum(q - lo, np.array(hi) - q).min(1)


def rod(p, centre, radius, h0, h1):
    height = -p[:, 2]
    around = radius - np.hypot(p[:, 0] - CX - centre[0], p[:, 1] - CY - centre[1])
    return np.minimum(around, np.minimum(height - h0, h1 - height))


SHAPES = {
    "block": lambda p: box(p, (-35, -25, 0), (35, 25, 40)),
    "plate with a hole": lambda p: np.minimum(box(p, (-45, -35, 0), (45, 35, 12)), -rod(p, (0, 0), 16, -1, 13)),
    "L bracket": lambda p: np.maximum(box(p, (-40, -25, 0), (40, 25, 10)), box(p, (-40, -25, 0), (-28, 25, 60))),
    "cup, hollow": lambda p: np.minimum(rod(p, (0, 0), 42, 0, 95), -rod(p, (0, 0), 37, 8, 96)),
}


def flaw(mask, rng):
    """Roughly what the cutout model does wrong: ragged edges, and now and then a slab of extra table."""
    k = np.ones((3, 3))
    mask = (cv2.erode if rng.random() < 0.5 else cv2.dilate)(mask.astype(np.uint8), k)
    if rng.random() < 0.15:
        x, y = rng.integers(0, fit.SIZE - 90, 2)
        mask[y:y + 90, x:x + 90] = 1
    return mask > 0


def truth_test(views, K, dist):
    carve.VOXEL = 2.0
    axes, pts = carve.grid()
    shape_of = [len(a) for a in axes]
    rng = np.random.default_rng(1)
    for name, f in SHAPES.items():
        true = f(pts).astype(np.float32)
        verts, tris = carve.surface(true.reshape(shape_of), axes)
        perfect = [(v[0], v[1], carve.silhouette(verts, tris, v, K, dist) > 0, v[3]) for v in views]
        inside = true > 0
        for label, seen, share in (("perfect", perfect, 0.0),
                                   ("flawed", [(v[0], v[1], flaw(v[2], rng), v[3]) for v in perfect], 0.08)):
            got = carve.carve(pts, seen, K, dist, share) > 0
            got &= pts[:, 2] < 0.5
            print(f"{name:18} {label:8} volume overlap {(got & inside).sum() / (got | inside).sum():.2f}"
                  f"  extra {(got & ~inside).sum() / inside.sum():.0%}  missing {(inside & ~got).sum() / inside.sum():.0%}",
                  flush=True)


def frame_count(views, K, dist):
    carve.VOXEL = 2.0
    axes, pts = carve.grid()
    held = set(range(2, len(views), 5))
    pool = [i for i in range(len(views)) if i not in held]
    for count in (20, 40, 60, 100, len(pool)):
        chosen = [views[pool[j]] for j in np.linspace(0, len(pool) - 1, count).astype(int)]
        verts, tris = carve.build(pts, axes, chosen, K, dist, 0.08)
        scores = [(a := carve.silhouette(verts, tris, views[i], K, dist) > 0, b := views[i][2],
                   (a & b).sum() / max((a | b).sum(), 1))[2] for i in sorted(held)]
        print(f"{count:4} frames: held-out overlap {np.median(scores):.3f}, size {np.ptp(verts, axis=0).round()}",
              flush=True)


if __name__ == "__main__":
    views, K, dist = fit.load(*sys.argv[1:3])
    truth_test(views, K, dist)
    frame_count(views, K, dist)
