"""Everything on every default case, one after the other.  usage: run_all.py [what=detect,relief,shadow,selfshadow,flatten] [settings=fair,true] [CASE...]

Two settings each:
  fair : noisy cameras, on hull_noisy_strict (the outline carve from TRUE outlines with noisy cameras)
  true : true cameras, on hull (a ceiling)
selfshadow (selfshadow.py, the track's result) writes <case>/result_shading.npz (fair) and
<case>/result_shading_truecams.npz; relief (relief.py) writes <case>/result_shading_relief.npz and
<case>/result_shading_relief_truecams.npz; flatten (flatten.py) writes <case>/result_shading_flatten.npz. All are scored with the bench's score.py. Results are added to DATA/shading/results.jsonl; finished rows are skipped on a second run.
"""
import json
import sys
import time

import numpy as np

import common as cm
import detect
import flatten
import relief
import selfshadow
import shadow
from score import score

LOG = cm.OUT / "results.jsonl"
SETTINGS = (("fair", "hull_noisy_strict", True), ("true", "hull", False))


def done():
    return {(r["what"], r["case"], r["setting"]) for r in map(json.loads, LOG.read_text().splitlines())} if LOG.exists() else set()


def add(row):
    with open(LOG, "a") as f:
        f.write(json.dumps(row) + "\n")


if __name__ == "__main__":
    opts = dict(a.split("=") for a in sys.argv[1:] if "=" in a)
    names = [a for a in sys.argv[1:] if "=" not in a] or [f"{s}__{l}" for l in ("plain__phone", "textured__clean") for s in cm.SHAPES]
    quiet = lambda *a, **k: None
    for what in opts.get("what", "detect,relief,shadow").split(","):
        for setting, run, noisy in SETTINGS:
            if setting not in opts.get("settings", "fair,true").split(","):
                continue
            for name in names:
                if (what, name, setting) in done():
                    continue
                start = time.time()
                case = cm.load_case(name)
                if what == "detect":
                    row = detect.run(name, run, "noisy" if noisy else "true", log=quiet)
                elif what == "shadow":
                    r = shadow.run(name, run, noisy, log=quiet)
                    row = dict(light_off_deg=r["light_off_deg"], L=r["L"], removed={k: list(map(float, v)) for k, v in r["res"].items()})
                elif what == "flatten":
                    verts, tris = cm.hull(case, run)[:2]
                    xs, ys, lit = shadow.page_light(case, verts, tris, noisy)
                    L, _ = shadow.light_from_shadow(verts, xs, ys, lit)
                    v, t, H = flatten.flatten(case, verts, tris, L, noisy, log=quiet)
                    file = case.dir / ("result_shading_flatten.npz" if setting == "fair" else "result_shading_flatten_truecams.npz")
                    np.savez_compressed(file, verts=v.astype(np.float32), tris=t.astype(np.int32), coarse=run, noisy=noisy)
                    row = dict(score=score(case, v, t), baseline=json.loads((case.dir / "baseline.json").read_text())[run],
                               moved_mm=float(-H.mean()))
                elif what == "selfshadow":
                    v, t, row = selfshadow.run(name, run, "noisy" if noisy else "true", log=quiet)
                    file = case.dir / ("result_shading.npz" if setting == "fair" else "result_shading_truecams.npz")
                    np.savez_compressed(file, verts=v.astype(np.float32), tris=t.astype(np.int32), coarse=run, noisy=noisy)
                else:
                    verts, tris = cm.hull(case, run)[:2]
                    fv, ft, moved, info = relief.refine(case, verts, tris, noisy, log=quiet)
                    file = case.dir / ("result_shading_relief.npz" if setting == "fair" else "result_shading_relief_truecams.npz")
                    np.savez_compressed(file, verts=moved.astype(np.float32), tris=ft.astype(np.int32), coarse=run, noisy=noisy)
                    row = dict(score=score(case, moved, ft), baseline=json.loads((case.dir / "baseline.json").read_text())[run],
                               moved_mm=float(np.abs(info["h"]).mean()))
                row.update(what=what, case=name, setting=setting, seconds=round(time.time() - start))
                add(row)
                print(what, name, setting, row["seconds"], "s", flush=True)
