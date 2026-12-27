"""Fit revolve + handle sweep to the cutouts.  usage: fit.py POSES.npz MASKS.npz OUTDIR

Board coordinates: x and y lie on the mat, height is -z. Units are mm on the mat AS DRAWN
(26 mm squares); multiply by (measured line / 100 mm) for real size.
"""
import json
import sys
from pathlib import Path

import cv2
import numpy as np

SIZE = int(__import__("os").environ.get("SIZE", 720))  # silhouettes are compared at this resolution
LEVELS = np.array([0, .04, .1, .2, .35, .5, .65, .8, .9, 1.0])  # profile heights, fraction of total
RING = np.linspace(0, 2 * np.pi, 40, endpoint=False)
HANDLE_POINTS = 6


def load(poses, masks):
    p, m = np.load(poses), np.load(masks)
    Ks = p["K"].copy()  # one per frame
    Ks[:, :2] *= SIZE / 1440
    views = []
    for mask, n in zip(m["masks"], m["index"]):
        R = cv2.Rodrigues(p["rvec"][n])[0]
        t = p["tvec"][n] * 1000
        small = cv2.resize(mask, (SIZE, SIZE), interpolation=cv2.INTER_NEAREST) > 0
        views.append((R, t, small, Ks[n]))
    return views, Ks[0], p["dist"]


def project(pts, view, K, dist):
    R, t, K = view[0], view[1], view[3]  # this frame's lens, not the shared one passed in
    return cv2.projectPoints(pts, cv2.Rodrigues(R)[0], t, K, dist)[0].reshape(-1, 2)


def body_rings(b):
    cx, cy, H = b[:3]
    radii = b[3:]
    return [np.c_[cx + r * np.cos(RING), cy + r * np.sin(RING), np.full(len(RING), -H * f)]
            for f, r in zip(LEVELS, radii)]


def handle_path(b, h):
    """h = angle, tube radius across, tube radius along the plane, then (out, up) per path point."""
    cx, cy, H = b[:3]
    angle = h[0]
    out_up = h[3:].reshape(-1, 2).copy()
    out_up[[0, -1], 0] = -2  # both ends of a handle are joined to the wall
    radial = np.array([np.cos(angle), np.sin(angle), 0])
    side = np.array([-np.sin(angle), np.cos(angle), 0])
    radius_at = np.interp(out_up[:, 1], LEVELS, b[3:])
    centres = np.array([[cx, cy, -H * u] for _, u in out_up]) + radial * (radius_at + out_up[:, 0])[:, None]
    return centres, radial, side


def handle_sections(b, h):
    centres, radial, side = handle_path(b, h)
    a = np.linspace(0, 2 * np.pi, 16, endpoint=False)
    up = np.array([0, 0, -1])
    sections = []
    for i, c in enumerate(centres):
        tangent = centres[min(i + 1, len(centres) - 1)] - centres[max(i - 1, 0)]
        tangent = tangent / (np.linalg.norm(tangent) + 1e-9)
        n = np.cross(side, tangent)
        sections.append(c + np.outer(np.cos(a) * max(h[1], 3), side) + np.outer(np.sin(a) * max(h[2], 3), n))
    return sections


def draw(rings, view, K, dist, canvas):
    pts = project(np.vstack(rings), view, K, dist)
    n = len(rings[0])
    for i in range(len(rings) - 1):
        hull = cv2.convexHull(pts[i * n:(i + 2) * n].astype(np.float32))
        cv2.fillConvexPoly(canvas, hull.astype(np.int32), 1)


def scores(views, K, dist, b, h=None):
    out = []
    for view in views:
        canvas = np.zeros((SIZE, SIZE), np.uint8)
        draw(body_rings(b), view, K, dist, canvas)
        if h is not None:
            draw(handle_sections(b, h), view, K, dist, canvas)
        a, m = canvas > 0, view[2]
        out.append((a & m).sum() / max((a | m).sum(), 1))
    return np.array(out)


def loss(views, K, dist, b, h=None):
    s = np.sort(scores(views, K, dist, b, h))
    return 1 - s[len(s) // 6:].mean()  # ignore the worst sixth: bad cutouts


def descend(f, x, steps, rounds=60):
    """Coordinate search with shrinking steps; robust to the pixel-sized jumps in the score."""
    x, steps = x.copy(), steps.copy()
    best = f(x)
    for _ in range(rounds):
        for i in range(len(x)):
            for s in (steps[i], -steps[i]):
                y = x.copy()
                y[i] += s
                v = f(y)
                if v < best - 1e-5:
                    x, best = y, v
                    break
            else:
                steps[i] *= 0.7
    return x, best


def centre_of(views, K, dist):
    A, rhs = np.zeros((3, 3)), np.zeros(3)
    for R, t, mask, K in views:
        y, x = np.nonzero(mask)
        ray = cv2.undistortPoints(np.float32([[[x.mean(), y.mean()]]]), K, dist).ravel()
        d = R.T @ np.array([ray[0], ray[1], 1])
        d /= np.linalg.norm(d)
        P = np.eye(3) - np.outer(d, d)
        A += P
        rhs += P @ (-R.T @ t)
    return np.linalg.solve(A, rhs)


def main(poses, masks, outdir):
    views, K, dist = load(poses, masks)
    c = centre_of(views, K, dist)
    b = np.r_[c[0], c[1], 100.0, np.full(len(LEVELS), 42.0)]
    b, l = descend(lambda x: loss(views, K, dist, x), b, np.r_[8, 8, 12, np.full(len(LEVELS), 8.0)])
    print("body only: mean overlap", round(1 - l, 4))

    # Handle: try every direction with a plain C shape, then refine the best.
    shape = [1.5, .82, 17, .80, 25, .65, 26, .45, 16, .28, 0, .22]
    starts = [np.r_[a, 6, 4, shape] for a in np.linspace(-np.pi, np.pi, 36, endpoint=False)]
    h = min(starts, key=lambda x: loss(views, K, dist, b, x))
    hsteps = np.r_[0.15, 2, 1.5, np.tile([4, 0.06], HANDLE_POINTS)]
    for _ in range(2):
        h, l = descend(lambda x: loss(views, K, dist, b, x), h, hsteps, 40)
        b, l = descend(lambda x: loss(views, K, dist, x, h), b, np.r_[2, 2, 3, np.full(len(LEVELS), 2.0)], 30)
        print("with handle: mean overlap", round(1 - l, 4))

    s = scores(views, K, dist, b, h)
    out = Path(outdir)
    ops = {
        "units": "mm on the mat as drawn; scale by measured_line/100",
        "revolve_body": {"axis_xy": b[:2].round(1).tolist(), "height": round(float(b[2]), 1),
                         "profile_height_radius": [[round(float(b[2] * f), 1), round(float(r), 1)]
                                                   for f, r in zip(LEVELS, b[3:])]},
        "sweep_handle": {"angle_deg": round(float(np.degrees(h[0]))), "section_radii": np.maximum(h[1:3], 3).round(1).tolist(),
                         "path_out_from_wall_and_height": [[round(float(o), 1), round(float(u * b[2]), 1)]
                                                           for o, u in np.c_[np.r_[-2, h[5:-2:2], -2], h[4::2]]]},
        "fit": {"views": len(views), "median_overlap": round(float(np.median(s)), 3)},
    }
    (out / "cup_operations.json").write_text(json.dumps(ops, indent=1))
    np.savez(out / "fit.npz", b=b, h=h, scores=s)
    print(json.dumps(ops))


if __name__ == "__main__":
    main(*sys.argv[1:])
