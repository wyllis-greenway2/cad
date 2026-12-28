import sys, numpy as np, cv2, fit, carve
W, REF = sys.argv[1], sys.argv[2]
fit.SIZE = 360
views, K, dist = fit.load(W + "/poses.npz", W + "/masks2.npz")
p = np.load(W + "/poses.npz"); idx = np.load(W + "/masks2.npz")["index"]
z = np.load(REF); v, t = z["verts"], z["tris"]
# coarser copy of the model: merge vertices in 4 mm cells
key = np.round(v / 4).astype(int); u, inv = np.unique(key, axis=0, return_inverse=True); inv = inv.ravel()
cv = np.zeros((len(u), 3)); np.add.at(cv, inv, v); cv /= np.bincount(inv)[:, None]
ct = inv[t]; ct = ct[(ct[:, 0] != ct[:, 1]) & (ct[:, 1] != ct[:, 2]) & (ct[:, 0] != ct[:, 2])]
axis = np.r_[(v.max(0) + v.min(0))[:2] / 2, 0]
cap = v[v[:, 2] < v[:, 2].min() + 2]; axis[:2] = (cap.max(0) + cap.min(0))[:2] / 2
local = cv - axis

def place(x, y, yaw):
    c, s = np.cos(yaw), np.sin(yaw)
    return local @ np.array([[c, s, 0], [-s, c, 0], [0, 0, 1]]) + [x, y, 0]

def iou(view, q):
    a = carve.silhouette(place(*q), ct, view, K, dist) > 0
    return (a & view[2]).sum() / (a | view[2]).sum()

out = []
for k in np.linspace(0, len(views) - 1, 48).astype(int):
    view = views[k]
    R, tr = view[0], view[1]
    Kv = view[3]
    # where the outline's middle meets the plane at half the object's height
    ys, xs = np.nonzero(view[2])
    ray = R.T @ (np.linalg.inv(Kv) @ [xs.mean(), ys.mean(), 1]); o = -R.T @ tr
    half = v[:, 2].min() / 2
    g = o + ray * (half - o[2]) / ray[2]
    best = max(((iou(view, (g[0], g[1], a)), (g[0], g[1], a)) for a in np.radians(np.arange(0, 360, 15))), key=lambda c: c[0])
    score, q = best
    q = np.array(q)
    for step in (8, 4, 2, 1):
        moved = True
        while moved:
            moved = False
            for d in (np.r_[step, 0, 0], np.r_[0, step, 0], np.r_[0, 0, np.radians(2 * step)]):
                for sign in (1, -1):
                    s2 = iou(view, q + sign * d)
                    if s2 > score + 1e-4:
                        score, q, moved = s2, q + sign * d, True
    frame = int(p["frame"][idx[k]])
    yaw = (np.degrees(q[2]) + 180) % 360 - 180
    out.append((frame, q[0], q[1], yaw, score))
    print(f"frame {frame:5d}  t {frame * 189 / 1941:5.0f}s  mug at x {q[0]:6.1f} y {q[1]:6.1f}  turned {yaw:6.0f}  overlap {score:.2f}", flush=True)
np.save(W + "/where.npy", np.array(out))
