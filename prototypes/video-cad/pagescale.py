"""Is the scanner's page the right size? usage: pagescale.py OUT [NAME...]

The scanner's cameras are found from the page: it takes four corners of the sheet in one picture of the bare-page
video and calls the short side 210 mm. If those corners sit a little inside the real sheet, its whole world is a
little small, its cameras a little far, and everything built with them a little large.
This looks the sheet's real edges up in the bare-page pictures WITH the scanner's own cameras: along each edge of
the page as the scanner has it, the brightness is read across the edge (in page millimetres) and the step from
paper to table is found. The sheet as seen is then so many millimetres wide in the scanner's measure; it is 210.
Returns the factor to bring scanner millimetres to real ones, and where the sheet's corner really is.
Needs only what the scanner itself has (work/v0.mp4, work/poses_tracked.npz): no truth.
"""
import json
import os
import sys

import cv2
import numpy as np

REACH, STEP = 9.0, 0.2  # mm looked at each side of the edge, and the step between readings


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
                l, c, r = slope[i - 1], slope[i], slope[i + 1]
                denom = l - 2 * c + r
                i = i + (0.5 * (l - r) / denom if abs(denom) > 1e-9 else 0.0)
            found.append(d[0] + i * STEP)
        out.append(float(np.median(found)) if len(found) >= 10 else np.nan)
    return out


def estimate(d):
    """The page as the scanner has it against the sheet as its own cameras see it. Returns
    {"scale": scanner mm to real mm, "corner": where the real sheet's corner is in scanner mm (x, y),
     "sheet": the sheet's size in scanner mm, "spread": how much the pictures differ (mm), "frames": pictures used}."""
    work = os.path.join(d, "work")
    p = np.load(os.path.join(work, "poses_tracked.npz"))
    rows = np.nonzero(p["video"] == 0)[0]
    frames = {int(p["frame"][n]): n for n in rows}
    cap = cv2.VideoCapture(os.path.join(work, "v0.mp4"))
    W = 210.0
    H = W * 297 / 210  # the scanner takes A4 exactly when the sheet's shape is near it (pages_fast.sheet_shape)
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
        offs.append(edge_offsets(grey, p["K"][n], p["dist"], p["rvec"][n], p["tvec"][n] * 1000, W, H))
    offs = np.array(offs)
    if len(offs) == 0 or np.isnan(np.nanmedian(offs, axis=0)).any():
        return None
    o = np.nanmedian(offs, axis=0)
    wide, high = W + o[0] + o[1], H + o[2] + o[3]
    # the short side is 210 mm by the scanner's own rule; the long side says the same thing again
    return {"scale": float(W / wide), "scale_long": float(H / high), "corner": [float(-o[0]), float(-o[2])],
            "sheet": [float(wide), float(high)], "edges_out_mm": o.round(3).tolist(),
            "spread": float(np.nanmax(np.nanstd(offs, axis=0))), "frames": int(len(offs))}


if __name__ == "__main__":
    out = sys.argv[1]
    names = sys.argv[2:] or sorted(n for n in os.listdir(out) if os.path.exists(os.path.join(out, n, "work", "v0.mp4")))
    for name in names:
        print(name, json.dumps(estimate(os.path.join(out, name))))
