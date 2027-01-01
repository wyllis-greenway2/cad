"""Cases mug_At and mug_Bt: mug_A and mug_B plus EVERY located frame of that half whose camera looks down more than
55 degrees (sharp or not). The phone only looks into the mug for the last second of the video, and adapt.py's even
spread keeps one such frame a half. Hull and outlines are the half's own (linked).   usage: add_top.py [MIN_DOWN=55]
"""
import json
import os
import sys

import numpy as np

from mugc import CASES, UP, WORK, cv2, tracked

MIN_DOWN = float(sys.argv[1]) if len(sys.argv) > 1 else 55
p = tracked()
m = np.load(WORK / "edges" / "masks.npz")
row_to_k = {int(r): k for k, r in enumerate(p["row"])}
mask_k = np.array([row_to_k[int(r)] for r in m["index"]])
half = np.abs(np.arange(len(p["frame"]))[:, None] - mask_k[None]).argmin(1) % 2  # as in adapt.py
down = np.degrees(np.arcsin(p["R"][:, 2, 2]))
where = {}
for h, name in enumerate("AB"):
    src, dst = CASES / f"mug_{name}", CASES / f"mug_{name}t"
    (dst / "frames").mkdir(parents=True, exist_ok=True)
    cams = np.load(src / "cams.npz")
    have = set(int(f) for f in cams["frame"])
    add = [k for k in np.nonzero((half == h) & (down > MIN_DOWN))[0] if int(p["frame"][k]) not in have]
    for i in range(len(cams["frame"])):
        if not (dst / "frames" / f"{i:03d}.jpg").exists():
            os.link(src / "frames" / f"{i:03d}.jpg", dst / "frames" / f"{i:03d}.jpg")
    for n, k in enumerate(add):
        where[int(p["frame"][k])] = dst / "frames" / f"{len(have) + n:03d}.jpg"
    R, t = np.concatenate([cams["R"], p["R"][add]]), np.concatenate([cams["t"], p["t"][add]])
    np.savez(dst / "cams.npz", K=cams["K"], dist=cams["dist"], R=R, t=t, R_noisy=R, t_noisy=t, frame=np.r_[cams["frame"], p["frame"][add]])
    meta = json.loads((src / "meta.json").read_text())
    meta.update(frames=len(R), source_frames=[int(f) for f in np.r_[cams["frame"], p["frame"][add]]])
    (dst / "meta.json").write_text(json.dumps(meta))
    for f in ("hull_noisy.npz", "hull_noisy_strict.npz", "outlines.npz"):
        if not (dst / f).exists():
            os.symlink(src / f, dst / f)
    d = np.degrees(np.arcsin(R[:, 2, 2]))
    print(f"mug_{name}t: {len(R)} frames, {len(add)} added; looking down over 55: {(d > 55).sum()}, over 65: {(d > 65).sum()}, steepest {d.max():.0f}")
cap, i = cv2.VideoCapture(str(UP / "object.webm")), 0
META = json.loads((CASES / "mug_A" / "meta.json").read_text())
while True:
    ok, im = cap.read()
    if not ok:
        break
    if i in where:
        cv2.imwrite(str(where[i]), cv2.resize(im, (META["width"], META["height"]), interpolation=cv2.INTER_AREA), [cv2.IMWRITE_JPEG_QUALITY, 95])
    i += 1
