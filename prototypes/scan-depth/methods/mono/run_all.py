"""The track's table: every given case, fused and scored, beside the baseline.
usage: run_all.py noisy=0|1 [step=2] [steady=drop] CASE...
Saves DATA/cases/<case>/result_mono[_noisy][_careful][_drop].npz and
DATA/mono/<case>/score_mono[_noisy][_careful][_drop].json, and prints table rows."""
import json
import shutil
import sys
import time
import numpy as np
import mono
import baseline
import fuse as F
from score import row, score

o = dict(a.split("=") for a in sys.argv[1:] if "=" in a)
noisy, step, steady = bool(int(o["noisy"])), int(o.get("step", 2)), o.get("steady", "")
SETS = {"": (6, 0, 4, 0.5), "_careful": (6, 1, 4, 0.65)}  # trunc, margin, kmin, frac; see fuse.decide
for name in [a for a in sys.argv[1:] if "=" not in a]:
    start = time.time()
    c = mono.load_case(name)
    run = mono.hull_file(noisy)[:-4]
    base = json.loads((c.dir / "baseline.json").read_text())[run]
    depths, h = F.aligned_depths(c, noisy, step, steady=steady, log=print)
    dropped = c.n // step - len(depths)
    if steady and dropped == 0 and (mono.OUT / name / f"score_mono{'_noisy' if noisy else ''}.json").exists():  # nothing dropped: the result is the run without steady, to the last number
        for kind in SETS:
            tag = ("_noisy" if noisy else "") + kind
            shutil.copy(mono.OUT / name / f"score_mono{tag}.json", mono.OUT / name / f"score_mono{tag}_{steady}.json")
            shutil.copy(c.dir / f"result_mono{tag}.npz", c.dir / f"result_mono{tag}_{steady}.npz")
        print(f"| {name} | {run} | no frame dropped, same as without |", flush=True)
        continue
    S, idx = F.collect(c, noisy, depths, h)
    axes = [h["x"], h["y"], h["z"]]
    print(f"| {name} | {run} | {row(base)} |")
    for kind, (tr, mg, k, fr) in SETS.items():
        field, info = F.decide(S, idx, h, tr, mg, k, fr)
        v, t = baseline.mesh_of(field, axes)
        s = score(c, v, t)
        s["seconds"], s["views"], s["setting"] = round(time.time() - start), len(depths), [tr, mg, k, fr]
        tag = ("_noisy" if noisy else "") + kind + ("_" + steady if steady else "")
        s["frames_dropped"] = dropped
        np.savez_compressed(c.dir / f"result_mono{tag}.npz", verts=v.astype(np.float32), tris=t.astype(np.int32),
                            field=field, x=axes[0], y=axes[1], z=axes[2])
        (mono.OUT / name / f"score_mono{tag}.json").write_text(json.dumps(s, indent=1))
        print(f"| {name} | mono{kind} on {run} | {row(s)} | closed {s['closed']} {s['seconds']} s", flush=True)
