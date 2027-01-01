"""The real mug, half against half, from the charts run_mug.py saved.  usage: mug_table.py [shift_mm=15]

The embossed band reaches up to about 67 mm on this mug (read off the unrolled picture), so the two zones are set
by that, not by halves of the height: embossed 16 to 62 mm, plain 72 to 88 mm (the band's top edge is in neither).
A check on what the A-to-B number means: the same correlation with half B slid sideways by shift_mm. A map that
only repeats its own making (tile seams, rows) keeps its correlation when slid; relief tied to the place loses it."""
import json
import sys

import numpy as np

import wrap

opt = dict(a.split("=") for a in sys.argv[1:])
out = wrap.WORK / "mug"
meta = json.loads((out / "metrics.json").read_text())
A, B = (np.load(out / f"charts_{h}.npz") for h in "AB")
H, W = meta["chart"]
pitch = 0.2
hh = (0.9 * meta["top"] - (np.arange(H) + 0.5) * pitch)[:, None] * np.ones((1, W))
slide = int(round(float(opt.get("shift_mm", 15)) / pitch))
zones = dict(embossed=(hh > 16) & (hh < 62), plain=(hh > 72) & (hh < 88))


def corr(a, b, m):
    x, y = a[m] - a[m].mean(), b[m] - b[m].mean()
    return float((x * y).sum() / np.sqrt((x * x).sum() * (y * y).sum() + 1e-30))


print(f"| route | embossed: A to B | same, B slid {slide * pitch:.0f} mm | plain: A to B | same, B slid | rms plain / embossed (A) |\n|---|---|---|---|---|---|")
for route in ("depth", "tiles_no_boost", "tiles32", "tiles40", "tiles50", "depth_tiles", "impression", "shade", "shade_all", "ps", "ps_rows"):
    a, b = A[route], B[route]
    both = A["mask"] & B["mask"]
    slid = A["mask"] & np.roll(B["mask"], slide, 1)
    cells = []
    for m in zones.values():
        cells += [corr(a, b, m & both), corr(a, np.roll(b, slide, 1), m & slid)]
    ratio = a[zones["plain"] & A["mask"]].std() / (a[zones["embossed"] & A["mask"]].std() + 1e-30)
    print(f"| {route} | {cells[0]:+.2f} | {cells[1]:+.2f} | {cells[2]:+.2f} | {cells[3]:+.2f} | {ratio:.2f} |")
