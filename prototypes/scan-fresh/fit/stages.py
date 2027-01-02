"""Which step loses part of the object? Draws each step's outline on the same frames, from what a scan already left.

usage: stages.py WORKDIR [OUT.png]      (a folder run.py made, e.g. captures/scorecard/LABEL/SCAN)
Columns: where it stands (locate.py), depth outlines (depthcut.py), rough model, fitted outlines (hybrid.py), final
model. Rows: eight frames. Nothing is remade, so it takes seconds.
"""
import os
import sys

import cv2
import numpy as np

import carve
import fit

W = sys.argv[1]
OUT = sys.argv[2] if len(sys.argv) > 2 else os.path.join(W, "stages.png")
S = fit.SIZE = 720
p = np.load(os.path.join(W, "poses_tracked.npz"))
dist = p["dist"]


def load(*path):
    path = os.path.join(W, *path)
    return np.load(path) if os.path.exists(path) else None


models = {name: load(name, "mesh_world.npz") for name in ("where", "rough", "model")}
masks = {name: load(name, "masks.npz") for name in ("depth", "edges")}
if masks["edges"] is None:
    sys.exit("no edges/masks.npz in " + W)
for name, z in models.items():
    if z is not None:
        print(f"{name:6s} model", np.ptp(z["verts"], axis=0).round().astype(int), "mm")

held = {name: dict(zip(z["index"].tolist(), z["masks"])) for name, z in masks.items() if z is not None}
# frames that have both kinds of outline, spread over the film
both = [n for n in held["edges"] if n in held.get("depth", held["edges"])]
pick = [both[i] for i in np.linspace(0, len(both) - 1, min(8, len(both))).astype(int)]
want = {int(p["frame"][n]): n for n in pick if p["video"][n] == 1}
video, frames, i = cv2.VideoCapture(os.path.join(W, "v1.mp4")), {}, -1
while len(frames) < len(want):
    ok, im = video.read()
    if not ok:
        break
    i += 1
    if i in want:
        frames[want[i]] = cv2.resize(im, (S, S), interpolation=cv2.INTER_AREA)


def silhouette(z, n):
    K = p["K"][n].copy()
    K[:2] *= S / 1440
    R = cv2.Rodrigues(p["rvec"][n])[0]
    return carve.silhouette(z["verts"], z["tris"], (R, p["tvec"][n] * 1000, None, K), K, dist)


rows = []
for n in sorted(frames):
    outlines = [
        ("1 where", silhouette(models["where"], n) if models["where"] is not None else None),
        ("2 depth", held.get("depth", {}).get(n)),
        ("3 rough", silhouette(models["rough"], n) if models["rough"] is not None else None),
        ("4 fitted", held["edges"].get(n)),
        ("5 final", silhouette(models["model"], n) if models["model"] is not None else None),
    ]
    found = [m for _, m in outlines if m is not None and m.any()]
    ys, xs = np.nonzero(np.any(found, axis=0)) if found else (np.array([0, S - 1]), np.array([0, S - 1]))
    side = int(max(np.ptp(xs), np.ptp(ys)) * 0.65) + 20
    x, y = int(xs.min() + xs.max()) // 2, int(ys.min() + ys.max()) // 2
    row = []
    for label, mask in outlines:
        im = frames[n].copy()
        if mask is not None:
            cv2.drawContours(im, cv2.findContours(mask.astype(np.uint8), cv2.RETR_LIST, cv2.CHAIN_APPROX_SIMPLE)[0], -1, (0, 255, 0), 2)
        im = cv2.copyMakeBorder(im, side, side, side, side, cv2.BORDER_CONSTANT)[y : y + 2 * side, x : x + 2 * side]
        im = cv2.resize(im, (360, 360))
        cv2.putText(im, label if mask is not None else label + " (none)", (8, 24), 0, 0.7, (0, 0, 255), 2)
        row.append(im)
    rows.append(np.hstack(row))
cv2.imwrite(OUT, np.vstack(rows))
print("written:", OUT)
