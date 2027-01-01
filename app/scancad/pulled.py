"""Pulled parts: a part standing on the page: flat outlines in the page plane, each pulled through a range
of heights, stacked (slabs).

The start is a visual hull with no vote (views.hull_field): its level cuts do not change with height through a
slab, and shrink fast above a slab's top (over a flat face the outlines only give a roof). So the slabs are the
stretches of height where the cut stays the same. Each slab's cut is turned into straight lines and arcs. The
hull's flat walls bulge (only a camera looking exactly along a wall can cut it flat), but its upright edges are
true; fit.py then pulls every wall and height to where all the pictures' outlines agree, which takes the bulge out.
"""
import cv2
import numpy as np

from views import arc_points
from revolve import arc_of, circle_fit, split_run

FINE = 4  # the cut is traced on a grid this many times finer than the hull's


def plateaus(F, axes, same=0.93, least=2):
    """The stretches of height where the hull's level cut stays the same: a list of (first level, last level).
    `same`: two neighbouring cuts are the same when their shared area is at least this share of their joint area."""
    cell = (axes[0][1] - axes[0][0]) * (axes[1][1] - axes[1][0])
    M = F > 0
    area = M.reshape(-1, M.shape[2]).sum(0) * cell
    out, k, n = [], 0, M.shape[2]
    iou = [(M[:, :, i] & M[:, :, i + 1]).sum() / max((M[:, :, i] | M[:, :, i + 1]).sum(), 1) for i in range(n - 1)]
    while k < n:
        if area[k] < 15:
            k += 1
            continue
        m = k
        # the cut must also stay like the stretch's first one: a slow drift is a slope, not a slab
        while m + 1 < n and iou[m] >= same and area[m + 1] >= 15 and \
                (M[:, :, k] & M[:, :, m + 1]).sum() / max((M[:, :, k] | M[:, :, m + 1]).sum(), 1) >= same - 0.05:
            m += 1
        if m - k + 1 >= least:
            out.append((k, m))
        k = m + 1
    return out, area, iou


def loops_of(G, axes, smooth=3):
    """The outlines of the area where the flat field G (x, y) is positive: a list of (points (N, 2) in mm
    counterclockwise, is_hole)."""
    big = cv2.resize(G.astype(np.float32), None, fx=FINE, fy=FINE, interpolation=cv2.INTER_CUBIC)
    found, tree = cv2.findContours((big > 0).astype(np.uint8), cv2.RETR_CCOMP, cv2.CHAIN_APPROX_NONE)
    out = []
    sx, sy = axes[0][1] - axes[0][0], axes[1][1] - axes[1][0]
    for c, h in zip(found, tree[0] if tree is not None else []):
        c = c.reshape(-1, 2).astype(float)
        if len(c) < 12:
            continue
        # picture columns run along y, rows along x; fine pixel I is at (I + 0.5) / FINE - 0.5 of the coarse grid
        p = np.c_[axes[0][0] + ((c[:, 1] + 0.5) / FINE - 0.5) * sx, axes[1][0] + ((c[:, 0] + 0.5) / FINE - 0.5) * sy]
        if smooth > 1:  # the fine grid's steps, not the corners: a short running mean
            p = sum(np.roll(p, s, axis=0) for s in range(-(smooth // 2), smooth // 2 + 1)) / smooth
        a = 0.5 * float(np.sum(p[:, 0] * np.roll(p[:, 1], -1) - p[:, 1] * np.roll(p[:, 0], -1)))
        hole = h[3] >= 0
        if abs(a) < (8 if hole else 15):
            continue
        out.append((p if a > 0 else p[::-1], hole))
    return out


def fit_loop(p, tol):
    """A closed run of points as a full circle ("ring", centre, radius) or as corners with a bulge for the side
    after each ("poly", corners (K, 2), bulges)."""
    step = max(1, int(round(0.5 / max(np.linalg.norm(np.diff(p, axis=0), axis=1).mean(), 1e-6))))
    p = p[::step]
    c, r = circle_fit(p)
    if np.abs(np.linalg.norm(p - c, axis=1) - r).max() <= 1.5 * tol:
        return "ring", c, r
    # start at the sharpest corner, so that no side is cut in two by where the run happens to begin
    k = max(2, int(round(2.0 / 0.5)))
    a, b = p - np.roll(p, k, axis=0), np.roll(p, -k, axis=0) - p
    turn = np.abs(np.arctan2(a[:, 0] * b[:, 1] - a[:, 1] * b[:, 0], (a * b).sum(1)))
    p = np.roll(p, -int(turn.argmax()), axis=0)
    run = np.vstack([p, p[:1]])
    # a closed run has no chord: it is cut at the point farthest from its start and the two halves are fitted
    far = int(np.linalg.norm(run - run[0], axis=1).argmax())
    corners, bulges = [], []
    for lo, hi in ((0, far), (far, len(run) - 1)):
        pieces = []
        split_run(run[lo:hi + 1], tol, pieces)
        corners += [run[lo + i] for i, _, _ in pieces]
        bulges += [b for _, _, b in pieces]
    # a side too short to mean anything is dropped with its first corner
    K = 0
    while K != len(corners) and len(corners) > 3:
        K = len(corners)
        for i in range(K):
            if np.linalg.norm(corners[(i + 1) % K] - corners[i]) < 1.0:
                corners.pop(i)
                bulges.pop(i)
                break
    return "poly", np.array(corners), bulges


class Pulled:
    """Stacked slabs as numbers for fit.py. theta: the turn of the part's own directions on the page (degrees),
    then shared heights, corner coordinates along those directions (shared where a side runs along one of them, and
    between slabs where they are the same), bulges (times 10), circles."""

    tol = 0.08

    def __init__(self, slabs, origin, angle=3.0, snap=0.4, tol=0.3, alpha=None):
        """slabs: [(z0, z1, [("poly", corners, bulges, hole) | ("ring", centre, radius, hole)])], page x y, mm."""
        self.origin = np.asarray(origin, float)
        self.middle = tuple(self.origin)
        if alpha is None:  # the part's own directions: where most of the straight sides' length points, quarter turns apart
            acc = 0j
            for _, _, loops in slabs:
                for l in loops:
                    if l[0] == "poly":
                        c, b = l[1], l[2]
                        for k in range(len(c)):
                            d = c[(k + 1) % len(c)] - c[k]
                            if b[k] == 0:
                                acc += np.hypot(*d) * np.exp(4j * np.arctan2(d[1], d[0]))
            alpha = float(np.degrees(np.angle(acc) / 4)) if abs(acc) > 0 else 0.0
            # sides that do not come in quarter turns (a hexagon) cancel out: then the longest side leads
            sides = [(np.hypot(*(l[1][(k + 1) % len(l[1])] - l[1][k])), l[1][(k + 1) % len(l[1])] - l[1][k])
                     for _, _, loops in slabs for l in loops if l[0] == "poly" for k in range(len(l[1])) if l[2][k] == 0]
            if sides and abs(acc) < 0.5 * sum(s[0] for s in sides):
                d = max(sides, key=lambda s: s[0])[1]
                alpha = float(np.degrees(np.arctan2(d[1], d[0])))
                alpha = (alpha + 45) % 90 - 45
        vals = [alpha]
        reg = {"u": [], "v": [], "z": []}

        def shared(kind, value):
            for v, i in reg[kind]:
                if abs(v - value) <= snap:
                    return i
            vals.append(float(value))
            reg[kind].append((float(value), len(vals) - 1))
            return len(vals) - 1

        def own(value):
            vals.append(float(value))
            return len(vals) - 1

        ca, sa = np.cos(np.radians(alpha)), np.sin(np.radians(alpha))
        lean = np.tan(np.radians(angle))
        self.slabs = []
        for z0, z1, loops in slabs:
            s = {"z0": -1 if z0 <= 1e-9 else shared("z", z0), "z1": shared("z", z1), "loops": [],
                 "nz": max(2, int(round((z1 - z0) / 2.0)) + 1)}
            for l in loops:
                if l[0] == "ring":
                    rel = np.asarray(l[1], float) - self.origin
                    s["loops"].append({"kind": "ring", "c": (own(rel[0] * ca + rel[1] * sa), own(-rel[0] * sa + rel[1] * ca)),
                                       "r": own(l[2]), "hole": bool(l[3]), "m": max(24, int(round(2 * np.pi * l[2] / 1.5)))})
                    continue
                rel = np.asarray(l[1], float) - self.origin
                uv = np.c_[rel[:, 0] * ca + rel[:, 1] * sa, -rel[:, 0] * sa + rel[:, 1] * ca]
                K = len(uv)
                b = list(l[2])
                kinds = []
                for k in range(K):
                    d = uv[(k + 1) % K] - uv[k]
                    kind = ""
                    if b[k] == 0:
                        if abs(d[1]) <= max(tol, lean * abs(d[0])):
                            kind = "u"  # runs along u: its two ends share v
                        elif abs(d[0]) <= max(tol, lean * abs(d[1])):
                            kind = "v"
                    kinds.append(kind)
                # corners tied together: same u across a "v" side, same v across a "u" side
                gu, gv = list(range(K)), list(range(K))

                def tie(g, i, j):
                    a, c = g[i], g[j]
                    for t in range(K):
                        if g[t] == c:
                            g[t] = a
                for k in range(K):
                    if kinds[k] == "v":
                        tie(gu, k, (k + 1) % K)
                    if kinds[k] == "u":
                        tie(gv, k, (k + 1) % K)
                iu, iv = [0] * K, [0] * K
                for g, col, out, name in ((gu, 0, iu, "u"), (gv, 1, iv, "v")):
                    for cls in set(g):
                        members = [t for t in range(K) if g[t] == cls]
                        value = float(np.mean(uv[members, col]))
                        idx = shared(name, value) if len(members) > 1 else own(value)
                        for t in members:
                            out[t] = idx
                ib = [own(x * 10) if x != 0 else -1 for x in b]
                count = [max(1, int(round(np.linalg.norm(uv[(k + 1) % K] - uv[k]) / 1.5))) for k in range(K)]
                s["loops"].append({"kind": "poly", "iu": iu, "iv": iv, "ib": ib, "hole": bool(l[3]), "count": count,
                                   "kinds": kinds})
            self.slabs.append(s)
        self.theta0 = np.array(vals, float)
        self.free = np.ones(len(vals), bool)
        self.limit = np.full(len(vals), 2.0)
        for s in self.slabs:
            for l in s["loops"]:
                if l["kind"] == "poly":
                    for i in l["ib"]:
                        if i >= 0:
                            self.limit[i] = 0.3

    def keep(self, th):
        return th

    # ----- outlines in the part's own directions -----
    def corners(self, th, l):
        return np.c_[th[l["iu"]], th[l["iv"]]], [th[i] / 10 if i >= 0 else 0.0 for i in l["ib"]]

    def to_page(self, th, uv):
        a = np.radians(th[0])
        return self.origin + np.c_[uv[:, 0] * np.cos(a) - uv[:, 1] * np.sin(a), uv[:, 0] * np.sin(a) + uv[:, 1] * np.cos(a)]

    def turn(self, th, n):
        a = np.radians(th[0])
        return np.c_[n[:, 0] * np.cos(a) - n[:, 1] * np.sin(a), n[:, 0] * np.sin(a) + n[:, 1] * np.cos(a)]

    def walk(self, th, l):
        """Points round a loop with the two outward normals at each, and which of them are corners."""
        sign = -1.0 if l["hole"] else 1.0
        if l["kind"] == "ring":
            a = np.arange(l["m"]) * 2 * np.pi / l["m"]
            n = np.c_[np.cos(a), np.sin(a)]
            return np.array([th[l["c"][0]], th[l["c"][1]]]) + th[l["r"]] * n, sign * n, sign * n, np.zeros(len(a), bool)
        c, b = self.corners(th, l)
        K = len(c)
        pts, n1, n2, ends = [], [], [], []
        for k in range(K):
            p, q = c[k], c[(k + 1) % K]
            m = l["count"][k]
            t = (np.arange(m) + 0.5) / m
            if b[k] == 0 or np.linalg.norm(q - p) < 1e-9:
                d = (q - p) / max(np.linalg.norm(q - p), 1e-9)
                nrm = sign * np.array([d[1], -d[0]])
                pts += list(p + t[:, None] * (q - p))
                n1 += [nrm] * m
                n2 += [nrm] * m
                ends.append((nrm, nrm))
            else:
                cc, rad, a0, sweep = arc_of(p, q, b[k])
                ang = a0 + sweep * t
                sg = sign * (1 if sweep > 0 else -1)
                pts += list(cc + rad * np.c_[np.cos(ang), np.sin(ang)])
                n1 += list(sg * np.c_[np.cos(ang), np.sin(ang)])
                n2 += list(sg * np.c_[np.cos(ang), np.sin(ang)])
                ends.append((sg * np.array([np.cos(a0), np.sin(a0)]), sg * np.array([np.cos(a0 + sweep), np.sin(a0 + sweep)])))
        is_corner = [False] * len(pts)
        for k in range(K):
            pts.append(c[k])
            n1.append(ends[k - 1][1])
            n2.append(ends[k][0])
            is_corner.append(True)
        return np.array(pts), np.array(n1), np.array(n2), np.array(is_corner)

    def flat(self, th, l, step=1.0):
        if l["kind"] == "ring":
            a = np.arange(48) * 2 * np.pi / 48
            return np.array([th[l["c"][0]], th[l["c"][1]]]) + th[l["r"]] * np.c_[np.cos(a), np.sin(a)]
        c, b = self.corners(th, l)
        pts = []
        for k in range(len(c)):
            pts += arc_points(c[k], c[(k + 1) % len(c)], b[k], step) if b[k] else [c[k]]
        return np.array(pts)

    def heights(self, th, s):
        return (th[s["z0"]] if s["z0"] >= 0 else 0.0), th[s["z1"]]

    def samples(self, th):
        P, N1, N2 = [], [], []
        up = np.array([0.0, 0.0, 1.0])
        for s in self.slabs:
            z0, z1 = self.heights(th, s)
            for l in s["loops"]:
                uv, a, b, corner = self.walk(th, l)
                xy, a, b = self.to_page(th, uv), self.turn(th, a), self.turn(th, b)
                a3, b3 = np.c_[a, np.zeros(len(a))], np.c_[b, np.zeros(len(b))]
                for i, t in enumerate(np.linspace(0, 1, s["nz"])):
                    P.append(np.c_[xy, np.full(len(xy), z0 + t * (z1 - z0))])
                    N1.append(a3)
                    second = b3.copy()
                    if i == 0:
                        second[~corner] = -up
                    elif i == s["nz"] - 1:
                        second[~corner] = up
                    N2.append(second)
        return np.concatenate(P), np.concatenate(N1), np.concatenate(N2)

    def mesh(self, th):
        quads, caps = [], []
        for s in self.slabs:
            z0, z1 = self.heights(th, s)
            top, bottom = [], []
            for l in s["loops"]:
                xy = self.to_page(th, self.flat(th, l))
                nxt = np.roll(xy, -1, axis=0)
                lo, hi = np.full(len(xy), z0), np.full(len(xy), z1)
                quads.append(np.stack([np.c_[xy, lo], np.c_[nxt, lo], np.c_[nxt, hi], np.c_[xy, hi]], 1))
                top.append(np.c_[xy, hi])
                bottom.append(np.c_[xy, lo])
            caps += [top, bottom]
        return {"quads": np.concatenate(quads), "caps": caps}, None

    def footprint(self, th):
        return np.concatenate([self.to_page(th, self.flat(th, l)) for l in self.slabs[0]["loops"]])

    def raw(self, th):
        """Back to what __init__ takes (page x y), for tidying and building again."""
        out = []
        for s in self.slabs:
            z0, z1 = self.heights(th, s)
            loops = []
            for l in s["loops"]:
                if l["kind"] == "ring":
                    c = self.to_page(th, np.array([[th[l["c"][0]], th[l["c"][1]]]]))[0]
                    loops.append(("ring", c, float(th[l["r"]]), l["hole"]))
                else:
                    c, b = self.corners(th, l)
                    loops.append(("poly", self.to_page(th, c), list(b), l["hole"]))
            out.append((float(z0), float(z1), loops))
        return out

    def recipe(self, th, scan_middle):
        """types.ts Recipe in the model.stl frame whose middle stands at `scan_middle` on the page. The frame's x
        is the part's own first direction. Page to model frame turns y over, so every loop is walked backwards to
        stay counterclockwise (a bulge keeps its sign: turned over once by the mirror, once by the walk)."""
        a = np.radians(th[0])
        r4 = lambda v: round(float(v), 4)

        def outline(l):
            if l["kind"] == "ring":
                return {"c": [r4(th[l["c"][0]]), r4(-th[l["c"][1]])], "r": r4(th[l["r"]])}
            c, b = self.corners(th, l)
            K = len(c)
            c = c * [1, -1]
            order = [0] + list(range(K - 1, 0, -1))
            sides = []
            for j in range(K):
                to = c[order[(j + 1) % K]]
                bulge = b[(K - j - 1) % K]
                sides.append({"kind": "arc", "to": [r4(to[0]), r4(to[1])], "bulge": round(float(bulge), 5)} if bulge
                             else {"kind": "line", "to": [r4(to[0]), r4(to[1])]})
            return {"start": [r4(c[0][0]), r4(c[0][1])], "sides": sides}

        slabs = []
        for s in self.slabs:
            z0, z1 = self.heights(th, s)
            outers = [l for l in s["loops"] if not l["hole"]]
            holes = [l for l in s["loops"] if l["hole"]]
            regions = [{"outer": outline(l), "holes": [], "_p": self.flat(th, l)} for l in outers]
            for hl in holes:
                pt = self.flat(th, hl)[0]
                for reg in regions:
                    if cv2.pointPolygonTest(reg["_p"].astype(np.float32), (float(pt[0]), float(pt[1])), False) >= 0:
                        reg["holes"].append(outline(hl))
                        break
            for reg in regions:
                del reg["_p"]
            slabs.append({"z0": r4(z0), "z1": r4(z1), "regions": regions})
        o = self.origin - scan_middle
        return {"kind": "prism",
                "frame": {"o": [r4(o[0]), r4(-o[1]), 0.0], "x": [round(float(np.cos(a)), 6), round(float(-np.sin(a)), 6), 0.0],
                          "y": [round(float(np.sin(a)), 6), round(float(np.cos(a)), 6), 0.0], "z": [0.0, 0.0, 1.0]},
                "slabs": slabs}


def tidy(raw, tol=0.15):
    """After the numbers are settled: an arc hardly off its chord becomes a line, a corner on the straight line
    between its neighbours goes, a loop left with fewer than three corners goes."""
    out = []
    for z0, z1, loops in raw:
        new = []
        for l in loops:
            if l[0] == "ring":
                new.append(l)
                continue
            c, b = [np.asarray(x, float) for x in l[1]], list(l[2])
            for k in range(len(c)):
                if b[k] and abs(b[k]) * np.linalg.norm(c[(k + 1) % len(c)] - c[k]) < tol:
                    b[k] = 0.0
            k = 0
            while len(c) > 3 and k < len(c):
                K = len(c)
                p, q, r = c[k - 1], c[k], c[(k + 1) % K]
                if b[k - 1] == 0 and b[k] == 0:
                    d = r - p
                    n = np.linalg.norm(d)
                    off = abs(d[0] * (q - p)[1] - d[1] * (q - p)[0]) / n if n > 1e-9 else 0.0
                    if off < tol or np.linalg.norm(q - p) < 1.5:  # (a side under 1.5 mm is the fit's, not the part's)
                        c.pop(k)
                        b.pop(k)
                        k = max(k - 1, 0)
                        continue
                k += 1
            if len(c) >= 3:
                new.append(("poly", np.array(c), b, l[3]))
        if new and z1 - z0 > 0.3:
            out.append((z0, z1, new))
    return out


def start(F, axes, floor, tol, log=None):
    """The slabs as the hull shows them: [(z0, z1, loops)] for Pulled, or None when the hull has no slab."""
    runs, area, iou = plateaus(F, axes)
    if log:
        log("    level cuts mm2: " + " ".join(f"{a:.0f}" for a in area))
        log("    same as next:   " + " ".join(f"{a:.2f}" for a in iou))
        log(f"    slabs at levels {runs}")
    if not runs:
        return None
    dz = axes[2][1] - axes[2][0]
    slabs, last_top = [], 0.0
    for n, (k, m) in enumerate(runs):
        G = np.median(F[:, :, k:m + 1], axis=2)
        loops = []
        for p, hole in loops_of(G, axes):
            f = fit_loop(p, tol)
            loops.append((f[0], f[1], f[2], hole))
        if not loops:
            continue
        # a slab starts where the one below ends: what lies between is the fill no outline can see through
        z0 = last_top
        z1 = float(axes[2][m] + dz / 2)
        slabs.append((z0, z1, loops))
        last_top = z1
    return slabs or None


def peel(F, axes, floor, tol, log=None):
    """A second reading of the hull for when its level cuts never settle (rough cutouts, or a wide foot whose
    fill tapers all the way up a thin web): the part taken as at most two slabs, a base and a top. The top's
    outline is the cut just under the roof; the base's is the widest cut near the page; the base ends where what
    the hull holds outside the top's outline starts to shrink. fit.py settles the heights after."""
    M = F > 0
    cell = (axes[0][1] - axes[0][0]) * (axes[1][1] - axes[1][0])
    area = M.reshape(-1, M.shape[2]).sum(0) * cell
    live = np.nonzero(area >= 15)[0]
    if len(live) < 3:
        return None
    dz = axes[2][1] - axes[2][0]
    iou = lambda a, b: (M[:, :, a] & M[:, :, b]).sum() / max((M[:, :, a] | M[:, :, b]).sum(), 1)
    k1 = int(live.max())
    while k1 > 1 and iou(k1, k1 - 1) < 0.9:  # down through the roof
        k1 -= 1
    k1 = max(k1 - 1, 0)
    span = slice(max(k1 - 2, 0), k1 + 1)
    low = int(np.argmax(area[:min(6, k1 + 1)]))
    base_span = slice(max(low - 1, 0), min(low + 2, k1 + 1))

    def loops(sl):
        out = []
        for p, hole in loops_of(np.median(F[:, :, sl], axis=2), axes):
            f = fit_loop(p, tol)
            out.append((f[0], f[1], f[2], hole))
        return out

    z_top = float(axes[2][k1] + dz / 2)
    if iou(low, k1) >= 0.9:
        one = loops(slice(low, k1 + 1))
        return [(0.0, z_top, one)] if one else None
    top = (np.median(F[:, :, span], axis=2) > 0).astype(np.uint8)
    near = cv2.dilate(top, np.ones((5, 5), np.uint8)) > 0
    beyond = np.array([(M[:, :, k] & ~near).sum() for k in range(M.shape[2])]) * cell
    full = beyond[base_span].max()
    ks = [k for k in range(low, k1) if beyond[k] >= 0.9 * full]
    h1 = float(axes[2][max(ks)] + dz / 2) if ks else float(axes[2][low] + dz / 2)
    a, b = loops(base_span), loops(span)
    if log:
        log(f"    base and top: base to {h1:.1f} (cut at level {low}), top to {z_top:.1f} (cut at level {k1})")
    if not a or not b or h1 >= z_top - 1:
        return None
    return [(0.0, h1, a), (h1, z_top, b)]
