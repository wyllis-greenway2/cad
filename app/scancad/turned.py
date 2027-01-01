"""Turned parts: a turned part standing on the page. The axis is upright through (cx, cy) (a small lean is a later
step); the profile r(h) is read ring by ring from the outlines, cleaned of what no outline can show, cut into
straight lines and arcs, and then every number is settled against all the pictures at once (fit.py).

Why ring by ring works: a ring of the part (a circle about the axis at height h) lies inside the part's outline in
every picture. So the largest circle at height h that stays inside the outline of one picture is an upper limit of
r(h) from that picture; where that picture's outline is made by that ring, it is r(h) itself.
"""
import numpy as np

from views import arc_points

ANGLES = 72
STEP = 0.5  # mm between the heights the profile is read at


def ring_radii(views, cx, cy, hs, rmax):
    """For each view and height the radius of the largest circle about the axis that stays inside the outline
    (views, heights), mm. Found by halving, 0.02 mm fine."""
    a = np.arange(ANGLES) * 2 * np.pi / ANGLES
    cos, sin = np.cos(a)[None, :], np.sin(a)[None, :]
    out = np.zeros((len(views), len(hs)))
    for k, v in enumerate(views):
        lo, hi = np.zeros(len(hs)), np.full(len(hs), float(rmax))
        for _ in range(12):
            mid = (lo + hi) / 2
            pts = np.stack([cx + mid[:, None] * cos, cy + mid[:, None] * sin, np.repeat(hs[:, None], ANGLES, 1)], -1)
            xy, _ = v.project(pts.reshape(-1, 3))
            inside = (v.at(xy).reshape(len(hs), ANGLES) >= 0).all(1)
            lo, hi = np.where(inside, mid, lo), np.where(inside, hi, mid)
        out[k] = lo
    return out


def rounds_of(views, n=3):
    """The views sorted into `n` groups by how steeply they look down (the rounds of the video), lowest first."""
    order = np.argsort([v.down for v in views])
    return [list(g) for g in np.array_split(order, n)]


def dense_profile(views, cx, cy, top, rmax, floor):
    """r at each height as each round of the video gives it: the middle value of the round's views (one round's
    views all say the same for a turned part, so their middle value is free of single bad cutouts).
    Returns heights, radii (rounds, heights) lowest round first, and each round's camera (distance from the axis,
    height) in mm."""
    hs = np.arange(max(floor, 0) + STEP / 2, top + 8, STEP)
    per = ring_radii(views, cx, cy, hs, rmax)
    groups = rounds_of(views)
    med = np.array([np.median(per[g], axis=0) for g in groups])
    cams = [(float(np.median([np.hypot(views[i].C[0] - cx, views[i].C[1] - cy) for i in g])),
             float(np.median([views[i].C[2] for i in g]))) for g in groups]
    return hs, med, cams


def predicted(rho, hs, rings, cam, rmax, extra=()):
    """What `ring_radii` would read at the rings `rings` (indices into hs) if the part were the turned profile
    `rho` over `hs`, seen by a camera `cam` (distance from the axis, height): the largest circle at that height all
    of whose points are hidden behind or in front of some level disc of the part. Exact for a pinhole camera."""
    D, H = cam
    th = np.linspace(0, np.pi, 40)
    cos, sin = np.cos(th), np.sin(th)
    z = hs[rings]
    lo, hi = np.zeros(len(z)), np.full(len(z), float(rmax))
    # a sight line from the camera (-D, 0, H) through the ring's point, followed to every other level
    s = (hs[None, :] - H) / (z[:, None] - H)  # rings, levels
    s_page = (0 - H) / (z - H)
    for _ in range(12):
        r = (lo + hi) / 2
        px, py = r[:, None] * cos[None, :], r[:, None] * sin[None, :]  # rings, angles
        x = -D + s[:, None, :] * (px[:, :, None] + D)
        y = s[:, None, :] * py[:, :, None]
        covered = (np.hypot(x, y) <= rho[None, None, :]).any(2)
        # the part stands on the page down to height 0, below the lowest ring read
        x0, y0 = -D + s_page[:, None] * (px + D), s_page[:, None] * py
        covered |= np.hypot(x0, y0) <= rho[0]
        for level, radius in extra:  # a flat face between two rings: its rim is a disc of its own
            se = (level - H) / (z - H)
            covered |= np.hypot(-D + se[:, None] * (px + D), se[:, None] * py) <= radius
        inside = covered.all(1)
        lo, hi = np.where(inside, r, lo), np.where(inside, hi, r)
    return lo


def clean(hs, med, cams, rmax, tol=0.35, log=None):
    """Take out what no outline can show. Under a shoulder, over a flat top and under an overhang the outlines
    only give a fill, set by the lowest camera; the rounds of the video then disagree about the ring. For every
    such stretch the plain shape is tried (a flat face at one end of the stretch, and the wall beyond the other end
    carried through to it); it is taken when it would have given the very readings that were made (`predicted`).
    Returns the profile as (r, h) points from the page up, which of them are hard corners, and what was guessed:
    a list of (from h, to h, word) with word "flat" (a flat face assumed) or "fill" (left as the outlines' fill)."""
    rho = med.min(0).copy()
    rho[rho < 0.6] = 0
    n = int(np.nonzero(rho > 0)[0].max()) + 1 if (rho > 0).any() else 0
    two = np.sort(med, axis=0)
    apart = (two[1] - two[0] > tol)
    apart[n:] = False
    # close short gaps in the stretches (two rings), then list them
    for i in range(1, n - 2):
        if not apart[i] and apart[i - 1] and (apart[i + 1] or apart[i + 2]):
            apart[i] = True
    guessed, faces = [], {}  # faces: ring index -> level of a flat face just below that ring (or above, see use)
    i = 0
    rings_all = np.arange(len(hs))

    def agrees(cand, i0, i1, skip, extra):
        # the ring next to the assumed face is left out: half a step in the face's height moves its reading by
        # millimetres when the camera looks along the face
        rings = np.array([k for k in range(max(i0 - 3, 0), min(i1 + 4, len(hs))) if k not in skip])
        if len(rings) == 0:
            return 0.0, 0.0
        gaps = []
        for row, cam in zip(med, cams):
            gaps.append(np.abs(predicted(cand, hs, rings, cam, rmax, extra) - np.minimum(row[rings], rmax)))
        gaps = np.concatenate(gaps)
        return float(gaps.mean()), float(np.percentile(gaps, 90))

    jumps = []  # (level, r below, r above)
    while i < n:
        if not apart[i]:
            i += 1
            continue
        j = i
        while j < n and apart[j]:
            j += 1
        i0, i1 = i, j - 1
        below = rho[i0 - 1] if i0 > 0 else rho[i0]
        # A: a flat face at the lower end, the wall above carried down
        cand_a = rho.copy()
        if j >= n:
            cand_a[i0:] = 0
        else:
            m = min(n - 1, j + 8)
            ok = m > j + 2 and not apart[j:m + 1].any()
            slope, at = (np.polyfit(hs[j:m + 1], rho[j:m + 1], 1) if ok else (0.0, rho[j]))
            line = slope * hs[i0:j] + at if ok else np.full(j - i0, rho[j])
            cand_a[i0:j] = np.clip(np.minimum(rho[i0:j], line), 0, None)
        # B: a flat face at the upper end, the wall below carried up
        cand_b = rho.copy()
        if i0 > 0:
            m = max(0, i0 - 9)
            ok = i0 - 1 > m + 2 and not apart[m:i0].any()
            slope, at = (np.polyfit(hs[m:i0], rho[m:i0], 1) if ok else (0.0, rho[i0 - 1]))
            line = slope * hs[i0:j] + at if ok else np.full(j - i0, rho[i0 - 1])
            cand_b[i0:j] = np.clip(np.minimum(rho[i0:j], line), 0, None)
        after = rho[j] if j < n else 0.0
        order = [("a", cand_a), ("b", cand_b)] if below >= after else [("b", cand_b), ("a", cand_a)]
        if i0 == 0:
            order = [o for o in order if o[0] == "a"]
        took = None
        for name, cand in order:
            if np.abs(cand - rho).max() < 0.1:
                continue  # it changes nothing: not a plan
            skip = (i0 - 1, i0) if name == "a" else (i1, i1 + 1)
            # the face lies somewhere between two rings: five places are tried and the best kept
            if name == "a":
                lo_z, hi_z, rim = (hs[i0 - 1] if i0 > 0 else 0.0), hs[i0], below
            else:
                lo_z, hi_z, rim = hs[i1], (hs[j] if j < len(hs) else hs[i1] + STEP), after
            tries = [(agrees(cand, i0, i1, skip, [(lv, rim)]), lv) for lv in np.linspace(lo_z, hi_z, 5)]
            (mean, high), level = min(tries, key=lambda t: t[0][0])
            if log:
                log(f"    rounds apart {hs[i0]:.1f}..{hs[i1]:.1f}: plan {name} (face at {level:.2f}) is {mean:.2f} mean, {high:.2f} at 90% from the readings")
            if mean <= 0.7 * tol + 0.2 and high <= tol + 0.4:
                took = name
                rho = cand
                break
        if took == "a":
            jumps.append((i0, float(level)))
            guessed.append((float(hs[i0]), float(hs[i1]), "flat"))
        elif took == "b":
            jumps.append((j, float(level)))
            guessed.append((float(hs[i0]), float(hs[i1]), "flat"))
        else:
            guessed.append((float(hs[i0]), float(hs[i1]), "fill"))
        i = j
    pts, hard = [(float(rho[0]), 0.0)], [True]
    jump_at = dict(jumps)
    for k in range(n + 1):
        if k in jump_at:  # a flat face between ring k - 1 and ring k
            level = jump_at[k]
            r_low = rho[k - 1] if k > 0 else rho[0]
            if pts[-1][1] >= level - 1e-9 or not hard[-1] and len(pts) > 1 and pts[-1][1] > level - STEP:
                pts[-1] = (pts[-1][0], level)
            else:
                pts.append((float(r_low), level))
                hard.append(True)
            hard[-1] = True
            r_up = float(rho[k]) if k < n else 0.0
            pts.append((r_up, level))
            hard.append(True)
            if r_up <= 0:
                break
        if k < n:
            if rho[k] <= 0:
                break
            pts.append((float(rho[k]), float(hs[k])))
            hard.append(False)
    if pts[-1][0] > 0:
        hard[-1] = True
        pts.append((0.0, pts[-1][1]))
        hard.append(True)
    return np.array(pts), np.array(hard), guessed


# ---------- straight lines and arcs through a run of points ----------
def circle_fit(p):
    """Least squares circle through points (N, 2): centre, radius."""
    A = np.c_[2 * p, np.ones(len(p))]
    sol = np.linalg.lstsq(A, (p ** 2).sum(1), rcond=None)[0]
    c = sol[:2]
    return c, float(np.sqrt(max(sol[2] + c @ c, 0)))


def line_dev(p):
    """Greatest distance of the points from the least squares line through them."""
    c = p.mean(0)
    u = np.linalg.svd(p - c)[2][0]
    return float(np.abs((p - c) @ [-u[1], u[0]]).max())


def one_piece(q, tol):
    """The run of points as one straight line (returns 0.0) or one arc (its bulge), or None when it is neither
    within `tol`."""
    chord = np.linalg.norm(q[-1] - q[0])
    if len(q) < 3 or chord < 1e-6 or line_dev(q) <= tol:
        return 0.0
    if len(q) >= 6:
        c, rad = circle_fit(q)
        dev = np.abs(np.linalg.norm(q - c, axis=1) - rad).max()
        # the height of the arc over its chord, with its side: plus when it lies to the left of the way
        d = (q[-1] - q[0]) / chord
        off = (q - q[0]) @ np.array([-d[1], d[0]])
        sag = off[np.abs(off).argmax()]
        if dev <= tol and rad < 40 * chord and abs(sag) > 2 * tol:
            s = rad - np.sqrt(max(rad * rad - chord * chord / 4, 0))
            if abs(sag) > rad:  # more than half a circle
                s = 2 * rad - s
            return float(np.sign(sag) * s / chord)
    return None


def split_run(p, tol, out):
    """Cut a run of points into pieces that are each a straight line or an arc within `tol`. Appends
    (first, last, bulge) with indices into p; bulge 0 for a line. Neighbours that make one piece together are
    joined again after (cutting at the farthest point splits a round part into short straight bits)."""
    pieces = []

    def go(i, j):
        q = p[i:j + 1]
        b = one_piece(q, tol)
        if b is not None or j - i < 2:
            pieces.append([i, j, b or 0.0])
            return
        chord = np.linalg.norm(q[-1] - q[0])
        d = (q[-1] - q[0]) / max(chord, 1e-9)
        k = i + int(np.abs((q - q[0]) @ [-d[1], d[0]]).argmax())
        k = min(max(k, i + 1), j - 1)
        go(i, k)
        go(k, j)
    go(0, len(p) - 1)
    joined = True
    while joined and len(pieces) > 1:
        joined = False
        for k in range(len(pieces) - 1):
            b = one_piece(p[pieces[k][0]:pieces[k + 1][1] + 1], tol)
            if b is not None:
                pieces[k:k + 2] = [[pieces[k][0], pieces[k + 1][1], b]]
                joined = True
                break
    out += [tuple(x) for x in pieces]


def chain_of(pts, hard, tol, angle=3.0):
    """The cleaned profile as corners and sides: returns (corners (K, 2), sides [(bulge, kind)] of K - 1) where
    kind is "v" (upright: both ends share r), "h" (level: both share h) or "" (neither)."""
    corners, sides = [pts[0]], []
    i = 0
    n = len(pts)
    while i < n - 1:
        j = i + 1
        while j < n - 1 and not hard[j]:
            j += 1
        pieces = []
        split_run(pts[i:j + 1], tol, pieces)
        for a, b, bulge in pieces:
            corners.append(pts[i + b])
            sides.append(bulge)
        i = j
    corners = np.array(corners)
    # drop pieces too short to mean anything (under 1 mm), joining their ends
    keep = [0]
    for k in range(1, len(corners)):
        if np.linalg.norm(corners[k] - corners[keep[-1]]) < 1.0 and k < len(corners) - 1:
            continue
        keep.append(k)
    if len(keep) > 1 and np.linalg.norm(corners[keep[-1]] - corners[keep[-2]]) < 0.5:
        keep.pop(-2)
    sides = [sides[k - 1] if keep[t] - keep[t - 1] == 1 else 0.0 for t, k in enumerate(keep) if t > 0]
    corners = corners[keep]
    out = []
    lean = np.tan(np.radians(angle))
    for k, bulge in enumerate(sides):
        d = corners[k + 1] - corners[k]
        kind = ""
        if bulge == 0:
            if abs(d[0]) <= max(tol, lean * abs(d[1])):
                kind = "v"
            elif abs(d[1]) <= max(tol, lean * abs(d[0])):
                kind = "h"
        out.append((bulge, kind))
    return corners, out


class Turned:
    """The turned part as numbers for fit.py. theta: cx, cy, lean x, lean y (in mm per 100 mm), then the corners'
    radii and heights (shared where a side is upright or level) and the arcs' bulges (times 10)."""

    tol = 0.07

    def __init__(self, corners, sides, cx, cy, lean=False):
        K = len(corners)
        self.K = K
        rid, zid = list(range(K)), list(range(K))
        for k, (_, kind) in enumerate(sides):
            if kind == "v":
                rid[k + 1] = rid[k]
            if kind == "h":
                zid[k + 1] = zid[k]
        vals, self.ir, self.iz = [], [], []
        seen_r, seen_z = {}, {}
        for k in range(K):
            if corners[k][0] < 1e-6:
                self.ir.append(-1)  # on the axis
            else:
                if rid[k] not in seen_r:
                    members = [corners[m][0] for m in range(K) if rid[m] == rid[k]]
                    seen_r[rid[k]] = 4 + len(vals)
                    vals.append(float(np.mean(members)))
                self.ir.append(seen_r[rid[k]])
            if zid[k] == zid[0]:
                self.iz.append(-1)  # on the page
            else:
                if zid[k] not in seen_z:
                    members = [corners[m][1] for m in range(K) if zid[m] == zid[k]]
                    seen_z[zid[k]] = 4 + len(vals)
                    vals.append(float(np.mean(members)))
                self.iz.append(seen_z[zid[k]])
        self.ib = []
        for bulge, _ in sides:
            if bulge != 0:
                self.ib.append(4 + len(vals))
                vals.append(bulge * 10)
            else:
                self.ib.append(-1)
        self.theta0 = np.array([cx, cy, 0, 0] + vals, float)
        self.free = np.ones(len(self.theta0), bool)
        self.free[2:4] = lean
        self.limit = np.full(len(self.theta0), 2.0)
        self.limit[2:4] = 1.0
        for i in self.ib:
            if i >= 0:
                self.limit[i] = 0.3
        self.middle = (cx, cy)
        c0 = self.corners(self.theta0)
        self.count = [max(1, int(round(np.linalg.norm(c0[k + 1] - c0[k]) / 1.0))) for k in range(K - 1)]
        a = np.arange(ANGLES) * 2 * np.pi / ANGLES
        self.cos, self.sin = np.cos(a), np.sin(a)

    def corners(self, th):
        return np.array([[th[i] if i >= 0 else 0.0, th[j] if j >= 0 else 0.0] for i, j in zip(self.ir, self.iz)])

    def bulges(self, th):
        return [th[i] / 10 if i >= 0 else 0.0 for i in self.ib]

    def keep(self, th):
        th = th.copy()
        for i in self.ir:
            if i >= 0:
                th[i] = max(th[i], 0.2)
        return th

    def frame(self, th):
        ez = np.array([th[2] / 100, th[3] / 100, 1.0])
        ez /= np.linalg.norm(ez)
        ex = np.cross([0, 1, 0], ez)
        ex /= np.linalg.norm(ex)
        return np.array([th[0], th[1], 0.0]), ex, np.cross(ez, ex), ez

    def lift(self, rz, nrm=None):
        """Profile points (M, 2) turned round the axis: (M * ANGLES, 3); normals likewise."""
        o, ex, ey, ez = self.frame(self.th)
        radial = self.cos[None, :, None] * ex + self.sin[None, :, None] * ey  # 1, A, 3
        P = o + rz[:, 0, None, None] * radial + rz[:, 1, None, None] * ez
        if nrm is None:
            return P.reshape(-1, 3)
        N = nrm[:, 0, None, None] * radial + nrm[:, 1, None, None] * ez
        return P.reshape(-1, 3), N.reshape(-1, 3)

    def walk(self, th, per_mm=None):
        """Points along the profile from the page up with their outward normals: for each side `count` points
        inside it, then each corner twice over (once with each neighbour's normal)."""
        c, b = self.corners(th), self.bulges(th)
        pts, n1, n2 = [], [], []
        ends = []  # for each side the normals at its start and its end
        for k in range(self.K - 1):
            p, q = c[k], c[k + 1]
            m = self.count[k]
            t = (np.arange(m) + 0.5) / m
            if b[k] == 0 or np.linalg.norm(q - p) < 1e-9:
                d = (q - p) / max(np.linalg.norm(q - p), 1e-9)
                nrm = np.array([d[1], -d[0]])
                pts += list(p + t[:, None] * (q - p))
                n1 += [nrm] * m
                n2 += [nrm] * m
                ends.append((nrm, nrm))
            else:
                cc, rad, a0, sweep = arc_of(p, q, b[k])
                ang = a0 + sweep * t
                sgn = 1 if sweep > 0 else -1
                # going counterclockwise round the centre the right hand side, which is outward, is away from it
                out = np.c_[np.cos(ang), np.sin(ang)] * sgn
                pts += list(cc + rad * np.c_[np.cos(ang), np.sin(ang)])
                n1 += list(out)
                n2 += list(out)
                ends.append((sgn * np.array([np.cos(a0), np.sin(a0)]), sgn * np.array([np.cos(a0 + sweep), np.sin(a0 + sweep)])))
        down, up = np.array([0.0, -1.0]), np.array([0.0, 1.0])
        for k in range(self.K):
            if c[k][0] < 1e-6:
                continue
            before = ends[k - 1][1] if k > 0 else down
            after = ends[k][0] if k < self.K - 1 else up
            pts.append(c[k])
            n1.append(before)
            n2.append(after)
        return np.array(pts), np.array(n1), np.array(n2)

    def samples(self, th):
        self.th = th
        rz, a, b = self.walk(th)
        P, N1 = self.lift(rz, a)
        _, N2 = self.lift(rz, b)
        return P, N1, N2

    def polyline(self, th, step=1.0):
        c, b = self.corners(th), self.bulges(th)
        pts = [np.array([0.0, 0.0])]
        for k in range(self.K - 1):
            pts += arc_points(c[k], c[k + 1], b[k], step) if b[k] else [c[k]]
        pts.append(c[-1])
        if c[-1][0] > 1e-6:
            pts.append(np.array([0.0, c[-1][1]]))
        return np.array(pts)

    def mesh(self, th, around=64):
        self.th = th
        rz = self.polyline(th)
        o, ex, ey, ez = self.frame(th)
        a = np.arange(around) * 2 * np.pi / around
        radial = np.cos(a)[None, :, None] * ex + np.sin(a)[None, :, None] * ey
        V = (o + rz[:, 0, None, None] * radial + rz[:, 1, None, None] * ez).reshape(-1, 3)
        i, j = np.meshgrid(np.arange(len(rz) - 1), np.arange(around), indexing="ij")
        j2 = (j + 1) % around
        q = np.stack([i * around + j, (i + 1) * around + j, (i + 1) * around + j2, i * around + j2], -1).reshape(-1, 4)
        return V, np.r_[q[:, [0, 1, 2]], q[:, [0, 2, 3]]]

    def footprint(self, th):
        r = self.corners(th)[:, 0].max()
        return np.c_[th[0] + r * self.cos, th[1] + r * self.sin]

    def recipe(self, th, scan_middle):
        """types.ts Recipe, in the model.stl frame whose middle stands at `scan_middle` on the page."""
        c, b = self.corners(th), self.bulges(th)
        _, _, _, ez = self.frame(th)
        sides = []
        for k in range(self.K):
            if k == 0:
                sides.append({"kind": "line", "to": [round(float(c[0][0]), 4), 0.0]})
            elif b[k - 1]:
                sides.append({"kind": "arc", "to": [round(float(c[k][0]), 4), round(float(c[k][1]), 4)], "bulge": round(float(b[k - 1]), 5)})
            else:
                sides.append({"kind": "line", "to": [round(float(c[k][0]), 4), round(float(c[k][1]), 4)]})
        if c[-1][0] > 1e-6:
            sides.append({"kind": "line", "to": [0.0, round(float(c[-1][1]), 4)]})
        sides.append({"kind": "line", "to": [0.0, 0.0]})
        # page to model frame is a half turn about x: (x - mx, -(y - my), h)
        z = [float(ez[0]), float(-ez[1]), float(ez[2])]
        x = np.cross([0, 1, 0], z)
        x /= np.linalg.norm(x)
        y = np.cross(z, x)
        return {"kind": "revolve",
                "frame": {"o": [round(float(th[0] - scan_middle[0]), 4), round(float(-(th[1] - scan_middle[1])), 4), 0.0],
                          "x": [round(float(v), 6) for v in x], "y": [round(float(v), 6) for v in y], "z": [round(float(v), 6) for v in z]},
                "profile": {"start": [0.0, 0.0], "sides": sides}}


def tidy(corners, sides, tol=0.12, angle=3.0):
    """After the numbers are settled: corners that lie on the straight line between their neighbours go, and
    each straight side is looked at again for being upright or level."""
    corners = [np.asarray(c, float) for c in corners]
    bulge = [b for b, _ in sides]
    k = 1
    while k < len(corners) - 1:
        a, b, c = corners[k - 1], corners[k], corners[k + 1]
        if bulge[k - 1] == 0 and bulge[k] == 0:
            d = c - a
            n = np.linalg.norm(d)
            off = abs(d[0] * (b - a)[1] - d[1] * (b - a)[0]) / n if n > 1e-9 else np.linalg.norm(b - a)
            if off < tol or np.linalg.norm(b - a) < 0.5 or np.linalg.norm(c - b) < 0.5:
                corners.pop(k)
                bulge.pop(k)
                continue
        k += 1
    lean = np.tan(np.radians(angle))
    out = []
    for k, b in enumerate(bulge):
        d = corners[k + 1] - corners[k]
        kind = ""
        if b == 0:
            if abs(d[0]) <= max(tol, lean * abs(d[1])):
                kind = "v"
            elif abs(d[1]) <= max(tol, lean * abs(d[0])):
                kind = "h"
        out.append((b, kind))
    return np.array(corners), out


def arc_of(a, b, bulge):
    """outline.ts arcOf: centre, radius, starting angle, angle turned through (plus counterclockwise)."""
    e = np.asarray(b, float) - a
    chord = np.linalg.norm(e)
    s = abs(bulge) * chord
    r = (chord * chord / 4 + s * s) / (2 * s)
    side = 1 if bulge > 0 else -1
    c = (np.asarray(a, float) + b) / 2 + np.array([-e[1], e[0]]) / chord * side * (s - r)
    return c, r, float(np.arctan2(a[1] - c[1], a[0] - c[0])), float(-4 * np.arctan(2 * bulge))


def axis_from_hull(F, axes):
    """Where an upright axis would stand: the middle of the hull's level cuts (area weighted), how far those
    middles wander (mm), and how round the cuts are (1: discs)."""
    gx, gy = np.meshgrid(axes[0], axes[1], indexing="ij")
    mids, areas, roundness = [], [], []
    cell = (axes[0][1] - axes[0][0]) * (axes[1][1] - axes[1][0])
    for k in range(F.shape[2]):
        m = F[:, :, k] > 0
        n = int(m.sum())
        if n * cell < 20:
            continue
        x, y = gx[m], gy[m]
        c = np.array([x.mean(), y.mean()])
        second = ((x - c[0]) ** 2 + (y - c[1]) ** 2).mean()
        mids.append(c)
        areas.append(n * cell)
        roundness.append((n * cell) / (2 * np.pi * second))  # a disc: area = 2 pi * mean square radius
    mids, areas = np.array(mids), np.array(areas)
    c = (mids * areas[:, None]).sum(0) / areas.sum()
    wander = float(np.sqrt((((mids - c) ** 2).sum(1) * areas).sum() / areas.sum()))
    return c, wander, float(np.average(roundness, weights=areas))
