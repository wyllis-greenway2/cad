# usage: adjust.py <dir, after world.py> : all six cameras solved together from the matched spots and the hand-picked ones.
import sys, numpy as np, cv2, pycolmap
from scipy.optimize import least_squares
from common import load, project, centre, ray
from marks import SPOTS
d = sys.argv[1]
z = np.load(f"{d}/cams.npz")
def unpack(a): return (a[:9].reshape(3, 3), a[9:12], a[12], a[13:15], a[15])
cams = {int(k): unpack(z[k]) for k in z.files}
m = pycolmap.Reconstruction(f"{d}/sparse/0")
size = {n: np.array(cv2.imread(f"{d}/m{n}.png", 0).shape[::-1]) for n in range(1, 7)}
wide = {n: (2000 if n == 1 else 924) for n in range(1, 7)}
spots = {name: {n: np.array(p, float) * size[n][0] / wide[n] for n, p in v.items()} for name, v in SPOTS.items()}
f, k = cams[2][2], cams[2][4]
auto = [2, 3, 4, 5]
# the matched spots, carried into the flat-floor millimetre world
P3 = np.array([p.xyz for p in m.points3D.values()]); ids = list(m.points3D.keys())
obs = {n: [] for n in auto}
for i in m.images.values():
    if not i.has_pose: continue
    n = int(i.name[1])
    for pt in i.points2D:
        if pt.has_point3D(): obs[n].append((ids.index(pt.point3D_id), pt.xy / 2))
def triangulate(seen, use):
    A, b = np.zeros((3, 3)), np.zeros(3)
    for n, p in seen:
        v = ray(use[n], p[None])[0]; M = np.eye(3) - np.outer(v, v); A += M; b += M @ centre(use[n])
    return np.linalg.solve(A, b)
W = np.array([triangulate([(n, p) for n in auto for j, p in obs[n] if j == i], cams) for i in range(len(P3))])

def look_at(at, eye):
    fwd = at - eye; fwd /= np.linalg.norm(fwd)
    right = np.cross(fwd, [0, 0, 1.0]); right /= np.linalg.norm(right); down = np.cross(fwd, right)
    R = np.stack([right, down, fwd])
    return R, -R @ eye

def camera(n, q):
    return (cv2.Rodrigues(q[:3])[0], q[3:6], f, size[n] / 2, k)

def solve(free, fixed, names, starts, iters):
    """Cameras in `free` and the named spots, together."""
    best = None
    for start in starts:
        cur = dict(fixed); cur.update({n: c for n, c in start.items()})
        S0 = []
        for name in names:
            seen = [(n, p) for n, p in spots[name].items() if n in cur]
            if len([1 for n, _ in seen if n in fixed]) >= 2: S0.append(triangulate([(n, p) for n, p in seen if n in fixed], cur))
            else:
                n, p = seen[0]; v = ray(cur[n], p[None])[0]; C = centre(cur[n])
                S0.append(C + v * max((60 - C[2]) / v[2], 100))       # (the side fittings are about this high)
        x0 = np.r_[np.concatenate([np.r_[cv2.Rodrigues(start[n][0])[0].ravel(), start[n][1]] for n in free]), np.ravel(S0)]
        def res(x):
            use = dict(fixed)
            for i, n in enumerate(free): use[n] = camera(n, x[6 * i:6 * i + 6])
            S = x[6 * len(free):].reshape(-1, 3)
            out = []
            for s, name in zip(S, names):
                for n, p in spots[name].items():
                    if n not in use: continue
                    q, depth = project(s, use[n])
                    out.extend((q - p) if depth > 50 else [500, 500])
                out.append(min(s[2], 0) * 0.5); out.append(max(s[2] - 200, 0) * 0.5)
            for n in auto:
                if n in free:
                    q, _ = project(W[[j for j, _ in obs[n]]], use[n])
                    out.extend(((q - np.array([p for _, p in obs[n]])) * 0.25).ravel())
            return np.array(out)
        r = least_squares(res, x0, loss="soft_l1", f_scale=6, x_scale="jac", max_nfev=iters)
        if best is None or r.cost < best[0].cost:
            use = dict(fixed)
            for i, n in enumerate(free): use[n] = camera(n, r.x[6 * i:6 * i + 6])
            best = (r, use, r.x[6 * len(free):].reshape(-1, 3))
    return best

fixed = {n: cams[n] for n in auto}
rng = np.random.default_rng(2)
def guess():
    a = rng.uniform(0, 2 * np.pi); r = rng.uniform(600, 1300); h = rng.uniform(100, 800)
    at = np.array([rng.uniform(-200, 200), 0, 80.0])
    R, t = look_at(at, at + [r * np.cos(a), r * np.sin(a), h])
    return (R, t, f, None, k)
def guess_cam(n): g = guess(); return (g[0], g[1], f, size[n] / 2, k)
names = list(SPOTS)
# the front photo first (random starting places, the best few solved properly), then the sixth against the spots that gives
without = {name: {n: p for n, p in v.items() if n != 6} for name, v in spots.items()}
every, spots = spots, without
starts = [{1: guess_cam(1)} for _ in range(60)]
rough = sorted(starts, key=lambda s: solve([1], fixed, names, [s], 12)[0].cost)[:6]
r, use, S = solve([1], fixed, names, rough, 400)
spots = every
have = [(s, spots[name][6]) for s, name in zip(S, names) if 6 in spots[name] and name != "barcode"]     # (that one was picked wrong)
del spots["barcode"][6]
X, x = np.array([h[0] for h in have]), np.array([h[1] for h in have])
K = np.array([[f, 0, size[6][0] / 2], [0, f, size[6][1] / 2], [0, 0, 1.0]])
ok, rv, tv = cv2.solvePnP(X, x, K, np.array([k, 0, 0, 0.0]), flags=cv2.SOLVEPNP_SQPNP)
use[6] = (cv2.Rodrigues(rv)[0], tv.ravel(), f, size[6] / 2, k)
r, use, S = solve([1, 2, 3, 4, 5, 6], {}, names, [use], 400)
for n in range(1, 7):
    miss = [np.linalg.norm(project(s, use[n])[0] - spots[name][n]) for s, name in zip(S, names) if n in spots[name]]
    print(f"photo {n}: stands {centre(use[n]).round()} mm, hand spots miss {np.median(miss):.0f} px (worst {max(miss):.0f})")

# carve once over a wide floor, and turn the world so the thing lies along x in the middle
from common import masks, carve
from skimage import measure
sds = masks(d, use)
for again in range(2):
    x, y, zz = np.arange(-1400, 1400, 10.0), np.arange(-1400, 1400, 10.0), np.arange(0, 320, 8.0)
    lab = measure.label(carve(use, sds, x, y, zz) > 0)
    idx = np.argwhere(lab == 1 + np.argmax(np.bincount(lab.ravel())[1:]))
    w = np.stack([x[idx[:, 0]], y[idx[:, 1]], zz[idx[:, 2]]], 1)
    axis = np.linalg.svd(w[:, :2] - w[:, :2].mean(0), full_matrices=False)[2][0]
    if (w[:, :2] @ axis > np.median(w[:, :2] @ axis)).sum() == 0: axis = -axis
    Rz = np.array([[axis[0], axis[1], 0], [-axis[1], axis[0], 0], [0, 0, 1]])
    q = w @ Rz.T; mid = (q.max(0) + q.min(0)) / 2; mid[2] = 0
    grow = 1070.0 / np.ptp(q[:, 0])
    use = {n: (c[0] @ Rz.T, grow * (c[1] + c[0] @ Rz.T @ mid), c[2], c[3], c[4]) for n, c in use.items()}
    print("first shape: long", round(float(np.ptp(q[:, 0]) * grow)), "wide", round(float(np.ptp(q[:, 1]) * grow)), "high", round(float(q[:, 2].max() * grow)), "mm")
for n in range(1, 7): print(f"photo {n} now at", centre(use[n]).round())
np.savez(f"{d}/cams2.npz", **{str(n): np.r_[c[0].ravel(), c[1], c[2], c[3], c[4]] for n, c in use.items()})
