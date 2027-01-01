"""Fuse aligned single-picture depth into the outline hull and score it.

usage: fuse.py CASE [noisy=0] [step=1] [mode=hull] [warp=1] [trunc=6] [margin=2] [kmin=4] [frac=0.5] [edge=8]
               [save=0] [tag=]
Start: the baseline hull (hull.npz with true cameras, hull_noisy_strict.npz with noisy ones; both carved from the
TRUE outlines). A voxel is taken out of the hull when at least kmin views see it in front of their depth surface
by more than `margin` mm, and those views are at least `frac` of the views that see it near or in front of it.
"""
import json
import warnings
import sys
import time

import cv2
import numpy as np
from scipy.ndimage import map_coordinates

import mono
from mono import N
import baseline
from score import row, score


def aligned_depths(c, noisy, step=1, mode="hull", warp=True, edge=8.0, tol=(3.0, 2.0, 1.0), margin_crop=1.15, ref=None,
                   steady="", log=None):
    """Per used frame: (i, box, z [N,N] mm with nan where not to be trusted). Cached on disk when ref is None.
    ref: (verts, tris) of a fused model; each frame is then fitted to that model's depth, not the hull's.
    steady: "fix" or "drop", for frames whose fitted scale (inverse depth per unit of the network's number) is
    far below the case's usual one (the upper quarter point over the frames). That happens when a view shows
    little of the hull but a flat lid over a hollow: the fit can then agree with the lid everywhere by switching
    the network off (scale 0). "fix": below 0.7 of usual, fit again with the usual scale given (this FAILED: the
    true scale differs between rings by a factor of two). "drop": below 0.3 of usual, the frame is not used."""
    key = f"z_{int(noisy)}_{step}_{mode}_{int(warp)}_{edge:g}_{'-'.join(f'{x:g}' for x in np.atleast_1d(tol))}"
    f = mono.OUT / c.name / f"{key}{'_' + steady if steady else ''}.npz"
    h = mono.load_hull(c, noisy)
    if ref is None and f.exists():
        d = np.load(f)
        return list(zip(d["i"], d["boxes"], d["z"])), h
    inv, boxes = mono.depth_maps(c, margin_crop)
    sc = mono.scene(h["verts"], h["tris"])
    sc_ref = None if ref is None else mono.scene(*ref)
    geo, fits = {}, {}
    for i in range(0, c.n, step):
        page, sheet, hull, inside = geo[i] = mono.view_geometry(c, i, boxes[i], sc, noisy)[:3] + (None,)
        if ref is None:
            fits[i] = mono.align(inv[i], page, sheet, hull, mode, warp=warp, tol=tol)
        else:
            r = mono.view_geometry(c, i, boxes[i], sc_ref, noisy)[2]
            fits[i] = mono.align(inv[i], page, sheet, hull, mode, warp=warp, tol=tol, ref=r, ref_ok=np.isfinite(r))
    again = []
    if steady:
        a = {i: fit[1][0] for i, fit in fits.items() if fit[1] is not None}
        usual = float(np.percentile(list(a.values()), 75))
        again = [i for i in a if a[i] < (0.7 if steady == "fix" else 0.3) * usual]
        for i in again:
            page, sheet, hull, _ = geo[i]
            fits[i] = mono.align(inv[i], page, sheet, hull, mode, warp=warp, tol=tol, a_fix=usual) if steady == "fix" \
                else (None, None)
        if log:
            log(f"  steady={steady}: usual scale {usual:.4f}, {len(again)} of {len(a)} frames: {again}")
    out = []
    for i, (z, coef) in fits.items():
        if coef is None:
            continue
        page, sheet, hull, _ = geo[i]
        z = np.fmin(z, page)  # nothing is under the page
        z = np.fmax(z, hull)  # nothing is in front of the hull
        if edge > 0:  # depth jumps are smeared by the network: do not trust pixels next to one
            k = np.ones((5, 5), np.uint8)
            zz = np.where(np.isfinite(z), z, 1e6).astype(np.float32)
            jump = (cv2.dilate(zz, k) - cv2.erode(zz, k)) > edge
            z = np.where(jump, np.nan, z)
        z[~np.isfinite(hull)] = np.nan
        out.append((i, boxes[i], z.astype(np.float32)))
    if ref is None:
        np.savez(f, i=[a[0] for a in out], boxes=[a[1] for a in out], z=[a[2] for a in out], again=again)
    return out, h


def collect(c, noisy, depths, h):
    """For every voxel of the hull (and a shell round it) and every view: depth seen minus the voxel's depth, mm.
    Positive: the voxel is in front of what the view saw (air). nan: the view says nothing."""
    field, axes = h["field"], [h["x"], h["y"], h["z"]]
    idx = np.argwhere(field > -1.5)
    pts = np.stack([axes[k][idx[:, k]] for k in range(3)], 1)
    S = np.full((len(depths), len(pts)), np.nan, np.float32)
    for n, (i, box, z) in enumerate(depths):
        xy, d = c.project(pts, i, noisy)
        u = ((xy + 0.5 - box[:2]) * N / box[2] - 0.5).astype(np.float32)
        S[n] = map_coordinates(z, [u[:, 1], u[:, 0]], order=1, cval=np.nan, prefilter=False) - d
    return S, idx


def decide(S, idx, h, trunc=6.0, margin=0.0, kmin=4, frac=0.5):
    """The fused field (mm, positive inside). Views that see the voxel more than `trunc` behind their surface say
    nothing (it is hidden from them). Of the rest, the voxel is air when more than `frac` see it more than
    `margin` in front of their surface, and at least kmin views have a say."""
    field = h["field"]
    s = np.where(S > -trunc, np.minimum(S, trunc), np.nan)
    count = np.isfinite(s).sum(0)
    with np.errstate(all="ignore"), warnings.catch_warnings():
        warnings.simplefilter("ignore")
        q = np.nanquantile(s, 1 - frac, axis=0)
    inside = np.where(count >= kmin, margin - q, trunc)
    out = field.copy()
    at = tuple(idx.T)
    out[at] = np.minimum(field[at], inside)
    return out, dict(voxels=int(len(inside)), carved=int(((inside < 0) & (field[at] > 0)).sum()))


def fuse(c, noisy, depths, h, trunc=6.0, margin=0.0, kmin=4, frac=0.5):
    S, idx = collect(c, noisy, depths, h)
    field, info = decide(S, idx, h, trunc, margin, kmin, frac)
    return field, [h["x"], h["y"], h["z"]], info


def main():
    name = sys.argv[1]
    o = dict(a.split("=") for a in sys.argv[2:])
    noisy = bool(int(o.get("noisy", 0)))
    c = mono.load_case(name)
    start = time.time()
    depths, h = aligned_depths(c, noisy, int(o.get("step", 1)), o.get("mode", "hull"), bool(int(o.get("warp", 1))),
                               float(o.get("edge", 8)), [float(x) for x in o.get("tol", "3,2,1").split(",")])
    field, axes, info = fuse(c, noisy, depths, h, float(o.get("trunc", 6)), float(o.get("margin", 0)),
                             int(o.get("kmin", 4)), float(o.get("frac", 0.5)))
    verts, tris = baseline.mesh_of(field, axes)
    s = score(c, verts, tris)
    base = json.loads((c.dir / "baseline.json").read_text())[mono.hull_file(noisy)[:-4]]
    print(f"{name} noisy={int(noisy)} {' '.join(sys.argv[2:])}  views {len(depths)}  {info}  {time.time() - start:.0f} s")
    print(f"  base | {row(base)} |")
    print(f"  mono | {row(s)} | closed {s['closed']}", flush=True)
    tag = o.get("tag", "")
    if tag or int(o.get("save", 0)):
        out = mono.OUT / name / f"result_mono{'_noisy' if noisy else ''}{tag}.npz"
        np.savez_compressed(out, verts=verts.astype(np.float32), tris=tris.astype(np.int32), field=field,
                            x=axes[0], y=axes[1], z=axes[2])
        (mono.OUT / name / f"score_mono{'_noisy' if noisy else ''}{tag}.json").write_text(json.dumps(s, indent=1))


if __name__ == "__main__":
    main()
