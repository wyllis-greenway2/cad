"""Reviewer's check: score saved result meshes again, and measure camera errors with code that shares nothing
with align.py.  usage: review_check.py TAG CASE_FOLDER [FILE_KEY]   (FILE_KEY: self | sim | gravity)"""
import json
import sys

sys.path.insert(0, "/home/user/cad/prototypes/scan-depth/bench")
import numpy as np
from case import DATA, load_case
from score import score

tag, folder = sys.argv[1], sys.argv[2]
key = sys.argv[3] if len(sys.argv) > 3 else "self"
c = load_case(folder)
run = DATA / "pagefree" / "runs" / tag / c.name
rep = json.loads((run / "report.json").read_text())
r = np.load(run / "sfm.npz")
ok = r["ok"]
# own similarity fit (Horn, by quaternion-free Kabsch) of camera positions
A = np.stack([-R.T @ t for R, t in zip(r["R"][ok], r["t"][ok])])
B = np.stack([-R.T @ t for R, t in zip(c.R[ok], c.t[ok])])
a, b = A - A.mean(0), B - B.mean(0)
U, S, Vt = np.linalg.svd(a.T @ b)
d = np.sign(np.linalg.det(U @ Vt))
Rg = (U @ np.diag([1, 1, d]) @ Vt).T
s = (S * [1, 1, d]).sum() / (a ** 2).sum()
pos = np.linalg.norm(s * a @ Rg.T - b, axis=1)
turn = [np.degrees(np.arccos(np.clip((np.trace(Rf @ Rg.T @ Rt.T) - 1) / 2, -1, 1))) for Rf, Rt in zip(r["R"][ok], c.R[ok])]
print(f"{tag} {c.name}: placed {ok.sum()}  position mm median {np.median(pos):.2f} max {pos.max():.2f} (report {rep['sim']['pos_mm']})"
      f"  turn deg median {np.median(turn):.3f} (report {rep['sim']['turn_deg']})")
name = {"self": f"result_pagefree__{tag}.npz", "sim": f"result_pagefree_sim__{tag}.npz", "gravity": f"result_pagefree_gravity__{tag}.npz"}[key]
if (c.dir / name).exists() and rep.get(key, {}).get("score"):
    m = np.load(c.dir / name)
    sc = score(c, m["verts"], m["tris"])
    old = rep[key]["score"]
    print(f"  {key} rescored: overlap {sc['volume_overlap']:.3f} (report {old['volume_overlap']:.3f})  cavity {sc['cavity_recall']:.2f} ({old['cavity_recall']:.2f})"
          f"  false carve {sc['false_carve']:.3f} ({old['false_carve']:.3f})  to truth {sc['to_truth_mm']['median']:.2f}/{sc['to_truth_mm']['p95']:.2f}"
          f" ({old['to_truth_mm']['median']:.2f}/{old['to_truth_mm']['p95']:.2f})  closed {sc.get('closed')}")
