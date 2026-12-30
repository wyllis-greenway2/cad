# usage: fit.py <dir> : one round body (height, and radius at each height) and seven cameras, solved together from the outlines. Writes fit.npz.
# The lens is known from the photos (26 mm equivalent); the size is not: the rim is taken to be 85 mm across.
import sys, numpy as np, cv2
from scipy.optimize import least_squares
from marks import VIEWS
d = sys.argv[1]
from fit_lib import F, CX, CY, RIM, K, profile, camera, project

obs = {}
for n, v in VIEWS.items():
    m = cv2.imread(f"{d}/v{n}_mask.png", 0) > 127
    l, r, t, b = v["rim"]
    ys = np.linspace((t + b) / 2 + 20, v["low"] - 25, 30).astype(int)
    left = np.array([np.argmax(m[y]) for y in ys]); right = np.array([m.shape[1] - 1 - np.argmax(m[y][::-1]) for y in ys])
    h = v["handle"]
    obs[n] = dict(rim=np.array([l, r, t, b], float), low=v["low"], ys=ys, left=left, right=right,
                  use=(not (h is not None and h < 0), not (h is not None and h > 0)))

ang = np.linspace(0, 2 * np.pi, 181)[:-1]
def residuals(x):
    p, cams = x[:10], x[10:].reshape(7, 5)
    z, r = profile(p)
    rings = np.stack([r[:, None] * np.cos(ang), r[:, None] * np.sin(ang), np.repeat(z[:, None], len(ang), 1)], -1)
    out = []
    for (n, o), c in zip(obs.items(), cams):
        q = project(rings, c)
        rim = q[-1]
        out.extend((np.array([rim[:, 0].min(), rim[:, 0].max(), rim[:, 1].min(), rim[:, 1].max()]) - o["rim"]) * 1.0)
        out.append((q[..., 1].max() - o["low"]) * 1.0)
        for side, key in ((0, "left"), (1, "right")):
            i = q[..., 0].argmin(1) if side == 0 else q[..., 0].argmax(1)
            e = q[np.arange(len(z)), i]
            order = np.argsort(e[:, 1])
            out.extend((np.interp(o["ys"], e[order, 1], e[order, 0]) - o[key]) * (0.35 if o["use"][side] else 0.0))
    out.extend(np.diff(np.diff(p[1:10]) / np.diff(K[:9])) * 0.08)        # (a smooth wall)
    return np.array(out)

start = np.r_[95, 26, 32, 36, 39, 41, 42, 42, 42, 42.5, np.tile([230, 140, 0.4, 0, 0], 7)]
res = least_squares(residuals, start, loss="soft_l1", f_scale=3.0, x_scale=np.r_[np.full(10, 5), np.tile([30, 20, 0.1, 0.05, 0.02], 7)], max_nfev=200)
x = res.x
print("height mm", round(x[0], 1), " radius from the base up", x[1:10].round(1))
for i, c in enumerate(x[10:].reshape(7, 5)):
    print(f"view {i + 1}: distance {c[0]:.0f} mm, height {c[1]:.0f} mm, looking down {np.degrees(c[2]):.1f} deg")
r = residuals(x)[:-7].reshape(7, -1)
print("miss, pixels (typical) per view:", [round(float(np.median(np.abs(v[np.nonzero(v)] ))), 1) for v in r])
np.savez(f"{d}/fit.npz", p=x[:10], cams=x[10:].reshape(7, 5))
# the fitted body laid over each photo
tiles = []
z, rr = profile(x[:10], 30)
for n, c in zip(VIEWS, x[10:].reshape(7, 5)):
    im = cv2.imread(f"{d}/v{n}.png")
    for zz, q in zip(z[::3].tolist() + [z[-1]], rr[::3].tolist() + [rr[-1]]):
        ring = project(np.stack([q * np.cos(ang), q * np.sin(ang), np.full(len(ang), zz)], -1), c)
        cv2.polylines(im, [ring.astype(np.int32)], True, (0, 230, 0), 2)
    tiles.append(cv2.resize(im[450:1500], (462, 525)))
tiles.append(np.zeros_like(tiles[0]))
cv2.imwrite(f"{d}/fit.png", np.vstack([np.hstack(tiles[:4]), np.hstack(tiles[4:])]))
