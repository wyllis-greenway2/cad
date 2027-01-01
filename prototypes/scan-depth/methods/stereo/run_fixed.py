"""Noisy cameras, corrected from texture, then stereo again.  usage: run_fixed.py CASE [quantile=0.02] [rounds=3]

Needs result_stereo_noisy.npz (run.py CASE noisy) as the model the correction is measured on.
Steps: per-view turn and sideways move from texture, all cameras together (cams.photo_adjust), the outline hull carved
again with those cameras (TRUE outlines, as the baseline), plane sweep and fusion again.
The camera error printed is measured against the true cameras; nothing else reads them.
"""
import json
import sys

import numpy as np

import cams
import fuse
from common import WORK, Scan
from run import depth_maps, mesh_of, row, score


def run(name, quantile=0.02, rounds=3, log=print):
    scan = Scan(name, "noisy")
    z = np.load(scan.case.dir / "result_stereo_noisy.npz")
    log(f"{name}: camera error px (median, 95%%) before: %.2f %.2f" % cams.camera_error(scan), flush=True)
    cams.photo_adjust(scan, z["verts"], z["tris"], rounds, log=log, measure=cams.camera_error)
    scan.hull = cams.carve_hull(scan, quantile)
    hs = score(scan.case, scan.hull["verts"], scan.hull["tris"])
    log(f"| {name} | hull, corrected cameras | {row(hs)} |", flush=True)
    np.savez_compressed(WORK / name / "cams_photo.npz", R=scan.R, t=scan.t, verts=scan.hull["verts"],
                        tris=scan.hull["tris"], field=scan.hull["field"])
    depths, scores = depth_maps(scan, "noisy_fixed", redo=True, log=log)
    field = fuse.solid(scan, fuse.confirm(scan, depths, scores))
    verts, tris = mesh_of(field, scan.hull["axes"])
    np.savez_compressed(scan.case.dir / "result_stereo_noisy_fixed.npz", verts=verts.astype(np.float32),
                        tris=tris.astype(np.int32), field=field, x=scan.hull["axes"][0], y=scan.hull["axes"][1],
                        z=scan.hull["axes"][2])
    s = score(scan.case, verts, tris)
    (scan.case.dir / "result_stereo_noisy_fixed.json").write_text(json.dumps(dict(s, hull_corrected=hs), indent=1))
    log(f"| {name} | stereo noisy_fixed | {row(s)} | closed {s['closed']}", flush=True)


if __name__ == "__main__":
    opts = dict(a.split("=") for a in sys.argv[1:] if "=" in a)
    for name in [a for a in sys.argv[1:] if "=" not in a]:
        try:
            run(name, float(opts.get("quantile", 0.02)), int(opts.get("rounds", 3)))
        except Exception as e:
            print(f"| {name} | FAILED {type(e).__name__}: {e}", flush=True)
