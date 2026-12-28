"""Surface gap to the 180-frame network model. usage: score.py WORKDIR NAME..."""
import sys, numpy as np
W = sys.argv[1]
def surface(name, n):
    z = np.load(f"{W}/{name}/mesh_world.npz"); v, t = z["verts"], z["tris"]
    a, b, c = v[t[:, 0]], v[t[:, 1]], v[t[:, 2]]
    area = np.linalg.norm(np.cross(b - a, c - a), axis=1)
    rng = np.random.default_rng(0); i = rng.choice(len(t), n, p=area / area.sum())
    r, s = np.sqrt(rng.random(n))[:, None], rng.random(n)[:, None]
    pts = ((1 - r) * a[i] + r * (1 - s) * b[i] + r * s * c[i]).astype(np.float32)
    ref = np.load(f"{W}/traw/mesh_world.npz")["verts"]; mid = (ref.max(0) + ref.min(0)) / 2
    hidden = (np.linalg.norm(pts[:, :2] - mid[:2], axis=1) < 33) & (-pts[:, 2] > 12) & (-pts[:, 2] < 84)
    return pts[~hidden]  # outer surface only: nothing deep inside the mug
def gap(a, b):
    return np.concatenate([np.sqrt(((a[k:k+2000, None] - b[None]) ** 2).sum(-1).min(1)) for k in range(0, len(a), 2000)])
ref, few = surface("traw", 40000), surface("traw", 8000)
for name in sys.argv[2:]:
    d = np.r_[gap(surface(name, 8000), ref), gap(few, surface(name, 40000))]
    print(f"{name}: median {np.median(d):.2f} mm, 95% {np.percentile(d, 95):.2f}, 99% {np.percentile(d, 99):.2f}")
