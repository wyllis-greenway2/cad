"""Truth files: signs, normals, closed mesh, and the fields of the baseline files.  usage: check_truth.py"""
import numpy as np
from scipy import ndimage

from common import all_cases, load_case
import shapes
from score import closed

for name in [n for n in all_cases() if "textured__clean" in n]:
    c = load_case(name)
    t = c.truth
    V, T, N = t["verts"].astype(np.float64), t["tris"], t["normals"].astype(np.float64)
    f = shapes.SHAPES[c.meta["shape"]]
    out_ok = (f(V + 0.3 * N) < 0).mean()  # a step along the normal must leave the solid
    a, b, d = (V[T[:, k]] for k in range(3))
    face = np.cross(b - a, d - a)
    agree = (np.einsum("ij,ij->i", face, N[T].sum(1)) > 0).mean()  # triangle winding against the stored normals
    volume = np.einsum("ij,ij->i", a, np.cross(b, d)).sum() / 6000
    sdf = t["sdf"]
    grid_volume = (sdf > 0).sum() * 0.125 / 1000
    # sdf sign against the formula at random grid points, and against the mesh: solid points lie inside the mesh box
    rng = np.random.default_rng(0)
    i, j, k = (rng.integers(0, n, 20000) for n in sdf.shape)
    p = np.c_[t["x"][i], t["y"][j], t["z"][k]]
    sign = ((sdf[i, j, k] > 0) == (f(p) > 0)).mean()
    above = (V[:, 2] <= 1e-3).all()  # up is -z: nothing below the page
    h = np.load(c.dir / "hull.npz")
    fld = h["field"]
    # field positive inside: the share of truth-solid points (formula) where the hull's field is positive
    P = np.stack(np.meshgrid(h["x"], h["y"], h["z"], indexing="ij"), -1).reshape(-1, 3)
    solid = f(P) > 0.5
    inside = (fld.reshape(-1)[solid] > 0).mean()
    print(f"{c.meta['shape']:13} closed {closed(T)} | normals point out {out_ok:.4f} | winding agrees with normals {agree:.4f} |"
          f" mesh volume {volume:.2f} cm3 (winding gives {'+' if volume > 0 else '-'}), grid {grid_volume:.2f} | sdf sign = formula sign {sign:.4f} |"
          f" nothing under the page {above} | height {-V[:, 2].min():.1f} mm | hull.npz field > 0 on truth solid {inside:.4f}", flush=True)
