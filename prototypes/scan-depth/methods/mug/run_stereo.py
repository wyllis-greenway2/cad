"""Round 1's stereo (methods/stereo) on a truth-free case, its code and constants untouched.

usage: run_stereo.py CASE [hull=hull_noisy] [tag=] [stride=1]
The same calls as methods/stereo/run.py's run(), less the scoring against truth. Depth maps go to R2/stereo/<case>/,
the result to R2/results/<case>/stereo[_tag].npz (verts, tris, field, x, y, z, share).
"""
import sys
import time

import mugc
import numpy as np

sys.path.insert(0, str(mugc.METHODS / "stereo"))
import fuse  # noqa: E402
import run as stereo_run  # noqa: E402
from common import Scan  # noqa: E402  (the stereo track's common.py)
from baseline import mesh_of  # noqa: E402

opts = dict(a.split("=") for a in sys.argv[2:])
name, hull, tag, stride = sys.argv[1], opts.get("hull", "hull_noisy"), opts.get("tag", ""), int(opts.get("stride", 1))
start = time.time()
scan = Scan(str(mugc.CASES / name), "noisy", hull)
depths, scores = stereo_run.depth_maps(scan, "noisy_" + hull + tag, stride=stride)
extra = stereo_run.depth_maps.extra
on = sum(np.isfinite(scan.hull_range(i)[0]).sum() for i in range(0, scan.n, 6))
hit = sum(((extra[i][2] == 1) & (scores[i] > 0.7)).sum() for i in range(0, scan.n, 6))
share = float(hit / on)
kept = fuse.confirm(scan, depths, scores, k=8 * stride)
field = fuse.solid(scan, kept)
verts, tris = mesh_of(field, scan.hull["axes"])
out = mugc.R2 / "results" / name
out.mkdir(parents=True, exist_ok=True)
np.savez_compressed(out / f"stereo{tag}.npz", verts=verts.astype(np.float32), tris=tris.astype(np.int32), field=field,
                    x=scan.hull["axes"][0], y=scan.hull["axes"][1], z=scan.hull["axes"][2], share=share)
np.savez_compressed(out / f"stereo{tag}_kept.npz", depth=np.stack(kept).astype(np.float32))
h = scan.hull["field"]
print(f"{name} stereo{tag} on {hull}: full-size match share {share:.3f} (gate 0.33); hull {(h > 0).sum() / 1000:.0f} cm3 -> "
      f"{(field > 0).sum() / 1000:.0f} cm3; confirmed depths on {np.mean([np.isfinite(k).sum() for k in kept]):.0f} px a frame; "
      f"{time.time() - start:.0f} s", flush=True)
