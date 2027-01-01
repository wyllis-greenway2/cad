"""Round 1's one-picture depth (methods/mono, Depth Anything V2 Small) on a truth-free case, code untouched.

usage: run_mono.py CASE [hull=hull_noisy_strict] [step=2] [tag=]
The same calls as methods/mono/run_all.py with noisy=1 (its two settings, plain and careful), less the scoring.
hull=hull_noisy is a CHANGE (round 1 always started from the strict hull); it is kept apart by its tag.
Results: R2/results/<case>/mono[_careful][_tag].npz
"""
import sys
import time

import mugc
import numpy as np

sys.path.insert(0, str(mugc.METHODS / "mono"))
import mono  # noqa: E402
import fuse as F  # noqa: E402
import baseline  # noqa: E402

opts = dict(a.split("=") for a in sys.argv[2:])
name, hull, step, tag = sys.argv[1], opts.get("hull", "hull_noisy_strict"), int(opts.get("step", 2)), opts.get("tag", "")
if hull != "hull_noisy_strict":
    mono.hull_file = lambda noisy: hull + ".npz"
    mono.OUT = mono.OUT.parent / ("mono_" + hull)  # its own caches
start = time.time()
c = mono.load_case(str(mugc.CASES / name))
depths, h = F.aligned_depths(c, True, step, log=print)
S, idx = F.collect(c, True, depths, h)
axes = [h["x"], h["y"], h["z"]]
out = mugc.R2 / "results" / name
out.mkdir(parents=True, exist_ok=True)
for kind, (tr, mg, k, fr) in {"": (6, 0, 4, 0.5), "_careful": (6, 1, 4, 0.65)}.items():  # run_all.py's SETS
    field, info = F.decide(S, idx, h, tr, mg, k, fr)
    v, t = baseline.mesh_of(field, axes)
    np.savez_compressed(out / f"mono{kind}{tag}.npz", verts=v.astype(np.float32), tris=t.astype(np.int32), field=field,
                        x=axes[0], y=axes[1], z=axes[2])
    print(f"{name} mono{kind}{tag} on {hull}: {len(depths)} of {c.n // step} views fitted; hull {(h['field'] > 0).sum() / 1000:.0f} cm3 -> "
          f"{(field > 0).sum() / 1000:.0f} cm3; {time.time() - start:.0f} s", flush=True)
