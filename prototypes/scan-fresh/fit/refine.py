"""Correct each cutout view's camera position until its outline agrees with the model the other views make.
usage: refine.py POSES.npz MASKS.npz OUT_POSES.npz

Rounds of: carve a model (tolerantly, so a wrong view cannot cut much), then for every view move the camera so the
model's outline lands on the cutout's outline, then carve again from the new positions.
"""
import sys

import cv2
import numpy as np

import carve
import fit

ROUNDS = 4
STEPS = 4
FAR = 14.0 * fit.SIZE / 360  # px (14 of 360): outline points further apart than this do not pull
STAY = 0.3  # weight holding a camera near where the page put it (per degree, and per 2 mm)


def outline(mask):
    found = cv2.findContours(mask.astype(np.uint8), cv2.RETR_LIST, cv2.CHAIN_APPROX_NONE)[0]
    return np.concatenate([c.reshape(-1, 2) for c in found if len(c) > 10]).astype(float)


def overlap(verts, tris, view, K, dist):
    a, b = carve.silhouette(verts, tris, view, K, dist) > 0, view[2]
    return (a & b).sum() / (a | b).sum()


def step(verts, tris, view, first, K, dist):
    R, t, mask, Kv = view
    model = carve.silhouette(verts, tris, view, K, dist)
    edge, target = outline(model), outline(mask)
    xy = fit.project(verts, view, K, dist)
    near = np.array([np.argmin(((xy - e) ** 2).sum(1)) for e in edge[::4]])
    edge = edge[::4]
    # Outward direction of the model's outline, from the blurred picture of the model.
    soft = cv2.GaussianBlur(model.astype(np.float32), (0, 0), 2)
    gx, gy = cv2.Sobel(soft, cv2.CV_32F, 1, 0), cv2.Sobel(soft, cv2.CV_32F, 0, 1)
    at = edge.astype(int)
    n = -np.c_[gx[at[:, 1], at[:, 0]], gy[at[:, 1], at[:, 0]]]
    n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-9
    match = target[np.argmin(((edge[:, None] - target[None]) ** 2).sum(2), axis=1)]
    r = ((match - edge) * n).sum(1)
    ok = np.linalg.norm(match - edge, axis=1) < FAR
    rvec = cv2.Rodrigues(R)[0]
    _, jac = cv2.projectPoints(verts[near[ok]], rvec, t, Kv, dist)
    jac = jac[:, :6].reshape(-1, 2, 6)
    J = np.einsum("ij,ijk->ik", n[ok], jac)
    r = r[ok]
    weight = np.minimum(1, 2.0 * fit.SIZE / 360 / (np.abs(r) + 1e-9))  # Huber
    # Hold near the starting pose, in units of one degree turned and 2 mm moved.
    scale = np.r_[[180 / np.pi] * 3, [0.5] * 3]
    drift = np.r_[cv2.Rodrigues(R @ first[0].T)[0].ravel(), t - first[1]] * scale
    pull = STAY * np.sqrt(len(r)) * fit.SIZE / 360
    A = np.vstack([J * np.sqrt(weight)[:, None], np.diag(scale) * pull])
    b = np.r_[r * np.sqrt(weight), -drift * pull]
    move = np.linalg.lstsq(A, b, rcond=None)[0]
    return (cv2.Rodrigues(rvec + move[:3, None])[0], t + move[3:], mask, Kv)


def main(poses, masks, out):
    views, K, dist = fit.load(poses, masks)
    first = [(v[0].copy(), v[1].copy()) for v in views]
    carve.VOXEL = 2.0
    axes, pts = carve.grid()
    for turn in range(ROUNDS):
        verts, tris = carve.build(pts, axes, views, K, dist, 0.15)
        before = [overlap(verts, tris, v, K, dist) for v in views]
        for i in range(len(views)):
            view = views[i]
            for _ in range(STEPS):
                view = step(verts, tris, view, first[i], K, dist)
            if overlap(verts, tris, view, K, dist) > before[i]:
                views[i] = view
        after = [overlap(verts, tris, v, K, dist) for v in views]
        moved = [np.linalg.norm(-v[0].T @ v[1] + f[0].T @ f[1]) for v, f in zip(views, first)]
        print(f"round {turn}: overlap {np.median(before):.3f} -> {np.median(after):.3f}, worst tenth "
              f"{np.percentile(after, 10):.3f}; camera moved median {np.median(moved):.1f} mm, most {max(moved):.1f}",
              flush=True)
    p = dict(np.load(poses))
    for view, n in zip(views, np.load(masks)["index"]):
        p["rvec"][n] = cv2.Rodrigues(view[0])[0].ravel()
        p["tvec"][n] = view[1] / 1000
    np.savez(out, **p)


if __name__ == "__main__":
    main(*sys.argv[1:4])
