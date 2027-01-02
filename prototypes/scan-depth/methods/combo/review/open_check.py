"""Is what was dug open to the outside, or a sealed void inside a closed solid?  usage: open_check.py TAG CASE...

bench/score.py counts a sealed void as removed volume, but a person sees (and a printer prints) a closed lump.
On the score grid (1 mm): the result's empty cells are split into air reached from the grid's border and sealed
voids. Prints: cavity recall counting any empty cell (as score.py does; here from the saved field, so it can
differ from score.py's in the second decimal), the same counting only air reached from outside, and the sealed
voids' volume. Reads truth: a check, not a method.
"""
import sys
from pathlib import Path

import numpy as np
from scipy import ndimage

DATA = Path("/tmp/claude-0/s/895284824290/scratchpad/scan-depth-data")
tag = sys.argv[1]
print("| case | cavity recall, any empty cell | cavity recall, open air only | sealed voids cm3 | cavity cm3 |")
print("|---|---|---|---|---|")
for name in sys.argv[2:]:
    g = np.load(DATA / "cases" / name / "scoregrid.npz")
    r = np.load(DATA / "combo" / "results" / f"{name}_{tag}.npz")
    pts = np.stack(np.meshgrid(g["x"], g["y"], g["z"], indexing="ij"), -1)
    idx = [(pts[..., k] - r[a][0]) / (r[a][1] - r[a][0]) for k, a in enumerate("xyz")]
    solid = ndimage.map_coordinates(r["field"], idx, order=1, cval=-9) > 0
    solid &= pts[..., 2] < 0  # above the page (up is -z)
    empty = np.pad(~solid, 1, constant_values=True)
    lab, _ = ndimage.label(empty)
    open_air = (lab == lab[0, 0, 0])[1:-1, 1:-1, 1:-1]
    cavity = g["hull"] & ~g["truth"]
    sealed = ~solid & ~open_air
    print(f"| {name.replace('__', ' ')} | {(cavity & ~solid).sum() / cavity.sum():.2f} | {(cavity & open_air).sum() / cavity.sum():.2f} | "
          f"{sealed.sum() / 1000:.1f} | {cavity.sum() / 1000:.1f} |", flush=True)
