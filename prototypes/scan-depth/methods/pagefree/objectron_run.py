"""pycolmap on real Objectron videos, against the phone's own AR cameras.
usage: python3 -I objectron_run.py ID... [lens=known|free|each] [reach=8]

Needs objectron_get.py first. Frames are in video order, so each is matched against the next 'reach' frames.
The AR cameras are not truth: they are the phone's own tracking (camera and motion sensor), good to a few mm
over a short walk round an object. Writes DATA/pagefree/objectron/<id>/report_<lens>.json.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))  # -I leaves this folder off the path
import numpy as np

import align
import sfm

DATA = Path("/tmp/claude-0/s/895284824290/scratchpad/scan-depth-data/pagefree/objectron")


def run(ident, lens, reach):
    d = DATA / ident.replace("/", "_")
    ar = np.load(d / "ar.npz")
    n = len(ar["R"])
    names = [f"{i:03d}.jpg" for i in range(n)]
    known = lens == "known"
    known = lens in ("known", "each")  # each: the phone's own lens numbers frame by frame (it refocuses)
    r = sfm.reconstruct(d / "frames", d / f"colmap_{lens}", names, ar["K"] if known else None, None,
                        pairs=sfm.video_pairs(n, reach), each=ar["K_each"] if lens == "each" else None)
    ok = r["ok"]
    rep = dict(id=ident, lens=lens, frames=n, placed=int(ok.sum()), models=int(r["models"]), points=len(r["points"]),
               reproj_px=round(float(r["reproj"]), 3), stage_seconds=[round(float(v)) for v in r["stage_seconds"]],
               focal_ar=round(float(ar["K"][0, 0]), 1), focal_ar_spread=round(float(np.ptp(ar["K_each"][:, 0, 0])), 1))
    if ok.sum() >= 8:
        Rt, tt = ar["R"][ok], ar["t"][ok] * 1000  # mm
        R, t, s = align.similarity(r["R"][ok], r["t"][ok], Rt, tt)
        pos, turn = align.errors(R, t, Rt, tt)
        c = align.centres(Rt, tt)
        path = float(np.linalg.norm(np.diff(c, axis=0), axis=1).sum())
        rep.update(pos_mm=[round(float(np.median(pos)), 2), round(float(np.percentile(pos, 95)), 2), round(float(pos.max()), 2)],
                   turn_deg=[round(float(np.median(turn)), 3), round(float(np.percentile(turn, 95)), 3), round(float(turn.max()), 3)],
                   camera_path_mm=round(path), distance_to_object_mm=round(float(np.linalg.norm(c - ar["centre"] * 1000, axis=1).mean())))
        if not known:
            rep.update(focal_found=round(float(r["params"][0]), 1), k1_found=round(float(r["params"][3]), 4))
        # the table: found plane against the phone's gravity (ARKit's world y is up)
        unit = np.median(np.linalg.norm(align.centres(r["R"][ok], r["t"][ok]) - np.median(r["points"], 0), axis=1))
        found = align.plane(r["points"], align.centres(r["R"][ok], r["t"][ok]), 0.004 * unit)
        if found is None:
            rep["table"] = "no plane with everything on one side"
        else:
            _, Rg, _ = align.umeyama(align.centres(r["R"][ok], r["t"][ok]), c)
            up = Rg @ found[0]
            rep["table"] = dict(points_on_it=int(found[2].sum()), share=round(float(found[2].mean()), 3),
                                tilt_against_gravity_deg=round(float(np.degrees(np.arccos(np.clip(up[1], -1, 1)))), 2))
    (d / f"report_{lens}.json").write_text(json.dumps(rep, indent=1))
    print(json.dumps(rep), flush=True)


if __name__ == "__main__":
    opt = dict(a.split("=") for a in sys.argv[1:] if "=" in a)
    for ident in [a for a in sys.argv[1:] if "=" not in a]:
        run(ident, opt.get("lens", "known"), int(opt.get("reach", 8)))
