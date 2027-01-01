"""The outline carve on a case: what the app's method can do at best.  usage: baseline.py CASE... [VOXEL=1.0]

Uses the TRUE outlines (masks_true) and scan-fresh's carve.py. Three runs:
  hull.npz               true cameras, no view may disagree (quantile 0)
  hull_noisy.npz         noisy cameras, 8% of views may disagree (carve.py's usual setting)
  hull_noisy_strict.npz  noisy cameras, no view may disagree
Each holds verts, tris (mesh, world mm), field [nx,ny,nz] (mm, positive inside), x, y, z (the grid), quantile.
Scores go to baseline.json in the case. Methods can start from these files.
"""
import json
import sys
import time

import cv2
import numpy as np

import fresh
from case import load_case
from score import row, score

carve, fit = fresh.carve, fresh.fit


def views(case, noisy=False, masks=None):
    """The list carve.py wants: (R, t, mask, K) per frame. Its masks must be square, so ours are padded."""
    masks = case.masks if masks is None else masks
    fit.SIZE = side = max(case.width, case.height)
    out = []
    for i in range(case.n):
        m = np.zeros((side, side), bool)
        m[:case.height, :case.width] = masks[i]
        out.append((*case.cam(i, noisy), m, case.K))
    return out


def rough_box(case, vs, allowed=0.15):
    """Box (lo, hi) round what stands on the page, from a quick blocky vote on a 4 mm grid."""
    axes = [np.arange(-20, 231, 4.0), np.arange(-20, 318, 4.0), np.arange(-200, -1, 4.0)]
    pts = np.stack(np.meshgrid(*axes, indexing="ij"), -1).reshape(-1, 3)
    seen, inside = np.zeros(len(pts)), np.zeros(len(pts))
    for R, t, mask, K in vs[::3]:
        wide = cv2.dilate(mask.astype(np.uint8), np.ones((11, 11), np.uint8))
        i = np.round(fit.project(pts, (R, t, mask, K), K, case.dist)).astype(int)
        ok = (i[:, 0] >= 0) & (i[:, 0] < case.width) & (i[:, 1] >= 0) & (i[:, 1] < case.height)
        seen += ok
        inside[ok] += wide[i[ok, 1], i[ok, 0]]
    keep = pts[(seen > 3) & (inside >= (1 - allowed) * seen)]
    return keep.min(0) - 8, keep.max(0) + 8


def outline_field(case, axes, noisy=False, quantile=0.0, masks=None):
    """carve.py's vote on a grid: mm, positive inside, cut off at the page. masks default to the true ones."""
    pts = np.stack(np.meshgrid(*axes, indexing="ij"), -1).reshape(-1, 3)
    field = carve.carve(pts, views(case, noisy, masks), case.K, case.dist, quantile)
    return np.minimum(field, -pts[:, 2]).astype(np.float32).reshape([len(a) for a in axes])


def mesh_of(field, axes):
    """Surface of a field on an even grid (carve.py's surface nets), largest piece only."""
    carve.VOXEL = float(axes[0][1] - axes[0][0])
    return carve.largest_part(*carve.surface(field, axes))


def run(case, voxel=1.0, log=print):
    case = load_case(case) if isinstance(case, str) else case
    results = {}
    for file, noisy, quantile in (("hull", False, 0.0), ("hull_noisy", True, 0.08), ("hull_noisy_strict", True, 0.0)):
        start = time.time()
        lo, hi = rough_box(case, views(case, noisy))
        axes = [np.arange(lo[0], hi[0], voxel), np.arange(lo[1], hi[1], voxel), np.arange(lo[2], 2 * voxel, voxel)]
        field = outline_field(case, axes, noisy, quantile)
        verts, tris = mesh_of(field, axes)
        np.savez_compressed(case.dir / f"{file}.npz", verts=verts.astype(np.float32), tris=tris.astype(np.int32),
                            field=field, x=axes[0], y=axes[1], z=axes[2], quantile=quantile, noisy=noisy)
        results[file] = score(case, verts, tris)
        results[file]["seconds"] = round(time.time() - start)
        log(f"| {case.name} | {file} | {row(results[file])} |", flush=True)
    (case.dir / "baseline.json").write_text(json.dumps(results, indent=1))
    return results


if __name__ == "__main__":
    names = [a for a in sys.argv[1:] if "=" not in a]
    voxel = float(dict(a.split("=") for a in sys.argv[1:] if "=" in a).get("VOXEL", 1.0))
    for name in names:
        run(name, voxel)
