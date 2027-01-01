# Parts with a known true surface, noisy "scans" of them, their true sharp edges, and how far a result is from the truth.
#   python shapes.py make <dir>     writes <name>.bin (triangle soup, float32) and edges.json
#   python shapes.py score <dir>    reads every <name>__<recipe>.bin and writes scores.json
import json, os, sys, glob
import numpy as np
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "../scan-fresh/fit"))
import carve

norm = lambda a: np.linalg.norm(a, axis=-1)
def box(p, c, h):
    q = np.abs(p - c) - h
    return -(norm(np.maximum(q, 0)) + np.minimum(q.max(1), 0))
def cyl(p, c, r, h):
    a = np.hypot(p[:, 0] - c[0], p[:, 1] - c[1]) - r; b = np.abs(p[:, 2] - c[2]) - h
    return -(np.hypot(np.maximum(a, 0), np.maximum(b, 0)) + np.minimum(np.maximum(a, b), 0))
def capsule(p, a, b, r):
    a, b = np.array(a, float), np.array(b, float)
    t = np.clip((p - a) @ (b - a) / ((b - a) @ (b - a)), 0, 1)
    return r - norm(p - a - t[:, None] * (b - a))
def hexprism(p):
    s = np.max([p[:, 0] * np.cos(a) + p[:, 1] * np.sin(a) for a in np.arange(6) * np.pi / 3], axis=0) - 25
    return -np.maximum(s, np.abs(p[:, 2] - 15) - 15)
def mug(p):  # a body 84 across and 96 high, and a round handle 13 thick
    body = cyl(p, [0, 0, 48], 42, 48)
    x, y, z = p[:, 0] - 40, p[:, 1], p[:, 2] - 50
    ring = np.hypot(np.hypot(x, z) - 27, y)
    handle = np.where(x > -2, 6.5 - ring, -100.0)
    return np.maximum(body, handle)

SH = {
    "mug": (mug, (-42, -42, 0), (74, 42, 96)),
    "lbracket": (lambda p: np.maximum(box(p, [0, 0, 6], [35, 20, 6]), box(p, [-28, 0, 28], [7, 20, 28])), (-35, -20, 0), (35, 20, 56)),
    "steps": (lambda p: np.max([box(p, [0, 0, 6], [36, 24, 6]), box(p, [-8, 0, 18], [24, 18, 6]), box(p, [-16, 0, 30], [14, 12, 6])], axis=0), (-36, -24, 0), (36, 24, 36)),
    "hexagon": (hexprism, (-29, -29, 0), (29, 29, 30)),
    "peg": (lambda p: np.maximum(cyl(p, [0, 0, 5], 30, 5), cyl(p, [0, 0, 30], 12, 20)), (-30, -30, 0), (30, 30, 50)),
    "figure": (lambda p: np.max([22 - norm(p - [0, 0, 22]), 14 - norm(p - [0, 0, 50]), capsule(p, [0, 0, 30], [30, 0, 48], 6), capsule(p, [0, 0, 30], [-28, 8, 16], 7)], axis=0), (-36, -22, 0), (36, 22, 64)),
}

def line(a, b):
    a, b = np.array(a, float), np.array(b, float); n = int(norm(b - a)) + 1
    return (a + (b - a) * np.linspace(0, 1, n + 1)[:, None]).tolist()
def circle(r, z):
    a = np.linspace(0, 2 * np.pi, int(2 * np.pi * r) + 1)
    return np.stack([r * np.cos(a), r * np.sin(a), np.full(len(a), z)], 1).tolist()
def rect(x0, x1, y0, y1, z):
    c = [(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)]
    return [line(c[i], c[(i + 1) % 4]) for i in range(4)]
def edges(name):  # the drags a person would make: one along each sharp edge
    if name == "mug": return [circle(42, 96), circle(42, 0)]
    if name == "peg": return [circle(30, 0), circle(30, 10), circle(12, 50), circle(12, 10)]
    if name == "hexagon":
        c = [(25 / np.cos(np.pi / 6) * np.cos(a), 25 / np.cos(np.pi / 6) * np.sin(a)) for a in np.arange(6) * np.pi / 3 + np.pi / 6]
        return [line((*c[i], z), (*c[(i + 1) % 6], z)) for z in (0, 30) for i in range(6)] + [line((*q, 0), (*q, 30)) for q in c]
    if name == "steps":
        out = rect(-36, 36, -24, 24, 0) + rect(-36, 36, -24, 24, 12) + rect(-32, 16, -18, 18, 24) + rect(-30, -2, -12, 12, 36)
        return out
    if name == "lbracket":
        out = rect(-35, 35, -20, 20, 0) + rect(-35, -21, -20, 20, 56)
        out += [line((35, -20, 12), (35, 20, 12)), line((-21, -20, 12), (-21, 20, 12)), line((-21, -20, 12), (35, -20, 12)), line((-21, 20, 12), (35, 20, 12))]
        out += [line((-21, y, 12), (-21, y, 56)) for y in (-20, 20)]
        return out
    return []

def make(name, sdf, lo, hi, seed, step=1.4):
    carve.VOXEL = step
    axes = [np.arange(lo[i] - 4, hi[i] + 4, step) for i in range(3)]
    p = np.stack(np.meshgrid(*axes, indexing="ij"), -1).reshape(-1, 3)
    v, t = carve.surface(sdf(p).reshape([len(a) for a in axes]).astype(np.float32), axes)
    r = np.random.default_rng(seed)
    fn = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]); n = np.zeros_like(v)
    for k in range(3): np.add.at(n, t[:, k], fn)
    n /= np.maximum(norm(n), 1e-12)[:, None]
    lump = sum(np.sin(v @ d / 1.9 + ph) for d, ph in ((r.standard_normal(3) / 1.7, r.uniform(0, 6)) for _ in range(6)))
    w = v + n * (0.45 * lump / np.std(lump) + 0.2 * r.standard_normal(len(v)))[:, None]
    return w[t].astype(np.float32)

def score(name, path, drags):
    sdf = SH[name][0]
    v = np.fromfile(path, np.float32).reshape(-1, 3, 3).astype(float)
    a, b, c = v[:, 0], v[:, 1], v[:, 2]
    fn = np.cross(b - a, c - a); area = norm(fn)
    rng = np.random.default_rng(0)
    k = rng.choice(len(v), 30000, p=area / area.sum())
    u = rng.random((len(k), 2)); f = u.sum(1) > 1; u[f] = 1 - u[f]
    P = a[k] + (b[k] - a[k]) * u[:, :1] + (c[k] - a[k]) * u[:, 1:]
    e = np.abs(sdf(P))
    # how far the way a triangle faces is from the way the true surface faces there: the bumps the eye sees
    g = np.stack([sdf(P + d) - sdf(P - d) for d in np.eye(3) * 0.05], 1)
    g = -g / np.maximum(norm(g), 1e-12)[:, None]
    m = fn[k] / np.maximum(area[k], 1e-12)[:, None]
    turn = np.degrees(np.arccos(np.clip(np.abs((g * m).sum(1)), -1, 1)))
    out = {"off": float(e.mean()), "worst": float(np.percentile(e, 98)), "turn": float(np.median(turn))}
    if drags:
        E = np.concatenate([np.array(d) for d in drags])
        near = np.zeros(len(P), bool)
        for i in range(0, len(P), 2000):
            near[i:i + 2000] = norm(P[i:i + 2000, None] - E[None]).min(1) < 2.5
        out["edge"] = float(e[near].mean())
    if name == "mug":
        hand = (P[:, 0] > 44) & (P[:, 2] > 12) & (P[:, 2] < 88)
        join = (np.hypot(P[:, 0], P[:, 1]) > 40) & (P[:, 0] > 34) & (P[:, 0] <= 47) & (np.abs(P[:, 1]) < 12) & ((np.abs(P[:, 2] - 77) < 13) | (np.abs(P[:, 2] - 23) < 13))
        for key, part in (("handle", hand), ("join", join), ("body", ~hand & ~join)):
            out[key] = float(e[part].mean()); out[key + "_turn"] = float(np.median(turn[part]))
    return out

if __name__ == "__main__":
    what, d = sys.argv[1], sys.argv[2]
    if what == "make":
        for i, (n, (f, lo, hi)) in enumerate(SH.items()): make(n, f, lo, hi, i + 5).tofile(f"{d}/{n}.bin")
        json.dump({n: edges(n) for n in SH}, open(f"{d}/edges.json", "w"))
    else:
        E = json.load(open(f"{d}/edges.json"))
        out = {}
        for path in sorted(glob.glob(f"{d}/*__*.bin")):
            n, recipe = os.path.basename(path)[:-4].split("__")
            if n in SH: out.setdefault(n, {})[recipe] = score(n, path, E[n])
        json.dump(out, open(f"{d}/scores.json", "w"), indent=1)
