"""Camera tilt from the sheet's outline alone, using only steps a phone page could do. usage: tilt.py WORKDIR"""
import sys

import cv2
import numpy as np

W = sys.argv[1]
p = np.load(W + "/poses.npz")
truth = {int(f): np.degrees(np.arcsin(min(1, abs(cv2.Rodrigues(r)[0][2, 2]))))
         for v, f, r in zip(p["video"], p["frame"], p["rvec"]) if v == 1}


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


def tilt_of(quad, size, focal):
    pts = np.c_[quad - np.array(size) / 2, np.ones(4)]
    line = lambda i, j: np.cross(pts[i], pts[j])
    a = np.cross(line(0, 1), line(3, 2))
    b = np.cross(line(1, 2), line(0, 3))
    normal = np.diag([focal, focal, 1]) @ np.cross(a, b)
    return np.degrees(np.arcsin(abs(normal[2]) / np.linalg.norm(normal)))


cap = cv2.VideoCapture(W + "/v1.mp4")
rows, why, shots, i = [], {}, [], -1
while True:
    ok, im = cap.read()
    if not ok:
        break
    i += 1
    if i not in truth:
        continue
    small = cv2.resize(im[:, :810], (180, 320), interpolation=cv2.INTER_AREA)
    quad, reason = quad_of(small)
    if quad is None:
        why[reason] = why.get(reason, 0) + 1
    rows.append((truth[i], None if quad is None else quad))
    if len(rows) % 26 == 1 and len(shots) < 9:
        pic = cv2.resize(small, (360, 640))
        label = f"true {truth[i]:.0f}"
        if quad is not None:
            cv2.polylines(pic, [(quad * 2).astype(np.int32)], True, (0, 255, 0), 2)
            label += f"  read {tilt_of(quad, (180, 320), 0.77 * 320):.0f}"
        cv2.putText(pic, label, (8, 30), 0, 0.8, (0, 0, 255), 2)
        shots.append(pic)
cv2.imwrite(W + "/tilt4.jpg", np.hstack(shots))

true = np.array([r[0] for r in rows])
print(len(rows), "frames; true tilt", np.percentile(true, [0, 25, 50, 75, 100]).round())
print("no reading:", why)
for focal in (0.61, 0.77):
    read = np.array([np.nan if q is None else tilt_of(q, (180, 320), focal * 320) for _, q in rows])
    smooth = np.array([np.nanmedian(read[max(0, k - 4):k + 1]) if np.isfinite(read[max(0, k - 4):k + 1]).any() else np.nan
                       for k in range(len(read))])
    for name, got in (("each frame", read), ("median of 5", smooth)):
        ok = np.isfinite(got)
        err = np.abs(got - true)[ok]
        print(f"focal {focal} {name:12} reading in {ok.mean():.0%}, error median {np.median(err):.1f}, 90th {np.percentile(err, 90):.1f}")
        for lo, hi in ((0, 35), (35, 50), (50, 90)):
            m = (true >= lo) & (true < hi)
            if m.any():
                e = np.abs(got - true)[m & ok]
                print(f"    true {lo}-{hi}: {m.sum()} frames, reading {ok[m].mean():.0%}" + (f", error {np.median(e):.1f}" if len(e) else ""))
    print("  low/not-low verdict right:", f"{np.mean((read[np.isfinite(read)] < 35) == (true[np.isfinite(read)] < 35)):.0%}")

print("--- focal length learned from the sheet's right angles")
size = np.array((180, 320))
learned, got = [], []
for t, q in rows:
    if q is not None:
        pts = np.c_[q - size / 2, np.ones(4)]
        L = lambda i, j: np.cross(pts[i], pts[j])
        a, b = np.cross(L(0, 1), L(3, 2)), np.cross(L(1, 2), L(0, 3))
        if abs(a[2] * b[2]) > 1e-9:
            f2 = -(a[:2] / a[2]) @ (b[:2] / b[2])
            if (0.45 * 320) ** 2 < f2 < (1.2 * 320) ** 2:
                learned.append(np.sqrt(f2))
    got.append(np.nan if q is None or len(learned) < 5 else tilt_of(q, size, np.median(learned)))
got = np.array(got)
smooth = np.array([np.nanmedian(got[max(0, k - 4):k + 1]) if np.isfinite(got[max(0, k - 4):k + 1]).any() else np.nan for k in range(len(got))])
print("focal / long side", round(float(np.median(learned)) / 320, 2), "from", len(learned), "frames")
ok = np.isfinite(smooth)
for lo, hi in ((0, 45), (45, 90)):
    m = (true >= lo) & (true < hi) & ok
    print(f"true {lo}-{hi}: {m.sum()} of {((true >= lo) & (true < hi)).sum()} read, error median {np.median(np.abs(smooth - true)[m]):.1f}")
for limit in (35, 45):
    low = true < limit
    said = ok & (smooth < limit)
    print(f"below {limit}: {low.sum()} true frames, {(said & low).sum()} recognised, {(said & ~low).sum()} false alarms")
