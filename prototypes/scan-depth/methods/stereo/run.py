"""Stereo on one case, scored.  usage: run.py CASE [true|noisy] [key=value ...]

keys: hull=hull|hull_noisy|hull_noisy_strict (default: hull for true cameras, hull_noisy for noisy)
      tag=name (result file result_stereo_<cams>[_tag].npz), redo=1 (do not reuse saved depth maps)
      stride=2 (depth in every second frame only)
Inputs: the frames, the chosen cameras, K and lens, and the bench's outline hull for those cameras
(the hull is carved from the TRUE outlines, as the baseline it is compared with).
"""
import json
import sys
import time

import numpy as np

import fuse
from common import WORK, Scan
from sweep import depth_map, depth_map_pyramid

sys.path.insert(0, str(__import__("common").HERE.parents[1] / "bench"))
from baseline import mesh_of  # noqa: E402
from score import row, score  # noqa: E402


DEPTH_TAG = __import__('os').environ.get('DEPTH_TAG', '_m')  # depth maps of a variant are kept apart; '_m': careful choice
TEXTURE_ENOUGH = 0.33  # below this share of full-size matches the object is too plain for stereo: keep the hull


def depth_maps(scan, tag, redo=False, log=print, sizes=(2, 4), stride=1):
    """Depth and score maps of all frames, kept on disk. sizes=() is the single-size first version.

    stride=2 measures depth only in every second frame (all frames still serve as neighbours): half the time.
    """
    file = WORK / scan.name / f"depth_{tag}{'_p' if sizes else ''}{f'_s{stride}' if stride > 1 else ''}{DEPTH_TAG}.npz"
    if file.exists() and not redo:
        z = np.load(file)
        depth_maps.extra = z["extra"] if "extra" in z.files else None
        return list(z["depth"]), list(z["score"])
    file.parent.mkdir(parents=True, exist_ok=True)
    depths, scores, extra = [], [], []
    start = time.time()
    smalls = [(f, scan.scaled(f)) for f in sizes]
    for i in range(scan.n):
        if i % stride:
            depths.append(np.full((scan.h, scan.w), np.nan, np.float32))
            scores.append(np.full((scan.h, scan.w), -1, np.float32))
            extra.append(np.zeros((3, scan.h, scan.w), np.float16))
            continue
        d, s = depth_map_pyramid(scan, smalls, i)[:2] if sizes else depth_map(scan, i)[:2]
        extra.append(depth_map_pyramid.extra.astype(np.float16) if sizes else np.zeros((3, scan.h, scan.w), np.float16))
        depths.append(d), scores.append(s)
        if i % 12 == 11:
            log(f"  depth maps {i + 1}/{scan.n}, {time.time() - start:.0f} s", flush=True)
    depth_maps.extra = np.stack(extra)  # per frame: lead, width of the peak (mm), size the match came from
    np.savez_compressed(file, depth=np.stack(depths), score=np.stack(scores), extra=depth_maps.extra)
    return depths, scores


def run(name, cams="noisy", hull=None, tag="", redo=False, log=print, stride=1):
    scan = Scan(name, cams, hull)
    label = cams + (f"_{hull}" if hull else "") + (f"_{tag}" if tag else "")
    depths, scores = depth_maps(scan, cams + (f"_{hull}" if hull else ""), redo, log, stride=stride)
    share = None
    if depth_maps.extra is not None:  # share of the hull's picture that found a good match at full size
        on = sum(np.isfinite(scan.hull_range(i)[0]).sum() for i in range(0, scan.n, 6))
        hit = sum(((depth_maps.extra[i][2] == 1) & (scores[i] > 0.7)).sum() for i in range(0, scan.n, 6))
        share = round(float(hit / on), 3)
    kept = fuse.confirm(scan, depths, scores, k=8 * stride)
    field = fuse.solid(scan, kept)
    verts, tris = mesh_of(field, scan.hull["axes"])
    out = scan.case.dir / f"result_stereo_{label}.npz"
    np.savez_compressed(out, verts=verts.astype(np.float32), tris=tris.astype(np.int32), field=field,
                        x=scan.hull["axes"][0], y=scan.hull["axes"][1], z=scan.hull["axes"][2])
    if label == "noisy":  # the run on fair inputs is the track's result
        np.savez_compressed(scan.case.dir / "result_stereo.npz", verts=verts.astype(np.float32),
                            tris=tris.astype(np.int32))
    s = score(scan.case, verts, tris)
    s["full_size_match_share"] = share
    s["texture_enough"] = None if share is None else bool(share >= TEXTURE_ENOUGH)
    (scan.case.dir / f"result_stereo_{label}.json").write_text(json.dumps(s, indent=1))
    log(f"| {name} | stereo {label} | {row(s)} | closed {s['closed']} | match share {share}", flush=True)
    return s


if __name__ == "__main__":
    opts = dict(a.split("=") for a in sys.argv[1:] if "=" in a)
    args = [a for a in sys.argv[1:] if "=" not in a]
    run(args[0], args[1] if len(args) > 1 else "noisy", opts.get("hull"), opts.get("tag", ""), bool(opts.get("redo")),
        stride=int(opts.get("stride", 1)))
