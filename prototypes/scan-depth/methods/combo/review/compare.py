"""Two saved combo results: are the fields the same?  usage: compare.py NAME_A NAME_B (files in DATA/combo/results)"""
import sys
import numpy as np
R = "/tmp/claude-0/s/895284824290/scratchpad/scan-depth-data/combo/results/"
a, b = (np.load(R + n + ".npz") for n in sys.argv[1:3])
if a["field"].shape != b["field"].shape:
    print("grids differ", a["field"].shape, b["field"].shape, [float(a[k][0]) for k in "xyz"], [float(b[k][0]) for k in "xyz"])
else:
    d = np.abs(a["field"] - b["field"])
    sa, sb = a["field"] > 0, b["field"] > 0
    print(f"same grid; max field difference {d.max():.4f} mm; solid cells {sa.sum()} / {sb.sum()}, differing {(sa ^ sb).sum()}")
