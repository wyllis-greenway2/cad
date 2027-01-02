"""Is the page's frame of reference what a result from real cameras still loses? Uses truth: to find out why only.

usage: gauge_score.py WORLD CASE CAMERA_FILE    (CAMERA_FILE in the bench case: the cameras the world was made from)
Scores the world's strict outline carve, and its stereo and mono results where they exist, as they are and again
after the one world shift, turn and scale that gauge.py finds for those cameras is undone.
"""
import sys

import numpy as np
from scipy.spatial.transform import Rotation

import gauge
from baseline import mesh_of
from case import DATA, load_case
from score import score

world, name, file = sys.argv[1:4]
c = load_case(name)
W = DATA / "cams" / "worlds" / world
z = np.load(c.dir / file)
frames = np.where(z["ok"])[0] if "ok" in z.files else z["used"]
g = gauge.fit(c, z["R"], z["t"], z["K"], z["dist"], frames)
Rg = Rotation.from_rotvec(g["p"][:3]).as_matrix()
back = lambda v: (v - g["mid"] - g["p"][3:6]) @ Rg / g["scale"] + g["mid"]  # the inverse of gauge.fit's move
for label, f in (("outline, strict", W / "cases" / name / "hull_noisy_strict.npz"), ("stereo", W / "cases" / name / "result_stereo_noisy.npz"),
                 ("mono", W / "cases" / name / "result_mono_noisy.npz")):
    if not f.exists():
        continue
    r = np.load(f)
    v, t = (r["verts"], r["tris"]) if "verts" in r.files else mesh_of(r["field"], [r["x"], r["y"], r["z"]])
    a, b = score(c, np.float64(v), t), score(c, back(np.float64(v)), t)
    cell = lambda s: f"{s['volume_overlap']:.3f} / {s['cavity_recall']:.2f} / {s['false_carve']:.3f} / {s['to_truth_mm']['p95']:.2f}"
    print(f"| {name} | {world} | {label} | {cell(a)} | {cell(b)} | scale {g['scale'] - 1:+.2%}, shift {g['shift']:.2f} mm, turn {g['turn']:.2f} deg |", flush=True)
