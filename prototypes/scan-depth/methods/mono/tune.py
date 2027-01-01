"""Try fusion settings on cases, with the depth pictures worked out once.
usage: tune.py CASE[,CASE...] [noisy=0] [step=2] [refine=0] [edge=8] [steady=0] SETTINGS...
SETTINGS are trunc:margin:kmin:frac, for example 6:0:4:0.5. refine=1 also fits every frame again to the first
fused model (made with the first setting) and repeats the settings (marked r)."""
import sys
import json
import numpy as np
import mono
import baseline
import fuse as F
from score import row, score

names = sys.argv[1].split(",")
o = dict(a.split("=") for a in sys.argv[2:] if "=" in a)
sets = [tuple(float(x) for x in a.split(":")) for a in sys.argv[2:] if ":" in a]
noisy, step, refine = bool(int(o.get("noisy", 0))), int(o.get("step", 2)), int(o.get("refine", 0))
for name in names:
    c = mono.load_case(name)
    base = json.loads((c.dir / "baseline.json").read_text())[mono.hull_file(noisy)[:-4]]
    print(f"{name} noisy={int(noisy)} step={step} {o}\n  base          | {row(base)} |", flush=True)
    depths, h = F.aligned_depths(c, noisy, step, edge=float(o.get('edge', 8)), steady=o.get('steady', ''), log=print)
    axes = [h["x"], h["y"], h["z"]]
    for r in range(refine + 1):
        S, idx = F.collect(c, noisy, depths, h)
        first = None
        for tr, mg, k, fr in sets:
            field, info = F.decide(S, idx, h, tr, mg, int(k), fr)
            v, t = baseline.mesh_of(field, axes)
            first = first or (v, t)
            print(f"  {'r' * r}{tr:g}:{mg:g}:{k:g}:{fr:g} | {row(score(c, v, t))} |", flush=True)
        if r < refine:
            depths, h = F.aligned_depths(c, noisy, step, ref=first)
