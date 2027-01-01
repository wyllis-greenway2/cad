"""Hollows from darkness: is "darker than the outline model's own shading predicts" a sign the model is wrong there?

usage: detect.py [CASE...] [run=hull_noisy_strict] [cams=noisy]

For each corner of the outline model (1 mm apart):
  dark   = 1 - brightness seen / brightness the fitted shading predicts (all-round light + lamp on the model's normal)
  misfit = |1 - seen / predicted|: brighter or darker than predicted (a cap's sloped faces are often brighter)
  spread = how much the views disagree about it (quartile range / median)
Truth label (scoring only): the corner is WRONG when it lies more than 2 mm from the true surface.
Prints, per case: share of corners that are wrong, the area under the ROC curve of each cue (0.5 = useless,
1 = perfect), and precision / recall at fixed cuts (dark > 0.3, spread > 0.35, either).
"""
import json
import sys

import numpy as np

import common as cm
import relief
import shadow

DARK, SPREAD, FAR = 0.3, 0.35, 2.0


def auc(score, label):
    """Chance that a wrong corner scores higher than a right one."""
    if label.all() or not label.any():
        return float("nan")
    rank = np.argsort(np.argsort(score)) + 1.0
    n1 = label.sum()
    return float((rank[label].sum() - n1 * (n1 + 1) / 2) / (n1 * (len(label) - n1)))


def cues(case, run, noisy, L=None):
    """Corners of the outline model with dark, spread and whether enough views saw them."""
    cache = cm.OUT / f"cues_{case.name}_{run}_{int(noisy)}.npz"
    if cache.exists():
        z = np.load(cache)
        return {k: z[k] for k in z.files}
    verts, tris, _, _ = cm.hull(case, run)
    if L is None:
        xs, ys, lit = shadow.page_light(case, verts, tris, noisy)
        L, _ = shadow.light_from_shadow(verts, xs, ys, lit)
    normals, tris = cm.normals_of(verts, tris)
    e = relief.edges_of(tris)
    S = relief.smoother(len(verts), e)
    n0 = relief.smooth(S, normals, 4)
    n0 /= np.linalg.norm(n0, axis=1, keepdims=True)
    light, _ = cm.gather(case, verts, n0, cm.scene_of(verts, tris), noisy, blur=1.0)
    bright, seen = cm.middle(light)
    ok = seen >= 4
    with np.errstate(all="ignore"):
        q = np.nanpercentile(light, [25, 75], 0)
    bright = relief.smooth(S, np.where(ok, bright, 0), 2, ok)  # 2 mm: texture speckle out
    model, fit = relief.explain(np.where(ok, bright, np.nan), n0, L)
    dark = np.where(ok, 1 - bright / np.maximum(model, 1e-3), 0)
    spread = relief.smooth(S, np.where(ok, (q[1] - q[0]) / np.maximum(bright, 1e-3), 0), 2, ok)
    out = dict(verts=verts, tris=tris, n0=n0, L=L, dark=dark, spread=spread, misfit=np.abs(dark), ok=ok, bright=bright, model=model)
    np.savez(cache, **out)
    return out


def run(name, run="hull_noisy_strict", cams="noisy", log=print):
    case = cm.load_case(name)
    c = cues(case, run, cams == "noisy")
    ok = c["ok"]
    wrong = cm.truth_distance(case, c["verts"]) > FAR
    res = dict(case=name, run=run, corners=int(ok.sum()), unseen=float(1 - ok.mean()), wrong=float(wrong[ok].mean()),
               auc_dark=auc(c["dark"][ok], wrong[ok]), auc_misfit=auc(c["misfit"][ok], wrong[ok]), auc_spread=auc(c["spread"][ok], wrong[ok]))
    for label, flag in (("dark", c["dark"] > DARK), ("spread", c["spread"] > SPREAD),
                        ("either", (c["dark"] > DARK) | (c["spread"] > SPREAD))):
        hit = (flag & wrong & ok).sum()
        res[label] = (float(hit / max((flag & ok).sum(), 1)), float(hit / max((wrong & ok).sum(), 1)))
    log(f"| {name} | {run} | {100 * res['wrong']:.0f}% | {res['auc_dark']:.2f} | {res['auc_misfit']:.2f} | {res['auc_spread']:.2f} | "
        + " | ".join(f"{res[k][0]:.2f} / {res[k][1]:.2f}" for k in ("dark", "spread", "either")) + " |", flush=True)
    return res


if __name__ == "__main__":
    opts = dict(a.split("=") for a in sys.argv[1:] if "=" in a)
    names = [a for a in sys.argv[1:] if "=" not in a] or [f"{s}__{l}" for l in ("plain__phone", "textured__clean") for s in cm.SHAPES]
    print("| case | outline model | corners wrong | AUC dark | AUC misfit | AUC spread | dark: precision / recall | spread | either |\n|---|---|---|---|---|---|---|---|---|")
    all_res = [run(n, opts.get("run", "hull_noisy_strict"), opts.get("cams", "noisy")) for n in names]
    (cm.OUT / f"detect_{opts.get('run', 'hull_noisy_strict')}.json").write_text(json.dumps(all_res, indent=1))
