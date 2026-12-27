"""Camera tilt by following the sheet's printed marks, anchored on the bare-page shot. usage: marks.py WORKDIR

Small frames and only steps a phone page could do: corner points, pyramid optical flow, a homography with outlier
rejection. Scored against the camera positions the full processing found.
"""
import sys
import time

import cv2
import numpy as np

W = sys.argv[1]
SIZE = (270, 480)
p = np.load(W + "/poses.npz")
truth = {int(f): np.degrees(np.arcsin(min(1, abs(cv2.Rodrigues(r)[0][2, 2]))))
         for v, f, r in zip(p["video"], p["frame"], p["rvec"]) if v == 1}
A4 = np.float32([[0, 0], [210, 0], [210, 297], [0, 297]])
PX = 2.0  # reference picture pixels per mm
LK = dict(winSize=(21, 21), maxLevel=3)


def quad_of(small):
    soft = cv2.GaussianBlur(small, (3, 3), 0).astype(int)
    # Paper is neutral or bluish; wood is orange.
    mask = ((soft[..., 0] - soft[..., 2] > -8) & (soft.max(-1) > 110)).astype(np.uint8)
    mask = cv2.morphologyEx(mask, cv2.MORPH_OPEN, np.ones((3, 3)))
    mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, np.ones((7, 7)))
    found = cv2.findContours(mask, 0, 2)[0]
    if not found:
        return None, "no sheet"
    hull = cv2.convexHull(max(found, key=cv2.contourArea))
    if cv2.contourArea(hull) < 0.05 * mask.size:
        return None, "too small"
    poly = cv2.approxPolyDP(hull, 0.008 * cv2.arcLength(hull, True), True).reshape(-1, 2).astype(float)
    h, w = mask.shape
    edges = []
    for k in range(len(poly)):
        a, b = poly[k], poly[(k + 1) % len(poly)]
        # A side lying along the frame's border is where the picture ends, not the sheet.
        border = any((abs(a[d] - at) < 3 and abs(b[d] - at) < 3) for d, at in ((0, 0), (0, w - 1), (1, 0), (1, h - 1)))
        if not border:
            edges.append((np.linalg.norm(b - a), k, a, b))
    edges = sorted(sorted(edges, key=lambda e: -e[0])[:4], key=lambda e: e[1])
    if len(edges) < 4 or edges[-1][0] < 0.12 * w:
        return None, "not four edges"
    lines = [np.cross(np.r_[a, 1], np.r_[b, 1]) for _, _, a, b in edges]
    corners = [np.cross(lines[k - 1], lines[k]) for k in range(4)]
    if any(abs(c[2]) < 1e-9 for c in corners):
        return None, "edges do not meet"
    quad = np.array([c[:2] / c[2] for c in corners])
    # Sides that are not the sheet's own give a shape far from a rectangle seen in perspective.
    if np.abs(quad - [w / 2, h / 2]).max() > 2 * h or not cv2.isContourConvex(quad.astype(np.float32)):
        return None, "not a rectangle"
    for k in (0, 1):
        u, v = quad[k + 1] - quad[k], quad[(k + 3) % 4] - quad[k + 2]
        if np.degrees(np.arccos(min(1, abs(u @ v) / np.linalg.norm(u) / np.linalg.norm(v)))) > 40:
            return None, "not a rectangle"
    return quad, ""



def frames(path):
    cap = cv2.VideoCapture(path)
    while True:
        ok, im = cap.read()
        if not ok:
            return
        yield cv2.cvtColor(cv2.resize(im[:, :810], SIZE, interpolation=cv2.INTER_AREA), cv2.COLOR_BGR2GRAY), im


def flow(a, b, pts):
    nxt, ok, _ = cv2.calcOpticalFlowPyrLK(a, b, pts, None, **LK)
    back, ok2, _ = cv2.calcOpticalFlowPyrLK(b, a, nxt, None, **LK)
    good = (ok.ravel() == 1) & (ok2.ravel() == 1) & (np.linalg.norm((back - pts).reshape(-1, 2), axis=1) < 1.0)
    return nxt.reshape(-1, 2), good


def align(ref, grey, guess):
    """Page mm -> frame, refined against the bare page drawn where `guess` says it is."""
    warped = cv2.warpPerspective(ref, guess @ np.diag([1 / PX, 1 / PX, 1]), SIZE)
    pts = cv2.goodFeaturesToTrack(warped, 250, 0.01, 4)
    if pts is None or len(pts) < 12:
        return None, 0
    nxt, good = flow(warped, grey, pts)
    if good.sum() < 12:
        return None, 0
    obj = cv2.perspectiveTransform(pts[good].reshape(1, -1, 2), np.linalg.inv(guess))[0]
    H, inl = cv2.findHomography(obj, nxt[good], cv2.RANSAC, 2.0)
    if H is None or inl.sum() < 12 or inl.mean() < 0.35:
        return None, 0
    return H, int(inl.sum())


def follow(prev, grey, H):
    """Where the page went since the last frame."""
    mask = np.zeros(prev.shape, np.uint8)
    cv2.fillConvexPoly(mask, cv2.perspectiveTransform(A4[None], H)[0].astype(np.int32), 255)
    pts = cv2.goodFeaturesToTrack(prev, 200, 0.01, 4, mask=mask)
    if pts is None or len(pts) < 12:
        return H
    nxt, good = flow(prev, grey, pts)
    if good.sum() < 12:
        return H
    move, _ = cv2.findHomography(pts.reshape(-1, 2)[good], nxt[good], cv2.RANSAC, 2.0)
    return H if move is None else move @ H


def focal_from(H):
    h = np.array([[1, 0, -SIZE[0] / 2], [0, 1, -SIZE[1] / 2], [0, 0, 1]]) @ H
    d = h[2, 0] * h[2, 1]
    f2 = -(h[0, 0] * h[0, 1] + h[1, 0] * h[1, 1]) / d if abs(d) > 1e-12 else -1
    return np.sqrt(f2) if (0.4 * SIZE[1]) ** 2 < f2 < (1.2 * SIZE[1]) ** 2 else None


def tilt_of(H, f):
    m = np.diag([1 / f, 1 / f, 1]) @ np.array([[1, 0, -SIZE[0] / 2], [0, 1, -SIZE[1] / 2], [0, 0, 1]]) @ H
    n = np.cross(m[:, 0], m[:, 1])
    return np.degrees(np.arcsin(abs(n[2]) / np.linalg.norm(n)))


# The reference: the bare page laid flat.
ref = None
for grey, im in frames(W + "/v0.mp4"):
    q, _ = quad_of(cv2.resize(im[:, :810], (180, 320), interpolation=cv2.INTER_AREA))
    if q is None:
        continue
    q = (q * 1.5).astype(np.float32)
    q = np.roll(q[np.argsort(np.arctan2(*(q - q.mean(0)).T[::-1]))], 0, axis=0)
    q = np.roll(q, -int(np.argmin(q.sum(1))), axis=0)
    ref = cv2.warpPerspective(grey, cv2.getPerspectiveTransform(q, A4 * PX), (int(210 * PX), int(297 * PX)))
    break
cv2.imwrite(W + "/marks_ref.png", ref)

# Finding the page again from any patch of its print: corner marks described by bit tests (ORB, simple enough for a
# phone), taken from the bare page seen flat and squeezed as from lower down.
orb = cv2.ORB_create(1500, fastThreshold=8)
marks, described = [], []
big = cv2.resize(ref, None, fx=1, fy=1)
for squeeze in (1.0, 0.7, 0.45, 0.3):
    for turn in range(0, 360, 90 if squeeze == 1.0 else 45):
        h, w = big.shape
        R = cv2.getRotationMatrix2D((w / 2, h / 2), turn, 1)
        c, sn = abs(R[0, 0]), abs(R[0, 1])
        size = (int(h * sn + w * c), int(h * c + w * sn))
        R[:, 2] += [size[0] / 2 - w / 2, size[1] / 2 - h / 2]
        view = cv2.resize(cv2.GaussianBlur(cv2.warpAffine(big, R, size), (3, 3), 0), None, fx=0.7, fy=0.7 * squeeze)
        kp, d = orb.detectAndCompute(view, None)
        if d is None:
            continue
        back = np.array([k.pt for k in kp]) / [0.7, 0.7 * squeeze]
        marks.append(cv2.transform(back[None], cv2.invertAffineTransform(R))[0] / PX)
        described.append(d)
marks, described = np.float32(np.concatenate(marks)), np.concatenate(described)


def relocate(grey):
    big_grey = cv2.resize(grey, None, fx=1.5, fy=1.5)
    kp, d = orb.detectAndCompute(big_grey, None)
    if d is None:
        return None
    pairs = cv2.BFMatcher(cv2.NORM_HAMMING).knnMatch(d, described, k=2)
    good = [m[0] for m in pairs if len(m) == 2 and m[0].distance < 0.9 * m[1].distance and m[0].distance < 70]
    if len(good) < 12:
        return None
    src = np.float32([marks[m.trainIdx] for m in good])
    dst = np.float32([kp[m.queryIdx].pt for m in good]) / 1.5
    H, inl = cv2.findHomography(src, dst, cv2.RANSAC, 3.0)
    if H is None or inl.sum() < 10:
        return None
    H, n = align(ref, grey, H)
    return H if n >= 20 else None


H, prev, focals, got, lost, i, spent = None, None, [], {}, 0, -1, []
for grey, im in frames(W + "/v1.mp4"):
    i += 1
    start = time.time()
    if H is None:
        H = relocate(grey)
        lost = 0
    if H is None:
        # Find the page: its outline gives four guesses (which corner is which); keep the one the print agrees with.
        q, _ = quad_of(cv2.resize(im[:, :810], (180, 320), interpolation=cv2.INTER_AREA))
        if q is not None:
            q = (q * 1.5).astype(np.float32)
            q = q[np.argsort(np.arctan2(*(q - q.mean(0)).T[::-1]))]
            tries = [align(ref, grey, cv2.getPerspectiveTransform(A4, np.roll(q, k, axis=0))) for k in range(4)]
            best = max(tries, key=lambda t: t[1])
            if best[1] >= 30:
                H = best[0]
    elif lost >= 0 and prev is not None and i > 0:
        guess = follow(prev, grey, H)
        refined, n = align(ref, grey, guess)
        if refined is not None:
            H, lost = refined, 0
        else:
            H, lost = guess, lost + 1
            if lost > 15:
                H = None
    prev = grey
    spent.append(time.time() - start)
    if H is not None and lost == 0:
        f = focal_from(H)
        if f:
            focals.append(f)
        got[i] = tilt_of(H, np.median(focals[-300:]) if len(focals) >= 5 else 0.6 * SIZE[1])

n = i + 1
print(f"frames {n}, page followed in {len(got) / n:.0%}; focal/long side {np.median(focals) / SIZE[1]:.2f}; {1000 * np.median(spent):.0f} ms a frame here")
keys = [k for k in truth if k in got]
true, read = np.array([truth[k] for k in keys]), np.array([got[k] for k in keys])
print(f"scored frames {len(keys)} of {len(truth)}")
for lo, hi in ((0, 35), (35, 45), (45, 90)):
    all_ = sum(lo <= t < hi for t in truth.values())
    m = (true >= lo) & (true < hi)
    print(f"true {lo}-{hi}: read {m.sum()} of {all_}" + (f", error median {np.median(np.abs(read - true)[m]):.1f}, 90th {np.percentile(np.abs(read - true)[m], 90):.1f}" if m.any() else ""))
for limit in (35, 45):
    low, said = true < limit, read < limit
    print(f"below {limit}: {sum(t < limit for t in truth.values())} true, {(low & said).sum()} recognised, {(said & ~low).sum()} false alarms")

print("timeline (per 40 frames): followed share, true tilt")
for a in range(0, n, 40):
    keys = [k for k in truth if a <= k < a + 40]
    print(a, f"{sum(k in got for k in range(a, min(a + 40, n))) / 40:.0%}", round(float(np.median([truth[k] for k in keys]))) if keys else "-", end=" | ")
