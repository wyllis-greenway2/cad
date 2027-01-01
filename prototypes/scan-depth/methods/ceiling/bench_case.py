"""One bench case through a feed-forward multi-view model: camera error, and the outline hull carved by its depth.
usage: bench_case.py CASE [--model da3-large] [--n 18] [--side 540] [--cams noisy|own] [--shift]
Run with the scratchpad venv's python (torch is only needed by run_case.py, which this starts).

1. Takes N frames spread over the case's rings, cuts the middle SIDE x SIDE square (the lens's middle stays the
   picture's middle) into $CEILING_HOME/bench/<case>/frames, and runs run_case.py there.
2. Cameras: lays the model's camera centres over the true ones by one similarity and prints the errors.
3. Depth: fuses the depth maps (truncated signed distance on the hull's 1 mm grid), with
     --cams noisy : the bench's "what a page finder would report" cameras, one scale per frame from the flat page
     --cams own   : the model's cameras after the similarity of step 2 (no page needed but for that alignment)
   and keeps, of baseline's hull_noisy, only what the depth does not see through. Scores it with bench/score.py.
Writes $CEILING_HOME/bench/<case>/result_<model>_<cams>.npz (+ .json).
"""
import argparse
import json
import os
import subprocess
import sys

import cv2
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "..", "bench"))
HOME = os.environ.get("CEILING_HOME", "/tmp/claude-0/s/895284824290/scratchpad/ceiling")

ap = argparse.ArgumentParser()
ap.add_argument("case")
ap.add_argument("--model", default="da3-large")
ap.add_argument("--n", type=int, default=18)
ap.add_argument("--side", type=int, default=540)
ap.add_argument("--cams", default="noisy")
ap.add_argument("--shift", action="store_true", help="fit an offset as well as a scale to each depth map")
ap.add_argument("--trunc", type=float, default=4.0)
ap.add_argument("--bias", type=float, default=0.0, help="mm of solid kept beyond where the depth says the surface is")
ap.add_argument("--python", default=HOME + "/venv/bin/python")
a = ap.parse_args()

from case import load_case  # noqa: E402
import baseline  # noqa: E402
from score import score  # noqa: E402

c = load_case(a.case)
name = c.name
work = f"{HOME}/bench/{name}_{a.n}_{a.side}"
os.makedirs(work + "/frames", exist_ok=True)
pick = np.linspace(0, c.n - 1, a.n).round().astype(int)
x0, y0 = (c.width - a.side) // 2, (c.height - a.side) // 2
for j, i in enumerate(pick):
    cv2.imwrite(f"{work}/frames/{j:03d}.jpg", c.frame(i)[y0:y0 + a.side, x0:x0 + a.side], [cv2.IMWRITE_JPEG_QUALITY, 95])
res_file = f"{work}/ceiling_{a.model}.npz"
if not os.path.exists(res_file):
    subprocess.run([a.python, HERE + "/run_case.py", work, "--model", a.model, "--max", str(a.n)], check=True)
r = np.load(res_file)
n, h, w = r["depth"].shape
sc = w / a.side
Kc = np.diag([sc, sc, 1.0]) @ (c.K - np.array([[0, 0, x0], [0, 0, y0], [0, 0, 0]]))  # the true lens at the depth map's size


def umeyama(p, q):
    mp, mq = p.mean(0), q.mean(0)
    U, S, Vt = np.linalg.svd((q - mq).T @ (p - mp) / len(p))
    D = np.diag([1, 1, np.sign(np.linalg.det(U @ Vt))])
    R = U @ D @ Vt
    s = np.trace(np.diag(S) @ D) / ((p - mp) ** 2).sum(1).mean()
    return s, R, mq - s * R @ mp


# cameras
Rt, tt = c.R[pick], c.t[pick]
Ct = -np.einsum("nji,nj->ni", Rt, tt)
Cm = -np.einsum("nji,nj->ni", r["R"], r["t"])
s, Rs, ts = umeyama(Cm, Ct)
Ca = s * Cm @ Rs.T + ts
Ra = r["R"] @ Rs.T
middle = np.array(c.meta["aim"])
far = np.linalg.norm(Ct - middle, axis=1)
pos = np.linalg.norm(Ca - Ct, axis=1)
ang = np.degrees(np.arccos(np.clip((np.einsum("nij,nij->n", Ra, Rt) - 1) / 2, -1, 1)))
cam_err = dict(position_mm_median=float(np.median(pos)), position_mm_max=float(pos.max()),
               position_percent_median=float(np.median(pos / far) * 100), position_percent_max=float((pos / far).max() * 100),
               rotation_deg_median=float(np.median(ang)), rotation_deg_max=float(ang.max()),
               focal_model=float(np.median(r["K"][:, 0, 0])), focal_true=float(Kc[0, 0]))
print("cameras:", json.dumps({k: round(v, 2) for k, v in cam_err.items()}))

# depth into the hull
hull = np.load(str(c.dir) + "/hull_noisy.npz")
axes = [hull["x"], hull["y"], hull["z"]]
G = np.stack(np.meshgrid(*axes, indexing="ij"), -1).reshape(-1, 3).astype(np.float64)
hv = hull["verts"]
v, u = np.mgrid[:h, :w]
tsdf, seen = np.zeros(len(G), np.float32), np.zeros(len(G), np.float32)
misfit = []
for j, i in enumerate(pick):
    if a.cams == "own":
        K, R, t, d = r["K"][j].astype(np.float64), Ra[j], -Ra[j] @ Ca[j], r["depth"][j] * s
    else:
        K, R, t = Kc, c.R_noisy[i], c.t_noisy[i]
        C = -R.T @ t
        ray = np.stack([(u - K[0, 2]) / K[0, 0], (v - K[1, 2]) / K[1, 1], np.ones_like(u, float)], -1) @ R
        lam = -C[2] / ray[..., 2]
        p = (hv @ R.T + t) @ K.T
        obj = np.zeros((h, w), np.uint8)
        cv2.fillConvexPoly(obj, cv2.convexHull((p[:, :2] / p[:, 2:]).astype(np.int32)), 1)
        off = (cv2.dilate(obj, np.ones((15, 15), np.uint8)) == 0) & (lam > 0) & (lam < 1200)
        dd, ll = r["depth"][j][off], lam[off]
        k, b = np.median(ll / dd), 0.0
        for _ in range(3 if a.shift else 0):
            e = np.abs(k * dd + b - ll)
            good = e <= np.quantile(e, 0.8)
            k, b = np.polyfit(dd[good], ll[good], 1)
        d = r["depth"][j] * k + b
        misfit.append(float(np.median(np.abs(d[off] - lam[off]))))
    cam = G @ R.T + t
    z = cam[:, 2]
    px = np.round(cam[:, 0] / z * K[0, 0] + K[0, 2]).astype(int)
    py = np.round(cam[:, 1] / z * K[1, 1] + K[1, 2]).astype(int)
    ok = (z > 1) & (px >= 0) & (px < w) & (py >= 0) & (py < h)
    dm = np.zeros(len(G), np.float32)
    dm[ok] = d[py[ok], px[ok]]
    sd = dm - z
    ok &= (dm > 0) & (sd > -a.trunc)
    tsdf[ok] += np.clip(sd[ok] / a.trunc, -1, 1)
    seen[ok] += 1
if misfit:
    print(f"flat page, depth misfit after the per-frame fit: median {np.median(misfit):.2f} mm, worst frame {max(misfit):.2f} mm")
shape = [len(x) for x in axes]
inside_by_depth = np.where(seen >= 2, -tsdf / np.maximum(seen, 1) * a.trunc, a.trunc).reshape(shape) + a.bias  # mm, positive inside
field = np.minimum(hull["field"], inside_by_depth)
verts, tris = baseline.mesh_of(field, axes)
out = f"{work}/result_{a.model}_{a.cams}{'_shift' if a.shift else ''}_t{a.trunc:g}_b{a.bias:g}"
np.savez_compressed(out + ".npz", verts=verts, tris=tris, field=field.astype(np.float32), x=axes[0], y=axes[1], z=axes[2])
sc_ = score(c, verts, tris)
sc_["cameras"] = cam_err
sc_["run"] = dict(model=a.model, frames=int(a.n), side=a.side, cams=a.cams, shift=a.shift, trunc=a.trunc, bias=a.bias,
                  seconds=float(r["seconds"]), peak_rss_mb=float(r["peak_rss_mb"]), page_misfit_mm=misfit)
json.dump(sc_, open(out + ".json", "w"), indent=1)
print(json.dumps({k: sc_[k] for k in ("volume_overlap", "cavity_recall", "false_carve", "extra", "to_truth_mm", "from_truth_mm")}))
