"""The reviewer's re-run of selfshadow.py.  usage: review_run.py CASE[:run[:cams]]... [key=value...]

Saves each mesh under DATA/shading/review/ and scores it by calling bench/score.py as its own program,
so the numbers do not pass through the method's code. Also scores the outline mesh again the same way.
"""
import json
import subprocess
import sys

import numpy as np

import common as cm
import selfshadow

OUT = cm.OUT / "review"
SCORE = str(cm.HERE.parents[1] / "bench" / "score.py")


def scored(case, mesh):
    return json.loads(subprocess.run([sys.executable, SCORE, str(case), str(mesh)], capture_output=True, text=True, check=True).stdout)


def line(s):
    a, b = s["to_truth_mm"], s["from_truth_mm"]
    return (f"{s['volume_overlap']:.3f} | {s['cavity_recall']:.2f} | {s['false_carve']:.3f} | {s['extra']:.3f} | "
            f"{a['median']:.2f} / {a['p95']:.2f} | {b['median']:.2f} / {b['p95']:.2f} | {s['closed']}")


if __name__ == "__main__":
    opts = dict(a.split("=") for a in sys.argv[1:] if "=" in a)
    tag = "_".join(f"{k}{v}" for k, v in opts.items())
    for arg in [a for a in sys.argv[1:] if "=" not in a]:
        parts = arg.split(":")
        name, run, cams = parts[0], (parts[1:2] or ["hull_noisy_strict"])[0], (parts[2:3] or ["noisy"])[0]
        if run == "hull":
            cams = "true"
        v, t, res = selfshadow.run(name, run, cams, log=lambda *a, **k: None, **opts)
        file = OUT / f"{name}__{run}__{cams}{'__' + tag if tag else ''}.npz"
        np.savez_compressed(file, verts=v.astype(np.float32), tris=t.astype(np.int32))
        mine = scored(name, file)
        base = scored(name, cm.load_case(name).dir / f"{run}.npz")
        true = np.float64(cm.load_case(name).meta["light_towards"])
        off = np.degrees(np.arccos(np.clip(np.float64(res["L"]) @ true, -1, 1)))
        with open(OUT / "rows.jsonl", "a") as f:
            f.write(json.dumps(dict(case=name, run=run, cams=cams, opts=opts, base=base, mine=mine, lamp_off=off,
                                    removed_cm3=res["removed_cm3"], removed_true_solid=res["removed_true_solid"])) + "\n")
        print(f"| {name} | {run} {cams} {tag} | outline | {line(base)} | |")
        print(f"| | | shadow | {line(mine)} | lamp off {off:.1f} deg, removed {res['removed_cm3']:.1f} cm3, {100 * res['removed_true_solid']:.1f}% of it true solid |", flush=True)
