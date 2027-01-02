"""Development: the slow stages saved per case, then many settings of the cheap ones, scored.
usage: sweep.py CASE[,CASE] "k=v k=v" "k=v" ...   (each quoted string is one variant; "" is the defaults)
Keys that change the slow stages (sizes, full_score, window, share, min_views, fill, mono_step, trunc, margin, kmin,
frac, tolerance, grow, cameras, stereo) get their own saved stage."""
import hashlib
import json
import os
import sys
import time
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import numpy as np
from scipy import ndimage
import combo
import lib

SLOW = ("cameras", "tolerance", "grow", "thick", "stereo", "sizes", "full_score", "window", "share", "on_least", "share_core", "core_part", "min_views", "fill", "region", "region_share",
        "mono_step", "trunc", "margin", "kmin", "frac", "bold_margin", "bold_frac", "bold_depth", "moved", "dark_margin", "shadow")
quiet = lambda *a, **k: None


def stages(name, S):
    key = "v3" + hashlib.md5(json.dumps({k: S[k] for k in SLOW}, sort_keys=True).encode()).hexdigest()[:10]
    f = lib.ROOT / "combo" / "dev" / f"{name}_{key}.npz"
    folder, word = lib.make_world(name, S["cameras"], quiet)
    c = lib.case_mod.load_case(folder)
    hull = lib.hulls(c, S["tolerance"] if word == "refined" else S["tolerance_page"], int(S["grow"]), int(S["thick"]), quiet)
    if f.exists():
        z = np.load(f)
        return c, hull, z["field"], z["judged"], z["air"], z["wedge"]
    field, judged = hull["field"], np.zeros(hull["field"].shape, bool)
    if S["stereo"]:
        field, judged, info = combo.stereo_step(name, hull, S, quiet)
        print("   ", info, flush=True)
    air, _ = combo.mono_step(c, field, hull["field"], judged, hull["axes"], S, quiet)
    wedge = combo.shadow_step(c, field, hull["axes"], S, quiet) if S["shadow"] else np.zeros(air.shape, bool)
    f.parent.mkdir(parents=True, exist_ok=True)
    np.savez_compressed(f, field=field, judged=judged, air=air, wedge=wedge)
    return c, hull, field, judged, air, wedge


if __name__ == "__main__":
    for name in sys.argv[1].split(","):
        for variant in sys.argv[2:] or [""]:
            S = dict(combo.DEFAULTS)
            for kv in variant.split():
                k, v = kv.split("=")
                S[k] = v if isinstance(S[k], str) else type(S[k])(v)
            t = time.time()
            c, hull, field, judged, air, wedge = stages(name, S)
            out, dug = combo.finish(field, judged, air if S["mono"] else air & False, wedge if S["shadow"] else None, hull["axes"], S)
            v, tr = lib.baseline.mesh_of(out, hull["axes"])
            s = lib.score(c, v, tr)
            np.savez_compressed(lib.ROOT / "combo" / "dev" / f"last_{name}.npz", field=out, x=hull["axes"][0], y=hull["axes"][1], z=hull["axes"][2], dug=dug, air=air, judged=judged, start=hull["field"])
            print(f"| {name} | {variant or 'defaults'} | {lib.row(s)} | dug {dug.sum() / 1000:.1f} | {time.time() - t:.0f} s", flush=True)
