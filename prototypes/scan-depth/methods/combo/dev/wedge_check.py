"""Development: how the own-shadow wedge sits against what mono dug (saved stages of sweep.py with shadow=1).
usage: wedge_check.py CASE..."""
import hashlib
import json
import os
import sys
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import numpy as np
import combo
import lib
from sweep import SLOW

for name in sys.argv[1:]:
    S = dict(combo.DEFAULTS, shadow=1)
    key = hashlib.md5(json.dumps({k: S[k] for k in SLOW}, sort_keys=True).encode()).hexdigest()[:10]
    z = np.load(lib.ROOT / "combo" / "dev" / f"{name}_{key}.npz")
    hull = np.load(lib.WORLD / "cases" / name / "hull_noisy_strict.npz")
    axes = [hull["x"], hull["y"], hull["z"]]
    _, dug = combo.finish(z["field"], z["judged"], z["air"], None, axes, S)
    w = z["wedge"]
    print(f"{name}: wedge {w.sum() / 1000:.1f} cm3, mono dug {dug.sum() / 1000:.1f} cm3, wedge inside what mono dug "
          f"{(w & dug).sum() / max(w.sum(), 1):.3f}, wedge outside it {(w & ~dug).sum() / 1000:.1f} cm3")
