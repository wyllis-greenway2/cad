"""The refinement started from the cameras and lens scan-fresh's real pipeline found (track "real": cams_real.npz).

usage: real_run.py CASE...      (cases that hold cams_real.npz; frames the pipeline did not locate are left out)
For each case: the found cameras as they are, then refined with the found lens kept, with the focal length free,
with f, k1, k2 free, and with f, k1, k2, cx, cy free. Writes cams_refined_real[_f|_fk|_fkc].npz into the case, makes
shadow worlds real_page and real_ref (real_ref: the f, k1, k2 result) for downstream.sh, prints table rows and
appends them to DATA/cams/real.jsonl. Camera errors use truth (scoring only): the true cameras and the TRUE lens.
"""
import copy
import json
import sys
import time

import numpy as np

import measure
import refine
import shadow
from case import DATA, load_case

SETS = [("", "found lens kept", ()), ("_f", "focal free", ("f",)), ("_fk", "f, k1, k2 free", ("f", "k1", "k2")),
        ("_fkc", "f, k1, k2, cx, cy free", ("f", "k1", "k2", "cx", "cy"))]
for name in sys.argv[1:]:
    c = load_case(name)
    z = np.load(c.dir / "cams_real.npz")
    idx = np.where(z["ok"])[0]
    found = copy.copy(c)  # the case as the real pipeline sees it: its own lens
    found.K, found.dist = z["K"], z["dist"]
    rows = [("real cameras, found lens", measure.errors(c, z["R"], z["t"], z["K"], z["dist"], frames=idx), "", 0, None)]
    shadow.make("real_page", name, R=z["R"], t=z["t"], keep=z["ok"], K=z["K"], dist=z["dist"])
    for tag, label, free in SETS:
        start = time.time()
        out = refine.refine(found, z["R"], z["t"], idx, free_lens=free, work=refine.WORK / name / "real")
        np.savez_compressed(c.dir / f"cams_refined_real{tag}.npz", **out)
        s = out["status"][idx]
        lens = (f"f {out['K'][0, 0]:.1f} (true {c.K[0, 0]:.1f}), k1 {out['dist'][0]:+.3f} ({c.dist[0]:+.3f}), "
                f"k2 {out['dist'][1]:+.3f} ({c.dist[1]:+.3f}), middle {out['K'][0, 2]:.1f}, {out['K'][1, 2]:.1f}")
        rows.append((f"refined, {label}", measure.errors(c, out["R"], out["t"], out["K"], out["dist"], frames=idx), lens,
                     time.time() - start, f"{(s == 'refined').sum()} / {(s == 'page').sum()} / {(s == 'features').sum()} / {(~out['keep'][idx]).sum()}"))
        if tag == "_fk":
            shadow.make("real_ref", name, R=out["R"], t=out["t"], keep=z["ok"] & out["keep"], K=out["K"], dist=out["dist"])
    for label, e, lens, sec, counts in rows:
        print(f"| {name} | {label} | {counts or len(idx)} | {measure.line(e)} | {lens} | {sec:.0f} s |", flush=True)
        with open(DATA / "cams" / "real.jsonl", "a") as f:
            f.write(json.dumps(dict(case=name, variant=label, pos=float(np.median(e["pos"])), rot=float(np.median(e["rot"])),
                                    px=float(np.median(e["px"])), px95=float(np.percentile(e["px"], 95)), lens=lens)) + "\n")
