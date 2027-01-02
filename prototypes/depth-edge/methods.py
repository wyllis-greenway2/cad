"""Ways to get a part's outline from the depth model. Each takes (image crop BGR, depth at the crop's size) and gives a mask."""
import cv2
import numpy as np

K3 = np.ones((3, 3), np.uint8)


def disc(r):
    return cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * r + 1, 2 * r + 1))


def largest(mask):
    n, lab, stats, _ = cv2.connectedComponentsWithStats(mask.astype(np.uint8))
    return (lab == 1 + np.argmax(stats[1:, 4])).astype(np.uint8) if n > 1 else mask.astype(np.uint8)


def standing(depth):
    """How far each pixel stands in front of the flat surface fitted round the crop's rim (inverse depth: larger is nearer),
    0 to about 1."""
    h, w = depth.shape
    y, x = np.mgrid[0:h, 0:w]
    band = max(4, w // 16)
    rim = (x < band) | (y < band) | (x >= w - band) | (y >= h - band)
    A = np.c_[np.ones(rim.sum()), x[rim] / w, y[rim] / h]
    z = depth[rim].astype(np.float64)
    weight = np.ones(len(z))
    for _ in range(8):
        c = np.linalg.lstsq(A * weight[:, None], z * weight, rcond=None)[0]
        err = np.abs(A @ c - z)
        weight = 1 / (1 + (err / (1.5 * np.median(err) + 1e-9)) ** 4)
    e = np.clip(depth - c[0] - c[1] * x / w - c[2] * y / h, 0, None).astype(np.float32)
    return np.clip(e / (np.percentile(e, 97) + 1e-9), 0, 1.5)


def gradient(a):
    a = a.astype(np.float32)
    g = np.hypot(cv2.Scharr(a, cv2.CV_32F, 1, 0), cv2.Scharr(a, cv2.CV_32F, 0, 1))
    return np.clip(g / (np.percentile(g, 99) + 1e-9), 0, 1)


def cut(level):
    def method(im, depth):
        return largest(standing(depth) > level)
    return method


def otsu(im, depth):
    e = (np.clip(standing(depth), 0, 1) * 255).astype(np.uint8)
    return largest(cv2.threshold(e, 0, 1, cv2.THRESH_BINARY | cv2.THRESH_OTSU)[1])


def markers(depth):
    """What is surely the part and surely not, from the depth alone, with a ring left open for the edge."""
    e = standing(depth)
    r = max(3, depth.shape[0] // 60)
    sure = cv2.erode(largest(e > 0.45), disc(r))
    may = cv2.dilate(largest(e > 0.12), disc(r))
    return sure, may


def watershed(edges, depth):
    sure, may = markers(depth)
    m = np.zeros(depth.shape, np.int32)
    m[may == 0] = 1
    m[sure > 0] = 2
    m[[0, -1], :] = 1
    m[:, [0, -1]] = 1
    cv2.watershed(cv2.cvtColor((edges * 255).astype(np.uint8), cv2.COLOR_GRAY2BGR), m)
    return largest(m == 2)


def depth_fall(im, depth):
    """The user's idea: the edge is where the depth falls off fastest."""
    return watershed(gradient(depth), depth)


def picture_edge(im, depth):
    """Depth says roughly where; the edge is the picture's own."""
    lab = cv2.cvtColor(cv2.bilateralFilter(im, 7, 30, 5), cv2.COLOR_BGR2LAB)
    return watershed(np.max([gradient(lab[..., k]) * s for k, s in enumerate((1, 0.8, 0.8))], axis=0), depth)


def both_edges(im, depth):
    lab = cv2.cvtColor(cv2.bilateralFilter(im, 7, 30, 5), cv2.COLOR_BGR2LAB)
    return watershed(0.5 * gradient(depth) + 0.5 * gradient(lab[..., 0]), depth)


def colour_fit(picture):
    def method(im, depth):
        e = standing(depth)
        r = max(3, depth.shape[0] // 50)
        may = largest(e > 0.3)
        seed = np.full(depth.shape, cv2.GC_BGD, np.uint8)
        seed[cv2.dilate(may, disc(2 * r)) > 0] = cv2.GC_PR_BGD
        seed[may > 0] = cv2.GC_PR_FGD
        seed[cv2.erode(may, disc(2 * r)) > 0] = cv2.GC_FGD
        if not (seed == cv2.GC_FGD).any():
            return may
        cv2.grabCut(picture(im, e), seed, None, np.zeros((1, 65)), np.zeros((1, 65)), 4, cv2.GC_INIT_WITH_MASK)
        return largest((seed == cv2.GC_FGD) | (seed == cv2.GC_PR_FGD))
    return method


def with_depth_channel(im, e):
    """Lightness, one colour channel and how far it stands, as if they were three colours."""
    lab = cv2.cvtColor(im, cv2.COLOR_BGR2LAB)
    return cv2.merge([lab[..., 0], lab[..., 2], (np.clip(e, 0, 1) * 255).astype(np.uint8)])


METHODS = {
    "cut at half": cut(0.5),
    "cut low": cut(0.2),
    "cut by itself (otsu)": otsu,
    "depth falls fastest": depth_fall,
    "depth then picture edge": picture_edge,
    "depth + picture edges": both_edges,
    "depth then colour fit": colour_fit(lambda im, e: im),
    "colour and depth fit": colour_fit(with_depth_channel),
}


# --- with the sheet: `high` is each pixel's height over the table in mm, calibrated on the sheet by the camera's pose ---

def over(mm):
    def method(im, high):
        return largest(cv2.morphologyEx((high > mm).astype(np.uint8), cv2.MORPH_OPEN, K3))
    return method


def seeds(high, grow=50):
    base = over(3)(None, high)
    r = max(3, high.shape[0] // grow)
    seed = np.full(high.shape, cv2.GC_BGD, np.uint8)
    seed[cv2.dilate(base, disc(2 * r)) > 0] = cv2.GC_PR_BGD
    seed[base > 0] = cv2.GC_PR_FGD
    seed[cv2.erode(base, disc(2 * r)) > 0] = cv2.GC_FGD
    return base, seed


def sheet_colour(channel):
    """Height says where; the edge is settled by GrabCut on the picture (with `channel`, on height too)."""
    def method(im, high):
        base, seed = seeds(high)
        if not (seed == cv2.GC_FGD).any():
            return base
        if channel:
            lab = cv2.cvtColor(im, cv2.COLOR_BGR2LAB)
            im = cv2.merge([lab[..., 0], lab[..., 2], (np.clip(high / 12, 0, 1) * 255).astype(np.uint8)])
        cv2.grabCut(im, seed, None, np.zeros((1, 65)), np.zeros((1, 65)), 4, cv2.GC_INIT_WITH_MASK)
        return largest((seed == cv2.GC_FGD) | (seed == cv2.GC_PR_FGD))
    return method


def sheet_fall(picture):
    """Height says where; the edge is where the depth falls fastest (and, with `picture`, where the picture changes)."""
    def method(im, high):
        base, _ = seeds(high)
        r = max(3, high.shape[0] // 60)
        edges = gradient(np.clip(high, 0, None))
        if picture:
            edges = 0.5 * edges + 0.5 * gradient(cv2.cvtColor(cv2.bilateralFilter(im, 7, 30, 5), cv2.COLOR_BGR2LAB)[..., 0])
        m = np.zeros(high.shape, np.int32)
        m[cv2.dilate(base, disc(r)) == 0] = 1
        m[cv2.erode(base, disc(r)) > 0] = 2
        m[[0, -1], :] = m[:, [0, -1]] = 1
        cv2.watershed(cv2.cvtColor((edges * 255).astype(np.uint8), cv2.COLOR_GRAY2BGR), m)
        return largest(m == 2)
    return method


SHEET = {
    "sheet: over 2 mm": over(2),
    "sheet: over 10 mm": over(10),
    "sheet, then depth falls": sheet_fall(False),
    "sheet, then depth + picture edges": sheet_fall(True),
    "sheet, then colour fit": sheet_colour(False),
    "sheet, then colour and height fit": sheet_colour(True),
}
