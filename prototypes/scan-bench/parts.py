# test parts from exact geometry. A part is a list of loops (outer first); a loop is a list of ('L',p,q) / ('A',c,r,a0,sweep) / ('C',c,r)
import math, numpy as np
TAU = 2 * math.pi
def V(*a): return np.array(a, float)
def C(x, y, r): return [('C', V(x, y), r)]
def poly(pts, radii=0.0):
    """polygon with filleted corners (radius 0: sharp)"""
    pts = [V(*p) for p in pts]; n = len(pts)
    radii = [radii] * n if np.isscalar(radii) else radii
    cut = []
    for i in range(n):
        a, b, c = pts[i - 1], pts[i], pts[(i + 1) % n]; r = radii[i]
        u = (a - b) / np.linalg.norm(a - b); v = (c - b) / np.linalg.norm(c - b)
        if r <= 0: cut.append((b, b, None)); continue
        th = math.acos(np.clip(u @ v, -1, 1)); d = r / math.tan(th / 2)
        p0, p1 = b + u * d, b + v * d
        cen = b + (u + v) / np.linalg.norm(u + v) * (r / math.sin(th / 2))
        a0 = math.atan2(*(p0 - cen)[::-1]); a1 = math.atan2(*(p1 - cen)[::-1])
        sw = (a1 - a0 + math.pi) % TAU - math.pi
        cut.append((p0, p1, ('A', cen, r, a0, sw)))
    out = []
    for i in range(n):
        p0, p1, arc = cut[i]
        if arc: out.append(arc)
        q = cut[(i + 1) % n][0]
        if np.linalg.norm(q - p1) > 1e-6: out.append(('L', p1, q))
    return out
def hull(circles):
    """outline round circles (convex), tangent lines between them: [(x,y,r)] counterclockwise"""
    n = len(circles); tang = []
    for i in range(n):
        x0, y0, r0 = circles[i]; x1, y1, r1 = circles[(i + 1) % n]
        d = math.hypot(x1 - x0, y1 - y0); base = math.atan2(y1 - y0, x1 - x0)
        ang = base - math.acos(np.clip((r0 - r1) / d, -1, 1))
        u = V(math.cos(ang), math.sin(ang))
        tang.append((V(x0, y0) + u * r0, V(x1, y1) + u * r1, ang))
    out = []
    for i in range(n):
        x, y, r = circles[i]; a0 = tang[i - 1][2]; a1 = tang[i][2]
        out.append(('A', V(x, y), r, a0, (a1 - a0) % TAU))
        out.append(('L', tang[i][0], tang[i][1]))
    return out
def slot(x0, y0, x1, y1, r):
    return hull([(x0, y0, r), (x1, y1, r)])
def samples(prim, step=0.15):
    if prim[0] == 'L':
        n = max(2, int(np.linalg.norm(prim[2] - prim[1]) / step) + 1)
        return prim[1] + (prim[2] - prim[1]) * np.linspace(0, 1, n)[:, None]
    c, r = prim[1], prim[2]; a0, sw = (0, TAU) if prim[0] == 'C' else (prim[3], prim[4])
    n = max(3, int(abs(sw) * r / step) + 1)
    a = a0 + sw * np.linspace(0, 1, n)
    return c + r * np.c_[np.cos(a), np.sin(a)]
def loop_points(loop, step=0.15): return np.vstack([samples(p, step) for p in loop])

def ring(cx, cy, R, n, r, a0=0): return [C(cx + R * math.cos(a0 + TAU * i / n), cy + R * math.sin(a0 + TAU * i / n), r) for i in range(n)]

def parts():
    P = {}
    P['plate'] = [poly([(0, 0), (120, 0), (120, 80), (0, 80)], 10)] + [C(x, y, 4) for x in (12, 108) for y in (12, 68)] + [C(60, 40, 18)]
    P['flange2'] = [hull([(0, 0, 12), (45, -18, 30), (90, 0, 12), (45, 18, 30)])] + [C(0, 0, 5.5), C(90, 0, 5.5), C(45, 0, 20)]
    P['flange3'] = [hull([(0, 0, 11), (70, 0, 11), (35, 60, 11)])] + [C(0, 0, 4.5), C(70, 0, 4.5), C(35, 60, 4.5), C(35, 22, 17)]
    P['flange4'] = [poly([(0, 0), (90, 0), (90, 90), (0, 90)], 14)] + [C(x, y, 6) for x in (14, 76) for y in (14, 76)] + [C(45, 45, 28)]
    P['round6'] = [C(0, 0, 60)] + ring(0, 0, 47, 6, 5) + [C(0, 0, 30)]
    P['washer'] = [C(0, 0, 30), C(0, 0, 16)]
    P['lbracket'] = [poly([(0, 0), (100, 0), (100, 30), (30, 30), (30, 80), (0, 80)], [4, 4, 4, 12, 4, 4])] + [C(15, 65, 5), C(15, 15, 5), C(85, 15, 5), C(55, 15, 5)]
    P['slots'] = [poly([(0, 0), (140, 0), (140, 70), (0, 70)], 6)] + [slot(20, 18, 55, 18, 6), slot(20, 52, 55, 52, 6), slot(85, 20, 120, 50, 5)]
    P['ports'] = [hull([(0, 0, 9), (100, 0, 9), (100, 56, 9), (0, 56, 9)])] + [poly([(12, 10), (42, 10), (42, 46), (12, 46)], 7), poly([(58, 10), (88, 10), (88, 46), (58, 46)], 7)] + [C(0, 0, 4), C(100, 0, 4), C(100, 56, 4), C(0, 56, 4), C(50, 4, 3.5), C(50, 52, 3.5)]
    P['head'] = [poly([(0, 6), (18, 6), (24, 0), (236, 0), (244, 8), (262, 8), (262, 70), (240, 70), (232, 84), (170, 84), (162, 76), (98, 76), (90, 84), (20, 84), (14, 72), (0, 72)], [3, 4, 3, 5, 3, 3, 8, 3, 3, 3, 4, 4, 3, 3, 3, 3])] + [C(36 + 63 * i, 41, 27) for i in range(4)] + [C(x, y, 4) for x in (8, 67.5, 130.5, 193.5, 253) for y in (16, 62)] + [C(x, 71, 2.5) for x in (36, 130.5, 193.5)]
    P['chamfer'] = [poly([(15, 0), (105, 0), (120, 15), (120, 45), (90, 75), (30, 75), (0, 45), (0, 15)], 0)] + [C(30, 25, 7), C(90, 25, 7), poly([(45, 40), (75, 40), (75, 60), (45, 60)], 0)]
    P['para'] = [poly([(0, 0), (90, 0), (125, 60), (35, 60)], [8, 3, 8, 3])] + [C(32, 18, 6), C(93, 42, 6)]
    P['hex'] = [poly([(50 * math.cos(TAU * i / 6), 50 * math.sin(TAU * i / 6)) for i in range(6)], 5)] + ring(0, 0, 32, 3, 5, .5) + [C(0, 0, 14)]
    P['tab'] = [poly([(0, 0), (60, 0), (60, 14), (72, 14), (72, 0), (110, 0), (110, 50), (74, 50), (74, 42), (56, 42), (56, 50), (0, 50)], [8, 2, 2, 2, 2, 8, 8, 2, 2, 2, 2, 8])] + [C(14, 25, 6), C(92, 25, 10)]
    return P
