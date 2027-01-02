"""The scan's own outline, cross-checked with the depth model: what depth clearly finds beyond it is added.

Depth finds a part's top and sides well and cannot see where it meets the table (prototypes/depth-edge), so nothing is
ever taken away here. Small differences are left to the outline, whose edge is the sharper one.
"""
import cv2
import numpy as np


def disc(r):
    return cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * r + 1, 2 * r + 1))


def standing(depth, table):
    """How far each pixel stands in front of the flat table fitted (in inverse depth) to the `table` pixels, about 0 to 1."""
    h, w = depth.shape
    y, x = np.mgrid[0:h, 0:w]
    A, z = np.dstack([np.ones((h, w)), x / w, y / h]), depth.astype(np.float64)
    at, zs = A[table], z[table]
    weight = np.ones(len(zs))
    for _ in range(10):
        c = np.linalg.lstsq(at * weight[:, None], zs * weight, rcond=None)[0]
        err = np.abs(at @ c - zs)
        weight = 1 / (1 + (err / (1.5 * np.median(err) + 1e-6)) ** 4)
    e = np.clip(z - A @ c, 0, None).astype(np.float32)
    return e / (np.percentile(e, 97) + 1e-9)


def combine(outline, depth, sheet):
    """`outline` (bool) from the scan, `depth` (inverse, nearer is larger) and `sheet` (bool, pixels the camera's pose
    says are bare paper), all the same square crop. Returns the outline with what depth adds."""
    outline = outline.astype(bool)
    size = np.sqrt(outline.sum())
    if size < 30:
        return outline
    side = depth.shape[0]
    rim = np.ones((side, side), bool)
    band = side // 16
    rim[band:-band, band:-band] = False
    table = (sheet | rim) & (cv2.dilate(outline.astype(np.uint8), disc(int(size / 12))) == 0)
    if table.sum() < 500:
        return outline
    e = standing(depth, table)
    # the edge where the depth falls off fastest, between what is surely the part and what is surely not
    g = np.hypot(cv2.Scharr(depth, cv2.CV_32F, 1, 0), cv2.Scharr(depth, cv2.CV_32F, 0, 1))
    g = (np.clip(g / (np.percentile(g, 99) + 1e-9), 0, 1) * 255).astype(np.uint8)
    marks = np.zeros((side, side), np.int32)
    marks[cv2.dilate(outline.astype(np.uint8), disc(int(size / 3))) == 0] = 1
    marks[(e < 0.05) & ~outline] = 1
    marks[[0, -1], :] = marks[:, [0, -1]] = 1
    marks[cv2.erode(outline.astype(np.uint8), disc(max(3, int(size / 25)))) > 0] = 2
    cv2.watershed(cv2.cvtColor(g, cv2.COLOR_GRAY2BGR), marks)
    found = (marks == 2) & (e > 0.15)
    gap = max(2, int(size / 60))
    extra = found & (cv2.dilate(outline.astype(np.uint8), disc(gap)) == 0)
    extra = cv2.morphologyEx(extra.astype(np.uint8), cv2.MORPH_OPEN, disc(1))
    n, labels, stats, _ = cv2.connectedComponentsWithStats(extra)
    extra = np.isin(labels, [k for k in range(1, n) if stats[k, 4] > 0.005 * outline.sum()])
    # (an addition nearly as big as the part again is the depth model seeing something else, behind it)
    if not extra.any() or extra.sum() > 0.35 * outline.sum():
        return outline
    extra = (cv2.dilate(extra.astype(np.uint8), disc(gap + 1)) > 0) & found
    return outline | extra


def depth_outline(seed, depth, sheet):
    """The outline from depth alone, no colour: the edge where depth falls off fastest, looked for about `seed` (a rough
    idea of where the part is). It stops short of the table, where depth shows no edge: close it from the table's side."""
    seed = seed.astype(bool)
    size = np.sqrt(seed.sum())
    side = depth.shape[0]
    if size < 30:
        return seed
    rim = np.ones((side, side), bool)
    band = side // 16
    rim[band:-band, band:-band] = False
    table = (sheet | rim) & (cv2.dilate(seed.astype(np.uint8), disc(int(size / 10))) == 0)
    if table.sum() < 500:
        return seed
    e = standing(depth, table)
    g = np.hypot(cv2.Scharr(depth, cv2.CV_32F, 1, 0), cv2.Scharr(depth, cv2.CV_32F, 0, 1))
    g = (np.clip(g / (np.percentile(g, 99) + 1e-9), 0, 1) * 255).astype(np.uint8)
    marks = np.zeros((side, side), np.int32)
    marks[cv2.dilate(seed.astype(np.uint8), disc(int(size / 5))) == 0] = 1
    marks[(e < 0.04) & ~seed] = 1
    marks[[0, -1], :] = marks[:, [0, -1]] = 1
    marks[(cv2.erode(seed.astype(np.uint8), disc(max(3, int(size / 15)))) > 0) & (e > 0.08)] = 2
    cv2.watershed(cv2.cvtColor(g, cv2.COLOR_GRAY2BGR), marks)
    found = ((marks == 2) & (e > 0.08)).astype(np.uint8)
    n, labels, stats, _ = cv2.connectedComponentsWithStats(found)
    if n < 2:
        return seed
    return labels == 1 + np.argmax(stats[1:, 4])
