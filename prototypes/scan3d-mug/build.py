# usage: build.py <dir, after unwrap.py> : the mug as one solid (mug.stl), with renders (views.png) and the solid seen from the photos' cameras (match.png).
import sys, struct, numpy as np, cv2, fast_simplification, manifold3d
from scipy import ndimage
from scipy.interpolate import splprep, splev
from fit_lib import profile, project, camera, F, CX, CY, RIM
from marks import VIEWS, HANDLE
d = sys.argv[1]
fit = np.load(f"{d}/fit.npz"); wall = np.load(f"{d}/wall.npz"); p, cams = fit["p"], fit["cams"]
H = p[0]
grey, depth, seen = wall["grey"].astype(float), wall["depth"].astype(float), wall["seen"].astype(float)
NH, NT = grey.shape
zs = (np.arange(NH) + 0.5) / NH * H

# the handle hides a strip of the wall in every photo: it is filled from the pattern's repeats on either side
have = (seen > 0.05) & (np.abs((np.arange(NT) / 4 - 180)) > 32)[None, :]
def repeat_of(a):                                                 # the pattern's own spacing, found by sliding it over itself
    band = ndimage.gaussian_filter(np.where(have, a, 0), 1)[int(NH * .15):int(NH * .65), 900:1440]
    return max(range(130, 180), key=lambda k: (band[:, k:] * band[:, :-k]).mean())
step = repeat_of(grey)
print("the pattern repeats every", step / 4, "degrees")
def filled(a):
    out, got = np.where(have, a, 0.0), have.astype(float)
    for k in (1, 2, 3):
        for s in (step * k, -step * k):
            need = np.clip(1 - got, 0, 1)
            out += need * np.roll(np.where(have, a, 0), s, 1); got += need * np.roll(have, s, 1)
    soft = ndimage.gaussian_filter1d(have.astype(float), 6, axis=1)
    soft = np.clip((soft - 0.5) * 2, 0, 1)
    rest = np.where(got > 0, out / np.maximum(got, 1e-9), 0)
    other = 0.5 * (np.roll(a * have, step * 2, 1) + np.roll(a * have, -step * 2, 1))
    return np.where(have, soft * a + (1 - soft) * np.where(np.roll(have, step * 2, 1) | np.roll(have, -step * 2, 1), other * 1.0, a), rest)
grey, depth = filled(grey), filled(depth)

# the relief: its shape from the depth model (soft but true), its sharpness from the shading (light falls from above: a rise is bright on top)
stain = ndimage.binary_dilation(grey < -28, iterations=3)
g = np.where(stain, 0, np.clip(grey, -22, 22))
g = g - ndimage.gaussian_filter(g, (20, 20), mode=("reflect", "wrap"))
g2 = np.vstack([g, g[::-1]])
kz = 2 * np.pi * np.fft.fftfreq(2 * NH)[:, None]; kt = 2 * np.pi * np.fft.fftfreq(NT)[None, :]
shade = np.fft.ifft2(np.fft.fft2(g2) * 1j * kz / (kz ** 2 + 0.35 * kt ** 2 + 0.012)).real[:NH]
shade -= ndimage.gaussian_filter(shade, (14, 14), mode=("reflect", "wrap"))
dp = depth - ndimage.gaussian_filter(depth, (16, 16), mode=("reflect", "wrap"))
unit = lambda a: a / np.std(a[int(NH * .2):int(NH * .6), 900:1400])
relief = 0.55 * unit(ndimage.gaussian_filter(dp, 0.7, mode=("reflect", "wrap"))) + 0.45 * unit(ndimage.gaussian_filter(shade, 0.8, mode=("reflect", "wrap")))
relief = np.tanh(relief / 1.8) * 0.75                             # mm, at most about three quarters either way
# only where the pattern is: below the smooth band, above the turn of the foot
top = np.median([zs[i] for i in range(int(NH * .55), int(NH * .9)) if np.abs(g[i]).mean() > 0.6 * np.abs(g[int(NH * .3):int(NH * .5)]).mean()][-6:])
print("pattern up to", round(float(top), 1), "mm of", round(float(H), 1))
low = zs[next(i for i in range(NH) if have[i][have.any(0)].mean() > 0.85)]      # (stop level, where the photos stop seeing)
print("pattern down to", round(float(low), 1), "mm")
relief *= (np.clip((top + 0.8 - zs) / 1.6, 0, 1) * np.clip((zs - low) / 3, 0, 1))[:, None]
cv2.imwrite(f"{d}/relief.png", np.clip(128 + relief[::-1] * 160, 0, 255).astype(np.uint8))

# the body as one turned outline: up the outside, over the lip, down the inside, across the floor
pz, pr = profile(p, 400)
WALL, FLOOR, NA = 3.6, 6.5, 960
zo = np.linspace(0, H - WALL / 2, 400); ro = np.interp(zo, pz, pr)
a = np.linspace(0, np.pi, 16)[1:-1]
lip_r, lip_z = RIM - WALL / 2 + WALL / 2 * np.cos(a), H - WALL / 2 + WALL / 2 * np.sin(a)
zi = np.linspace(H - WALL / 2, FLOOR, 120); ri = np.maximum(np.interp(zi, pz, pr) - WALL - 1.5 * np.clip((FLOOR + 10 - zi) / 10, 0, 1) ** 2, 8)
rows_r = np.r_[np.linspace(1, ro[0], 12)[:-1], ro, lip_r, ri, np.linspace(ri[-1], 1, 12)[1:]]
rows_z = np.r_[np.zeros(11), zo, lip_z, zi, np.full(11, FLOOR)]
outer = np.zeros(len(rows_r), bool); outer[11:11 + len(zo)] = True
dr, dz = np.gradient(rows_r), np.gradient(rows_z); ln = np.maximum(np.hypot(dr, dz), 1e-9); nr, nz = dz / ln, -dr / ln
ang = np.arange(NA) / NA * 2 * np.pi - np.pi                      # 0 is the handle
# relief at each (angle, height) of the outer rows
ai = (ang + np.pi) / (2 * np.pi) * NT; hi = rows_z[outer] / H * NH - 0.5
rel = ndimage.map_coordinates(relief, np.meshgrid(hi, ai, indexing="ij"), order=1, mode="grid-wrap")
R = np.repeat(rows_r[:, None], NA, 1); Z = np.repeat(rows_z[:, None], NA, 1)
R[outer] += rel * nr[outer][:, None]; Z[outer] += rel * nz[outer][:, None]
V = np.stack([R * np.sin(ang), -R * np.cos(ang), Z], -1).reshape(-1, 3)
M = len(rows_r)
i, j = np.meshgrid(np.arange(M - 1), np.arange(NA), indexing="ij"); j1 = (j + 1) % NA
q0, q1, q2, q3 = i * NA + j, i * NA + j1, (i + 1) * NA + j1, (i + 1) * NA + j
Fc = np.r_[np.stack([q0, q1, q2], -1).reshape(-1, 3), np.stack([q0, q2, q3], -1).reshape(-1, 3)]
c0, c1 = len(V), len(V) + 1
V = np.vstack([V, [0, 0, 0], [0, 0, FLOOR]])
k = np.arange(NA); k1 = (k + 1) % NA
Fc = np.vstack([Fc, np.stack([np.full(NA, c0), k1, k], -1), np.stack([np.full(NA, c1), (M - 1) * NA + k, (M - 1) * NA + k1], -1)])

def solid(v, f):
    t = v[f]
    if np.einsum("ij,ij->i", t[:, 0], np.cross(t[:, 1], t[:, 2])).sum() < 0: f = f[:, ::-1]
    return manifold3d.Manifold(manifold3d.Mesh(vert_properties=v.astype(np.float32), tri_verts=f.astype(np.uint32)))
v, f = fast_simplification.simplify(V.astype(np.float32), Fc.astype(np.int32), target_count=420000)
body = solid(v, f)

# the handle: its middle line, read off the side photo, put on the upright plane through the mug's middle where the handle stands
view, at, line, thick = HANDLE
eye, Rm = camera(cams[view - 1]); a0 = np.radians(at)
out_ = np.array([np.sin(a0), -np.cos(a0), 0]); across = np.array([np.cos(a0), np.sin(a0), 0])
pts, dist = [], []
for x, y in line:
    ray = Rm.T @ np.array([(x - CX) / F, (y - CY) / F, 1])
    s = -(eye @ across) / (ray @ across); P = eye + s * ray
    pts.append((P @ out_, P[2])); dist.append(s * ray @ Rm[2])
pts = np.array(pts)
half = thick * np.mean(dist) / F / 2
for end, nxt in ((0, 1), (-1, -2)):                               # the ends run on into the wall
    into = np.interp(pts[end, 1], pz, pr) - 2.2
    if pts[end, 0] > into: pts[end, 0] = into
tck = splprep([pts[:, 0], pts[:, 1]], s=1.0)[0]
u = np.linspace(0, 1, 160); line_r, line_z = splev(u, tck); tr, tz = splev(u, tck, der=1)
ln = np.hypot(tr, tz); tr, tz = tr / ln, tz / ln
print("handle stands", round(float(line_r.max() + half - RIM), 1), "mm out,", round(float(2 * half), 1), "mm thick")
NS, WIDE = 48, 6.2
t = np.linspace(0, 2 * np.pi, NS, endpoint=False)
grow = 1 + 0.45 * np.clip(1 - np.minimum(u, 1 - u) / 0.07, 0, 1) ** 2   # (it swells where it joins)
se = lambda c: np.sign(c) * np.abs(c) ** 0.75                     # (a rounded-off section, not quite an ellipse)
ring_r = line_r[:, None] + (-tz[:, None]) * (half * grow[:, None] * se(np.sin(t))[None, :])
ring_z = line_z[:, None] + (tr[:, None]) * (half * grow[:, None] * se(np.sin(t))[None, :])
ring_x = WIDE * grow[:, None] * se(np.cos(t))[None, :]
ring = ring_r[..., None] * out_ + ring_x[..., None] * across + ring_z[..., None] * np.array([0, 0, 1.0])
# the handle belongs at angle 0 of the mug: turn it from where the photo saw it
ca, sa = np.cos(-a0), np.sin(-a0)
ring = ring @ np.array([[ca, sa, 0], [-sa, ca, 0], [0, 0, 1]])
hv = ring.reshape(-1, 3); n = len(u)
i, j = np.meshgrid(np.arange(n - 1), np.arange(NS), indexing="ij"); j1 = (j + 1) % NS
q0, q1, q2, q3 = i * NS + j, i * NS + j1, (i + 1) * NS + j1, (i + 1) * NS + j
hf = np.r_[np.stack([q0, q1, q2], -1).reshape(-1, 3), np.stack([q0, q2, q3], -1).reshape(-1, 3)]
hv = np.vstack([hv, hv[:NS].mean(0), hv[-NS:].mean(0)]); k = np.arange(NS); k1 = (k + 1) % NS
hf = np.vstack([hf, np.stack([np.full(NS, n * NS), k1, k], -1), np.stack([np.full(NS, n * NS + 1), (n - 1) * NS + k, (n - 1) * NS + k1], -1)])
inner = np.stack([ri * 0, zi], -1)
hole = manifold3d.Manifold.revolve(manifold3d.CrossSection([[(0, FLOOR + 1), *zip(ri + 0.6, zi)][::1] + [(0, H - 1)]]), 180)
mug = body + (solid(hv, hf) - hole)                               # (nothing of the handle shows inside)
mesh = mug.to_mesh(); V = np.asarray(mesh.vert_properties)[:, :3].astype(float); Fc = np.asarray(mesh.tri_verts)
tri = V[Fc].astype(np.float32)
nrm = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]); nrm /= np.maximum(np.linalg.norm(nrm, axis=1)[:, None], 1e-9)
rec = np.zeros(len(tri), dtype=[("n", "<f4", 3), ("v", "<f4", (3, 3)), ("a", "<u2")]); rec["n"] = nrm; rec["v"] = tri
open(f"{d}/mug.stl", "wb").write(b"\0" * 80 + struct.pack("<I", len(tri)) + rec.tobytes())
print(len(tri), "triangles; size mm", (V.max(0) - V.min(0)).round(1), "status", mug.status(), "volume cm3", round(mug.volume() / 1000))

def draw(img, pts, z, shade):
    for i in np.argsort(-z): cv2.fillConvexPoly(img, pts[i], int(shade[i]), cv2.LINE_8, 4)
def render(az, el, w=900, h=900, zoom=1.0):                       # az 0 faces the handle
    a, e = np.radians(az), np.radians(el)
    eye = np.array([np.cos(e) * np.sin(a), -np.cos(e) * np.cos(a), np.sin(e)])
    right = np.array([np.cos(a), np.sin(a), 0]); up = np.cross(eye, right)
    q = tri - (V.max(0) + V.min(0)) / 2
    px, py = q @ right, q @ up; pz_ = (q @ eye).mean(1)
    s = zoom * 0.9 * min(w, h) / 115
    pts = (np.stack([w / 2 + px * s, h / 2 - py * s], 2) * 16).astype(np.int32)
    light = eye * 0.55 + up * 0.75 - right * 0.55; light /= np.linalg.norm(light)
    shade = 60 + 185 * np.clip(nrm @ light, 0, 1)
    img = np.full((h, w), 245, np.uint8)
    keep = nrm @ eye > 0
    draw(img, pts[keep], -pz_[keep], shade[keep])
    return img
views = [render(180, 10), render(90, 10), render(35, 22), render(-135, 35), render(180, 5, zoom=2.2), render(-90, 8)]
cv2.imwrite(f"{d}/views.png", np.vstack([np.hstack(views[:3]), np.hstack(views[3:])]))
# the solid seen by three of the photos' own cameras, beside the photos
turns = wall["turns"]
pairs = []
for n in (2, 3, 7):
    a = turns[n - 1] / 4 * np.pi / 180                            # the view's own angle = mug angle + turn
    ca, sa = np.cos(a), np.sin(a)
    T = tri @ np.array([[ca, sa, 0], [-sa, ca, 0], [0, 0, 1]], np.float32)
    q = project(T.astype(float), cams[n - 1]); e, Rm = camera(cams[n - 1])
    z = ((T - e) @ Rm[2]).mean(1)
    nn = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); nn /= np.maximum(np.linalg.norm(nn, axis=1)[:, None], 1e-9)
    light = np.array([-0.35, -0.6, 0.72]); light /= np.linalg.norm(light)
    img = np.full((2000, 924), 235, np.uint8)
    keep = ((e - T[:, 0]) * nn).sum(1) > 0
    draw(img, (q[keep] * 16).astype(np.int32), z[keep], 60 + 185 * np.clip(nn[keep] @ light, 0, 1))
    photo = cv2.imread(f"{d}/v{n}.png")
    pairs.append(np.hstack([photo[450:1500], cv2.cvtColor(img[450:1500], cv2.COLOR_GRAY2BGR)]))
cv2.imwrite(f"{d}/match.png", np.vstack(pairs))
