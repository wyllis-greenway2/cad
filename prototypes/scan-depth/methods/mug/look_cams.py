"""Sharpness of every located frame of the real video and where its camera stands. Writes R2/frames_info.npz."""
import numpy as np
from mugc import R2, UP, WORK, cv2, tracked

p = tracked()
want = {int(f): k for k, f in enumerate(p["frame"])}
cap = cv2.VideoCapture(str(UP / "object.webm"))
sharp, i = np.zeros(len(want)), 0
size = None
while True:
    ok, im = cap.read()
    if not ok:
        break
    size = im.shape
    if i in want:
        g = cv2.cvtColor(im, cv2.COLOR_BGR2GRAY)
        h, w = g.shape
        sharp[want[i]] = cv2.Laplacian(g[h // 4:3 * h // 4, w // 4:3 * w // 4], cv2.CV_64F).var()
    i += 1
print("frames in object.webm", i, "size", size, "located", len(want))
hull = np.load(WORK / "model" / "mesh_world.npz")["verts"]
mid = (hull.min(0) + hull.max(0)) / 2
C = -np.einsum("nji,nj->ni", p["R"], p["t"])
d = C - mid
az = np.degrees(np.arctan2(d[:, 1], d[:, 0]))
down = np.degrees(np.arctan2(-d[:, 2], np.hypot(d[:, 0], d[:, 1])))
dist = np.linalg.norm(d, axis=1)
np.savez(R2 / "frames_info.npz", frame=p["frame"], sharp=sharp, az=az, down=down, dist=dist)
print("distance mm", np.percentile(dist, [0, 50, 100]).round(0), "down deg", np.percentile(down, [0, 25, 50, 75, 100]).round(0))
print("sharpness", np.percentile(sharp, [0, 10, 50, 90, 100]).round(0))
for k in range(0, len(az), 8):
    print(int(p["frame"][k]), f"az {az[k]:6.1f} down {down[k]:5.1f} dist {dist[k]:5.0f} sharp {sharp[k]:6.0f}")
