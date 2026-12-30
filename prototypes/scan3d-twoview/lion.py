# usage: lion.py <dir lion_cut.py has filled> : one solid from the views, as lion.stl, with renders.
# The left view sets the pose; the legs and the tail are marked on it by hand; the back view gave the widths.
import sys, struct
import numpy as np, cv2, fast_simplification
from scipy import ndimage
from skimage import measure
d = sys.argv[1]
mask = cv2.imread(f"{d}/left_mask.png", 0) > 127
holes = ndimage.binary_fill_holes(mask) & ~mask
lab, n = ndimage.label(holes)
mask |= holes & np.isin(lab, 1 + np.nonzero(ndimage.sum(holes, lab, range(1, n + 1)) < 400)[0])   # (specks in the cut-out)
H, W = mask.shape
depth = np.load(f"{d}/left.npy")

def poly(pts):
    m = np.zeros((H, W), np.uint8); cv2.fillPoly(m, [np.array(pts)], 1); return m > 0
tail = mask & poly([(1205,235),(1300,280),(1405,335),(1480,315),(1505,245),(1475,180),(1430,165),(1385,205),(1355,190),(1355,150),(1435,125),(1530,165),(1570,260),(1540,340),(1450,390),(1370,375),(1260,325),(1210,285)])
far_front = mask & poly([(180,540),(280,490),(360,450),(480,460),(520,540),(440,575),(350,585),(310,660),(190,660)])
far_rear = mask & poly([(930,430),(1110,430),(1130,600),(1090,640),(1010,725),(875,725),(875,660),(990,590),(975,500)])
near_front = mask & poly([(560,420),(700,420),(730,490),(680,560),(620,640),(570,740),(395,745),(400,670),(490,630),(530,520)])
near_rear = mask & poly([(1050,300),(1220,290),(1290,380),(1340,490),(1405,520),(1450,735),(1290,735),(1290,690),(1340,650),(1300,590),(1190,540),(1080,470),(1040,380)])
far_front &= ~near_front
body = mask & ~tail & ~far_front & ~far_rear
body &= ~(near_front & (np.arange(H)[:, None] > 540)) & ~(near_rear & (np.arange(H)[:, None] > 500))
body = ndimage.binary_opening(body, iterations=2)
lab, n = ndimage.label(body); body = lab == 1 + np.argmax(ndimage.sum(body, lab, range(1, n + 1)))

# the far legs go on up, behind the body and the near legs, to meet it
def joined(leg, by=130):
    ys, xs = np.nonzero(leg)
    top = leg & (np.arange(H)[:, None] < ys.min() + 90)
    out = leg.copy()
    for k in range(5, by, 5): out[:-k] |= top[k:]
    return out & mask

# half width of the body along its length (left view's across), read off the back and front views
halfw = np.interp(np.arange(W), [125, 200, 270, 340, 450, 560, 680, 820, 900, 1060, 1180, 1280], [30, 70, 100, 145, 165, 155, 115, 92, 92, 115, 92, 45])
dist = ndimage.distance_transform_edt(body)
n_ = np.clip(dist / 110, 0, 1)
T_body = ndimage.gaussian_filter(np.sqrt(n_ * (2 - n_)), 3) * halfw[None, :]

def tube(part, most, grow=1.0):
    dd = ndimage.distance_transform_edt(part)
    r = np.minimum(ndimage.maximum_filter(dd, 75), most)
    r = np.maximum(ndimage.gaussian_filter(r, 8), 1)
    c = np.minimum(dd, r)
    return ndimage.gaussian_filter(np.sqrt(c * (2 * r - c)), 1.5) * grow

# the far legs were drawn a little short of the ground (perspective): stretched down
def lowered(part, by, from_):
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    yy = yy - by * np.clip((yy - from_) / (700 - from_), 0, 1)
    return ndimage.map_coordinates(part.astype(np.float32), [yy, xx], order=1) > 0.5

parts = [  # (silhouette, half thickness, how far off the middle: + the near side)
    (body, T_body, 0),
    (near_front, tube(near_front, 55, 1.05), 82),
    (near_rear, tube(near_rear, 62, 0.95), 80),
    (joined(far_front), tube(joined(far_front), 48), -68),
    (joined(lowered(far_rear, 26, 480)), tube(joined(lowered(far_rear, 26, 480)), 46), -66),
    (tail, tube(tail, 30), 0),
]

# surface relief: from each side's depth its broad swellings and fine modelling, and the fur's dark partings
def relief(name, flip):
    m = cv2.imread(f"{d}/{name}_mask.png", 0) > 127; dp = np.load(f"{d}/{name}.npy"); g = cv2.imread(f"{d}/{name}.png", 0).astype(np.float32)
    if flip: m, dp, g = m[:, ::-1], dp[:, ::-1], g[:, ::-1]
    ys, xs = np.nonzero(m); my, mx = np.nonzero(mask)
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    at = [ys.min() + (yy - my.min()) * (ys.max() - ys.min()) / (my.max() - my.min()), xs.min() + (xx - mx.min()) * (xs.max() - xs.min()) / (mx.max() - mx.min())]
    dp, g, m = (ndimage.map_coordinates(a.astype(np.float32), at, order=1) for a in (dp, g, m))
    inside = ndimage.gaussian_filter((m > 0.5).astype(np.float32), 14)
    broad = ndimage.gaussian_filter(np.where(m > 0.5, dp, 0), 14) / np.maximum(inside, 1e-3)
    muscle = np.clip((dp - broad) * 190, -18, 18)
    # where one thing stands in front of another the depth jumps: that is an edge, not a swelling of the surface
    jump = ndimage.maximum_filter((ndimage.gaussian_gradient_magnitude(dp, 2) > 0.012).astype(np.float32), 13)
    muscle = ndimage.gaussian_filter(muscle * (1 - ndimage.gaussian_filter(jump, 6)), 2)
    fine = np.clip((g - ndimage.gaussian_filter(g, 5)) / 40, -1, 1)
    mane = np.interp(np.arange(W), [130, 290, 340, 620, 720], [0, 0, 1, 1, 0])[None, :]
    out = muscle + ndimage.gaussian_filter(fine, 1.0) * (2.0 + 5.0 * mane)
    return np.where(m > 0.5, out, 0) * np.clip(ndimage.distance_transform_edt(mask) / 8, 0, 1)
rel = {1: relief("left", False), -1: relief("right", True)}

V = 2.5
my, mx = np.nonzero(mask)
X = np.arange(-190, 190 + V, V)                                  # across the lion
Y = np.arange(mx.min() - 8, mx.max() + 8, V)                     # along it, head first
Z = np.arange(-8, my.max() - my.min() + 40, V)                   # up from the ground
GROUND = 740
YY, ZZ = np.meshgrid(Y, Z, indexing="ij")
rows, cols = GROUND - ZZ, YY
at = lambda a: ndimage.map_coordinates(a.astype(np.float32), [rows, cols], order=1, mode="constant")
P = [(at(ndimage.distance_transform_edt(s) - ndimage.distance_transform_edt(~s)), at(t), c) for s, t, c in parts]
R = {k: at(v) for k, v in rel.items()}
vol = np.empty((len(X), len(Y), len(Z)), np.float32)

# The face, from the front view (which looks it squarely): how far back from the head's leading edge it lies, across and up.
fd_, fg_ = np.load(f"{d}/front.npy"), cv2.imread(f"{d}/front.png", 0).astype(np.float32)
MIDDLE = 712                                                     # the face's middle line in the front view
XF, ZF = np.meshgrid(X, Z, indexing="ij")
row = GROUND - ZF                                                # the left view's row, and the front view's for it (eyes, nose, mouth, chin)
frow = np.interp(row, [40, 185, 250, 320, 395, 520], [30, 178, 235, 318, 390, 520])
pick = lambda a, c, r: ndimage.map_coordinates(a, [r, c], order=1, mode="nearest")
lead = np.where(mask.any(1), np.argmax(mask, 1), mx.min()).astype(np.float32)     # the side outline's front edge, row by row
lead = ndimage.gaussian_filter1d(lead, 4)[np.clip(row, 0, H - 1).astype(int)]
smooth = ndimage.gaussian_filter(fd_, 2)
back = (pick(smooth, np.full_like(XF, MIDDLE), frow) - pick(smooth, MIDDLE + XF, frow)) * 330
dark = np.clip((ndimage.gaussian_filter(fg_, 6) - ndimage.gaussian_filter(fg_, 1.2)) / 30, 0, 1).astype(np.float32)
face_y = lead + np.clip(back, -14, 190) + pick(ndimage.gaussian_filter(dark, 1.0), MIDDLE + XF, frow) * 9
# (only the head: fading out above the ears' tops and under the chin)
on = np.clip((row - 60) / 50, 0, 1) * np.clip((470 - row) / 60, 0, 1)
rows = GROUND - ZZ
for i, x in enumerate(X):
    side = 1 if x >= 0 else -1
    best = np.full(YY.shape, -12.0, np.float32)
    for sd, t, c in P:
        thick = t + R[side] * np.clip(t / 30, 0, 1)
        off = c * np.clip((rows - 330) / 230, 0.45, 1)         # (a leg leaves the body's middle gradually)
        one = np.clip(np.minimum(sd, thick - abs(x - off)), -12, 12)
        near = np.maximum(10 - np.abs(one - best), 0)          # (parts run into each other, not edge on edge)
        best = np.maximum(best, one) + near * near / 40
    carve = np.clip(YY - face_y[i][None, :], -12, 12) * 1.0 + (1 - on[i][None, :] * np.clip((105 - abs(x)) / 30, 0, 1)) * 30
    best = np.where(YY < 520, np.minimum(best, carve), best)
    vol[i] = np.clip(best, -12, 12)
vol[[0, -1]] = -12; vol[:, [0, -1]] = -12; vol[:, :, [0, -1]] = -12
vol = ndimage.gaussian_filter(vol, 1.0)
lab, n = ndimage.label(vol > 0)
print("pieces:", n)
keep = 1 + np.argmax(ndimage.sum(vol > 0, lab, range(1, n + 1)))
vol[(lab > 0) & (lab != keep)] = -1
verts, faces, _, _ = measure.marching_cubes(vol, 0, spacing=(V, V, V))
verts += [X[0], Y[0], Z[0]]
mm = 300 / (mx.max() - mx.min())                                 # 300 mm from nose to tail
P3 = (verts * mm).astype(np.float32)
if len(faces) > 480000: P3, faces = fast_simplification.simplify(P3, faces.astype(np.int32), target_count=480000)
P3 = P3.astype(np.float32)
tri = P3[faces]
if np.einsum("ij,ij->i", tri[:, 0], np.cross(tri[:, 1], tri[:, 2])).sum() < 0: tri = tri[:, ::-1]
nrm = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]); nrm /= np.maximum(np.linalg.norm(nrm, axis=1)[:, None], 1e-9)
rec = np.zeros(len(tri), dtype=[("n", "<f4", 3), ("v", "<f4", (3, 3)), ("a", "<u2")]); rec["n"] = nrm; rec["v"] = tri
open(f"{d}/lion.stl", "wb").write(b"\0" * 80 + struct.pack("<I", len(tri)) + rec.tobytes())
print(len(tri), "triangles; size mm", (P3.max(0) - P3.min(0)).round())

def render(az, el, w=1000, h=600):
    a, e = np.radians(az), np.radians(el)
    eye = np.array([np.cos(e) * np.sin(a), -np.cos(e) * np.cos(a), np.sin(e)])   # az 0: head on
    right = np.array([np.cos(a), np.sin(a), 0]); up = np.cross(eye, right)
    q = tri - (P3.max(0) + P3.min(0)) / 2
    px, py, pz = q @ right, q @ up, (q @ eye).mean(1)
    s = 0.92 * min(w / (px.max() - px.min()), h / (py.max() - py.min()))
    pts = (np.stack([w / 2 + (px - (px.max() + px.min()) / 2) * s, h / 2 - (py - (py.max() + py.min()) / 2) * s], 2) * 16).astype(np.int32)
    light = eye + 0.9 * up - 0.7 * right; light /= np.linalg.norm(light)
    shade = 45 + 195 * np.clip(nrm @ light, 0, 1)
    img = np.full((h, w), 245, np.uint8)
    for i in np.argsort(pz):
        if nrm[i] @ eye > 0: cv2.fillConvexPoly(img, pts[i], int(shade[i]), cv2.LINE_8, 4)
    return img
views = [render(-90, 3), render(90, 3), render(-38, 12), render(142, 18), render(0, 6), render(180, 10)]
cv2.imwrite(f"{d}/views.png", np.vstack([np.hstack(views[i:i + 2]) for i in (0, 2, 4)]))
