"""Is the scanner's page the right size?

The scanner's cameras are found from the page: it takes four corners of the sheet in one picture of the bare-page
video and calls the short side 210 mm. If those corners sit a little inside the real sheet, its whole world is a
little large, and everything built with its cameras with it. This looks the sheet's real edges up in the bare-page
pictures WITH the scanner's own cameras: along each edge of the page as the scanner has it, the brightness is read
across the edge (in page millimetres) and the step from paper to table is found.
"""
import os
import re

import cv2
import numpy as np

WIDE = 210.0  # mm: the short side of the sheet, as the scanner takes it
REACH, STEP = 9.0, 0.2  # mm looked at each side of the edge, and the step between readings


def long_side(work):
    """The sheet's long side in the scanner's mm, from the shape it logged (`sheet shape R`); A4 where it logged none."""
    ratio = 297 / 210
    try:
        with open(os.path.join(work, "log.txt"), encoding="utf-8", errors="replace") as f:
            # (the last: a scan finds its page more than once, and its final cameras are the last finding's)
            found = re.findall(r"(?m)^sheet shape ([\d.]+)", f.read())
        if found and 1.0 <= float(found[-1]) <= 2.0:
            ratio = float(found[-1])
    except (OSError, ValueError):
        pass
    return WIDE * ratio


def edge_offsets(grey, K, dist, rvec, tvec, W, H):
    """How far outside the scanner's page each real edge of the sheet lies (mm, in the page plane), for the four
    edges x = 0, x = W, y = 0, y = H; NaN where no clear step was found."""
    d = np.arange(-REACH, REACH + 1e-9, STEP)
    out = []
    smooth = cv2.GaussianBlur(grey, (0, 0), 1.2).astype(np.float32)
    for a, b, n in (((0, 0), (0, H), (-1, 0)), ((W, 0), (W, H), (1, 0)), ((0, 0), (W, 0), (0, -1)), ((0, H), (W, H), (0, 1))):
        a, b, n = np.array(a, float), np.array(b, float), np.array(n, float)
        found = []
        for t in np.linspace(0.1, 0.9, 33):
            base = a + t * (b - a)
            pts = np.c_[base + d[:, None] * n, np.zeros(len(d))]
            xy = cv2.projectPoints(pts, rvec, tvec, K, dist)[0].reshape(-1, 2).astype(np.float32)
            if np.any(xy < 4) or np.any(xy > np.array(grey.shape[::-1]) - 5):
                continue
            g = cv2.remap(smooth, xy[None, :, 0], xy[None, :, 1], cv2.INTER_LINEAR).ravel()
            # paper is brighter than what lies round it: the steepest fall going outward
            k = np.ones(5) / 5
            slope = np.gradient(np.convolve(g, k, mode="same"))
            slope[:4] = slope[-4:] = 0
            i = int(slope.argmin())
            if slope[i] > -2.0:  # under 10 grey levels per mm: no edge here
                continue
            if 0 < i < len(d) - 1:  # the lowest point of the slope, between readings
                left, mid, right = slope[i - 1], slope[i], slope[i + 1]
                denom = left - 2 * mid + right
                i = i + (0.5 * (left - right) / denom if abs(denom) > 1e-9 else 0.0)
            found.append(d[0] + i * STEP)
        out.append(float(np.median(found)) if len(found) >= 10 else np.nan)
    return out


def estimate(work):
    """The factor that brings scanner millimetres to real ones, or None where the sheet's edges cannot be read."""
    p = np.load(os.path.join(work, "poses_tracked.npz"))
    frames = {int(p["frame"][n]): n for n in np.nonzero(p["video"] == 0)[0]}
    cap = cv2.VideoCapture(os.path.join(work, "v0.mp4"))
    H = long_side(work)
    offs, i = [], -1
    while True:
        ok, im = cap.read()
        if not ok:
            break
        i += 1
        if i not in frames:
            continue
        n = frames[i]
        grey = cv2.cvtColor(im, cv2.COLOR_BGR2GRAY)
        offs.append(edge_offsets(grey, p["K"][n], p["dist"], p["rvec"][n], p["tvec"][n] * 1000, WIDE, H))
    offs = np.array(offs)
    if len(offs) == 0 or np.isnan(offs).all(axis=0).any():
        return None
    o = np.nanmedian(offs, axis=0)
    return float(WIDE / (WIDE + o[0] + o[1]))
