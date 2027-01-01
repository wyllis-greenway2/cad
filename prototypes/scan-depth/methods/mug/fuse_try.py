"""Stereo's fusion again on saved depth maps, with changes real frames may need. Matching itself is not redone.

usage: fuse_try.py CASE tag=NAME [hull=hull_noisy] [depthtag=] [agree_by_size=1] [min_agree=2] [min_score=0.5]
                               [reach=6] [hull_weight=0.3] [min_views=3] [k=8]
agree_by_size=1 : a depth found at half or quarter size was searched in 2 or 4 mm steps; two views then agree on it
                  within 1.5 mm times that size, not 1.5 mm (round 1: 1.5 mm for all).
Everything else is methods/stereo/fuse.py with its constants passed in. Result: R2/results/<case>/stereo_<tag>.npz
"""
import sys

import mugc
import numpy as np

sys.path.insert(0, str(mugc.METHODS / "stereo"))
import fuse  # noqa: E402
from common import Scan  # noqa: E402
from sweep import neighbours  # noqa: E402
from baseline import mesh_of  # noqa: E402

o = dict(a.split("=") for a in sys.argv[2:])
name, hull, tag = sys.argv[1], o.get("hull", "hull_noisy"), o["tag"]
scan = Scan(str(mugc.CASES / name), "noisy", hull)
z = np.load(mugc.R2 / "stereo" / name / f"depth_noisy_{hull}{o.get('depthtag', '')}_p_m.npz")
depths, scores, size = z["depth"], z["score"], z["extra"][:, 2].astype(np.float32)


def confirm(scan, depths, scores, size, min_score, k, min_agree, by_size):
    """fuse.confirm, with the agreement limit growing with the size the match was found at."""
    good = [np.where(s > min_score, d, np.nan) for d, s in zip(depths, scores)]
    out, Kinv = [], np.linalg.inv(scan.K)
    for i in range(scan.n):
        ys, xs = np.nonzero(np.isfinite(good[i]))
        d = good[i][ys, xs]
        tol = fuse.AGREE_MM * (np.maximum(size[i][ys, xs], 1) if by_size else 1)
        world = ((np.c_[xs, ys, np.ones(len(xs))] @ Kinv.T) * d[:, None] - scan.t[i]) @ scan.R[i]
        votes = np.zeros(len(xs), int)
        for j in neighbours(scan, i, k):
            xy, zz = scan.project(world, j)
            votes += np.abs(fuse.sample(good[j], xy) - zz) < tol
        keep = np.full(good[i].shape, np.nan, np.float32)
        keep[ys[votes >= min_agree], xs[votes >= min_agree]] = d[votes >= min_agree]
        out.append(keep)
    return out


kept = confirm(scan, depths, scores, size, float(o.get("min_score", 0.5)), int(o.get("k", 8)), int(o.get("min_agree", 2)),
               bool(int(o.get("agree_by_size", 0))))
field = fuse.solid(scan, kept, min_views=int(o.get("min_views", 3)), reach=float(o.get("reach", 6)),
                   hull_weight=float(o.get("hull_weight", 0.3)))
verts, tris = mesh_of(field, scan.hull["axes"])
out = mugc.R2 / "results" / name
np.savez_compressed(out / f"stereo_{tag}.npz", verts=verts.astype(np.float32), tris=tris.astype(np.int32), field=field,
                    x=scan.hull["axes"][0], y=scan.hull["axes"][1], z=scan.hull["axes"][2])
np.savez_compressed(out / f"stereo_{tag}_kept.npz", depth=np.stack(kept).astype(np.float32))
print(f"{name} stereo_{tag}: confirmed depths on {np.mean([np.isfinite(k).sum() for k in kept]):.0f} px a frame; hull {(scan.hull['field'] > 0).sum() / 1000:.0f} cm3 -> "
      f"{(field > 0).sum() / 1000:.0f} cm3", flush=True)
