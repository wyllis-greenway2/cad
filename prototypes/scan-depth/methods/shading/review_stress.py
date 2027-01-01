"""The reviewer's stress tests of selfshadow.py.  usage: review_stress.py CASE... [grow=PX] [lamp=DEG] [key=value...]

grow=PX : the outline model is carved again (noisy cameras, no view may disagree) from the true outlines grown
          by PX pixels (negative: shrunk), as a stand-in for a cut-out that is a little wrong.
lamp=DEG: the lamp direction found from the page shadow is turned by DEG degrees (sideways) before carving.
Other key=value go to selfshadow's settings. Meshes go to DATA/shading/review/, scored by bench/score.py.
"""
import json
import sys

import cv2
import numpy as np

import common as cm  # puts bench/ on the path
import baseline
import selfshadow
import shadow
from review_run import OUT, line, scored

if __name__ == "__main__":
    opts = dict(a.split("=") for a in sys.argv[1:] if "=" in a)
    tag = "_".join(f"{k}{v}" for k, v in opts.items())
    grow, turn = int(opts.pop("grow", 0)), float(opts.pop("lamp", 0))
    p = dict(selfshadow.P, **{k: float(v) for k, v in opts.items()})
    for name in [a for a in sys.argv[1:] if "=" not in a]:
        case = cm.load_case(name)
        if grow:
            k = np.ones((2 * abs(grow) + 1,) * 2, np.uint8)
            masks = np.stack([(cv2.dilate if grow > 0 else cv2.erode)(m.astype(np.uint8), k) > 0 for m in case.masks])
            lo, hi = baseline.rough_box(case, baseline.views(case, True, masks))
            axes = [np.arange(lo[0], hi[0], 1.0), np.arange(lo[1], hi[1], 1.0), np.arange(lo[2], 2.0, 1.0)]
            field = baseline.outline_field(case, axes, True, 0.0, masks)
            verts, tris = baseline.mesh_of(field, axes)
        else:
            verts, tris, field, axes = cm.hull(case, "hull_noisy_strict")
        base_file = OUT / f"stress_{name}__{tag}__outline.npz"
        np.savez_compressed(base_file, verts=np.float32(verts), tris=np.int32(tris))
        xs, ys, lit = shadow.page_light(case, verts, tris, True)
        L, _ = shadow.light_from_shadow(verts, xs, ys, lit)
        if turn:
            a = np.radians(turn)
            L = np.array([[np.cos(a), -np.sin(a), 0], [np.sin(a), np.cos(a), 0], [0, 0, 1]]) @ L
        true = np.float64(case.meta["light_towards"])
        off = np.degrees(np.arccos(np.clip(L @ true, -1, 1)))
        occ, removed, info = selfshadow.carve(case, field, axes, L, True, p, log=lambda *a, **k: None)
        v, t = selfshadow.surface(field, axes, removed)
        file = OUT / f"stress_{name}__{tag}.npz"
        np.savez_compressed(file, verts=np.float32(v), tris=np.int32(t))
        base, mine = scored(name, base_file), scored(name, file)
        with open(OUT / "stress_rows.jsonl", "a") as f:
            f.write(json.dumps(dict(case=name, tag=tag, base=base, mine=mine, lamp_off=off, removed_cm3=float(removed.sum() / 1000))) + "\n")
        print(f"| {name} | {tag} | outline | {line(base)} | |")
        print(f"| | | shadow | {line(mine)} | lamp off {off:.1f} deg, removed {removed.sum() / 1000:.1f} cm3 |", flush=True)
