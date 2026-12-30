# usage: solve.py <dir lion.py has filled> : the lion adjusted until it matches all four pictures at once, as solved.stl, with renders.
# Each picture's camera is found by laying the model's outline over the picture's; then the surface is moved, a little at a time, towards every
# picture's outline and modelling together. Where a picture is far from the model (it shows another pose) it is not listened to.
import sys, struct
import numpy as np, cv2, fast_simplification
from scipy import ndimage, sparse
from scipy.optimize import minimize
from scipy.sparse.linalg import cg
d = sys.argv[1]
raw = np.frombuffer(open(f"{d}/lion.stl", "rb").read()[84:], dtype=[("n", "<f4", 3), ("v", "<f4", (3, 3)), ("a", "<u2")])["v"].reshape(-1, 3)
V0, F0 = np.unique(raw.round(3), axis=0, return_inverse=True)
F0 = F0.reshape(-1, 3).astype(np.int32)
def simpler(n):
    v, f = fast_simplification.simplify(V0.astype(np.float32), F0, target_count=n)
    return v.astype(np.float64), f.astype(np.int64)
VP, FP = simpler(16000)        # for finding the cameras
V, F = simpler(180000)         # the one that is moved
middle = (V0.max(0) + V0.min(0)) / 2

views = {}
for name, az in (("left", 90), ("right", -90), ("front", 30), ("back", 180)):
    m = cv2.imread(f"{d}/{name}_mask.png", 0) > 127
    views[name] = dict(mask=m, depth=np.load(f"{d}/{name}.npy"), start=az,
                       sd=(ndimage.distance_transform_edt(m) - ndimage.distance_transform_edt(~m)).astype(np.float32))

def project(P, cam, shape):
    """cam: turn, tip (degrees), how far (mm), focal (px), where the middle falls (px)."""
    az, el, dist, f, cx, cy = cam
    a, e = np.radians(az), np.radians(el)
    eye = np.array([np.cos(e) * np.sin(a), -np.cos(e) * np.cos(a), np.sin(e)])
    right = np.array([np.cos(a), np.sin(a), 0]); up = np.cross(eye, right)
    q = P - middle
    z = dist - q @ eye
    return np.stack([cx + f * (q @ right) / z, cy - f * (q @ up) / z], 1), z, eye, right, up

def outline(cam, mask, scale, P, T):
    p = project(P, cam, mask.shape)[0] * scale * 16
    img = np.zeros((int(mask.shape[0] * scale), int(mask.shape[1] * scale)), np.uint8)
    for t in p.astype(np.int32)[T]: cv2.fillConvexPoly(img, t, 1, cv2.LINE_8, 4)
    return img > 0

def fit(name):
    v = views[name]; m = v["mask"]
    small = cv2.resize(m.astype(np.uint8), (int(m.shape[1] * 0.25), int(m.shape[0] * 0.25)), interpolation=cv2.INTER_NEAREST) > 0
    ys, xs = np.nonzero(m)
    def loss(c):
        r = outline(c, m, 0.25, VP, FP)
        return 1 - (r & small).sum() / max((r | small).sum(), 1)
    best = None
    for az in ([v["start"]] if name in ("left", "right") else [v["start"] + k for k in (-20, -10, 0, 10, 20)]):
        dist = 1200.0
        p, z = project(VP, (az, 5, dist, 1.0, 0, 0), m.shape)[:2]
        f = (ys.max() - ys.min()) / (p[:, 1].max() - p[:, 1].min())
        c0 = np.array([az, 5, dist, f, (xs.min() + xs.max()) / 2 - f * (p[:, 0].max() + p[:, 0].min()) / 2, (ys.min() + ys.max()) / 2 - f * (p[:, 1].max() + p[:, 1].min()) / 2])
        steps = np.array([8, 5, 250, 0.08 * f, 30, 30])
        x = np.zeros(6)
        for again in range(2):
            res = minimize(lambda x: loss(c0 + x * steps), x, method="Nelder-Mead", options=dict(maxfev=500, xatol=0.01, initial_simplex=np.vstack([x, x + np.eye(6)])))
            x = res.x
        if best is None or res.fun < best[0]: best = (res.fun, c0 + x * steps)
    return best

cams = {}
for name in views:
    miss, cam = fit(name)
    cams[name] = cam
    print(f"{name}: turn {cam[0]:.0f}, tip {cam[1]:.0f}, distance {cam[2]:.0f} mm, outline overlap {1 - miss:.3f}")

def normals(P):
    n = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]])
    out = np.zeros_like(P)
    for k in range(3): np.add.at(out, F[:, k], n)
    return out / np.maximum(np.linalg.norm(out, axis=1)[:, None], 1e-12)
E = np.vstack([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]])
A = sparse.coo_matrix((np.ones(len(E) * 2), (np.r_[E[:, 0], E[:, 1]], np.r_[E[:, 1], E[:, 0]])), shape=(len(V), len(V))).tocsr()
A.data[:] = 1
A = sparse.diags(1 / np.maximum(np.asarray(A.sum(1)).ravel(), 1)) @ A
def spread(x, times):
    for _ in range(times): x = 0.3 * x + 0.7 * (A @ x)
    return x

def seen(P, cam, shape):
    """Which face is in front at each point of the picture, and the vertices seen."""
    p, z, eye = project(P, cam, shape)[:3]
    ids = np.zeros(shape, np.int32)
    pts = (p * 16).astype(np.int32)[F]
    for i in np.argsort(-z[F].mean(1)): cv2.fillConvexPoly(ids, pts[i], int(i) + 1, cv2.LINE_8, 4)
    vis = np.zeros(len(P), bool); vis[F[np.unique(ids[ids > 0]) - 1].ravel()] = True
    return p, z, eye, ids > 0, vis

def sample(a, p): return ndimage.map_coordinates(a, [p[:, 1], p[:, 0]], order=1, mode="nearest")

trust = {"left": 1.0, "right": 0.6, "front": 0.8, "back": 0.6}   # (left sets the pose)
start = V.copy()
import os
ONLY = os.environ.get("ONLY", "outline modelling even")   # (to try each force on its own)
def overlaps(P):
    out = {}
    for name, v in views.items():
        r = outline(cams[name], v["mask"], 1.0, P, F)
        out[name] = round(float((r & v["mask"]).sum() / (r | v["mask"]).sum()), 3)
    return out
before = overlaps(V)
# The surface moves only along its first directions, by one smooth amount solved for all of it at once: what each picture asks, weighed
# against neighbours staying together. No point goes further than REACH from where it was.
ROUNDS, REACH, STIFF = 16, float(os.environ.get("REACH", 3.5)), float(os.environ.get("STIFF", 3000))
N0 = normals(start)
L = sparse.eye(len(V)) - A
K = (STIFF * (L.T @ L) + 0.02 * sparse.eye(len(V))).tocsr()
u = np.zeros(len(V))
for it in range(ROUNDS):
    N = normals(V)
    total, weight = np.zeros(len(V)), np.zeros(len(V))
    for name, v in views.items():
        cam = cams[name]
        p, z, eye, sil, vis = seen(V, cam, v["mask"].shape)
        px = z / cam[3]                                                   # mm to a pixel, at each vertex
        face = N @ eye
        # the outline: a vertex at the model's edge goes out or in to meet the picture's edge, if that is near (far off is another pose)
        own = sample((ndimage.distance_transform_edt(sil) - ndimage.distance_transform_edt(~sil)).astype(np.float32), p)
        theirs = sample(v["sd"], p)
        edge = vis & (np.abs(own) < 2.5) & (np.abs(face) < 0.45) & (np.abs(theirs - own) < float(os.environ.get("NEAR", 9)))
        w = 3.0 * trust[name] * edge
        if "outline" in ONLY: total += w * (theirs - own) * px; weight += w
        # the modelling: the depth model's number against the model's own nearness; only what differs over a few millimetres counts
        inner = vis & (face > 0.4) & (sample(v["sd"], p) > 8)
        t = sample(v["depth"], p)
        M = np.stack([1000.0 / z, np.ones(len(V))], 1)
        c = np.linalg.lstsq(M[inner], t[inner], rcond=None)[0]
        keep = inner & (np.abs(t - M @ c) < 1.5 * np.std((t - M @ c)[inner]))
        c = np.linalg.lstsq(M[keep], t[keep], rcond=None)[0]
        if c[0] <= 0: continue
        gap = np.where(keep, np.clip((t - M @ c) / c[0] * z * z / 1000.0, -8, 8), 0)
        local = gap - spread(gap, 30) / np.maximum(spread(keep.astype(float), 30), 1e-3)
        w = float(os.environ.get("MODEL", 0.08)) * trust[name] * keep * face
        if "modelling" in ONLY: total += w * np.clip(local, -2.5, 2.5) * face; weight += w
    want = u + np.where(weight > 0, total / np.maximum(weight, 1e-9), 0)
    W = np.minimum(weight, 3.0)
    u = cg(sparse.diags(W) + K, W * want, x0=u, rtol=1e-4, maxiter=300, M=sparse.diags(1 / (W + K.diagonal())))[0]
    u = np.clip(u, -REACH, REACH)
    V = start + N0 * u[:, None]
    if it % 4 == 3: print("round", it + 1, overlaps(V), "moved mm, typical", round(float(np.median(np.abs(u))), 2), "most", round(float(np.abs(u).max()), 1))
print("outline overlap before", before)
print("outline overlap after ", overlaps(V))

tri = V[F].astype(np.float32)
nrm = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]); nrm /= np.maximum(np.linalg.norm(nrm, axis=1)[:, None], 1e-9)
rec = np.zeros(len(tri), dtype=[("n", "<f4", 3), ("v", "<f4", (3, 3)), ("a", "<u2")]); rec["n"] = nrm; rec["v"] = tri
open(f"{d}/solved.stl", "wb").write(b"\0" * 80 + struct.pack("<I", len(tri)) + rec.tobytes())

def render(P, az, el, w=1000, h=600):
    t = P[F]
    n = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]); n /= np.maximum(np.linalg.norm(n, axis=1)[:, None], 1e-9)
    a, e = np.radians(az), np.radians(el)
    eye = np.array([np.cos(e) * np.sin(a), -np.cos(e) * np.cos(a), np.sin(e)])
    right = np.array([np.cos(a), np.sin(a), 0]); up = np.cross(eye, right)
    q = t - middle
    px, py, pz = q @ right, q @ up, (q @ eye).mean(1)
    s = 0.92 * min(w / (px.max() - px.min()), h / (py.max() - py.min()))
    pts = (np.stack([w / 2 + (px - (px.max() + px.min()) / 2) * s, h / 2 - (py - (py.max() + py.min()) / 2) * s], 2) * 16).astype(np.int32)
    light = eye + 0.9 * up - 0.7 * right; light /= np.linalg.norm(light)
    shade = 45 + 195 * np.clip(n @ light, 0, 1)
    img = np.full((h, w), 245, np.uint8)
    for i in np.argsort(pz):
        if n[i] @ eye > 0: cv2.fillConvexPoly(img, pts[i], int(shade[i]), cv2.LINE_8, 4)
    return img
# before and after side by side, from each picture's own camera direction and one more angle
rows = []
for az, el in ((cams["front"][0], cams["front"][1]), (cams["left"][0], cams["left"][1]), (cams["back"][0], cams["back"][1]), (-40, 20)):
    rows.append(np.hstack([render(start, az, el), np.full((600, 8), 90, np.uint8), render(V, az, el)]))
cv2.imwrite(f"{d}/compare.png", np.vstack(rows))
# the pictures with the solved model's outline on them
tiles = []
for name, v in views.items():
    im = cv2.imread(f"{d}/{name}.png")
    r = outline(cams[name], v["mask"], 1.0, V, F).astype(np.uint8)
    cv2.drawContours(im, cv2.findContours(r, cv2.RETR_LIST, cv2.CHAIN_APPROX_SIMPLE)[0], -1, (0, 220, 0), 3)
    tiles.append(cv2.resize(im, (900, int(900 * im.shape[0] / im.shape[1]))))
h = max(t.shape[0] for t in tiles); tiles = [np.pad(t, ((0, h - t.shape[0]), (0, 0), (0, 0)), constant_values=255) for t in tiles]
cv2.imwrite(f"{d}/fit.png", np.vstack([np.hstack(tiles[:2]), np.hstack(tiles[2:])]))
