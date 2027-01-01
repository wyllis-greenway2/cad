"""Reviewer: the 'sim' carve again, with frames that COLMAP placed wildly wrong left out before the fit.
usage: review_robust.py TAG CASE_FOLDER
Two ways to find them: 'truth' (position error over 5 times the median after a first fit; a ceiling) and
'free' (no truth: the camera's distance to the middle of the points is more than 20% off the median distance)."""
import sys

sys.path.insert(0, "/home/user/cad/prototypes/scan-depth/bench")
import numpy as np
from case import DATA, load_case
from score import row, score

import align
import run_case

tag, folder = sys.argv[1], sys.argv[2]
c = load_case(folder)
r = np.load(DATA / "pagefree" / "runs" / tag / c.name / "sfm.npz")
ok = r["ok"]
idx = np.nonzero(ok)[0]
R, t, s = align.similarity(r["R"][idx], r["t"][idx], c.R[idx], c.t[idx])
pos, _ = align.errors(R, t, c.R[idx], c.t[idx])
dist = np.linalg.norm(align.centres(r["R"][idx], r["t"][idx]) - np.median(r["points"], 0), axis=1)
for label, keep in (("truth", pos < 5 * np.median(pos)), ("free", np.abs(dist / np.median(dist) - 1) < 0.2)):
    use = idx[keep]
    R, t, s = align.similarity(r["R"][use], r["t"][use], c.R[use], c.t[use])
    p, turn = align.errors(R, t, c.R[use], c.t[use])
    sel = np.zeros(len(ok), bool)
    sel[use] = True
    verts, tris, field, axes = run_case.carve(c, sel, R, t, 0.0)
    print(f"| {c.name} | {tag} sim, wild frames out ({label}) | {len(use)} of {len(idx)} | position {np.median(p):.2f} / {p.max():.2f} mm, turn {np.median(turn):.3f} | {row(score(c, verts, tris))} |", flush=True)
