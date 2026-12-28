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


def centre(n):
    K, R, t = camera(n)
    return -R.T @ t


bearing = {n: np.degrees(np.arctan2(*(centre(n)[[1, 0]] - [148, 105]))) for n in index}
elev = {n: np.degrees(np.arcsin(-centre(n)[2] / np.linalg.norm(centre(n) - [105, 148, 0]))) for n in index}
cache, grid_u = {}, None


def straight_of():
    global grid_u
    if grid_u is None:
        K = camera(index[0])[0]
        grid_u = cv2.undistortPoints(pixels, K, dist, P=K).reshape(S, S, 2)
    return grid_u


def others(n, count=8):
    """Frames from a similar height, turned well away from this one."""
    turn = lambda m: abs((bearing[m] - bearing[n] + 180) % 360 - 180)
    picked = []
    for wanted in (35, 60, 90, 130, 180, 45, 75, 110):
        best = min((m for m in index if m != n and m not in picked),
                   key=lambda m: abs(turn(m) - wanted) + abs(elev[m] - elev[n]))
        picked.append(best)
    return picked[:count]


def differs(n):
    """Pixels on the page that change when other frames are laid over this one along the page: things with height."""
    if n in cache:
        return cache[n]
    K, R, t = camera(n)
    to_page = np.linalg.inv(K @ np.c_[R[:, 0], R[:, 1], t])
    on_page = cv2.perspectiveTransform(straight_of().reshape(1, -1, 2), to_page).reshape(S, S, 2)
    page = (on_page[..., 0] > 2) & (on_page[..., 0] < 208) & (on_page[..., 1] > 2) & (on_page[..., 1] < 295)
    mine = np.log(cv2.GaussianBlur(frames[n], (0, 0), 2) + 8.0)
    u, v = xx / S - 0.5, yy / S - 0.5
    basis = np.stack([np.ones_like(u), u, v, u * u, u * v, v * v], -1)
    flat_points = np.c_[on_page.reshape(-1, 2), np.zeros(S * S)].astype(np.float64)
    all_d = []
    for m in others(n):
        K2, R2, t2 = camera(m)
        there = cv2.projectPoints(flat_points, cv2.Rodrigues(R2)[0], t2, K2, dist)[0].reshape(S, S, 2).astype(np.float32)
        warped = cv2.remap(frames[m], there[..., 0], there[..., 1], cv2.INTER_LINEAR)
        seen = page & (there[..., 0] >= 0) & (there[..., 0] < 404) & (there[..., 1] >= 0) & (there[..., 1] < S - 1)
        if seen.sum() < 2000:
            continue
        r = mine - np.log(cv2.GaussianBlur(warped, (0, 0), 2) + 8.0)
        A, y = basis[seen][::23], r[seen][::23]
        weight = np.ones(len(A))
        for _ in range(5):
            coef = np.linalg.lstsq(A * weight[:, None], y * weight[:, None], rcond=None)[0]
            weight = 1 / (1 + (np.linalg.norm(A @ coef - y, axis=1) / 0.12) ** 4)
        d = np.linalg.norm(r - basis @ coef, axis=2).astype(np.float32)
        d[~seen] = np.nan
        all_d.append(d)
    with np.errstate(all="ignore"):
        d = np.nanpercentile(np.array(all_d), 30, axis=0)
    d = cv2.GaussianBlur(np.nan_to_num(d).astype(np.float32), (0, 0), 3)
    cache[n] = ((d > 0.2) & page, page, centre(n))
    return cache[n]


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
