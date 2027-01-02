"""What each pixel says about the bare page: is the page's own print still there (shaded or not), or has something covered it?

A shadow keeps the print and only dims it, an object hides it, and a hole in an object shows it again. This holds
where the page has print; on blank paper only colour speaks.
"""
import functools

import cv2
import numpy as np

LOW = 4  # how the light differs is a slow thing: worked out in a picture this many times smaller


@functools.lru_cache(maxsize=4)
def straightened(k, d, size):
    """Where each pixel of the bent picture falls in a straight one (the same for every frame of a lens)."""
    yy, xx = np.mgrid[0:size, 0:size].astype(np.float32)
    K = np.float64(k).reshape(3, 3)
    return cv2.undistortPoints(np.stack([xx.ravel(), yy.ravel()], 1).reshape(-1, 1, 2), K, np.float64(d), P=K).reshape(1, -1, 2)


def flat_page(ref, K, R, t, dist, size, px=5.0):
    """The bare page as this camera would see it, and where in the picture the page is."""
    straight = straightened(tuple(K.ravel()), tuple(np.ravel(dist)), size)
    H = K @ np.c_[R[:, 0], R[:, 1], t] @ np.diag([1 / px, 1 / px, 1])
    to_ref = cv2.perspectiveTransform(straight, np.linalg.inv(H)).reshape(size, size, 2)
    flat = cv2.remap(ref, to_ref[..., 0], to_ref[..., 1], cv2.INTER_LINEAR)
    page = cv2.remap(np.full(ref.shape[:2], 255, np.uint8), to_ref[..., 0], to_ref[..., 1], cv2.INTER_NEAREST) > 0
    return flat, cv2.erode(page.astype(np.uint8), np.ones((7, 7), np.uint8)) > 0


def look(frame, flat, page):
    """(shows, hides, unlike, apart): pixels where the bare page is surely seen, where something surely covers it, and how far
    each pixel is from the bare page's own colour."""
    size = frame.shape[0]
    a = cv2.GaussianBlur(cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY).astype(np.float32), (0, 0), 0.6)
    b = cv2.GaussianBlur(cv2.cvtColor(flat, cv2.COLOR_BGR2GRAY).astype(np.float32), (0, 0), 0.6)
    win = (9, 9)
    ma, mb = cv2.blur(a, win), cv2.blur(b, win)
    sa = np.sqrt(np.maximum(cv2.blur(a * a, win) - ma * ma, 0))
    sb = np.sqrt(np.maximum(cv2.blur(b * b, win) - mb * mb, 0))
    alike = (cv2.blur(a * b, win) - ma * mb) / np.maximum(sa * sb, 1e-3)
    printed = (sb > 10) & page
    shows = printed & (alike > 0.6)
    gone = printed & (alike < 0.25)

    # colour: how light differs between the two films is a smooth surface over the page, fitted past what stands on it
    full = np.log(cv2.GaussianBlur(frame, (0, 0), 2) + 8.0) - np.log(cv2.GaussianBlur(flat, (0, 0), 2) + 8.0)
    small = size // LOW
    r = cv2.resize(full, (small, small), interpolation=cv2.INTER_AREA)
    yy, xx = np.mgrid[0:small, 0:small].astype(np.float32)
    u, v = xx / small - 0.5, yy / small - 0.5
    basis = np.stack([np.ones_like(u), u, v, u * u, u * v, v * v, u ** 3, v ** 3, u * u * v, u * v * v], -1)
    on_page = cv2.resize(page.astype(np.uint8), (small, small), interpolation=cv2.INTER_NEAREST) > 0
    seen = cv2.resize(shows.astype(np.uint8), (small, small), interpolation=cv2.INTER_NEAREST) > 0
    fit_on = seen if seen.sum() > 2000 // LOW ** 2 else on_page
    A, y = basis[fit_on], r[fit_on]
    weight = np.ones(len(A))
    for _ in range(6):
        coef = np.linalg.lstsq(A * weight[:, None], y * weight[:, None], rcond=None)[0]
        err = np.linalg.norm(A @ coef - y, axis=1)
        weight = 1 / (1 + (err / 0.12) ** 4)
    smooth = (basis @ coef).astype(np.float32)
    # a lamp's bright patch is not a smooth surface: take out what remains of it, read from where the print shows
    known = seen.astype(np.float32)
    weight = cv2.GaussianBlur(known, (0, 0), 25 / LOW)
    local = cv2.GaussianBlur((r - smooth).astype(np.float32) * known[..., None], (0, 0), 25 / LOW) / np.maximum(weight, 1e-3)[..., None]
    smooth = smooth + local * np.clip(weight * 4, 0, 1)[..., None]
    r = full - cv2.resize(smooth, (size, size), interpolation=cv2.INTER_LINEAR)
    light = r.mean(-1)
    tint = np.linalg.norm(r - light[..., None], axis=-1)
    # another colour than the page, or lighter than it: no shadow does either
    coloured = page & ((tint > 0.22) | (light > 0.3))
    # an object's own pattern can pass for print: the page seen must also have the page's colour (shaded or not)
    shows = shows & (tint < 0.2) & (light < 0.22)
    shows = cv2.morphologyEx(shows.astype(np.uint8), cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
    n, lab, stats, _ = cv2.connectedComponentsWithStats(shows)
    shows = (stats[:, cv2.CC_STAT_AREA] > 60)[lab] & (shows > 0)
    hides = (gone & ~shows) | (coloured & ~shows)
    # apart: how unlike the page's colour, leaving darkness out (a shadow must not count); unlike: darkness counts half
    apart = np.where(page, tint + np.maximum(light, 0), 0)
    return shows, hides, apart + np.where(page, 0.5 * np.abs(np.minimum(light, 0)), 0), apart
