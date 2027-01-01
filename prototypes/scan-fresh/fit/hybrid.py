"""Outlines with no neural network: what differs from the empty page, then tidied by colour (GrabCut).

usage: nonet.py WORKDIR VIDEO INDEX_MASKS OUTDIR      (INDEX_MASKS: only its list of frames is used)
"""
import os
import sys
import time

import cv2
import numpy as np

import carve
import fit
import pagelook

W, VIDEO, LIST, OUT = sys.argv[1:5]
S = 720
p = np.load(W + "/poses_tracked.npz")
index = np.load(LIST)["index"]
index = np.array([n for n in index if p["video"][n] == 1])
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


def camera(n):
    K = p["K"][n].copy()
    K[:2] *= S / 1440
    return K, cv2.Rodrigues(p["rvec"][n])[0], p["tvec"][n] * 1000


def largest(mask):
    n, lab, stats, _ = cv2.connectedComponentsWithStats(mask.astype(np.uint8))
    return lab == 1 + np.argmax(stats[1:, 4]) if n > 1 else mask.astype(bool)


# 1. The rough model comes from the network's cut-outs of a few frames.
fit.SIZE = S
ref = cv2.imread(W + "/reference.png")
soft_ref = cv2.GaussianBlur(ref, (0, 0), 1.2)  # (finer than the picture: softened, or its print shimmers)
# the depth model's own outline of a frame, where one was made: it sees parts the rough model lost in the carving
seen_deep = {}
if os.path.exists(W + "/depth/masks.npz"):
    deep = np.load(W + "/depth/masks.npz")
    seen_deep = {int(n): m > 0 for n, m in zip(deep["index"], deep["masks"])}
z = np.load(os.environ.get("ROUGH", W + "/h20/mesh_world.npz"))
verts, tris = z["verts"], z["tris"]
K0 = camera(index[0])[0]


# 2. In every view, settle the edge near the rough model's outline by colour.
def settle(n, verts, tris):
    K, R, t = camera(n)
    model = carve.silhouette(verts, tris, (R, t, None, K), K, dist)
    ys, xs = np.nonzero(model)
    r = max(4, int(0.035 * max(np.ptp(xs), np.ptp(ys))))
    # what the bare page says: where its print still shows nothing stands, where it is covered something does
    flat, page = pagelook.flat_page(soft_ref, K, R, t, dist, S)
    shows, hides, unlike, apart = pagelook.look(frames[n], flat, page)
    shows = cv2.erode(shows.astype(np.uint8), np.ones((3, 3), np.uint8)) > 0
    hides = cv2.morphologyEx(hides.astype(np.uint8), cv2.MORPH_OPEN, np.ones((5, 5), np.uint8)) > 0
    # (a page that has curled or moved since it was filmed bare looks covered all over: then it can only say "bare")
    away = page & (cv2.dilate(model, np.ones((8 * r + 1, 8 * r + 1), np.uint8)) == 0)
    trusted = away.sum() < 500 or hides[away].mean() < 0.06
    more = np.zeros((S, S), bool)
    maybe = np.zeros((S, S), bool)
    if trusted:  # parts the rough model lacks: what covers the page and joins on to it
        pale = cv2.morphologyEx(((apart > 0.12) & ~shows).astype(np.uint8), cv2.MORPH_OPEN, np.ones((5, 5), np.uint8)) > 0
        _, lab = cv2.connectedComponents((hides | pale | (model > 0)).astype(np.uint8))
        joined = np.isin(lab, np.unique(lab[model > 0]))
        more, maybe = joined & hides, joined & pale & ~hides
    if n in seen_deep:
        maybe = maybe | (seen_deep[n] & ~shows & ((apart > 0.08) | ~page))  # (not a shadow it took in)
    ys, xs = np.nonzero(more | maybe | (model > 0))
    x0, y0 = max(xs.min() - 4 * r, 0), max(ys.min() - 4 * r, 0)
    x1, y1 = min(xs.max() + 4 * r, S), min(ys.max() + 4 * r, S)
    disc = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * r + 1, 2 * r + 1))
    core, reach = cv2.erode(model, disc), cv2.dilate(model, disc)
    seed = np.full((S, S), cv2.GC_BGD, np.uint8)
    seed[reach > 0] = cv2.GC_PR_BGD
    # off the sheet the page cannot be asked: colour may take the outline further there
    seed[(cv2.dilate(model, np.ones((6 * r + 1, 6 * r + 1), np.uint8)) > 0) & ~page] = cv2.GC_PR_BGD
    seed[model > 0] = cv2.GC_PR_FGD
    seed[core > 0] = cv2.GC_PR_FGD
    seed[cv2.erode(core, disc) > 0] = cv2.GC_FGD
    # A handle is thinner than the core needs, so colour alone may drop it: hold on to the middle of whatever thin parts
    # the rough model has (what a wide opening removes); their edges are still settled by colour.
    wide = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (4 * r + 1, 4 * r + 1))
    thin = model & (1 - cv2.morphologyEx(model, cv2.MORPH_OPEN, wide))
    spine = cv2.erode(thin, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (r | 1, r | 1)))
    seed[thin > 0] = cv2.GC_PR_FGD
    seed[spine > 0] = cv2.GC_FGD
    seed[maybe] = cv2.GC_PR_FGD  # pale on blank paper: colour decides
    seed[more] = cv2.GC_PR_FGD
    seed[cv2.erode(more.astype(np.uint8), np.ones((5, 5), np.uint8)) > 0] = cv2.GC_FGD
    seed[shows] = cv2.GC_BGD
    piece = seed[y0:y1, x0:x1].copy()
    cv2.grabCut(frames[n][y0:y1, x0:x1], piece, None, np.zeros((1, 65)), np.zeros((1, 65)), 3, cv2.GC_INIT_WITH_MASK)
    mask = np.zeros((S, S), np.uint8)
    mask[y0:y1, x0:x1] = (piece == cv2.GC_FGD) | (piece == cv2.GC_PR_FGD)
    mask[shows] = 0
    # a hole in an outline is real only if the page comes through it: one where the page is covered, or looks unlike
    # itself, is the object (a dish's pale floor, a patch the colours got wrong)
    n_holes, holes = cv2.connectedComponents((1 - largest(mask).astype(np.uint8)), connectivity=4)
    outside = np.unique(np.r_[holes[0], holes[-1], holes[:, 0], holes[:, -1]])
    for k in range(1, n_holes):
        if k in outside:
            continue
        hole = holes == k
        if shows[hole].mean() < 0.2 and (np.median(unlike[hole]) > 0.1 or hides[hole].mean() > 0.35):
            mask[hole] = 1
    return largest(mask).astype(np.uint8)


t = time.time()
cv2.setNumThreads(1)  # GrabCut is fastest left alone; running several at once made it five times slower
masks = np.array([settle(n, verts, tris) for n in index])
print(f"{len(index)} outlines in {time.time() - t:.0f} s ({(time.time() - t) / len(index):.2f} s each)", flush=True)
np.savez_compressed(OUT + "/masks.npz", masks=masks, index=index)
print(f"outlines total {time.time() - start:.0f} s")
