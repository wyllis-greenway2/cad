"""Round 1's own-shadow carving (methods/shading/selfshadow.py) on a truth-free case, code untouched.

usage: run_shadow.py CASE [hull=hull_noisy_strict] [tag=] [key=value of selfshadow.P ...]
The same calls as selfshadow.run(), less the truth: lamp from the page shadow over all frames (ONE direction, as if
the lamp stood still relative to the page), then the carve. Result: R2/results/<case>/shadow[_tag].npz
"""
import sys
import time

import mugc
import numpy as np

sys.path.insert(0, str(mugc.METHODS / "shading"))
import common as cm  # noqa: E402  (the shading track's common.py)
import selfshadow  # noqa: E402
import shadow  # noqa: E402

opts = dict(a.split("=") for a in sys.argv[2:])
name, hull, tag = sys.argv[1], opts.pop("hull", "hull_noisy_strict"), opts.pop("tag", "")
p = dict(selfshadow.P, **{k: float(v) for k, v in opts.items()})
start = time.time()
case = cm.load_case(str(mugc.CASES / name))
verts, tris, field, axes = cm.hull(case, hull)
xs, ys, lit = shadow.page_light(case, verts, tris, True)
L, iou = shadow.light_from_shadow(verts, xs, ys, lit)
dark = np.isfinite(lit) & (lit < 0.68)
print(f"{name}: page shadow: {100 * dark.sum() / np.isfinite(lit).sum():.1f}% of the seen paper is below 0.68 of white; lamp found {L.round(2)} "
      f"(overlap of its shadow with the dark paper {iou:.2f})", flush=True)
occ, removed, info = selfshadow.carve(case, field, axes, L, True, p, print)
v, t = selfshadow.surface(field, axes, removed)
out = mugc.R2 / "results" / name
out.mkdir(parents=True, exist_ok=True)
import scipy.ndimage as ndi
keep = ndi.binary_opening(removed, iterations=1)
away = ndi.gaussian_filter(ndi.distance_transform_edt(~keep) - ndi.distance_transform_edt(keep), 0.7) if removed.any() else np.full(field.shape, 99.0)
np.savez_compressed(out / f"shadow{tag}.npz", verts=v.astype(np.float32), tris=t.astype(np.int32),
                    field=np.minimum(field, away).astype(np.float32), x=axes[0], y=axes[1], z=axes[2], L=L, lit=lit, **info)
print(f"{name} shadow{tag} on {hull}: removed {removed.sum() / 1000:.1f} cm3 of {(field > 0).sum() / 1000:.0f}; dark level {info['level']:.3f}, "
      f"unlit faces {info['unlit']:.3f}, lamp strength {info['lamp']:.3f}; {time.time() - start:.0f} s", flush=True)
