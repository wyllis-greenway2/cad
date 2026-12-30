# usage: build.py <dir read.py has filled> : one solid from the two views, as sphinx.stl, with renders.
# The marks below (where the base stands in each picture) are read off the two sphinx pictures by hand.
import sys, struct
import numpy as np, cv2
from scipy import ndimage
from skimage import measure
d = sys.argv[1]
fr, sr = np.load(f"{d}/front.npy"), np.load(f"{d}/side.npy")
fm = cv2.imread(f"{d}/front_mask.png", 0) > 127
def largest(m):
    lab, n = ndimage.label(m)
    return ndimage.binary_fill_holes(lab == 1 + np.argmax(ndimage.sum(m, lab, range(1, n + 1))))
sm = largest(ndimage.binary_opening(sr > 0.22, iterations=2))   # (by depth alone: the colour cut took in the shadow)

CX, TOP_F, FOOT = 700, 1065, -294                    # front: the middle, the base's top row, the base's bottom
LEFT_S, TOP_S, RIGHT_S, K = 137, 745, 1628, 1025 / 690  # side: the base's ends and top row; front pixels per side pixel
HALF, LONG = 425, (RIGHT_S - LEFT_S) * K             # the base's half width and length
V = 3.5                                              # voxel, in front pixels

X = np.arange(-470, 470 + V, V); Y = np.arange(-24, LONG + 24, V); Z = np.arange(FOOT - 12, 1050, V)
at = lambda a, x, y, order=1: ndimage.map_coordinates(a, [y, x], order=order, mode="nearest")

# the front view over (x, z): the silhouette, and how far back the front surface lies
XX, ZZ = np.meshgrid(X, Z, indexing="ij")
u, v = XX + CX, TOP_F - ZZ
fmask = fm.copy(); fmask[TOP_F:, CX - HALF:CX + HALF] = True   # (the picture cuts the base off: it is a box)
v_in = np.minimum(v, fr.shape[0] - 1)
def rise_f(px, py): return float(np.median(fr[py - 6:py + 6, px - 6:px + 6]))
def yside(x): return (x - LEFT_S) * K
# The depth model's number is no measure of distance, so it is tied to the side view at places seen in both: a paw's front, the nose, the chin,
# the neck, the chest between the legs and the headdress's flap. Between them it is read off; the base is a box with its front carving.
spots = [(450, 1000, 215), (698, 335, 582), (700, 450, 610), (700, 530, 655), (700, 760, 700), (470, 600, 650), (460, 330, 735)]
marks = sorted((rise_f(px, py), yside(x)) for px, py, x in spots)
r_, y_ = [m[0] for m in marks], np.maximum.accumulate([m[1] for m in marks][::-1])[::-1]
print("front marks (rise, y):", [(round(r, 2), round(y)) for r, y in marks])
body_y = np.interp(at(fr, u, v_in), r_, y_)
# the base's carving: what of the picture's light is darker than round about is cut in
def grooves(name, sigma=9):
    g = cv2.imread(f"{d}/{name}.jpg", 0).astype(np.float32)
    local = np.sqrt(np.maximum(ndimage.gaussian_filter(g * g, 30) - ndimage.gaussian_filter(g, 30) ** 2, 1))
    dark = np.clip((ndimage.gaussian_filter(g, sigma) - ndimage.gaussian_filter(g, 1.5)) / np.maximum(local, 14), 0, 1)
    return ndimage.gaussian_filter(dark, 1.2).astype(np.float32)
base_y = np.where(ZZ > -250, at(grooves("front"), u, v_in) * 22, 0)
yfront = np.where(ZZ < 0, base_y, body_y)
sdf = lambda m: ndimage.distance_transform_edt(m) - ndimage.distance_transform_edt(~m)
fd = at(sdf(fmask).astype(np.float32), u, np.clip(v, 0, fr.shape[0] - 1))
# half width of the front silhouette at each height
half = np.array([np.abs(X[fd[:, k] > 0]).max() if (fd[:, k] > 0).any() else 0 for k in range(len(Z))])
half = ndimage.median_filter(half, 5)

# the side view over (y, z): the silhouette, how rounded it is, and its fine relief
YY, ZS = np.meshgrid(Y, Z, indexing="ij")
us, vs = YY / K + LEFT_S, TOP_S - ZS / K
smask = sm.copy(); smask[TOP_S:int(TOP_S - FOOT / K), LEFT_S:RIGHT_S] = True
smask[int(TOP_S - FOOT / K):] = False
sd = at(sdf(smask).astype(np.float32), us, vs) * K
inner = np.clip(at(ndimage.distance_transform_edt(smask).astype(np.float32), us, vs) * K / 190, 0, 1)
body = at(ndimage.gaussian_filter(np.where(sm, sr, 0), 6).astype(np.float32), us, vs)
bulk = np.clip((body - 0.45) / 0.45, 0, 1)
fine = sr - ndimage.gaussian_filter(sr, 7)
detail = np.clip(at(fine.astype(np.float32), us, vs) * 420, -16, 16) * (sd > 6)
round_ = 0.22 + 0.58 * np.sqrt(inner * (2 - inner)) + 0.2 * bulk
cut = np.where((ZS < -38 * 1.2) & (ZS > -240), at(grooves("side", 6), us, vs) * 14, 0)
W = np.where(ZS < 0, HALF - cut, half[None, :] * round_ + detail)   # half width over (y, z)

vol = np.empty((len(X), len(Y), len(Z)), np.float32)
for i, x in enumerate(X):
    side = np.minimum(sd, W - abs(x))
    front = np.minimum(fd[i][None, :], Y[:, None] - yfront[i][None, :])
    f = np.minimum(side, front)
    # the base is a box, its front face carved
    low = ZS < 0
    box = np.minimum(np.minimum(W - abs(x), np.minimum(Y[:, None] - np.where(Z < 0, yfront[i], base_y[i])[None, :], LONG - YY)), np.minimum(-ZS + 6, ZS - FOOT))
    f = np.where(low, box, np.maximum(f, np.where(ZS < 6, box, -99)))
    vol[i] = np.clip(f, -8, 8)
vol[[0, -1]] = -8; vol[:, [0, -1]] = -8; vol[:, :, [0, -1]] = -8
vol = ndimage.gaussian_filter(vol, 0.7)
lab, n = ndimage.label(vol > 0)
if n > 1:
    keep = 1 + np.argmax(ndimage.sum(vol > 0, lab, range(1, n + 1)))
    vol[(lab > 0) & (lab != keep)] = -1
verts, faces, _, _ = measure.marching_cubes(vol, 0, spacing=(V, V, V))
verts += [X[0], Y[0], Z[0]]
mm = 300 / LONG                                      # the base made 300 mm long
P = (verts * mm).astype(np.float32)
import fast_simplification
P, faces = fast_simplification.simplify(P, faces.astype(np.int32), target_count=480000)   # (a mesh body in the app holds 500,000)
P = P.astype(np.float32)
tri = P[faces]
nrm = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]); nrm /= np.maximum(np.linalg.norm(nrm, axis=1)[:, None], 1e-9)
# turned outwards
if np.einsum("ij,ij->i", tri[:, 0], np.cross(tri[:, 1], tri[:, 2])).sum() < 0: tri = tri[:, ::-1]; nrm = -nrm
rec = np.zeros(len(tri), dtype=[("n", "<f4", 3), ("v", "<f4", (3, 3)), ("a", "<u2")]); rec["n"] = nrm; rec["v"] = tri
open(f"{d}/sphinx.stl", "wb").write(b"\0" * 80 + struct.pack("<I", len(tri)) + rec.tobytes())
print(len(tri), "triangles; size mm", (P.max(0) - P.min(0)).round())

def render(az, el, w=900, h=700):
    a, e = np.radians(az), np.radians(el)
    eye = np.array([np.cos(e) * np.sin(a), -np.cos(e) * np.cos(a), np.sin(e)])   # az 0: from the front
    right = np.array([np.cos(a), np.sin(a), 0]); up = np.cross(eye, right)
    c = (P.max(0) + P.min(0)) / 2
    q = tri - c
    px, py, pz = q @ right, q @ up, (q @ eye).mean(1)
    s = 0.92 * min(w / (px.max() - px.min()), h / (py.max() - py.min()))
    pts = np.stack([w / 2 + (px - (px.max() + px.min()) / 2) * s, h / 2 - (py - (py.max() + py.min()) / 2) * s], 2)
    pts = (pts * 16).astype(np.int32)
    light = eye + 0.9 * up - 0.7 * right; light /= np.linalg.norm(light)
    shade = 50 + 190 * np.clip(nrm @ light, 0, 1)
    img = np.full((h * 1, w), 245, np.uint8)
    for i in np.argsort(pz):
        if nrm[i] @ eye > 0: cv2.fillConvexPoly(img, pts[i], int(shade[i]), cv2.LINE_8, 4)
    return img
views = [render(0, 5), render(90 * -1, 5), render(-40, 22), render(140, 25)]
cv2.imwrite(f"{d}/views.png", np.vstack([np.hstack(views[:2]), np.hstack(views[2:])]))
