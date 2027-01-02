"""Scores of every result in the variant folders, as found and after putting the model where the truth is.

usage: results.py CASE...      (each CASE is a parent case, e.g. cup__textured__phone__v144; all its variants are read)

"placed": the found cameras sit in a page frame that is a little off the true one (measure.placement), so a model
built with them stands up to a millimetre beside the truth. That costs a 4 mm wall much volume overlap and means
nothing to a person who wants the shape. The placed score moves the result by that one rigid move (no scaling, no
bending; found from the cameras and the truth, so it is a scoring aid, not something a scan could do) and scores again.
Writes results.json into each variant folder and prints table rows:
  overlap | cavity recall | false carve | to truth median / 95%      raw, then placed
"""
import json
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "bench"))
from case import CASES, DATA, load_case  # noqa: E402
from measure import placement  # noqa: E402
from score import score  # noqa: E402

KINDS = (("outline 8%", "hull_noisy.npz"), ("outline strict", "hull_noisy_strict.npz"),
         ("stereo", "result_stereo_noisy.npz"), ("mono", "result_mono_noisy_drop.npz"),
         ("mono careful", "result_mono_noisy_careful_drop.npz"))


def short(s):
    return (f"{s['volume_overlap']:.3f} | {s['cavity_recall']:.2f} | {s['false_carve']:.3f} | "
            f"{s['to_truth_mm']['median']:.2f} / {s['to_truth_mm']['p95']:.2f}")


def one(folder, log=print):
    v = load_case(folder)
    parent = load_case(v.meta["of"])
    saved = folder / "results.json"
    res = json.loads(saved.read_text()) if saved.exists() else {}
    place = None
    kinds = KINDS + ((("pipeline's own model", DATA / "real" / "work" / v.meta["of"] / "model" / "mesh_world.npz"),)
                     if v.meta["variant"] == "RRR" else ())
    for label, file in kinds:
        f = folder / file
        if not f.exists():
            continue
        if label in res and res[label]["mtime"] == f.stat().st_mtime:
            continue
        z = np.load(f)
        verts, tris = np.float64(z["verts"]), z["tris"]
        raw = score(parent, verts, tris)
        if place is None:
            place = placement(v, v.K, v.dist, v.R_noisy, v.t_noisy, np.ones(v.n, bool))
        Rw, tw = np.float64(place["R"]), np.float64(place["t"])
        placed = score(parent, verts @ Rw.T + tw, tris)
        res[label] = dict(raw=raw, placed=placed, mtime=f.stat().st_mtime)
        res["placement"] = {k: place[k] for k in ("object_moved_mm", "turn_deg", "object_px_after")}
    share = folder / "result_stereo_noisy.json"
    if share.exists():
        res["match_share"] = json.loads(share.read_text()).get("full_size_match_share")
    saved.write_text(json.dumps(res, indent=1))
    for label, _ in kinds:
        if label in res:
            extra = f" | match share {res['match_share']}" if label == "stereo" and "match_share" in res else ""
            log(f"| {v.meta['of']} | {v.meta['variant']} | {label} | {short(res[label]['raw'])} | {short(res[label]['placed'])} |{extra}",
                flush=True)
    return res


if __name__ == "__main__":
    print("| case | cameras, lens, outlines | result | overlap | cavity recall | false carve | to truth med / 95% | placed: overlap | cavity recall | false carve | to truth med / 95% |")
    print("|---|---|---|---|---|---|---|---|---|---|---|")
    for name in sys.argv[1:]:
        for folder in sorted(CASES.glob(name + "__???")):
            if (folder / "meta.json").exists():
                one(folder)
