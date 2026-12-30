# usage: build.py <dir, after depths.py> : one solid from the six photos (object.stl), renders (views.png), and the photos beside it (match.png).
#  1. carved: what every cut-out covers.  2. its height, along its length, from the top edge of the lowest photo.
#  3. surface detail pressed on from whichever photos see each part best, as the impression tool does from one.
import sys, struct, numpy as np, cv2, fast_simplification
from scipy import ndimage, sparse
from skimage import measure
from common import project, centre, ray, masks, carve
d = sys.argv[1]
z_ = np.load(f"{d}/cams2.npz")
cams = {int(k): (z_[k][:9].reshape(3, 3), z_[k][9:12], z_[k][12], z_[k][13:15], z_[k][15]) for k in z_.files}
sds = masks(d, cams)
V = 2.5
x, y, z = np.arange(-570, 570, V), np.arange(-260, 260, V), np.arange(-6, 240, V)
vol = carve(cams, {n: s + 1.5 for n, s in sds.items()}, x, y, z).clip(-20, 20)     # (a pixel or so of give for the cameras)

# footprint, from the middle heights where the sides are well seen; and the height along the length
foot = (vol[:, :, (z > 25) & (z < 90)] > 0).mean(2) > 0.5
low = min(cams, key=lambda n: centre(cams[n])[2])
C = centre(cams[low]); m = sds[low] > 0
cols = np.nonzero(m.any(0))[0][::3]
tops = np.stack([cols, m[:, cols].argmax(0)], 1).astype(float)
hx, hz = [], []
for v in ray(cams[low], tops):
    ts = np.arange(200, 2500, 2.0); P = C + v * ts[:, None]
    ij = np.round((P[:, :2] - [x[0], y[0]]) / V).astype(int)
    ok = (ij >= 0).all(1) & (ij[:, 0] < len(x)) & (ij[:, 1] < len(y))
    got = np.nonzero(ok)[0][foot[ij[ok, 0], ij[ok, 1]]]
    if len(got): hx.append(P[got[0] + 4, 0]); hz.append(P[got[0] + 4, 2])          # (a little in from the edge: it is rounded)
hx, hz = np.array(hx), np.array(hz)
order = np.argsort(hx); hx, hz = hx[order], hz[order]
height = np.array([np.median(hz[np.abs(hx - a) < 30]) if (np.abs(hx - a) < 30).any() else np.nan for a in x])
good = ~np.isnan(height); height = ndimage.gaussian_filter1d(np.interp(x, x[good], height[good]), 8)
print(f"lowest photo: {low}, {C[2]:.0f} mm up. Height along the object, mm:", height[::40].round())

body = np.minimum(vol, ndimage.gaussian_filter(np.where(foot[:, :, None], 20.0, -20.0).astype(np.float32), (2, 2, 0)))
top = height[:, None, None] - z[None, None, :]
body = np.minimum(body, np.minimum(top, 20))
body = np.minimum(body, z[None, None, :])                                          # flat on the floor
# round the edges a little, evenly
body = ndimage.gaussian_filter(body.astype(np.float32), 1.8)
lab = measure.label(body > 0); body[(lab > 0) & (lab != 1 + np.argmax(np.bincount(lab.ravel())[1:]))] = -1
body[[0, -1]] = -5; body[:, [0, -1]] = -5; body[:, :, [0, -1]] = -5
v, f, _, _ = measure.marching_cubes(body, 0, spacing=(V, V, V)); v += [x[0], y[0], z[0]]
if len(f) > 430000: v, f = fast_simplification.simplify(v.astype(np.float32), f.astype(np.int32), target_count=430000)
v = v.astype(float); f = f.astype(np.int64)
t = v[f]
if np.einsum("ij,ij->i", t[:, 0], np.cross(t[:, 1], t[:, 2])).sum() < 0: f = f[:, ::-1]

def normals(P):
    n = np.cross(P[f[:, 1]] - P[f[:, 0]], P[f[:, 2]] - P[f[:, 0]]); out = np.zeros_like(P)
    for k in range(3): np.add.at(out, f[:, k], n)
    return out / np.maximum(np.linalg.norm(out, axis=1)[:, None], 1e-12)
E = np.vstack([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]])
A = sparse.coo_matrix((np.ones(len(E)), (E[:, 0], E[:, 1])), shape=(len(v), len(v))).tocsr(); A = (A + A.T) > 0; A = A.astype(float)
A = sparse.diags(1 / np.maximum(np.asarray(A.sum(1)).ravel(), 1)) @ A
for _ in range(4): v = 0.5 * v + 0.5 * (A @ v)

# detail: per photo, what stands proud of its surroundings (depth model), and thin bright or dark lines; taken where the photo looks squarely
N = normals(v); total = np.zeros(len(v)); weight = np.zeros(len(v))
for n, cam in cams.items():
    mask = sds[n] > 0
    grey = cv2.imread(f"{d}/f{n}.jpg", 0); grey = cv2.resize(grey, mask.shape[::-1], interpolation=cv2.INTER_AREA).astype(np.float32)
    dist = np.load(f"{d}/depth{n}.npy")
    def high(a, s):
        k = ndimage.gaussian_filter(mask.astype(np.float32), s)
        return np.where(mask, a - ndimage.gaussian_filter(np.where(mask, a, 0), s) / np.maximum(k, 1e-3), 0)
    depth_at = float(np.median(dist[mask]))
    px_mm = depth_at / cam[2]
    proud = np.clip(-high(dist, 14 / px_mm), -8, 8)
    line = np.clip(high(ndimage.gaussian_filter(grey, 0.8), 6 / px_mm) / 45, -1, 1)
    rel = np.clip(ndimage.gaussian_filter(proud, 1.0) * 0.7 + line * 1.6, -4, 4) * np.clip(sds[n] / 6, 0, 1)
    p, depth = project(v, cam)
    # which vertices this photo sees: the nearest at each spot
    h, w = mask.shape
    ij = np.clip(np.round(p / 2).astype(int), 0, [w // 2 - 1, h // 2 - 1])
    near = np.full((h // 2, w // 2), np.inf)
    mids = v[f].mean(1); pm, dm = project(mids, cam)
    allp = np.vstack([p, pm]); alld = np.r_[depth, dm]
    aij = np.clip(np.round(allp / 2).astype(int), 0, [w // 2 - 1, h // 2 - 1])
    np.minimum.at(near, (aij[:, 1], aij[:, 0]), alld)
    near = ndimage.minimum_filter(near, 3)
    seen = depth < near[ij[:, 1], ij[:, 0]] + 8
    to = centre(cam) - v; face = (N * to).sum(1) / np.linalg.norm(to, axis=1)
    wt = seen * np.clip((face - 0.25) / 0.75, 0, 1) ** 4 / (px_mm ** 2)
    total += wt * ndimage.map_coordinates(rel, [p[:, 1], p[:, 0]], order=1); weight += wt
    N_ = None
move = total / np.maximum(weight, 1e-9) * np.clip(weight / 0.02, 0, 1)
move = 0.6 * move + 0.4 * (A @ move)
v = v + N * move[:, None]
v[:, 2] = np.maximum(v[:, 2], 0)

tri = v[f].astype(np.float32)
nrm = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]); nrm /= np.maximum(np.linalg.norm(nrm, axis=1)[:, None], 1e-9)
rec = np.zeros(len(tri), dtype=[("n", "<f4", 3), ("v", "<f4", (3, 3)), ("a", "<u2")]); rec["n"] = nrm; rec["v"] = tri
open(f"{d}/object.stl", "wb").write(b"\0" * 80 + struct.pack("<I", len(tri)) + rec.tobytes())
print(len(tri), "triangles; size mm", (v.max(0) - v.min(0)).round())

def draw(img, pts, order, shade):
    for i in order: cv2.fillConvexPoly(img, pts[i], int(shade[i]), cv2.LINE_8, 4)
def render(az, el, w=1200, h=700):
    a, e = np.radians(az), np.radians(el)
    eye = np.array([np.cos(e) * np.sin(a), -np.cos(e) * np.cos(a), np.sin(e)])
    right = np.array([np.cos(a), np.sin(a), 0]); up = np.cross(eye, right)
    q = tri - (v.max(0) + v.min(0)) / 2
    px, py, pz = q @ right, q @ up, (q @ eye).mean(1)
    s = 0.93 * min(w / (px.max() - px.min()), h / (py.max() - py.min()))
    pts = (np.stack([w / 2 + (px - (px.max() + px.min()) / 2) * s, h / 2 - (py - (py.max() + py.min()) / 2) * s], 2) * 16).astype(np.int32)
    light = eye * 0.5 + up * 0.7 - right * 0.6; light /= np.linalg.norm(light)
    img = np.full((h, w), 245, np.uint8); keep = np.nonzero(nrm @ eye > 0)[0]
    draw(img, pts, keep[np.argsort(pz[keep])], 50 + 195 * np.clip(nrm @ light, 0, 1))
    return img
views = [render(0, 89), render(35, 35), render(0, 5), render(180, 10), render(-120, 30), render(100, 30)]
cv2.imwrite(f"{d}/views.png", np.vstack([np.hstack(views[i:i + 2]) for i in (0, 2, 4)]))
# from each photo's own camera
pairs = []
for n, cam in cams.items():
    p, depth = project(tri.astype(float), cam)
    h, w = sds[n].shape
    light = cam[0].T @ np.array([-0.4, -0.7, -0.6]); light /= np.linalg.norm(light)
    img = np.full((h, w), 235, np.uint8)
    keep = np.nonzero(((centre(cam) - tri[:, 0]) * nrm).sum(1) > 0)[0]
    draw(img, (p * 16).astype(np.int32), keep[np.argsort(-depth.mean(1)[keep])], 45 + 200 * np.clip(nrm @ light, 0, 1))
    photo = cv2.resize(cv2.imread(f"{d}/f{n}.jpg"), (w, h), interpolation=cv2.INTER_AREA)
    outline = cv2.findContours(img.copy() * 0 + 0, cv2.RETR_LIST, cv2.CHAIN_APPROX_SIMPLE)
    ys, xs = np.nonzero(sds[n] > 0); pad = 60
    box = (slice(max(ys.min() - pad, 0), ys.max() + pad), slice(max(xs.min() - pad, 0), xs.max() + pad))
    both = np.hstack([photo[box], cv2.cvtColor(img[box], cv2.COLOR_GRAY2BGR)])
    pairs.append(cv2.resize(both, (1600, int(1600 * both.shape[0] / both.shape[1]))))
    cov = np.zeros((h, w), np.uint8); draw(cov, (p * 16).astype(np.int32), keep, np.full(len(tri), 1))
    print(f"photo {n}: outline overlap {((cov > 0) & (sds[n] > 0)).sum() / ((cov > 0) | (sds[n] > 0)).sum():.3f}")
cv2.imwrite(f"{d}/match.png", np.vstack([pairs[i - 1] for i in (1, 2, 6)]))
cv2.imwrite(f"{d}/match2.png", np.vstack([pairs[i - 1] for i in (3, 4, 5)]))
