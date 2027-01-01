"""Test parts as signed distance functions (positive inside, mm), for the video rig.

Each function takes points (N, 3) in the renderer's page frame: x and y on the page from its corner,
height is -z, the part stands on the page round its middle (105, 148). Same convention as
prototypes/scan-fresh/fit/experiments.py SHAPES, so render.py can take them as they are.
PARTS maps a one-word name to (family, function). Sizes are those of real small parts, 30 to 110 mm,
and all fit the box render.py meshes (x 30..180, y 60..240, height under 110).
"""
import numpy as np

CX, CY = 105.0, 148.0  # where render.py aims: the part's middle on the page


def local(p):
    """Page frame to the part's own: x, y from the middle, h up."""
    return p[:, 0] - CX, p[:, 1] - CY, -p[:, 2]


def polygon(u, v, pts):
    """Signed distance to a closed polygon in the plane, positive inside. Exact, so corners stay sharp."""
    pts = np.asarray(pts, float)
    best = np.full(u.shape, np.inf)
    inside = np.zeros(u.shape, bool)
    for a, b in zip(pts, np.roll(pts, -1, axis=0)):
        e = b - a
        wu, wv = u - a[0], v - a[1]
        s = np.clip((wu * e[0] + wv * e[1]) / (e @ e), 0, 1)
        best = np.minimum(best, np.hypot(wu - s * e[0], wv - s * e[1]))
        cross = (a[1] > v) != (b[1] > v)
        with np.errstate(divide="ignore", invalid="ignore"):
            at = a[0] + (v - a[1]) / (b[1] - a[1]) * e[0]
        inside ^= cross & (u < at)
    return np.where(inside, best, -best)


def turned(x, y, h, profile, at=(0.0, 0.0)):
    """A profile of (radius, height) corners, from the axis and back to it, turned round an upright axis."""
    # mirrored across the axis first: the axis itself must not count as an edge of the outline
    whole = list(profile) + [(-r, z) for r, z in reversed(profile) if r > 0]
    return polygon(np.hypot(x - at[0], y - at[1]), h, whole)


def slab(d, t, t0, t1):
    """A flat outline (distance d) pulled from t0 to t1 along t."""
    return np.minimum(d, np.minimum(t - t0, t1 - t))


def rect(u, v, u0, u1, v0, v1):
    return np.minimum(np.minimum(u - u0, u1 - u), np.minimum(v - v0, v1 - v))


def ball(x, y, h, c, r):
    return r - np.sqrt((x - c[0]) ** 2 + (y - c[1]) ** 2 + (h - c[2]) ** 2)


def rod(x, y, h, a, b, r):
    """A rod with round ends from a to b."""
    a, b = np.asarray(a, float), np.asarray(b, float)
    e = b - a
    w = np.stack([x - a[0], y - a[1], h - a[2]], -1)
    s = np.clip(w @ e / (e @ e), 0, 1)
    return r - np.linalg.norm(w - s[:, None] * e, axis=1)


def both(*d):  # the parts joined
    return np.maximum.reduce(d)


def cut(d, *holes):  # d with the holes taken out
    return np.minimum.reduce([d] + [-k for k in holes])


def on_page(d, h):
    return np.minimum(d, h)


# --- turned

def shaft(p):
    x, y, h = local(p)
    return turned(x, y, h, [(0, 0), (20, 0), (20, 25), (14, 25), (14, 60), (9, 60), (9, 90), (0, 90)])


def knob(p):
    x, y, h = local(p)
    stem = turned(x, y, h, [(0, 0), (24, 0), (24, 6), (9, 10), (9, 24), (0, 24)])
    head = np.minimum(ball(x, y, h, (0, 0, 34), 19), slab(np.full(x.shape, 1e3), h, 20, 47))
    return both(stem, head)


def bottle(p):
    x, y, h = local(p)
    body = turned(x, y, h, [(0, 0), (27, 0), (29, 4), (29, 62), (24, 76), (12, 86), (12, 100), (14, 100), (14, 105),
                            (0, 105)])
    return cut(body, turned(x, y, h, [(0, 85), (9, 85), (9, 106), (0, 106)]))


def frustum(p):
    x, y, h = local(p)
    return turned(x, y, h, [(0, 0), (35, 0), (18, 60), (0, 60)])


def bowl(p):
    x, y, h = local(p)
    return turned(x, y, h, [(0, 0), (30, 0), (45, 45), (41, 45), (27.5, 5), (0, 5)])


# --- pulled

def block(p):
    x, y, h = local(p)
    return slab(rect(x, y, -35, 35, -25, 25), h, 0, 40)


def bracket(p):
    x, y, h = local(p)
    outline = polygon(x, h, [(-40, 0), (40, 0), (40, 10), (-28, 10), (-28, 60), (-40, 60)])
    return slab(outline, y, -25, 25)


def nut(p):
    x, y, h = local(p)
    r = 25 / np.cos(np.pi / 6)  # 50 across the flats
    hexagon = polygon(x, y, [(r * np.cos(a), r * np.sin(a)) for a in np.arange(6) * np.pi / 3])
    return cut(slab(hexagon, h, 0, 25), 13 - np.hypot(x, y))


def plate(p):  # lying flat, two holes
    x, y, h = local(p)
    return cut(slab(rect(x, y, -45, 45, -25, 25), h, 0, 8), 9 - np.hypot(x - 25, y), 9 - np.hypot(x + 25, y))


def plate_up(p):  # the same kind of plate standing on its long edge
    x, y, h = local(p)
    return cut(slab(rect(x, h, -45, 45, 0, 50), y, -6, 6), 9 - np.hypot(x - 25, h - 27), 9 - np.hypot(x + 25, h - 27))


def tee(p):
    x, y, h = local(p)
    outline = polygon(x, h, [(-30, 0), (30, 0), (30, 8), (4, 8), (4, 45), (-4, 45), (-4, 8), (-30, 8)])
    return slab(outline, y, -40, 40)


# --- mixed and free

def mug(p):
    x, y, h = local(p)
    wall = turned(x, y, h, [(0, 0), (38, 0), (38, 85), (33.5, 85), (33.5, 7), (0, 7)])
    # the handle: a ring in the upright plane through the axis, half of it inside the wall
    ring = 5.5 - np.hypot(np.hypot(x - 40, h - 44) - 22, y)
    return both(wall, np.minimum(ring, np.hypot(x, y) - 36))


def pebble(p):
    x, y, h = local(p)
    q = np.stack([x / 42, y / 29, (h - 15) / 19], -1)
    k0 = np.linalg.norm(q, axis=1)
    k1 = np.linalg.norm(q / [42, 29, 19], axis=1) + 1e-9
    lumps = 1.6 * np.sin(x / 9 + 1) * np.sin(y / 7 + 2) + 1.2 * np.sin((x + y) / 11) * np.sin(h / 5)
    return on_page(k0 * (1 - k0) / k1 + lumps, h)


def peg(p):
    x, y, h = local(p)
    disc = turned(x, y, h, [(0, 0), (40, 0), (40, 8), (0, 8)])
    return both(disc, on_page(rod(x, y, h, (12, 6, 0), (12, 6, 44), 8), h))


def figure(p):
    x, y, h = local(p)
    parts = [ball(x, y, h, (0, 0, 46), 19), ball(x, y, h, (0, 0, 76), 13),
             rod(x, y, h, (-9, 0, 34), (-16, 2, 4), 7), rod(x, y, h, (9, 0, 34), (16, 2, 4), 7),
             rod(x, y, h, (-14, 0, 54), (-36, 4, 40), 5), rod(x, y, h, (14, 0, 54), (36, -6, 64), 5)]
    return on_page(both(*parts), h)


PARTS = {
    "block": ("pulled", block),
    "shaft": ("turned", shaft),
    "bracket": ("pulled", bracket),
    "bottle": ("turned", bottle),
    "nut": ("pulled", nut),
    "mug": ("mixed", mug),
    "knob": ("turned", knob),
    "frustum": ("turned", frustum),
    "bowl": ("turned", bowl),
    "plate": ("pulled", plate),
    "plateup": ("pulled", plate_up),
    "tee": ("pulled", tee),
    "pebble": ("free", pebble),
    "peg": ("mixed", peg),
    "figure": ("free", figure),
}
