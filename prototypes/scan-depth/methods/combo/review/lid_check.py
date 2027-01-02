"""Does a lid stay over a hollow?  usage: lid_check.py TAG CASE...

Seen from above: for every column (x, y) of the score grid that holds at least 9 mm of true cavity (inside the ideal
outline hull, empty in truth), the column is "covered" when the result is solid in 2 or more of the cells of the
upper third of that column's cavity. Prints the share of such columns that are covered: 1 for the outline carve of a
cup (a closed lid), 0 for an open cup. Reads truth: a check, not a method. Also prints it for the outline carve (8%).
"""
import sys
from pathlib import Path

import numpy as np
from scipy import ndimage

DATA = Path("/tmp/claude-0/s/895284824290/scratchpad/scan-depth-data")
tag = sys.argv[1]


def covered(file, g, pts, cavity):
    r = np.load(file)
    idx = [(pts[..., k] - r[a][0]) / (r[a][1] - r[a][0]) for k, a in enumerate("xyz")]
    solid = ndimage.map_coordinates(r["field"], idx, order=1, cval=-9) > 0
    n = cavity.sum(2)
    cols = n >= 9
    rank = np.cumsum(cavity, 2)  # z runs downwards (up is -z): rank 1 is the highest cavity cell of the column
    upper = cavity & (rank <= np.ceil(n / 3)[..., None])
    return float((((solid & upper).sum(2) >= 2) & cols).sum() / cols.sum())


print("| case | columns with a lid: outline carve 8% | combo |")
print("|---|---|---|")
for name in sys.argv[2:]:
    g = np.load(DATA / "cases" / name / "scoregrid.npz")
    assert g["z"][0] < g["z"][-1]
    pts = np.stack(np.meshgrid(g["x"], g["y"], g["z"], indexing="ij"), -1)
    cavity = g["hull"] & ~g["truth"]
    print(f"| {name.replace('__', ' ')} | {covered(DATA / 'cases' / name / 'hull_noisy.npz', g, pts, cavity):.2f} | "
          f"{covered(DATA / 'combo' / 'results' / f'{name}_{tag}.npz', g, pts, cavity):.2f} |", flush=True)
