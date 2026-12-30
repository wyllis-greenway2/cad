"""Camera positions for frames the page finder missed, by following the page from frames it did find.
usage: track.py WORKDIR VIDEO_NUMBER

Each frame: predict where the page went (optical flow), draw the bare page there, and measure what is left over.
This keeps working nearly edge-on, where matching against the flat page fails. Writes poses_tracked.npz.
"""
import os
import sys
from concurrent.futures import ThreadPoolExecutor

import cv2
import numpy as np

W, V = sys.argv[1], int(sys.argv[2])
HALF = 0.5          # tracking is done at 720 px
PAGE_PX = 2.5       # reference pixels per mm while tracking
LK = dict(winSize=(21, 21), maxLevel=3, criteria=(3, 30, 0.01))

p = dict(np.load(W + "/poses.npz"))
dist = p["dist"]
K = p["K"][p["video"] == V][0]
Kh = np.diag([HALF, HALF, 1]) @ K
ref = cv2.cvtColor(cv2.imread(W + "/reference.png"), cv2.COLOR_BGR2GRAY)
ref = cv2.resize(ref, None, fx=PAGE_PX / 5, fy=PAGE_PX / 5, interpolation=cv2.INTER_AREA)
page = np.float32([[0, 0], [ref.shape[1], 0], [ref.shape[1], ref.shape[0]], [0, ref.shape[0]]]) / PAGE_PX

cap = cv2.VideoCapture(f"{W}/v{V}.mp4")
maps = cv2.initUndistortRectifyMap(Kh, dist, None, Kh, (720, 720), cv2.CV_32FC1)
greys = []
while True:
    ok, im = cap.read()
    if not ok:
        break
    small = cv2.cvtColor(cv2.resize(im, (720, 720), interpolation=cv2.INTER_AREA), cv2.COLOR_BGR2GRAY)
    greys.append(cv2.remap(small, *maps, cv2.INTER_LINEAR))


def local(g):
    """Brightness and contrast evened out: the bare page was filmed in other light than the object."""
    f = g.astype(np.float32)
    mean = cv2.GaussianBlur(f, (0, 0), 8)
    sd = np.sqrt(cv2.GaussianBlur((f - mean) ** 2, (0, 0), 8))
    return np.clip(128 + 45 * (f - mean) / (sd + 8), 0, 255).astype(np.uint8)


class Even(dict):
    """The evened-out picture of a frame, made when first asked for."""
    def __missing__(self, i):
        self[i] = local(greys[i])
        return self[i]


even = Even()
EVERY = max(3, len(greys) // 250)  # about 250 positions are enough, however long the video


def homography(rv, tv_mm):
    R = cv2.Rodrigues(rv)[0]
    return Kh @ np.c_[R[:, 0], R[:, 1], tv_mm]


def flow(a, b, pts, start=None):
    flags = 0 if start is None else cv2.OPTFLOW_USE_INITIAL_FLOW
    nxt, ok, _ = cv2.calcOpticalFlowPyrLK(a, b, pts, None if start is None else start.copy(), flags=flags, **LK)
    back, ok2, _ = cv2.calcOpticalFlowPyrLK(b, a, nxt, None, **LK)
    good = (ok.ravel() == 1) & (ok2.ravel() == 1) & (np.linalg.norm((back - pts).reshape(-1, 2), axis=1) < 1.0)
    return nxt, good


def follow(a, b, H):
    mask = np.zeros(a.shape, np.uint8)
    quad = cv2.perspectiveTransform(page[None], H)[0]
    cv2.fillConvexPoly(mask, quad.astype(np.int32), 255)
    pts = cv2.goodFeaturesToTrack(a, 400, 0.005, 5, mask=mask)
    if pts is None or len(pts) < 20:
        return None
    nxt, good = flow(a, b, pts)
    if good.sum() < 20:
        return None
    move, inl = cv2.findHomography(pts[good], nxt[good], cv2.RANSAC, 1.5)
    return None if move is None or inl.sum() < 20 else move @ H


def align(grey, H):
    """Position of the camera from the bare page drawn where H says it is; None if it does not fit."""
    for _ in range(2):
        to_img = H @ np.diag([1 / PAGE_PX, 1 / PAGE_PX, 1])
        warped = cv2.warpPerspective(ref, to_img, (720, 720), flags=cv2.INTER_LINEAR)
        inside = cv2.warpPerspective(np.full(ref.shape, 255, np.uint8), to_img, (720, 720))
        pts = cv2.goodFeaturesToTrack(warped, 500, 0.005, 5, mask=cv2.erode(inside, np.ones((5, 5))))
        if pts is None or len(pts) < 30:
            return None
        nxt, good = flow(local(warped), grey, pts, pts)
        if good.sum() < 30:
            return None
        obj = cv2.perspectiveTransform(pts[good], np.linalg.inv(H)).reshape(-1, 2)
        img = nxt[good].reshape(-1, 2)
        H2, inl = cv2.findHomography(obj, img, cv2.RANSAC, 1.5)
        if H2 is None or inl.sum() < 30:
            return None
        H = H2
    inl = inl.ravel() > 0
    o3 = np.c_[obj[inl], np.zeros(inl.sum())].astype(np.float64)
    x = img[inl].astype(np.float64)
    ok, rv, tv = cv2.solvePnP(o3, x, Kh, None, flags=cv2.SOLVEPNP_IPPE)
    if not ok:
        return None
    rv, tv = cv2.solvePnPRefineLM(o3, x, Kh, None, rv, tv)
    err = np.median(np.linalg.norm(cv2.projectPoints(o3, rv, tv, Kh, None)[0].reshape(-1, 2) - x, axis=1))
    # the print must be spread out, or the pose is free to swing
    spread = np.sqrt(max(np.linalg.eigvalsh(np.cov(o3[:, :2].T))[0], 0))
    if err > 1.5 or spread < 15:
        return None
    return rv, tv, float(err) / HALF, int(inl.sum()), H


anchors = {int(f): (r, t * 1000) for v, f, r, t in zip(p["video"], p["frame"], p["rvec"], p["tvec"]) if v == V}
best = {}


def stretch(frames, H, prev):
    """Follows the page through `frames`, the first of which is a recognised one (or nothing is known until one is)."""
    got_here, lost = {}, 0
    for i in frames:
        if i in best:  # the first pass found it: take the page from there
            H, lost, prev = best[i][4], 0, greys[i]
            continue
        if i in anchors:
            H, lost = homography(*anchors[i]), 0
        elif H is not None:
            H = follow(prev, greys[i], H)
        prev = greys[i]
        if H is None:
            continue
        if i % EVERY == 0 or i in anchors:
            got = align(even[i], H)
            if got is None:
                lost += 1
                if lost > 20:
                    H = None
                continue
            lost = 0
            H = got[4]
            got_here[i] = got
    return got_here


# Each recognised frame starts afresh, so the stretches between them do not depend on one another and are followed side
# by side on all the processor's cores, with the same result as one after another.
cv2.setNumThreads(1)
with ThreadPoolExecutor(os.cpu_count()) as pool:
    for direction in (1, -1):
        stretches = [[]]
        for i in range(len(greys))[::direction]:
            if i in anchors:
                stretches.append([])
            stretches[-1].append(i)
        for got in list(pool.map(lambda frames: stretch(frames, None, None), [f for f in stretches if f])):
            best.update(got)
        print("pass", direction, "positions so far", len(best), flush=True)
cv2.setNumThreads(-1)

keep = sorted(best)
old = p["video"] != V
out = {
    "K": np.concatenate([p["K"][old], np.repeat(K[None], len(keep), 0)]),
    "dist": dist,
    "video": np.r_[p["video"][old], np.full(len(keep), V)],
    "frame": np.r_[p["frame"][old], keep],
    "rvec": np.concatenate([p["rvec"][old], [best[i][0].ravel() for i in keep]]),
    "tvec": np.concatenate([p["tvec"][old], [best[i][1].ravel() / 1000 for i in keep]]),
}
np.savez(W + "/poses_tracked.npz", **out)
errs = [best[i][2] for i in keep]
print(f"{len(keep)} positions (was {len(anchors)}), median error px {np.median(errs):.2f}")
both = [np.linalg.norm(-cv2.Rodrigues(best[i][0])[0].T @ best[i][1].ravel() + cv2.Rodrigues(anchors[i][0])[0].T @ anchors[i][1])
        for i in keep if i in anchors]
print(f"against the old positions on {len(both)} shared frames: median {np.median(both):.1f} mm apart")
