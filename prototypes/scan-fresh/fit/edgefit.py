"""Pull a rough surface onto the image edges of many frames at once.

usage: edgefit.py WORKDIR ROUGH_MESH OUT [FRAMES]

Each round: draw the surface's outline on every frame, look along short lines across it for the strongest edge,
turn each offset into a push on the surface points that make that outline, and move every point by the middle
of its pushes (so a bad frame is outvoted), smoothed over its neighbours.
"""
import sys
import time

import cv2
import numpy as np

import export

W, ROUGH, OUT = sys.argv[1:4]
FRAMES = int(sys.argv[4]) if len(sys.argv) > 4 else 180
H, Wd = 1440, 810
start = time.time()
p = np.load(W + "/poses_tracked.npz")
dist = p["dist"]
index = np.load(W + "/u/masks2.npz")["index"]
index = index[np.linspace(0, len(index) - 1, FRAMES).astype(int)]
z = np.load(ROUGH)
verts, tris = z["verts"].astype(np.float64), z["tris"].astype(np.int64)
a, b, c = verts[tris[:, 0]], verts[tris[:, 1]], verts[tris[:, 2]]
if np.einsum("ij,ij->i", a - verts.mean(0), np.cross(b - verts.mean(0), c - verts.mean(0))).sum() < 0:
    tris = tris[:, ::-1]  # normals outward

wanted = {int(p["frame"][n]): n for n in index}
cap, grads, i = cv2.VideoCapture(W + "/v1.mp4"), {}, -1
frames = {}
while True:
    ok, im = cap.read()
    if not ok:
        break
    i += 1
    if i in wanted:
        soft = cv2.GaussianBlur(im[:H, :Wd], (0, 0), 1.2).astype(np.float32)
        gx, gy = cv2.Scharr(soft, cv2.CV_32F, 1, 0), cv2.Scharr(soft, cv2.CV_32F, 0, 1)
        grads[wanted[i]] = (gx / 32, gy / 32)
        frames[wanted[i]] = im[:H, :Wd].copy()
print(f"read frames {time.time() - start:.0f} s", flush=True)

edges = np.unique(np.sort(np.r_[tris[:, [0, 1]], tris[:, [1, 2]], tris[:, [2, 0]]], axis=1), axis=0)
degree = np.bincount(edges.ravel(), minlength=len(verts)).astype(np.float64)


def spread(values):
    out = np.zeros_like(values)
    np.add.at(out, edges[:, 0], values[edges[:, 1]])
    np.add.at(out, edges[:, 1], values[edges[:, 0]])
    return out / degree.reshape(-1, *([1] * (values.ndim - 1)))


def normals():
    a, b, c = verts[tris[:, 0]], verts[tris[:, 1]], verts[tris[:, 2]]
    face = np.cross(b - a, c - a)
    n = np.zeros_like(verts)
    for k in range(3):
        np.add.at(n, tris[:, k], face)
    return n / (np.linalg.norm(n, axis=1, keepdims=True) + 1e-12)


start_verts = verts.copy()
rounds = [24, 18, 12, 9, 7, 5]  # how far to look across the outline, pixels of the 1440 frame
for round_, reach in enumerate(rounds):
    nrm = normals()
    seen_v, seen_push = [], []
    offs = np.arange(-reach, reach + 1.0)
    near = np.exp(-0.5 * (offs / (0.6 * reach)) ** 2)  # an edge close to the outline is likelier the right one
    for n in index:
        K, rv, tv = p["K"][n], p["rvec"][n], p["tvec"][n] * 1000
        R = cv2.Rodrigues(rv)[0]
        eye = -R.T @ tv
        xy = cv2.projectPoints(verts, rv, tv, K, dist)[0].reshape(-1, 2)
        sil = np.zeros((H, Wd), np.uint8)
        fixed = np.round(xy * 4).astype(np.int32)
        for t in fixed[tris]:
            cv2.fillConvexPoly(sil, t, 255, 8, 2)
        contours = cv2.findContours(sil, cv2.RETR_LIST, cv2.CHAIN_APPROX_NONE)[0]
        pts = np.concatenate([c.reshape(-1, 2)[::6] for c in contours if len(c) > 40] or [np.zeros((0, 2))]).astype(np.float64)
        pts = pts[(pts[:, 0] > 4) & (pts[:, 0] < Wd - 5) & (pts[:, 1] > 4) & (pts[:, 1] < H - 5)]
        if not len(pts):
            continue
        half = cv2.resize(sil, (Wd // 2, H // 2), interpolation=cv2.INTER_NEAREST)
        small = cv2.resize(frames[n], (Wd // 2, H // 2), interpolation=cv2.INTER_AREA)
        code = (small >> 4).astype(np.int32)
        code = code[..., 0] * 256 + code[..., 1] * 16 + code[..., 2]
        core = cv2.erode(half, np.ones((9, 9), np.uint8)) > 0
        ring = (cv2.dilate(half, np.ones((61, 61), np.uint8)) > 0) & (cv2.dilate(half, np.ones((9, 9), np.uint8)) == 0)
        hist = lambda m: cv2.GaussianBlur(np.bincount(code[m], minlength=4096).reshape(16, 256).astype(np.float32), (3, 3), 0.7).ravel()
        inner, outer = hist(core) / max(core.sum(), 1), hist(ring) / max(ring.sum(), 1)
        belongs = (inner + 1e-5) / (inner + outer + 2e-5)
        smooth = cv2.GaussianBlur(sil, (0, 0), 3).astype(np.float32)
        sx, sy = cv2.Sobel(smooth, cv2.CV_32F, 1, 0), cv2.Sobel(smooth, cv2.CV_32F, 0, 1)
        at = pts.astype(int)
        out = -np.stack([sx[at[:, 1], at[:, 0]], sy[at[:, 1], at[:, 0]]], 1).astype(np.float64)
        length = np.linalg.norm(out, axis=1)
        pts, out = pts[length > 1], out[length > 1] / length[length > 1, None]
        # the surface points that make the outline: seen edge-on
        view = verts - eye
        view /= np.linalg.norm(view, axis=1, keepdims=True)
        rim = np.nonzero(np.abs((view * nrm).sum(1)) < 0.35)[0]
        d2 = ((pts[:, None].astype(np.float32) - xy[rim][None].astype(np.float32)) ** 2).sum(-1)
        best = d2.argmin(1)
        ok = d2[np.arange(len(pts)), best] < 10 ** 2
        pts, out, v = pts[ok], out[ok], rim[best[ok]]
        line = (pts[:, None] + out[:, None] * offs[None, :, None]).astype(np.float32)
        gx, gy = grads[n]
        sample = lambda g: cv2.remap(g, line[..., 0], line[..., 1], cv2.INTER_LINEAR)
        across = sample(gx) * out[:, None, None, 0] + sample(gy) * out[:, None, None, 1]  # change across the outline
        strength = np.linalg.norm(across, axis=2)
        colour = cv2.remap(frames[n], line[..., 0], line[..., 1], cv2.INTER_LINEAR) >> 4
        colour = colour.astype(np.int32)
        here = belongs[colour[..., 0] * 256 + colour[..., 1] * 16 + colour[..., 2]].astype(np.float32)
        side = max(2, reach // 4)
        padded = np.pad(here, ((0, 0), (side, side)), mode="edge")
        sums = np.cumsum(np.pad(padded, ((0, 0), (1, 0))), axis=1)
        width = len(offs)
        before = (sums[:, side:side + width] - sums[:, :width]) / side          # just inside
        after = (sums[:, 2 * side + 1:2 * side + 1 + width] - sums[:, side + 1:side + 1 + width]) / side  # just outside
        turns = np.clip(before - after, 0, None)  # the object's colours end here
        k = (strength * near * (turns + 0.02)).argmax(1)
        row = np.arange(len(k))
        good = (strength[row, k] > 4) & (turns[row, k] > 0.15) & (k > 0) & (k < len(offs) - 1)
        row, k, v, out = row[good], k[good], v[good], out[good]
        l, m, r = strength[row, k - 1], strength[row, k], strength[row, k + 1]
        off = offs[k] + np.clip(0.5 * (l - r) / (l - 2 * m + r - 1e-9), -0.5, 0.5)
        # pixels to mm at that depth, along the surface normal
        depth = (verts[v] @ R[2]) + tv[2]
        nim = (nrm[v] @ R.T)[:, :2]
        facing = (nim * out).sum(1)
        use = facing > 0.6
        seen_v.append(v[use])
        seen_push.append(off[use] * depth[use] / K[0, 0] / facing[use])
    v, push = np.concatenate(seen_v), np.concatenate(seen_push)
    order = np.lexsort((push, v))
    v, push = v[order], push[order]
    first = np.searchsorted(v, np.arange(len(verts)))
    count = np.searchsorted(v, np.arange(len(verts)), side="right") - first
    has = (count >= 3) & (start_verts[:, 2] < -6)  # the foot stays: its edge is a shadow
    move = np.zeros(len(verts))
    move[has] = push[first[has] + count[has] // 2]
    weight = np.minimum(count / 8.0, 1.0) * has
    field, mass = move * weight, weight.copy()
    for _ in range(30):  # carry each point's push to its neighbours, trusting well-seen points more
        field, mass = 0.5 * field + 0.5 * spread(field), 0.5 * mass + 0.5 * spread(mass)
    step = field / np.maximum(mass, 1e-6) * np.minimum(mass * 4, 1)
    verts += 0.8 * step[:, None] * nrm
    for lam in (0.4, -0.42):  # settle the mesh without shrinking it
        verts += lam * (spread(verts) - verts)
    off_start = verts - start_verts
    far = np.linalg.norm(off_start, axis=1)
    verts = start_verts + off_start * np.minimum(1, 4.0 / (far + 1e-9))[:, None]
    verts[:, 2] = np.minimum(verts[:, 2], 0.0)
    print(f"round {round_ + 1}: {has.sum()} points seen, typical push {np.median(np.abs(move[has])):.2f} mm "
          f"({time.time() - start:.0f} s)", flush=True)

np.savez_compressed(OUT + "/mesh_world.npz", verts=verts, tris=tris)
mid = (verts.max(0) + verts.min(0)) / 2
local = (verts - [mid[0], mid[1], 0]) * [1, -1, -1]
faces = local[tris]
if np.einsum("ij,ij->i", faces[:, 0], np.cross(faces[:, 1], faces[:, 2])).sum() < 0:
    faces = faces[:, ::-1]
rec = np.zeros(len(faces), dtype=[("n", "<f4", 3), ("v", "<f4", (3, 3)), ("a", "<u2")])
rec["v"] = faces
with open(OUT + "/mesh.stl", "wb") as f:
    f.write(b"edge-fitted mesh".ljust(80, b" ") + np.uint32(len(faces)).tobytes() + rec.tobytes())
cv2.imwrite(OUT + "/mesh_preview.png", np.hstack(
    [export.render(faces, yaw, pitch) for yaw, pitch in ((0.3, 0.45), (1.9, 0.45), (0.3, 1.3))]))
print("size", np.ptp(local, axis=0).round(1), f"total {time.time() - start:.0f} s")
