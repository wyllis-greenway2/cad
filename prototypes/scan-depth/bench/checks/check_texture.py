"""Is the texture fixed to the object, and do frames sit exactly where the cameras say?
usage: check_texture.py [CASE...]     (default: the textured clean cases)

1. Frame against the pattern in space: at every truth mesh corner a view sees, the frame's brightness is compared
   with the bench's 3D pattern at that pixel's world point (depth_true through this folder's rays, then
   render.texture). The match is tried at shifts of the frame; the best shift must be 0 px and the match strong.
2. View against view, no formula: brightness at the same world points in two views 15 degrees apart (and 120
   degrees apart where both see them) must agree; local brightness (a 9 px mean) is taken off first so that
   only the speckle counts. The same test with the second view's points moved 8 px must fall apart.
"""
import sys

import cv2
import numpy as np

from common import all_cases, bilinear, load_case, pixel_rays, project
import render as bench_render  # the bench's own texture formula, for test 1 only

SHIFTS = np.arange(-1.5, 1.51, 0.25)


def corr(a, b):
    ok = np.isfinite(a) & np.isfinite(b)
    return float(np.corrcoef(a[ok], b[ok])[0, 1])


def seen_by(c, verts, i):
    xy, z = project(verts, c.R[i], c.t[i], c.K, c.dist)
    d = bilinear(c.depth[i], xy)
    return xy, np.isfinite(d) & (np.abs(d - z) < 0.15)


def pattern_picture(c, i):
    """The 3D pattern as view i must see it: every object pixel's world point from depth_true, pattern looked up there."""
    centre, d = pixel_rays(c.R[i], c.t[i], c.K, c.dist, c.width, c.height)
    v, u = np.nonzero(c.masks[i])
    p = centre + c.depth[i][v, u, None] * d[v * c.width + u]
    out = np.full((c.height, c.width), np.nan)
    out[v, u] = bench_render.texture(p.astype(np.float32)) @ [0.114, 0.587, 0.299]
    return out


def highpass(im, mask):
    """im minus its 9 px mean, both taken over the object only; nan within 6 px of the outline."""
    m = mask.astype(np.float64)
    mean = cv2.blur(np.where(mask, im, 0), (9, 9)) / np.maximum(cv2.blur(m, (9, 9)), 1e-6)
    core = cv2.erode(mask.astype(np.uint8), np.ones((13, 13), np.uint8)) > 0
    return np.where(core, im - mean, np.nan)


def check(name):
    c = load_case(name)
    verts = c.truth["verts"].astype(np.float64)
    shifts, peaks, near, far, moved = [], [], [], [], []
    for i in range(0, c.n, 9):
        mask = c.masks[i]
        grey = cv2.cvtColor(c.frame(i), cv2.COLOR_BGR2GRAY).astype(np.float64)
        s, want = highpass(grey, mask), highpass(pattern_picture(c, i), mask)
        v, u = np.nonzero(np.isfinite(want))
        at = np.c_[u, v].astype(np.float64)
        table = np.array([[corr(bilinear(s, at + [dx, dy]), want[v, u]) for dx in SHIFTS] for dy in SHIFTS])
        j, k = np.unravel_index(table.argmax(), table.shape)
        shifts.append((SHIFTS[k], SHIFTS[j])); peaks.append(table.max())
        xy, ok = seen_by(c, verts, i)
        for other, out in (((i + 1) if (i + 1) % 24 else i - 23, near), ((i + 8) if (i % 24) + 8 < 24 else i - 16, far)):
            xy2, ok2 = seen_by(c, verts, other)
            both = ok & ok2
            if both.sum() > 500:
                b = highpass(cv2.cvtColor(c.frame(other), cv2.COLOR_BGR2GRAY).astype(np.float64), c.masks[other])
                a = bilinear(s, xy[both])
                out.append(corr(a, bilinear(b, xy2[both])))
                if out is near:
                    moved.append(corr(a, bilinear(b, xy2[both] + [8, 0])))
    shifts = np.array(shifts)
    print(f"{name:30} frame vs pattern: best shift x {shifts[:, 0].mean():+.2f} y {shifts[:, 1].mean():+.2f} px"
          f" (worst {np.abs(shifts).max():.2f}), match {np.mean(peaks):.2f} | view vs view 15 degrees {np.mean(near):.2f},"
          f" 120 degrees {np.mean(far) if far else float('nan'):.2f}, 15 degrees moved 8 px {np.mean(moved):.2f}", flush=True)
    c._cache.clear()


if __name__ == "__main__":
    for name in sys.argv[1:] or [n for n in all_cases() if "textured__clean" in n]:
        check(name)
