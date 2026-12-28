"""Outlines with no neural network: what differs from the empty page, then tidied by colour (GrabCut).

usage: nonet.py WORKDIR VIDEO INDEX_MASKS OUTDIR      (INDEX_MASKS: only its list of frames is used)
"""
import sys
import time

import cv2
import numpy as np

import carve
import fit

W, VIDEO, LIST, OUT = sys.argv[1:5]
S = 720
p = np.load(W + "/poses_tracked.npz")
index = np.load(LIST)["index"]
index = np.array([n for n in index if p["video"][n] == 1])
ref = cv2.imread(W + "/reference.png")
PX = 5.0
start = time.time()

wanted = {int(p["frame"][n]): n for n in index}
cap, frames, i = cv2.VideoCapture(VIDEO), {}, -1
while True:
    ok, im = cap.read()
    if not ok:
        break
    i += 1
    if i in wanted:
        frames[wanted[i]] = cv2.resize(im, (S, S), interpolation=cv2.INTER_AREA)
print(f"read frames {time.time() - start:.0f} s", flush=True)

dist = p["dist"]
yy, xx = np.mgrid[0:S, 0:S].astype(np.float32)
pixels = np.stack([xx.ravel(), yy.ravel()], 1).reshape(-1, 1, 2)


def camera(n):
    K = p["K"][n].copy()
    K[:2] *= S / 1440
    return K, cv2.Rodrigues(p["rvec"][n])[0], p["tvec"][n] * 1000


def differs(n):
    """Pixels on the page that do not look like the empty page, and where the page is."""
    K, R, t = camera(n)
    H = K @ np.c_[R[:, 0], R[:, 1], t] @ np.diag([1 / PX, 1 / PX, 1])
    # for each pixel of the real (bent) picture, where it falls in a straight one
    straight = cv2.undistortPoints(pixels, K, dist, P=K).reshape(S, S, 2)
    to_ref = cv2.perspectiveTransform(straight.reshape(1, -1, 2), np.linalg.inv(H)).reshape(S, S, 2)
    flat = cv2.remap(ref, to_ref[..., 0], to_ref[..., 1], cv2.INTER_LINEAR)
    page = cv2.remap(np.full(ref.shape[:2], 255, np.uint8), to_ref[..., 0], to_ref[..., 1], cv2.INTER_NEAREST) > 0
    page = cv2.erode(page.astype(np.uint8), np.ones((5, 5), np.uint8)) > 0
    # how the light differs between the two shots: a smooth surface over the page, fitted ignoring what stands on it
    r = np.log(cv2.GaussianBlur(frames[n], (0, 0), 2) + 8.0) - np.log(cv2.GaussianBlur(flat, (0, 0), 2) + 8.0)
    u, v = xx / S - 0.5, yy / S - 0.5
    basis = np.stack([np.ones_like(u), u, v, u * u, u * v, v * v, u ** 3, v ** 3, u * u * v, u * v * v], -1)
    A, y = basis[page][::11], r[page][::11]
    weight = np.ones(len(A))
    for _ in range(8):
        coef = np.linalg.lstsq(A * weight[:, None], y * weight[:, None], rcond=None)[0]
        err = np.linalg.norm(A @ coef - y, axis=1)
        weight = 1 / (1 + (err / 0.12) ** 4)
    d = cv2.GaussianBlur(np.linalg.norm(r - basis @ coef, axis=2).astype(np.float32), (0, 0), 3)
    return (d > 0.22) & page, page, -R.T @ t


def largest(mask):
    n, lab, stats, _ = cv2.connectedComponentsWithStats(mask.astype(np.uint8))
    return lab == 1 + np.argmax(stats[1:, 4]) if n > 1 else mask.astype(bool)


# 1. A rough model from the views that see the whole object against the page.
rough_views = []
for n in index:
    diff, page, eye = differs(n)
    height = np.degrees(np.arcsin(-eye[2] / np.linalg.norm(eye - [105, 148, 0])))
    if height < 40 or page.sum() < 5000:
        continue
    blob = cv2.morphologyEx(diff.astype(np.uint8), cv2.MORPH_CLOSE, np.ones((15, 15), np.uint8))
    blob = cv2.morphologyEx(blob, cv2.MORPH_OPEN, np.ones((9, 9), np.uint8))
    holes = np.zeros((S, S), np.uint8)
    cv2.drawContours(holes, cv2.findContours(blob, 0, 2)[0], -1, 1, -1)
    K, R, t = camera(n)
    rough_views.append((R, t, holes > 0, K))
print(f"{len(rough_views)} high views used for the rough model ({time.time() - start:.0f} s)", flush=True)
assert len(rough_views) >= 12, "too few views of the whole object against the page"
fit.SIZE = S
K0 = rough_views[0][3]
_, pts0 = None, None
axes, pts = carve.around(rough_views, K0, dist, 0.25)
verts, tris = carve.build(pts, axes, rough_views, K0, dist, 0.25)
print(f"rough model {np.ptp(verts, axis=0).round()} mm ({time.time() - start:.0f} s)", flush=True)


# 2. In every view, settle the edge near the rough model's outline by colour.
def settle(n, verts, tris):
    K, R, t = camera(n)
    diff, page, _ = differs(n)
    model = carve.silhouette(verts, tris, (R, t, None, K), K, dist)
    ys, xs = np.nonzero(model)
    r = max(4, int(0.06 * max(np.ptp(xs), np.ptp(ys))))
    x0, y0 = max(xs.min() - 4 * r, 0), max(ys.min() - 4 * r, 0)
    x1, y1 = min(xs.max() + 4 * r, S), min(ys.max() + 4 * r, S)
    disc = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * r + 1, 2 * r + 1))
    core, reach = cv2.erode(model, disc), cv2.dilate(model, disc)
    seed = np.full((S, S), cv2.GC_BGD, np.uint8)
    seed[reach > 0] = cv2.GC_PR_BGD
    seed[model > 0] = cv2.GC_PR_FGD
    seed[(model == 0) & (reach > 0) & diff] = cv2.GC_PR_FGD
    seed[(model > 0) & page & ~diff & (core == 0)] = cv2.GC_PR_BGD
    seed[core > 0] = cv2.GC_PR_FGD
    seed[cv2.erode(core, disc, iterations=2) > 0] = cv2.GC_FGD
    seed[page & ~diff & (seed != cv2.GC_FGD) & (model > 0)] = cv2.GC_PR_BGD
    piece = seed[y0:y1, x0:x1].copy()
    cv2.grabCut(frames[n][y0:y1, x0:x1], piece, None, np.zeros((1, 65)), np.zeros((1, 65)), 3, cv2.GC_INIT_WITH_MASK)
    mask = np.zeros((S, S), np.uint8)
    mask[y0:y1, x0:x1] = (piece == cv2.GC_FGD) | (piece == cv2.GC_PR_FGD)
    return largest(mask).astype(np.uint8)


t = time.time()
masks = np.array([settle(n, verts, tris) for n in index])
again = []
for n, m in zip(index, masks):
    K, R, t2 = camera(n)
    again.append((R, t2, m > 0, K))
axes, pts = carve.around(again, K0, dist, 0.15)
verts, tris = carve.build(pts, axes, again, K0, dist, 0.15)
masks = np.array([settle(n, verts, tris) for n in index])
print(f"{len(index)} outlines in {time.time() - t:.0f} s ({(time.time() - t) / len(index):.2f} s each)", flush=True)
np.savez_compressed(OUT + "/masks.npz", masks=masks, index=index)
print(f"outlines total {time.time() - start:.0f} s")
