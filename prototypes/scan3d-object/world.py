# usage: world.py <dir, after poses.py and cut.py> : the floor laid flat, the size set, and the photos that would not place themselves placed
# against a first rough shape. Writes cams.npz (in millimetres, z up from the floor, x along the object).
import sys, sqlite3, numpy as np, cv2
from skimage import measure
from common import load, project, centre, ray, floor, masks, carve
d = sys.argv[1]
LONG = 1070.0                                                     # the size is not in the photos: a guess at the case's length, mm
cams, pts = load(d)
o, up, on = floor(cams, pts)
print("placed:", sorted(cams), "| spots on the floor:", on, "of", len(pts))
e1 = np.cross(up, [1.0, 0, 0]); e1 /= np.linalg.norm(e1); e2 = np.cross(up, e1)
def moved(cam, R, o, s):                                          # world' = s R (world - o)
    Rc, t, f, c, k = cam
    return (Rc @ R.T, s * (t + Rc @ o), f, c, k)
R = np.stack([e1, e2, up])
cams = {n: moved(c, R, o, 1.0) for n, c in cams.items()}
# the top-down photo's cut-out thrown on the floor says about where the object is
m = cv2.imread(f"{d}/m2.png", 0) > 127
ys, xs = np.nonzero(m); px = np.stack([xs, ys], 1)[::97].astype(float)
C = centre(cams[2]); v = ray(cams[2], px); foot = C + v * (-C[2] / v[:, 2])[:, None]
mid = foot[:, :2].mean(0); axis = np.linalg.svd(foot[:, :2] - mid, full_matrices=False)[2][0]
s = LONG / np.ptp((foot[:, :2] - mid) @ axis)                     # (first go: the floor shadow is a little longer than the thing)
Rz = np.array([[axis[0], axis[1], 0], [-axis[1], axis[0], 0], [0, 0, 1]])
cams = {n: moved(c, Rz, np.r_[mid, 0], s) for n, c in cams.items()}
for again in range(2):
    sds = masks(d, cams)
    x, y, z = np.arange(-750, 750, 8.0), np.arange(-450, 450, 8.0), np.arange(0, 320, 6.0)
    vol = carve(cams, sds, x, y, z)
    lab, n = measure.label(vol > 0, return_num=True)
    big = 1 + np.argmax(np.bincount(lab.ravel())[1:]); idx = np.argwhere(lab == big)
    w = np.stack([x[idx[:, 0]], y[idx[:, 1]], z[idx[:, 2]]], 1)
    mid = (w[:, :2].max(0) + w[:, :2].min(0)) / 2; axis = np.linalg.svd(w[:, :2] - w[:, :2].mean(0), full_matrices=False)[2][0]
    if axis[0] < 0: axis = -axis
    Rz = np.array([[axis[0], axis[1], 0], [-axis[1], axis[0], 0], [0, 0, 1]])
    s = LONG / np.ptp(w[:, :2] @ axis)
    cams = {n_: moved(c, Rz, np.r_[mid, 0], s) for n_, c in cams.items()}
    print("rough shape: long", LONG, "wide", round(float(np.ptp(w @ np.array([-axis[1], axis[0], 0])) * s)), "high", round(float(w[:, 2].max() * s)), "mm")

# place the rest: spots matched with a placed photo are thrown from that photo onto the rough shape (or the floor), then resected
sds = masks(d, cams); vol = carve(cams, sds, x, y, z)
from scipy import ndimage
def inside(X): return ndimage.map_coordinates(vol, [(X[:, 0] - x[0]) / 8, (X[:, 1] - y[0]) / 8, X[:, 2] / 6], order=1, cval=-99) > 0
db = sqlite3.connect(f"{d}/db.db")
names = {int(nm[1]): i for i, nm in db.execute("select image_id,name from images")}
def keys(i):
    r, c, b = db.execute("select rows,cols,data from keypoints where image_id=?", (i,)).fetchone()
    return np.frombuffer(b, np.float32).reshape(r, c)[:, :2] / 2
def matches(a, b):
    i, j = names[a], names[b]; lo, hi = min(i, j), max(i, j)
    for table in ("two_view_geometries", "matches"):
        row = db.execute(f"select rows,cols,data from {table} where pair_id=?", (lo * 2147483647 + hi,)).fetchone()
        if row and row[0]:
            m = np.frombuffer(row[2], np.uint32).reshape(row[0], row[1])
            yield table, (m if i == lo else m[:, ::-1])
for n in [n for n in range(1, 7) if n not in cams]:
    X3, x2 = [], []
    for other in list(cams):
        for table, mm in matches(other, n):
            if table != "matches": continue
            a, b = keys(names[other])[mm[:, 0]], keys(names[n])[mm[:, 1]]
            C = centre(cams[other]); v = ray(cams[other], a)
            on_case = ndimage.map_coordinates(sds[other], [a[:, 1], a[:, 0]], order=1) > 0
            hit = np.full((len(a), 3), np.nan)
            ts = np.arange(200, 4000, 6.0)
            for k in range(len(a)):
                if on_case[k]:
                    line = C + v[k] * ts[:, None]; got = np.nonzero(inside(line))[0]
                    if len(got): hit[k] = line[got[0]]
                elif v[k, 2] < -0.05:
                    hit[k] = C + v[k] * (-C[2] / v[k, 2])
            ok = ~np.isnan(hit[:, 0]); X3.append(hit[ok]); x2.append(b[ok])
    X3, x2 = np.concatenate(X3), np.concatenate(x2)
    w_, h_ = sds_shape = cv2.imread(f"{d}/m{n}.png", 0).shape[::-1]
    any_cam = next(iter(cams.values())); f, k = any_cam[2], any_cam[4]
    K = np.array([[f, 0, w_ / 2], [0, f, h_ / 2], [0, 0, 1]]); dist = np.array([k, 0, 0, 0])
    ok, rv, tv, inl = cv2.solvePnPRansac(X3.astype(np.float64), x2.astype(np.float64), K, dist, reprojectionError=8, iterationsCount=20000, confidence=0.999)
    count = 0 if inl is None else len(inl)
    print(f"photo {n}: {len(X3)} borrowed spots, {count} agree")
    if ok and count >= 12:
        cams[n] = (cv2.Rodrigues(rv)[0], tv.ravel(), f, np.array([w_ / 2, h_ / 2]), k)
        C = centre(cams[n]); print("   stands", C.round(), "mm")
np.savez(f"{d}/cams.npz", **{str(n): np.r_[c[0].ravel(), c[1], c[2], c[3], c[4]] for n, c in cams.items()})
for n, c in cams.items(): print(n, "at", centre(c).round())
