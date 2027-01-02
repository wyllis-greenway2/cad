"""The same features, adjusted in different ways: how much to trust the page, prior against alignment, free lens.
usage: variants.py CASE...    (features must be there already: run refine.py first). Prints table rows and
appends them to DATA/cams/variants.jsonl. Camera errors use truth (scoring only)."""
import json
import sys
import time

import numpy as np

import measure
import refine
from case import DATA, load_case

SETS = [("prior, sigma 3.5 (the step)", dict()), ("prior, sigma 1", dict(sigma=1.0)), ("prior, sigma 10", dict(sigma=10.0)),
        ("prior, sigma 100", dict(sigma=100.0)), ("no prior, robust similarity onto page cameras", dict(mode="align")),
        ("prior, focal length free", dict(free_lens=("f",))), ("prior, f, k1, k2 free", dict(free_lens=("f", "k1", "k2")))]
quiet = lambda *a, **k: None
for name in sys.argv[1:]:
    c = load_case(name)
    e = measure.errors(c, c.R_noisy, c.t_noisy)
    print(f"| {name} | page cameras | {measure.line(e)} | | |", flush=True)
    for label, kw in SETS:
        start = time.time()
        out = refine.refine(c, c.R_noisy, c.t_noisy, log=quiet, **kw)
        e = measure.errors(c, out["R"], out["t"], out["K"], out["dist"])
        lens = f"f {out['K'][0, 0] / c.K[0, 0] - 1:+.2%}, k1 {out['dist'][0] - c.dist[0]:+.4f}, k2 {out['dist'][1] - c.dist[1]:+.4f}" if "free_lens" in kw else ""
        print(f"| {name} | {label} | {measure.line(e)} | {lens} | {time.time() - start:.0f} s |", flush=True)
        with open(DATA / "cams" / "variants.jsonl", "a") as f:
            f.write(json.dumps(dict(case=name, variant=label, pos=float(np.median(e["pos"])), rot=float(np.median(e["rot"])),
                                    px=float(np.median(e["px"])), pos95=float(np.percentile(e["pos"], 95)),
                                    px95=float(np.percentile(e["px"], 95)), lens=lens)) + "\n")
