"""Try settings of relief.solve on a cached observation, fast.  usage: tune.py CASE COARSE true|noisy "k=v k=v" ...

Prints, per setting, the distance to truth on relief_block's two relief faces (no volume score).
"""
import sys

import numpy as np

import common as cm
import relief

name, coarse, cams = sys.argv[1:4]
case = cm.load_case(name)
split = 0 if coarse == "plain" else 1
verts, tris = relief.plain_block() if coarse == "plain" else cm.hull(case, coarse)[:2]
obs = relief.observe(case, verts, tris, cams == "noisy", dict(relief.P, split=split),
                     cache=cm.OUT / f"obs_{name}_{coarse}_{cams}_{split}.npz")
relief.near_relief(case, obs["verts"], obs["tris"], "coarse")
for setting in sys.argv[4:]:
    p = dict(relief.P, **{k: float(v) for k, v in (a.split("=") for a in setting.split())})
    p["fine"] = int(p["fine"])
    moved, info = relief.solve(obs, p, log=lambda *a, **k: None)
    print(setting)
    relief.near_relief(case, moved, obs["tris"], "shading")
