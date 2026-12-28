"""Which frames' outlines disagree most with the model they built? usage: dispute.py WORKDIR BASE COUNT OUT"""
import sys, cv2, numpy as np, carve, fit

W, BASE, count, OUT = sys.argv[1], sys.argv[2], int(sys.argv[3]), sys.argv[4]
views, K, dist = fit.load(W + "/poses_tracked.npz", BASE + "/masks.npz")
index = np.load(BASE + "/masks.npz")["index"]
z = np.load(BASE + "/mesh_world.npz")
score, spot = [], []
for view in views:
    model = carve.silhouette(z["verts"], z["tris"], view, K, dist) > 0
    odd = cv2.morphologyEx((model ^ view[2]).astype(np.uint8), cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))
    n, _, stats, _ = cv2.connectedComponentsWithStats(odd)
    score.append(stats[1:, 4].max() / max(model.sum(), 1) if n > 1 else 0)
    R, t = view[0], view[1]
    d = -R.T @ t - (z["verts"].max(0) + z["verts"].min(0)) / 2
    spot.append(d / np.linalg.norm(d))
picked = []
for apart in (15, 8, 0):  # the worst first, but not all from one place
    for i in np.argsort(score)[::-1]:
        if len(picked) < count and i not in picked and all(np.dot(spot[i], spot[j]) <= np.cos(np.radians(apart)) for j in picked):
            picked.append(i)
print(f"disagreement median {np.median(score):.3f}, picked from {min(score[i] for i in picked):.3f} to {max(score):.3f}")
np.savez_compressed(OUT + "/first.npz", masks=np.load(BASE + "/masks.npz")["masks"][picked], index=index[picked])
