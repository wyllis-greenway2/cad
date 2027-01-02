# How far a scan's model is from the true part. Both are in page millimetres; the scan may name the page's corners
# from another end, so the four turns are tried and a small last shift is allowed (reported as `moved`).
import numpy as np
from scipy.spatial import cKDTree



MID = np.array([105.0, 148.5, 0.0])


def load_stl(path):
    data = open(path, "rb").read()
    if data[:5] == b"solid" and b"facet" in data[:400]:
        v = np.array([l.split()[1:4] for l in data.decode().split("\n") if l.strip().startswith("vertex")], float)
    else:
        n = np.frombuffer(data, "<u4", 1, 80)[0]
        rec = np.frombuffer(data, np.dtype([("n", "<f4", 3), ("v", "<f4", (3, 3)), ("a", "<u2")]), n, 84)
        v = rec["v"].reshape(-1, 3).astype(float)
    # the scan writes its model turned over about x and centred (up is +z); the truth is in page millimetres (up is -z)
    return v * [1, -1, -1] + [MID[0], MID[1], 0], np.arange(len(v)).reshape(-1, 3)


def sample(v, t, n, rng):
    a, b, c = v[t[:, 0]], v[t[:, 1]], v[t[:, 2]]
    area = np.linalg.norm(np.cross(b - a, c - a), axis=1)
    k = rng.choice(len(t), n, p=area / area.sum())
    u = rng.random((n, 2))
    flip = u.sum(1) > 1
    u[flip] = 1 - u[flip]
    return a[k] + (b[k] - a[k]) * u[:, :1] + (c[k] - a[k]) * u[:, 1:]


def turned(p, q):
    c, s = np.cos(q), np.sin(q)
    return (p - MID) @ np.array([[c, s, 0], [-s, c, 0], [0, 0, 1]]) + MID


def score(model_path, truth_v, truth_t):
    rng = np.random.default_rng(0)
    mv, mt = load_stl(model_path)
    if len(mt) < 20:
        return dict(grade="no model")
    m = sample(mv, mt, 30000, rng)
    g = sample(truth_v, truth_t, 30000, rng)
    # (what lies on the table cannot be seen by anyone)
    m, g = m[m[:, 2] < -1.5], g[g[:, 2] < -1.5]
    if len(m) < 100:
        return dict(grade="no model")
    tree = cKDTree(g)
    best = None
    for quarter in range(4):
        q = turned(m, quarter * np.pi / 2)
        q[:, :2] += (g[:, :2].min(0) + g[:, :2].max(0)) / 2 - (np.percentile(q[:, :2], 0.5, 0) + np.percentile(q[:, :2], 99.5, 0)) / 2
        d = tree.query(q[::20])[0]
        d = float(np.minimum(d, 10).mean())
        if best is None or d < best[0]:
            best = (d, q, quarter)
    _, q, quarter = best
    for _ in range(15):  # settle: a turn about the upright and a shift
        d, i = tree.query(q[::6])
        near = d < np.percentile(d, 70)
        a, b = q[::6][near], g[i[near]]
        ac, bc = a.mean(0), b.mean(0)
        x, y = a - ac, b - bc
        angle = np.arctan2((x[:, 0] * y[:, 1] - x[:, 1] * y[:, 0]).sum(), (x[:, :2] * y[:, :2]).sum())
        c, s = np.cos(angle), np.sin(angle)
        q = (q - ac) @ np.array([[c, s, 0], [-s, c, 0], [0, 0, 1]]) + bc
    acc = tree.query(q)[0]
    comp = cKDTree(q).query(g)[0]
    size_m = np.percentile(q, 99.7, 0) - np.percentile(q, 0.3, 0)
    size_g = g.max(0) - g.min(0)
    size_err = np.abs(size_m - size_g)
    tol = 3.0
    precision, recall = float((acc < tol).mean()), float((comp < tol).mean())
    f = 2 * precision * recall / max(precision + recall, 1e-9)
    worst_pct = float((size_err / np.maximum(size_g, 20)).max())
    if f >= 0.92 and (size_err <= np.maximum(3.0, 0.04 * size_g)).all():
        grade = "good"
    elif f >= 0.75 and (size_err <= np.maximum(6.0, 0.10 * size_g)).all():
        grade = "fair"
    else:
        grade = "bad"
    return dict(grade=grade, f=round(f, 3), acc=round(float(acc.mean()), 2), acc95=round(float(np.percentile(acc, 95)), 2),
                comp=round(float(comp.mean()), 2), comp95=round(float(np.percentile(comp, 95)), 2),
                size_mm=[round(float(x), 1) for x in size_m - size_g], size_pct=round(100 * worst_pct, 1), quarter=quarter)
