"""Shadow carve and flattened roof together: what is solid in both.  usage: combine.py CASE...

Reads <case>/result_shading.npz (selfshadow.py) and <case>/result_shading_flatten.npz (flatten.py), both made with
noisy cameras on hull_noisy_strict. Both only ever remove volume from the outline model, so "solid in both" is
the natural way to join them. Writes <case>/result_shading_both.npz and prints the bench's score.
"""
import json
import sys

import numpy as np
import open3d as o3d

import common as cm
import baseline
from score import row, score

for name in sys.argv[1:]:
    case = cm.load_case(name)
    _, _, field, axes = cm.hull(case, "hull_noisy_strict")
    pts = np.stack(np.meshgrid(*axes, indexing="ij"), -1).astype(np.float32)
    both = field.astype(np.float32)
    for file in ("result_shading.npz", "result_shading_flatten.npz"):
        z = np.load(case.dir / file)
        inside = -cm.scene_of(z["verts"], z["tris"]).compute_signed_distance(o3d.core.Tensor(pts), nthreads=2, nsamples=3).numpy()
        both = np.minimum(both, inside)  # mm, positive inside
    v, t = baseline.mesh_of(both, axes)
    np.savez_compressed(case.dir / "result_shading_both.npz", verts=v.astype(np.float32), tris=t.astype(np.int32))
    s = score(case, v, t)
    (cm.OUT / f"both_{name}.json").write_text(json.dumps(s, indent=1))
    print(f"| {name} | noisy | outline | {row(json.loads((case.dir / 'baseline.json').read_text())['hull_noisy_strict'])} |")
    print(f"| | | shadow carve + flatten | {row(s)} |", flush=True)
