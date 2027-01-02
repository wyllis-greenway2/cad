"""Tracking error and lens error apart, in pixels on the object.  usage: camcost.py CASE...

RR: found cameras, found lens. RT: the page as those drew it, fitted again with the exact lens (tracking alone).
TR: the page as the true cameras drew it, fitted with the found lens (lens alone). NT: the bench's imitation.
Per row: truth corners against the true cameras, px median / 95%, as found and after one rigid move of the scene.
"""
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "bench"))
from case import load_case  # noqa: E402
from measure import camera_errors, placement  # noqa: E402
from variants import refit  # noqa: E402

print("| case | what | object px med / 95% | after placing px med / 95% | scene offset mm |")
print("|---|---|---|---|---|")
for name in sys.argv[1:]:
    c = load_case(name)
    cr = np.load(c.dir / "cams_real.npz")
    ok = cr["ok"]
    sets = {"RR found cameras and lens": (cr["K"], cr["dist"], cr["R"], cr["t"]),
            "RT tracking alone": (c.K, c.dist, *refit(cr["K"], cr["dist"], cr["R"], cr["t"], c.K, c.dist)),
            "TR lens alone": (cr["K"], cr["dist"], *refit(c.K, c.dist, c.R, c.t, cr["K"], cr["dist"])),
            "NT imitation": (c.K, c.dist, c.R_noisy, c.t_noisy)}
    for label, (K, dist, R, t) in sets.items():
        e, p = camera_errors(c, K, dist, R, t, ok), placement(c, K, dist, R, t, ok)
        off = np.linalg.norm(p["object_moved_mm"])
        print(f"| {name.replace('__phone__v144', '').replace('__', ' ')} | {label} | {e['object_px']['median']:.2f} / {e['object_px']['p95']:.2f} "
              f"| {p['object_px_after']['median']:.2f} / {p['object_px_after']['p95']:.2f} | {off:.2f} |", flush=True)
