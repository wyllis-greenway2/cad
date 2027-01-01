"""Shadow carving with several lamp directions: one capture per lamp, carved one after the other into one model.

usage: multilamp.py CASE_FOLDER_OR_NAME... [run=hull_noisy_strict] [cams=noisy] [out=FILE.npz]
The first case gives the outline model and the truth to score against. Every case must show the same object in
the same place. Prints the score after each lamp.
"""
import sys

import numpy as np

import common as cm
import selfshadow
import shadow
from score import row, score

if __name__ == "__main__":
    opts = dict(a.split("=") for a in sys.argv[1:] if "=" in a)
    names = [a for a in sys.argv[1:] if "=" not in a]
    run, noisy = opts.get("run", "hull_noisy_strict"), opts.get("cams", "noisy") == "noisy"
    first = cm.load_case(names[0])
    _, _, field, axes = cm.hull(first, run)
    start = field > 0
    occ = start.copy()
    for name in names:
        case = cm.load_case(name)
        hv, ht, _, _ = cm.hull(case, run)
        xs, ys, lit = shadow.page_light(case, hv, ht, noisy)
        L, _ = shadow.light_from_shadow(hv, xs, ys, lit)
        occ, _, _ = selfshadow.carve(case, np.where(occ, 1.0, -1.0), axes, L, noisy, log=lambda *a, **k: None)
        v, t = selfshadow.surface(field, axes, start & ~occ)
        print(f"after {case.name} (lamp {np.round(L, 2)}) | {row(score(first, v, t))}", flush=True)
    if "out" in opts:
        np.savez_compressed(opts["out"], verts=v.astype(np.float32), tris=t.astype(np.int32))
